import {Color,Euler,MathUtils,Quaternion,Vector3} from 'three';
import {createFloorMonsters} from './monsters.js';

const {lerp,clamp,smoothstep}=MathUtils;
const pi=Math.PI;
const down=new Vector3(0,-1,0);
const target=new Vector3(),pole=new Vector3(),dir=new Vector3(),hinge=new Vector3();
const first=new Quaternion(),second=new Quaternion(),tip=new Quaternion(),inv=new Quaternion();
const angles=new Euler();

// Solve the two bone chain in the model's frame. The pole picks the side of
// the elbow bend, independently of the twist in the spine or the roll in air.
function plantHand(arm,torso,side,step,lift,heavy,fold){
  const {axis,elbow,wrist}=arm;
  const a=elbow.position.length(),b=wrist.position.length();
  const shoulder=dir.copy(axis.position).add(axis.parent.position).applyQuaternion(torso.quaternion).add(torso.position);
  target.set(side*(heavy?.391:.241), (heavy?.095:.043)+lift, .515+step).sub(shoulder);
  const distance=clamp(target.length(),Math.abs(a-b)+.001,a+b-.002);
  target.normalize().multiplyScalar(distance);
  const along=(a*a+distance*distance-b*b)/(2*distance);
  pole.set(side*.68,.03,-1);
  pole.addScaledVector(target,-pole.dot(target)/(distance*distance)).normalize();
  hinge.copy(target).multiplyScalar(along/distance).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
  first.setFromUnitVectors(dir.copy(elbow.position).normalize(),hinge.normalize());
  second.setFromUnitVectors(dir.copy(wrist.position).normalize(),target.addScaledVector(hinge,-a).normalize());
  tip.setFromEuler(angles.set(-1.06-lift,side*.12,0,'YXZ'));
  axis.quaternion.slerp(inv.copy(torso.quaternion).invert().multiply(first),fold);
  elbow.quaternion.slerp(first.invert().multiply(second),fold);
  wrist.quaternion.slerp(second.invert().multiply(tip),fold);
}

function plantKnee(leg,side,step,lift,heavy,fold){
  const {thigh,knee,ankle,shoe,upper,lower}=leg;
  const spread=heavy?.119:.095,advance=step*.64-.045;
  const height=Math.sqrt(upper*upper-spread*spread-advance*advance);
  const support=heavy?.105:.041;
  thigh.position.y=lerp(thigh.position.y,height+support+lift,fold);
  thigh.position.z=lerp(heavy?-.055:0,heavy?-.255:-.387,fold);
  first.setFromUnitVectors(down,dir.set(side*spread,-height,advance).normalize());
  second.setFromUnitVectors(down,dir.set(-side*.039,-lift*.5,-lower).normalize());
  tip.setFromEuler(angles.set(heavy?2.84:3.07,side*.095,0,'YXZ'));
  thigh.quaternion.slerp(first,fold);
  knee.quaternion.slerp(first.invert().multiply(second),fold);
  ankle.quaternion.slerp(second.invert().multiply(tip),fold);
  // The toe pivots through vertical as the knee comes off the floor. Keep the
  // sole tangent to the floor using the projected radius of the shoe.
  const kneeY=thigh.position.y+dir.copy(knee.position).applyQuaternion(thigh.quaternion).y;
  first.multiplyQuaternions(thigh.quaternion,knee.quaternion);
  const ankleY=kneeY+dir.copy(ankle.position).applyQuaternion(first).y;
  first.multiply(ankle.quaternion);
  const centre=ankleY+dir.copy(shoe.position).applyQuaternion(first).y;
  const radius=dir.copy(down).applyQuaternion(first.invert()).multiply(shoe.scale).length();
  thigh.position.y+=Math.max(0,radius-centre);
}

