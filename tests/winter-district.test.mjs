import test from 'node:test';
import assert from 'node:assert/strict';
import {gate,stations,passable} from '../src/winter-district-plan.js';
import {directions,lineFree} from '../src/winter-path.js';
import {createStalker} from '../src/winter-stalker.js';
import {reach,snowPace} from '../src/winter-night.js';
import {windowDuration} from '../src/winter-game.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

test('Даже без обходов и времени на загадки эпизод длится минимум 20 минут',()=>{
  // Give the player a straight line through all obstacles and the maximum
  // interaction reach at both ends of each leg. Ignore the flat and the yard.
  let metres=0,last=gate;
  for(const stop of stations){
    metres+=distance(last,stop)-reach-(last===gate?0:reach);
    last=stop;
  }
  // One free initial sprint. Every subsequent second of running requires
  // recovery/burst seconds of walking, even with perfectly timed releases.
  const {walk,run,burst,recovery}=snowPace;
  const bestAverage=(run*burst+walk*recovery)/(burst+recovery);
  const minimum=windowDuration+burst+(metres-run*burst)/bestAverage;
  assert.ok(minimum>=20*60,`Минимум ${minimum} с`);
});

test('Все остановки достижимы от киоска, маршрут не пересекает здания, деревья и ограждения',()=>{
  let p=gate;
  for(const stop of stations){
    const path=directions(stop)(p);
    assert.ok(path.length>1,stop.id);
    for(const to of path.slice(1)){
      assert.ok(lineFree(p,to),stop.id);
      const n=Math.ceil(distance(p,to)*20);
      for(let j=1;j<=n;j++){
        assert.ok(passable(p.x+(to.x-p.x)*j/n,p.z+(to.z-p.z)*j/n),stop.id);
      }
      p=to;
    }
    assert.ok(distance(p,stop)<2.4,stop.id);
  }
  assert.equal(stations.at(-1).id,'bus');
});

test('Можно отойти от стены киоска, тонкий забор закрывает обзор и проход',()=>{
  const from={x:-113,z:96.74};
  assert.ok(passable(from.x,from.z));
  const path=directions(stations[0])(from);
  assert.ok(distance(path.at(-1),stations[0])<2.4);
  const a={x:-95,z:-11},b={x:-95,z:-9};
  assert.ok(passable(a.x,a.z)&&passable(b.x,b.z));
  assert.equal(lineFree(a,b,.015),false);
  assert.equal(lineFree(a,b,.25),false);
});

test('Патруль на всех участках появляется вдали от игрока и обходит препятствия',()=>{
  const s={player:{...gate},killer:{},district:{},pace:1.65};
  let notices=0,catches=0;
  const spawn=()=>createStalker(s,id=>{if(id==='notice')notices++;});
  for(const [index,stop] of stations.entries()){
    const p=s.player;
    Object.assign(s.district,{index,target:stop.id});
    const route=directions(stop)({...p});
    p.yaw=Math.atan2(p.x-route[1].x,p.z-route[1].z);
    let enemy=spawn();
    assert.ok(distance(s.killer,p)>12,stop.id);
    for(const waypoint of route.slice(1)){
      s.district.waypoint=waypoint;
      const n=Math.ceil(distance(p,waypoint)/s.pace*15);
      for(let j=n;j>0;j--){
        p.x+=(waypoint.x-p.x)/j;
        p.z+=(waypoint.z-p.z)/j;
        if(enemy.update(1/15)){
          catches++;
          enemy=spawn();
        }
        assert.ok(passable(s.killer.x,s.killer.z),stop.id);
      }
    }
  }
  assert.ok(notices>0,'Патруль должен замечать пешехода');
  assert.ok(catches<stations.length,'Даже без бега некоторые отрезки должны оставаться безопасными');
});
