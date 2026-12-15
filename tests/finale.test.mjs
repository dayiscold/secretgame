import assert from 'node:assert/strict';
import test from 'node:test';
import { Scene } from 'three';
import { createFinale } from '../src/finale.js';

function encounter(t){
  const scene=new Scene();
  const world={
    floorAt:y=>y<1.8?3:4,
    move:(x,z,y,dx,dz)=>({x:x+dx,y,z:z+dz}),
    visibleTarget:()=>true,
  };
  const finale=createFinale(world,scene,{play(){}});
  t.after(()=>finale.dispose());
  finale.setActive(true);
  return {finale,scene};
}

test('смена контура прерывает погоню и даёт передышку, после реле путь свободен',t=>{
  const {finale}=encounter(t);
  const replica=encounter(t);
  const player={x:25,y:0,z:17};
  for(const [step,variant] of [['reconcile',5],['drain',3],['exitRelease',4]]){
    const tick=()=>finale.update(.1,player,{step,light:true});
    assert.equal(tick(),false);
    const state=finale.networkState();
    assert.deepEqual(state.map(a=>a?.variant??null),[3,4,5].map(v=>v===variant?v:null));
    replica.finale.sync(state,.1,1);
    assert.deepEqual(replica.scene.children.filter(node=>node.visible).map(node=>node.userData.floor),[variant]);
    const patrol=()=>finale.networkState().find(Boolean);
    for(let i=0;i<42;i++){
      Object.assign(player,patrol());
      assert.equal(tick(),false);
      assert.equal(finale.witnessHide(player,{light:true}),null);
      assert.equal(patrol().hunting,false);
    }
    player.z+=5;
    for(let i=0;i<12;i++)assert.equal(tick(),false);
    assert.equal(patrol().hunting,true);
    assert.equal(finale.witnessHide(player,{light:true}),variant);
  }
  for(let i=0;i<300;i++)assert.equal(finale.update(.1,player,{step:'exit',running:true,moving:true,light:true}),false);
  assert.equal(finale.witnessHide(player,{light:true}),null);
  assert.deepEqual(finale.networkState(),[null,null,null]);
  replica.finale.sync(finale.networkState(),.1,2);
  assert.equal(replica.scene.children.some(node=>node.visible),false);
});

test('патруль не возникает у напарника и не ловит игрока во время отвлекающего звонка',t=>{
  const {finale}=encounter(t);
  const player={x:53,y:0,z:39.96};
  const peer={x:66,y:0,z:39.96};
  const tick=()=>finale.update(.1,player,{step:'reconcile',players:[player,peer],light:true});
  for(let i=0;i<100;i++)assert.equal(tick(),false);
  assert.deepEqual(finale.networkState(),[null,null,null]);
  peer.y=3.6;
  assert.equal(tick(),false);
  assert.ok(finale.networkState()[2].x>65);
  for(let i=0;i<55;i++)assert.equal(tick(),false);
  assert.ok(finale.networkState()[2].hunting);
  finale.distract(player);
  for(let i=0;i<100;i++){
    Object.assign(player,finale.networkState()[2]);
    assert.equal(tick(),false);
    assert.equal(finale.witnessHide(player,{light:true}),null);
  }
});

test('после затяжной погони можно уйти или спрятаться даже рядом с патрулём',t=>{
  const {finale}=encounter(t);
  const player={x:24,y:0,z:17};
  const tick=()=>finale.update(.1,player,{step:'drain',light:true});
  const patrol=()=>finale.networkState()[0];
  for(let i=0;i<55;i++)assert.equal(tick(),false);
  for(let i=0;i<95;i++){
    Object.assign(player,{x:patrol().x,z:patrol().z+5});
    assert.equal(tick(),false);
    if(i===70)assert.equal(patrol().hunting,true);
  }
  for(let i=0;i<60;i++){
    Object.assign(player,patrol());
    assert.equal(tick(),false);
    assert.equal(patrol().hunting,false);
    assert.equal(finale.witnessHide(player,{light:true}),null);
  }
});