// Separate the locks at the nape, so the lengths follow gravity while their
// roots stay attached to the scalp. Work from the rest mesh on every bend.
function hairPose(locks){
  const strands=locks.map(mesh=>{
    const {position,normal}=mesh.geometry.attributes;
    return {position,normal,rest:position.array.slice(),normals:normal.array.slice()};
  });
  let last=0;
  return angle=>{
    if(angle===last)return;
    last=angle;
    for(const {position,normal,rest,normals} of strands){
      for(let j=0;j<position.count;j++){
        const i=j*3,y=rest[i+1];
        if(y>=0)continue;
        const a=angle*smoothstep(-y,0,.135),c=Math.cos(a),s=Math.sin(a);
        position.setY(j,y*c);position.setZ(j,rest[i+2]+y*s);
        normal.setY(j,normals[i+1]*c-normals[i+2]*s);
        normal.setZ(j,normals[i+1]*s+normals[i+2]*c);
      }
      position.needsUpdate=normal.needsUpdate=true;
    }
  };
}

function floorPose(rig,action,t,time){
  const {model,torso,head,arms,legs,floor}=rig;
  const heavy=floor===5,fall=action==='drop',inverted=action==='ceiling';
  const fold=action==='rise'?1-smoothstep(t,.04,.97):1;
  const flight=fall?clamp((t-.05)/.74,0,1)**2:0;
  const tuck=Math.sin(flight*pi);
  const roll=inverted?pi:fall?pi*(1-smoothstep(t,.18,.72)):0;
  const impact=fall?Math.exp(-(((t-.845)/.066)**2)):0;
  const cycle=time*(heavy?.93:1.28);
  const swing=fall || action==='rise'?0:1-smoothstep(t,.87,1);
  const sway=Math.sin(cycle*pi*2)*swing;
  const pitch=heavy?1.365:1.515+.089*impact;
  if(heavy)model.scale.y=lerp(model.scale.y,.757,fold);
  torso.position.y=lerp(torso.position.y,(heavy?.403:.319)+.009*sway-(heavy?.072:.031)*impact,fold)+.182*Math.sin(pi*fold);
  torso.rotation.set(lerp(torso.rotation.x,pitch,fold),.078*sway*fold,.037*sway*fold);
  head.rotation.x=lerp(head.rotation.x,-pitch-.085-.28*roll/pi+.16*impact,fold);
  head.rotation.y=lerp(head.rotation.y,-.087*sway,fold);
  head.rotation.z=lerp(head.rotation.z,.114*Math.sin(time*2.9),fold);
  head.position.z-=fold*(heavy?.073:0);
  for(let i=0;i<2;i++){
    const side=i*2-1;
    // The rear leg travels with the opposite forelimb. Contact lasts 62% of
    // each cycle and the free limb follows a raised return arc.
    for(let pair=0;pair<2;pair++){
      const phase=(cycle+(i+pair)*.5)%1,planted=phase<.62;
      const progress=planted?phase/.62:(phase-.62)/.38;
      const lift=(planted?0:Math.sin(progress*pi))*.089*swing+.118*tuck;
      const reach=(planted?1-2*progress:2*smoothstep(progress,0,1)-1)*.178*swing+(pair?.16:-.12)*tuck;
      if(pair===0)plantHand(arms[i],torso,side,reach,lift,heavy,smoothstep(fold,.15,.57));
      else plantKnee(legs[i],side,reach,lift,heavy,fold);
    }
  }
  // Release the ceiling grip, roll about the sternum, land on both palms.
  const pivot=torso.position.y*model.scale.y;
  model.rotation.z=roll;
  const centre=inverted?-pivot:fall?lerp(3.08-pivot,pivot,flight):pivot;
  model.position.set(Math.sin(roll)*pivot,centre-Math.cos(roll)*pivot,0);
  rig.moveHair?.(fold*(1.17+roll*.37));
}

