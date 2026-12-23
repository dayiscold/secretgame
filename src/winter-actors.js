import * as T from 'three';
import {makePortrait} from './winter-human.js';

const {PI,sin,cos,abs,min,max}=Math;
const {lerp,clamp,smoothstep:step}=T.MathUtils;
const tau=2*PI;
const g=(x,w)=>Math.exp(-((x/w)**2));
const mix=(a,b,t)=>new T.Color(a).lerp(new T.Color(b),clamp(t,0,1));
const boot=0x282320,glove=0x342c28,coat=0x383936,cream=0xd4c5a6,brass=0x88755e;

function weave(fabric){
  const n=256,data=new Uint8ClampedArray(n*n*4);
  let seed=505;
  for(let i=0;i<n*n;i++){
    const u=i%n*tau/n,v=Math.floor(i/n)*tau/n;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const grit=(seed>>>24)-128;
    const dirt=sin(u*6+v*9+sin(v*10+u*3))*cos(v*4+u*8);
    const thread=sin(69*u+v*3)*cos(v*83+sin(u*4))+.43*cos(u*33-v*38);
    const fleck=fabric?0:max(0,sin(u*33+v*24)*sin(u*61-v*48))**5;
    const c=fabric?218+grit*.28+thread*16+dirt*16:235+grit*.115+dirt*9-fleck*28;
    data[4*i]=c;
    data[4*i+1]=c-(fabric?4:9)*dirt;
    data[4*i+2]=c-7*dirt;
    data[4*i+3]=255;
  }
  const map=new T.DataTexture(new Uint8Array(data.buffer),n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

// One indexed skin per surface finish. Patch coordinates are local to the
// primary bone in bind pose. Transition bands follow both sides of a joint.
function surface(){
  const pos=[],tints=[],uv=[],faces=[],ids=[],weights=[],seams=[];
  const scratch=new T.Color();
  function grid(bone,n,m,point,loop=false){
    const base=pos.length/3,origin=bone.offset;
    for(let j=0;j<=m;j++){
      if(loop)seams.push([pos.length/3,pos.length/3+n]);
      for(let i=0;i<=n;i++){
        const [x,y,z,tint,k=1,u=i/n,v=j/m]=point(i/n,j/m,j,i);
        const [other,w,first=bone,third=bone,w3=0]=bone.blend?.(x,y,z)??[bone,0];
        pos.push(origin.x+x,origin.y+y,origin.z+z);
        uv.push(u,v);
        scratch.set(tint).multiplyScalar(k);
        tints.push(scratch.r,scratch.g,scratch.b);
        ids.push(first.index,other.index,third.index,0);
        weights.push(1-w-w3,w,w3,0);
        const p=base+j*(n+1)+i;
        if(i && j)faces.push(p-n-2,p-n-1,p,p-n-2,p,p-1);
      }
    }
  }
  function loft(bone,n,sections,tint,warp){
    grid(bone,n,sections.length-1,(u,v,i)=>{
      const [y,rx,rz,z0=0,x0=0]=sections[i],a=tau*(u-.5);
      const x=x0+rx*sin(a),z=z0+rz*cos(a);
      return warp?warp(x,y,z,a,i):[x,y,z,tint];
    },true);
  }
  function panel(bone,path,tint,rise=.001){
    grid(bone,5,path.length-1,(u,v,j)=>{
      const [x,y,z,w,dy=0,dz=0]=path[j];
      return [x+w*(u-.5),y+dy*(u-.5),z+dz*(u-.5)+rise*sin(u*PI),tint,.71+.29*sin(u*PI)];
    });
  }
  function line(bone,path,tint,r=.003,n=6){
    const points=path.map(([x,y,z])=>new T.Vector3(x,y,z));
    const axis=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3();
    grid(bone,n,path.length-1,(u,v,j,i)=>{
      if(!i){
        axis.subVectors(points[min(j+1,path.length-1)],points[max(j-1,0)]).normalize();
        if(!j)a.set(abs(axis.x)>.8?0:1,abs(axis.x)>.8?1:0,0);
        a.addScaledVector(axis,-axis.dot(a)).normalize();
        b.crossVectors(axis,a);
      }
      const size=path[j][3]??r,s=sin(u*tau)*size,c=cos(u*tau)*size;
      return [points[j].x+s*a.x+c*b.x,points[j].y+s*a.y+c*b.y,points[j].z+s*a.z+c*b.z,tint];
    },true);
  }
  function build(body,skeleton,name,roughness,map,extra={}){
    if(!pos.length)return;
    const geo=new T.BufferGeometry();
    geo.setIndex(faces);
    for(const [key,data,size] of [['position',pos,3],['color',tints,3],['uv',uv,2],['skinWeight',weights,4]])
      geo.setAttribute(key,new T.Float32BufferAttribute(data,size));
    geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4));
    geo.computeVertexNormals();
    const normals=geo.attributes.normal,a=new T.Vector3(),b=new T.Vector3();
    for(const [i,j] of seams){
      a.fromBufferAttribute(normals,i).add(b.fromBufferAttribute(normals,j)).normalize();
      normals.setXYZ(i,a.x,a.y,a.z);
      normals.setXYZ(j,a.x,a.y,a.z);
    }
    const mat=new T.MeshStandardMaterial({roughness,vertexColors:true,side:T.DoubleSide,
      ...(map?{map,bumpMap:map,bumpScale:.00057}:{}),...extra});
    const mesh=new T.SkinnedMesh(geo,mat);
    mesh.name=name;
    mesh.bind(skeleton,new T.Matrix4());
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.boundingSphere=new T.Sphere(new T.Vector3(0,.9,0),2.1);
    body.add(mesh);
    return mesh;
  }
  return {grid,loft,panel,line,build};
}

