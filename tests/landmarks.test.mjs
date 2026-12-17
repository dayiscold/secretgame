import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {buildWorld} from '../src/world.js';

test('после сбоя появляются следы, при перемотке свет гаснет только за копией', t=>{
  const savedDocument=globalThis.document;
  const pen=new Proxy({},{get:()=>()=>{}});
  globalThis.document={createElement:()=>({getContext:()=>pen})};
  t.after(()=>{
    if(savedDocument===undefined)delete globalThis.document;
    else globalThis.document=savedDocument;
  });
  t.mock.method(THREE.TextureLoader.prototype,'load',()=>new THREE.Texture());
  const scene=new THREE.Scene(),world=buildWorld(scene);
  const signs=[3,4,5].map(f=>scene.getObjectByName('Навигация · 0'+f));
  const ranges=()=>signs.map(sign=>sign.geometry.drawRange.count);
  const initial=ranges();
  world.setCampaignPhase({afterBlackout:true});
  assert.ok(ranges().every((n,i)=>n>initial[i]));
  const versions=()=>signs.map(sign=>sign.material.map.version);
  const uploaded=versions();

  const player={x:22,z:17.2,y:7.2};
  world.update(0,player,true,'medium');
  scene.updateMatrixWorld(true);
  const lamps=[],office=[];
  scene.traverse(mesh=>{
    if(!mesh.isInstancedMesh || !mesh.instanceColor)return;
    for(let i=0;i<mesh.count;i++){
      const m=new THREE.Matrix4();
      mesh.getMatrixAt(i,m);
      const p=new THREE.Vector3().setFromMatrixPosition(m).applyMatrix4(mesh.matrixWorld);
      if(Math.abs(p.y-6.59)<.01 && world.roomAt({x:p.x,y:3.6,z:p.z})==='403')
        office.push(()=>mesh.instanceColor.getX(i)>.95);
      if(Math.abs(p.y-10.19)>.01 || Math.abs(p.z-17.25)>.2)continue;
      const lit=()=>mesh.instanceColor.getX(i)>.95;
      if(lit())lamps.push({x:p.x,lit});
    }
  });
  const rewindX=29;
  assert.ok(lamps.some(lamp=>lamp.x<rewindX) && lamps.some(lamp=>lamp.x>rewindX+1));
  world.setCampaignPhase({afterBlackout:true,rewindX});
  world.update(0,player,true,'medium');
  for(const lamp of lamps)assert.equal(lamp.lit(),lamp.x>=rewindX+1);
  assert.deepEqual(versions(),uploaded);
  world.reset();
  world.update(0,player,true,'medium');
  assert.ok(lamps.every(lamp=>lamp.lit()));
  assert.deepEqual(ranges(),initial);
  const desk={x:41.57,y:3.6,z:7};
  assert.ok(office.length);
  for(const inspection of [false,true,false]){
    world.setCampaignPhase({afterBlackout:true,reserve:true,inspection});
    world.update(0,desk,true,'integrated');
    assert.ok(office.every(lit=>lit()===inspection));
  }
});
