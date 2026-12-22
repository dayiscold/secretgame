import * as THREE from 'three';

const {smoothstep,clamp,lerp}=THREE.MathUtils, tau=Math.PI*2;
const g=(x,w)=>Math.exp(-((x/w)**2));
const mix=(a,b,t)=>new THREE.Color(a).lerp(new THREE.Color(b),clamp(t,0,1));
const ink=0x1c1514, leather=0x271f1a, rust=0x86543a, steel=0x776b55;
const tone=[,,,0xae9681,0x967965,0x727d6b];

// Shared, tileable weave. Low frequencies suggest soaked cloth, the smallest
// threads also drive the grazing response to the flashlight.
let fabric,users=0;
function acquireCloth(resources){
  if(!fabric){
    const n=256,data=new Uint8Array(n*n*4);
    let seed=119;
    for(let i=0;i<n*n;i++){
      const x=i%n,y=Math.floor(i/n),u=x*tau/n,v=y*tau/n;
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const lint=(seed>>>24)-128;
      const warp=Math.cos(5*u+3*v)+.28*Math.sin(13*u-11*v)+.17*Math.sin(31*v-21*u);
      const fibre=Math.cos(66*u+warp)*Math.sin(57*v)+.55*Math.cos(23*u-37*v+warp);
      const stain=Math.max(0,Math.sin(4*v+warp)*Math.cos(3*u-2*v+warp)+.003*lint);
      const value=203+lint*.27+fibre*16+warp*12;
      data[4*i]=clamp(value-stain*59,0,255);
      data[4*i+1]=clamp(value-stain*89,0,255);
      data[4*i+2]=clamp(value-stain*96,0,255);
      data[4*i+3]=255;
    }
    fabric=new THREE.DataTexture(data,n,n);
    fabric.wrapS=fabric.wrapT=THREE.RepeatWrapping;
    fabric.colorSpace=THREE.SRGBColorSpace;
    fabric.generateMipmaps=true;
    fabric.minFilter=THREE.LinearMipmapLinearFilter;
    fabric.magFilter=THREE.LinearFilter;
    fabric.needsUpdate=true;
  }
  users++;
  let live=true;
  resources.add({dispose(){
    if(live && !--users){fabric.dispose();fabric=null;}
    live=false;
  }});
  return {map:fabric,bumpMap:fabric,bumpScale:.0016};
}

// All patches on one joint share an index buffer. Clothing, skin and hair have
// different shading, but a seam, button or fingernail needs no extra draw call.
function batch(parent,material,resources,name){
  const vertices=[],colors=[],uv=[],faces=[],weld=[];
  function grid(n,m,point,loop=false){
    const base=vertices.length/3, c=new THREE.Color();
    for(let j=0;j<=m;j++){
      if(loop)weld.push([vertices.length/3,vertices.length/3+n]);
      for(let i=0;i<=n;i++){
        const [x,y,z,tint,value=1]=point(i/n,j/m,j,i);
        c.set(tint).multiplyScalar(value);
        colors.push(c.r,c.g,c.b);
        vertices.push(x,y,z);
        uv.push(i/n,j/m);
        const a=base+(n+1)*j+i;
        if(j && i)faces.push(a-n-2,a-n-1,a,a-n-2,a,a-1);
      }
    }
  }
  // Cross sections follow the anatomical landmarks, from bottom to top.
  function shape(sections,n,tint,warp){
    grid(n,sections.length-1,(u,v,j,i)=>{
      const [y,rx,rz,cx=0,cz=0]=sections[j];
      const a=(u-.5)*tau, s=Math.sin(a), c=Math.cos(a);
      const x=cx+rx*s,z=cz+rz*c;
      return warp?warp(x,y,z,a,j,i):[x,y,z,tint];
    },true);
  }
  function cord(points,tint,radius,n=6){
    const p=points.map(([x,y,z])=>new THREE.Vector3(x,y,z));
    const axis=new THREE.Vector3(), tangent=new THREE.Vector3(), normal=new THREE.Vector3();
    grid(n,p.length-1,(u,v,j,i)=>{
      if(!i){
        tangent.subVectors(p[Math.min(j+1,p.length-1)],p[Math.max(j-1,0)]).normalize();
        if(!j)axis.set(Math.abs(tangent.x)>.8?0:1,Math.abs(tangent.x)>.8?1:0,0);
        axis.addScaledVector(tangent,-axis.dot(tangent)).normalize();
        normal.crossVectors(axis,tangent);
      }
      const r=points[j][3]??radius, a=Math.sin(u*tau)*r, b=Math.cos(u*tau)*r;
      return [p[j].x+axis.x*a+normal.x*b,p[j].y+axis.y*a+normal.y*b,p[j].z+axis.z*a+normal.z*b,tint];
    },true);
  }
  function panel(path,tint,relief=.001){
    // The torch offsets shadow samples along the vertex normal before
    // DoubleSide lighting. Stitch every front panel from hem to collar.
    const descending=path[0][1]>path.at(-1)[1];
    grid(4,path.length-1,(u,v,j)=>{
      const [x,y,z,w,dy=0]=path[descending?path.length-1-j:j];
      return [x+w*(u-.5),y+dy*(u-.5),z+Math.sin(Math.PI*u)*relief,tint,u===0||u===1?.7:1];
    });
  }
  function build(){
    const geo=new THREE.BufferGeometry();
    geo.setIndex(faces);
    for(const [key,data,size] of [['position',vertices,3],['color',colors,3],['uv',uv,2]])
      geo.setAttribute(key,new THREE.Float32BufferAttribute(data,size));
    geo.computeVertexNormals();
    const normals=geo.attributes.normal, a=new THREE.Vector3(),b=new THREE.Vector3();
    for(const [i,j] of weld){
      a.fromBufferAttribute(normals,i).add(b.fromBufferAttribute(normals,j)).normalize();
      normals.setXYZ(i,a.x,a.y,a.z);
      normals.setXYZ(j,a.x,a.y,a.z);
    }
    const mesh=new THREE.Mesh(geo,material);
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.name=name;
    resources.add(geo);
    parent.add(mesh);
    return mesh;
  }
  return {grid,shape,cord,panel,build};
}

