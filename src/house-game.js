import {points,doors,hides,spawn,peephole} from './house-plan.js';
import {createRoute} from './house-route.js';
import {createAI} from './house-ai.js';
import {createStory} from './house-story.js';

export const houseSave='after-shift.neighbour.v1';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
function position(p){
  if(!Array.isArray(p))return p;
  const [x,y,z]=p;
  return {x,y,z};
}
export function validHouseSave(s){
  const point=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
  const actor=p=>point(p)&&[p.yaw,p.pitch].every(Number.isFinite);
  const record=obj=>obj&&typeof obj==='object'&&!Array.isArray(obj);
  return !!(s?.version===1 && s.phase==='play' && typeof s.stage==='string' && s.stage &&
    [s.time,s.elapsed,s.eyeHeight,s.effort,s.lean,s.motion,s.alarm,s.neighbor?.anim].every(Number.isFinite) &&
    actor(s.player) && actor(s.neighbor) && (!s.phoneAt||point(s.phoneAt)) &&
    record(s.flags) && record(s.doors) && Object.keys(doors).every(id=>typeof s.doors[id]==='boolean') &&
    Array.isArray(s.freeDoors) && s.freeDoors.every(id=>Object.hasOwn(doors,id)) &&
    Array.isArray(s.items) && s.items.every(item=>typeof item==='string') &&
    Array.isArray(s.messages) && s.messages.every(m=>typeof m?.text==='string'&&typeof m.name==='string') &&
    (s.hidden===null||Object.hasOwn(hides,s.hidden)) && createStory(s,{}).hasStage(s.stage));
}

// Single source for the listener, the flashlight and the view through doors.
export function eyes(s){
  if(s.peeking)return peephole;
  if(s.hidden){
    const h=hides[s.hidden];
    // Pivot around the slit between the doors so the view through it
    // stays centred when leaning to look down the corridor.
    const turn=s.lean*.42;
    const offset=Math.tan(turn)*(s.hidden==='storeHide'?.31:.092);
    return {...h,yaw:h.yaw+turn,pitch:h.pitch??0,
      x:h.x+offset*Math.cos(h.yaw),z:h.z-offset*Math.sin(h.yaw)};
  }
  const p=s.player;
  return {...p,y:p.y+s.eyeHeight};
}

