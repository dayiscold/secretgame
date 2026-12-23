import * as THREE from 'three';
import { winterSurfaces } from './winter-flat-art.js';

const PI=Math.PI, turn=PI/2;
// Plan in metres. Doors are gaps in these runs, with non-colliding lintels.
const walls=[
  [-4,-.05,4,.05],[-4.05,0,-3.95,7],[3.95,0,4.05,7],
  [-4,6.95,-.58,7.05],[.58,6.95,4,7.05],
  [-.50,0,-.40,2.38],[-.50,3.64,-.40,4],
  [-4,3.95,-2.64,4.05],[-1.36,3.95,.56,4.05],[1.84,3.95,4,4.05],
];
const furniture=[
  [-3.95,.45,-3.30,3.77],[-1.39,.24,-.51,1.94],[-3.13,.05,-.89,.18],[.65,.05,2.95,.18],
  [-.40,.53,.26,1.96],[3.02,.68,3.95,3.26],[2.05,3.38,3.95,3.95],
  [-1.27,4.05,-.37,4.50],[-3.46,6.22,-1.45,6.95],[3.38,4.46,3.95,6.46],
  [1.48,6.52,3.19,6.95],[-3.95,4.45,-3.40,5.85],
];
export const flatSolids=[...walls,...furniture].map(([x,z,u,v])=>[(x+u)/2,(z+v)/2,u-x,v-z]);
export const flatSpots={kettle:[-3.49,1.03,2.38],dishes:[-3.49,.94,1.29],window:[-2,1.55,0],
  light:[-.85,1.48,6.91],phone:[-.82,.92,4.39],closet:[-2.51,1.25,6.21],
  tv:[.23,.85,1.303],note:[-3.30,1.18,3.55]};

