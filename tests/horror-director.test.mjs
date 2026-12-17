import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {buildWorld} from '../src/world.js';
import {scareScenes,playScene,stageContext} from '../src/scare-scenes.js';
import {createAmbushActor} from '../src/ambush-actor.js';
import {chooseScene,createHorrorDirector} from '../src/horror-director.js';
import {createHorror} from '../src/horror.js';
import {locationFor} from './scare-locations.js';

let world,actor;
const scene=new THREE.Scene();
before(()=>{
  const pen=new Proxy({},{get:()=>()=>{}});
  const load=THREE.TextureLoader.prototype.load;
  globalThis.document={createElement:()=>({getContext:()=>pen})};
  THREE.TextureLoader.prototype.load=()=>new THREE.Texture();
  try{
    world=buildWorld(scene);
    world.reset({doors:world.serialize().doors.map(()=>true)});
    actor=createAmbushActor(scene);
  }finally{delete globalThis.document;THREE.TextureLoader.prototype.load=load;}
});
after(()=>actor?.dispose());
const contextFor=id=>{
  const {player,signals}=locationFor(id,world);
  assert.ok(world.canStand(player));
  return stageContext(world,player,signals);
};

for(const def of scareScenes)test('офис · '+def.id,()=>{
  const c=contextFor(def.id);
  assert.ok(def.anchor(c),'нет подходящего места в офисе');
  // There must be a non-empty interval of random draws that actually selects this scene.
  assert.ok(Array.from({length:200},(_,i)=>i/200).some(n=>chooseScene(c,[],()=>n)?.id===def.id));
  for(const dt of [.05,1/60]){
    const calls=[],sounds=[],poses=[],hush=[];
    const run=playScene(def,c,{world,impact:(...args)=>calls.push(args),
      audio:{play:(...args)=>sounds.push(args),hush:s=>hush.push(s)},
      actor:{hide:actor.hide,pose(pose){
        actor.pose(pose);
        assert.ok(actor.body.visible);
        assert.ok([pose.x,pose.y,pose.z,pose.yaw].every(Number.isFinite));
        poses.push(pose);
      }}});
    let frames=0;
    while(run.update(dt,c.p))assert.ok(++frames*dt<8,'сцена зависла');
    assert.ok(!actor.body.visible);
    const beats=def.beats(c);
    assert.deepEqual(sounds.map(([id])=>id),beats.map(b=>b.sound).filter(Boolean));
    for(const [,p,floor] of sounds){
      assert.equal(floor,c.floor);
      assert.ok([p.x,p.y,p.z].every(Number.isFinite));
    }
    assert.deepEqual([...new Set(poses.map(p=>p.action))],[...new Set(beats.map(b=>b.action).filter(Boolean))]);
    assert.equal(hush.length,Number(['cutMusic','deadAir'].includes(def.id)));
    if(['ambush','glimpse'].includes(def.impact)){
      assert.deepEqual(calls,[[c.floor,def.impact,def.id]]);
      if(def.impact==='ambush')assert.ok(Math.hypot(poses.at(-1).x-c.p.x,poses.at(-1).z-c.p.z)<.7);
    }else assert.deepEqual(calls,[]);
    if(def.id==='glass')assert.ok(poses.every(p=>p.reflection && p.z<0));
    if(def.id==='behind')assert.ok(poses[0].x>c.p.x);
    if(def.id==='overtake')assert.ok(poses[0].x>c.p.x && poses.some(p=>p.x<c.p.x));
    if(def.id==='ceiling')assert.ok(poses[0].y-c.p.y>3 && poses.at(-1).y===c.p.y);
    if(def.id==='underDesk')assert.equal(world.roomAt(poses[0]),'403');
  }
});

test('при повороте отражение исчезает бесследно',()=>{
  const c=contextFor('glass');
  const run=playScene(scareScenes.find(s=>s.id==='glass'),c,{actor,world,audio:{play(){}},impact:assert.fail});
  assert.ok(run.update(.05,c.p));
  assert.equal(actor.body.scale.x,-1);
  assert.equal(run.update(.05,{...c.p,yaw:Math.PI}),false);
  assert.ok(!actor.body.visible);
  assert.equal(actor.body.scale.x,1);
});

test('директор чередует события, прерывает сцену в укрытии, не мешает финалу и охоте',()=>{
  const director=createHorrorDirector(world,scene,{play(){},hush(){}},()=>{},()=>0);
  const player=contextFor('behind').p;
  const tick=(controls={})=>director.update(.05,player,{phase:3,moving:true,...controls});
  for(const controls of [{phase:5},{blocked:true},{hidden:true}])
    for(let i=0;i<800;i++){tick(controls);assert.ok(!director.active);}
  const history=[];
  for(let i=0;i<2500;i++){
    const last=director.active;
    tick();
    if(!last && director.active)history.push(director.active);
  }
  assert.ok(history.length>=4);
  assert.equal(new Set(history.slice(0,4)).size,4);
  for(let i=0;i<800 && !director.active;i++)tick();
  assert.ok(director.active);
  tick({hidden:true});assert.ok(!director.active);
  director.dispose();
});

test('реальный преследователь ждёт за косяком 302, выглядывает и реагирует на укрытие',()=>{
  for(const hide of [false,true]){
    const player=contextFor('doorway').p;
    const entity={body:new THREE.Group(),selectFloor(){},animate(){}};
    const ai=createHorror(world,entity,{play(){}},{},()=>0);
    const tick=(hidden=false)=>ai.update(.05,player,{phase:3,moving:true,running:true,light:true,hidden});
    for(let i=0;i<500 && ai.state==='quiet';i++)tick();
    assert.equal(ai.state,'ambush');
    assert.ok(!world.visibleTarget(player,{...entity.body.position,floor:3}));
    for(let i=0;i<30 && ai.state==='ambush';i++)tick();
    assert.equal(ai.state,'observe');
    for(let i=0;i<90 && ai.state==='observe';i++)assert.ok(!tick(hide));
    assert.equal(ai.state,hide?'search':'pursuit');
    assert.ok(world.visibleTarget(player,{...entity.body.position,floor:3}));
  }
});

test('у 306 прямой рывок перекрыт мебелью, хотя сам проём виден',()=>{
  const p={x:5.5,y:0,z:20,yaw:0};
  assert.ok(world.observerDoor(p).length);
  assert.ok(!stageContext(world,p).door);
});
