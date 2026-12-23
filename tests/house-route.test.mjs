import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from 'three';
import {spawn,points,doors,hides} from '../src/house-plan.js';
import {createRoute} from '../src/house-route.js';
import {createAI} from '../src/house-ai.js';
import {flatSolids} from '../src/winter-flat.js';
import {buildWinterYard} from '../src/winter-yard.js';

const yard=buildWinterYard(new Scene(),'integrated',{year:2004}).solids;
const all=Object.fromEntries(Object.keys(doors).map(d=>[d,true]));
const at=(x,y,z)=>({x,y,z});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const scene=(player={...spawn})=>{
  const s={player,neighbor:{...at(0,12,7.83),yaw:Math.PI,anim:0},doors:{...all},
    phase:'play',stage:'intruder',time:0,hidden:null,hunt:true,alarm:0,lights:true,power:true};
  const r=createRoute(s,flatSolids,yard);
  const cues=[];
  const ai=createAI(s,r,{cue:id=>cues.push(id),caught:()=>{s.phase='lost';}});
  function wait(seconds,fps=60){
    for(let i=0;i<seconds*fps && s.phase==='play';i++){
      s.time+=1/fps;ai.update(1/fps);
    }
  }
  function walk(goal,{run=false,fps=60,noise=false}={}){
    let step=0;
    for(let i=0;i<fps*39;i++){
      if(distance(goal,player)<.09)return;
      const to=r.toward(player,goal);
      assert.ok(to,'Потерян путь к '+JSON.stringify(goal));
      const dx=to.x-player.x,dz=to.z-player.z;
      const scale=Math.min(1,(run?4.21:1.84)/fps/Math.hypot(dx,dz));
      r.move(player,dx*scale,dz*scale);
      if(noise){
        if((step-=Math.hypot(dx,dz)*scale)<=0){ai.noise(player,run?13:4);step=.8;}
        wait(1/fps,fps);
        assert.equal(s.phase,'play','Пойман у '+JSON.stringify(player));
      }
    }
    assert.fail('Застрял у '+JSON.stringify(player)+' по пути к '+JSON.stringify(goal));
  }
  return {r,s,ai,wait,walk,cues};
};

test('Лестница соединяет все восемь маршей в обе стороны, включая балкон и две квартиры',()=>{
  const {s,r,walk}=scene();
  for(let i=0;i<=4;i++)walk(at(.1,i*3,8.35));
  walk(at(1.8,12,-.75));
  walk(at(3.1,12,5.5));
  for(let i=4;i>=0;i--){
    walk(at(.1,i*3,8.35));
    if(i===2){walk(hides.closet3.leave);walk(hides.storeHide.leave);}
  }
  walk(at(9,0,-8.4));walk(at(-10.25,0,-4.8));
  assert.equal(r.ground(1,9.3,12),null);
  assert.equal(r.ground(-1,9.3,0),null);
  assert.equal(r.ground(0,11,1),null);
  assert.equal(r.ground(1.8,-1.3,12),null);
  assert.equal(r.ground(0,8.1,s.player.y),0);
});

test('Каждый предмет можно осмотреть с доступной позиции на своём этаже',()=>{
  const {r}=scene();
  for(const [id,point] of Object.entries(points)){
    const [x,y,z]=point,level=3*Math.round((y-1.25)/3);
    let ok=false;
    for(let i=-8;i<=8&&!ok;i++)for(let j=-8;j<=8&&!ok;j++){
      const p=at(x+.2*i,level,z+.2*j);
      if(Math.hypot(i,j)<=8 && r.ground(p.x,p.z,level)===level && r.canReach(p,point))ok=true;
    }
    assert.ok(ok,id);
  }
  for(const {leave:p} of Object.values(hides))assert.equal(r.ground(p.x,p.z,p.y),p.y);
});

test('Открытая дверь меняет доступность и слышимость, перекрытия исключают видимость',()=>{
  const {s,r}=scene(),inside=at(0,12,6),outside=at(0,12,8),below=at(0,9,8);
  assert.ok(r.clear(inside,outside));
  s.doors.flat=false;
  assert.ok(!r.clear(inside,outside));
  assert.ok(r.acoustic(inside,outside)<1);
  assert.equal(r.toward(inside,outside),null);
  assert.ok(!r.clear(outside,below));
  assert.ok(r.acoustic(inside,below)<r.acoustic(inside,outside));
  s.doors.flat=true;
  assert.deepEqual(r.toward(inside,outside),outside);
});

