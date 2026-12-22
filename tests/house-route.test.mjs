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
