const separation=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const position=({x,y,z})=>({x,y,z});
const catchDistance=.79;
export const MONSTER_SCREAM_DISTANCE=2.5;
export const MONSTER_SCREAM_INTERVAL=6;
const burstDuration=.72;

export function monsterSeesPlayer(world,body,player,{light=false,hunting=false}={}){
  if(!body.visible || !player)return false;
  const floor=world.floorAt(player.y), from=body.position;
  if(world.floorAt(from.y)!==floor)return false;
  const range=separation(from,player);
  if(range>=(light?(hunting?23:15):6.5))return false;
  const yaw=body.rotation.y;
  const facing=(player.x-from.x)*Math.sin(yaw)+(player.z-from.z)*Math.cos(yaw);
  return (hunting || range<2.1 || facing>range*(light?-.18:.16)) &&
    world.visibleTarget?.(from,{...player,floor})!==false;
}

export function createHorror(world,entity,audio,ui,random=Math.random){
  const body=entity.body;
  const floorOf=y=>world.floorAt(y);
  let state,history,route,rest,episode,attention,silence,obstructed,lastFloor,step,sight,seen;
  let anomalyIn,lastEvent,distraction,heartbeat,screamCooldown;
  let patrolIn,waitForLeg,searchAnchor,investigateIn;
  let pursuitSpeed,burstIn,burstLeft,threshold;
  function reset(){
    state='quiet';history=[];route=[];rest=14;episode=0;attention=0;silence=0;obstructed=0;
    lastFloor=null;step=0;sight=0;seen=false;anomalyIn=15;lastEvent=-1;distraction=0;heartbeat=0;
    screamCooldown=0;patrolIn=12+random()*11;waitForLeg=0;searchAnchor=null;investigateIn=0;
    pursuitSpeed=0;burstIn=0;burstLeft=0;
    body.visible=false;
  }
  function leave(delay){
    state='quiet';route=[];rest=delay;attention=0;obstructed=0;body.visible=false;
    patrolIn=6+random()*13;
  }
  function floorModel(y){
    const floor=floorOf(y);
    if(floor!==lastFloor){lastFloor=floor;entity.selectFloor(floor);}
  }
  function walkableSpawn(player,front){
    if(!world.canStand || !world.move)return null;
    const offsets=front?[0,.38,-.38,.8,-.8]:[0,.38,-.38,.8,-.8,Math.PI/2,-Math.PI/2];
    for(const range of [9,7,5])for(const offset of offsets){
      const angle=player.yaw+offset+(front?Math.PI:0);
      const p={x:player.x+Math.sin(angle)*range,y:player.y,z:player.z+Math.cos(angle)*range};
      if(world.canStand(p) && separation(world.move(p.x,p.z,p.y,player.x-p.x,player.z-p.z),player)<.09)return p;
    }
    return null;
  }
  function canWalk(from,to){
    return separation(world.move(from.x,from.z,from.y,to.x-from.x,to.z-from.z),to)<.09;
  }
  function showAt(start){
    body.position.set(start.x,start.y,start.z);
    floorModel(start.y);body.visible=true;step=0;sight=0;seen=false;
  }
  function begin(next,path){
    state=next;route=path;episode=0;obstructed=0;silence=0;waitForLeg=0;
    if(next==='pursuit'){
      pursuitSpeed=1.85;burstIn=.45;burstLeft=0;
      const {x,y,z}=body.position;
      audio.play('pursuitCry',{x,y:y+1.25,z},floorOf(y));
    }
  }
  function startPursuit(player){
    const floor=floorOf(player.y);
    const index=history.findLastIndex(p=>floorOf(p.y)===floor && separation(p,player)>8 &&
      world.canStand?.(p)!==false);
    const start=index>=0?history[index]:walkableSpawn(player,false);
    if(!start)return false;
    showAt(start);
    body.rotation.y=Math.atan2(player.x-start.x,player.z-start.z);
    begin('pursuit',index>=0?history.slice(index+1):[position(player)]);
    audio.play('door',start);
    return true;
  }
  function chooseLeg(origin,anchor,ranges){
    const heading=Math.floor(random()*16);
    for(let i=0;i<16;i++){
      const angle=(heading+i)*Math.PI/8, range=ranges[i%ranges.length];
      const point={x:origin.x+Math.sin(angle)*range,y:origin.y,z:origin.z+Math.cos(angle)*range};
      if((!anchor || separation(point,anchor)<5.5) && canWalk(origin,point))return point;
    }
    return null;
  }
  function startPatrol(player){
    const floor=floorOf(player.y), heading=random()*Math.PI*2;
    const near=history.filter(p=>floorOf(p.y)===floor && separation(p,player)>8 && separation(p,player)<18);
    const offset=Math.floor(random()*near.length);
    const candidates=[...near.slice(offset),...near.slice(0,offset)];
    for(let i=0;i<16;i++){
      const angle=heading+i*Math.PI/8, range=i%2===0?10:13;
      candidates.push({x:player.x+Math.sin(angle)*range,y:player.y,z:player.z+Math.cos(angle)*range});
    }
    for(const p of candidates){
      if(!world.canStand?.(p))continue;
      const inView=-(p.x-player.x)*Math.sin(player.yaw)-(p.z-player.z)*Math.cos(player.yaw);
      if(inView>separation(p,player)*.22 && world.visibleTarget(player,{...p,floor}))continue;
      const leg=chooseLeg(p,null,[5,3.8,2.4]);
      if(!leg)continue;
      begin('patrol',[leg]);
      showAt(p);
      body.rotation.y=Math.atan2(leg.x-p.x,leg.z-p.z);
      return true;
    }
    return false;
  }
  // Start out of sight on the inside of a real, open door. Keep a walkable
  // route to the threshold, so hiding here never requires passing a wall.
  function lieInWait(player){
    if(!world.observerDoor || random()>.48)return false;
    for(const door of world.observerDoor(player)){
      if(!world.canStand(door) || separation(door,player)>10 || !canWalk(door,player))continue;
      const {x,z}=door.normal;
      for(const side of [.96,-.96,1.35,-1.35]){
        const cover={x:door.x+z*side,y:door.y,z:door.z-x*side,floor:door.floor};
        if(!world.canStand(cover) || world.visibleTarget(player,cover) || !canWalk(cover,door))continue;
        threshold=position(door);
        showAt(cover);
        body.rotation.y=Math.atan2(-x,-z);
        begin('ambush',[]);
        return true;
      }
    }
    return false;
  }
  // A patrol outside a closed office may have no player trail on its side.
  // Probe the approach only. The actual crossing uses follow() and the door
  // collider, so planning a route never opens doors from a distance.
  function throughDoor(from,to,floor){
    if(!world.roomAt)return [];
    const origin=world.roomAt(from),destination=world.roomAt(to);
    if(origin===destination || (origin && destination))return [];
    const room=origin||destination;
    let best=[],cost=Infinity;
    for(const door of world.targets){
      if(door.type!=='door' || door.floor!==floor || door.room!==room || door.campaignOnly || !door.normal)continue;
      const {x,z,normal}=door;
      const offset=origin ? .68 : -.68;
      const near={x:x+normal.x*offset,z:z+normal.z*offset,y:from.y};
      const far={x:x-normal.x*offset,z:z-normal.z*offset,y:to.y};
      const distance=separation(from,near)+separation(far,to);
      if(distance>=cost || !world.canStand(far) || !canWalk(from,near))continue;
      best=canWalk(far,to)?[near,far,position(to)]:[near,far];
      cost=distance;
    }
    return best;
  }
  function routeTo(player){
    const from=body.position, floor=floorOf(from.y);
    if(floorOf(player.y)!==floor)return [];
    if(canWalk(from,player))return [position(player)];
    let checks=0;
    for(let i=history.length-1;i>=0 && checks<5;i--){
      const p=history[i], range=separation(from,p);
      if(range>6 || floorOf(p.y)!==floor)continue;
      checks++;
      if(canWalk(from,p))return history.slice(i);
    }
    return throughDoor(from,player,floor);
  }
  function beginSearch(path){
    searchAnchor=position(path.at(-1)||body.position);
    begin('search',path);
  }
  function anomaly(player,phase){
    const choices=phase===1?[0,1,2]:[0,1,2,3,4,5];
    const pool=choices.filter(event=>event!==lastEvent);
    const event=pool[Math.floor(random()*pool.length)];
    lastEvent=event;
    const local=world.targets.filter(t=>t.floor===floorOf(player.y) && separation(t,player)>4 && separation(t,player)<18);
    const phone=local.find(t=>t.type==='diversion'||t.type==='nightPhone');
    const behind={x:player.x+Math.sin(player.yaw)*4,y:player.y+.55,z:player.z+Math.cos(player.yaw)*4};
    const source=local[Math.floor(random()*local.length)]||behind;
    switch(event){
      case 0:audio.play('ring',phone||source);break;
      case 1:
        audio.play('stalk',behind,floorOf(player.y));
        break;
      case 2:audio.play('relay',source);break;
      case 3:{
        const door=world.anomaly?.('door',player);
        if(door)audio.play('door',door,door.floor);
        break;
      }
      case 4:{
        const shifted=world.anomaly?.('shift',player);
        if(shifted)audio.play('shift',shifted,shifted.floor);
        break;
      }
      case 5:{
        const glimpse=state==='quiet' && walkableSpawn(player,true);
        if(!glimpse){audio.play('stalk',behind,floorOf(player.y));break;}
        body.position.set(glimpse.x,glimpse.y,glimpse.z);
        body.rotation.y=Math.atan2(player.x-glimpse.x,player.z-glimpse.z);
        floorModel(glimpse.y);body.visible=true;state='glimpse';episode=0;
        break;
      }
    }
  }
  function follow(dt,speed){
    let remaining=dt*speed,walked=false;
    while(route.length && remaining>.001){
      const dest=route[0], from=body.position, distance=separation(from,dest);
      if(distance<.025){route.shift();continue;}
      const stride=Math.min(remaining,distance),dx=(dest.x-from.x)*stride/distance,dz=(dest.z-from.z)*stride/distance;
      const next=world.move(from.x,from.z,from.y,dx,dz,door=>audio.play('door',door));
      const progress=distance-separation(next,dest);
      if(progress>stride*.12){
        body.rotation.y=Math.atan2(next.x-from.x,next.z-from.z);
        from.copy(next);floorModel(next.y);
        remaining-=stride;obstructed=0;walked=true;
        if(separation(next,dest)<.035)route.shift();
      }else{
        obstructed+=dt;
        break;
      }
    }
    entity.animate(episode,walked,state==='pursuit',state==='pursuit' && burstLeft>0);
    return walked;
  }
  function roam(dt){
    if(route.length && obstructed<1.2)return;
    if(waitForLeg===0){
      route=[];obstructed=0;
      waitForLeg=.45+random()*1.1;
    }
    waitForLeg=Math.max(0,waitForLeg-dt);
    body.rotation.y+=dt*(state==='search'?1.65:.8);
    if(waitForLeg>0)return;
    const leg=state==='search'
      ?chooseLeg(body.position,searchAnchor,[2.1,3.8,1.3])
      :chooseLeg(body.position,null,[5.5,4,2.2]);
    if(leg)route=[leg];
  }
  function update(dt,player,{phase=1,moving=false,running=false,crouch=false,light=false,hidden=false,directing=false}={}){
    episode+=dt;
    screamCooldown=Math.max(0,screamCooldown-dt);
    if(!hidden && (!history.length || separation(history.at(-1),player)>.38)){
      history.push(position(player));
      if(history.length>235)history.shift();
    }
    if(state==='quiet'){
      if(directing)return false;
      anomalyIn-=dt;
      if(anomalyIn<=0 && !hidden){
        anomaly(player,phase);
        anomalyIn=(phase===4?16:27)+random()*22;
      }
      rest=Math.max(0,rest-dt);
      distraction=Math.max(0,distraction-dt);
      if(phase<2 || state!=='quiet' || rest>0 || distraction>0 || hidden)return false;
      const noise=moving ? running?2.45:crouch?.12:.79 : 0;
      attention=Math.max(0,attention+dt*(noise+(light?.34:0)-.30));
      if(attention>(phase===4?7:phase===2?15:11)){
        if(!lieInWait(player) && !startPursuit(player))rest=1.2;
      }else{
        patrolIn-=dt;
        if(patrolIn<=0 && !lieInWait(player) && !startPatrol(player))patrolIn=3+random()*5;
      }
      return false;
    }
    if(state==='glimpse'){
      entity.animate(episode,false);
      if(episode>1.15 || light && episode>.55 || separation(body.position,player)<5)leave(8);
      return false;
    }
    const range=separation(body.position,player);
    const floor=floorOf(player.y),sameFloor=floorOf(body.position.y)===floor;
    const hearing=lastFloor===3?1.12:lastFloor===5?.82:1;
    const noiseRange=running?23:crouch?2.6:10;
    const hear=moving && range<hearing*noiseRange*(sameFloor?1:.55);
    sight-=dt;
    const sense=sight<=0;
    if(sense){
      seen=!hidden && monsterSeesPlayer(world,body,player,{light,hunting:state==='pursuit'});
      sight=state==='pursuit'?.105:.18;
    }
    investigateIn=Math.max(0,investigateIn-dt);
    if(state==='ambush'){
      entity.animate(episode,false);
      if(episode>10 || !sameFloor){leave(8);return false;}
      if(!hidden && episode>.55 && (hear || seen || range<3.8 || light && range<9)){
        begin('observe',[threshold]);
        audio.play('heavyBreath',body.position,floor);
      }
      return false;
    }
    if(state==='observe'){
      if(route.length)follow(dt,1.55);
      else{
        if(!hidden && sameFloor)body.rotation.y=Math.atan2(player.x-body.position.x,player.z-body.position.z);
        entity.animate(episode,false);
      }
      if(episode>1.46 && seen && !hidden && sameFloor && !route.length){
        const path=routeTo(player);
        if(path.length)begin('pursuit',path);
      }
      if(episode>4 || obstructed>.8)beginSearch([]);
      return false;
    }
    if(state!=='distracted' && state!=='pursuit' && !hidden && sense){
      if(seen){
        const path=routeTo(player);
        begin('pursuit',path.length?path:[position(player)]);
      }else if(hear && sameFloor && investigateIn===0){
        investigateIn=.8;
        const path=routeTo(player);
        if(path.length){
          if(state==='investigate')route=path;
          else begin('investigate',path);
        }
      }
    }
    if(state==='pursuit' && !hidden && (hear || seen)){
      silence=0;
      const last=route.at(-1)||body.position;
      if(sense && seen && range<7 && canWalk(body.position,player)){
        route=[position(player)];
      }else if(separation(last,player)>.30){
        const trailIndex=history.findLastIndex(p=>separation(last,p)<.65);
        if(trailIndex>=0)route.push(...history.slice(trailIndex+1));
        else if(sameFloor && seen)route.push(position(player));
        if(route.length>245)route.length=245;
      }
    }else if(state==='pursuit')silence+=dt;
    if(state==='patrol' || state==='search')roam(dt);
    let speed=state==='investigate'?2.15:state==='search'?1.42:state==='patrol'?1.3:2.4;
    if(state==='pursuit'){
      const baseSpeed=(lastFloor===5?-.15:lastFloor===3?.08:0)+(phase===4?3.55:3.42);
      burstLeft=Math.max(0,burstLeft-dt);
      burstIn=Math.max(0,burstIn-dt);
      if(sense && seen && burstIn===0 && range>catchDistance && range<3.2 &&
        canWalk(body.position,player)){
        burstLeft=burstDuration;
        burstIn=3.1+random()*1.25;
      }
      pursuitSpeed+=(baseSpeed-pursuitSpeed)*(1-Math.exp(-dt*3.5));
      speed=pursuitSpeed+(burstLeft>0 ? .50+.75*burstLeft/burstDuration : 0);
    }
    const walked=follow(dt,speed);
    step-=dt;
    if(step<=0 && walked){
      audio.play('stalk',body.position,floorOf(body.position.y));
      step=(state==='pursuit'?(burstLeft>0?.25:.41):.98)+(lastFloor===5?.12:0);
    }
    heartbeat-=dt;
    if(range<7 && state==='pursuit' && heartbeat<=0){audio.play('pulse');heartbeat=.42+range*.075;}
    if(state==='distracted' && (episode>12 || !route.length || obstructed>3))leave(20);
    if(state==='patrol' && episode>19)leave(11+random()*10);
    if(state==='search' && episode>9)leave(19+random()*15);
    if(state==='investigate' && (episode>13.5 || !route.length || obstructed>1.8))beginSearch([]);
    if(state==='pursuit' && (silence>(hidden?2.1:5.6) || obstructed>3.2)){
      beginSearch(obstructed>3.2?[]:route);
    }
    if(state==='pursuit' && !hidden){
      const near=separation(body.position,player);
      if(near<catchDistance && floorOf(body.position.y)===floor && world.visibleTarget(body.position,{...player,floor}))return true;
      if(near>=catchDistance && near<MONSTER_SCREAM_DISTANCE && screamCooldown===0 &&
        floorOf(body.position.y)===floor && world.visibleTarget(body.position,{...player,floor})){
        const {x,y,z}=body.position;
        audio.play('scream',{x,y:y+1.25,z},floor);
        screamCooldown=MONSTER_SCREAM_INTERVAL;
      }
    }
    return false;
  }
  function distract(target){
    if(state==='quiet' || state==='glimpse'){leave(15);distraction=22;return;}
    const last=history.findLastIndex(p=>separation(p,target)<2.5);
    const first=history.findLastIndex(p=>separation(p,body.position)<1.1);
    const path=first<last?history.slice(Math.max(first,0),last+1):history.slice(last,first+1).reverse();
    route=first<0 || last<0 ? [position(target)] : [...path,position(target)];
    state='distracted';episode=0;obstructed=0;
  }
  function arriveByLift(player){
    // Break the trace at a teleport. An active search continues on the old floor.
    history=[position(player)];
    if(state==='pursuit' || state==='investigate')beginSearch([]);
    if(state==='quiet')rest=Math.max(rest,8);
  }
  reset();
  return {reset,update,distract,arriveByLift,
    witnessHide(player,{light=false}={}){
      return state!=='glimpse' && monsterSeesPlayer(world,body,player,{light,hunting:state==='pursuit'});
    },
    forcePursuit(player){
      return state==='pursuit' && floorOf(body.position.y)===floorOf(player.y) || startPursuit(player);
    },
    targetChanged(){history=[];sight=0;seen=false;},
    get state(){return state;}};
}
