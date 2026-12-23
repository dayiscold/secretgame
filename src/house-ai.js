import {doors} from './house-plan.js';

const at=(x,y,z)=>({x,y,z});
const copy=({x,y,z})=>({x,y,z});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const kitchen=at(-2,12,1),landing=at(.6,6,8.5);
const rooms=[kitchen,at(1.43,12,1.81),at(3.12,12,5.51),at(-1.85,12,5.2)];
const stairs=[landing,at(-1.12,6,8),at(.68,7.36,11.72),at(.42,9,8)];
const thresholds=Object.entries(doors).filter(([id])=>!['neighbour','exit'].includes(id));

// Investigation and pursuit share the same physical movement as Sergey.
// Only serializable facts persist between checkpoints. An unseen player
// leaves a last contact, never a live destination on the other side of a wall.
export function createAI(s,route,{cue=()=>{},tell=()=>{},caught=()=>{}}={}){
  const n=s.neighbor,p=s.player;
  const m=s.pursuit??={stage:null,goal:null,step:0,pause:0,seen:0,heard:0,
    search:0,patrol:0,hidden:null,waiting:0,shown:false,opening:null,openTime:0};
  function aim(goal,mode){
    m.goal=copy(goal);m.pause=0;s.aiMode=mode;s.chase=mode==='chase';
  }
  function noise(where,radius){
    if(!s.hunt||!where)return;
    const source=copy(where);
    // Sounds occur at a handset, a TV or a door. Approach the surface
    // on foot instead of attempting to climb the furniture.
    if(source.z<9 || Math.abs(source.x)>1.75)source.y=3*Math.round(source.y/3);
    const volume=radius*route.acoustic(n,source);
    if(distance(source,n)>volume)return;
    if(m.seen>0 && radius<16)return;
    if(!s.chase || radius>=16){
      const goal=route.approach(source);
      if(!goal)return;
      m.heard=2.2;
      if(!m.goal||distance(goal,m.goal)>.45||s.aiMode!=='investigate')aim(goal,'investigate');
    }
  }
  function sees(){
    const d=distance(n,p);
    const facing=((p.x-n.x)*Math.sin(n.yaw)+(p.z-n.z)*Math.cos(n.yaw))/(d||1);
    const lit=p.y===12&&p.z>=0&&p.z<7?s.lights:s.power;
    const range=s.torch?16:s.crouch?2.45:lit?9:5;
    return d<range && (facing>-.02 || d<1.23 || s.torch) && route.clear(n,p);
  }
  function sawHide(){return s.hunt && (sees() || m.seen>.75 && distance(n,p)<1.9 && route.clear(n,p));}
  function plan(){
    if(m.stage===s.stage)return;
    m.stage=s.stage;m.patrol=0;
    if(s.stage==='intruder'){
      // Entering the apartment reveals the room, not a hiding action
      // performed earlier behind the locked door.
      m.hidden=s.hidden;
      if(!m.heard)aim(kitchen,'investigate');
      m.pause=.63;
    }else if(s.stage==='search'){
      // The apartment door slams behind him. Inspect the stairwell.
      cue('slam',at(0,12,7));
      aim(landing,'search');
      s.hideSafe=false;
    }else if(s.stage==='latch'){
      aim(stairs[3],'search');
      m.pause=3;
    }else if(s.stage==='yard'){
      aim(at(0,0,-1.15),'search');
    }
  }
  function nextRoom(){
    const list=n.y>9.15 && s.stage!=='search'?rooms:stairs;
    if(s.stage==='yard')return at(-3,0,-3);
    return list[m.patrol++%list.length];
  }
  function inspect(){
    n.action='watch';m.goal=null;m.pause=s.chase?.73:2.4;
    s.chase=false;s.aiMode='search';
    m.heard=0;
  }
  function walk(dt){
    if(m.opening){
      n.action='knock';m.openTime-=dt;
      if(m.openTime<=0){
        s.doors[m.opening]=true;cue('door',n);m.opening=null;
      }
      return;
    }
    if(m.pause>0){
      m.pause-=dt;n.action='watch';n.yaw+=dt*.51;return;
    }
    if(!m.goal)aim(nextRoom(),'search');
    if(distance(m.goal,n)<.115){inspect();return;}
    const next=route.toward(n,m.goal,true);
    if(!next){inspect();return;}
    for(const [id,[x,y,z]] of thresholds){
      if(s.doors[id] || Math.abs(n.y-y+1.2)>.4 || Math.hypot(x-n.x,z-n.z)>1.17)continue;
      if(!route.clear(n,next)){
        m.opening=id;m.openTime=.68;n.action='knock';return;
      }
    }
    const dx=next.x-n.x,dz=next.z-n.z,d=Math.hypot(dx,dz);
    if(!d){inspect();return;}
    const rushing=s.stage==='yard'||(s.stage==='search' && (n.y>6.05 || s.hidden&&m.waiting>8))||
      (s.stage==='latch'&&m.shown);
    const speed=s.chase?3.29:rushing?2.98:s.aiMode==='investigate'?1.68:1.26;
    const step=Math.min(d,speed*dt),turn=Math.atan2(dx,dz)-n.yaw;
    n.yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*11);
    const {x,z}=n;
    route.move(n,dx*step/d,dz*step/d);
    const travel=Math.hypot(n.x-x,n.z-z);
    if(travel<.00001){inspect();return;}
    n.action=speed>2?'run':'walk';
    m.step-=travel;
    if(m.step<=0){m.step=speed>2?.87:.72;cue('boots',n);}
  }
  function update(dt){
    plan();
    n.anim+=dt;
    m.heard=Math.max(0,m.heard-dt);
    m.seen=Math.max(0,m.seen-dt);
    if(s.hidden!==m.hidden){
      m.hidden=s.hidden;m.waiting=0;
      if(s.hidden&&sawHide()){caught();return;}
    }
    if(!s.hidden&&sees()){
      if(!s.chase)cue('notice',n);
      // Throttle route changes, but never override a fresh sighting
      // with quiet ambient noises from an earlier room.
      if(!s.chase||!m.goal||distance(m.goal,p)>.24)aim(p,'chase');
      m.seen=1.1;
    }else if(s.chase && !m.seen)s.chase=false;
    if(s.stage==='latch'&&s.busy && p.y<.2 && p.z<2&&!m.shown){
      m.shown=true;cue('notice');aim(at(0,0,.64),'search');
    }
    if(s.hidden && !s.hideSafe){
      m.waiting+=dt;
      const third=s.stage==='search'&&p.y===6;
      const home=s.stage==='intruder'&&p.y===12;
      if((home || third) && m.waiting>(third?8:4.7) && !m.seen && !m.heard){
        if(home){
          // A distraction at the recorder puts him right across the
          // escape path from the bed. Let him move on before signalling.
          const clearExit=s.hidden==='bed'?distance(n,kitchen)<.65:n.z<3.86;
          if(clearExit){
            s.hideSafe=true;
            tell(s.hidden==='bed'?'Он ушёл на кухню. Можно вылезать.':'Он ушёл в комнату. Теперь можно выскользнуть.',4);
            m.pause=6.4;
          }else if(!m.goal||distance(m.goal,kitchen)>.1)aim(kitchen,'search');
        }else if(third){
          // The next checkpoint freezes him briefly. Wait until he's
          // physically on the upper flight, clear of either hiding place.
          if(!m.goal||distance(m.goal,stairs[3])>.1)aim(stairs[3],'search');
          if(n.y>=7.05){
            s.hideSafe=true;
            tell('Шаги удаляются. Сейчас!',4);
          }
        }
      }
    }
    walk(dt);
    const d=distance(n,p);
    if(!s.hidden && d<.82 && route.clear(n,p)){caught();return;}
    const danger=s.chase?1:Math.max(0,1-d/10)*route.acoustic(n,p)*.77;
    s.alarm+=(danger-s.alarm)*(1-Math.exp(-dt*3.1));
  }
  return {noise,update,sawHide};
}