function pictureTube(root) {
  const glass=new THREE.PlaneGeometry(.598,.425,22,18),pos=glass.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),u=x/.299,v=y/.2125;
    pos.setXYZ(i,x*(1-.05*v*v),y*(1-.055*u*u),.031*(1-u*u)*(1-v*v));
  }
  const time={value:0},power={value:0},channel={value:0};
  const screen=new THREE.Mesh(glass,new THREE.ShaderMaterial({
    uniforms:{time,power,channel},
    vertexShader:`
      varying vec2 signal;
      void main(){
        signal=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 signal;
      uniform float time;
      uniform float power;
      uniform float channel;
      void main(){
        vec2 p=floor(signal*vec2(235.,168.));
        float noise=fract(sin(dot(p,vec2(73.23,4.43))+floor(time*23.))*871.9);
        float line=.88+.12*sin(signal.y*640.);
        float band=smoothstep(.71,.99,sin(signal.y*5.-time*2.7));
        float light=dot(signal-.5,signal-.5);
        vec3 dark=vec3(.017,.027,.031)+.051*smoothstep(.64,.92,signal.y);
        vec3 color=vec3(.54,.77,1.)*line*(noise*1.28+.07+band*.36);
        if(channel>.5){
          vec2 uv=signal;
          if(channel<1.5){
            color=vec3(.06,.19,.37)+.15*sin(uv.y*13.+time*.8);
            vec2 head=(uv-vec2(.34+.014*sin(time),.65))*vec2(1.33,1.);
            if(length(head)<.153)color=head.y>.073?vec3(.1):vec3(.85,.51,.34);
            if(length((uv-vec2(.34,.26))*vec2(1.2,1.))<.29)color=vec3(.08,.14,.21);
            if(uv.x>.55&&uv.x<.92&&uv.y>.39&&uv.y<.85)color=vec3(.42,.52,.62)*(.57+.43*noise);
            if(uv.y<.22)color=uv.y>.145?vec3(.77,.15,.07):vec3(.08,.1,.18);
            if(uv.y<.12&&uv.y>.065&&fract(sin(floor(uv.x*116.+time*14.))*42.)>.43)color=vec3(.87);
          }else{
            color=vec3(.1,.36,.19)*(.84+.16*step(.5,fract(uv.x*7.)));
            if(abs(length((uv-.5)*vec2(1.3,1.))-.16)<.008||abs(uv.x-.5)<.004)color=vec3(.8);
            if(length(uv-vec2(.5+.32*sin(time),.5+.18*sin(time*2.7)))<.017)color=vec3(1.);
          }
          color*=line*(.92+.19*noise);
        }
        gl_FragColor=vec4(mix(dark,color,power)*(1.-1.45*light),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  screen.position.set(.196,.85,1.303);screen.rotation.y=Math.PI/2;
  const glow=new THREE.PointLight(0x9bc3ff,0,2.6);
  glow.position.set(.49,.85,1.303);
  root.add(screen,glow);
  return (t,on,source=0)=>{
    channel.value=source;
    time.value=t;power.value=on?1:0;
    glow.intensity=on?.91+.14*Math.sin(t*35)+.14*Math.sin(t*53):0;
  };
}

// Bake local transforms, per-part tints and metric texture coordinates once.
// A whole fitting or piece of furniture does not require its own draw call.
export function builder(parent,art=winterSurfaces()){
  const batches=new Map(), stack=new THREE.Matrix4();
  const V=THREE.Vector3;
  const cube=new THREE.BoxGeometry(),plane=new THREE.PlaneGeometry();
  const ball=new THREE.SphereGeometry(1,14,10);
  const base=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.65});
  const axis=new V(0,1,0),p=new V(),n=new V(),tint=new THREE.Color();
  const matrices=new THREE.Matrix4(),normal=new THREE.Matrix3();
  const quaternion=new THREE.Quaternion(),euler=new THREE.Euler(),scale=new V(),origin=new V();
  function at(x,y,z,angle,fn){
    const saved=stack.clone();
    stack.multiply(new THREE.Matrix4().makeRotationY(angle).setPosition(x,y,z));
    fn();stack.copy(saved);
  }
  function put(g,x,y,z,w,h,d,m,ry=0,rz=0,rx=0){
    let material=base;
    if(Array.isArray(m)){material=m[0];tint.set(m[1]);}
    else if(m.isMaterial){material=m;tint.set(0xffffff);}
    else tint.set(m);
    if(!batches.has(material))batches.set(material,{position:[],normal:[],uv:[],color:[],index:[]});
    const b=batches.get(material),offset=b.position.length/3,repeat=material.userData.period;
    if(ry.isQuaternion)quaternion.copy(ry);
    else quaternion.setFromEuler(euler.set(rx,ry,rz,'YXZ'));
    matrices.compose(origin.set(x,y,z),quaternion,scale.set(w,h,d)).premultiply(stack);
    normal.getNormalMatrix(matrices);
    const a=g.attributes;
    for(let i=0;i<a.position.count;i++){
      p.fromBufferAttribute(a.position,i).applyMatrix4(matrices);
      n.fromBufferAttribute(a.normal,i);
      const u=repeat?(Math.abs(n.x)>.5?d:w)/repeat:1;
      const v=repeat?(Math.abs(n.y)>.5?d:h)/repeat:1;
      n.applyNormalMatrix(normal);
      const occlusion=.79+.21*THREE.MathUtils.smoothstep(p.y,0,.26);
      b.position.push(p.x,p.y,p.z);b.normal.push(n.x,n.y,n.z);
      b.color.push(tint.r*occlusion,tint.g*occlusion,tint.b*occlusion);
      b.uv.push(a.uv.getX(i)*u,a.uv.getY(i)*v);
    }
    for(const i of g.index.array)b.index.push(offset+i);
  }
  const box=(...a)=>put(cube,...a);
  const card=(x,y,z,w,h,m,ry=0,rx=0)=>put(plane,x,y,z,w,h,1,m,ry,0,rx);
  const orb=(x,y,z,w,h,d,m,ry=0,rz=0)=>put(ball,x,y,z,w,h,d,m,ry,rz);
  const shadow=(x,y,z,w,d)=>card(x,y+.002,z,w,d,art.shadow,0,-turn);
  const cylinders=new Map();
  function cyl(x,y,z,r,h,m,top=r,rx=0,rz=0){
    const ratio=top/r;
    if(!cylinders.has(ratio))cylinders.set(ratio,new THREE.CylinderGeometry(ratio,1,1,20));
    put(cylinders.get(ratio),x,y,z,r,h,r,m,0,rz,rx);
  }
  const tube=new THREE.CylinderGeometry(1,1,1,8);
  function rod(x,y,z,u,v,t,r,m){
    const dir=new V(u-x,v-y,t-z),length=dir.length();
    put(tube,(x+u)/2,(y+v)/2,(z+t)/2,r,length,r,m,new THREE.Quaternion().setFromUnitVectors(axis,dir.normalize()));
  }
  function bend(points,r,m,steps=18){
    const curve=new THREE.CatmullRomCurve3(points.map(q=>new V(...q)));
    put(new THREE.TubeGeometry(curve,steps,r,7),0,0,0,1,1,1,m);
  }
  function flush(target=parent){
    for(const [m,b] of batches){
      const g=new THREE.BufferGeometry();
      for(const key of ['position','normal','uv','color']){
        g.setAttribute(key,new THREE.Float32BufferAttribute(b[key],key==='uv'?2:3));
      }
      g.setIndex(b.index);
      const mesh=new THREE.Mesh(g,m);
      mesh.receiveShadow=!m.transparent;
      target.add(mesh);
    }
    batches.clear();
  }
  return {at,box,card,orb,cyl,rod,bend,put,shadow,flush,art};
}

export function buildWinterFlat(scene,quality,{floor=2,surfaces,year=1998}={}){
  const root=new THREE.Group();
  const home=floor===5,guest=floor===3;
  root.name='Квартира • '+floor+' этаж';root.position.y=(floor-1)*3;scene.add(root);
  const solids=flatSolids,spots=flatSpots;
  const {at,box,card,orb,cyl,rod,bend,put,shadow,flush,art}=builder(root,surfaces??winterSurfaces(year));
  const cream=0xe0d5b9,white=0xece7d7,dark=0x251e1a,ink=0x141418,beige=0xb9a68b;
  const steel=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.58,roughness:.31,color:0xb1b5b3});
  const china=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.29,color:0xf5ebd6});
  const brass=[steel,0xe6b65c],enamel=[china,0x437f83],blue=0x205684;
  const wood=[art.oak,0x966848],pine=[art.oak,0xecd9b1],walnut=[art.oak,0x79564e];
  const lampShade=new THREE.MeshStandardMaterial({vertexColors:true,color:0xf2e5bf,
    emissive:0xffce84,emissiveIntensity:1.75,roughness:.47});
  const lamps=[];
  const electric=new THREE.Group();root.add(electric);
  const lower=quality==='integrated'||quality==='low';
  function fixture(x,z,drop,watt){
    cyl(x,2.67,z,.105,.065,beige,.082);
    rod(x,2.65,z,x,2.7-drop,z,.007,dark);
    cyl(x,2.73-drop,z,.044,.08,brass);
    cyl(x,2.61-drop,z,.21,.17,lampShade,.068);
    cyl(x,2.526-drop,z,.212,.013,brass);
    orb(x,2.533-drop,z,.085,.063,.085,lampShade);
    const bulb=new THREE.PointLight(guest?0xfbe9d2:0xffcd8d,watt,5.3,1.72);
    bulb.position.set(x,2.43-drop,z);electric.add(bulb);lamps.push({bulb,watt});
  }
  fixture(-2.01,2.06,.31,8.5);fixture(1.81,2.06,.39,8);
  fixture(-.52,5.50,.09,7.1);

  box(0,2.745,3.5,8,.09,7,0xdbd6c6);
  box(-2.225,-.05,2,3.55,.10,4,art.lino);
  box(1.775,-.05,2,4.45,.10,4,art.planks);
  box(0,-.05,5.5,8,.10,3,art.planks);
  const wall=(x,z,w,material,angle)=>at(x,0,z,angle,()=>{
    box(0,1.35,0,w,2.70,.10,material);
    for(const s of [-1,1]){
      box(0,.044,s*.064,w,.088,.028,wood);
      box(0,2.66,s*.068,w,.079,.04,cream);
      box(0,2.615,s*.058,w,.018,.02,beige);
    }
  });
  wall(-4,2,4,art.kitchen,turn);wall(4,2,4,art.room,turn);
  for(const x of [-4,4])wall(x,5.5,3,art.hall,turn);
  for(const i of [3,4,5,6,7,8,9]){
    const [x,z,u,v]=walls[i],vertical=v-z>u-x;
    wall((x+u)/2,(z+v)/2,Math.max(v-z,u-x),art.hall,vertical?turn:0);
  }
  const jamb=(x,z,w,angle)=>at(x,0,z,angle,()=>{
    box(0,2.42,0,w,.56,.10,art.hall);
    box(0,2.16,0,w+.12,.057,.145,wood);
    for(const s of [-1,1]){
      box(s*(w+.045)/2,1.07,0,.062,2.14,.150,wood);
      box(s*(w+.079)/2,1.07,0,.014,2.14,.160,pine);
    }
    box(0,.007,0,w,.014,.14,wood);
  });
  jamb(0,7,1.16,0);jamb(-2,4,1.28,0);jamb(1.2,4,1.28,0);jamb(-.45,3.01,1.26,turn);
  // No central post, curtains or glass in the kitchen sightline.
  function windowBay(x,left,right,material){
    const kitchen=x<0;
    wall((left+x-1.10)/2,0,x-1.10-left,material,0);
    wall((right+x+1.10)/2,0,right-x-1.10,material,0);
    box(x,.386,0,2.20,.772,.1,material);
    box(x,2.535,0,2.20,.33,.1,material);
    box(x,.777,.05,2.34,.046,.255,white);
    for(const u of [-1.064,.64,1.064]){
      box(x+u,1.585,0,.076,1.57,.108,white);
      box(x+u+.032,1.585,.056,.018,1.57,.021,cream);
    }
    for(const y of [.823,2.335])box(x,y,0,2.19,.060,.12,cream);
    box(x+.846,1.96,0,.416,.06,.12,white);
    box(x+.68,1.48,.085,.018,.126,.055,brass);
    for(let j=0;j<20;j++){
      const u=x-.86+j*.09;
      box(u,.41,.109,.066,.52,.11,cream);
      box(u,.41,.166,.043,.48,.015,white);
    }
    for(const y of [.2,.62])rod(x-1.1,y,.112,x+1.1,y,.112,.032,cream);
    const curtainZ=kitchen?.167:.245;
    rod(x-1.255,2.48,curtainZ,x+1.255,2.48,curtainZ,.019,wood);
    for(const s of [-1,1]){
      const g=new THREE.PlaneGeometry(.53,kitchen?1.39:2.16,40,12),p=g.attributes.position;
      for(let i=0;i<p.count;i++){
        const u=p.getX(i),v=p.getY(i);
        const fold=Math.sin(65*u+v*.45);
        p.setXYZ(i,u*(1-.12*v),v+.017*fold,.057*fold+.01*Math.sin(16*v));
      }
      g.computeVertexNormals();
      put(g,x+s*1.01,kitchen?1.77:1.40,curtainZ,1,1,1,kitchen?art.plaid:[art.cloth,0x929f80]);
      for(let i=0;i<5;i++)cyl(x+s*1.01-.18+i*.09,2.46,curtainZ,.012,.08,brass);
    }
  }
  windowBay(-2,-4,-.45,art.kitchen);
  if(home){
    // The balcony door is already swung against the outside wall. Leave a
    // full-height opening and a flush threshold for the player's feet.
    wall(.425,0,1.75,art.room,0);wall(3.15,0,1.7,art.room,0);
    jamb(1.8,0,1,0);
    for(const k of [-1,1]){
      box(2.81+k*.45,1.07,-.09,.075,2.1,.068,cream);
      box(2.81,1.07+k*1.013,-.09,.91,.075,.068,cream);
    }
    box(2.81,.427,-.09,.85,.77,.053,white);
    box(2.81,.813,-.09,.88,.065,.067,cream);
    box(3.25,.98,-.145,.037,.19,.069,brass);
    rod(.91,2.44,.125,2.68,2.44,.125,.018,wood);
    for(const k of [-1,1])for(let f=0;f<7;f++){
      const x=1.8+k*(.59+f*.056);
      cyl(x,1.31,.127+.028*Math.sin(f),.047,2.22,[art.cloth,f%2?0x68585c:0x9a8474]);
    }
  }else windowBay(1.8,-.45,4,art.room);

  function handle(x,y,z,w){
    for(const s of [-1,1])rod(x+s*w/2,y,z,x+s*w/2,y,z+.03,.008,brass);
    rod(x-w/2,y,z+.03,x+w/2,y,z+.03,.009,brass);
  }
  function panel(x,y,z,w,h,m){
    box(x,y,z,w,h,.027,m);
    for(const s of [-1,1]){
      box(x+s*(w/2-.033),y,z+.018,.025,h-.046,.012,m);
      box(x,y+s*(h/2-.033),z+.018,w-.067,.022,.012,m);
    }
  }
  function cup(x,y,z,m){
    cyl(x,y+.05,z,.038,.10,m,.052);
    cyl(x,y+.101,z,.045,.002,0x553320);
    bend([[x+.044,y+.08,z],[x+.076,y+.071,z],[x+.07,y+.023,z],[x+.04,y+.022,z]],.008,m,10);
  }
  function pot(x,y,z){
    cyl(x,y+.08,z,.074,.16,0x975139,.115);
    cyl(x,y+.155,z,.12,.026,0xb36a45);
    cyl(x,y+.17,z,.105,.009,0x342820);
    for(let i=0;i<10;i++){
      const angle=2.4*i,dx=Math.sin(angle),dz=Math.cos(angle),v=y+.24+i*.022;
      rod(x,y+.17,z,x+.09*dx,v,z+.09*dz,.004,0x48572e);
      orb(x+.131*dx,v+.016,z+.131*dz,.044,.017,.106,i%2?0x47632d:0x647741,angle,.21);
    }
  }
  pot(-2.78,.801,.09);
  if(!home){pot(1.15,.801,.10);pot(2.42,.801,.10);}
  // Cooker, enamel sink, wall cupboards and an old single-door refrigerator.
  at(-3.95,0,2.2,turn,()=>{
    box(.41,1.28,.016,2.66,.86,.032,art.tile);
    box(.74,.415,.31,1.96,.79,.59,wood);
    box(.74,.849,.316,1.98,.058,.643,cream);
    box(.74,.844,.637,1.98,.013,.008,steel);
    for(let i=0;i<4;i++){
      const u=.006+i*.49;
      panel(u,.44,.618,.482,.72,pine);handle(u,.712,.646,.13);
      panel(u,1.98,.32,.481,.71,cream);handle(u,1.74,.346,.13);
    }
    box(.74,1.985,.15,1.96,.74,.30,pine);
    box(.92,.887,.335,.612,.028,.48,steel);
    box(.92,.901,.335,.541,.005,.41,0x575a58);
    bend([[.95,.90,.116],[.95,1.22,.116],[.95,1.226,.319],[.95,1.169,.345]],.016,steel);
    for(const s of [-1,1]){
      cyl(.95+s*.11,.965,.13,.024,.153,steel);
      box(.95+s*.11,1.04,.13,.083,.016,.026,s<0?blue:0x962d26);
    }
    for(let i=0;i<5;i++){
      cyl(1.45,.886+.014*i,.312,.095,.023,china,.127);
      cyl(1.45,.90+.014*i,.312,.12,.004,blue);
      cyl(1.45,.903+.014*i,.312,.114,.003,china);
    }
    box(.376,.896,.422,.36,.038,.293,pine,.12);
    orb(.395,.974,.409,.143,.076,.088,0xb57541);
    for(let j=0;j<3;j++)box(.325+j*.067,1.042,.41,.008,.006,.089,0xe6b670,.24);
    for(let i=0;i<3;i++){
      const x=.14+i*.148;
      cyl(x,.97,.113,.052,.188,china);
      cyl(x,1.067,.113,.057,.018,enamel);
      cyl(x,.975,.113,.053,.019,blue);
    }
    box(-.56,.444,.323,.626,.854,.622,white);
    box(-.56,.44,.64,.552,.435,.047,dark);
    box(-.56,.428,.669,.466,.293,.018,0x272729);
    handle(-.56,.66,.655,.422);
    for(let i=0;i<5;i++)cyl(-.77+i*.105,.79,.655,.034,.054,dark,.034,turn);
    box(-.56,.891,.321,.636,.038,.637,cream);
    for(const x of [-.708,-.411])for(const z of [.173,.468]){
      cyl(x,.919,z,.10,.022,dark);
      cyl(x,.94,z,.059,.026,steel);
      for(const a of [-1,1])box(x,.958,z,.244,.017,.017,ink,a*.78);
    }
    box(-1.247,.805,.297,.638,1.59,.589,0xb8bda9);
    box(-1.247,.823,.609,.624,1.526,.058,cream);
    box(-1.014,.953,.653,.03,.43,.042,steel);
    box(-1.29,1.401,.642,.2,.04,.008,brass);
    box(-1.35,1.18,.647,.202,.24,.004,white,0,.119);
    orb(-1.352,1.278,.658,.024,.025,.009,0xba4634);
    for(let k=0;k<4;k++)box(-1.35,1.23-k*.024,.65,.131,.004,.004,0x5f6364);
    cyl(-1.227,1.689,.31,.123,.177,enamel,.144);
    cyl(-1.227,1.79,.31,.15,.025,steel);
    orb(-1.227,1.818,.31,.032,.024,.032,dark);
    card(-.56,1.414,.039,.41,.52,art.calendar);
  });
  shadow(-3.62,0,2.11,1.30,4.7);
  box(-.93,.75,.88,.828,.066,1.185,art.plaid);
  box(-.546,.667,.88,.038,.17,1.19,art.plaid);
  for(const s of [-1,1])for(const t of [-1,1])box(-.93+s*.335,.36,.88+t*.488,.051,.725,.051,pine);
  shadow(-.93,0,.88,1.2,1.72);
  for(const s of [-1,1])for(const t of [-1,1])box(-.932+s*.152,.23,1.697+t*.152,.039,.46,.039,wood);
  box(-.932,.44,1.697,.397,.053,.398,pine);
  cup(-1.165,.783,1.24,china);
  if(!home){
    cup(-.76,.783,.758,enamel);
    cyl(-.935,.798,.961,.151,.031,china);
    for(let i=0;i<4;i++)orb(-.99+(i%2)*.108,.856,.91+Math.floor(i/2)*.11,.056,.055,.057,i%2?0xc8801d:0x993819);
  }

  // Rounded sections preserve a straight seam between neighbouring cushions.
  // The covers bulge away from the seam with a little compression in the middle.
  function cushion(x,y,z,w,h,d,m,r,ry=0,rz=0,rx=0,pillow=false){
    const g=new THREE.BoxGeometry(1,1,1,8,8,8);
    const {position,normal}=g.attributes;
    const p=new THREE.Vector3(),v=new THREE.Vector3();
    const size=new THREE.Vector3(w,h,d);
    const hi=size.clone().multiplyScalar(.5).addScalar(-r),lo=hi.clone().negate();
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i);
      // Concentrate the subdivisions near the rolled edges.
      for(const axis of ['x','y','z'])p[axis]=.5*Math.sin(PI*p[axis])*size[axis];
      v.copy(p).clamp(lo,hi);p.sub(v).normalize();
      normal.setXYZ(i,p.x,p.y,p.z);
      p.multiplyScalar(r).add(v);
      const fullness=(1-(2*p.x/w)**2)*(1-(2*p.y/h)**2);
      p.z*=1+fullness*(pillow?.45:.06);
      position.setXYZ(i,p.x/w,p.y/h,p.z/d);
    }
    // put() scales a unit mesh, so compensate for the inverse normal scale.
    for(let i=0;i<normal.count;i++){
      p.fromBufferAttribute(normal,i).multiply(size).normalize();
      normal.setXYZ(i,p.x,p.y,p.z);
    }
    put(g,x,y,z,w,h,d,m,ry,rz,rx);
  }
  // Living room: wall carpet, pull-out sofa, record cabinet and a tube TV.
  card(1.63,.006,2.01,2.39,3.04,art.carpet,0,-turn);
  card(3.936,1.63,1.97,2.50,1.54,art.carpet,-turn);
  if(home)at(3.95,0,1.97,-turn,()=>{
    shadow(0,0,.49,3.04,1.72);
    for(const k of [-1,1]){
      for(const d of [.12,.91])box(1.17*k,.20,d,.089,.40,.085,wood);
      box(1.23*k,.54,.51,.074,k<0?.85:.5,.992,wood);
      box(1.218*k,k<0?.96:.785,.51,.106,.043,1.02,pine);
    }
    box(0,.419,.51,2.40,.11,.986,wood);
    cushion(0,.55,.51,2.39,.17,.977,[art.cloth,0xdedbc3],.061);
    cushion(-.89,.723,.508,.47,.19,.69,art.plaid,.086,.084,.08,0,true);
    cushion(.31,.671,.523,1.746,.125,.996,[art.cloth,0x59645f],.049);
    for(let i=0;i<38;i++){
      const a=i/37;
      box(-.533+a*1.698,.606+.037*Math.sin(a*16),1.01+.013*Math.sin(i),.047,.16,.031,[art.cloth,0x59645f]);
    }
    box(.82,.745,.512,.39,.027,.964,art.plaid);
  });
  else at(3.95,0,1.97,-turn,()=>{
    const velour=[art.cloth,0x86513c];
    shadow(0,0,.49,3.28,1.50);
    box(0,.224,.426,2.46,.337,.82,wood);
    for(const s of [-1,1]){
      cushion(s*1.188,.387,.45,.181,.514,.894,velour,.049);
      cushion(s*1.188,.657,.45,.184,.045,.882,wood,.019);
      cushion(s*.549,.455,.54,1.091,.178,.732,velour,.044);
      cushion(s*.549,.736,.21,1.09,.643,.23,velour,.056,0,0,-.17);
      cushion(s*.795,.742,.49,.441,.437,.161,[art.cloth,0xc8a262],.066,.16*s,.211*s,-.43,true);
      for(let j=0;j<3;j++)orb(s*.549+(j-1)*.28,.765,.326,.018,.018,.013,wood);
    }
    box(.42,.551,.69,.512,.028,.450,art.plaid);
    box(.42,.361,.917,.512,.389,.034,art.plaid);
  });
  at(-.4,0,1.23,turn,()=>{
    shadow(0,0,.34,1.75,1.04);
    box(0,.299,.297,1.36,.511,.566,wood);
    for(const s of [-1,1]){
      panel(.335*s,.31,.584,.65,.424,walnut);
      handle(.335*s,.417,.602,.192);
    }
    box(0,.85,.29,.855,.556,.499,walnut);
    box(0,.851,.551,.837,.533,.048,dark);
    box(-.073,.85,.579,.613,.451,.025,ink);
    for(let i=0;i<2;i++)cyl(.319,1.021-i*.12,.59,.049,.048,steel,.045,turn);
    for(let i=0;i<10;i++)box(.321,.645+i*.018,.58,.122,.009,.012,0x544d46);
    for(const s of [-1,1])rod(0,1.126,.21,.376*s,1.51,.21,.005,steel);
    orb(0,1.121,.21,.088,.052,.075,dark);
  });
  const television=pictureTube(root);
  at(3,0,3.95,PI,()=>{
    box(0,1.067,.226,1.881,2.094,.44,walnut);
    for(const s of [-1,1]){
      panel(s*.463,.385,.466,.909,.60,wood);
      handle(s*.22,.561,.489,.16);
      panel(s*.463,1.864,.466,.909,.424,wood);
    }
    for(const y of [.713,1.165,1.61]){
      box(0,y,.31,1.883,.041,.488,wood);
    }
    for(let i=0;i<20;i++){
      const h=.208+Math.sin(i*2.7)*.043;
      box(-.803+i*.048,.734+h/2,.488,.046,h,.12,[0x724431,0x4f7062,0x8c4732,0xcc965c,0x44333b][i%5]);
      box(-.803+i*.048,.791,.552,.039,.013,.004,brass);
    }
    for(let i=0;i<(home?5:8);i++){
      cyl(-.726+i*.18,1.273,.497,.037,.177,china,.068);
      cyl(-.726+i*.18,1.343,.497,.067,.01,brass);
    }
  });
  // Entrance hall. A built-in mirror, boot shelf, coat rail and switch.
  if(!home)at(3.95,0,5.46,-turn,()=>{
    box(0,.30,.275,1.909,.561,.51,wood);
    for(let i=-1;i<2;i++){
      panel(.622*i,.30,.524,.604,.472,pine);
      handle(.622*i,.406,.542,.18);
    }
    box(0,1.441,.067,1.302,1.603,.106,walnut);
    box(0,1.44,.132,1.20,1.491,.025,[steel,0x8c9793]);
    pot(.72,.582,.283);
    for(let i=0;i<3;i++){
      cyl(.32-i*.136,.659,.32,.034,.157,[china,0x548269]);
      cyl(.32-i*.136,.766,.32,.019,.058,brass);
    }
  });
  if(!home)at(2.35,0,6.95,PI,()=>{
    box(0,1.846,.046,1.654,.146,.09,wood);
    box(0,2.011,.168,1.692,.036,.31,pine);
    for(let i=0;i<5;i++){
      const x=-.674+.335*i;
      bend([[x,1.87,.08],[x,1.82,.198],[x,1.859,.21]],.012,brass,7);
      if(i===2)continue;
      const coat=[art.cloth,[0x46473e,0x575360,0x682f27,0x593930,0x2a3841][i]];
      cyl(x,1.291,.164,.182,1.015,coat,.122);
      orb(x,1.796,.172,.18,.087,.113,coat);
      for(const s of [-1,1])rod(x+s*.129,1.746,.195,x+s*.148,1.053,.291,.065,coat);
      for(let k=0;k<4;k++)orb(x,1.57-k*.134,.315,.018,.018,.012,dark);
    }
    box(0,.301,.214,1.66,.054,.394,wood);
    for(const s of [-1,1])box(s*.772,.155,.201,.038,.31,.39,wood);
    for(let i=0;i<4;i++){
      orb(-.53+i*.147,.087,.22,.07,.07,.153,dark);
      cyl(-.53+i*.147,.142,.159,.061,.159,walnut);
    }
  });
  box(-.85,1.48,6.928,.139,.149,.046,cream);
  box(-.85,1.48,6.898,.085,.098,.023,dark);
  box(-.85,1.48,6.882,.078,.086,.023,white,0,0,.16);
  // A clear slit between the doors is visible from (-2.51, 1.28, 6.35).
  box(-2.455,1.135,6.912,2.01,2.27,.065,walnut);
  for(const x of [-3.418,-1.492])box(x,1.135,6.589,.084,2.27,.72,wood);
  for(const y of [.072,1.934,2.22])box(-2.455,y,6.58,2.008,.11,.73,wood);
  const leaf=new THREE.Group();root.add(leaf);
  for(const [x,w] of [[-2.962,.88],[-2.019,.958]]){
    if(x<-2.51&&home)flush();
    box(x,1.017,6.258,w,1.788,.051,wood);
    box(x,2.074,6.258,w,.174,.051,walnut);
    for(const s of [-1,1])box(x+s*(w/2-.055),1.019,6.226,.022,1.672,.017,pine);
    const hx=x<-2.51?-2.619:-2.403;
    rod(hx,.85,6.193,hx,1.084,6.193,.012,brass);
    for(const y of [.86,1.074])rod(hx,y,6.19,hx,y,6.246,.011,brass);
    if(x<-2.51&&home)flush(leaf);
  }
  box(-2.437,2.385,6.598,1.002,.224,.488,0x745039);
  for(const x of [-2.793,-2.14])box(x,2.391,6.591,.048,.224,.506,dark);
  shadow(-2.45,0,6.53,2.85,1.25);
  at(-3.95,0,5.12,turn,()=>{
    box(0,.461,.251,1.31,.91,.458,wood);
    for(let i=0;i<4;i++){
      panel(0,.168+i*.206,.483,1.249,.188,pine);
      handle(0,.17+i*.206,.503,.21);
    }
    pot(-.318,.916,.285);
    box(.253,1.064,.225,.521,.279,.184,walnut);
    box(.253,1.058,.326,.49,.241,.021,dark);
    for(let k=0;k<18;k++)box(.04+k*.017,1.064,.345,.008,.201,.012,beige);
    for(let k=0;k<2;k++)cyl(.424,1.017+k*.104,.36,.038,.061,brass,.036,turn);
  });
  // Bakelite rotary telephone and its coiled cord.
  at(-.82,0,4.05,0,()=>{
    box(0,.366,.202,.873,.689,.389,pine);
    box(0,.741,.221,.893,.060,.445,wood);
    panel(0,.36,.405,.829,.614,wood);handle(0,.564,.42,.19);
    shadow(0,.773,.24,.68,.44);
    const black=[china,0x2d2726];
    box(0,.818,.244,.326,.083,.237,black);
    box(0,.868,.237,.297,.068,.216,black,0,0,.25);
    cyl(0,.901,.265,.092,.023,black,.092,.25);
    card(0,.916,.265,.179,.179,art.rotary,0,-turn+.25);
    for(const s of [-1,1]){
      box(s*.118,.919,.156,.036,.104,.049,black);
    }
    const coils=[];
    for(let i=0;i<120;i++){
      const t=i/119;
      coils.push([-.17-.14*Math.sin(t*PI)+.014*Math.cos(i),.977-.176*Math.sin(t*PI*.78)+.014*Math.sin(i),.16+t*.157]);
    }
    bend(coils,.0053,dark,160);
    rod(-.163,.818,.314,-.186,.854,.312,.006,dark);
  });
  flush();

  // Independent state changes move just these small batches.
  const receiver=new THREE.Group(),flame=new THREE.Group(),water=new THREE.Group();
  root.add(receiver,flame,water);
  at(-.82,0,4.05,0,()=>{
    const black=[china,0x2d2726];
    for(const s of [-1,1])cyl(s*.167,.981,.156,.054,.082,black,.044);
    bend([[-.17,.992,.156],[-.12,1.034,.156],[0,1.044,.156],[.12,1.034,.156],[.17,.992,.156]],.029,black);
  });
  flush(receiver);
  const fire=new THREE.MeshBasicMaterial({color:0x50c4ff});
  const jets=lower?12:22;
  for(let i=0;i<jets;i++){
    const a=2*PI*i/jets;
    cyl(.088*Math.cos(a),.019,.088*Math.sin(a),.010,.041,fire,.001);
  }
  flush(flame);
  flame.position.set(-3.508,.942,2.611);
  const stream=new THREE.MeshStandardMaterial({color:0xabcddd,roughness:.13,transparent:true,opacity:.66});
  cyl(0,-.116,0,.011,.233,stream,.007);
  for(let i=0;i<13;i++)orb(.046*Math.sin(i),-.234,.046*Math.cos(i),.014,.016,.018,stream);
  flush(water);water.position.set(-3.605,1.169,1.25);
  const kettle=new THREE.Group(),dishes=new THREE.Group();root.add(kettle,dishes);
  orb(0,.108,0,.124,.116,.124,enamel);
  cyl(0,.018,0,.099,.034,steel);
  cyl(0,.206,0,.079,.023,china);
  orb(0,.223,0,.083,.026,.083,enamel);
  cyl(0,.257,0,.023,.029,dark);
  bend([[0,.145,-.101],[0,.32,-.118],[0,.366,0],[0,.32,.118],[0,.145,.101]],.012,dark);
  bend([[0,.079,.08],[0,.107,.145],[0,.204,.186]],.032,enamel);
  cyl(0,.205,.186,.024,.007,ink);
  for(const y of [.088,.122])cyl(0,y,0,.124,.008,china);
  flush(kettle);
  at(-3.95,0,2.2,turn,()=>{
    for(let i=0;i<3;i++){
      cyl(.90,.926+i*.026,.37,.11,.028,china,.147);
      cyl(.90,.942+i*.026,.37,.139,.006,blue);
      cyl(.90,.947+i*.026,.37,.13,.004,china);
    }
    cup(1.113,.905,.268,enamel);
    for(let i=0;i<7;i++)orb(.86+.063*Math.cos(i),1,.355+.078*Math.sin(i),.022,.008,.016,0x9d693f);
  });
  flush(dishes);
  function update(t,state){
    television(t,state.tv,state.channel);
    leaf.position.z=state.changed?-.16:0;
    const action=state.todo;
    const moving=action?.id==='kettle';
    const progress=state.kettle?1:moving?THREE.MathUtils.smoothstep(1.35-action.left,.13,1.05):0;
    const lift=Math.sin(progress*PI);
    kettle.position.set(-3.508+.16*lift,.878+.089*progress+.21*lift,2.297+.314*progress);
    kettle.rotation.x=-lift*.14;
    kettle.visible=!home;
    flame.visible=state.kettle || progress>.73;
    flame.scale.y=.94+.15*Math.sin(t*21)+.09*Math.sin(t*37);
    const washing=action?.id==='dishes';
    water.visible=washing;
    water.rotation.y=t*6;water.scale.y=1+.026*Math.sin(t*33);
    dishes.position.set(washing?.035*Math.sin(t*9):0,washing?.024*(1+Math.sin(t*5)):0,0);
    dishes.visible=!state.dishes;
    receiver.visible=state.dial==null;
    const enabled=state.lights!==false;
    // Keep the number of shader lights constant across switch toggles.
    for(const {bulb,watt} of lamps)bulb.intensity=enabled?watt*(state.lightScale??1):0;
    lampShade.emissiveIntensity=enabled?1.75:0;
  }
  update(0,{});
  return {solids,spots,update,root,art};
}
