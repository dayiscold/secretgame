import * as THREE from 'three';

// Coordinates in half-head heights. The corridor and close-up use the same
// landmarks, muscle weights and dental arches with different tessellation.
const designs={
  3:{width:.66,span:.244,tilt:.012,mouth:.235,gape:.096,skew:-1,age:.18,skin:0xd9c8b9,shadow:0x321f2a,iris:0x486367},
  4:{width:.60,span:.242,tilt:.029,mouth:.194,gape:.228,skew:1,age:1,skin:0xb8a789,shadow:0x35231f,iris:0x755b37},
  5:{width:.88,span:.345,tilt:-.065,mouth:.415,gape:.214,skew:1,age:.56,skin:0x969b81,shadow:0x291e23,iris:0x99703a},
};
const {sin,cos,PI,abs,sqrt,exp,max,min}=Math;
const {smoothstep:step,lerp,clamp}=THREE.MathUtils;
const g=(x,w)=>exp(-((x/w)**2));
const patch=(x,y,w,h)=>g(x,w)*g(y,h);
const rgb=hex=>new THREE.Color(hex);

// Adjoining parametric patches share material, vertex colours and a draw call.
// w is the influence of the mandible, q the unilateral snarl.
function batch(){
  const positions=[],colors=[],uv=[],indices=[],weights=[];
  const eyes=[];
  function eyeRegion(cx,cy){
    const start=positions.length;
    return ()=>eyes.push({start,end:positions.length,cx,cy});
  }
  function grid(n,m,point){
    const start=positions.length/3;
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const [x,y,z,c,w=0,q=0,u=x,v=y]=point(i/n,j/m);
      positions.push(x,y,z);
      colors.push(c.r,c.g,c.b);
      uv.push(u,v);
      weights.push(w,q);
      const k=start+j*(n+1)+i;
      if(i && j)indices.push(k-n-2,k-n-1,k,k-n-2,k,k-1);
    }
  }
  function thread(count,path,color,radius){
    let a,b,perp,binormal,r;
    grid(5,count,(u,v)=>{
      if(!u){
        a=path(v);
        b=path(v<1?v+.001:v-.001);
        const axis=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
        if(v===1)axis.negate();
        perp=new THREE.Vector3(-axis.y,axis.x,0).normalize();
        binormal=new THREE.Vector3().crossVectors(axis,perp);
        r=typeof radius==='number'?radius:radius(v);
      }
      const s=cos(2*PI*u)*r,t=sin(2*PI*u)*r;
      return [a[0]+perp.x*s+binormal.x*t,a[1]+perp.y*s+binormal.y*t,a[2]+binormal.z*t,color,a[3],a[4]];
    });
  }
  function geometry(skew,morph,close){
    const geo=new THREE.BufferGeometry();
    const attr=(data,n=3)=>new THREE.Float32BufferAttribute(data,n);
    geo.setIndex(indices);
    geo.setAttribute('position',attr(positions));
    geo.setAttribute('color',attr(colors));
    geo.setAttribute('uv',attr(uv,2));
    geo.computeVertexNormals();
    if(morph){
      const jaw=[],snarl=[];
      for(let i=0;i<weights.length;i+=2){
        const w=weights[i],q=weights[i+1];
        jaw.push(.037*skew*w,-.182*w,-.029*w);
        snarl.push(.016*skew*q,.054*q,.021*q);
      }
      geo.morphTargetsRelative=true;
      geo.morphAttributes.position=[attr(jaw),attr(snarl)];
      if(close && eyes.length){
        const blink=new Float32Array(positions.length),dart=new Float32Array(positions.length);
        for(const {start,end,cx,cy} of eyes)for(let i=start;i<end;i+=3){
          const x=positions[i]-cx,y=positions[i+1]-cy+x*.15*Math.sign(cx);
          blink[i+1]=-y*(1-step(abs(y),.052,.114));
          dart[i]=.018*(1-step(abs(x),.044,.092))*(1-step(abs(y),.029,.065));
        }
        geo.morphAttributes.position.push(attr(blink),attr(dart));
      }
    }
    return geo;
  }
  return {grid,thread,geometry,eyeRegion};
}

