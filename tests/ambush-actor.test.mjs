import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Scene} from 'three';
import {createAmbushActor} from '../src/ambush-actor.js';

const poses=['watch','peek','rush','stalk','contort','crawl','ceiling','drop','rise'];
const anchor={x:4,y:3.6,z:8,yaw:.71};

test('все три модели удерживают опору в девяти позах, включая переворот и подъём',()=>{
  const scene=new Scene(),actor=createAmbushActor(scene);
  assert.equal(actor.body.visible,false);
  for(const floor of [3,4,5]){
    for(const action of poses){
      for(let i=0;i<=24;i++){
        const t=i/24;
        actor.pose({...anchor,floor,action,t,time:i*1.754});
        actor.body.updateMatrixWorld(true);
        const visible=actor.body.children.filter(o=>o.visible);
        assert.deepEqual(visible.map(o=>o.userData.floor),[floor]);
        const box=new Box3().setFromObject(visible[0],true);
        const min=box.min.y-anchor.y,max=box.max.y-anchor.y;
        const message=floor+' '+action+' '+t+' ['+min+', '+max+']';
        assert.ok(Number.isFinite(box.min.x+box.max.z+min+max),message);
        if(action==='ceiling'){
          assert.ok(max<=.0001 && max>=-.025 && min>=-1,message);
        }else{
          assert.ok(min>=-.0001 && max<=3.081,message);
          if(action==='crawl')assert.ok(max<=.7 && min<=.025,message);
          if(action==='rise' && i===24)assert.ok(max>1.6,message);
          if(action==='drop'){
            if(!i)assert.ok(max>=3.05,message);
            if(i===12)assert.ok(min>.7 && max<2.99,message);
            if(i===24)assert.ok(max<=.7 && min<=.025,message);
          }
        }
      }
    }
  }
  actor.dispose();
  assert.equal(scene.children.length,0);
});

test('зеркало и изгибы не переносятся в следующую засаду',()=>{
  const scene=new Scene(),actor=createAmbushActor(scene);
  function snapshot(){
    actor.body.updateMatrixWorld(true);
    const state=[];
    actor.body.traverseVisible(mesh=>{
      if(mesh.isMesh)state.push([...mesh.matrixWorld.elements,mesh.castShadow,...mesh.material.emissive.toArray()]);
    });
    return state;
  }
  for(const floor of [3,4,5]){
    const normal={...anchor,floor,action:'watch',t:.2,time:4.7};
    actor.pose(normal);
    const rest=snapshot();
    actor.pose({...normal,reflection:true});
    assert.equal(actor.body.scale.x,-1);
    assert.ok(snapshot().some((row,i)=>row.at(-1)>rest[i].at(-1)));
    actor.pose(normal);
    assert.deepEqual(snapshot(),rest);
    for(const action of poses){
      actor.pose({...normal,action,t:.56,reflection:true});
      actor.hide();
      assert.equal(actor.body.visible,false);
      actor.pose(normal);
      assert.deepEqual(snapshot(),rest);
    }
  }
  actor.dispose();
});
