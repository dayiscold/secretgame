import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Texture,TextureLoader} from 'three';
import {createGameplay} from '../src/gameplay.js';
import {buildWorld} from '../src/world.js';
import {hallRoute} from '../src/hall-route.js';
import {floors} from '../src/layout.js';
import {splices} from '../src/night-rounds.js';
import {createPresence} from '../src/presence.js';

const desk={type:'hide',floor:4,x:41.57,y:4.03,z:6.78,hideView:{x:41.57,y:4.01,z:6.44}};
const world={targets:[desk],floorAt:y=>3+Math.round(y/3.6),
  roomAt:p=>p.x>36 && p.x<44 && p.z<16 && p.y>3 && p.y<5?'403':null,
  visibleTarget:()=>true};
function session(t,step,options={},level=world){
  const scene=new Scene(),shocks=[],checkpoints=[];
  const game=createGameplay(level,scene,{
    notify(){},read(){},caught:()=>assert.fail('Обычная погоня во время сцены'),
    checkpoint:()=>checkpoints.push(game.serialize()),shock:f=>shocks.push(f),
  },options);
  t.after(()=>game.dispose());
  game.start({version:3,campaign:{step}});
  const tick=(frames,p,input)=>{for(let i=0;i<frames;i++)game.update(.05,p,input);};
  return {game,tick,scene,shocks,checkpoints};
}

test('перемотка реагирует на взгляд, срыв не убивает и не стирает пройденные отметки',t=>{
  const {game,tick,checkpoints,shocks}=session(t,'rewindEnd');
  const p={x:24.5,y:7.2,z:17.2,yaw:Math.PI/2};
  tick(10,p);
  assert.equal(game.networkState().monster.x,11);
  tick(10,p,{pitch:1});
  assert.ok(game.networkState().monster.x>11);
  tick(10,p);
  assert.equal(checkpoints.length,0);
  tick(10,p);
  assert.equal(game.objectiveRoom,'502');
  const saved=checkpoints.at(-1);
  p.yaw=-Math.PI/2;
  tick(160,p);
  assert.deepEqual(shocks,[5]);
  assert.equal(game.objectiveRoom,'502');
  game.start(saved);
  assert.equal(game.objectiveRoom,'502');
  p.yaw=Math.PI/2;
  for(const {x} of splices.slice(1))tick(21,{...p,x});
  assert.equal(checkpoints.length,3);
  assert.equal(game.networkState().monster,null);
  game.interact({type:'rewindEnd'});
  assert.equal(game.objectiveType,'silentPhone');
});

test('вдвоём можно разделить наблюдение и перемещение, гость видит ту же сцену',t=>{
  const {game,tick}=session(t,'rewindEnd',{cooperative:true});
  const guest=session(t,'rewindEnd',{replica:true});
  const p={x:24.5,y:7.2,z:17.25,yaw:0};
  tick(22,p,{peers:[{...p,x:16,yaw:Math.PI/2,id:'observer'}]});
  const state=JSON.parse(JSON.stringify(game.networkState()));
  guest.game.syncState(state);guest.game.syncMonsters(state,.04);
  assert.equal(guest.game.objectiveRoom,'502');
  assert.equal(guest.game.environment.mark,1);
  assert.equal(guest.scene.children[0].position.x,state.monster.x);
});

test('обходчик ищет только под столом 403, преждевременный выход прерывает осмотр',t=>{
  const {game,tick,checkpoints}=session(t,'inspection');
  const p={x:41.5,y:3.6,z:7.3,yaw:Math.PI};
  tick(25,p,{peers:[{...p,x:46,hidden:true}]});
  assert.equal(game.networkState().monster,null);
  game.interact(desk);
  tick(115,p);
  const state=game.networkState();
  assert.equal(state.monster.floor,4);
  assert.equal(state.monster.hunting,false);
  assert.ok(state.campaign.rounds.clock>5.5);
  game.interact(null);
  tick(110,p);
  assert.equal(game.networkState().monster,null);
  assert.equal(game.objectiveType,'inspection');
  game.interact(desk);
  tick(205,p);
  assert.equal(game.objectiveType,'lineCut');
  assert.equal(checkpoints.at(-1).campaign.step,'lineCut');
  assert.equal(game.networkState().monster,null);
});