export function createHouseGame(world,{sound=()=>{},store=()=>{}}={},checkpoint=null){
  const resume=validHouseSave(checkpoint);
  const s=resume?structuredClone(checkpoint):{
    version:1,phase:'play',time:0,elapsed:0,stage:'',chapter:'',flags:{},items:[],messages:[],unread:0,
    doors:Object.fromEntries(Object.keys(doors).map(id=>[id,false])),freeDoors:[],
    player:{pitch:0,yaw:0,...spawn},neighbor:{x:0,y:9,z:8,yaw:0,pitch:0,action:'idle',anim:0,visible:false},
    hidden:null,lean:0,peeking:false,torch:false,silent:false,crouch:false,power:true,lights:true,tv:false,
    chase:false,alarm:0,hunt:false,pace:0,motion:0,effort:1,eyeHeight:1.6,text:'',until:0,
    gesture:-10,shock:-10,phoneAt:null,alarmAt:0,busy:false
  };
  const p=s.player,n=s.neighbor;
  const route=createRoute(s,world.flatSolids,world.yardSolids);
  let conversation=null,task=null,steps=0,neighborSteps=0,ending=null;
  const cue=(id,where)=>{
    if(['break','notice','caught','blackout'].includes(id))s.shock=s.time;
    sound(id,position(where));
  };
  function tell(text,seconds=4){
    s.text=text;s.until=s.time+seconds;
  }
  function dialog(name,text,choices){
    conversation={name,text,choices};
    s.pace=0;
  }
  function choose(i){
    const option=conversation?.choices[i];
    if(!option)return;
    conversation=null;
    option[1]();
  }
  function hold(label,seconds,callback){
    task={label,seconds,left:seconds,callback};s.busy=true;
    s.pace=0;
  }
  function save(){
    const snapshot=structuredClone(s);
    snapshot.busy=false;
    store(snapshot);
  }
  function place(at,action='idle'){
    n.visible=!!at;
    s.destination=null;
    if(!at)return;
    Object.assign(n,position(at),{action,anim:0});
    n.yaw=Math.atan2(p.x-n.x,p.z-n.z);
  }
  function walk(at){s.destination=position(at);}
  function hunt(){
    s.hunt=true;n.visible=true;s.destination=null;s.peeking=false;
  }
  function caught(){
    if(s.phase!=='play')return;
    s.phase='caught';s.endTime=0;s.torch=false;s.text='';s.peeking=false;
    conversation=task=null;
    n.action='catch';n.anim=0;
    n.yaw=Math.atan2(p.x-n.x,p.z-n.z);
    cue('caught');
  }
  function win(title,lines){
    s.phase='won';s.pace=0;s.alarm=0;s.chase=false;
    ending={title,lines};
    cue('end');
  }
  const ai=createAI(s,route,{cue,tell,caught});
  function noise(where,radius){if(s.hunt)ai.noise(position(where),radius);}
  function sms(name,text){
    s.messages.push({name,text,time:s.time});
    s.unread++;
    const source=s.phoneAt??p;
    cue(s.silent?'buzz':'sms',source);
    noise(source,s.silent?1.1:9);
  }
  const story=createStory(s,{cue,tell,dialog,save,sms,place,walk,hunt,hold,win,noise});
  story.init(resume);

  function phone(id){
    if(conversation||task||s.phase!=='play'||s.phoneAt)return;
    if(id==='silent'){
      s.silent=!s.silent;cue('buzz');
    }else if(id==='alarm'){
      if(!s.hunt)return;
      if(s.hidden||s.peeking){tell('Надо положить его где-нибудь подальше от укрытия.');return;}
      s.phoneAt={x:p.x,y:p.y+.06,z:p.z};
      s.alarmAt=s.time+8;cue('phone');
      tell('Через восемь секунд зазвонит. Пора отходить.');
    }else story.phone(id);
  }

  function friendly(dt){
    if(!n.visible)return;
    n.anim+=dt;
    const dest=s.destination;
    if(dest){
      const next=route.toward(n,dest);
      if(next && distance(dest,n)>.13){
        const dx=next.x-n.x,dz=next.z-n.z,length=Math.hypot(dx,dz);
        const travel=Math.min(length,1.42*dt);
        if(length>.0001){
          const angle=Math.atan2(dx,dz)-n.yaw;
          n.yaw+=Math.atan2(Math.sin(angle),Math.cos(angle))*Math.min(1,dt*12);
          route.move(n,dx*travel/length,dz*travel/length);
          neighborSteps-=travel;
          if(neighborSteps<=0){cue('boots',n);neighborSteps=.73;}
          n.action='walk';return;
        }
      }
      n.action='idle';s.destination=null;
    }
    if(distance(n,p)<4){
      const look=s.peeking?peephole:p;
      const a=Math.atan2(look.x-n.x,look.z-n.z)-n.yaw;
      n.yaw+=Math.atan2(Math.sin(a),Math.cos(a))*Math.min(1,dt*4);
    }
  }

  function target(){
    if(s.phase!=='play'||conversation||task||s.hidden)return null;
    if(s.peeking)return {id:'back',label:'Отойти от двери'};
    const actions=story.targets();
    const available={};
    for(const id of s.freeDoors)available[id]=s.doors[id]?'Закрыть дверь':'Открыть дверь';
    if(!s.doors.flat && p.z<7 && p.y>11.8)available.peephole='Посмотреть в глазок';
    if(s.hunt||s.stage==='hide'){
      for(const id of Object.keys(hides))available[id]='Спрятаться';
    }
    if(s.phoneAt)available.pickup='Поднять телефон';
    Object.assign(available,actions);
    let best=null,score=Infinity;
    for(const [id,label] of Object.entries(available)){
      if(!label)continue;
      const at=id==='pickup'?s.phoneAt:position(points[id]);
      if(!at)continue;
      const x=at.x-p.x,z=at.z-p.z,d=Math.hypot(x,z);
      const door=Object.hasOwn(doors,id);
      if(d>(door?1.65:id==='pickup'?1.1:1.72)||Math.abs(at.y-p.y-1)>1.52)continue;
      const aim=-(x*Math.sin(p.yaw)+z*Math.cos(p.yaw))/(d||1);
      if(d>.52 && aim<.51)continue;
      if(!door && id!=='peephole' && !route.canReach(p,at))continue;
      const pitch=Math.atan2(at.y-p.y-s.eyeHeight,Math.max(d,.4));
      const v=d-.89*aim+.6*Math.abs(pitch-p.pitch)-(actions[id]?1.02:0);
      if(v<score){score=v;best={id,label};}
    }
    return best;
  }
  function use(){
    const item=target();
    if(!item)return;
    const {id}=item;
    s.gesture=s.time;
    if(id==='back'){s.peeking=false;return;}
    if(id==='pickup'){
      s.phoneAt=null;s.alarmAt=0;cue('phone');return;
    }
    if(story.targets()[id]){story.use(id);return;}
    if(id==='peephole'){s.peeking=true;s.torch=false;return;}
    if(Object.hasOwn(hides,id)){
      s.hidden=id;s.torch=false;s.lean=0;s.hideSafe=false;cue('creak');
      return;
    }
    if(s.freeDoors.includes(id)){
      s.doors[id]=!s.doors[id];cue('door',points[id]);noise(points[id],5);
    }
  }
  function leave(){
    if(!s.hidden)return;
    const h=hides[s.hidden];
    if(h.leave)Object.assign(p,h.leave);
    s.hidden=null;s.lean=0;cue('creak');noise(p,3);
  }
  function light(){
    if(!s.hidden&&!s.peeking&&s.phase==='play'&&!conversation){
      if(!s.flags.panel){tell('У меня пока нет фонаря.',2);return;}
      s.torch=!s.torch;cue('switch');noise(p,1.4);
    }
  }
  function move(dt,input){
    s.pace=0;
    if(s.hidden){
      s.lean+=((input.lean||0)-s.lean)*Math.min(1,dt*9);return;
    }
    if(s.peeking)return;
    p.yaw+=(input.turn||0)*2.22*dt;
    p.pitch=clamp(p.pitch+(input.look||0)*dt*1.52,-1.38,1.38);
    const f=input.forward||0,r=input.right||0,length=Math.hypot(f,r);
    s.crouch=!!input.crouch;
    s.eyeHeight+=((s.crouch?1.02:1.6)-s.eyeHeight)*Math.min(1,dt*12);
    if(s.effort>=.24)s.exhausted=false;
    const running=length&&input.run&&!s.crouch&&!s.exhausted&&s.effort>0;
    s.effort=clamp(s.effort+dt*(running?-.085:.15),0,1);
    if(!s.effort)s.exhausted=true;
    if(!length)return;
    const {x,z,yaw}=p;
    const step=(running?4.21:s.crouch?.94:1.84)*dt/length;
    route.move(p,(r*Math.cos(yaw)-f*Math.sin(yaw))*step,(-f*Math.cos(yaw)-r*Math.sin(yaw))*step);
    const travel=Math.hypot(p.x-x,p.z-z);
    s.pace=travel/dt;s.motion+=travel*4.32;
    steps-=travel;
    if(travel && steps<=0){
      const snow=p.y<.2 && p.z<0;
      cue(s.crouch?'soft':snow?'snow':'step',p);
      steps=running?.87:.68;
      noise(p,s.crouch?.9:running?13:4);
    }
  }
  function update(dt,input={}){
    if(conversation)return;
    if(s.phase==='caught'){
      s.endTime+=dt;n.anim+=dt;
      if(s.endTime>=1.14)s.phase='lost';
      return;
    }
    if(s.phase!=='play')return;
    s.time+=dt;s.elapsed+=dt;
    if(s.time>s.until)s.text='';
    if(s.phoneAt&&s.alarmAt&&s.time>=s.alarmAt){
      cue('ring',s.phoneAt);noise(s.phoneAt,24);s.alarmAt=0;
    }
    if(task){
      task.left-=dt;
      if(input.forward||input.right){
        task=null;s.busy=false;tell('Надо остановиться.',1.4);
      }else if(task.left<=0){
        const {callback}=task;task=null;s.busy=false;callback();
      }
    }else move(dt,input);
    if(!conversation&&s.phase==='play')story.update(dt);
    if(conversation||s.phase!=='play')return;
    if(s.hunt)ai.update(dt);
    else friendly(dt);
  }
  return {state:s,route,update,use,target,leave,light,phone,choose,save,
    objective:()=>story.objective(),get conversation(){return conversation;},
    get ending(){return ending;},get task(){return task;}};
}