export function addHair(head,aged,mat,resources){
  const h=batch(head,mat,resources,'Пряди');
  const dark=aged?0x252824:0x211c19, light=aged?0x969a92:0x796149;
  // Off-centre part and flattened, curved locks. Split wisps at the temples
  // are narrower than the underlayer. The ends taper independently.
  h.grid(144,9,(u,v)=>{
    const a=(u-.5)*tau;
    const arc=.013+(1-v)*(1.91-1.026*g(a,1.04)+.05*Math.sin(a*7)+
      .017*Math.cos(a*18)+.012*Math.sin(a*43));
    const ridge=.5+.5*Math.sin(38*a+arc*4);
    const edge=(1-smoothstep(v,0,.19))*g(a,1.07);
    return [.118*Math.sin(a)*Math.sin(arc),(.196-.009*edge)*Math.cos(arc),
      (.127-.013*edge)*Math.cos(a)*Math.sin(arc)-.003,mix(dark,light,.12+.17*ridge),.41+.56*smoothstep(v,0,.24)];
  },true);
  for(let i=0;i<38;i++){
    const side=i%3?-1:1, wave=Math.cos(i*13.9);
    const length=.83+.36*wave+(i%11===0?.73:0);
    const tint=mix(dark,light,.09+.19*wave);
    h.grid(1,11,(u,v)=>{
      const arc=.278+length*v;
      const a=.216+side*v*(.59+.42*Math.cos(i*27.42))+.073*Math.sin(v*4+i)+
        .091*wave*Math.sin(3*v)+(.5-u)*(.027-.023*v);
      return [.128*Math.sin(a)*Math.sin(arc)+.005*(1-v),.203*Math.cos(arc),
        (.134+.004*wave)*Math.cos(a)*Math.sin(arc),tint,.56+.42*v];
    });
  }
  for(let i=0;i<96;i++){
    const a=.79+(i%48)/47*(tau-1.58)+.027*Math.sin(i*12);
    const outer=i>=48, temple=Math.cos(a)>.28, side=Math.sign(Math.sin(a));
    const wave=Math.sin(i*6.92), curl=Math.sin(i*27.37);
    const length=aged?.17+.082*wave+(temple?.19:0):.45+.063*wave+.045*curl;
    const tint=mix(dark,light,.12+.5*wave*wave+(outer?.18:0));
    h.grid(outer?2:4,16,(u,v,j)=>{
      const arc=Math.min(1,j/6)*1.57, t=Math.max(0,(j-6)/10);
      const radius=.124+(outer?.01:0)+.003*curl;
      const width=(outer?.019+.022*(1+wave):.18)*(1-t**4*.99);
      const f=a+(.5-u)*width+Math.sin(t*7+wave)*.12*t+side*.06*Math.sin(arc*2);
      const x=Math.sin(arc)*Math.sin(f)*radius+.016*Math.cos(arc)+
        t*(.015*Math.sin(t*8+i)+side*(temple?.015:.04));
      const y=.197*Math.cos(arc)+.005-t*length+.002*wave;
      const z=radius*Math.cos(f)*Math.sin(arc)-.003+Math.sin(arc*2)*.012+
        t*(temple?.075:-.037)+.011*Math.sin(i+t*13)*t;
      return [x,y,z,tint,(.7+.23*Math.cos(12*u+wave)+.11*Math.sin(20*v))*(1-.38*t)];
    });
  }
  for(let i=0;i<42;i++){
    const side=i%3?-1:1, t=i/42, wave=Math.cos(i*25.6);
    const length=t<.18?.257+.077*wave:.091+t*.072+.028*Math.sin(i*93);
    const tint=mix(dark,light,.23+.24*Math.cos(i*81));
    h.grid(3,14,(u,v)=>{
      const angle=.29+Math.min(1,length*v/.221)*1.24;
      const fall=smoothstep(angle,.56,1.31);
      const a=side*(.04+v*(.18+t*.94)+.12*Math.sin(i+3*v)+fall*(i%4?.64:.3))+
        .06+(.5-u)*(.136-.133*v);
      const x=.129*Math.sin(a)*Math.sin(angle)+.013*(1-v);
      const z=.143*Math.cos(a)*Math.sin(angle)+.006*Math.sin(i+v*5);
      return [x,.201*Math.cos(angle)-Math.max(0,v*length-.221)+.003*wave,z,
        tint,.79+.21*Math.cos(9*u+3*v)];
    });
  }
  if(aged){
    // Twisted knot at the back of the skull, pulled loose on the left.
    h.grid(36,12,(u,v)=>{
      const a=u*tau,r=Math.sin(.01+v*3.12)*(.079+.005*Math.cos(a*11+v*8));
      return [r*Math.sin(a)-.023,.098-.065*Math.cos(v*Math.PI),-.121+r*Math.cos(a),
        mix(dark,light,.29+.2*Math.cos(a*11+v*8))];
    },true);
  }
  return [h.build()];
}