test('действия напарника не выдают ведущего во время осмотра стола',t=>{
  const {game,tick}=session(t,'inspection',{cooperative:true});
  const p={x:41.5,y:3.6,z:7.3,yaw:Math.PI};
  const peer={id:'guest',x:40,y:3.6,z:15.5,yaw:0};
  let opened=false;
  game.interact(desk);
  tick(100,p,{peers:[peer]});
  game.interact({type:'door',floor:4,x:40,y:4.7,z:16,activate(){opened=true;}},peer);
  assert.equal(opened,true);
  assert.equal(game.hidden,true);
  assert.deepEqual(game.hideView,desk.hideView);
  tick(105,p,{peers:[peer]});
  assert.equal(game.objectiveType,'lineCut');
  game.interact(null,undefined,'host');
  assert.equal(game.hidden,false);
});

test('перемотка и обход проходят по реальной геометрии коридора и кабинета 403',t=>{
  const pen=new Proxy({},{get:()=>()=>{}});
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>pen})};
  t.after(()=>{
    if(previous===undefined)delete globalThis.document;
    else globalThis.document=previous;
  });
  t.mock.method(TextureLoader.prototype,'load',()=>new Texture());
  const level=buildWorld(new Scene());
  const {game,tick,shocks}=session(t,'rewindStart',{},level);
  const p={x:15,y:7.2,z:15,yaw:Math.PI/2};
  function use(type){
    const target=level.targets.find(t=>t.type===type && level.roomAt(t)===game.objectiveRoom);
    assert.ok(target && level.canStand(p) && level.visibleTarget(p,target),type);
    assert.ok(Math.hypot(p.x-target.x,p.y+1.6-target.y,p.z-target.z)<2.65,type);
    game.interact(target);
  }
  for(const door of level.targets.filter(t=>t.type==='door' && ['504','501'].includes(t.room))){
    if(!level.canStand({...door,y:p.y}))door.activate();
  }
  level.update(1,p,true,'integrated');
  use('rewindStart');
  Object.assign(p,level.move(p.x,p.z,p.y,0,2.25));
  // Back up at normal walking speed, keeping the copy in sight.
  for(let i=0;i<240;i++){
    Object.assign(p,level.move(p.x,p.z,p.y,2.55*.05,0));
    tick(1,p,{moving:true});
  }
  tick(20,p);
  assert.deepEqual(shocks,[]);
  assert.equal(game.networkState().monster,null);
  Object.assign(p,level.move(p.x,p.z,p.y,0,-2.25));
  use('rewindEnd');
  assert.equal(game.objectiveType,'silentPhone');

  game.start({version:3,campaign:{step:'inspection'}});
  Object.assign(p,{x:41.5,y:3.6,z:7.65,yaw:Math.PI});
  use('hide');
  assert.ok(game.hideView.y-p.y<.5);
  for(let i=0;i<199;i++){
    tick(1,p);
    const actor=game.networkState().monster;
    assert.ok(level.canStand(actor),'обходчик застрял рядом с мебелью');
    assert.ok(level.visibleTarget(game.hideView,actor));
  }
  tick(2,p);
  assert.equal(game.objectiveType,'lineCut');
});

test('тень на развилке проходит один раз и только в поле зрения',t=>{
  const scene=new Scene(),sounds=[];
  const presence=createPresence(world,scene,{play:sound=>sounds.push(sound)});
  t.after(()=>presence.dispose());
  const p={x:48,y:0,z:30,yaw:0};
  const tick=()=>presence.update(.05,p,{phase:1,step:'routeTicket'});
  tick();
  assert.equal(scene.children.length,0);
  p.yaw=Math.PI;
  for(let i=0;i<24;i++)tick();
  assert.ok(scene.children[0].visible && scene.children[0].position.x<48);
  assert.ok(Number.isFinite(scene.children[0].rotation.y));
  for(let i=0;i<80;i++)tick();
  assert.deepEqual(sounds,['metal','whisper']);
  assert.equal(scene.children[0].visible,false);
});

test('маршруты ведут к кабинетам и обходят перегородку за 321',()=>{
  for(const n of [3,4,5])for(const room of floors[n].rooms){
    if(room.secret)continue;
    const path=hallRoute(n,floors[n].spawn,null,room.id);
    const goal=path.at(-1);
    assert.ok([room,...room.extraDoors??[]].some(({door:[x,z]})=>
      Math.hypot(goal.x-x,goal.z-z)<.8),room.id);
  }
  const direct=hallRoute(3,{x:32,z:39},'321','323');
  const detour=hallRoute(3,{x:32,z:39},'321','323',{altered:true});
  assert.ok(detour.length>direct.length);
  assert.ok(detour.some(p=>p.z<36));
});