function clothes({cloth:b,skin,metal},spine,male){
  skin.loft(spine,18,[[.497,.074,.071],[.566,.059,.067,.017],[.627,.052,.059,.029],
    [.708,.06,.074,.031]],male?0xb39581:0xd9aa92);
  const shirt=male?coat:cream;
  const profile=[
    [.096,.193,.144],[.112,.199,.149],[.127,.201,.154],[.144,.189,.139],
    [.167,.181,.136],[.19,.176,.129],[.214,.181,.134],[.238,.177,.131],
    [.273,.18,.135],[.309,.186,.139],[.344,.194,.146],[.386,.201,.154],
    [.429,.204,.149],[.462,.206,.139],[.49,.222,.122],[.513,.222,.108],
    [.533,.199,.099],[.555,.144,.082],[.573,.072,.062]
  ];
  if(male)profile.unshift(...[[-.344,.256,.208],[-.335,.256,.21],[-.321,.255,.211],
    [-.276,.248,.197],[-.205,.239,.186],[-.121,.228,.17],[-.047,.212,.158],
    [.011,.207,.155],[.054,.203,.146]]);
  const bottom=male?-.344:.096;
  const rippleAt=(a,x,y)=>.004*sin(a*7+y*13)+.005*sin(y*86+x*15)*g(y-.185,.093)+
    .004*sin(a*12-y*3)+.008*cos(a*8+y*4)*g(y+.27,.14);
  b.loft(spine,52,profile,shirt,(x,y,z,a,i)=>{
    const ripple=rippleAt(a,x,y);
    const wear=male?.64*g(y+.338,.061)+.16*abs(sin(a*7+y*8)):.17*g(y-.134,.032);
    const round=male?.008*g(y-.304,.166):-.011*g(y-.175,.185);
    return [x+sin(a)*(ripple+round),y+.008*sin(a*6+y*23)*g(y-bottom,.07),z+cos(a)*ripple,
      !male&&[1,2,9,10,14].includes(i)?0x897358:mix(shirt,male?0x665848:0x9b866f,wear),.96+13*ripple];
  });
  if(!male){
    b.loft(spine,32,[[.53,.114,.091],[.549,.096,.083],[.565,.079,.075],
      [.586,.073,.072,.009],[.594,.065,.068,.011]],0xb3a081);
    for(const base of [.33,.37,.407])b.grid(spine,96,3,(u,v)=>{
      const a=tau*(u-.5),y=base+.009*cos(a*24)+v*.011;
      const i=profile.findIndex(p=>p[0]>=y);
      const [y0,x0,z0]=profile[i-1],[y1,x1,z1]=profile[i];
      const t=(y-y0)/(y1-y0),w=lerp(x0,x1,t);
      const r=rippleAt(a,w*sin(a),y)+.003;
      return [(w+r-.011*g(y-.175,.185))*sin(a),y,(lerp(z0,z1,t)+r)*cos(a),
        base===.37?0x987458:0x604638];
    },true);
    return;
  }
  // Overlap, old horn buttons and two slanted welt pockets.
  const path=profile.map(([y,rx,rz])=>[.028,y,rz+.011,.041]);
  b.panel(spine,path,0x35312d,.003);
  b.panel(spine,path.map(([x,y,z])=>[x-.02,y,z+.001,.003]),0x82705d);
  for(const i of [3,6,9,13,17,20]){
    const [x,y,z]=path[i];
    b.line(spine,[[x,y,z,.014],[x,y,z+.007,.014],[x,y,z+.011,.011],
      [x,y,z+.011,.001]],0x251d17,.011,14);
    b.line(spine,[[x-.003,y,z+.011],[x+.003,y,z+.011]],0x75614f,.0012);
  }
  for(const s of [-1,1]){
    b.panel(spine,[[s*.182,-.049,.114,.034,.022*s,-.028*s],[s*.158,.024,.132,.036,.023*s,-.029*s],
      [s*.128,.111,.142,.038,.023*s,-.029*s]],0x49453f,.007);
    b.panel(spine,[[s*.035,.301,.158,.005],[s*.071,.399,.169,.086,.04*s,-.017*s],
      [s*.11,.481,.141,.113,.034*s,-.034*s],[s*.133,.506,.102,.049,.015*s,-.044*s]],0x454239,.011);
  }
  // Knotted wool scarf and a stiff collar, open towards the mouth.
  b.loft(spine,40,[[.474,.096,.104,.026],[.519,.094,.116,.023],[.538,.101,.117,.026],
    [.563,.097,.12,.021],[.595,.092,.098,.017],[.61,.086,.092,.021]],0x542922,(x,y,z,a,i)=>
      [x,y+.009*sin(2*a)+.005*sin(a*6),z,i===2?0x805444:0x582e26]);
  b.panel(spine,[[.021,.336,.167,.016],[.012,.397,.174,.059],[-.014,.487,.155,.095],
    [-.026,.556,.142,.08]],0x46241f,.006);
  b.grid(spine,56,9,(u,v)=>{
    const a=lerp(.54,tau-.54,u);
    const r=.144-v*.034+.013*cos(a*4);
    return [r*sin(a),.489+v*(.162-.065*cos(a))-.012*sin(a),(.134+.018*cos(a))*cos(a),
      v>.83?0x524b3e:0x2d2b27,.86+.18*cos(a*7)];
  });
}