function dress(spine,aged,make){
  const b=make(spine,'Форма и фурнитура');
  const skirt=aged?0x3e4941:0x292c33, shirt=aged?0x536054:0xb1aaa0;
  const collar=aged?0x727461:0xcac0ad;
  const hem=aged?.245:.465;
  const pleats=(a,y)=>.012*Math.sin(11*a+y*4)+.007*Math.cos(17*a-y*3)
    +.004*Math.sin(23*a+5*y)+.005*Math.sin(57*y-3*a)*g(y-.81,.115);
  const slit=a=>g(a+.49,.08)*.115+g(a-1.6,.19)*.055+g(a+.83,.025)*.084;
  const shell=Array.from({length:13},(_,i)=>{
    const t=i/12, y=lerp(hem,.967,t);
    return [y,.171+.022*g(y-.82,.10)-.035*g(y-.97,.08)+(aged?.065:.025)*(1-t),
      .115+.031*g(y-.816,.11)+(aged?.101:.045)*(1-t)];
  });
  b.shape(shell,64,skirt,(x,y,z,a,j)=>{
    const t=1-j/12, fold=pleats(a,y)*(.4+t);
    const tear=t**9*(.018*Math.cos(6*a)+.014*Math.sin(a*23)+slit(a));
    return [x+fold*Math.sin(a),y+tear,z+fold*Math.cos(a),
      mix(skirt,0x826b56,t**5*(.18+.1*Math.sin(a*15))),.78+fold*13];
  });
  const blouse=[
    [.929,.142,.118],[.961,.133,.107],[.972,.146,.114],[.989,.144,.123],
    [1.01,.135,.112],[1.04,.126,.097],[1.068,.129,.094],[1.10,.137,.099],
    [1.132,.144,.105],[1.156,.146,.112],[1.19,.152,.117],[1.217,.156,.121],
    [1.242,.162,.12],[1.273,.167,.115],[1.312,.17,.101],[1.341,.189,.093],
    [1.363,.188,.087],[1.39,.148,.073],[1.412,.091,.065],[1.423,.05,.05],
  ];
  b.shape(blouse,48,shirt,(x,y,z,a,j)=>{
    const f=Math.cos(a), local=x*49+y*39;
    const fold=.004*Math.sin(9*a+y*5)+.011*Math.cos(local)*g(y-1.025,.058)
      +.007*Math.sin(y*110+x*27)*g(y-1.16,.11);
    const stains=.61*g(x+.09,.035)*g(y-1.235,.12)+.42*g(y-1,.034)+.14*Math.sin(local*2)**2+
      .73*g(x-.047,.031)*g(y-1.33,.092)+.4*g(x-.058,.01)*g(y-1.20,.12);
    return [x+fold*Math.sin(a),y+.006*Math.sin(a*5+j*.32),
      z+f*fold+.012*g(y-1.236,.05)*g(Math.abs(x)-.076,.042)*Math.max(0,f),
      mix(shirt,aged?0x222522:0x48322a,stains),.82+fold*17];
  });
  const neck=make(spine,'Шея','skin');
  neck.shape([[1.38,.066,.056],[1.416,.059,.055],[1.47,.046,.054,0,.026],
    [1.527,.053,.057,aged?.014:0,aged?.055:.014],[1.56,.059,.06,0,.018]],24,tone[aged?4:3]);
  for(const s of [-1,1]){
    neck.cord([[s*.013,1.411,.05,.006],[s*.036,1.465,.067,.004],
      [s*.059,1.54,aged?.068:.035,.008]],tone[aged?4:3]);
    b.panel([[s*.056,1.422,.064,.045,-s*.014],[s*.068,1.395,.091,.078,-s*.033],
      [s*.055,1.34,.108,.051,-s*.048],[s*.075,1.295,.125,.002]],collar,.009);
  }
  neck.build();
  const placket=[[0,1.373,.093,.027],[0,1.304,.114,.032],[0,1.24,.133,.032],
    [0,1.19,.129,.03],[0,1.109,.112,.031],[0,1.04,.108,.028],[.009,.963,.123,.032]];
  b.panel(placket,shirt,.005);
  for(const [x,y,z] of placket.slice(1,-1))
    b.cord([[x,y,z+.003,.007],[x,y,z+.008,.006],[x,y,z+.009,.0001]],aged?ink:0x64594e,.006,8);
  b.shape([[.921,.159,.128],[.929,.162,.13],[.954,.157,.124],[.961,.15,.124]],36,leather);
  if(!aged){
    // Torn ID sleeve. No text or source photograph on the card.
    for(const s of [-1,1]){
      b.panel([[s*.051,1.427,.071,.011],[s*.084,1.38,.112,.011],
        [s*.081,1.306,.132,.012],[s*.054,1.221,.156,.012],
        [.018+s*.009,1.112,.15,.011]],0x572a23);
    }
    b.cord([[.014,1.12,.151],[.019,1.091,.155]],steel,.006);
    const card=(x,y,w,h,z,c)=>b.panel([[x-w*.008,y+h/2,z+.012,w,.16*w],[x+h*.16,y-h/2,z+.012,w,.16*w]],c,0);
    card(.018,1.053,.066,.093,.144,0x2a3337);
    card(.018,1.053,.058,.081,.145,0xbfb8a4);
    card(.022,1.08,.056,.012,.146,0x4c3730);
    card(.007,1.059,.02,.025,.146,0x625747);
    for(let i=0;i<4;i++)card(.016,1.041-.006*i,.042,.002,.147,ink);
    b.panel([[-.097,1.281,.112,.071,.011],[-.086,1.23,.139,.075,-.006],
      [-.083,1.172,.119,.071,.012],[-.085,1.157,.112,.019]],shirt,.004);
  }else{
    // A work apron over the old coat. Dirt gathers in the pleats and hem.
    b.grid(44,40,(u,v)=>{
      const y=.34+.997*v,a=(u-.5)*lerp(2.73,1.38,smoothstep(y,.92,1.12));
      const k=1-v, waist=g(y-.98,.096),bottom=g(y-.44,.246);
      const fold=pleats(a,y)*(.4+k)+.009*Math.sin(y*71+a*6)*g(y-.97,.22);
      const x=(.176+.072*bottom-.024*waist+fold)*Math.sin(a);
      const z=(.157+.098*bottom-.025*waist+fold+.039*g(y-.764,.174))*Math.cos(a);
      const stain=.07+.61*g(x+.046,.086)*g(y-.81,.165)+.23*Math.sin(a*22)**2+
        .25*g(y-.34,.026)+.22*g(x-.069,.026)*g(y-1.18,.073);
      return [x,y+.035*a*waist+k**16*(slit(a)+.031*Math.sin(a*14)+.012*Math.cos(a*53)),z,
        mix(0xac9f7d,0x291e15,stain),.76+fold*13];
    });
    for(const s of [-1,1])b.panel([[s*.113,1.39,.072,.031],[s*.111,1.358,.114,.032],
      [s*.098,1.31,.153,.034]],0x84775f);
    b.panel([[-.028,.831,.207,.164,.03],[-.023,.79,.222,.16,.026],
      [-.024,.703,.24,.157,.012]],0x695f4b,.008);
    b.grid(32,4,(u,v)=>{
      const a=(u-.5)*3.42;
      return [.18*Math.sin(a),.932+.041*v+.016*a,.173*Math.cos(a),0x554435,v===0||v===1?.58:1];
    });
    // A small ring of irregular brass keys at the belt.
    const ring=[];
    for(let j=0;j<=16;j++)ring.push([.134+.024*Math.cos(j*tau/16),.915+.027*Math.sin(j*tau/16),.155]);
    b.cord(ring,steel,.003);
    for(let i=-1;i<=1;i++){
      const x=.136+i*.038,y=.78+.03*i*i+.016*i;
      b.cord([[.136+i*.014,.892,.158],[x,y,.176],[x+.013,y+.002,.176]],i?0x997d46:steel,.0045);
    }
  }
  const mesh=b.build();
  const geo=mesh.geometry,pos=geo.attributes.position,rest=pos.array.slice();
  const normals=geo.attributes.normal,restNormals=normals.array.slice();
  const v=new THREE.Vector3(),inv=new THREE.Quaternion();
  let folded=false;
  return function drape(bend,planted=false){
    if(!bend && !folded)return;
    folded=!!bend;
    pos.array.set(rest);
    normals.array.set(restNormals);
    if(folded){
      const torso=spine.parent;
      inv.copy(torso.quaternion).invert();
      for(let i=0;i<pos.count;i++){
        v.fromBufferAttribute(pos,i);
        const y=v.y;
        if(y>=1.04)continue;
        const weight=bend*(1-smoothstep(y,planted?.76:.71,1.04));
        if(!planted)v.z+=.13*g(y-.45,.28);
        v.y=y*(planted?1:.73)-torso.position.y;
        v.applyQuaternion(inv);
        pos.setXYZ(i,lerp(pos.getX(i),v.x,weight),lerp(y,v.y+.91,weight),lerp(pos.getZ(i),v.z,weight));
        v.fromBufferAttribute(normals,i).applyQuaternion(inv);
        normals.setXYZ(i,lerp(normals.getX(i),v.x,weight),lerp(normals.getY(i),v.y,weight),
          lerp(normals.getZ(i),v.z,weight));
      }
    }
    pos.needsUpdate=true;
    normals.needsUpdate=true;
  };
}

