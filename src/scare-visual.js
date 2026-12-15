import * as THREE from 'three';

const designs = {
  3: {skin:0xc2b8a8, shadow:0x473b41, hair:0x302a27, width:.68, eyeSpan:.264, mouth:.25, gape:.24, age:.34, split:-1},
  4: {skin:0xaea681, shadow:0x49332d, hair:0x493f31, width:.62, eyeSpan:.242, mouth:.228, gape:.32, age:1, split:1},
  5: {skin:0x8e9b90, shadow:0x303f40, hair:null, width:.78, eyeSpan:.324, mouth:.37, gape:.39, age:.75, split:1},
};
const gaussian=(value,center,width)=>Math.exp(-(((value-center)/width)**2));
const patch=(x,y,cx,cy,rx,ry)=>gaussian(x,cx,rx)*gaussian(y,cy,ry);
const interval=(value,start,end)=>THREE.MathUtils.smoothstep(value,start,end);
const orbitY=(side,design)=>.18+side*design.age*.035;

function frontShape(x,y,design){
  const arch=Math.abs(x), {eyeSpan,gape,mouth}=design;
  const eye=orbitY(Math.sign(x),design);
  return -.235*patch(arch,y,eyeSpan,eye,.159,.119)
    +.084*patch(arch,y,eyeSpan,eye+.12,.205,.075)
    +.094*patch(arch,y,eyeSpan+.126,-.08,.16,.13)
    -.065*patch(arch,y,eyeSpan+.108,-.29,.17,.165)
    +.117*patch(x,y,0,.065,.114,.31)
    +.16*patch(x,y,.012,-.103,.118,.10)
    +.055*patch(arch,y,.10,-.15,.095,.075)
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
  const size=256, pixels=new Uint8Array(size*size*4);
  const stains=new Uint8Array(pixels.length);
  let seed=3819;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    seed=(1664525*seed+1013904223)>>>0;
    const grain=(seed>>>24)-128;
    const uneven=Math.sin(x*.14+y*.085)*Math.cos(y*.19+x*.12)*21;
    const data=128+grain*.30+uneven;
    const index=4*(y*size+x);
    pixels.fill(data,index,index+3);
    pixels[index+3]=255;
    stains.set([220+uneven+grain*.11,217+uneven*.85+grain*.10,214+uneven*.65+grain*.08,255],index);
  }
  const mapFrom=data=>{
    const texture=new THREE.DataTexture(data,size,size);
    texture.generateMipmaps=true;
    texture.minFilter=THREE.LinearMipmapLinearFilter;
    texture.magFilter=THREE.LinearFilter;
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
  const shadow=material(design.shadow), iris=material(variant===4?0x534328:0x3c5452,.29);
  const hole=new THREE.MeshBasicMaterial({color:0x050405});
  const gum=material(variant===5?0x302023:0x422020,.39), pupil=material(0x060707,.24);
  const throat=material(0x160b0d,.47), tongue=material(0x241315,.35);
  const enamel=[material(0x8e7c63,.59),material(0x65594d,.74),material(0xa89984,.58)];
  const eyeWhite=material(0x3c3431,.36), cloud=material(0x585956,.43);
  const catchlight=material(0x858982,.22);
  const skinMesh=new THREE.MeshStandardMaterial({vertexColors:true,map:maps.color,bumpMap:maps.bump,bumpScale:.085,roughness:.66});
  const geometry=new THREE.SphereGeometry(1,80,54);
  const position=geometry.attributes.position;
  const color=new THREE.Color(design.skin), bruise=new THREE.Color(design.shadow), blood=new THREE.Color(0x4b201e), pointColor=new THREE.Color();
  const colors=[];
  for(let i=0;i<position.count;i++){
    const y=position.getY(i), depth=position.getZ(i), x=position.getX(i)*crossSection(y,design);
    const front=interval(depth,0,.35);
    const distortion=(variant===5?.063:.03)*Math.sin(x*5+y*7)*front;
    position.setXYZ(i,x+distortion,y+design.split*.049*front*x,.69*depth+front*frontShape(x,y,design));
    const weathering=Math.sin(x*33+y*17+depth*7)*Math.sin(y*42-depth*39+x*11);
    const mottling=.52+.19*Math.sin(x*17+y*9)*Math.cos(y*18-depth*14)+weathering*.12;
    const tired=patch(Math.abs(x),y,design.eyeSpan,.13,.275,.25)*front;
    const lips=patch(x,y,.01,-.41,design.mouth*1.28,.17)*front;
    const folds=design.age*patch(Math.abs(x),y,design.eyeSpan+.04,.02,.23,.063)
      *(Math.sin(y*122+x*11)*.5+.5)*front;
    const forehead=variant===5 ? patch(x,y,0,.49,.59,.19)*front
      *(Math.sin(y*87+x*x*15+x*2)*.5+.5) : 0;
    const stainX=design.split*(design.mouth*.74-.14*(y+.43))+Math.sin(y*31)*.009;
    const streak=patch(x,y,stainX,-.58,.050,.243)*front;
    const veins=patch(x,y,design.split*.31,-.02,.16,.25)*front*
      gaussian(Math.sin(y*23+x*14+Math.sin(y*26)*.65),0,.19);
    pointColor.copy(color).lerp(bruise,Math.min(.93,mottling*.51+tired*.69+lips*.38+folds*.32+forehead*.40+veins*.13));
    const tearX=design.split*(design.eyeSpan+.051-.17*(y+.17))+Math.sin(y*22)*.01;
    const tear=patch(x,y,tearX,-.014,.028,.204)*front;
    pointColor.lerp(blood,Math.min(.78,streak*.66+lips*.11+tear*.46));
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
  const jawStretch=(y,z)=>interval(y,-.98,-.69)*(1-interval(y,-.56,-.34))*interval(z,-.08,.41);
  function stretchJaw(mesh){
    const position=mesh.geometry.attributes.position, values=[];
    for(let i=0;i<position.count;i++){
      const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
      const stretch=jawStretch(y,z);
      values.push(x+design.split*.029*stretch,y-.14*stretch,z+.055*stretch);
    }
    mesh.geometry.morphAttributes.position=[new THREE.Float32BufferAttribute(values,3)];
    mesh.updateMorphTargets();
    jawMeshes.push(mesh);
  }
  stretchJaw(skin);
  oval(face,shadow,.038,-1.05,-.27,.23,.49,.28).rotation.z=.15;
  const clothes=material(variant===4?0x23281f:0x1b2225,.86);
  oval(face,clothes,0,-1.55,-.34,1.08,.51,.42).rotation.z=variant===4?.22:-.14;
  for(const side of [-1,1]){
    const x=side*design.eyeSpan, y=orbitY(side,design), z=faceZ(x,y,design);
    const warped=side===design.split;
    const socket=oval(face,hole,x,y,z+.029,.143,warped?.084:.071,.061);
    socket.rotation.z=side*-.15+design.age*.12;
    const eyeX=x-side*.018, eyeY=y+(warped?.007:-.005), eyeZ=z+.091;
    const blind=variant===3&&warped || variant===5&&!warped;
    const eyeball=oval(face,blind?cloud:eyeWhite,eyeX,eyeY,eyeZ,.073,warped?.040:.027,.022);
    eyeball.rotation.z=socket.rotation.z*.52;
    if(!blind){
      oval(face,iris,eyeX-side*.005,eyeY-.003,eyeZ+.021,.019,warped?.022:.018,.005);
      oval(face,pupil,eyeX-side*.006,eyeY-.001,eyeZ+.026,.009,variant===5?.016:.010,.003);
    }
    oval(face,catchlight,eyeX-.011,eyeY+.009,eyeZ+.027,.004,.003,.002);
    oval(face,hole,side*.071,-.151,faceZ(side*.071,-.151,design)-.009,.028,.009,.014).rotation.z=.25*side;
  }
  const {mouth,gape}=design, upper=-.33, bottom=upper-gape;
  const cavity=new THREE.Shape();
  cavity.moveTo(-mouth,upper-.023);
  cavity.bezierCurveTo(-mouth*.72,upper+.048,-mouth*.28,upper+.030,.011,upper+.016);
  cavity.bezierCurveTo(mouth*.46,upper+.036,mouth*.78,upper+.018,mouth*1.04,upper-.096);
  cavity.bezierCurveTo(mouth*.99,bottom+.011,mouth*.33,bottom-.043,-.021,bottom);
  cavity.bezierCurveTo(-mouth*.63,bottom+.013,-mouth*1.07,bottom+.096,-mouth,upper-.023);
  const aperture=new THREE.Mesh(new THREE.ShapeGeometry(cavity,16),throat);
  const lip=aperture.geometry.attributes.position;
  for(let i=0;i<lip.count;i++){
    const x=lip.getX(i), y=lip.getY(i);
    lip.setZ(i,Math.max(faceZ(x,y,design)+.024,.46+Math.max(0,y+.48)*.17));
  }
  aperture.geometry.computeVertexNormals();
  face.add(aperture);
  stretchJaw(aperture);
  oval(lowerTeeth,tongue,-mouth*.09,bottom+.079,.503,mouth*.51,.039,.037).rotation.z=-.12;
  for(const side of [-1,1]){
    stretchJaw(detail(gum,[
      [0,upper+.017],[side*mouth*.44,upper+.033],[side*mouth,upper-(side>0?.089:.032)],
      [side*mouth*.79,bottom+.069],[0,bottom-.007],
    ],variant===5?.018:.013));
  }
  function tooth(parent,i,x,y,z,w,h,angle){
    const mesh=new THREE.Mesh(toothGeometry,enamel[i%enamel.length]);
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,.028);
    mesh.rotation.set(Math.sin(i*12)*.19,Math.sin(i*2.7)*.22,angle+(parent===lowerTeeth?Math.PI:0));
    parent.add(mesh);
  }
  const count=variant===5?12:10;
  for(let i=0;i<count;i++){
    const offset=i-(count-1)*.5;
    const x=(offset+Math.sin(i*4.8)*.31)*mouth*1.71/count;
    const yy=upper-.031-Math.abs(offset)*.004+Math.sin(i*2.9)*.014;
    const length=(variant===5?.079:.052)*(i%4===2?.44:1.04)+Math.abs(Math.sin(i*2.7))*.031;
    const lowX=x*.74, lower=bottom+.069+Math.abs(offset)*.008+Math.cos(i*4.1)*.012;
    if(i!==(variant===4?2:6) && (variant===5 || i!==8))tooth(teeth,i,x,yy,Math.max(.50,faceZ(x,yy,design)+.047),
      mouth*(i%3===0?1.18:1.75)/count,length,offset*-.056+Math.sin(i)*.22);
    if(i>0 && i<count-1 && i!==(variant===3?5:3))tooth(lowerTeeth,i+1,lowX,lower,Math.max(.473,faceZ(lowX,lower,design)+.038),
      mouth*1.39/count,length*.63,offset*.064+Math.cos(i)*.21);
  }
  if(design.hair){
    const hair=material(design.hair), strand=material(variant===3?0x322b25:0x635f55);
    oval(face,hair,0,.20,-.26,design.width*1.04,.83,.525);
    for(let i=0;i<48;i++){
      const angle=1.27+i/47*(Math.PI*2-2.54);
      const x=Math.sin(angle)*design.width, z=Math.cos(angle)*.66;
      const fall=variant===3?.79:1.04, wave=Math.sin(i*1.73);
      tube(i%4?hair:strand,[[x*.41,.887,z*.50],[x*.87,.64,z*.74],[x*1.01,.22,z*.96-.054],
        [x*(1+.08*wave),-.31,z*(.96+.06*wave)-.054],[x*.93+wave*.16,-fall-wave*.18,z*.90]],.013+(i%5)*.0021,true);
    }
  }
  return {face,lowerTeeth,teeth,jawMeshes,jawSide:design.split};
}

