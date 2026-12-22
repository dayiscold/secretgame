import * as THREE from 'three';
import { acquireSkin } from './monster-skin.js';
import { face } from './monster-face.js';
import { sculptBody } from './monster-body.js';
import { trackFeet } from './floor-contact.js';

const { smoothstep, clamp, damp, lerp }=THREE.MathUtils;
const tau=Math.PI*2;
const gaitProfiles={
  3: {pace:.99, rush:1.55, stride:.115, reach:.205, lift:.082, weight:.012, lean:.19},
  4: {pace:.77, rush:1.36, stride:.125, reach:.213, lift:.065, weight:.018, lean:.27},
  5: {pace:.67, rush:1.22, stride:.146, reach:.24, lift:.054, weight:.026, lean:.34},
};

// Each floor keeps its own model, with the same articulated pose controls.
export function createFloorMonsters(fixedVariant) {
  const body=new THREE.Group();
  body.name='floor-monster';
  body.visible=false;
  const surface=acquireSkin();
  const resources=new Set([surface]);
  const dermis={map:surface.map,bumpMap:surface.bumpMap,bumpScale:surface.bumpScale};
  function material(color, roughness=.88, options={}) {
    const result=new THREE.MeshStandardMaterial({color,roughness,...options});
    resources.add(result);
    return result;
  }
  function joint(parent,x,y,z) {
    const group=new THREE.Group();
    group.position.set(x,y,z);
    parent.add(group);
    return group;
  }
  function model(floor,tint,width){
    const tools={material,resources,joint,dermis};
    const rig=sculptBody(floor,tools);
    rig.mouth=face(rig.head,new THREE.Color(tint),width,floor,tools);
    return rig;
  }
  const factories=new Map([[3,()=>model(3,0xb8ac9e,.104)],[4,()=>model(4,0x968870,.099)],[5,()=>model(5,0x798474,.167)]]);
  const variants=new Map([...factories].filter(([floor])=>fixedVariant==null || floor===fixedVariant)
    .map(([floor,create])=>{
      const variant=create();
      variant.model.visible=false;
      variant.model.userData.floor=floor;
      body.add(variant.model);
      return [floor,{...variant,floor,time:null,phase:0,walk:0,hunt:0,reach:0}];
    }));
  let active;
  function selectFloor(floor){
    const next=variants.get(floor)??variants.get(fixedVariant??3);
    if(active)active.model.visible=false;
    active=next;
    trackFeet(body,active);
    active.model.visible=true;
    body.userData.floor=active.floor;
    body.userData.monster=active.model.name;
  }
  function poseLeg({hipHeight,upper,lower,thigh,knee,ankle,sole},phase,stance,reach,lift,walk,hunt,bend){
    const planted=phase<stance;
    const travel=planted?phase/stance:(phase-stance)/(1-stance);
    const swing=planted?0:Math.sin(travel*Math.PI);
    thigh.position.y=hipHeight-walk*(.012+hunt*.027)-.16*bend;
    const drop=thigh.position.y-sole-walk*lift*swing;
    const limit=Math.sqrt(Math.max(0,(upper+lower-.002)**2-drop**2));
    const wanted=walk*reach*(planted?1-2*travel:2*smoothstep(travel,0,1)-1);
    const forward=clamp(wanted,-limit,limit);
    const distance=Math.hypot(drop,forward);
    const angle=Math.acos(clamp((upper**2+distance**2-lower**2)/(2*upper*distance),-1,1));
    thigh.rotation.x=Math.atan2(-forward,drop)-angle;
    knee.rotation.x=Math.PI-Math.acos(clamp((upper**2+lower**2-distance**2)/(2*upper*lower),-1,1));
    ankle.rotation.x=-thigh.rotation.x-knee.rotation.x+.20*swing*walk;
  }
  function animate(time,moving,hunting=false,lunging=false,stoop=0) {
    const {floor,torso,head,mouth,arms,legs}=active;
    const style=gaitProfiles[floor];
    const heavy=floor===5, aged=floor===4;
    const dt=active.time===null || time<active.time ? 1/30 : Math.min(.09,time-active.time);
    active.time=time;
    body.userData.lunging=lunging;
    const walk=active.walk=damp(active.walk,+moving,moving?11:15,dt);
    const hunt=active.hunt=damp(active.hunt,+hunting,hunting?13:7,dt);
    const lunge=active.reach=damp(active.reach,+lunging,lunging?16:6,dt);
    active.phase=(active.phase+dt*(lerp(style.pace,style.rush,hunt)+lunge*.51)*walk)%1;
    const phase=active.phase, gait=phase*tau;
    const sway=Math.sin(gait)*walk;
    const landing=Math.cos(gait*2)*walk;
    const scan=Math.sin(time*(aged?.72:1.13));
    const glance=smoothstep(scan,.72,.92)*(1-hunt);
    torso.rotation.z=(heavy?.047:aged?-.041:.018)+sway*(heavy?.052:aged?.032:.019)+glance*.033;
    torso.rotation.x=(heavy?.104:aged?.061:.013)+hunt*style.lean+landing*style.weight+.24*lunge;
    torso.rotation.y=sway*(heavy?.055:.068)*(1+hunt*.43);
    torso.position.y=(heavy?.83:.91)-.015*walk-landing*style.weight;
    head.rotation.z=(aged?-.17:heavy?.10:-.065)+glance*(heavy?-.17:.26)-sway*.029+lunge*.047*Math.sin(time*29);
    head.rotation.x=(heavy?.13:aged?.10:.034)-hunt*style.lean*.81-landing*.025-.23*lunge;
    head.rotation.y=(aged?.115:heavy?-.052:0)+glance*(aged?-.43:.30)-torso.rotation.y*.77;
    const bend=aged?clamp(stoop,0,1):0;
    if(bend){
      torso.rotation.x=lerp(torso.rotation.x,1.91,bend);
      torso.position.y-=.29*bend;
      head.rotation.x=lerp(head.rotation.x,-1.84+.04*Math.sin(time*3),bend);
      head.rotation.z=lerp(head.rotation.z,-.46+.11*Math.sin(time*2),bend);
      head.rotation.y*=1-bend;
    }
    if(bend)active.drape(bend);
    else active.drape?.(1,true);
    const opening=hunt*.42+lunge*(.8+.15*Math.sin(time*18))+bend*.87;
    mouth.jaw.scale.y=mouth.height*(1+.58*opening);
    mouth.jaw.position.y=mouth.center-mouth.height*.48*opening;
    const stance=lerp(heavy?.68:.64,.54,hunt);
    const reach=lerp(style.stride,style.reach,hunt);
    for(const [i,{axis,elbow,wrist}] of arms.entries()){
      const side=i===0?-1:1, dominant=i===(aged?1:0);
      const pendulum=Math.cos(gait+i*Math.PI)*walk;
      const rest=(1-hunt)*(1-lunge),tremor=Math.sin(time*(aged?6.6:2.7)+i);
      const raised=aged && dominant;
      axis.rotation.x=rest*(raised?-.23:dominant?.19:-.11)+pendulum*lerp(.18,.37,hunt)-hunt*(dominant?(heavy?.55:.43):.085)
        -lunge*(dominant?.62:.35);
      axis.rotation.z=side*((heavy?.21:aged?.13:.105)+(heavy?.14:.03)*hunt)+pendulum*.024;
      elbow.rotation.x=-(.13+Math.max(0,-pendulum)*.24+hunt*(dominant?.32:.56))+.35*lunge
        -rest*(raised?1.03:dominant?.23:heavy?.36:.088);
      elbow.rotation.z=-side*rest*(raised?.45:heavy?.24:.19);
      wrist.rotation.x=rest*((raised?.81:.26)+.066*tremor)-pendulum*.08-hunt*.17;
      wrist.rotation.y=side*rest*(raised?.81:.42);
      wrist.rotation.z=side*(aged?.12:.062);
      if(bend){
        axis.rotation.x=lerp(axis.rotation.x,-1.45,bend);
        axis.rotation.z+=side*.26*bend;
        elbow.rotation.x=lerp(elbow.rotation.x,-1.82,bend);
        wrist.rotation.x+=.39*bend;
      }
      poseLeg(legs[i],(phase+i*.5)%1,stance,reach,style.lift*(1+hunt*.43),walk,hunt,bend);
    }
  }
  selectFloor(fixedVariant??3);
  return {
    body,selectFloor,animate,
    // Sample a scripted pose directly, without blending from an earlier encounter.
    samplePose(time,phase,walk,hunt,reach){
      Object.assign(active,{time,phase,walk,hunt,reach});
      for(const {axis,elbow,wrist} of active.arms){
        axis.rotation.set(0,0,0);elbow.rotation.set(0,0,0);wrist.rotation.set(0,0,0);
      }
      for(const {thigh,knee,ankle} of active.legs){
        thigh.position.z=active.floor===5?-.055:0;
        thigh.rotation.set(0,0,0);knee.rotation.set(0,0,0);ankle.rotation.set(0,0,0);
      }
      animate(time,walk>0,hunt>0,reach>0);
      return active;
    },
    dispose(){
      for(const resource of resources)resource.dispose();
      body.removeFromParent();
    }
  };
}