function hunch(spine,make){
  const skin=make(spine,'Сросшийся рёберный каркас','skin');
  const gear=make(spine,'Сорванные стяжки');
  // The rib cage tilts towards the enlarged arm. Rotate the vertebral line
  // under the hump instead of centring the head on top of the shoulders.
  function surface(a,y){
    const c=Math.cos(a),s=Math.sin(a);
    const hump=g(y-1.42,.235),pelvis=g(y-.804,.124);
    const cap=Math.sqrt(Math.max(.0001,1-((y-1.186)/.594)**2));
    const bulk=g(y-1.296,.24),left=g(s+.87,.45);
    const radius=(.252+.142*bulk+.089*pelvis+.14*left*hump)*cap;
    const x=radius*s-.07*hump;
    const ribPhase=86*y+9*Math.abs(x)-3*Math.cos(8*x)+3*x;
    const rib=g(y-1.203,.163)*g(Math.abs(x)-.187,.144)*Math.max(0,c);
    const cord=g(y-.958-.091*x,.014)+g(y-1.011-.091*x,.012);
    const ridges=.022*rib*Math.sin(ribPhase)-.022*cord;
    const breast=.097*g(y-1.358-.12*x,.112)*g(Math.abs(x)-.172,.16);
    const back=.066*g(x+.046,.047)*(1+.22*Math.cos(y*63));
    const dz=(.263+.07*bulk+.061*hump)*cap+(c>0?breast:back)+ridges;
    const z=c*dz*(1-.38*hump*Math.max(0,-c))-.115*hump+.013*Math.sin(y*18+x*12)+.037*pelvis;
    const shade=.32*rib*(1-Math.sin(ribPhase))+.63*cord+.44*g(x+.23,.088)*g(y-1.31,.184)+
      .19*Math.sin(y*19+x*28)**2;
    return [x,y-.122*x*hump,z,mix(tone[5],0x34201d,shade)];
  }
  skin.grid(56,60,(u,v)=>surface((u-.5)*tau,.592+v*1.188),true);
  skin.shape([[1.25,.126,.118,0,.087],[1.365,.179,.147,-.041,.133],
    [1.476,.151,.117,-.057,.196],[1.561,.12,.081,-.074,.243]],24,tone[5]);
  for(let i=0;i<2;i++){
    gear.grid(64,3,(u,v)=>{
      const a=tau*(u-.5);
      const y=.958+i*.053+.025*Math.sin(a)+.022*(v-.5);
      const [x,h,z]=surface(a,y);
      return [x+.015*Math.sin(a),h,z+.015*Math.cos(a),v===0||v===1?rust:leather];
    },true);
  }
  gear.cord([[.167,1.015,.263],[.154,.963,.267],[.124,.87,.244],[.144,.742,.237]],leather,.012);
  for(const s of [-1,1]){
    const path=[];
    for(let i=0;i<=26;i++){
      const y=1.018+i*.02,a=s*((s<0?.46:.68)+.045*Math.sin(i*.48));
      const [x,h,z]=surface(a,y);
      path.push([x,h,z+.031,.057]);
    }
    gear.panel(path,0x554031,.006);
    gear.panel(path.map(([x,y,z])=>[x-.02,y,z+.005,.004]),0x8c7557);
    const [x,y,z]=path[9];
    gear.cord([[x-.032,y-.019,z+.012],[x-.032,y+.019,z+.012],
      [x+.032,y+.019,z+.012],[x+.032,y-.019,z+.012],[x-.032,y-.019,z+.012]],steel,.0045);
  }
  const seam=[];
  for(let i=0;i<38;i++){
    const a=-.21+i*.01,y=1.13+i*.007;
    const [x,h,z]=surface(a,y);
    seam.push([x,h,z+.002,.005]);
    if(i%4===1)gear.cord([[x-.014,h+.005,z+.009],[x,h,z+.011],[x+.013,h-.002,z+.007]],ink,.0026);
  }
  gear.cord(seam,0x4d3025);
  gear.shape([[.601,.21,.164],[.694,.252,.185],[.757,.259,.196],[.821,.282,.206],
    [.867,.264,.216],[.898,.248,.199]],36,leather,(x,y,z,a)=>
      [x,y+.016*Math.sin(a*7),z+.025,0x343233,.87+.19*Math.sin(a*14)]);
  skin.build();
  gear.build();
}