function sculpt(floor,tint,close){
  const d=designs[floor],{width,span,skew,mouth,gape,age}=d;
  const old=floor===4,heavy=floor===5;
  const skin=batch(),wet=batch(),shine=batch(),dental=batch();
  const skinColor=tint??rgb(d.skin),shade=rgb(d.shadow),red=rgb(0x592928),dark=rgb(0x100b0b);
  const scratch=rgb(0);
  const orbit=side=>.154+side*d.tilt;
  const nose=old?.174:heavy?.085:.137;
  const center=heavy?.044:old?-.009:.002;
  const top=u=>-.312+(heavy?-.035:old?-.061:.014)*u*u+(heavy?.054:.018)*u*skew+.010*cos(6*u)+.007*sin(9*u);
  const bottom=u=>top(u)-gape*sqrt(max(0,1-u*u));
  const jawWeight=(u,v)=>.5+(v-.5)*sqrt(max(0,1-u*u));
  const arch=(u,v)=>.668-.118*u*u-.044*jawWeight(u,v)+(heavy?.038:0);
  const section=y=>width*(1-(heavy?.092:.19)*g(y+.56,.34)-.034*g(y-.20,.17)+.019*g(y,.13));
  function lines(x,y){
    const side=Math.sign(x),a=abs(x),dx=a-span,dy=y-orbit(side);
    const crow=patch(dx-.162,dy+.035,.083,.086)*g(sin(72*dy+13*dx+5*sin(dx*7)),.38);
    const groove=patch(a-.031-.13*(y-.29)+.005*sin(y*56),y-.345,.013,.126);
    const hollow=patch(dx,dy+.14-1.6*dx*dx,.143,.062)*g(sin(114*dy-211*dx*dx+1.6*side),.51);
    const sag=patch(dx-.07+(.27+.6*age)*(y+.39),y+.38,.017,.155);
    return age*(.79*crow+.88*groove+.65*hollow+.71*sag);
  }
  function relief(x,y){
    const a=abs(x),side=Math.sign(x),eye=orbit(side);
    const fold=a-(heavy?.18:.105)+(.51+.19*age)*(y+nose);
    const forehead=y*94+10*x*x+sin(x*21)*.51+sin(y*35);
    const eyeBag=y-eye+.123-1.6*(a-span)**2;
    const u=clamp((x-center)/mouth,-1,1);
    const mid=(top(u)+bottom(u))*.5;
    const cavity=step(mouth-abs(x-center),-.059,.055)*g(y-mid,gape*.75);
    const brow=y-eye-.141+.099*(a-span)+1.4*(a-span)**2;
    return -.158*patch(a-span,y-eye,.182,.115)-.014*lines(x,y)
      +.086*patch(a-span,brow,.202,.070)
      +.037*patch(a-span,eyeBag,.155,.048)
      -.029*age*patch(a-span,eyeBag+.043,.177,.019)
      -.017*age*g(y-.47,.174)*g(sin(forehead),.53)
      -.026*age*patch(a-.036-.07*(y-.24),y-.30,.014,.101)
      +.077*patch(a-span-.119,y+.025,.154,.105)
      -(heavy?.047:.094)*patch(a-span-.126,y+.235,.133,.167)
      -.037*patch(fold,y+.26,.028,.169)
      +.027*patch(fold-.038,y+.27,.031,.168)
      +.094*patch(x,y-.04,.085,.276)
      +(old?.185:.136)*patch(x-.012*skew,y+nose-.029,heavy?.122:.073,.089)
      +.078*patch(a-(heavy?.141:.088),y+nose,.051,.041)
      -.043*patch(a-(heavy?.107:.068),y+nose+.02,.034,.018)
      +.017*patch(a-.038,y+.231,.019,.066)
      +.049*patch(x-center,y+.32,mouth,.144)
      +.093*patch(x-center,y+.71,.214,.133)-.258*cavity
      +(heavy?.107*patch(x-.42,y-.11,.28,.33)+.067*patch(x+.36,y+.32,.31,.26):0);
  }
  const surface=(x,y)=>.69*sqrt(max(0,1-y*y-(x/section(y))**2))+relief(x,y);
  function jawAt(x,y){
    const u=clamp((x-center)/mouth,-.92,.92),fade=.086*step(abs(u),.52,1);
    return 1-step(y,bottom(u)-.033-fade,top(u)+.008+fade);
  }
  const pull=(x,y)=>patch(x-center-skew*mouth,y+.28,.166,.134);
  skin.grid(close?204:72,close?156:58,(u,v)=>{
    const angle=(u-.5)*2*PI,y=sin((v-.5)*PI),r=cos((v-.5)*PI);
    const x=sin(angle)*r*section(y),a=abs(x),depth=cos(angle)*r,front=step(depth,0,.32);
    const eye=orbit(Math.sign(x)),tired=patch(a-span,y-eye+.027,.181,.144);
    const brow=patch(a-span,y-eye-.146+.099*(a-span)+1.4*(a-span)**2,.16,.031);
    const line=patch(a-span,y-eye+.157-1.6*(a-span)**2,.191,.022);
    const furrow=patch(a-(heavy?.18:.105)+(.51+.19*age)*(y+nose),y+.26,.026,.172);
    const wrinkle=age*g(y-.47,.17)*g(sin(y*94+10*x*x+sin(x*21)*.51+sin(y*35)),.48);
    const discolor=.13+.067*sin(x*32+y*7)*cos(y*33-depth*8)+.036*cos(x*65-y*48);
    const lips=patch(x-center,y+.379+gape*.27,mouth*1.12,gape*.81);
    const broken=patch(x-skew*(span+.044)+.092*y+.012*sin(33*y),y+.067,.039,.249);
    const blush=patch(a-span-.1,y+.058,.13,.091);
    const darken=1.02*tired+.40*line+.54*brow+.44*furrow+.36*wrinkle+.81*lips+.62*broken+.51*lines(x,y);
    scratch.copy(skinColor).lerp(shade,clamp(discolor+front*darken,0,.992));
    scratch.lerp(red,front*(.38*blush+.25*broken+.18*g(y+nose,.041)*g(x,.159)));
    const w=jawAt(x,y)*step(depth,.04,.48)*step(y,-1,-.77);
    return [x,y,.69*depth+front*relief(x,y),scratch,w,front*(pull(x,y)-.62*brow),u*2,v];
  });
  for(const side of [-1,1]){
    // Pinna with rolled helix, concha and a shallow lobe.
    skin.grid(close?32:16,close?12:6,(u,v)=>{
      const a=u*2*PI*side,r=v,s=sin(a)*r;
      const x=side*width*(.93+.18*r*cos(a)+.045*s);
      const y=-.031+.198*s;
      const z=.018+.035*g(r-.82,.13)+.019*g(r-.52,.11)-.038*g(r,.39)-.025*r*cos(a);
      scratch.copy(skinColor).lerp(shade,.17+.69*g(r,.62));
      return [x,y,z,scratch];
    });
    const nostril=heavy?.107:.068;
    wet.grid(14,4,(u,v)=>{
      const x=side*(nostril+(u-.5)*.064);
      const y=-nose-.018+.019*(u-.5)+.024*(v-.5)*sin(PI*u);
      return [x,y,surface(x,y)+.006,dark];
    });
    const cx=span*side,cy=orbit(side),cz=surface(cx,cy)+.086;
    const blind=floor===3 && side<0 || heavy && side>0;
    const size=heavy && blind?.019:old?.033:side===skew?.041:.047;
    const radius=heavy?.111:.092;
    const end=close?[skin,wet,shine].map(part=>part.eyeRegion(cx,cy)):[];
    const point=(u,t)=>{
      const x=cx+radius*u;
      const y=cy-.017*u*side+size*t*max(0,1-u*u)**.67;
      const z=cz-.042*u*u-.011*t*t*(1-u*u)-.036*u*side;
      return [x,y,z];
    };
    const white=rgb(blind?0x707576:old?0x776a51:0x837d75);
    const iris=rgb(d.iris),pupil=rgb(0x060507);
    // The cornea follows the lid aperture. Iris striations and scleral vessels
    // are painted in corneal coordinates and never project beyond the lids.
    wet.grid(close?60:24,close?32:12,(u,v)=>{
      const [x,y,z]=point(2*u-1,2*v-1);
      const dx=x-cx+side*(old?.015:.009),dy=y-cy+(old?.004:heavy?-.006:.001);
      const theta=Math.atan2(dy,dx),r=Math.hypot(dx,dy)/.043;
      const vessel=g(sin(y*227+x*34+sin(x*160)),.16)*step(r,1,2.1);
      scratch.copy(white).lerp(red,.46*vessel);
      if(r<1.07){
        scratch.copy(iris).multiplyScalar(.82+.21*sin(theta*29+r*6)+.22*cos(theta*58+r*7));
        scratch.lerp(pupil,max(1-step(r,.47,.54),step(r,.81,1)));
        scratch.lerp(white,blind?.72:old?.18:.03);
      }
      scratch.multiplyScalar(.12+.88*sin(PI*v)**.65*sin(PI*u)**.49);
      return [x,y,z+.006*g(r,.77),scratch];
    });
    skin.grid(close?72:32,close?12:6,(u,t)=>{
      const a=2*PI*u,dir=sin(a)>0?1:-1;
      const [px,py,pz]=point(cos(a),dir);
      const x=px+cos(a)*.068*t,y=py+sin(a)*.085*t;
      const z=lerp(pz+.003,surface(x,y)-.009,t)+.008*sin(t*PI*2);
      scratch.copy(shade).lerp(skinColor,(dir>0?.21:.35)*t+.089*sin(PI*t));
      return [x,y,z,scratch];
    });
    for(const dir of [-1,1]){
      wet.thread(close?40:18,t=>point(2*t-1,dir),rgb(dir>0?0x1d1415:0x633932),t=>.001+.004*sin(PI*t));
    }
    for(const [x,y,r] of [[-.021,.011,.0046],[-.012,.016,.002]]){
      shine.grid(8,3,(u,v)=>[cx+x+r*v*sin(u*2*PI),cy+y+r*v*cos(u*2*PI),cz+.011,rgb(0xe4ece3)]);
    }
    for(const finish of end)finish();
    if(!heavy){
      for(let i=0;i<(close?34:14);i++){
        const offset=(i+.5)/(close?34:14);
        const length=old?.049:.072;
        const color=rgb(old?0x584b3f:0x31221f);
        skin.thread(4,t=>{
          const x=cx+side*(.29*offset-.167+length*t);
          const dx=abs(x)-span;
          const y=cy+.129-.099*dx-1.4*dx*dx+.009*sin(18*i)+.018*t;
          return [x,y,surface(x,y)+.001,0,-.58*g(dx,.16)];
        },color,t=>(1-.82*t)*(old?.0018:.0023));
      }
      for(let i=0;i<(old?3:5);i++){
        const offset=(i-2)*.024;
        wet.thread(close?28:12,t=>{
          const x=cx+side*(offset-.052*t+.006*sin(11*t+i)),y=cy-.097-(i===2?.55:.23+sin(i)*.08)*t;
          return [x,y,surface(x,y)+.003,jawAt(x,y)*step(y,-1,-.77),pull(x,y)];
        },rgb(old?0x4c3021:0x26171b),t=>(.002+.003*(i===2))*(1-.82*t));
      }
    }
  }
  if(heavy){
    // The ridge follows the swollen temple rather than a straight seam.
    const seam=(v,offset)=>{
      const y=.69-v*1.21,x=.28+.22*sin(v*PI)+.028*sin(14*v)+offset;
      return [x,y,surface(x,y)+.008,jawAt(x,y),pull(x,y)];
    };
    skin.thread(48,t=>seam(t,0),rgb(0x322022),.014);
    for(let i=1;i<=13;i++)dental.thread(6,t=>{
      const p=seam((i+.29*(t-.5))/14,(t-.5)*.089);
      p[2]+=.017*sin(t*PI);
      return p;
    },rgb(0x746e5b),.005);
  }
  // The throat descends into the face. The lip rolls continue to the real
  // cheek surface on their outer edge so the profile stays closed in a turn.
  const throat=rgb(0x0d0507),gum=rgb(heavy?0x3f2423:0x582528),tongue=rgb(0x6a3237);
  const n=close?72:32;
  wet.grid(n,close?24:12,(s,t)=>{
    const u=sin((s-.5)*PI),v=1-t,x=center+mouth*u,y=lerp(top(u),bottom(u),v);
    const tip=g(u+.09,.49)*g(v-.87,.16);
    const depth=arch(u,v)-.115*sin(v*PI)*(1-u*u)+.016*tip;
    scratch.copy(throat).lerp(tongue,tip*.85).lerp(gum,g(sin(v*PI),.29)*.76);
    return [x,y,depth,scratch,jawWeight(u,v),pull(x,y)];
  });
  for(const lower of [0,1]){
    wet.grid(n,close?12:6,(s,v)=>{
      const t=lower?1-v:v,u=sin((s-.5)*PI);
      const px=center+u*mouth,py=lower?bottom(u):top(u);
      const x=px+.043*u*t,y=py+(lower?-1:1)*.067*sqrt(max(0,1-u*u))*t;
      const z=lerp(arch(u,lower)+.024,surface(x,y)-.009,t)+.024*sin(t*PI);
      scratch.copy(gum).lerp(skinColor,.61*t*t).multiplyScalar(.80+.15*cos(97*u+3*t));
      const weight=lerp(jawWeight(u,lower),jawAt(x,y),t*t);
      return [x,y,z,scratch,weight,pull(x,y)];
    });
    const count=heavy?14:10;
    for(let i=0;i<count;i++){
      if(old && [1,2,6,8].includes(i+lower) || !heavy && !old && i===2+4*lower)continue;
      const u=(i-(count-1)*.5)*1.79/count;
      const canine=abs(abs(i-(count-1)/2)-2.5)<.2;
      const length=(heavy?.105:old?.068:.044)*(lower?.76:1)*(canine?1.31:1)*(.84+.19*sin(i*7+lower));
      const enamel=rgb(heavy?0xada083:old?0xad9265:0xd3c2a8),stain=rgb(0x553218);
      dental.grid(close?18:9,close?10:5,(a,t)=>{
        const v=lower?t:1-t,angle=a*2*PI;
        const sharp=canine || heavy && i%3;
        const taper=(.83+.18*sin(PI*v))*(1-step(v,sharp?.38:.81,1)*(sharp?.90:.63));
        const dx=mouth*.90/count*taper*sin(angle);
        const x=center+mouth*u+dx+.009*v*sin(i*32);
        const y=(lower?bottom(u):top(u))+(lower?1:-1)*length*(v-.12+.08*sin(i*5+angle));
        const z=arch(u,lower)+.004+.017*taper*cos(angle)-.26*u*dx+.004*sin(i*3);
        scratch.copy(enamel).lerp(stain,.69*g(v,.33)+.23*g(v-.71,.21)*g(sin(angle*3+i),.47));
        scratch.multiplyScalar((1-.55*abs(u))*(.80+.20*cos(angle)));
        return [x,y,z,scratch,jawWeight(u,lower),pull(x,y)];
      });
    }
  }
  for(const u of (heavy?[-.71,-.62,.49,.73]:[-.69,.55])){
    wet.thread(12,v=>{
      const x=center+mouth*u+.011*sin(v*PI),y=lerp(top(u),bottom(u),v);
      return [x,y,arch(u,v)+.016,jawWeight(u,v),pull(x,y)];
    },rgb(0x817566),v=>.0016+.003*g(sin(v*PI),.24));
  }
  const parts=[skin,wet,dental,shine].map(part=>part.geometry(skew,part!==shine || close,close));
  return {parts,width};
}

