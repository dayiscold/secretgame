import * as THREE from 'three';
import { createScareComposite } from './scare-composite.js';

const designs = {
  3: {skin:0xd9cec2, shadow:0x341e2b, hair:0x392d22, width:.67, eyeSpan:.264, mouth:.308, gape:.20, age:.34, split:-1},
  4: {skin:0xb6ab92, shadow:0x321f19, hair:0x493f31, width:.61, eyeSpan:.242, mouth:.202, gape:.36, age:1, split:1},
  5: {skin:0x9ea398, shadow:0x242127, hair:null, width:.81, eyeSpan:.324, mouth:.37, gape:.39, age:.75, split:1},
};
const gaussian=(value,center,width)=>Math.exp(-(((value-center)/width)**2));
const patch=(x,y,cx,cy,rx,ry)=>gaussian(x,cx,rx)*gaussian(y,cy,ry);
const interval=(value,start,end)=>THREE.MathUtils.smoothstep(value,start,end);
const orbitY=(side,design)=>.18+side*design.age*.035;

function frontShape(x,y,design){
  const arch=Math.abs(x), {eyeSpan,gape,mouth}=design;
  const eye=orbitY(Math.sign(x),design);
  const furrow=arch-.116+(.53+design.age*.2)*(y+.15);
  return -.178*patch(arch,y,eyeSpan,eye,.17,.126)
    +.068*patch(arch,y,eyeSpan,eye+.136,.205,.075)
    -.025*design.age*patch(furrow,y,.025,-.28,.032,.17)
    +.018*patch(furrow,y,-.008,-.28,.033,.15)
    +.017*design.age*gaussian(y,.48,.16)*Math.cos(y*82+12*x*x+Math.sin(x*13))
    +.094*patch(arch,y,eyeSpan+.126,-.08,.16,.13)
    -.098*patch(arch,y,eyeSpan+.108,-.29,.146,.165)
    +.095*patch(x,y,0,.065,.092,.31)
    +.148*patch(x,y,.012,-.103,.086,.090)
    +.088*patch(arch,y,.10,-.14,.051,.041)
    +.022*patch(arch,y,.04,-.23,.019,.073)
    -.22*patch(x,y,.01,-.36-gape*.18,mouth*.94,gape*.88)
    +.063*patch(x,y,-.01,-.66,.25,.135);
}

function crossSection(y,design){
  return design.width*(1-.18*gaussian(y,-.55,.29)+.046*gaussian(y,.29,.26));
}

function faceZ(x,y,design){
  const radius=crossSection(y,design);
  return .69*Math.sqrt(Math.max(0,1-y*y-(x/radius)**2))+frontShape(x,y,design);
}

function skinMaps(){
  const size=512, pixels=new Uint8Array(size*size*4);
  const stains=new Uint8Array(pixels.length);
  let seed=3819;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    seed=(1664525*seed+1013904223)>>>0;
    const grain=(seed>>>24)-128;
    const uneven=Math.sin(x*.14+y*.085+Math.sin(x*.17))*Math.cos(y*.19+x*.12)*15;
    const creases=Math.sin(y*.62+Math.sin(x*.12)+Math.sin(y*.31)*.42);
    const data=128+grain*.41+uneven+creases*12;
    const index=4*(y*size+x);
    pixels.fill(data,index,index+3);
    pixels[index+3]=255;
    stains[index]=216+uneven+grain*.18;
    stains[index+1]=211+uneven*.85+grain*.21;
    stains[index+2]=208+uneven*.65+grain*.23;
    stains[index+3]=255;
  }
  const mapFrom=data=>{
    const texture=new THREE.DataTexture(data,size,size);
    texture.generateMipmaps=true;
    texture.minFilter=THREE.LinearMipmapLinearFilter;
    texture.magFilter=THREE.LinearFilter;
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.repeat.set(3,2);
    texture.needsUpdate=true;
    return texture;
  };
  const color=mapFrom(stains);
  color.colorSpace=THREE.SRGBColorSpace;
  return {color,bump:mapFrom(pixels)};
}

