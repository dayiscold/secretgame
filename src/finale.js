import { createFloorMonsters } from './monsters.js';
import { monsterState, showMonster } from './lan-monsters.js';
import { monsterSeesPlayer, MONSTER_SCREAM_DISTANCE, MONSTER_SCREAM_INTERVAL } from './horror.js';

// Keep the original three LAN slots stable. Only the current circuit can hunt.
const patrols=[
  {step:'drain',variant:3,points:[[37,18.02],[46,18.02],[46,17.58],[37,17.58]],speed:1.28,chase:3.25},
  {step:'exitRelease',variant:4,points:[[25.75,26.45],[25.75,36.98],[26.35,36.98],[26.35,26.45]],speed:1.1,chase:3.1},
  {step:'reconcile',variant:5,points:[[53,39.96],[66,39.96],[66,40.48],[53,40.48]],speed:.85,chase:2.95},
];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const at=(x,z)=>({x,y:0,z});
const sightRange=light=>light?9:4;
const catchRange=.65;

export function createFinale(world,scene,audio){
  const actors=patrols.map(({points,...patrol})=>{
    const monster=createFloorMonsters(patrol.variant);
    scene.add(monster.body);
    return {...patrol,points:points.map(p=>at(...p)),monster};
  });
  let active=false, actor=null, grace=0, caughtVariant=3, screamCooldown=0, pursuitCryCooldown=0;

  function setActive(value){
    if(active===value)return;
    active=value;
    actor=null;
    for(const a of actors)a.monster.body.visible=false;
  }
  function selectPatrol(next){
    if(actor)actor.monster.body.visible=false;
    actor=next;
    grace=5;screamCooldown=0;pursuitCryCooldown=0;
    if(actor)Object.assign(actor,{seen:null,diversion:null,backtrack:[],wait:0,foot:0,sight:0,pose:0,walked:false,huntTime:0});
  }
  function update(dt,player,{step,players=[player],hidden,light,moving,running,crouch}){
    if(!active)return false;
    const a=actors.find(p=>p.step===step);
    if(actor!==a)selectPatrol(a);
    if(!a)return false; // The exit relay has disconnected the last patrol.
    const body=a.monster.body, pos=body.position;
    if(!body.visible){
      const start=a.points.findIndex(point=>players.every(p=>world.floorAt(p.y)!==3 || distance(point,p)>=6));
      if(start<0)return false;
      pos.copy(a.points[start]);
      a.next=(start+1)%a.points.length;
      body.visible=true;
    }
    grace=Math.max(0,grace-dt);
    screamCooldown=Math.max(0,screamCooldown-dt);
    pursuitCryCooldown=Math.max(0,pursuitCryCooldown-dt);
    const target={...player,floor:3};
    const range=distance(pos,player);
    a.sight-=dt;
    a.wait=Math.max(0,a.wait-dt);
    if(a.sight<=0){
      a.sight=.17;
      const noise=moving ? running?10:crouch?1.5:5 : 0;
      if(!hidden && grace===0 && !a.diversion && a.wait===0 &&
        range<Math.max(noise,sightRange(light)) && world.visibleTarget(pos,target)){
        if(!a.seen && range>=MONSTER_SCREAM_DISTANCE+2 && pursuitCryCooldown===0){
          audio.play('pursuitCry',{x:pos.x,y:pos.y+1.25,z:pos.z},3,a.variant);
          pursuitCryCooldown=8;
        }
        a.seen=at(player.x,player.z);
      }
    }
    if(a.seen){
      a.huntTime+=dt;
      if(a.huntTime>=9){a.seen=null;a.wait=8;}
    }else a.huntTime=0;
    const marker=a.points[a.next], destination=a.diversion||a.seen||a.backtrack.at(-1)||marker;
    const dist=distance(pos,destination);
    const speed=a.seen?a.chase:a.speed;
    let walked=false;
    if(dist>.18){
      const stride=Math.min(dist,dt*speed)/dist;
      const next=world.move(pos.x,pos.z,pos.y,(destination.x-pos.x)*stride,(destination.z-pos.z)*stride,
        a.seen&&!hidden ? door=>audio.play('door',door) : undefined);
      if(next.y<.3 && distance(pos,next)>.001){
        if((a.seen || a.diversion) && (!a.backtrack.length || distance(pos,a.backtrack.at(-1))>.35))
          a.backtrack.push(at(pos.x,pos.z));
        body.rotation.y=Math.atan2(next.x-pos.x,next.z-pos.z);
        pos.copy(next);walked=true;
      }
    }
    const near=distance(pos,player);
    if(a.seen && !hidden && Math.abs(player.y-pos.y)<.65 && near<MONSTER_SCREAM_DISTANCE && world.visibleTarget(pos,target)){
      if(near<catchRange){
        caughtVariant=a.variant;
        return true;
      }
      if(walked && screamCooldown===0){
        audio.play('scream',{x:pos.x,y:pos.y+1.25,z:pos.z},3,a.variant);
        screamCooldown=MONSTER_SCREAM_INTERVAL;
      }
    }
    if(!walked || dist<=.18){
      if(a.diversion){a.diversion=null;a.wait=Math.max(a.wait,4);}
      else if(a.seen){a.seen=null;a.wait=4;}
      else if(a.backtrack.length)a.backtrack.pop();
      else a.next=(a.next+1)%a.points.length;
    }
    if(a.seen && hidden && dist<.8){a.seen=null;a.wait=4;}
    a.pose+=dt;
    a.monster.animate(a.pose,walked,Boolean(a.seen));
    a.walked=walked;
    a.foot-=dt;
    if(walked && range<20 && a.foot<=0){
      audio.play('stalk',pos,3,a.variant);
      a.foot=(a.seen?.48:.78)+(a.variant-3)*.10;
    }
    return false;
  }
  function distract(target){
    if(!actor?.monster.body.visible)return;
    const a=actor, pos=a.monster.body.position;
    a.seen=null;a.wait=12;
    a.diversion=distance(pos,target)<18 && world.visibleTarget(pos,{...target,floor:3})
      ?at(target.x,target.z):a.points[a.next];
  }
  function witnessHide(player,{light=false}={}){
    if(!actor || grace>0 || actor.wait>0 || actor.diversion)return null;
    const body=actor.monster.body;
    if(distance(player,body.position)>=sightRange(light))return null;
    return monsterSeesPlayer(world,body,player,{light,hunting:Boolean(actor.seen)})?actor.variant:null;
  }
  return {setActive,update,distract,witnessHide,
    get caughtVariant(){return caughtVariant;},
    networkState:()=>actors.map(a=>{
      const state=monsterState(a.monster,a.walked);
      return state && {...state,floor:3,variant:a.variant,hunting:Boolean(a.seen)};
    }),
    sync(states,dt,time){for(const [i,a] of actors.entries())showMonster(a.monster,states?.[i],dt,time+i*.7);},
    dispose(){for(const a of actors)a.monster.dispose();}};
}
