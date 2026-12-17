import { createAmbushActor } from './ambush-actor.js';
import { playScene, scareScenes, stageContext } from './scare-scenes.js';

// Keep a rolling memory across rooms. A scarce location (e.g. the lift)
// gets a better chance while it is available, never a guaranteed trigger.
export function chooseScene(context,history,random){
  const candidates=scareScenes.filter(def=>
    (context.phase>=2 || def.impact==='false' || def.id==='crossing' || def.id==='glass') &&
    def.id!==history.at(-1) && def.anchor(context));
  const fresh=candidates.filter(def=>!history.includes(def.id));
  const pool=fresh.length?fresh:candidates.filter(def=>!history.slice(-3).includes(def.id));
  const weights=pool.map(def=>{
    const fake=def.impact==='false';
    const previousFake=scareScenes.some(s=>s.id===history.at(-1) && s.impact==='false');
    return def.weight*(fake?(previousFake?.22:1):1)*(def.id==='behind' && context.entered?2:1);
  });
  let draw=random()*weights.reduce((a,b)=>a+b,0);
  return pool.find((_,i)=>(draw-=weights[i])<0);
}

export function createHorrorDirector(world,scene,audio,impact,random=Math.random){
  let actor,active,history,until,clock,check,sprint,beam,idle,turn,lastYaw,location,calm,events,grace;
  function reset(){
    actor?.hide();active=null;history=[];events={};
    clock=check=sprint=beam=idle=turn=calm=grace=0;
    location=lastYaw=undefined;
    until=10+random()*8;
  }
  function note(name){
    if(name==='shock'){
      actor?.hide();active=null;calm=0;
      until=Math.max(until,clock+13+random()*9);
    }else events[name]=clock+3.5;
  }
  function update(dt,player,controls){
    const {phase,moving,running,crouch,light,pitch=0,blocked,hidden}=controls;
    clock+=dt;
    const yaw=player.yaw;
    const delta=yaw-(lastYaw??yaw);
    turn=turn*Math.exp(-dt*3)+Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)));
    if(turn>1.18){note('turned');turn=0;}
    lastYaw=yaw;
    if(blocked || hidden || phase>=5){
      if(active){actor.hide();active=null;}
      sprint=beam=idle=calm=0;
      if(!hidden)until=Math.max(until,clock+4);
      return;
    }
    if(active){
      if(!active.update(dt,player)){
        active=null;calm=0;
        grace=clock+1.4;
      }
      return;
    }
    calm+=dt;
    sprint=moving && running?sprint+dt:0;
    idle=moving?0:idle+dt;
    beam=light?beam+dt:0;
    if(clock<until || clock<check || Math.abs(pitch)>1 || !world.canStand || !world.move)return;
    check=clock+.38+random()*.32;
    const here=world.roomAt?.(player)??world.floorAt(player.y);
    if(location!==undefined && here!==location)note('entered');
    location=here;
    const recent=name=>events[name]>clock;
    const tension=(clock-until)*.043+phase*.045+Math.min(.18,sprint*.07+idle*.018);
    if(random()>Math.min(.94,tension+(Object.values(events).some(t=>t>clock)?.28:0)))return;
    const context=stageContext(world,player,{phase,moving,crouch,pitch,sprint,idle,beam,calm,
      ...Object.fromEntries(Object.keys(events).map(k=>[k,recent(k)]))});
    const def=chooseScene(context,history,random);
    if(!def)return;
    actor??=createAmbushActor(scene);
    active=playScene(def,context,{actor,audio,world,impact});
    history.push(def.id);
    if(history.length>7)history.shift();
    events={};
    until=clock+(def.impact==='false'?10:22)+random()*17;
  }
  reset();
  return {update,note,reset,dispose(){actor?.dispose();},
    get active(){return active?.id;},
    get busy(){return Boolean(active) || clock<grace;}};
}
