// Stage non-lethal encounters in world metres. Paths are checked against
// the same solid walls, doors and furniture as player motion.
const range=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
const facing=(p,q)=>((p.x-q.x)*Math.sin(p.yaw)+(p.z-q.z)*Math.cos(p.yaw))/Math.max(.01,range(p,q));
const lerp=(a,b,t)=>a+(b-a)*t;
const towards=(p,q,t)=>({x:lerp(p.x,q.x,t),y:lerp(p.y,q.y,t),z:lerp(p.z,q.z,t)});
function windowImage(world,player,room,floor){
  // Reflect a point just behind the observer in the actual pane plane.
  // Its virtual image is only visible through the glazing. The real side stays empty.
  const dx=-Math.sin(player.yaw),dz=-Math.cos(player.yaw);
  let best=null, nearest=6;
  for(const pane of world.panes??[]){
    if(pane.room!==room || pane.floor!==floor)continue;
    const {x,z,nx,nz,ux,uz,w}=pane;
    const incidence=dx*nx+dz*nz;
    if(Math.abs(incidence)<.65)continue;
    const d=((x-player.x)*nx+(z-player.z)*nz)/incidence;
    if(d<.38 || d>nearest)continue;
    const u=(player.x+dx*d-x)*ux+(player.z+dz*d-z)*uz;
    if(Math.abs(u)>w/2-.38)continue;
    const real={x:player.x-dx*1.1,z:player.z-dz*1.1};
    const offset=2*((x-real.x)*nx+(z-real.z)*nz);
    const image={x:real.x+nx*offset,y:player.y,z:real.z+nz*offset};
    if(facing(player,image)<.8)continue;
    const fraction=(offset/2-1.1*incidence)/(offset/2-1.1*incidence+offset/2);
    const hit=towards(player,image,fraction);
    if(Math.abs((hit.x-x)*ux+(hit.z-z)*uz)>w/2-.26)continue;
    nearest=d;best=image;
  }
  return best;
}

export function stageContext(world,player,signals={}){
  const p={...player}, floor=world.floorAt(p.y),room=world.roomAt?.(p);
  const view=q=>world.visibleTarget?.(p,{...q,floor})!==false;
  function ray(length,angle=0){
    const a=p.yaw+angle;
    const dest={x:p.x-Math.sin(a)*length,y:p.y,z:p.z-Math.cos(a)*length};
    if(!world.canStand?.(dest))return;
    const moved=world.move(p.x,p.z,p.y,dest.x-p.x,dest.z-p.z);
    if(range(dest,moved)<.06 && Math.abs(moved.y-p.y)<.2)return dest;
  }
  function fixture(test,max=5){
    return world.targets.find(q=>q.floor===floor && test(q) && range(p,q)<max && facing(p,q)>.7 && view(q));
  }
  const floorPoint=q=>q && {x:q.x,y:(floor-3)*3.6,z:q.z};
  const hide=fixture(q=>q.type==='hide' && q.hideView?.y-(floor-3)*3.6<.8);
  const desk=hide && floorPoint(hide.hideView);
  const phone=floorPoint(fixture(q=>['nightPhone','silentPhone','diversion','echoConsole'].includes(q.type),7));
  const door=world.observerDoor?.(p).find(q=>facing(p,q)>.66 && range(p,q)<9 &&
    world.canStand(q) && range(world.move(q.x,q.z,q.y,p.x-q.x,p.z-q.z),p)<.09);
  const near=ray(1.7),ahead=ray(4.5),far=ray(9.5),behind=ray(2.1,Math.PI);
  const passenger=signals.lift && (behind || near || ray(1) || ray(2,Math.PI/2) || ray(2,-Math.PI/2));
  const window=room && Math.abs(signals.pitch??0)<.38 && windowImage(world,p,room,floor);
  const left=ray(2.8,-1.03),right=ray(2.8,1.03);
  const stair=world.stairRoute && [0,1].flatMap(i=>world.stairRoute(floor,floor===5?4:floor+1,i))
    .find(q=>Math.abs(p.y-q.y)<.25 && range(p,q)>2 && range(p,q)<7 && facing(p,q)>.72 && view(q));
  return {p,floor,room,near,ahead,far,behind,window,door,desk,phone,left,right,stair,passenger,...signals};
}

