import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from 'three';
import {createWinterGame,validWinterSave} from '../src/winter-game.js';
import {buildWinterYard} from '../src/winter-yard.js';
import {stairs,winterRoute,distance,flatDoor} from '../src/winter-route.js';
import {flatSolids,flatSpots} from '../src/winter-flat.js';

const flat={solids:flatSolids,spots:flatSpots};
const yard=buildWinterYard(new Scene(),'high');
const {kiosk}=yard;
const stairsSave={version:1,stage:'stairs',called:false};
const run={run:true};

function session(saved,dt=1/50){
  const events=[],saves=[];
  const game=createWinterGame(flat,yard,{
    cue:id=>events.push(id),save:snapshot=>saves.push(JSON.parse(JSON.stringify(snapshot))),
  },saved);
  const {state:s}=game,{player:p,killer:k}=s;

  function until(done,step=()=>game.update(dt),limit=60){
    for(let i=0;i<limit/dt;i++){
      if(done())return;
      step();
    }
    assert.fail('Нет прогресса '+JSON.stringify({p,k,phase:s.phase,target:game.target()}));
  }
  // Project world directions onto the current view instead of teleporting the
  // player or giving the controller direct access to the navigation graph.
  function move(dx,dz,options){
    const c=Math.cos(p.yaw),r=Math.sin(p.yaw);
    game.update(dt,{forward:-dx*r-dz*c,right:dx*c-dz*r,...options});
  }
  function walk(x,z,options){
    until(()=>Math.hypot(x-p.x,z-p.z)<.09,()=>move(x-p.x,z-p.z,options),12);
  }
  function push(dx,dz,seconds){
    for(let i=0;i*dt<seconds;i++)move(dx,dz,run);
  }
  function use(id,spot=flatSpots[id]){
    if(spot){
      const yaw=Math.atan2(p.x-spot[0],p.z-spot[2]);
      until(()=>game.target()?.id===id,()=>game.update(dt,{turn:Math.sign(Math.sin(yaw-p.yaw))}),3);
    }
    assert.equal(game.target()?.id,id);
    game.use();
  }
  return {game,s,p,k,walk,use,push,until,events,saves,dt};
}

test('кухонные дела открывают сцену у окна и сохраняют оба этапа',()=>{
  const {game,s,p,walk,use,push,until,saves}=session();
  walk(-2,.84);
  assert.notEqual(game.target()?.id,'window');
  walk(-2.67,2.38);
  use('kettle');
  const start={...p};
  push(0,-1,.2);
  assert.equal(distance(p,start),0);
  until(()=>s.kettle);
  assert.equal(s.dishes,false);
  walk(-2.67,1.29);
  use('dishes');
  until(()=>s.dishes);
  const windowSave=saves.find(v=>v.stage==='window');
  assert.ok(validWinterSave(windowSave));
  const resumed=session(windowSave);
  assert.ok(resumed.s.kettle && resumed.s.dishes);
  assert.equal(resumed.s.phase,'home');
  resumed.walk(-2,.84);
  resumed.game.light();
  resumed.use('window');
  assert.equal(resumed.s.phase,'window');
  assert.equal(resumed.s.torch,false);
  assert.equal(resumed.game.target(),null);
  resumed.until(()=>resumed.s.phase==='stairs');
  assert.equal(resumed.s.oppositeLit,false);
  const save=resumed.saves.find(v=>v.stage==='stairs');
  assert.ok(validWinterSave(save));
  const next=session(save);
  assert.equal(next.s.phase,'stairs');
  assert.ok(next.s.kettle && next.s.dishes && !next.s.open);
});

test('преследователь поднимается со двора, стучит, выламывает дверь и ловит игрока у глазка',()=>{
  const {game,s,p,k,walk,use,push,events,until,dt}=session(stairsSave);
  assert.equal(k.y,0);
  walk(-2,5.25);
  walk(0,5.82);
  push(0,1,.6);
  assert.ok(p.z<flatDoor[1]);
  use('peephole');
  assert.ok(s.peeking);
  const climb=new Set();
  until(()=>events.includes('knock'),()=>{
    const oldY=k.y;
    game.update(dt);
    assert.ok(Math.abs(k.y-oldY)<.2,'преследователь перепрыгнул между этажами');
    if(k.y>0 && k.y<1.5 && k.x>0)climb.add('lower');
    if(k.z>=stairs.turn)climb.add('landing');
    if(k.y>1.5 && k.y<3 && k.x<0)climb.add('upper');
  });
  assert.deepEqual([...climb],['lower','landing','upper']);
  assert.ok(k.y===3 && k.z>flatDoor[1] && !s.open);
  assert.equal(game.way.clear(k,p,s),false);
  until(()=>s.open);
  assert.ok(!s.peeking && !s.hidden);
  assert.equal(game.way.clear(k,p,s),true);
  until(()=>s.phase==='caught');
  assert.ok(distance(p,k)<1.5);
  until(()=>s.phase==='lost');
  const last={...p};
  push(0,1,.5);
  assert.equal(distance(p,last),0);
  assert.equal(game.target(),null);
});

test('перекрытие и перила не дают срезать между маршами ни сверху, ни снизу',()=>{
  const route=winterRoute(flatSolids,yard.solids),doors={open:true,exit:true};
  const {start,turn}=stairs;
  for(const y of [0,3]){
    const x=y===0?.85:-.85;
    const floor={x,z:start-.5,y};
    assert.equal(route.clear(floor,{...floor,y:3-y},doors),false);
    const wrong={...floor,x:-x};
    route.move(wrong,0,2,doors);
    assert.ok(wrong.z<start && wrong.y===y);
    const inside={...floor};
    route.move(inside,0,(turn-start)/2+.5,doors);
    assert.ok(inside.y>0 && inside.y<3);
    const before=inside.y;
    route.move(inside,-2*x,0,doors);
    assert.ok(inside.x*x>0);
    assert.equal(inside.y,before);
    route.move(inside,0,turn-inside.z+.6,doors);
    assert.equal(inside.y,1.5);
    route.move(inside,-x,0,doors);
    route.move(inside,0,start-turn-1,doors);
    assert.equal(inside.y,3-y);
  }
});