// Only the buffers are shared between the patrol, window reflection and
// scripted actors. Materials and expression weights remain instance-local.
const heads=new Map();
function acquire(floor,tint,resources){
  const key=floor+'/'+tint.getHex();
  if(!heads.has(key))heads.set(key,{...sculpt(floor,tint,false),owners:0});
  const data=heads.get(key);
  data.owners++;
  let released=false;
  resources.add({dispose(){
    if(released)return;
    released=true;
    if(--data.owners)return;
    for(const geometry of data.parts)geometry.dispose();
    heads.delete(key);
  }});
  return data;
}

export function createPortrait(floor,{material,resources,dermis,tint,close=false}){
  const {parts,width}=close?sculpt(floor,tint,true):acquire(floor,tint,resources);
  const [skin,wet,dental,shine]=parts;
  const root=new THREE.Group(),animated=[];
  function add(geometry,roughness,options,morph=true){
    const mat=material(0xffffff,roughness,{vertexColors:true,side:THREE.DoubleSide,...options});
    const mesh=new THREE.Mesh(geometry,mat);
    if(morph)animated.push(mesh);
    mesh.castShadow=morph;
    mesh.receiveShadow=true;
    root.add(mesh);
    return mat;
  }
  add(skin,floor===4?.69:.58,dermis);
  add(wet,.62,{});
  add(dental,.39,{});
  const glint=add(shine,.16,{emissive:0xaeb9af},close);
  function pose(open,snarl,blink=0,dart=0){
    for(const mesh of animated){
      mesh.morphTargetInfluences[0]=open;
      mesh.morphTargetInfluences[1]=snarl;
      if(mesh.morphTargetInfluences.length>2){
        mesh.morphTargetInfluences[2]=blink;
        mesh.morphTargetInfluences[3]=dart;
      }
    }
  }
  return {root,pose,glint,width};
}

export function face(head,tint,width,floor,{material,resources,dermis}){
  const portrait=createPortrait(floor,{material,resources,dermis,tint});
  portrait.root.scale.set(width/portrait.width,.19,.171);
  head.add(portrait.root);
  // Both gait animation and scripted poses write the conventional jaw scale
  // and centre. Apply each change to the same weighted face immediately.
  const height=designs[floor].gape*.095,center=-.059-height;
  let scale=height,y=center;
  const idle=floor===3?-.245:floor===4?.053:-.076;
  const update=()=>portrait.pose(idle+.78*(scale/height-1)+.57*(center-y)/height,.78*(scale/height-1));
  update();
  const jaw={
    scale:{get y(){return scale;},set y(value){scale=value;update();}},
    position:{get y(){return y;},set y(value){y=value;update();}},
  };
  return {jaw,height,center};
}