function arm({cloth:b,skin,metal},joint,spine,s,male,visitor){
  const upper=joint(spine,s*(male?.207:.192),.471,0),elbow=joint(upper,0,-.331,0),hand=joint(elbow,0,-.282,0);
  upper.blend=(x,y)=>y>0?[spine,.58*step(y,0,.088)]:[elbow,step(-y,.252,.414)];
  elbow.blend=(x,y)=>[hand,step(-y,.235,.293)];
  const worn=male?0x605847:0xb39c7c,base=male?coat:cream;
  const sleeve=[[-.601,.045],[-.594,.053],[-.563,.054],[-.554,.05],[-.535,.058],[-.509,.055],
    [-.469,.061],[-.431,.066],[-.392,.067],[-.364,.063],[-.341,.069],[-.326,.071],
    [-.311,.067],[-.29,.073],[-.26,.072],[-.213,.074],[-.167,.078],[-.119,.081],
    [-.074,.089],[-.031,.094],[.009,.095],[.038,.086],[.057,.069],[.069,.043],[.073,.003]];
  b.loft(upper,26,sleeve.map(([y,r])=>[y,r,r*1.08]),base,(x,y,z,a,i)=>{
    const ridge=.004*cos(6*a+11*y)+.007*cos(a*3+145*y)*g(y+.33,.081);
    return [(x+sin(a)*ridge)*(male?.96:.862),y+.005*sin(4*a+y*9),z+cos(a)*ridge,
      i<3?worn:mix(base,worn,g(y+.31,.08)*.63),.92+15*ridge];
  });
  if(male){
    b.loft(elbow,18,[[-.229,.058,.063],[-.222,.062,.066],[-.196,.064,.069],[-.192,.059,.063]],0x292621);
    b.line(elbow,[[s*.057,-.211,.011,.01],[s*.064,-.211,.011,.011],[s*.067,-.211,.011,.001]],brass);
  }
  const handMat=male&&!visitor?b:skin,hue=male&&!visitor?glove:0xcfa88f;
  const grip=male && !visitor && s<0;
  handMat.loft(hand,16,[[-.105,.023,.023,.005],[-.086,.041,.026,.004],[-.061,.049,.026],
    [-.029,.041,.026],[-.006,.032,.024],[.021,.03,.023]],hue);
  for(let i=0;i<4;i++){
    const x=(i-1.5)*.021*s,l=.178-abs(i-1)*.012;
    const path=grip?[[x,-.077,.002,.013],[x,-.103,.004,.014],[x,-.122,.017,.013],
      [x,-.117,.043,.012],[x,-.093,.049,.01],[x,-.082,.041,.002]]:
      [[x,-.076,.01,.012],[x*1.12,-.101,.012,.011],[x*1.27,-.128,.021,.01],
        [x*1.35,-l+.019,.039,.009],[x*1.37,-l,.054,.007],[x*1.37,-l-.003,.057,.003]];
    handMat.line(hand,path,hue,.01,8);
  }
  const thumb=grip?-s:s;
  handMat.line(hand,[[thumb*.026,-.036,.016,.018],[thumb*.049,-.053,.023,.017],
    [thumb*.054,-.074,.041,.014],[thumb*(grip?.024:.049),-.092,.056,.011],
    [thumb*(grip?.019:.044),-.098,.059,.004]],hue);
  if(grip){
    b.line(hand,[[-.007,-.086,.027],[.006,-.145,.044],[.011,-.17,.052]],0x302319,.014,9);
    metal.line(hand,[[.008,-.15,.023],[.008,-.15,.078]],brass,.005);
    metal.loft(hand,6,[[-.328,.0004,.0005,.119],[-.288,.002,.011,.096],
      [-.23,.003,.018,.076],[-.162,.003,.019,.058],[-.15,.002,.017,.051]],0xb5babe);
  }
  return {upper,elbow,hand,s};
}