function makeFace(design,sphere,toothGeometry,maps,variant){
  const face=new THREE.Group(), lowerTeeth=new THREE.Group(), teeth=new THREE.Group();
  const material=(color,roughness=.91)=>new THREE.MeshStandardMaterial({color,roughness});
  const shadow=material(design.shadow), iris=material(variant===4?0x62552e:0x43615c,.29);
  const hole=new THREE.MeshBasicMaterial({color:0x050405});
  const gum=material(variant===5?0x302023:0x422020,.39), pupil=material(0x060707,.24);
  const throat=material(0x100607,.94), tongue=material(0x32141b,.51);
  const enamel=[material(0xa18f71,.34),material(0x7d6953,.44),material(0xb9a58b,.31)];
  for(const mat of enamel)mat.vertexColors=true;
  const eyeWhite=material(0x8c8275,.27), cloud=material(0x788079,.35);
  const catchlight=new THREE.MeshBasicMaterial({color:0xe1e7da});
  const skinMesh=new THREE.MeshStandardMaterial({vertexColors:true,map:maps.color,bumpMap:maps.bump,bumpScale:.009,roughness:.54});
  const geometry=new THREE.SphereGeometry(1,152,112);
  const position=geometry.attributes.position;
  const color=new THREE.Color(design.skin), bruise=new THREE.Color(design.shadow), blood=new THREE.Color(0x4b201e), pointColor=new THREE.Color();
  const colors=[];
  for(let i=0;i<position.count;i++){
    const y=position.getY(i), depth=position.getZ(i), x=position.getX(i)*crossSection(y,design);
    const front=interval(depth,0,.35);
    const distortion=(variant===5?.045:.018)*Math.sin(x*5+y*7)*front;
    position.setXYZ(i,x+distortion,y+design.split*.032*front*x,.69*depth+front*frontShape(x,y,design));
    const weathering=Math.sin(x*33+y*17+depth*7)*Math.sin(y*42-depth*39+x*11);
    const mottling=.52+.19*Math.sin(x*17+y*9)*Math.cos(y*18-depth*14)+weathering*.12;
    const tired=patch(Math.abs(x),y,design.eyeSpan,.14,.245,.178)*front;
    const lips=patch(x,y,.01,-.45,design.mouth*1.23,.21)*front;
    const folds=design.age*patch(Math.abs(x),y,design.eyeSpan+.04,.02,.23,.063)
      *(Math.sin(y*122+x*11)*.5+.5)*front;
    const forehead=design.age*patch(x,y,0,.49,.59,.19)*front
      *(Math.sin(y*82+12*x*x+Math.sin(x*13))*.5+.5);
    const stainX=design.split*(design.mouth*.74-.14*(y+.43))+Math.sin(y*31)*.009;
    const streak=patch(x,y,stainX,-.58,.050,.243)*front;
    const veins=patch(x,y,design.split*.31,-.02,.16,.25)*front*
      gaussian(Math.sin(y*23+x*14+Math.sin(y*26)*.65),0,.19);
    const muzzle=patch(x,y,.012,-.30,design.mouth,.09)*front;
    const chin=patch(x,y,0,-.54-design.gape*.48,.30,.15)*front;
    pointColor.copy(color).lerp(bruise,Math.min(.985,mottling*.55+tired*1.24+lips*.63+folds*.4+forehead*.54+veins*.27));
    const tearX=design.split*(design.eyeSpan+.051-.17*(y+.17))+Math.sin(y*22)*.01;
    const tear=patch(x,y,tearX,-.014,.028,.204)*front;
    pointColor.lerp(blood,Math.min(.88,streak*.77+lips*.22+tear*.83+muzzle*.39+chin*.36));
    colors.push(pointColor.r,pointColor.g,pointColor.b);
  }
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const skin=new THREE.Mesh(geometry,skinMesh);
  face.add(skin,teeth,lowerTeeth);
  function oval(parent,mat,x,y,z,sx,sy,sz){
    const mesh=new THREE.Mesh(sphere,mat);
    mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);
    parent.add(mesh);
    return mesh;
  }
  function tube(mat,points,radius,taper=false){
    const curve=new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new THREE.Vector3(x,y,z)));
    const steps=Math.max(8,points.length*3), radial=5;
    const geometry=new THREE.TubeGeometry(curve,steps,radius,radial,false);
    if(taper){
      const positions=geometry.attributes.position;
      const point=new THREE.Vector3();
      for(let ring=0;ring<=steps;ring++){
        curve.getPointAt(ring/steps,point);
        const thickness=(1-interval(ring/steps,.47,1))*.94+.06;
        for(let segment=0;segment<=radial;segment++){
          const i=ring*(radial+1)+segment;
          positions.setXYZ(i,
            THREE.MathUtils.lerp(point.x,positions.getX(i),thickness),
            THREE.MathUtils.lerp(point.y,positions.getY(i),thickness),
            THREE.MathUtils.lerp(point.z,positions.getZ(i),thickness));
        }
      }
      geometry.computeVertexNormals();
    }
    const mesh=new THREE.Mesh(geometry,mat);
    face.add(mesh);
    return mesh;
  }
  function detail(mat,points,radius){
    return tube(mat,points.map(([x,y])=>[x,y,faceZ(x,y,design)+.034]),radius);
  }
  const jawMeshes=[];
  const jawStretch=(y,z)=>interval(y,-1,-.77)*(1-interval(y,-.50,-.34))*interval(z,-.08,.41);
  function stretchJaw(mesh){
    const position=mesh.geometry.attributes.position, values=[], grimace=[];
    for(let i=0;i<position.count;i++){
      const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
      const stretch=jawStretch(y,z);
      values.push(x+design.split*.043*stretch,y-.176*stretch,z+.057*stretch);
      // One side of the upper lip pulls away from the teeth while the
      // corresponding cheek clenches. The brow draws in on the other side.
      const pull=patch(x,y,design.split*design.mouth,-.31,.16,.124)*interval(z,.25,.49);
      const brow=patch(x,y,-design.split*.23,.34,.22,.102)*interval(z,.20,.43);
      const cheek=patch(x,y,design.split*.39,-.10,.19,.12)*interval(z,.13,.42);
      grimace.push(x+design.split*(.027*pull+.019*brow),
        y+.072*pull-.047*brow+.024*cheek,z+.028*pull+.019*brow+.047*cheek);
    }
    mesh.geometry.morphAttributes.position=[new THREE.Float32BufferAttribute(values,3),new THREE.Float32BufferAttribute(grimace,3)];
    mesh.updateMorphTargets();
    jawMeshes.push(mesh);
  }
  stretchJaw(skin);
  oval(face,shadow,.038,-1.05,-.27,.23,.49,.28).rotation.z=.15;
  const clothes=material(variant===4?0x23281f:0x1b2225,.86);
  oval(face,clothes,0,-1.55,-.34,1.08,.51,.42).rotation.z=variant===4?.22:-.14;
  const eyes=[];
  const lid=material(variant===4?0x48342c:0x493438,.43);
  const wet=material(0x26171b,.19);
  const dried=material(0x3d2923,.69);
  for(const side of [-1,1]){
    const x=side*design.eyeSpan, y=orbitY(side,design), z=faceZ(x,y,design);
    const warped=side===design.split;
    const socket=oval(face,hole,x,y,z+.046,.159,.108,.086);
    socket.rotation.z=side*-.15+design.age*.12;
    const blind=variant===3&&warped || variant===5&&!warped;
    const eye=new THREE.Group(), gaze=new THREE.Group();
    eye.position.set(x-side*.012,y,z+.123);
    eye.rotation.z=socket.rotation.z*.52;
    face.add(eye);
    const height=variant===5?.039:warped?.057:.050;
    oval(eye,blind?cloud:eyeWhite,0,0,0,.080,height,.046);
    eye.add(gaze);
    if(!blind){
      oval(gaze,hole,0,0,.042,.033,.034,.006);
      oval(gaze,iris,0,0,.046,.029,.03,.004);
      oval(gaze,pupil,0,0,.050,.021,variant===5?.026:.022,.003);
    }
    oval(gaze,catchlight,-.013,.014,.054,.007,.006,.003);
    oval(gaze,catchlight,-.003,.018,.054,.0025,.002,.001);
    eyes.push({eye,gaze,blind,side});
    oval(face,hole,side*.074,-.16,faceZ(side*.074,-.16,design)+.014,.033,.013,.012).rotation.z=.34*side;
    for(const dir of [-1,1]){
      const arc=[];
      for(let j=0;j<=12;j++){
        const a=j*Math.PI/12;
        arc.push([x+.124*Math.cos(a),y+dir*(height+.028)*Math.sin(a)-.019*Math.cos(a)*side,
          z+.115+.028*Math.sin(a)-side*.021*Math.cos(a)]);
      }
      tube(lid,arc,dir>0?.017:.014);
      if(dir<0)tube(wet,arc.map(([x,y,z])=>[x,y+.011,z+.009]),.004);
    }
    // Fine capillaries break up the smooth brow and lead into the sockets.
    for(let i=0;i<3;i++){
      const startX=x+side*(.015+.054*i), startY=y+.10;
      const path=[];
      for(let j=0;j<=12;j++){
        const f=j/12;
        const vx=startX+side*(.073*f+.014*Math.sin(j*1.1+i));
        const vy=startY+(.16+.075*i)*f+.011*Math.sin(j*2.35);
        path.push([vx,vy,faceZ(vx,vy,design)+.014]);
      }
      tube(dried,path,i===1?.0037:.0026,true);
    }
    for(let i=0;i<3;i++){
      const path=[];
      for(let j=0;j<=10;j++){
        const t=j/10;
        path.push([x+side*(i*.041-.041+.014*Math.sin(t*7+i)+.046*t),y-.053-(i===1?.49:.27)*t]);
      }
      detail(i===1?hole:shadow,path,(i===1?.005:.003)*(warped?1:.63));
    }
  }

  // The throat, upper arch and moving mandible share one surface, so teeth
  // follow the curvature of the lips even when the head turns sideways.
  const {mouth,gape}=design;
  const top=u=>-.312+(variant===3?.094:-.089)*u*u+.011*Math.sin(u*6);
  const base=u=>top(u)-gape*Math.sqrt(Math.max(0,1-u*u));
  const mouthZ=(u,v)=>.606-.028*u*u-.065*v;
  const rows=12, cols=48, vertices=[], indices=[], lipLines=[[],[]];
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const u=Math.sin(Math.PI*(i/cols-.5)), v=j/rows;
    const point=[mouth*u,THREE.MathUtils.lerp(top(u),base(u),v),mouthZ(u,v)-.036*Math.sin(Math.PI*v)*(1-u*u)];
    vertices.push(...point);
    if(j===0 || j===rows)lipLines[j===0?0:1].push(point);
    const k=j*(cols+1)+i;
    if(j && i)indices.push(k-cols-2,k-1,k,k,k-cols-1,k-cols-2);
  }
  const cavity=new THREE.BufferGeometry();
  cavity.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  cavity.setIndex(indices);cavity.computeVertexNormals();
  const aperture=new THREE.Mesh(cavity,throat);
  face.add(aperture);stretchJaw(aperture);
  for(const [i,line] of lipLines.entries()){
    stretchJaw(tube(gum,line,i===0?.025:.029));
    stretchJaw(tube(wet,line.map(([x,y,z])=>[x,y+(i?-.012:.012),z+.018]),.009));
  }
  const tongueTip=oval(lowerTeeth,tongue,-mouth*.09,base(0)+.044,.545,mouth*.51,.054,.047);
  tongueTip.rotation.z=-.12;
  const count=variant===5?13:10;
  for(let i=0;i<count;i++){
    const u=(i-(count-1)*.5)*1.78/count;
    for(const lower of [false,true]){
      if(lower && (Math.abs(u)>.77 || i===3) || !lower && variant!==5 && i===6)continue;
      const length=(variant===5?.112:.066)*(i%4===2?.52:1)+.022*Math.abs(Math.sin(i*3.4+Number(lower)));
      const h=lower?length*.72:length;
      const tooth=new THREE.Mesh(toothGeometry,enamel[(i+Number(lower))%enamel.length]);
      const offset=lower?u*.91:u;
      tooth.position.set(offset*mouth,lower?base(offset)+h*.43:top(offset)-h*.42,mouthZ(offset,lower?1:0)+.011);
      tooth.scale.set(mouth*(2.03+.25*Math.cos(i*4))/count,h,.040);
      tooth.rotation.set(Math.sin(i*12)*.15,.42*u,(lower?Math.PI:0)-.26*u+.16*Math.sin(i*4.32));
      (lower?lowerTeeth:teeth).add(tooth);
    }
  }
  const film=material(0x73605b,.25);
  for(const u of (variant===5?[-.71,-.64,.52,.70]:[-.64,.57])){
    const path=[];
    for(let i=0;i<=8;i++){
      const v=i/8;
      path.push([mouth*u+.006*Math.sin(v*5),THREE.MathUtils.lerp(top(u),base(u),v),mouthZ(u,v)+.016]);
    }
    stretchJaw(tube(film,path,.0024));
  }
  if(design.hair){
    const hair=material(design.hair), strand=material(variant===3?0x322b25:0x635f55);
    oval(face,hair,0,.20,-.26,design.width*1.04,.83,.525);
    for(let i=0;i<34;i++){
      const side=i%2?1:-1, s=i/34, fall=.95+.60*s+.22*Math.sin(i*17);
      const width=design.width*(.42+.64*Math.sqrt(s));
      const points=[];
      for(let j=0;j<=16;j++){
        const t=j/16, y=.93-fall*t;
        const x=side*width*(.32+.68*Math.sin(t*2.35))+.021*Math.sin(t*10+i);
        const z=faceZ(x,y,design)+.063+.12*t;
        points.push([x,y,z]);
      }
      tube(i%7?hair:strand,points,.0025+.0075*s,true);
    }
    for(let i=0;i<48;i++){
      const angle=1.27+i/47*(Math.PI*2-2.54);
      const x=Math.sin(angle)*design.width, z=Math.cos(angle)*.66;
      const fall=variant===3?.79:1.04, wave=Math.sin(i*1.73);
      tube(i%4?hair:strand,[[x*.41,.887,z*.50],[x*.87,.64,z*.74],[x*1.01,.22,z*.96-.054],
        [x*(1+.08*wave),-.31,z*(.96+.06*wave)-.054],[x*.93+wave*.16,-fall-wave*.18,z*.90]],.013+(i%5)*.0021,true);
    }
  }
  return {face,lowerTeeth,teeth,tongueTip,jawMeshes,jawSide:design.split,eyes,catchlight};
}

