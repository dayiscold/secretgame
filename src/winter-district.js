import * as T from 'three';
import {blocks,stations} from './winter-district-plan.js';
import {randomStream,windows,canvasMap,plaster} from './winter-yard-art.js';
import {legend,decals,street,snowfall} from './winter-district-art.js';
import {lastBus} from './winter-bus.js';

const {PI,cos,sin,abs,min,max}=Math;
const snow=0xdce9f5,iron=0x32383d,rust=0x874838,cream=0xe0d5b9,black=0x101821;
const paint=[0x49575b,0x775548,0x696658,0x484441,0x404a42,0x6e5143];

export function buildDistrict(scene,quality){
  const small=quality==='integrated'||quality==='low';
  const root=new T.Group();scene.add(root);root.name='Сосновка • переулки';
  const rand=randomStream(48198),pick=a=>a[Math.floor(rand()*a.length)];
  const cube=new T.BoxGeometry(),tube=new T.CylinderGeometry(.85,1,1,8);
  const twig=new T.CylinderGeometry(.59,1,1,5,1,true);
  const lump=new T.SphereGeometry(1,8,5),wheel=new T.CylinderGeometry(1,1,1,16);
  const matte=new T.MeshStandardMaterial({roughness:.72}),lit=new T.MeshBasicMaterial();
  const wall=new T.MeshStandardMaterial({map:plaster(),roughness:.89});
  wall.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      #if defined(USE_INSTANCING) && defined(USE_MAP)
        vec3 s=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vMapUv=uv*(abs(normal.x)>.5?s.zy:abs(normal.y)>.5?s.xz:s.xy)*.26;
      #endif`);
  };
  const signs=[],panes=[],lights=[],twigs=[],labels=[];
  const chunks=new Map(),tmp=new T.Object3D(),up=new T.Vector3(0,1,0);
  function emit(geo,mat,c,near){
    const ix=Math.floor(tmp.position.x/42),iz=Math.floor(tmp.position.z/42);
    const key=ix+'/'+iz+'/'+mat.id+'/'+geo.id+'/'+near;
    if(!chunks.has(key))chunks.set(key,{geo,mat,items:[],near});
    tmp.updateMatrix();
    chunks.get(key).items.push([tmp.matrix.clone(),c]);
  }
  function box(x,y,z,w,h,d,c,mat=matte,a=0,geo=cube){
    tmp.position.set(x,y,z);tmp.rotation.set(0,a,0);tmp.scale.set(w,h,d);
    emit(geo,mat,c,mat===matte && max(w,h,d)<.76);
  }
  function rod(a,b,r,c,geo=tube,mat=matte){
    const v=new T.Vector3(...a),u=new T.Vector3(...b);
    tmp.position.lerpVectors(v,u,.5);tmp.scale.set(r,v.distanceTo(u),r);
    tmp.quaternion.setFromUnitVectors(up,u.sub(v).normalize());
    emit(geo,mat,c,r<.045);
  }
  function facade(x,z,a){
    const nx=sin(a),nz=cos(a);
    const pt=(u,y,v)=>[x+nz*u+nx*v,y,z-nx*u+nz*v];
    const part=(u,y,v,w,h,d,c,m)=>box(...pt(u,y,v),w,h,d,c,m,a);
    const sign=(u,y,v,w,h,text)=>{
      part(u,y,v,w+.06,h+.06,.059,iron);
      if(!labels.includes(text))labels.push(text);
      const n=labels.indexOf(text);
      signs.push([...pt(u,y,v+.034),w,h,a,(n%4)*.25+.001,Math.floor(n/4)/16+.001,.248,.0605,.85]);
    };
    const pane=(u,y,v,w,h,glow=false)=>{
      const n=Math.floor(rand()*4)+(glow?4:0);
      panes.push([...pt(u,y,v),w,h,a,n%4*.25+.003,Math.floor(n/4)*.5+.004,.244,.49,glow?.78+rand()*.29:.77]);
    };
    const lamp=(u,y,ice=false,reach=1)=>{
      part(u,y+.19,.12,.19,.56,.14,iron);
      part(u,y+.33,reach*.5,.087,.078,reach,iron);
      part(u,y+.225,reach,.51,.155,.31,iron);
      part(u,y+.316,reach,.52,.049,.33,snow);
      part(u,y+.12,reach,.44,.079,.26,ice?0xd7faff:0xffce81,lit);
      const [px,,pz]=pt(u,0,reach+.23);
      lights.push({x:px,y,z:pz,cold:ice,r:y*1.6});
    };
    return {pt,part,sign,pane,lamp};
  }
  function van({x,z}){
    const body=pick([0xd1cbb4,0xbfb5a4,0x948f80]);
    const part=(u,y,v,w,h,d,c)=>box(x+u,y,z+v,w,h,d,c);
    part(0,.71,0,4.78,.76,2.1,body);
    part(.69,1.58,0,3.38,1.1,2.08,body);
    part(-1.64,1.53,0,1.30,.98,2,black);
    part(.04,2.1,0,4.61,.12,2.064,body);
    part(.09,2.205,0,4.62,.12,2.11,snow);
    part(-2.307,1.57,0,.065,1,.045,body);
    part(-2.35,1.11,0,.1,.047,1.95,snow);
    for(let i=0;i<5;i++)part(-2.403,.64+i*.08,0,.032,.048,.96,black);
    for(const k of [-1,1]){
      part(k*2.39,.42,0,.16,.17,2.22,iron);
      part(0,1.06,k*1.056,4.76,.051,.041,rust);
      part(-2.27,1.53,k*1.01,.094,.95,.084,body);
      part(-1.94,1.38,k*1.104,.17,.22,.11,iron);
      part(-1.11,.92,k*1.081,.19,.04,.031,iron);
      part(-1,.74,k*1.057,.024,.62,.019,iron);
      for(let j=0;j<3;j++)part(.71,1.31+j*.23,k*1.045,2.91,.068,.035,0x9a9280);
      part(2.395,1.28,k*.5,.043,1.58,.96,0xafab9c);
      part(2.423,1.59,k*.5,.024,.52,.76,black);
      part(2.432,.74,k*.91,.06,.24,.1,0xab3126);
      part(-2.4,.78,k*.76,.05,.22,.31,cream);
      part(-2.39,.97,k*.87,.05,.086,.16,0xbd6220);
      for(const u of [-1.52,1.52]){
        rod([x+u,.39,z+k*.78],[x+u,.39,z+k*1.1],.405,0x111217,wheel);
        rod([x+u,.39,z+k*1.1],[x+u,.39,z+k*1.13],.218,0x696963,wheel);
        rod([x+u,.39,z+k*1.13],[x+u,.39,z+k*1.16],.108,iron,wheel);
      }
    }
    const f=facade(x-2.44,z,-PI/2);
    f.sign(0,.44,.042,.56,.14,'В 303 ТТ');
    f.part(-.4,1.31,-.118,.22,.29,.02,cream);
  }
  function tree({x,z,h}){
    const bark=pick([0x807666,0x555351,0x9a9b91]);
    const lean=rand()-.5;
    const stem=t=>[x+lean*t+.079*sin(t*9),h*t,z+.24*t];
    for(let i=0;i<8;i++){
      const t=i/8,r=.182*(1-.89*t);
      rod(stem(t),stem(t+.125),r,i<2?iron:bark);
      const [px,y,pz]=stem(t+.039);
      box(px,y,pz,r*2,.044,r*2,iron,matte,rand()*PI);
    }
    const arms=small?10:15;
    for(let i=0;i<arms;i++){
      const t=.29+.64*i/arms;
      const a=i*2.4+rand()*.32,len=(1.15-t)*h*.26;
      const [px,y,pz]=stem(t);
      const tip=[px+len*sin(a),y+len*(rand()+.44),pz+len*cos(a)];
      const width=.072*(1-t);
      rod([px,y,pz],tip,width,0x514539,twig);
      if(i%3===0)rod([px,y+width,pz],[tip[0],tip[1]+width,tip[2]],width*.64,snow,twig);
      for(let j=0;j<4;j++){
        const b=a+rand()*2.2-1.1,d=.45+rand()*.81;
        const mid=[tip[0]+sin(b)*d,tip[1]+d*(rand()-.35),tip[2]+cos(b)*d];
        twigs.push(...tip,...mid);
        for(let k=0;k<3;k++){
          const c=b+rand()*2-1;
          twigs.push(...mid,mid[0]+.51*sin(c),mid[1]+rand()- .59,mid[2]+.51*cos(c));
        }
      }
    }
    box(x,.04,z,.83,.26,.74,snow,matte,rand()*PI,lump);
  }
  function fence(x,z,length,a){
    const {part}=facade(x,z,a);
    const n=Math.ceil(length/3),pitch=length/n;
    part(0,.98,0,length,1.96,.14,pick(paint),wall);
    part(0,2,0,length,.088,.22,snow);
    for(let i=0;i<=n;i++){
      const u=(i-n/2)*pitch;
      part(u,1.05,0,.127,2.1,.283,iron);
      part(u,2.127,0,.143,.065,.285,snow);
      if(i<n)for(const y of [.34,1.65])part(u+pitch/2,y,0,pitch,.095,.189,iron);
      if(i%2 && i<n)box(x+cos(a)*(u+1),-.05,z-sin(a)*(u+1),1.85,.32,.5,snow,matte,a,lump);
    }
  }
  function building({x,z,w,h,d,kind},station){
    const housing=kind==='house',school=kind==='school',garage=kind==='garage';
    const base=pick([0x998d78,0xb8b4a1,0x999d95,0xb49675,0x868988]);
    const trim=pick(paint);
    box(x,h/2,z,w,h,d,base,wall);
    box(x,.245,z,w+.14,.49,d+.14,trim,wall);
    box(x,h+.056,z,w+.38,.18,d+.38,iron);
    box(x,h+.218,z,w+.47,.17,d+.47,snow);
    for(let i=-1;i<=1;i++){
      const xx=x+w*i*.28;
      box(xx,h+.71,z,1.48,1.07,1.71,trim,wall);
      box(xx,h+1.31,z,1.66,.14,1.94,snow);
      if(housing){
        rod([xx,h,z],[xx,h+3.1,z],.05,iron);
        for(let k=0;k<4;k++)box(xx,h+2.36+k*.18,z,1.8-k*.26,.036,.034,iron);
      }
    }
    if(kind==='boiler'){
      const xx=x-w*.29;
      rod([xx,h,z],[xx,h+18,z],1.21,rust);
      for(let i=0;i<3;i++)rod([xx,h+10+i*3,z],[xx,h+11.5+i*3,z],1.14,cream,wheel);
      box(xx,h+18,z,.39,.45,.39,0xff3f18,lit);
    }
    if(station?.id==='tower'||station?.id==='studio'){
      for(let i=0;i<3;i++){
        const a=i*2*PI/3;
        const leg=(k,t)=>[x+sin(k)*(1.57-.06*t),h+t,z+cos(k)*(1.57-.06*t)];
        rod(leg(a,0),leg(a,21),.142,rust);
        for(let j=0;j<21;j++)rod(leg(a,j),leg(a+2*PI/3,j+1),.061,j%6<3?rust:cream);
      }
      rod([x,h+21,z],[x,h+24,z],.09,iron);
      box(x,h+24,z,.34,.45,.34,0xff3020,lit);
    }
    for(let side=0;side<4;side++){
      const a=side*PI/2,wide=side%2?d:w,depth=side%2?w:d;
      const {part,pane,sign,lamp}=facade(x+sin(a)*depth/2,z+cos(a)*depth/2,a);
      const front=station && (station.x-x)*sin(a)+(station.z-z)*cos(a)>depth/2 &&
        (side%2 || abs(station.x-x)<=w/2);
      const signOffset=front?(station.x-x)*cos(a)-(station.z-z)*sin(a):0;
      const count=Math.max(1,Math.floor(wide/(garage?4.7:3.72))),pitch=wide/count;
      const gate=garage||kind==='shed';
      const floors=housing?h/3:school?Math.floor(h/3):1;
      const doorIndex=Math.min(count-1,Math.max(0,Math.floor(signOffset/pitch+count/2)));
      const door=(doorIndex+.5-count/2)*pitch;
      for(let i=0;i<count;i++){
        const u=(i+.5-count/2)*pitch;
        if(i!==doorIndex && rand()>.19){
          const height=.15+rand()*.21;
          box(x+sin(a)*(depth/2+.17)+cos(a)*u,-.025,z+cos(a)*(depth/2+.17)-sin(a)*u,
            pitch*.61,height,.52,snow,matte,a,lump);
        }
        part(u-pitch/2+.03,h/2,.01,.054,h,.03,trim);
        if(gate && (front || side%2===0)){
          part(u,1.66,.055,pitch-.58,3.32,.11,black);
          const enamel=pick(paint);
          for(const k of [-1,1]){
            const span=pitch/2-.38;
            part(u+k*span*.51,1.62,.126,span,3.19,.079,enamel,wall);
            part(u+k*.14,1.27,.196,.05,.36,.078,iron);
            for(let j=0;j<3;j++)part(u+k*(span-.12),.47+j*1.14,.178,.31,.069,.061,iron);
          }
          part(u,3.39,.31,pitch-.29,.105,.63,iron);
          part(u,3.49,.31,pitch-.28,.095,.65,snow);
          if(!front||i!==doorIndex)sign(u,2.4,.19,.81,.27,'№ '+(i+1));
          continue;
        }
        for(let j=0;j<floors;j++){
          const y=j*h/floors;
          if(j===0 && i===doorIndex && (front || side===0)){
            part(u,1.21,.06,1.69,2.42,.12,black);
            part(u,1.14,.114,1.54,2.28,.071,trim,wall);
            part(u+.51,1.1,.189,.044,.39,.099,iron);
            part(u,2.48,.65,2.94,.15,1.32,trim);
            part(u,2.61,.65,2.97,.126,1.36,snow);
            for(let k=0;k<14;k++){
              const len=.02+.19*rand()**2;
              part(u+rand()*2.8-1.4,2.53-len/2,1.28,.025,len,.03,0xaabdd7);
            }
            if(!front)sign(u-.1,1.71,.19,.89,.26,'ПОДЪЕЗД № 2');
            continue;
          }
          const balcony=housing && j>0 && i%3===1 && !(front && j===1 && i===doorIndex);
          const width=pitch*(school?.79:housing?.52:.68);
          const sy=kind==='boiler'?4.35:gate?2.54:y+(housing?1.66:1.85);
          const height=kind==='boiler'?2.61:gate?.72:1.6;
          part(u,sy,.046,width+.17,height+.15,.092,pick([trim,iron,0x7d715f]));
          pane(u,sy,.104,width,height,!gate&&rand()>(housing?.81:.91));
          part(u-.16,sy,.115,.071,height,.065,trim);
          part(u,sy+.17,.115,width,.075,.05,trim);
          part(u,sy-height/2-.055,.126,width+.32,.1,.23,snow);
          if(balcony){
            part(u,y+.1,.51,3.21,.18,1.1,trim,wall);
            part(u,y+.65,1,3.1,.86,.083,pick(paint),wall);
            part(u,y+1.19,1,3.16,.06,.133,snow);
            for(const k of [-1,1])part(u+k*1.51,y+.68,.54,.081,.88,.94,trim);
            for(let k=-5;k<=5;k++)part(u+k*.27,y+.68,1.06,.029,.99,.028,iron);
          }
        }
      }
      for(let j=1;j<floors;j++)part(0,j*h/floors,.018,wide,.049,.043,trim);
      if(front)sign(door,gate?2.51:3.01,gate?.21:.082,3.47,.56,station.name);
      if(front || side===0 || wide>19)lamp(door,gate?3.72:front?3.42:2.93,rand()>.69,1.62);
      if(wide>24)lamp((door>0?-1:1)*wide*.38,3.62,true,1.36);
    }
  }
  // The kiosk and the first fifteen buildings in the plan adjoin the objectives.
  blocks.forEach((b,i)=>{
    if(b.kind==='tree')tree(b);
    else if(b.kind==='van')van(b);
    else if(b.kind==='fence')fence(b.x,b.z,max(b.w,b.d),b.w>b.d?0:PI/2);
    else building(b,i===0?{name:'Продукты 24 ч',x:b.x,z:b.z-3}:stations[i-1]);
  });
  for(const k of [-1,1]){
    fence(120*k,0,210,PI/2);fence(0,105*k,240,0);
    for(let i=-5;i<=5;i++){
      const h=7+rand()*9;
      box(146*k,h/2,i*24,23,h,17,iron,wall);
      box(i*24,h/2,131*k,18,h,21,iron,wall);
    }
  }
  for(const [index,station] of stations.entries()){
    const {x,z,device,id,name}=station;
    const b=blocks[index+1];
    const a=abs(x-b.x)>b.w/2?Math.sign(x-b.x)*PI/2:z<b.z?PI:0;
    const {part,sign,pt}=facade(x,z,a);
    const back=facade(x,z,a+PI);
    const tint=pick([0x176060,0x354e51,0x654e3a]);
    part(0,.15,0,.78,.3,.76,0x74777b,wall);
    part(0,.63,0,.42,.71,.36,iron);
    part(0,1.44,0,.71,1,.46,tint,wall);
    part(0,1.43,.235,.62,.86,.021,black);
    part(0,1.44,.252,.59,.79,.023,0x878778);
    part(0,1.97,0,.82,.075,.72,iron);
    part(0,2.053,0,.84,.098,.75,snow);
    part(0,2.36,0,.061,.67,.06,iron);
    const devices={phone:'Телефон',map:'Схема',radio:'Радиосвязь',power:'Электрощит',lock:'Служебное',tape:'Архив'};
    const label=id==='bus'?'Остановка':id==='clinic'||id==='store'?'Почтовый ящик':devices[device];
    sign(0,2.34,.058,1.55,.29,label);back.sign(0,2.34,.058,1.55,.29,name);
    back.sign(0,1.39,.27,.54,.24,'СВЯЗЬ');
    rod(pt(0,2.61,0),pt(0,2.69,0),.147,iron,wheel);
    rod(pt(0,2.69,0),pt(0,2.93,0),.122,0x873822,wheel);
    rod(pt(0,2.93,0),pt(0,2.98,0),.124,snow,wheel);
    const knob=(u,y,r,c)=>rod(pt(u,y,.255),pt(u,y,.325),r,c,wheel);
    if(device==='phone'){
      part(-.13,1.46,.32,.053,.41,.075,black);
      for(const k of [-1,1])part(-.13,1.46+.158*k,.36,.13,.109,.104,black);
      knob(.093,1.4,.136,iron);
      for(let j=0;j<10;j++)part(.093+.096*sin(j*.58),1.4+.096*cos(j*.58),.331,.027,.027,.02,cream);
      sign(.087,1.68,.289,.264,.099,'СВЯЗЬ');
    }else if(device==='map'||id==='clinic'||id==='store'){
      part(0,1.43,.27,.53,.69,.019,cream);
      for(let j=0;j<11;j++)part(-.21+rand()*.41,1.2+rand()*.46,.285,.044+rand()*.061,.033+rand()*.079,.012,j%3?iron:rust);
      for(let j=0;j<4;j++)part(0,1.24+j*.14,.293,.48,.012,.007,iron);
    }else if(device==='power'){
      sign(0,1.71,.262,.44,.111,'380 В');
      for(let i=-1;i<=1;i++){
        part(.16*i,1.42,.279,.096,.32,.05,black);
        part(.16*i,1.42+rand()*.21-.1,.339,.083,.073,.12,i===0?rust:cream);
        part(.16*i,1.17,.275,.04,.04,.023,0xff5927,lit);
      }
    }else if(device==='lock'){
      part(.027,1.47,.272,.52,.057,.036,iron);
      part(-.04,1.41,.335,.072,.15,.036,iron);
      part(-.04,1.32,.34,.134,.14,.078,0xc0a358);
      part(-.04,1.32,.38,.023,.042,.016,black);
    }else{
      part(0,1.59,.277,.54,.225,.025,black);
      if(device==='tape'){
        for(const k of [-1,1])knob(.119*k,1.59,.097,cream);
      }else{
        part(0,1.59,.294,.48,.093,.019,0xedd387,lit);
        for(let i=-6;i<=6;i++)part(i*.035,1.606,.306,.008,i%3?.031:.06,.009,black);
        part(.064,1.58,.313,.012,.147,.009,rust);
      }
      for(const k of [-1,1])knob(.168*k,1.32,.063,black);
      for(let i=-4;i<=4;i++)part(i*.048,1.15,.297,.036,.068,.075,i===3?rust:iron);
      rod(pt(.29,1.93,-.21),pt(.48,3.52,-.22),.013,iron);
    }
    if(id==='cross'){
      for(const k of [-1,1]){
        rod(pt(-.61,3.38+k*.54,0),pt(.61,3.38-k*.54,0),.089,cream);
        rod(pt(.27*k,3.16,0),pt(.27*k,3.16,.22),.18,black,wheel);
        rod(pt(.27*k,3.16,.21),pt(.27*k,3.16,.25),.138,0xeb2411,wheel,lit);
      }
      part(0,3.39,0,.057,.93,.062,iron);
    }
    lights.push({x:x+.74*sin(a),y:2.55,z:z+.74*cos(a),r:3.98,cold:true});
  }
  const branches=new T.BufferGeometry();
  branches.setAttribute('position',new T.Float32BufferAttribute(twigs,3));
  root.add(new T.LineSegments(branches,new T.LineBasicMaterial({color:0x151219})));
  decals(root,panes,windows());decals(root,signs,legend(labels));
  street(root,[...blocks,...stations.map(s=>({...s,w:.8,d:.8}))],lights,small);
  const flakes=snowfall(root,small);
  const bloom=canvasMap(128,128,c=>{
    const gradient=c.createRadialGradient(64,64,0,64,64,64);
    for(const [t,value] of [[0,1],[.09,.46],[.28,.13],[.67,.031],[1,0]])
      gradient.addColorStop(t,'rgba(255,255,255,'+value+')');
    c.fillStyle=gradient;c.fillRect(0,0,128,128);
  });
  const halo=new T.Sprite(new T.SpriteMaterial({map:bloom,color:0xff9b34,
    transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
  const beacon=new T.Mesh(new T.CylinderGeometry(.13,.135,.245,16),
    new T.MeshBasicMaterial({color:new T.Color(0xff9827).multiplyScalar(5)}));
  const flare=new T.PointLight(0xff8d37,9,5);
  root.add(halo,beacon,flare);
  const bulbs=Array.from({length:small?1:3},()=>{
    const bulb=new T.PointLight(0xffb565,11,7);
    root.add(bulb);return bulb;
  });
  const warm=0xffac60,cool=0xb6e5ff;
  for(const l of lights){
    const glow=new T.Sprite(new T.SpriteMaterial({map:bloom,color:l.cold?cool:warm,
      transparent:true,opacity:.44,blending:T.AdditiveBlending,depthWrite:false}));
    glow.position.set(l.x,l.y,l.z);glow.scale.setScalar(3.1);
    if(l.y>2.6){l.glow=glow;root.add(glow);}
  }
  for(const {geo,mat,items,near} of chunks.values()){
    const mesh=new T.InstancedMesh(geo,mat,items.length);
    const color=new T.Color();
    items.forEach(([matrix,tint],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color.set(tint));});
    mesh.computeBoundingSphere();mesh.receiveShadow=mat!==lit;
    mesh.castShadow=!small && mat===wall;
    mesh.userData.range=near?34:88;root.add(mesh);
  }
  chunks.clear();
  let arrive;
  function update(time,s){
    const {x,z}=s.player;
    const ride=s.phase==='ride'||s.phase==='won';
    if(ride)arrive??=lastBus(root,bloom);
    arrive?.(ride?s.elapsed:null);
    halo.visible=beacon.visible=flare.visible=!ride;
    flakes(time,x,z);
    const goal=stations[s.district.index];
    if(goal){
      const pulse=.55+.45*sin(time*4.8);
      beacon.position.set(goal.x,2.81,goal.z);
      halo.position.copy(beacon.position);halo.scale.setScalar(3.4+pulse*3.1);
      halo.material.opacity=.56+.44*pulse;
      flare.position.copy(beacon.position);flare.intensity=8+pulse*14;
    }
    for(const l of lights){
      l.distance=(x-l.x)**2+(z-l.z)**2;
      if(l.glow)l.glow.visible=l.distance<49**2;
    }
    lights.sort((a,b)=>a.distance-b.distance);
    bulbs.forEach((bulb,i)=>{
      const l=lights[i];
      bulb.position.set(l.x,l.y,l.z);
      bulb.color.set(l.cold?cool:warm);
      bulb.distance=l.r*1.52;
      bulb.intensity=l.y*l.y*1.64*max(0,1-l.distance/144);
    });
    for(const mesh of root.children)if(mesh.isInstancedMesh){
      const b=mesh.boundingSphere;
      mesh.visible=(x-b.center.x)**2+(z-b.center.z)**2<(b.radius+mesh.userData.range)**2;
    }
  }
  return {root,update};
}