function hand(wrist,side,floor,large,make){
  const h=make(wrist,'Сухожилия и фаланги','skin');
  const heavy=floor===5, tint=tone[floor];
  const k=large?1.87:heavy?1.68:floor===4?1.07:1;
  const p=points=>points.map(([x,y,z,r])=>[side*k*x,y*k,z*k,r*k]);
  h.shape([[-.107,.023,.009,.006,.029],[-.091,.045,.02,.004,.026],
    [-.064,.044,.022,0,.019],[-.029,.032,.022,-.003,.014],[.006,.025,.023,0,.009],
    [.023,.021,.022,0,.006],[.032,.008,.01,0,.004]]
    .map(row=>row.map(v=>v*k)),14,tint,(x,y,z,a)=>
      [x,y,z,mix(tint,0x443028,.55*g(y/k+.092,.024)+.2*Math.sin(5*a)**2)]);
  for(let i=0;i<4;i++){
    const x=(i-1.5)*.021+.004, curl=i*.006,tip=.198-.014*Math.abs(i-1)-.006*i;
    const x2=x*1.32-.004;
    h.cord(p([[x*.43,-.01,-.007,.002],[x,-.069,-.002,.003],[x,-.086,.008,.005]]),tint);
    h.cord(p([[x,-.077,.025,.009],[x,-.095,.026,.011],[x2,-.127,.039+curl,.008],
      [x2,-.141,.052+curl,.009],[x2-.004,-tip+.022,.079+curl,.0065],
      [x2-.008,-tip+.018,.084+curl,.007],[x2-.015,-tip+.015,.115+curl,.004]]),
      mix(tint,0x543b32,.38),undefined,8);
    h.cord(p([[x2-.009,-tip+.013,.099+curl,.006],[x2-.016,-tip+.011,.115+curl,.004],
      [x2-.026,-tip+.017,.124+curl,.0004]]),heavy?0x493227:0x705952);
  }
  h.cord(p([[-.023,-.032,.015,.017],[-.041,-.052,.029,.017],[-.054,-.066,.038,.013],
    [-.061,-.076,.048,.012],[-.061,-.094,.068,.011],[-.058,-.104,.077,.009],[-.047,-.117,.089,.002]]),tint,undefined,9);
  h.build();
}