export function scareBeat(kind,t,reducedMotion=false){
  const lethal=kind==='caught', rush=lethal || kind==='ambush';
  const seconds=t*(lethal?1.45:rush?.95:.45);
  const opacity=rush
    ? interval(seconds,.0,.117)*(1-interval(t,lethal?.85:.56,lethal?.96:.92))
    : interval(t,.027,.175)*(1-interval(t,.51,.91));
  // Both cries start at 160 ms. Use seconds for the initial lunge so the
  // shorter ambush reaches the camera on precisely the same audio cue.
  const impact=interval(seconds,.024,.160), settle=interval(seconds,.160,.341);
  const pulse=rush && !reducedMotion?impact*(1-settle):0;
  return {lethal,rush,seconds,opacity,impact,settle,pulse};
}

export function createScareVisual(renderer){
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(54,1,.05,30);
  const composite=createScareComposite(renderer);
  const size=new THREE.Vector2();
  const sphere=new THREE.SphereGeometry(1,20,16), maps=skinMaps();
  const tooth=new THREE.LatheGeometry([
    [0,-.52],[.26,-.47],[.39,-.39],[.45,-.08],[.42,.24],[.31,.45],[.16,.52],[0,.54],
  ].map(([x,y])=>new THREE.Vector2(x,y)),12);
  const toothColors=[];
  const positions=tooth.attributes.position;
  for(let i=0;i<positions.count;i++){
    const root=interval(positions.getY(i),-.16,.48);
    const stain=root*(.83+.07*Math.sin(positions.getX(i)*27));
    toothColors.push(1-.55*stain,.96-.77*stain,.94-.88*stain);
  }
  tooth.setAttribute('color',new THREE.Float32BufferAttribute(toothColors,3));
  const masks=new Map(Object.entries(designs).map(([floor,design])=>[Number(floor),makeFace(design,sphere,tooth,maps,Number(floor))]));
  for(const {face} of masks.values())scene.add(face);
  const key=new THREE.DirectionalLight(0xe3e9e7,1.56);
  key.position.set(-2.2,-1.7,2.4);
  const rim=new THREE.DirectionalLight(0x8c9fa7,.84);
  rim.position.set(1.05,1.25,-2.1);
  const ambient=new THREE.HemisphereLight(0xc2c9c4,0x927766,.08);
  scene.add(key,rim,ambient);
  let lastTime=2,lastKind,take=-1,phase=0;
  return {
    render(floor,kind,progress,reducedMotion=false,scenarioId=''){
      const t=THREE.MathUtils.clamp(progress,0,1);
      const {lethal,rush,seconds,opacity,impact,settle,pulse}=scareBeat(kind,t,reducedMotion);
      if(!lethal && opacity<.001)return;
      const selected=masks.get(floor)??masks.get(3);
      for(const mask of masks.values())mask.face.visible=mask===selected;
      renderer.getSize(size);
      const aspect=size.x/Math.max(1,size.y);
      if(aspect!==camera.aspect){camera.aspect=aspect;camera.updateProjectionMatrix();}
      if(t<lastTime || lastKind!==kind){
        take=(take+1)%3;
        let hash=0;
        for(const letter of String(scenarioId))hash=(Math.imul(hash,31)+letter.charCodeAt(0))>>>0;
        phase=(hash%8191)/8191*Math.PI*2+take*2.08;
      }
      lastTime=t;lastKind=kind;
      const {face,teeth,lowerTeeth,tongueTip,jawMeshes,jawSide,eyes,catchlight}=selected;
      const old=floor===4, beast=floor===5;
      const side=(old?-1:1)*(Math.cos(phase)<-.4?-1:1);
      const jawWidth=beast?1:old?.95:.84;
      const twitch=reducedMotion?0:interval(t,.36,.415)*(1-interval(t,.44,.55));
      const reach=lethal?interval(t,.56+take*.046,.84):0;
      const withdraw=kind==='ambush'?interval(t,.51,.93):0;
      const motion=reducedMotion?0:1;
      const recoil=pulse*Math.sin(seconds*74+phase);
      const spasm=motion*(twitch+.45*reach)*Math.sin(seconds*63+phase);
      const shake=recoil+.27*spasm;
      const jaw=rush?jawWidth*(.03+.94*impact-.47*settle+.26*twitch+.39*reach+.105*spasm):.26*opacity;
      const snarl=rush?.22*impact+.35*settle+.32*twitch+.11*spasm:.24*opacity;
      const dim=motion*.52*gaussian(seconds,.28,.051);
      key.color.setHex(floor===5?0xc0dbde:floor===4?0xf9d9b7:0xd9e6db);
      key.position.set(-side*(2.5-settle*.6)+.25*shake,old?1.83:beast?-2.3:-1.22,2.4);
      key.intensity=rush?1.77-.28*settle+.17*twitch-dim:1.12;
      rim.intensity=rush?2.4:1.04;
      ambient.intensity=.17;
      camera.position.set(.048*shake,.029*(pulse*Math.cos(seconds*67)+spasm),
        (rush ? (reducedMotion?2.06:4.15-2.40*impact+.31*settle-.076*twitch-.43*reach+.68*withdraw) : 2.71-.24*opacity)+
        Math.max(0,.95/aspect-1));
      camera.rotation.z=side*.052*shake;
      const sideDistance=(camera.position.z-.53)*Math.tan(THREE.MathUtils.degToRad(camera.fov*.5))*aspect;
      if(rush){
        const openingTilt=motion*(1-impact), twist=motion*Math.cos(phase);
        const roll=old?-.42-1.42*openingTilt+.34*twitch*motion:
          beast?.07+.19*openingTilt:-.16+.19*twist*twitch+.35*openingTilt;
        const rise=old?.78:beast?-.96:.13;
        face.position.set(side*(.48*openingTilt-.048*recoil+.03*spasm+.29*withdraw*motion),
          (beast?.22:.13)+rise*openingTilt-.04*recoil-.12*reach*motion,0);
        face.rotation.set(.12-.21*impact+.08*motion*twitch+.073*spasm,
          side*(.49*openingTilt+.16*twist*twitch-.09*twist*reach+.05*spasm),roll+.044*spasm);
      }else{
        const slide=reducedMotion?1:opacity;
        face.position.set(side*(sideDistance+.52-(reducedMotion?.84:1.04)*slide),old?.42:beast?-.32:-.14,0);
        face.rotation.set(-.065,-side*.39,side*(old?1.31:-.22));
      }
      catchlight.color.setScalar(.77+.17*pulse);
      for(const {eye,gaze,blind,side:eyeSide} of eyes){
        const snap=interval(seconds,.09,.16), dart=interval(t,.45,.51)*(1-interval(t,.56,.63));
        const blink=interval(t,.31,.36)*(1-interval(t,.36,.402));
        eye.scale.y=.74+.26*snap+.19*pulse-(blind || reducedMotion || beast?0:blink*.89);
        gaze.position.x=-.008*eyeSide+motion*(.024*(1-snap)*side-.016*dart+.006*spasm);
        gaze.position.y=blind?.002:-.005+.014*(1-snap);
      }
      for(const mesh of jawMeshes){
        mesh.morphTargetInfluences[0]=jaw;
        mesh.morphTargetInfluences[1]=snarl;
      }
      teeth.position.y=.014*snarl;
      teeth.rotation.z=jawSide*.088*snarl;
      tongueTip.rotation.z=-.12+.14*spasm;
      lowerTeeth.position.set(jawSide*.043*jaw,-.176*jaw,.057*jaw);
      composite(scene,camera,{lethal,opacity,shade:(rush?.86:.55)*opacity,pulse,seconds});
    },
  };
}