function leg({cloth:b},joint,hips,s,male){
  const thigh=joint(hips,s*.096,0,0),knee=joint(thigh,0,-.45,0),ankle=joint(knee,0,-.437,0);
  thigh.blend=(x,y)=>y>-.09?[hips,step(y,-.09,.064)]:[knee,step(-y,.357,.548)];
  const fabric=male?0x333130:0x695a4c;
  const profile=[[-.856,.063],[-.826,.064],[-.791,.077],[-.749,.072],[-.71,.075],[-.672,.076],
    [-.599,.081],[-.562,.08],[-.519,.075],[-.48,.076],[-.456,.08],[-.426,.075],[-.391,.079],
    [-.367,.081],[-.327,.082],[-.276,.089],[-.216,.094],[-.152,.1],[-.081,.105],[.05,.109],[.113,.088]];
  b.loft(thigh,24,profile.map(([y,r])=>[y,r,r*1.16]),fabric,(x,y,z,a)=>{
    const fold=.004*sin(7*a+3*y)+.008*sin(y*97+4*a)*(g(y+.457,.098)+g(y+.754,.113));
    return [x+sin(a)*fold,y+.007*sin(5*a+11*y),z+cos(a)*fold,fabric,.92+16*fold];
  });
  if(male)b.loft(knee,18,[[-.402,.071,.084],[-.381,.074,.087],[-.351,.068,.083],
    [-.293,.085,.095],[-.279,.088,.096],[-.275,.076,.085]],boot);
  b.loft(ankle,22,[[-.08,.054,.127,.057],[-.073,.065,.136,.057],[-.057,.066,.136,.057],
    [-.051,.063,.133,.057],[-.024,.062,.131,.057],[-.008,.061,.116,.044],
    [.019,.059,.094,.024],[.047,.057,.077,.003],[.066,.054,.074]],boot,
    (x,y,z,a,i)=>[x,y,z,i<3?0x161617:male?boot:0x664a37]);
  for(let i=0;i<4;i++){
    const h=.002+i*.011,z=.16-i*.021;
    b.line(ankle,[[-.035,h,z-.021],[0,h+.009,z],[.035,h,z-.021]],0x483e33,.0035);
  }
  return {thigh,knee,ankle,s};
}