function arm(spine,side,floor,make,joint){
  const aged=floor===4,heavy=floor===5,large=heavy && side<0;
  const upper=large?.419:heavy?.343:aged?.334:.293;
  const lower=large?.398:heavy?.32:aged?.315:.253;
  const axis=joint(spine,side*(large?.425:heavy?.298:.172),large?1.416:heavy?1.29:1.343,heavy?.024:0);
  const w=large?.165:heavy?.1:aged?.054:.048;
  const elbow=joint(axis,side*w*.29,-upper,.007);
  const wrist=joint(elbow,side*w*.23,-lower,.011);
  const b=make(axis,'Плечо',heavy?'skin':'cloth');
  const f=make(elbow,'Предплечье','skin');
  const tint=heavy?tone[5]:aged?0x536054:0xb1aaa0;
  const patch=(x,y,z,a,j)=>{
    const t=-y/upper;
    const crease=heavy?.044*Math.sin(a*5+y*13):.064*Math.sin(a*9+y*7)+.112*Math.sin(130*y+a*4)*g(t-.72,.37);
    const stain=.7*g(t-.77,.115)+.17*Math.sin(a*6+y*23)**2;
    return [x*(1+crease)+side*w*t*.29,y+.011*Math.cos(a*4)*g(t-.98,.18),
      z*(1+crease)+.007*t,mix(tint,0x4c271f,stain),.86+crease*1.5];
  };
  b.shape([[-1.11,.36],[-1.02,.71],[-.95,.75],[-.88,.8],[-.841,.87],[-.79,.74],
    [-.74,.81],[-.68,.78],[-.63,.88],[-.54,.87],[-.39,1],[-.25,1.04],[-.13,1.12],
    [0,1.08],[heavy?.174:.094,.95],[heavy?.244:.133,.76],[heavy?.274:.145,.53],[heavy?.29:.153,.019]]
    .map(([y,r])=>[upper*y,w*r,w*r*1.09]),20,tint,patch);
  b.build();
  const skinWidth=large?.119:heavy?.067:aged?.033:.031;
  f.shape([[-1.052,.32],[-1.026,.64],[-.982,.714],[-.946,.76],[-.91,.73],[-.875,.71],[-.82,.76],[-.74,.79],[-.57,.9],
    [-.32,1.13],[-.24,1.11],[-.12,.96],[0,.91],[.097,.42]]
    .map(([y,r])=>[lower*y,skinWidth*r,skinWidth*r*1.12]),16,tone[floor],(x,y,z,a)=>{
      const t=-y/lower, streak=g(t-.846,.048)+.23*Math.sin(a*7+t*9)**2;
      return [x+side*w*t*.23,y,z+t*.011+.002*Math.sin(a*6+t*3),mix(tone[floor],0x4f3026,streak*.67)];
    });
  f.build();
  if(!heavy || large){
    const cuff=make(elbow,large?'Бандаж':'Обрывки рукава');
    const end=large?.83:aged?.69:side<0?.43:.19;
    const size=large?.11:aged?.052:.046;
    cuff.shape([[0,.74],[.035,1.025],[.09,1.06],[.14,1],[.24,1.03],[.45,1.12],[.72,1.01],[1,1.05],[1.26,.68]]
      .map(([y,r])=>[-lower*end*(1-y),size*r,size*r]),24,tint,(x,y,z,a,j)=>{
        const tear=j<2&&!aged&&!heavy?.042*Math.sin(7*a)+.019*Math.sin(a*11):0;
        return [x-side*w*y/lower*.23,y+tear,z+.009,large?leather:mix(tint,ink,j<3?.52:.16),
          .82+.21*Math.cos(7*a+y*22)];
      });
    if(large || floor===3 && side<0){
      const y=-lower*.92, r=large?.076:.033;
      cuff.shape([[-.032,.86],[-.027,1.1],[-.022,1.115],[-.006,1.09],[.003,1.125],
        [.009,1.164],[.024,1.12],[.03,.86]].map(([dy,radius])=>
          [y+dy,r*radius,r*radius*1.1,side*w*.21,.01]),20,leather,
        (x,h,z,a,j)=>[x,h+.007*Math.sin(a),z,large?0x34302c:j===4?0x544239:0xa69a85]);
      if(!large)cuff.cord([[side*w*.21,y,.045],[side*w*.21,y,.052],[side*w*.21,y,.053,.001]],steel,.008,9);
    }
    cuff.build();
  }
  hand(wrist,side,floor,large,make);
  return {axis,elbow,wrist};
}