test('Вход в шкаф на глазах у соседа заканчивается поимкой, шум зовёт в другое помещение',()=>{
  const {s,ai,wait}=scene(at(0,12,5.6));
  wait(.25);assert.ok(s.chase);
  s.hidden='closet';wait(.2);assert.equal(s.phase,'lost');
  const other=scene(at(-2,12,1));
  other.wait(.1);other.ai.noise(at(1.4,12,2.1),16);
  other.wait(4);
  assert.ok(other.s.neighbor.x>.65);
  assert.equal(other.s.phase,'play');
});

test('Стул у магнитофона мешает ходить, но не мешает дотянуться до кассеты',()=>{
  const {s,r,walk}=scene(at(2.34,12,2.1));
  assert.ok(r.canReach(s.player,points.tape));
  assert.equal(r.ground(2.34,2.95,12),null);
  assert.equal(r.ground(2.34,2.95,6),6);
  r.move(s.player,0,.85);
  assert.ok(s.player.z<2.52);
  walk(at(1.3,12,3.8));
  s.flags={chair:true};
  walk(at(2.34,12,2.95));
  assert.equal(r.ground(.93,.35,0),null);
  assert.ok(r.canReach(at(.42,0,1.12),points.latch));
});

test('Свет на лестнице не выдаёт игрока в тёмной комнате, фонарь выдаёт',()=>{
  const {s,wait}=scene(at(1.13,12,.43));
  Object.assign(s.neighbor,at(1.13,12,6.1));
  s.lights=false;
  wait(.05);
  assert.equal(s.chase,false);
  s.torch=true;
  wait(.05);
  assert.equal(s.chase,true);
});

for(const id of ['tv','tape'])test('Сосед подходит к источнику звука за мебелью · '+id,()=>{
  const {s,ai,wait}=scene(at(0,0,-1));
  const source=at(...points[id]);
  ai.noise(source,20);
  wait(4.7,30);
  const n=s.neighbor;
  assert.equal(n.y,12);
  assert.ok(Math.hypot(n.x-source.x,n.z-source.z)<.75);
});

test('Взломщик не видел, как игрок спрятался под кроватью до открытия двери',()=>{
  const {s,ai,wait,walk}=scene({...hides.bed.leave});
  s.hidden='bed';
  ai.noise(at(...points.tape),21);
  wait(9,30);
  assert.equal(s.phase,'play');
  assert.equal(s.hideSafe,true);
  assert.ok(s.neighbor.x<-.5);
  s.hidden=null;s.stage='escape';
  walk(at(0,12,7.7),{run:true,noise:true,fps:30});
});

test('Сигнал покинуть кладовку даётся после ухода соседа с площадки',()=>{
  const {s,wait}=scene({...hides.storeHide.leave});
  s.stage='search';s.hidden='storeHide';
  wait(7.96,30);
  // Model arrival at the doorway just before the eight-second mark.
  Object.assign(s.neighbor,at(-1.98,6,8.2));
  wait(.1,30);
  assert.ok(!s.hideSafe);
  wait(4,30);
  assert.ok(s.hideSafe);
  assert.ok(s.neighbor.y>=7.05);
});

for(const fps of [30,60])test('Побег после двух укрытий, '+fps+' кадров/с',()=>{
  const {s,wait,walk}=scene({...hides.closet.leave});
  s.hidden='closet';wait(7,fps);
  assert.equal(s.hideSafe,true);
  s.hidden=null;s.stage='escape';
  const action={run:true,noise:true,fps};
  walk(at(0,12,7.7),action);
  s.stage='search';walk(hides.storeHide.leave,action);
  s.hidden='storeHide';wait(14,fps);
  assert.equal(s.phase,'play');
  assert.equal(s.hideSafe,true);
  s.stage='latch';s.hidden=null;
  walk(at(.42,0,1.12),action);
  s.busy=true;wait(2.4,fps);
  s.stage='yard';s.busy=false;
  walk(at(-10,0,-5),action);
  assert.equal(s.phase,'play');
});
