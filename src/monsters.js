import * as THREE from 'three';

const { smoothstep, clamp, damp, lerp }=THREE.MathUtils;
const tau=Math.PI*2;
const gaitProfiles={
  3: {pace:.99, rush:1.55, stride:.115, reach:.205, lift:.082, weight:.012, lean:.19},
  4: {pace:.77, rush:1.36, stride:.125, reach:.213, lift:.065, weight:.018, lean:.27},
  5: {pace:.67, rush:1.22, stride:.146, reach:.24, lift:.054, weight:.026, lean:.34},
};
const gaussian=(value,center,width)=>Math.exp(-(((value-center)/width)**2));
const patch=(x,y,cx,cy,rx,ry)=>gaussian(x,cx,rx)*gaussian(y,cy,ry);

// Each floor keeps its own model. Shared geometry reduces the cost of the limbs.
export function createFloorMonsters(fixedVariant) {
  const body=new THREE.Group();
  body.name='floor-monster';
  body.visible=false;
  const sphere=new THREE.SphereGeometry(1,16,12);
  const resources=new Set([sphere]);
  function material(color, roughness=.88, options={}) {
    const result=new THREE.MeshStandardMaterial({color,roughness,...options});
    resources.add(result);
    return result;
  }
  const skin=material(0x9e9584), oldSkin=material(0x827760), beastSkin=material(0x677164);
  const dark=material(0x131111), socket=material(0x211c1b), enamel=material(0x99917d);
  const eye=material(0x827b71,.39);
  const hair=material(0x484035), greyHair=material(0x594f42);
  const dress=material(0x303a36), oldDress=material(0x423e31), beastCloth=material(0x272d2a);

  function joint(parent,x,y,z) {
    const group=new THREE.Group();
    group.position.set(x,y,z);
    parent.add(group);
    return group;
  }
  function oval(parent,mat,x,y,z,rx,ry,rz) {
    const mesh=new THREE.Mesh(sphere,mat);
    mesh.position.set(x,y,z);
    mesh.scale.set(rx,ry,rz);
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  }
  function strand(parent,mat,points,radius) {
    const curve=new THREE.CatmullRomCurve3(points.map(point=>new THREE.Vector3(...point)));
    const geometry=new THREE.TubeGeometry(curve,8,radius,4,false);
    resources.add(geometry);
    const mesh=new THREE.Mesh(geometry,mat);
    mesh.castShadow=true;
    parent.add(mesh);
    return mesh;
  }
  function face(head,flesh,width,floor) {
    const aged=floor===4, heavy=floor===5, eyeSpan=width*.48;
    const geometry=new THREE.SphereGeometry(1,24,16), positions=geometry.attributes.position;
    const faceMat=material(0xffffff,.82,{vertexColors:true});
    const bruise=new THREE.Color(aged?0x37291f:heavy?0x243330:0x403036);
    const color=new THREE.Color(), colors=[];
    function front(x,y) {
      return -.030*patch(Math.abs(x),y,eyeSpan,.033,.036,.038)
        +.022*patch(Math.abs(x),y,eyeSpan*1.35,-.021,.049,.043)
        +.039*patch(x,y,0,-.013,.018,.048)
        -.018*patch(x,y,-.008,-.104,.038,.035);
    }
    function surface(x,y){
      return .118*Math.sqrt(Math.max(0,1-(x/width)**2-(y/.19)**2))+front(x,y);
    }
    for(let i=0;i<positions.count;i++){
      const vertical=positions.getY(i), depth=positions.getZ(i);
      const y=vertical*.19, x=positions.getX(i)*width*(1-.23*gaussian(y,-.12,.071));
      const mask=smoothstep(depth,0,.4);
      const weathering=.14+.08*Math.sin(136*x+67*y)*Math.cos(73*y)+.06*Math.sin(114*x+150*y);
      const hollow=patch(Math.abs(x),y,eyeSpan,.018,.035,.038)*.62;
      const wound=patch(x,y,(aged?1:-1)*width*.59+Math.sin(y*61)*.007,-.065,.017,.067)*.53;
      color.copy(flesh.color).lerp(bruise,clamp(weathering+(hollow+wound)*mask,0,.86));
      colors.push(color.r,color.g,color.b);
      positions.setXYZ(i,x+Math.sin(y*30)*.012*mask,y+(aged?.11:.055)*x*mask,.118*depth+front(x,y)*mask);
    }
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    resources.add(geometry);
    const skull=new THREE.Mesh(geometry,faceMat);
    skull.castShadow=true;
    skull.receiveShadow=true;
    head.add(skull);
    for(const side of [-1,1]){
      const x=side*eyeSpan, y=.034+side*(aged?.013:.006), z=surface(x,y);
      oval(head,socket,x,y,z+.004,.031,side<0?.016:.021,.013).rotation.z=side*.19;
      const blind=floor===3&&side<0 || heavy&&side>0;
      if(!blind)oval(head,eye,x-side*.010,y-.003,z+.017,.005,.006,.003);
    }
    const jaw=oval(head,dark,-.004,heavy?-.081:-.098,heavy?.092:.093,
      width*(heavy?.43:.27),heavy?.060:aged?.046:.028,.016);
    jaw.rotation.z=aged?.22:-.13;
    for(let i=0;i<(heavy?5:3);i++){
      const x=(i-(heavy?2:1))*(heavy?.017:.014);
      const tooth=oval(head,enamel,x,heavy?-.059:-.085,heavy?.106:.107,.0047,.008-i%2*.003,.003);
      tooth.rotation.z=Math.sin(i*1.8)*.21;
    }
    return {jaw,height:jaw.scale.y,center:jaw.position.y};
  }
  function arm(torso,{side,shoulder,upper,lower,width,flesh,fabric,heavy=false,aged=false}) {
    const axis=joint(torso,side*shoulder[0],shoulder[1],shoulder[2]);
    oval(axis,fabric,side*.008,-upper*.42,0,width,upper*.64,width*1.05).rotation.z=side*.044;
    const elbow=joint(axis,side*width*.36,-upper,.007);
    const forearm=oval(elbow,flesh,side*width*.19,-lower*.43,.01,width*.66,lower*.62,width*.71);
    forearm.rotation.z=side*.075;
    const wrist=joint(elbow,side*width*.32,-lower,.015);
    oval(wrist,flesh,0,-width*.50,.016,width*.71,width*1.06,width*.52).rotation.z=side*.10;
    const fingerLength=heavy?.134:aged?.108:.087;
    for(let i=0;i<4;i++){
      const x=(i-1.5)*width*.36;
      const length=fingerLength*(.7+.3*Math.sin((i+1)*Math.PI/5));
      strand(wrist,flesh,[[x,-width*.96,.018],[x*1.14,-width-length*.53,.034],
        [x*.88,-width-length,.045+width*.28]],width*.135);
    }
    return {axis,elbow,wrist};
  }
  function leg(model,{side,heavy=false,flesh,fabric}) {
    const hipHeight=heavy?.598:.519, upper=heavy?.288:.25, lower=heavy?.266:.239;
    const thigh=joint(model,side*(heavy?.183:.073),hipHeight,heavy?-.055:0);
    if(heavy)oval(thigh,fabric,0,-upper*.43,0,.106,upper*.65,.117);
    const knee=joint(thigh,0,-upper,0);
    oval(knee,flesh,0,-lower*.49,-.006,heavy?.087:.029,lower*.55,heavy?.088:.031);
    const ankle=joint(knee,0,-lower,0);
    oval(ankle,dark,0,-.004,heavy?.068:.041,heavy?.117:.044,heavy?.047:.031,heavy?.139:.084);
    return {hipHeight,upper,lower,thigh,knee,ankle,sole:heavy?.050:.034};
  }
  function woman(floor,aged) {
    const model=new THREE.Group();
    model.name=aged?'Высокая старуха':'Худая блондинка';
    const flesh=aged?oldSkin:skin, fabric=aged?oldDress:dress;
    const torso=joint(model,0,.91,0), spine=joint(torso,0,-.91,0);
    const profile=[[.21,.25],[.205,.34],[.176,.58],[.132,.88],[.121,1.04],[.155,1.25],[.188,1.36],[.066,1.44]];
    const geometry=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),24);
    const positions=geometry.attributes.position, colors=[];
    const seam=new THREE.Color(aged?0x635132:0x516358), color=new THREE.Color();
    for(let i=0;i<positions.count;i++){
      const y=positions.getY(i), x=positions.getX(i), z=positions.getZ(i);
      const angle=Math.atan2(x,z);
      const hem=1-smoothstep(y,.25,.68);
      const r=1+Math.cos(angle*5+y*2)*.057+hem*Math.sin(angle*7)*.07;
      positions.setXYZ(i,r*x+Math.sin(y*4)*.009,y+hem*(Math.sin(angle*3)*.035+Math.cos(angle*7)*.018),r*z*(.68+hem*.48));
      const faded=Math.sin(angle*5+y*3)*.5+.5;
      const worn=(.18+.16*faded)*hem + .19*patch(angle,y,.28,1.31,.45,.16);
      color.copy(fabric.color).lerp(seam,worn);
      colors.push(color.r,color.g,color.b);
    }
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    resources.add(geometry);
    const cloth=new THREE.Mesh(geometry,material(0xffffff,.91,{vertexColors:true}));
    cloth.castShadow=true;
    cloth.receiveShadow=true;
    spine.add(cloth);
    oval(spine,flesh,aged?.016:-.008,1.465,.025,.048,.118,.053).rotation.x=.20;
    const head=joint(spine,aged?.025:-.007,1.599,aged?.075:.015);
    const mouth=face(head,flesh,aged?.099:.104,floor);
    const hairMat=aged?greyHair:hair;
    oval(head,hairMat,0,.028,-.047,.114,.171,.098);
    for(let i=0;i<16;i++){
      const angle=1.22+i/15*(tau-2.44), x=Math.sin(angle)*.114, z=Math.cos(angle)*.11;
      const bottom=aged?.29+(i%4)*.029:.40+(i%5)*.032;
      strand(head,hairMat,[[x*.64,.168,z*.55-.034],[x,.026,z-.038],
        [x*1.05,-bottom*.56,z*.83-.036],[x*.86+Math.sin(i)*.025,-bottom,z*.64-.013]],.009+i%3*.0015);
    }
    const arms=[],legs=[];
    for(const side of [-1,1]){
      arms.push(arm(spine,{side,shoulder:[.185,1.351,.004],upper:aged?.335:.286,lower:aged?.292:.273,
        width:aged?.040:.043,flesh,fabric,aged}));
      legs.push(leg(model,{side,flesh,fabric}));
    }
    model.scale.y=(aged?2.25:1.77)/1.82;
    return {model,torso,head,mouth,arms,legs};
  }
  function beastTorso(parent) {
    const geometry=new THREE.SphereGeometry(1,28,20), position=geometry.attributes.position;
    const colors=[], color=new THREE.Color(), wound=new THREE.Color(0x302a1e);
    for(let i=0;i<position.count;i++){
      const y=position.getY(i)*.635, depth=position.getZ(i), front=smoothstep(depth,0,.52);
      const shoulder=1+.205*gaussian(y,.29,.238)-.104*gaussian(y,-.16,.22);
      const x=position.getX(i)*.405*shoulder, side=Math.abs(x);
      const ribs=.032*patch(side,y,.198,-.026,.218,.25)*Math.sin(y*37+side*13);
      const breast=.083*patch(side,y,.218,.21,.182,.145)-.034*patch(x,y,0,.13,.087,.23);
      const hunched=.090*(1-front)*gaussian(y,.27,.25);
      const jagged=.010*Math.sin(x*28+y*12)*Math.sin(y*31+depth*18);
      position.setXYZ(i,x+.020*gaussian(y,.31,.217),y+x*.08,.31*depth+front*(ribs+breast)+jagged-hunched);
      const bruising=front*patch(x,y,-.178,.154,.087,.26)*.46+.16*Math.sin(x*26+y*21)**2;
      const waist=.39-.12*Math.sin(x*11);
      color.copy(beastSkin.color).lerp(wound,bruising).lerp(beastCloth.color,1-smoothstep(y,-waist,-waist+.095));
      colors.push(color.r,color.g,color.b);
    }
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    resources.add(geometry);
    const mesh=new THREE.Mesh(geometry,material(0xffffff,.85,{vertexColors:true}));
    mesh.position.set(0,1.03,-.034);
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    parent.add(mesh);
  }
  function beast() {
    const model=new THREE.Group();
    model.name='Тяжёлое чудовище';
    const torso=joint(model,0,.83,0), spine=joint(torso,0,-.83,0);
    beastTorso(spine);
    const head=joint(spine,-.053,1.553,.269);
    const mouth=face(head,beastSkin,.167,5);
    oval(spine,beastSkin,.021,1.514,.089,.133,.16,.135).rotation.x=.33;
    const arms=[],legs=[];
    for(const side of [-1,1]){
      arms.push(arm(spine,{side,shoulder:[.34,side<0?1.39:1.315,.026],upper:.365,lower:side<0?.395:.345,
        width:side<0?.115:.102,flesh:beastSkin,fabric:beastSkin,heavy:true}));
      legs.push(leg(model,{side,heavy:true,flesh:beastCloth,fabric:beastCloth}));
    }
    return {model,torso,head,mouth,arms,legs};
  }

  const factories=new Map([[3,()=>woman(3,false)],[4,()=>woman(4,true)],[5,beast]]);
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
    active.model.visible=true;
    body.userData.floor=active.floor;
    body.userData.monster=active.model.name;
  }
  function poseLeg({hipHeight,upper,lower,thigh,knee,ankle,sole},phase,stance,reach,lift,walk,hunt){
    const planted=phase<stance;
    const travel=planted?phase/stance:(phase-stance)/(1-stance);
    const swing=planted?0:Math.sin(travel*Math.PI);
    thigh.position.y=hipHeight-walk*(.012+hunt*.027);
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
  function animate(time,moving,hunting=false,lunging=false) {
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
    torso.rotation.z=sway*(heavy?.052:aged?.032:.019)+glance*.033;
    torso.rotation.x=(heavy?.104:aged?.061:.013)+hunt*style.lean+landing*style.weight+.24*lunge;
    torso.rotation.y=sway*(heavy?.055:.068)*(1+hunt*.43);
    torso.position.y=(heavy?.83:.91)-.015*walk-landing*style.weight;
    head.rotation.z=(aged?-.17:heavy?.10:-.065)+glance*(heavy?-.17:.26)-sway*.029+lunge*.047*Math.sin(time*29);
    head.rotation.x=(heavy?.13:aged?.10:.034)-hunt*style.lean*.81-landing*.025-.23*lunge;
    head.rotation.y=(aged?.115:heavy?-.052:0)+glance*(aged?-.43:.30)-torso.rotation.y*.77;
    const opening=hunt*.42+lunge*(.8+.15*Math.sin(time*18));
    mouth.jaw.scale.y=mouth.height*(1+.58*opening);
    mouth.jaw.position.y=mouth.center-mouth.height*.48*opening;
    const stance=lerp(heavy?.68:.64,.54,hunt);
    const reach=lerp(style.stride,style.reach,hunt);
    for(const [i,{axis,elbow,wrist}] of arms.entries()){
      const side=i===0?-1:1, dominant=i===(aged?1:0);
      const pendulum=Math.cos(gait+i*Math.PI)*walk;
      axis.rotation.x=(aged?.08:0)+pendulum*lerp(.18,.37,hunt)-hunt*(dominant?(heavy?.55:.43):.085)
        -lunge*(dominant?.62:.35);
      axis.rotation.z=side*(.10+(heavy?.14:.03)*hunt)+pendulum*.024;
      elbow.rotation.x=-(.13+Math.max(0,-pendulum)*.24+hunt*(dominant?.32:.56))+.35*lunge;
      wrist.rotation.x=.038-pendulum*.08-hunt*.17;
      wrist.rotation.z=side*(aged?.12:.062);
      poseLeg(legs[i],(phase+i*.5)%1,stance,reach,style.lift*(1+hunt*.43),walk,hunt);
    }
  }
  selectFloor(fixedVariant??3);
  return {
    body,selectFloor,animate,
    dispose(){
      for(const resource of resources)resource.dispose();
      body.removeFromParent();
    }
  };
}