function leg(model,side,floor,make,joint){
  const heavy=floor===5, aged=floor===4;
  const upper=heavy?.34:.392, lower=heavy?.303:.364,sole=heavy?.075:.047;
  const hipHeight=upper+lower+sole-(heavy?.041:.013);
  const thigh=joint(model,side*(heavy?.151:.076),hipHeight,heavy?-.055:0);
  const knee=joint(thigh,0,-upper,0),ankle=joint(knee,0,-lower,0);
  const top=make(thigh,'Бедро'),calf=make(knee,'Голень');
  const w=heavy?.105:.055;
  const tint=heavy?0x343233:aged?0x473e36:0x4a403d;
  top.shape([[-1.11,.25],[-1,.79],[-.91,.84],[-.71,.89],[-.46,1.11],[-.19,1.31],[.08,1.26],[.16,.33]]
    .map(([y,r])=>[upper*y,w*r,w*r*1.06,0,Math.sin(y*3)*.008]),16,tint);
  calf.shape([[-1.05,.51],[-.93,.49],[-.74,.51],[-.55,.61],[-.4,.74],[-.27,.77],
     [-.18,.74],[-.07,.63],[.01,.71],[.09,.34]]
    .map(([y,r])=>[lower*y,w*r,w*r*1.15,0,-g(y+.33,.21)*.012]),16,tint,(x,y,z,a)=>
      [x,y,z,heavy?tint:mix(tint,0x8f7764,g(a-.36,.36)*g(y+.175,.065)),.79+.15*Math.sin(7*a+y*8)]);
  top.build();
  calf.build();
  const boot=make(ankle,'Подошва и союзка');
  boot.shape([[-.98,.11,.46],[-.91,.76,.98],[-.7,.86,1],[-.59,.81,.97],[-.3,.81,.957],
    [-.05,.78,.9],[.231,.68,.73],[.55,.67,.514],[.86,.58,.31],[.99,.48,.245]]
    .map(([y,rx,rz])=>[y,rx,rz,0,-.52*g(y-1,.64)]),20,leather,
    // Fit the outsole inside the ellipsoid used for the rolling toe contact.
    (x,y,z,a)=>[x,y/1.11,(z-.30)/1.31,y<-.63?ink:leather,.86+.13*Math.cos(a*6)]);
  const shoe=boot.build();
  const length=heavy?.151:.109;
  shoe.position.set(0,0,(heavy?.062:.047)+length*.3);
  shoe.scale.set(heavy?.113:.057,sole*1.11,length*1.31);
  return {hipHeight,upper,lower,thigh,knee,ankle,shoe,sole};
}

