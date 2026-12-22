import {stations,passable} from './winter-district-plan.js';
import {lineFree as clear} from './winter-path.js';

const radius=.25;
const point=({x,z})=>({x,z});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

// A one-metre lattice for the static district. Test a cell only when an
// actual search reaches it. Start/end connectors and shortcuts are continuous.
const width=241,count=width*211,cells=new Int8Array(count);
const id=(x,z)=>x+120+(z+105)*width;
const location=k=>({x:k%width-120,z:Math.floor(k/width)-105});
function free(k){
  if(!cells[k]){
    const {x,z}=location(k);
    cells[k]=passable(x,z,radius)?1:-1;
  }
  return cells[k]>0;
}
function connector(p){
  const x=Math.round(p.x),z=Math.round(p.z);
  let best=-1,score=Infinity;
  for(let i=x-2;i<=x+2;i++)for(let j=z-2;j<=z+2;j++){
    const key=id(i,j),d=(p.x-i)**2+(p.z-j)**2;
    if(Math.abs(i)>=120 || Math.abs(j)>=105 || d>=score || !free(key))continue;
    if(clear(p,{x:i,z:j},radius)){best=key;score=d;}
  }
  return best;
}

// Reuse the A* scratch arrays between searches. The heap may contain stale
// entries after a better path to a cell is found, so close on removal.
const cost=new Float32Array(count),parent=new Int32Array(count),closed=new Uint8Array(count);
const neighbors=[-1,1,-width,width,-width-1,-width+1,width-1,width+1];
function route(a,b){
  if(!passable(b.x,b.z,radius))return [];
  if(clear(a,b,radius))return [point(b)];
  const from=connector(a),to=connector(b);
  if(from<0 || to<0)return [];
  const end=location(to),heap=[];
  function push(key){
    const p=location(key),dx=Math.abs(p.x-end.x),dz=Math.abs(p.z-end.z);
    const f=cost[key]+10*Math.max(dx,dz)+4*Math.min(dx,dz);
    let i=heap.length;
    while(i>0){
      const up=(i-1)>>1;
      if(heap[up].f<=f)break;
      heap[i]=heap[up];i=up;
    }
    heap[i]={key,f};
  }
  function pop(){
    const first=heap[0],tail=heap.pop();
    if(heap.length){
      let i=0;
      while(2*i+1<heap.length){
        let next=2*i+1;
        if(next+1<heap.length && heap[next+1].f<heap[next].f)next++;
        if(tail.f<=heap[next].f)break;
        heap[i]=heap[next];i=next;
      }
      heap[i]=tail;
    }
    return first.key;
  }
  cost.fill(Infinity);closed.fill(0);cost[from]=0;push(from);
  while(heap.length){
    const k=pop();
    if(k===to){
      const reversed=[point(b)];
      for(let node=k;node!==from;node=parent[node])reversed.push(location(node));
      reversed.push(location(from));
      const result=[];
      let last=a;
      for(let i=reversed.length-1;i>=0;){
        if(!clear(last,reversed[i],radius))return [];
        while(i>0 && clear(last,reversed[i-1],radius))i--;
        last=reversed[i--];result.push(last);
      }
      return result;
    }
    if(closed[k])continue;
    closed[k]=1;
    for(const delta of neighbors){
      const next=k+delta,diagonal=Math.abs(delta)!==1 && Math.abs(delta)!==width;
      const newCost=cost[k]+(diagonal?14:10);
      if(closed[next] || newCost>=cost[next] || !free(next))continue;
      if(diagonal){
        const row=Math.sign(delta)*width;
        if(!free(k+row) || !free(next-row))continue;
      }
      parent[next]=k;cost[next]=newCost;push(next);
    }
  }
  return [];
}