function foot({thigh,knee,ankle,s},height,cycle,speed,running,fall,drive){
  const phase=(cycle+(s>0?.5:0))%1;
  const stance=running?.44:.64,planted=phase<stance;
  const t=planted?phase/stance:(phase-stance)/(1-stance);
  const travel=planted?1-2*t:2*step(t,0,1)-1;
  const lifted=planted?0:sin(t*PI);
  const forward=lerp(.069*s*(1-speed)+speed*travel*(running?.343:.232)+drive*(.168*s-.14),.865,fall);
  const toe=lerp(lifted*(running?.74:.33),-PI*.48,fall);
  const support=.08+.039*sin(PI*fall)+.002*fall+lifted*(running?.246:.119);
  const drop=height-support;
  const distance=clamp(Math.hypot(drop,forward),.046,.887);
  const angle=Math.acos(clamp((.45**2+distance**2-.437**2)/(.9*distance),-1,1));
  thigh.rotation.set(Math.atan2(-forward,drop)-angle,0,-s*.078*fall);
  knee.rotation.x=PI-Math.acos(clamp((.45**2+.437**2-distance**2)/(.9*.437),-1,1));
  ankle.rotation.set(toe-thigh.rotation.x-knee.rotation.x,s*(.092+.18*fall),0);
}