export function sculptBody(floor,{material,resources,joint,dermis}){
  const aged=floor===4,heavy=floor===5;
  const materials={},cloth=acquireCloth(resources);
  const make=(parent,name,kind='cloth')=>{
    materials[kind]??=material(0xffffff,kind==='skin'?.66:.92,
      {vertexColors:true,side:THREE.DoubleSide,...(kind==='skin'?dermis:cloth)});
    return batch(parent,materials[kind],resources,name);
  };
  const model=new THREE.Group();
  model.name=heavy?'Носитель':aged?'Смотрительница':'Сотрудница';
  const pivot=heavy?.83:.91;
  const torso=joint(model,0,pivot,0),spine=joint(torso,0,-pivot,0);
  const head=heavy?joint(spine,-.053,1.553,.269):joint(spine,aged?.025:-.007,1.599,aged?.075:.015);
  const arms=[],legs=[];
  if(heavy)hunch(spine,make);
  else model.scale.y=(aged?2.25:1.77)/1.82;
  for(const side of [-1,1]){
    arms.push(arm(spine,side,floor,make,joint));
    legs.push(leg(model,side,floor,make,joint));
  }
  return {model,torso,head,arms,legs,
    locks:heavy?undefined:addHair(head,aged,material(0xffffff,.54,{vertexColors:true,side:THREE.DoubleSide}),resources),
    drape:heavy?undefined:dress(spine,aged,make)};
}