export function createStalker(s,cue=()=>{}){
  const {killer}=s;
  let stage=s.district.index,mode='patrol',path=[],grace=5,scan=0,steps=0;
  let lost=0,hunt=0,search=0,pause=0,nextPlan=0,attention=0,lastKnown=null;
  let seed=381+stage*193;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  function target(){
    return stations.find(place=>place.id===s.district.target);
  }
  function nearby(origin,angle,r){
    return {x:origin.x+Math.sin(angle)*r,z:origin.z+Math.cos(angle)*r};
  }
  function start(){
    const p=s.player,goal=target();
    for(let i=0;i<48;i++){
      const a=p.yaw+.37*i*(i%2?-1:1);
      const at=nearby(p,a,24+random()*11);
      if(!passable(at.x,at.z,.5) || goal && distance(at,goal)<12)continue;
      if(route(at,p).length)return at;
    }
    // At a narrow gate the radial samples may all land on buildings.
    for(let r=19;r>=1;r-=2)for(let i=0;i<24;i++){
      const at=nearby(p,i*Math.PI/12,r);
      if(passable(at.x,at.z) && clear(at,p,radius))return at;
    }
    return point(p);
  }
  const spawn=start();
  Object.assign(killer,spawn,{y:0,yaw:Math.atan2(s.player.x-spawn.x,s.player.z-spawn.z),action:'idle',anim:0});
  s.chase=false;s.alarm=0;

  function redirect(end){
    const next=route(killer,end);
    if(!next.length)return false;
    path=next;pause=0;return true;
  }
  function withdraw(seconds){
    mode='retreat';s.chase=false;grace=seconds;attention=0;scan=0;
    path=[];lastKnown=null;pause=0;
    const p=s.player,heading=Math.atan2(killer.x-p.x,killer.z-p.z);
    for(let i=0;i<20;i++){
      const end=nearby(killer,heading+.34*i*(i%2?-1:1),13+random()*6);
      if(distance(p,end)>12 && redirect(end))break;
    }
  }
  function patrol(){
    // Pick a street in the current quarter, never the player's exact
    // coordinates. Keep the approach to each active stop clear.
    const p=s.player,goal=target();
    // Patrol ahead of the next junction, so a moving player occasionally
    // crosses his path even if the previous stop left him far behind.
    const ahead=s.pace>1 && s.district.waypoint;
    const center=ahead?nearby(p,Math.atan2(ahead.x-p.x,ahead.z-p.z),16):p;
    const sector={x:Math.round(center.x/24)*24,z:Math.round(center.z/24)*24};
    for(let i=0;i<26;i++){
      const end=nearby(sector,random()*2*Math.PI,9+random()*15);
      if(distance(end,killer)<13 || goal && distance(end,goal)<12 || distance(end,p)<7)continue;
      if(redirect(end))return;
    }
    pause=1.2;
  }
  function sweep(){
    for(let i=0;i<12;i++){
      const end=nearby(lastKnown,random()*2*Math.PI,3+random()*5);
      if(distance(end,killer)>2 && redirect(end))return;
    }
    pause=.75;
  }
  function investigate(){
    mode='search';s.chase=false;search=9+random()*4;attention=0;
  }
  function sense(dt,d){
    const p=s.player,running=s.pace>2.45 && !s.crouch;
    const facing=((p.x-killer.x)*Math.sin(killer.yaw)+(p.z-killer.z)*Math.cos(killer.yaw))/(d||1);
    const visible=d<42 && clear(killer,p,.015);
    const range=s.torch?31:running?22:s.crouch?6.2:14;
    const seen=visible && d<range && (d<2 || facing>.20 || s.torch && d<12 || s.chase && facing>-.33);
    const volume=s.noise>0?42:running?22:s.pace>.16 && !s.crouch?6:0;
    const heard=d<volume*(visible?1:.63);
    const noticed=seen || heard;
    if(noticed){
      const displaced=!lastKnown || distance(lastKnown,p)>.72;
      lastKnown=point(p);
      if(displaced || !path.length && d>1)redirect(lastKnown);
      if(!s.chase && mode!=='search')investigate();
      if(!s.chase)search=10;
    }
    attention=seen?Math.min(1,attention+dt*(d<4?5:s.torch?2.45:1.55)):Math.max(0,attention-dt*1.6);
    if(!s.chase && seen && (attention>=1 || d<1.6)){
      s.chase=true;mode='hunt';hunt=0;cue('notice');
    }
    if(s.chase && noticed)lost=0;
  }
  function walk(dt,speed){
    let remaining=speed*dt;
    while(path.length && remaining>0){
      const dest=path[0],d=distance(killer,dest);
      if(!d){path.shift();continue;}
      const step=Math.min(d,remaining);
      const yaw=Math.atan2(dest.x-killer.x,dest.z-killer.z);
      const delta=yaw-killer.yaw;
      killer.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*Math.min(1,dt*10);
      killer.x+=(dest.x-killer.x)*step/d;
      killer.z+=(dest.z-killer.z)*step/d;
      steps-=step;remaining-=step;
      if(d<=step)path.shift();
    }
    killer.action=speed>2.2?'run':'walk';
    if(steps<=0){
      if(distance(killer,s.player)<25)cue('boots',killer);
      steps=.72;
    }
  }
  function tick(dt){
    killer.anim+=dt;
    if(stage!==s.district.index){
      stage=s.district.index;
      withdraw(8);
    }
    const d=distance(killer,s.player);
    grace=Math.max(0,grace-dt);
    pause=Math.max(0,pause-dt);
    nextPlan-=dt;
    if(mode==='retreat' && !grace){mode='patrol';path=[];}
    if(!grace){
      scan-=dt;
      if(scan<=0){sense(.125,d);scan=.125;}
      if(s.chase){
        hunt+=dt;lost+=dt;
        if(d<.89 && clear(killer,s.player,.025))return true;
        if(hunt>11+Math.min(stage*.19,2.4))withdraw(9);
        else if(lost>3.2)investigate();
      }else if(mode==='search'){
        search-=dt;
        if(search<=0)withdraw(6);
      }
    }
    if(mode==='patrol' && !pause && (!path.length || nextPlan<=0 && d>38)){
      patrol();nextPlan=13;
    }else if(mode==='search' && !path.length && !pause)sweep();
    if(path.length){
      const speed=s.chase?2.65+Math.min(.29,.021*stage):mode==='search'?1.84:mode==='retreat'?1.63:d>35?2.35:1.54;
      walk(dt,speed);
      if(!path.length)pause=mode==='search'?1.38:.64;
    }else{
      killer.action='watch';killer.yaw+=dt*(mode==='search'?1.08:.53);
    }
    const targetAlarm=grace?0:s.chase?1:Math.max(0,1-d/26)*(mode==='search'?.87:.42);
    s.alarm+=(targetAlarm-s.alarm)*(1-Math.exp(-dt*3.4));
    return false;
  }
  return {update(dt){
    while(dt>0){
      const step=Math.min(dt,.08);
      if(tick(step))return true;
      dt-=step;
    }
    return false;
  }};
}