export function createWinterActor(kind='killer'){
  const male=kind!=='victim';
  const visitor=kind==='neighbor';
  const body=new T.Group(),bones=[];
  body.name=male?'Незнакомец':'Хозяйка';
  function joint(parent,x,y,z){
    const bone=new T.Bone();
    bone.position.set(x,y,z);
    bone.offset=bone.position.clone();
    if(parent.offset)bone.offset.add(parent.offset);
    parent.add(bone);
    bone.index=bones.length;
    bones.push(bone);
    return bone;
  }
  const parts={cloth:surface(),skin:surface(),eye:surface(),gloss:surface(),metal:surface()};
  const hips=joint(body,0,.952,0),spine=joint(hips,0,0,0);
  const head=joint(spine,0,.739,.05);
  const legs=[-1,1].map(s=>leg(parts,joint,hips,s,male));
  const arms=[-1,1].map(s=>arm(parts,joint,spine,s,male,visitor));
  // The hem spans both legs. A continuous weight across the overlap keeps
  // the cloth closed while the thighs move in opposite directions.
  spine.blend=(x,y)=>{
    if(y>=0)return [hips,1-step(y,.012,.23)];
    const weight=.97*step(-y,0,.242),right=step(x,-.1,.1);
    return [legs[0].thigh,weight*(1-right),hips,legs[1].thigh,weight*right];
  };
  clothes(parts,spine,male);
  makePortrait(parts,head,male,visitor);
  body.updateMatrixWorld(true);
  const skeleton=new T.Skeleton(bones);
  const wool=weave(true),skin=weave(false);
  const meshes=[
    parts.cloth.build(body,skeleton,'Одежда',.88,wool),
    parts.skin.build(body,skeleton,'Кожа',.65,skin),
    parts.eye.build(body,skeleton,'Глаза',.33),
    parts.gloss.build(body,skeleton,'Отражение',.14,null,{emissive:0x8c8a83}),
    parts.metal.build(body,skeleton,'Сталь',.26,null,{metalness:.61})
  ].filter(Boolean);
  if(visitor){
    body.name='Виктор Петрович';
    for(const mesh of meshes){
      if(!['Кожа','Глаза'].includes(mesh.name))continue;
      const geo=mesh.geometry,position=geo.attributes.position;
      const smile=position.clone();
      for(let i=0;i<position.count;i++){
        const x=position.getX(i),y=position.getY(i)-head.offset.y,z=position.getZ(i)-head.offset.z;
        if(z<.041||Math.abs(x)>.06||y>-.01)continue;
        const w=g(y+.054,.024)*g(abs(x)-.024,.016);
        smile.setXYZ(i,x*(1+.12*w),position.getY(i)+.009*w,position.getZ(i)+.003*w);
      }
      geo.morphAttributes.position=[smile];mesh.updateMorphTargets();
    }
  }
  function pose(time,action='idle',knock=0,friendly=false,carrying=false){
    const running=action==='run',moving=action==='walk'||running,watch=action==='watch';
    const cycle=(time*(running?1.64:.95))%1,gait=moving?cycle*tau:0;
    const breath=sin(time*(male?2.16:2.86)),turn=sin(time*.8);
    const swing=moving?sin(gait):0;
    const attack=action==='attack'?clamp(time/1.4,0,1):0;
    const draw=step(attack,.035,.329)-step(attack,.344,.56);
    const strike=step(attack,.36,.549)-step(attack,.632,.99);
    const grab=action==='catch'?step(time,.046,.73):0;
    const close=action==='catch'?step(time,.53,1):0;
    const fall=action==='fall'?clamp(time/1.4,0,1):0;
    const buckle=step(fall,0,.28)-step(fall,.29,.84);
    const drop=step(fall,.16,.835),impact=g(fall-.87,.052);
    const scan=watch?step(time,0,.55):0;
    const drive=max(strike,grab),bend=scan*.24+grab*.57+strike*.16;
    const height=lerp(.962-(moving?(running?.098:.046)+(running?.025:.014)*cos(gait*2):0)-
      .064*drive-.027*draw-.028*scan-.107*buckle,male?.196:.165,drop)+.021*impact;
    hips.position.set(.019*swing,height,.162*grab+.028*strike-.052*draw-.85*drop);
    for(const l of legs)foot(l,height,cycle,+moving,running,drop,drive);
    spine.rotation.set(lerp((running?.208:male?.064:.015)+bend-.115*draw+.013*breath+
      .21*buckle,-1.546+.07*impact,drop),
      .107*swing-.45*draw+.126*strike+.032*turn*(1-grab)+.16*buckle,
      .027*swing+.055*scan-.078*drive+.106*draw+.072*buckle);
    head.scale.set(1.065,1.043,1.023);
    head.rotation.set(.11+.013*breath-.93*bend-(running?.226:0)+.176*draw+.315*buckle+.118*drop-.513*grab,
        -.094*swing+.356*draw-.14*strike+(watch?.053:.083)*turn*(1-drive)-.76*drop,
      -.054-.114*scan+.035*breath+.107*grab-.089*drop);
    if(visitor){
      for(const m of meshes)if(m.morphTargetInfluences)m.morphTargetInfluences[0]=friendly?.84+.12*turn:0;
      if(friendly)head.rotation.x-=.113;
      if(action==='talk')head.rotation.x+=.057*sin(time*6);
      if(action==='listen')head.rotation.z-=.19;
    }
    for(const {upper,elbow,hand,s} of arms){
      const armed=male && !visitor && s<0;
      const pendulum=moving?-s*cos(gait-.33)*(running?.654:.36):0;
      let a=.08+pendulum+.026*breath+(s===1?.051:0);
      let e=running?-1.31:armed?-.298:-.216-abs(pendulum)*.47;
      let spread=.109+.026*swing;
      let twist=0,roll=-.068;
      if(visitor&&action==='talk'&&s>0){
        a=-.42+.19*sin(time*3);e=-1.05-.21*turn;spread=.32;twist=-.25;
      }
      if(visitor&&carrying&&s>0){
        a=-.21+.027*breath;e=-2.27+.053*turn;spread=.01;roll=-.14;
      }
      if(visitor&&action==='lamp'&&s<0){a=-2.56;e=-.55;twist=.38*sin(time*6);}
        if(knock && !armed){
          const reach=Math.sqrt(knock);
          a=lerp(a,-1.34,reach);e=lerp(e,-1.71+.97*knock,reach);
          spread+=.2*reach;twist=-.24*reach;
        }
      if(attack){
        a+=armed?(-2.14*draw-.8*strike):(-.89*draw+.57*strike);
        e+=armed?(-1.12*draw-1.28*strike):(-.66*draw-.204*strike);
        spread+=armed?.27*draw+.03*strike:.34*strike;
        twist=armed?-.28*draw+.13*strike:0;
        roll-=strike*.106;
      }
      if(grab){
        a=lerp(a,-2.047-.15*s,grab);
        e=lerp(e,-.43,grab);
        spread+=.54*grab-.491*close;
        roll-=.49*close;
        twist=.41*grab;
      }
      if(fall){
        a=lerp(a-1.071*buckle,-.31-.23*s,drop);
        e=lerp(e-.58*buckle,-.324,drop);
        spread+=.731*buckle+.48*drop;
        twist=.45*drop;
      }
      upper.rotation.set(a,s*twist,s*spread);
      elbow.rotation.set(e,0,s*roll);
      hand.rotation.set(armed?-.106+1.62*draw+1.41*strike:.082,armed?-.42:-s*(1.07-.52*grab),s*(.064-.24*grab));
    }
  }
  pose(0);
  return {body,pose,rightHand:arms[1].hand,dispose(){
    body.removeFromParent();
    for(const mesh of meshes){mesh.material.dispose();mesh.geometry.dispose();}
    skeleton.dispose();
    wool.dispose();
    skin.dispose();
  }};
}

