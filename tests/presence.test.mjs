import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Scene} from 'three';
import {createPresence} from '../src/presence.js';

test('наблюдатель исчезает, а фонарь после сбоя снова доступен',t=>{
  const scene=new Scene(), sounds=[];
  const door={x:4,y:0,z:13,floor:3,normal:{x:0,z:-1}};
  const world={floorAt:()=>3,observerDoor:()=>[door],targets:[]};
  const presence=createPresence(world,scene,{play:name=>sounds.push(name)},()=>.2);
  t.after(()=>presence.dispose());
  const player={x:4,y:0,z:19,yaw:0};
  presence.update(20,player,{phase:1});
  assert.equal(scene.children.length,0);
  presence.update(1.1,player,{phase:2});
  assert.equal(scene.children[0].visible,true);
  assert.deepEqual(scene.children[0].position.toArray(),[4,0,13]);
  presence.update(1.4,player,{phase:2});
  assert.equal(scene.children[0].visible,false);
  presence.update(24,player,{phase:2,hunting:true,lit:true});
  assert.equal(presence.fault,true);
  assert.deepEqual(sounds,['static']);
  presence.update(.8,player,{phase:2,hunting:true,lit:true});
  assert.equal(presence.fault,false);
});