// Each cue has its own timing, spatial source and movement. A dash follows
// the current player, whereas an apparition crossing a hall misses on purpose.
const beat=(action,seconds,sound,to)=>({action,seconds,sound,to});
const rush=(seconds=.52)=>beat('rush',seconds,'stampede','player');
const watch=(seconds,sound)=>beat('watch',seconds,sound);
const pause=(seconds,sound)=>beat(null,seconds,sound);
const scene=(id,weight,anchor,beats,impact='ambush')=>({id,weight,anchor,beats,impact});
export const scareScenes=[
  scene('behind',3,c=>c.moving && c.behind,()=>[
    pause(.26,'heavyBreath'),watch(.68,'whisper'),beat('contort',.24,'growl'),rush(.22)]),
  scene('doorway',12,c=>c.door,()=>[
    beat('peek',1.25,'creak'),pause(.36),beat('peek',.21,'knock'),rush(.56)]),
  scene('ceiling',5,c=>!c.room && c.near && c.ahead,c=>[
    beat('ceiling',1.64,'scrape',c.near),beat('drop',.72,'growl'),beat('rise',.32,'metal'),rush(.19)]),
  scene('underDesk',15,c=>c.desk,()=>[
    beat('crawl',.72,'sob'),beat('crawl',.65,'scrape','player'),beat('rise',.33,'growl')]),
  scene('glass',20,c=>c.window,()=>[
    watch(1.48,'heavyBreath'),beat('contort',.29,'scrape'),beat('peek',.29,'scream')],'reflection'),
  scene('deadAir',7,c=>c.calm>12 && c.near,()=>[
    pause(5.1),beat('contort',.22,'heavyBreath'),rush(.14)]),
  scene('longHall',9,c=>!c.room && c.far,()=>[
    watch(2.24,'sob'),beat('contort',.42,'growl'),rush(.94)]),
  scene('lightOut',10,c=>c.extinguished && (c.ahead||c.near),()=>[
    pause(.54,'click'),beat('stalk',.61,'scrape','player'),pause(.28),rush(.26)]),
  scene('overtake',8,c=>c.sprint>1.3 && c.ahead && c.behind,c=>[
    beat('rush',.88,'stampede',c.ahead),beat('contort',.3,'growl'),rush(.32)]),
  scene('lowEyes',9,c=>c.crouch && c.ahead,()=>[
    beat('crawl',1.26,'heavyBreath','player'),beat('rise',.31,'scrape'),beat('contort',.19,'metal')]),
  scene('passenger',15,c=>c.passenger,()=>[
    pause(.38,'lift'),beat('rise',.63,'scrape'),beat('peek',.48,'whisper'),rush(.24)]),
  scene('release',14,c=>c.unhidden && (c.near||c.behind),()=>[
    pause(.82,'knock'),beat('rise',.55,'heavyBreath'),beat('contort',.22,'growl'),rush(.16)]),
  scene('wrongNumber',12,c=>c.phone,()=>[
    pause(1.1,'ring'),beat('contort',.63,'sob'),pause(.31,'click'),rush(.3)]),
  scene('landing',12,c=>c.stair,()=>[
    beat('crawl',.77,'scrape'),beat('rise',.84,'heavyBreath'),rush(.43)]),
  scene('blindSide',5,c=>c.turned && (c.left||c.right),()=>[
    beat('peek',.53,'whisper'),beat('contort',.47,'metal'),rush(.27)]),
  scene('brokenNeck',4,c=>c.idle>3 && c.ahead,()=>[
    watch(.62),beat('contort',1.14,'scrape'),pause(.32,'knock'),beat('contort',.26,'growl'),rush(.19)]),
  scene('beam',6,c=>c.beam>5 && c.near && c.ahead,c=>[
    watch(.64,'heavyBreath'),pause(.38,'static'),beat('watch',.36,'stalk',c.near),rush(.24)]),
  scene('drawer',12,c=>c.storage && (c.left||c.right||c.behind),()=>[
    pause(.43,'shift'),beat('crawl',.46,'knock'),beat('rise',.66,'growl'),rush(.25)]),
  scene('crossing',4,c=>c.right && c.left,c=>[
    beat('rush',.81,'stampede',c.right),pause(.44),beat('peek',.38,'scrape')],'glimpse'),
  scene('emptyRoom',4,c=>c.behind,()=>[
    pause(1.13,'knock'),pause(1.1,'sob'),pause(.4,'falseSteps')],'false'),
  scene('cutMusic',3,c=>c.near,()=>[pause(2.5),pause(.7,'creak')],'false'),
  scene('farAway',4,c=>c.far||c.ahead,()=>[
    pause(.94,'distantCry'),pause(.63,'scrape'),pause(.66,'stalk')],'false'),
];