function escapeFlat(play,call){
  const {game,s,p,k,walk,use,until,push}=play;
  walk(-2,5.25);
  if(call){
    walk(-.82,5.15);
    use('phone');
    game.digit('9');game.digit('3');
    assert.equal(s.called,false);
    game.digit('0');game.digit('2');
    assert.ok(s.called && s.dial===null);
  }
  walk(-2.51,5.68);
  use('closet');
  const hidden={...p};
  push(0,1,.3);
  assert.ok(s.hidden && !s.torch && distance(p,hidden)===0);
  until(()=>s.open);
  until(()=>k.z<1.6 && k.x<-1.5);
  assert.ok(s.hidden && !s.chase);
  use('leave');
  walk(-1.95,5.52,run);
  walk(0,6.12,run);
  walk(0,stairs.start-.47,run);
  assert.equal(s.phase,'escape');
  // Try the wrong flight before descending by the correct one.
  walk(.47,stairs.start-.45,run);
  push(0,1,.19);
  assert.ok(p.z<stairs.start && p.y===3);
  walk(-.86,stairs.start-.37,run);
  walk(-.86,(stairs.turn+stairs.start)/2,run);
  push(1,0,.2);
  assert.ok(p.x<0 && p.y>1.5 && p.y<3);
  walk(-.86,stairs.turn+.73,run);
  assert.equal(p.y,1.5);
  walk(.86,stairs.turn+.73,run);
  walk(.86,stairs.start-1,run);
  assert.equal(p.y,0);
  walk(0,.64,run);
  push(0,-1,.21);
  assert.ok(!s.exit && p.z>0);
  use('bolt');
  assert.ok(s.exit);
  walk(0,-.8,run);
  assert.ok(p.z<0 && s.chase);
}

function reachKiosk({game,walk,use,s}){
  walk(kiosk.x+1,kiosk.z,run);
  assert.notEqual(s.phase,'won');
  use('kiosk',[kiosk.x,kiosk.y,kiosk.z]);
  assert.equal(s.phase,'district');
  assert.equal(s.district.target,'post');
  assert.equal(game.target(),null);
}

for(const call of [false,true]){
  test('побег через подъезд и выход в посёлок '+(call?'после звонка 02':'без звонка'),()=>{
    const play=session(stairsSave,call?1/30:1/60);
    escapeFlat(play,call);
    const save=play.saves.find(v=>v.stage==='yard');
    assert.ok(validWinterSave(save));
    assert.equal(save.called,call);
    assert.ok(play.k.y===0 && play.k.z<stairs.start,'преследователь не спустился следом');
    reachKiosk(play);
    assert.equal(play.s.called,call);
    const resumed=session(save);
    assert.equal(resumed.s.phase,'escape');
    assert.ok(resumed.s.chase && resumed.s.exit && resumed.p.y===0 && resumed.p.z<0);
    reachKiosk(resumed);
    assert.equal(resumed.s.called,call);
  });
}

test('со двора нельзя пройти сквозь киоск, а преследователь догоняет остановившегося игрока',()=>{
  const {game,s,p,k,until}=session({version:1,stage:'yard',called:false});
  const probe={x:kiosk.x+1,y:0,z:kiosk.z};
  game.way.move(probe,-5,0,s);
  assert.ok(probe.x>kiosk.x && probe.x<kiosk.x+1);
  until(()=>s.phase==='lost');
  assert.ok(k.y===0 && distance(p,k)<1.5);
  assert.equal(game.target(),null);
});

test('повреждённые контрольные точки не позволяют пропустить начало истории',()=>{
  for(const bad of [null,{},'yard',{...stairsSave,version:2},{...stairsSave,stage:'won'},
    {...stairsSave,called:'false'}]){
    assert.equal(validWinterSave(bad),false);
    const {s}=session(bad);
    assert.ok(s.phase==='home' && !s.kettle && !s.open && !s.called);
  }
});

test('записка у холодильника и звонок Нины доступны до сцены у окна',()=>{
  const {s,use,walk,until,events,saves}=session();
  walk(-2.78,3.54);
  use('note');
  walk(-2.66,2.4);
  use('kettle');
  until(()=>s.ringing);
  assert.ok(events.includes('ring'));
  walk(-2,3);
  walk(-2,5);
  walk(-1,5);
  use('answer',flatSpots.phone);
  assert.ok(s.answered && !s.ringing);
  walk(-2,5);
  walk(-2,2);
  walk(-2.61,1.31);
  use('dishes');
  until(()=>s.dishes);
  assert.ok(session(saves.at(-1)).s.answered);
});

test('шум телевизора отвлекает вошедшего в квартиру, выключение света сохраняется',()=>{
  const {s,k,walk,use,until}=session({...stairsSave,lights:false});
  assert.equal(s.lights,false);
  walk(-2,3);
  walk(1.13,3);
  walk(1.13,1.35);
  use('tv');
  assert.ok(s.tv);
  walk(1.13,5.35);
  walk(-2.5,5.35);
  use('closet');
  until(()=>s.open);
  until(()=>!s.tv);
  assert.ok(s.hidden && !s.chase);
  assert.ok(k.x>.5 && k.z<2,'преследователь не подошёл к телевизору');
});