export function createScareVisual(renderer){
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(54,1,.05,30);
  const shadeScene=new THREE.Scene();
  const size=new THREE.Vector2(), clearColor=new THREE.Color();
  const sphere=new THREE.SphereGeometry(1,20,16), tooth=new THREE.CylinderGeometry(.46,.29,1,7,2), maps=skinMaps();
  const masks=new Map(Object.entries(designs).map(([floor,design])=>[Number(floor),makeFace(design,sphere,tooth,maps,Number(floor))]));
  for(const {face} of masks.values())scene.add(face);
  const key=new THREE.DirectionalLight(0xe3e9e7,1.56);
  key.position.set(-2.2,-1.7,2.4);
  const rim=new THREE.DirectionalLight(0x8c9fa7,.84);
  rim.position.set(1.05,1.25,-2.1);
  const ambient=new THREE.HemisphereLight(0xc2c9c4,0x927766,.08);
  scene.add(key,rim,ambient);
  const shade=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
    uniforms:{strength:{value:0},edge:{value:0}},
    vertexShader:`
      varying vec2 uvScreen;
      void main(){
        uvScreen=uv;
        gl_Position=vec4(position.xy,.99,1.);
      }`,
    fragmentShader:`
      varying vec2 uvScreen;
      uniform float strength;
      uniform float edge;
      void main(){
        float vignette=smoothstep(.15,.70,length(uvScreen-.5));
        gl_FragColor=vec4(.008,.010,.011,clamp(strength+vignette*edge,0.,1.));
      }`,
  }));
  shade.frustumCulled=false;
  shadeScene.add(shade);
  return {
    render(floor,kind,progress,reducedMotion=false){
      const t=THREE.MathUtils.clamp(progress,0,1);
      const selected=masks.get(floor)??masks.get(3), caught=kind==='caught';
      for(const mask of masks.values())mask.face.visible=mask===selected;
      renderer.getSize(size);
      const aspect=size.x/Math.max(1,size.y);
      if(aspect!==camera.aspect){camera.aspect=aspect;camera.updateProjectionMatrix();}
      const {face,teeth,lowerTeeth,jawMeshes,jawSide}=selected;
      const side=floor===4?-1:1;
      const jawWidth=floor===5?1:.73;
      const reveal=caught?interval(t,.039,.159)*(1-interval(t,.872,.923)):
        interval(t,.027,.175)*(1-interval(t,.51,.91));
      const impact=interval(t,.094,.172);
      const settle=interval(t,.176,.32);
      const twitch=interval(t,.36,.38)*(1-interval(t,.39,.455));
      const recoil=caught&&!reducedMotion?impact*(1-settle):0;
      const shake=caught&&!reducedMotion ? recoil*Math.sin(t*153) : 0;
      const jaw=caught?jawWidth*(.22+.73*impact-.24*settle+.27*twitch):.28*reveal;
      shade.material.uniforms.strength.value=caught?.56:.19*reveal;
      shade.material.uniforms.edge.value=caught?.50:.42*reveal;
      key.color.setHex(floor===5?0xc0dbde:floor===4?0xf9d9b7:0xd9e6db);
      key.position.x=-side*2.2;
      key.intensity=(caught?(1.82-.24*settle):1.31)*reveal;
      rim.intensity=(caught?1.94:.87)*reveal;
      ambient.intensity=.085*reveal;
      camera.position.set(.085*shake,.041*shake,
        caught ? (reducedMotion?2.06:3.85-2.25*impact+.29*settle-.055*twitch) : 2.71-.24*reveal);
      camera.rotation.z=side*.09*shake;
      const sideDistance=(camera.position.z-.53)*Math.tan(THREE.MathUtils.degToRad(camera.fov*.5))*aspect;
      if(caught){
        const openingTilt=reducedMotion?.065:.57*(1-impact);
        const convulsion=reducedMotion?.03*twitch:.24*twitch;
        face.position.set(side*(reducedMotion?.018:.29*(1-impact)-.13*recoil+.09*twitch),.16-.05*recoil,0);
        face.rotation.set(.16-.24*impact+.14*twitch,side*(openingTilt+convulsion),side*(-.09-openingTilt*.36+convulsion));
      }else{
        face.position.set(side*(sideDistance+.52-(reducedMotion?.72:1.04)*reveal),-.17,0);
        face.rotation.set(-.065,side*.44,side*-.20);
      }
      for(const mesh of jawMeshes)mesh.morphTargetInfluences[0]=jaw;
      teeth.position.y=.006*Math.sin(t*42)*reveal;
      lowerTeeth.position.set(jawSide*.024*jaw,-.102*jaw,.034*jaw);
      const autoClear=renderer.autoClear;
      renderer.autoClear=false;
      try {
        if(caught){
          const alpha=renderer.getClearAlpha();
          renderer.getClearColor(clearColor);
          renderer.setClearColor(0x020303,1);
          renderer.clear();
          renderer.setClearColor(clearColor,alpha);
        }
        renderer.render(shadeScene,camera);
        renderer.clearDepth();
        renderer.render(scene,camera);
      }finally{renderer.autoClear=autoClear;}
    },
  };
}