export function playScene(def,context,{actor,audio,world,impact}){
  const beats=def.beats(context);
  let pos=def.anchor(context),origin=pos,elapsed=0,index=0,time=0;
  const floor=context.floor;
  const reflection=def.impact==='reflection';
  const inFurniture=def.id==='underDesk'||def.id==='wrongNumber';
  if(def.id==='deadAir'||def.id==='cutMusic')audio.hush?.(beats[0].seconds+.16);
  function update(dt,player){
    const current=beats[index];
    if(!current)return false;
    if(world.floorAt(player.y)!==floor || range(context.p,player)>10 ||
      reflection && facing(player,pos)<.69){
      actor.hide();return false;
    }
    if(elapsed===0 && current.sound){
      const source=reflection?{x:player.x+Math.sin(player.yaw),y:player.y+1.6,z:player.z+Math.cos(player.yaw)}:
        {...pos,y:pos.y+(current.action==='ceiling'?2.9:current.action==='crawl'?.3:1.45)};
      audio.play(current.sound,source,floor);
    }
    elapsed+=dt;time+=dt;
    const t=Math.min(1,elapsed/current.seconds);
    if(current.to){
      const chasing=current.to==='player';
      const dest=chasing?player:current.to;
      const close=chasing?Math.max(0,1-.48/Math.max(.01,range(origin,dest))):1;
      const goal=towards(origin,dest,close*(current.action==='rush'?t*t:t));
      pos=inFurniture?goal:world.move(pos.x,pos.z,pos.y,goal.x-pos.x,goal.z-pos.z);
    }
    if(current.action){
      const gaze=current.to && current.to!=='player' && range(pos,current.to)>.02?current.to:player;
      const yaw=Math.atan2(gaze.x-pos.x,gaze.z-pos.z);
      // Lean around the jamb from inside the room, then step into the opening.
      const jamb=def.id==='doorway' && current.action==='peek'?.57:0;
      actor.pose({floor,x:pos.x-jamb*Math.cos(yaw),y:pos.y+(current.action==='ceiling'?3.08:0),z:pos.z+jamb*Math.sin(yaw),
        yaw,action:current.action,t,time,reflection});
    }else actor.hide();
    if(t<1)return true;
    origin=pos;elapsed=0;
    if(++index<beats.length)return true;
    actor.hide();
    if(!reflection && def.impact!=='false' && (def.impact==='glimpse' || range(pos,player)<1.25) &&
      world.visibleTarget?.(player,{...pos,floor})!==false)
      impact(floor,def.impact,def.id);
    return false;
  }
  return {id:def.id,update};
}