function upright(rig,action,t,time){
  const {torso,head,arms}=rig;
  const breath=Math.sin(time*2.8);
  torso.position.y+=.007*breath;
  if(action==='watch'){
    torso.rotation.z=.026*breath;
    head.rotation.set(-torso.rotation.x,.023*Math.sin(time*1.6),-.21+.033*breath);
  }else if(action==='peek'){
    const lean=smoothstep(t,0,.52);
    torso.rotation.z=-.66*lean;
    torso.rotation.x+=.23*lean;
    head.rotation.set(-torso.rotation.x,-.22*lean,-.28*lean);
    arms[1].axis.rotation.x=-.64*lean;
    arms[1].elbow.rotation.x=-.92*lean;
    arms[1].wrist.rotation.x=.93*lean;
  }else if(action==='contort'){
    const spasm=Math.sin(time*36)*Math.pow(Math.cos(time*7),6);
    const arch=Math.sin(pi*t);
    torso.rotation.set(-.53*arch+.21*spasm,-.86*arch,.42*arch);
    head.rotation.set(.74*arch+.24*spasm,1.21*arch,-1.62*arch+.22*spasm);
    arms[0].axis.rotation.z=-2.13*arch;
    arms[0].elbow.rotation.x=-1.99*arch;
    arms[1].axis.rotation.x=-1.26*arch+.36*spasm;
    arms[1].wrist.rotation.z=1.09*arch;
  }
}

export function createAmbushActor(scene){
  const actor=createFloorMonsters(),{body}=actor;
  body.name='ambush-actor';
  scene.add(body);
  // Only this actor owns the affected materials. Preserve the pupils' glint
  // and avoid a real light shining through the glass into the office.
  const reflected=new Map(),blue=new Color(0x466278),casters=[];
  body.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const m=mesh.material;
    if(mesh.castShadow)casters.push(mesh);
    if(reflected.has(m))return;
    reflected.set(m,{normal:m.emissive.clone(),mirror:blue.clone().multiplyScalar(.75).add(m.emissive)});
    // Polished glass retains the skin's pigmentation and a grazing highlight.
    // This also keeps the dark clothing from glowing as brightly as the face.
    const mirror={value:0};
    reflected.get(m).mode=mirror;
    m.onBeforeCompile=shader=>{
      shader.uniforms.windowGhost=mirror;
      shader.fragmentShader='uniform float windowGhost;\n'+shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if(windowGhost>.5){
          float graze=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
          totalEmissiveRadiance*=diffuseColor.rgb*(1.9+.9*normal.y)+vec3(.17*graze);
        }`);
    };
  });
  let mirrored=false;
  function reflect(enabled){
    if(mirrored===enabled)return;
    mirrored=enabled;
    body.scale.x=enabled?-1:1;
    for(const mesh of casters)mesh.castShadow=!enabled;
    for(const [m,tones] of reflected){
      tones.mode.value=+enabled;
      m.emissive.copy(enabled?tones.mirror:tones.normal);
    }
  }
  function pose({floor,x,y,z,yaw=0,action='watch',t=0,time=0,reflection=false}){
    t=clamp(t,0,1);
    reflect(reflection);
    if(body.userData.floor!==floor)actor.selectFloor(floor);
    body.visible=true;
    body.position.set(x,y,z);body.rotation.y=yaw;
    const rush=action==='rush',walk=action==='stalk';
    const fold=['crawl','ceiling','drop','rise'].includes(action);
    const lunge=rush?smoothstep(t,.42,.86):0;
    const cycle=(time*(rush?1.97:.69))%1;
    const rig=actor.samplePose(time,cycle,rush?1:walk?.87:0,+rush,lunge);
    const {model,mouth,head}=rig;
    if(!rig.rest){
      rig.rest={height:model.scale.y,head:head.position.clone()};
      if(rig.locks)rig.moveHair=hairPose(rig.locks);
    }
    model.position.set(0,0,0);model.rotation.set(0,0,0);model.scale.y=rig.rest.height;
    head.position.copy(rig.rest.head);
    if(fold){
      rig.drape?.(0);
      floorPose(rig,action,t,time);
    }else{
      rig.moveHair?.(0);
      upright(rig,action,t,time);
      rig.drape?.(1,true);
    }
    const opening=action==='contort'?Math.sin(t*pi):fold?.48+.15*Math.sin(time*4):0;
    mouth.jaw.scale.y+=mouth.height*.7*opening;
    mouth.jaw.position.y-=mouth.height*.4*opening;
  }
  return {body,pose,hide(){body.visible=false;reflect(false);},dispose:actor.dispose};
}
