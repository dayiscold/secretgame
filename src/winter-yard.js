import * as T from 'three';
import { canvasMap, hatch, paper, plaster, randomStream, signage, snowSurface, windows } from './winter-yard-art.js';

const {sin,cos,PI,abs,max,min}=Math;
const snow=0xdde8ee,steel=0x32383d,wood=0x583f30;
const palette=[0x49575b,0x775548,0x6a665b,0x484441];
const color=hex=>new T.Color(hex);

// Batch the rigid parts by finish, including the hundreds of individual
// sashes, railings and twigs. The lit room has a separate circuit.
export function buildWinterYard(scene,quality,{openFloors=[2],year=1998}={}){
  const small=quality==='integrated'||quality==='low';
  const root=new T.Group(),room=new T.Group(),solids=[],contacts=[],pools=[];
  root.name='Двор · декабрь '+year;scene.add(root);root.add(room);
  const random=randomStream(1998);
  const boxGeo=new T.BoxGeometry(),poleGeo=new T.CylinderGeometry(.72,1,1,7);
  const roundGeo=new T.SphereGeometry(1,9,6),tyreGeo=new T.CylinderGeometry(1,1,1,16);
  const twigGeo=new T.CylinderGeometry(.63,1,1,4,1,true);
  const wall=new T.MeshStandardMaterial({map:plaster(),roughness:.96});
  const matte=new T.MeshStandardMaterial({roughness:.77});
  const enamel=new T.MeshStandardMaterial({roughness:.33,metalness:.18});
  const luminous=new T.MeshBasicMaterial(),warm=new T.MeshBasicMaterial();
  const parts=new Map(),tmp=new T.Object3D(),up=new T.Vector3(0,1,0);
  function instance(geometry,material,c){
    if(!parts.has(material))parts.set(material,new Map());
    const groups=parts.get(material);
    if(!groups.has(geometry))groups.set(geometry,[]);
    tmp.updateMatrix();
    groups.get(geometry).push([tmp.matrix.clone(),c]);
  }
  function box(x,y,z,w,h,d,c,mat=matte,angle=0,geometry=boxGeo){
    tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.rotation.set(0,angle,0);
    instance(geometry,mat,c);
  }
  function rod(a,b,r,c,geometry=poleGeo,mat=matte){
    const p=new T.Vector3(...a),end=new T.Vector3(...b);
    tmp.position.lerpVectors(p,end,.5);tmp.scale.set(r,p.distanceTo(end),r);
    tmp.quaternion.setFromUnitVectors(up,end.sub(p).normalize());
    instance(geometry,mat,c);
  }
  function solid(x,z,w,d){solids.push([x,z,w,d]);contacts.push([x,z,w,d]);}
  const panes=[],posters=[];
  function panel(batch,x,y,z,w,h,angle,uv,c=1){
    batch.push([x,y,z,w,h,angle,uv,c]);
  }
  function print(batch,texture){
    const p=[],uv=[],colors=[],index=[];
    for(const [x,y,z,w,h,a,[u,v,du,dv],intensity] of batch){
      const k=p.length/3;
      for(const [i,j] of [[0,0],[1,0],[1,1],[0,1]]){
        p.push(x+cos(a)*(i-.5)*w,y+(j-.5)*h,z-sin(a)*(i-.5)*w);
        colors.push(intensity,intensity,intensity);
        uv.push(u+du*i,1-v-dv*(1-j));
      }
      index.push(k,k+1,k+2,k,k+2,k+3);
    }
    const geo=new T.BufferGeometry();
    for(const [name,data,size] of [['position',p,3],['uv',uv,2],['color',colors,3]])
      geo.setAttribute(name,new T.Float32BufferAttribute(data,size));
    geo.setIndex(index);
    root.add(new T.Mesh(geo,new T.MeshBasicMaterial({map:texture,vertexColors:true})));
  }
  const glowMap=canvasMap(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    for(const [at,v] of [[0,1],[.06,.53],[.2,.19],[.6,.038],[1,0]])g.addColorStop(at,'rgba(255,255,255,'+v+')');
    c.fillStyle=g;c.fillRect(0,0,128,128);
  });
  function glow(x,y,z,size,tint,power,parent=root){
    const sprite=new T.Sprite(new T.SpriteMaterial({map:glowMap,color:tint,transparent:true,
      opacity:power,blending:T.AdditiveBlending,depthWrite:false}));
    sprite.position.set(x,y,z);sprite.scale.set(size,size,1);parent.add(sprite);
    return sprite;
  }
  function light(x,y,z,tint,power,range,parent=root){
    const lamp=new T.PointLight(tint,power,range,2);
    lamp.position.set(x,y,z);parent.add(lamp);
    return lamp;
  }
  function facade(side){
    const back=side===1,z=back?-19:0;
    const w=(x,y,off,a,b,d,c,mat=matte)=>box(x,y,z+side*off,a,b,d,c,mat);
    const concrete=back?0xb8b1a1:0xa8afa7;
    // Panel pitches are four metres. There is no backing plane across
    // either playable aperture or the player's kitchen.
    for(let i=-6;i<6;i++)for(let level=0;level<5;level++){
      const x=4*i+2,y=level*3;
      const tint=color(concrete).multiplyScalar(.82+random()*.18);
      function slab(cx,cy,width,height){
        w(cx,y+cy,-.18,width,height,.36,tint,wall);
      }
      if(level===0 && abs(x)===2){
        slab(Math.sign(x)*2.375,1.1,3.25,2.2);slab(x,2.6,4,.8);
      }else if(!back && openFloors.includes(level+1) && abs(x)===2){
        slab(x,2.9,4,.2);
        continue;
      }else{
        const event=back && level===1 && x===-2;
        const balcony=!event && level>0 && [6,14,22].includes(abs(x));
        const a=event?3.14:balcony?2.36:i%2?1.69:2.08;
        const sill=event?.24:balcony?.25:.84,h=2.53-sill;
        slab(x,sill/2,4,sill);slab(x,2.765,4,.47);
        for(const k of [-1,1])slab(x+k*(1+a/4),sill+h/2,2-a/2,h);
        const frame=event?0x4c3826:random()>.52?0xc0b9ab:0x786952;
        for(const k of [-1,1]){
          w(x+k*(a/2-.055),y+sill+h/2,-.073,.115,h,.097,frame);
          w(x,y+sill+h/2+k*(h/2-.047),-.076,a,.094,.1,frame);
        }
        w(x,y+sill-.04,.052,a+.21,.074,.29,steel);
        w(x,y+sill+.009,.067,a+.18,.034,.27,snow);
        if(!event){
          const pick=Math.floor(random()*4)+(random()>(back?.78:.86)?4:0);
          panel(panes,x,y+sill+h/2,z-side*.132,a,h,back?0:PI,
            [(pick%4)*.25+.003,Math.floor(pick/4)*.5+.004,.244,.49],pick>3?.39+random()*.51:.87);
          const mullion=x+a*(random()>.5?.14:-.14);
          w(mullion,y+sill+h/2,-.093,.082,h,.123,frame);
          w(x,y+2.06,-.099,a,.06,.122,frame);
          if(!balcony && random()>.66)w(x-.25,y+sill+.15,-.109,.26,.23,.033,0x211c1c);
        }
        if(balcony){
          const paint=palette[(i+7+level)%4];
          w(x,y+.08,.54,3.02,.16,1.16,0x89857b,wall);
          w(x,y+.64,1.08,2.95,.79,.069,paint,wall);
          w(x,y+1.16,1.09,3,.054,.084,steel);
          w(x,y+1.21,1.09,3,.049,.119,snow);
          for(let bar=-7;bar<=7;bar++)w(x+bar*.205,y+.67,1.126,.024,.98,.035,steel);
          for(const k of [-1,1]){
            w(x+k*1.45,y+.65,.53,.056,.87,1.086,paint);
            w(x+k*1.45,y+1.17,.54,.07,.07,1.13,snow);
          }
          if(random()>.72){
            w(x,y+2.05,1.01,2.83,1.62,.061,0x202c36,enamel);
            for(let k=-2;k<=2;k++)w(x+k*.70,y+2.04,1.08,.054,1.84,.077,0x877661);
          }
        }
      }
      w(x,y+.012,.004,4,.039,.012,0x504f49);
      if(level!==0 || abs(x)>2)w(x-1.986,y+1.5,.008,.033,2.97,.016,0x62615b);
      if(!level){
        const span=abs(x)===2?3.24:4;
        w(abs(x)===2?x*1.19:x,.215,.021,span,.43,.042,0x686b68,wall);
      }
    }
    for(const x of [-16,-8,8,16]){
      rod([x,.22,z+side*.15],[x,15.28,z+side*.15],.108,0x504c43);
      for(let j=1;j<=14;j+=2)w(x,j,.153,.205,.046,.202,steel);
    }
    w(0,15.10,0,48.5,.26,.98,0x686b67,wall);
    w(0,15.27,0,48.63,.092,1.11,snow);
    for(const x of [-14,-3,8,19]){
      w(x,16.3,-.24,.061,2.5,.063,steel);
      for(let j=0;j<4;j++)w(x,17+j*.165,-.22,1.24-j*.19,.027,.039,steel);
      w(x+3.1,15.69,-.88,1.33,1.27,1.61,0x6e6359,wall);
    }
    w(0,2.36,.71,3.22,.19,1.67,0x67675f,wall);
    w(0,2.504,.71,3.24,.107,1.69,snow);
    for(let i=0;i<21;i++){
      const h=.025+random()**3*.205;
      w(random()*3-1.5,2.45-h/2,1.538,.018,h,.017,0x8eabb6,enamel);
    }
    for(const k of [-1,1])w(k*.81,1.1,.053,.107,2.2,.12,0x434945);
    w(0,2.23,.51,.47,.075,.22,color(0xffd898).multiplyScalar(3),luminous);
    glow(0,2.17,z+side*.59,1.46,0xffbb6a,.56);
    pools.push([0,z+side*.9,2.1,0xffa65a]);
    if(back){
      w(0,1.17,-2.61,2.73,2.61,.14,0x293736);
      w(0,.01,-1.34,2.69,.06,2.69,0x343d39);
      for(const k of [-1,1])w(k*.98,1.29,-1.28,.19,2.64,2.74,0x486055);
      w(0,1.53,-2.41,.2,.26,.14,0xf6aa65,luminous);
      w(.7,1.06,-.74,.092,2.13,1.41,0x284138);
      light(0,2,-18.48,0xffb560,7,3.75);
    }
  }
  facade(1);facade(-1);
  // Warm wallpaper, bookcase, net curtains and a pendant all sit behind
  // the glass plane. The sightline to the two actors is completely open.
  box(-2,3,-20.97,4,.08,4.2,0x6b4732);
  box(-2,5.78,-21,4,.12,4,0xe3ceb1);
  const wallpaper=new T.MeshBasicMaterial({map:paper()});
  const backWall=new T.Mesh(new T.PlaneGeometry(4,2.78),wallpaper);
  backWall.position.set(-2,4.38,-22.91);root.add(backWall);
  for(const k of [-1,1]){
    box(-2+1.99*k,4.38,-21,.092,2.78,4,0xcab491,wall);
    for(let i=0;i<13;i++){
      const x=-2+k*(1.13+.033*i),h=2.33+.061*cos(i*2);
      box(x,5.58-h*.5,-19.35+.042*cos(i*2),.043,h,.072,
        color(0xcd884e).multiplyScalar(.64+.46*cos(i*2)),warm);
    }
    box(-2+1.23*k,3.56,-19.18,.026,.338,.036,steel);
  }
  box(-3.54,4.01,-22.43,.68,2,.61,wood);
  box(-.59,3.59,-22.38,.95,1.13,.58,wood);
  for(let i=0;i<4;i++){
    box(-3.52,3.55+.368*i,-22.115,.614,.289,.045,0x211d1a);
    for(let j=0;j<7;j++){
      const h=.14+.095*abs(sin(i+j*2));
      box(-3.77+j*.079,3.413+.368*i+h/2,-22.061,.058,h,.096,palette[(i+j)%4]);
    }
  }
  box(-.74,4.21,-22.13,.36,.19,.276,0x794328);
  for(let i=0;i<12;i++){
    const tip=[-.74+.31*sin(13*i),4.38+.236*abs(sin(i*2)),-22.09+.097*cos(i)];
    rod([-.74,4.28,-22.13],tip,.027,0x253425);
    box(...tip,.052,.086,.036,0x354932,matte,0,roundGeo);
  }
  box(-1.845,5.441,-21.45,.019,.64,.024,steel);
  rod([-1.845,5.116,-21.45],[-1.845,5.32,-21.45],.295,0xffe6aa,poleGeo,warm);
  box(-1.845,5.096,-21.45,.125,.088,.125,color(0xffeda4).multiplyScalar(5),warm,0,roundGeo);
  const roomLight=light(-2,4.9,-21.17,0xffbd69,18,4.4,room);
  const pendant=glow(-1.845,5.06,-21.14,1.95,0xffbd64,.85,room);
  const windowGlow=glow(-2,4.41,-18.76,4.36,0xffb55b,.17,room);

  // The kiosk faces east. The iron shutters flank a real recessed display.
  const kiosk={x:-12.52,y:1.28,z:-10};
  function shop(){
    const paint=0x245051,rim=0x52847d;
    solid(-14,-10,2.95,4.25);
    box(-14.35,1.51,-10,2.17,2.94,4.2,paint,wall);
    box(-12.98,.49,-10,.85,.96,4.17,paint);
    box(-13.23,1.55,-10,.15,1.42,3.98,0xf6bd72,luminous);
    for(let i=0;i<38;i++)box(-12.545,.46,-12+i*.108,.028,.91,.047,rim);
    for(const k of [-1,1]){
      box(-14,1.45,-10+k*2.08,2.92,2.87,.11,paint,wall);
      box(-12.84,1.6,-10+k*1.94,.76,1.6,.24,paint);
      for(let i=0;i<27;i++)box(-15.37+i*.106,1.44,-10+k*2.146,.035,2.74,.043,rim);
      for(let i=0;i<3;i++){
        panel(posters,-14.94+i*.88,1.41,-10+k*2.18,.754,1.04,k>0?0:PI,
          [i*.25+.002,.38,.245,.611],.47);
      }
      for(let i=0;i<2;i++){
        box(-12.50,1.22,-10+k*(.67+i*1.18),.088,2.39,.082,steel);
        box(-12.49,.55,-10+k*(.67+i*1.18),.124,.11,.14,0xa0a6a4);
      }
      box(-12.54,1.67,-10+k*1.24,.037,.046,1.18,steel);
      for(let i=0;i<=6;i++)box(-12.51,1.62,-10+k*(.71+i*.186),.036,1.31,.024,steel);
      panel(posters,-12.49,.522,-10+k*1.22,.72,.82,PI/2,
        [k===1?.753:.253,.38,.245,.611],.82);
      // Glass bottles, labels and tall stacks of cartons on two shelves.
      for(let j=0;j<3;j++){
        const y=.98+j*.41;
        box(-12.91,y,-10+k*1.23,.59,.048,1.18,0x44332e);
        for(let i=0;i<8;i++){
          const x=-12.77-random()*.17,z=-10+k*(.76+i*.137);
          const tint=[0xa63d24,0xffda73,0x3f8282,0xf1ba58,0x396248][(i+j)%5];
          if(j===1){
            box(x,y+.153,z,.154,.272,.124,tint);
            box(x+.082,y+.19,z,.018,.058,.116,0xefe6d3);
          }else{
            const glass=i%2?0x174330:0x53271b;
            rod([x,y+.027,z],[x,y+.253,z],.057,glass,tyreGeo,enamel);
            rod([x,y+.253,z],[x,y+.329,z],.025,glass);
            box(x,y+.33,z,.043,.027,.043,0xba7c32);
            box(x+.054,y+.135,z,.01,.111,.079,tint,luminous);
          }
        }
      }
    }
    box(-12.54,.99,-10,.5,.093,4.2,0x455b52);
    box(-12.88,1.26,-10,.038,.49,1.3,0x142125);
    const priceList=[];
    panel(priceList,-12.535,1.84,-10,1.29,.68,PI/2,[0,0,1,1],1.22);
    print(priceList,hatch());
    box(-12.468,1.495,-10,.068,.071,1.3,0x8e835f);
    for(const k of [-1,1]){
      box(-12.512,1.231,-10+k*.46,.077,.464,.416,paint,wall);
      box(-12.492,1.239,-10+k*.24,.12,.476,.037,0x9a8b68,enamel);
      box(-12.465,1.759,-10+k*.517,.047,.184,.076,steel);
      box(-12.414,1.109,-10+k*.273,.466,.083,.045,steel);
    }
    box(-12.441,1.058,-10,.38,.043,1.21,0x897f70,enamel);
    box(-12.428,1.09,-10,.463,.028,.51,0x686867,enamel);
    box(-12.849,1.456,-10,.04,.06,.47,0xd78d49,luminous);
    box(-12.71,2.46,-10,.48,.65,4.29,0x322c26);
    box(-13.87,2.94,-10,3.53,.174,4.55,0x8e4a32);
    box(-13.87,3.075,-10,3.56,.123,4.57,snow);
    panel(posters,-12.454,2.48,-10,4.09,.61,PI/2,[.002,.002,.996,.372],2.65);
    for(const k of [-1,1]){
      panel(posters,-13.93,2.47,-10+2.17*k,2.95,.57,k===1?0:PI,[.002,.002,.996,.372],1.18);
      box(-12.66,2.13,-10+k*1.15,.095,.07,1.43,color(0xffedb5).multiplyScalar(5),luminous);
      glow(-12.33,2.17,-10+k*1.16,2.46,0xffc270,.48);
    }
    light(-12.18,2.09,-10,0xffcf94,13,5.9);
    pools.push([-12.31,-10,4.62,0xffb866]);
  }
  if(year===1998)shop();
  else {
    solid(9,-9.6,1.57,1.18);
    box(9,.59,-9.6,1.43,.93,1.09,0x345149,wall);
    box(9,1.055,-9.6,1.54,.06,1.16,0x203330);
    box(9,1.081,-9.6,1.46,.036,1.08,0x0e1416);
    for(const k of [-1,1]){
      box(9+k*.737,.63,-9.6,.057,.96,1.13,0x544e41);
      box(9+k*.74,1.104,-9.6,.088,.05,1.18,snow);
      box(9,1.104,-9.6+k*.55,1.5,.034,.064,snow);
      for(const j of [-1,1]){
        rod([9+k*.57,.135,-9.6+j*.4],[9+k*.68,.135,-9.6+j*.4],.13,0x262625,tyreGeo);
        box(9+k*.53,.63,-9.6+j*.556,.046,.95,.044,0x233d30);
      }
    }
    for(let i=0;i<5;i++){
      const x=8.5+i*.25,z=-9.62+.23*sin(i*7);
      box(x,1.036,z,.28,.18+.07*cos(i),.29,i%2?0x292831:0x595247,matte,i,roundGeo);
      box(x,1.18,z,.18,.036,.14,snow);
    }
  }
  const lamps=[];
  function streetlamp(x,z,direction){
    solid(x,z,.37,.37);
    rod([x,0,z],[x,5.2,z],.115,0x76736b);
    rod([x,0,z],[x,.54,z],.181,0x3e4543);
    for(let j=0;j<2;j++)box(x,1.4+j*.229,z,.22,.105,.22,0x343b36);
    const end=z+direction*1.1;
    rod([x,4.91,z],[x,5.36,end],.049,steel);
    rod([x,4.62,z],[x,5.26,z+direction*.9],.026,steel);
    box(x,5.37,end,.245,.123,.456,0x383939,matte,0,roundGeo);
    box(x,5.452,end,.226,.069,.389,snow,matte,0,roundGeo);
    box(x,5.254,end,.211,.098,.387,color(0xffce86).multiplyScalar(4),luminous,0,roundGeo);
    const halo=glow(x,5.18,end,4.76,0xffaf57,.78);
    const bulb=small?null:light(x,5.06,end,0xffae5b,34,8.4);
    pools.push([x,end,5.85,0xffa256]);
    lamps.push({halo,bulb});
  }
  streetlamp(-6.43,-13.26,1);
  // Keep the kitchen window in view on the walk back from the bins.
  streetlamp(year===2004?10.95:6.7,-6.49,-1);

  function bench(x,z,dir){
    solid(x,z,2.17,.71);
    for(const side of [-1,1]){
      const xx=x+side*.79;
      rod([xx,.018,z+dir*.26],[xx,.451,z+dir*.21],.045,steel);
      rod([xx,.018,z-dir*.19],[xx,1.02,z-dir*.39],.045,steel);
      rod([xx,.41,z+.31],[xx,.41,z-.31],.047,steel);
    }
    for(let i=0;i<4;i++){
      box(x,.481,z-.245+i*.158,2.14,.056,.147,0x55382b,wall);
      box(x,.527,z-.245+i*.158,2.12,.046,.138,snow);
    }
    for(let i=0;i<3;i++)box(x,.69+i*.144,z-dir*(.276+i*.046),2.13,.124,.047,0x376557,wall);
    box(x,1.06,z-dir*.37,2.18,.054,.096,snow);
  }
  bench(-7.6,-16.77,1);bench(6.01,-2.16,-1);
  // Raised snow-covered sandpit and the bent steel climbing frame.
  solid(9.63,-14.08,3.24,2.56);
  for(const s of [-1,1]){
    box(9.63,.163,-14.08+s*1.19,3.11,.326,.117,0x87513d,wall);
    box(9.63,.357,-14.08+s*1.19,3.17,.085,.244,snow);
    box(9.63+s*1.54,.163,-14.08,.117,.326,2.41,0x87513d,wall);
    box(9.63+s*1.54,.36,-14.08,.14,.073,2.41,snow);
    for(let i=0;i<10;i++){
      const a=i/10*PI,b=a+.10*PI;
      rod([9.63+cos(a)*1.21,.2+sin(a)*1.64,-14.08+s*.37],
        [9.63+cos(b)*1.21,.2+sin(b)*1.64,-14.08+s*.37],.049,0xb36a30);
      if(s>0)rod([9.63+cos(a)*1.21,.2+sin(a)*1.64,-14.46],
        [9.63+cos(a)*1.21,.2+sin(a)*1.64,-13.70],.034,0x36616a);
    }
  }

  function car(x,z,paint,dir){
    solid(x,z,4.38,1.84);
    const part=(u,y,v,w,h,d,c,mat=matte)=>box(x+dir*u,y,z+v,w,h,d,c,mat);
    part(0,.562,0,4.24,.548,1.71,paint,enamel);
    part(0,.82,0,4.15,.198,1.66,paint,enamel);
    part(.16,1.115,0,2.14,.546,1.552,0x101924,enamel);
    part(.175,1.396,0,1.89,.081,1.574,paint,enamel);
    part(.175,1.47,0,1.964,.112,1.618,snow);
    part(-1.69,.955,0,.81,.083,1.65,snow);
    part(1.779,.951,0,.59,.076,1.65,snow);
    for(const side of [-1,1]){
      const metal=0x96948d;
      part(0,.643,side*.857,4.18,.048,.03,metal,enamel);
      part(0,.913,side*.782,2.76,.054,.043,metal,enamel);
      part(.15,1.121,side*.778,.079,.495,.046,paint);
      for(const u of [-.9,.18,1.34])part(u,.608,side*.86,.019,.54,.016,steel);
      for(const u of [-.005,1.11])part(u,.785,side*.878,.163,.043,.034,metal);
      part(-.885,1.03,side*.91,.165,.104,.167,steel);
      for(const k of [-1,1]){
        const xx=x+k*1.37;
        for(const [offset,r,mat] of [[.72,.345,0x101115],[.867,.212,0x696b68],[.88,.111,metal]]){
          rod([xx,.332,z+side*offset],[xx,.332,z+side*(offset+(r>.3?.14:.022))],r,mat,tyreGeo);
        }
      }
      const end=side<0?-1.353:1.536,top=side<0?-.76:1.116;
      const cockpit=new T.Vector3((end+top)/2,1.135,0);
      tmp.position.set(x+dir*cockpit.x,cockpit.y,z);
      tmp.scale.set(Math.hypot(end-top,.48),.053,1.541);
      tmp.rotation.set(0,0,Math.atan2(.48,dir*(top-end)));
      instance(boxGeo,enamel,0x15212a);
      for(const s of [-1,1]){
        rod([x+dir*end,.9,z+s*.768],[x+dir*top,1.39,z+s*.768],.062,paint);
        part(side*2.13,.687,s*.596,.082,.186,.403,side<0?0xc2b796:0x891d15,enamel);
      }
      part(side*2.143,.424,0,.14,.116,1.771,metal,enamel);
      part(side*2.146,.596,0,.038,.113,.487,0xa1957f);
    }
    for(let j=0;j<4;j++)part(-2.127,.661+j*.058,0,.051,.035,.68,steel);
  }
  car(-10.25,-3.36,0x80462d,1);
  car(12.54,-6.41,0x346052,-1);
  car(-11.63,-15.31,0x455677,-1);

  const twigs=[];
  function birch(x,z,h,seed){
    const rand=randomStream(seed);
    if(abs(x)<16)solid(x,z,.49,.49);
    const skew=(rand()-.5)*.84;
    const point=t=>[x+t*skew+.082*sin(t*9),t*h,z+.24*t+.061*sin(t*7)];
    for(let i=0;i<11;i++){
      const t=i/11,r=.147*(1-.82*t);
      rod(point(t),point((i+1)/11),r,i<2?0x655f53:0xb8b6a8);
      for(let j=0;j<4;j++){
        const [px,y,pz]=point(t+rand()/11),a=2*PI*rand();
        box(px+r*.864*sin(a),y,pz+r*.864*cos(a),r*(.36+rand()),.025+.042*rand(),.029,0x282728,matte,a);
      }
    }
    function branch(origin,a,reach,r,depth){
      const [x,y,z]=origin;
      const tip=[x+reach*sin(a),y+reach*(depth?.5+rand()*.78:rand()-.53),z+reach*cos(a)];
      rod(origin,tip,r,depth>1?0x6a645b:0x37302a,twigGeo);
      if(!depth){
        for(let j=0;j<(small?3:5);j++){
          const angle=a+rand()*2.6-1.3;
          const reach=.26+rand()*.49;
          const twig=[tip[0]+sin(angle)*reach,tip[1]+.54-rand()*1.23,tip[2]+cos(angle)*reach];
          const end=[twig[0]+.22*sin(angle),twig[1]-.42+rand()*.2,twig[2]+.16*cos(angle)];
          // Keep the witness's view through the kitchen window unobstructed.
          if([tip,twig,end].every(p=>abs(p[0]+2)>.92 || p[1]>5.92))
            twigs.push(...tip,...twig,...twig,...end);
        }
        return;
      }
      if(depth===2 && rand()>.47)rod([x,y+r,z],[tip[0],tip[1]+r,tip[2]],r*.5,snow,twigGeo);
      branch(tip,a+rand()*.84-.16,reach*.69,r*.61,depth-1);
      branch(tip,a-rand()*1.14,reach*.55,r*.57,depth-1);
      if(depth===1 && !small)branch(tip,a+1.6,reach*.72,r*.44,0);
    }
    for(let i=0;i<17;i++){
      const t=.26+.68*i/17;
      branch(point(t),i*2.39+rand()*.4,(1.19-.68*t)*h*(abs(x+2)<4?.13:.174),.052-t*.028,small?2:3);
    }
    for(let i=0;i<7;i++){
      const a=i/7*PI*2;
      box(x+.17*sin(a),.019,z+.17*cos(a),.23+rand()*.22,.125+rand()*.085,.27+rand()*.12,
        i%2?0xbac7d3:0xaebecf,matte,a,roundGeo);
    }
  }
  for(const [x,z,h] of [[-4.81,-6.76,8.9],[-8.26,-13.18,7.44],[4.32,-14.35,8.84],
    [5.66,-3.8,7.6],[13.46,-16.45,8.39],[14.12,-2.14,6.52],[-17,-14,8.84],[18,-9.41,7.1]]){
    birch(x,z,h,Math.round(h*321+x*37));
  }
  const crown=new T.BufferGeometry();
  crown.setAttribute('position',new T.Float32BufferAttribute(twigs,3));
  root.add(new T.LineSegments(crown,new T.LineBasicMaterial({color:0x140f0f,transparent:true,opacity:.65})));
  // Sagging utility wires stop short of the sightline to the lit room.
  for(let offset=0;offset<2;offset++){
    const wire=t=>[-16+32*t,9.58+offset*.39-2.1*sin(PI*t),-4.9-t*8];
    for(let i=0;i<21;i++)rod(wire(i/21),wire((i+1)/21),.014,0x101414);
  }
  // Other blocks close the view down the access road, beyond the walkable area.
  for(const k of [-1,1]){
    const x=k*25;
    box(x,7.41,-9.51,2,14.82,37,0x676863,wall);
    box(x,14.9,-9.51,2.4,.15,37.28,snow);
    for(let i=-5;i<=5;i++)for(let j=0;j<5;j++){
      const z=-9.5+3.16*i,y=1.64+2.94*j;
      const pick=random()>.79?4+Math.floor(random()*4):1;
      panel(panes,k*23.94,y,z,1.81,1.68,-k*PI/2,
        [pick%4*.25+.003,Math.floor(pick/4)*.5+.004,.244,.49],.38);
      box(k*23.91,y,z,.095,1.73,.071,steel);
      box(k*23.87,y-.86,z,.28,.053,1.95,snow);
    }
  }
  print(panes,windows());
  print(posters,signage());

  const ground=new T.PlaneGeometry(44,22,small?96:176,small?48:88);
  ground.rotateX(-PI/2);
  ground.translate(0,0,-9.5);
  const pos=ground.attributes.position,colors=[];
  const base=color(0xe4e7ef);
  const rand=randomStream(377);
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i);
    const drift=T.MathUtils.smoothstep(min(abs(x),abs(z+10)),.82,2.69);
    const rise=.041+.025*sin(x*1.72)+.017*cos(z*2.5+x*.34)+.046*rand();
    const rut=.014*Math.exp(-((abs(z+10)-.75)**2)/.062);
    pos.setY(i,-.006+drift*rise-rut+.007*rand());
    const c=base.clone();
    for(const [lx,lz,r,tint] of pools){
      const glow=max(0,1-Math.hypot(x-lx,z-lz)/r);
      if(glow)c.add(color(tint).multiplyScalar(glow*glow*(small?4.7:2.35)));
    }
    colors.push(c.r,c.g,c.b);
  }
  ground.setAttribute('color',new T.Float32BufferAttribute(colors,3));ground.computeVertexNormals();
  const snowMap=snowSurface(small,contacts);
  const street=new T.Mesh(ground,new T.MeshStandardMaterial({map:snowMap,bumpMap:small?null:snowMap,
    bumpScale:.033,vertexColors:true,roughness:.72}));
  street.receiveShadow=true;root.add(street);
  for(const [mat,groups] of parts)for(const [geo,list] of groups){
    const mesh=new T.InstancedMesh(geo,mat,list.length);
    list.forEach(([matrix,tint],i)=>{
      mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,tint.isColor?tint:color(tint));
    });
    mesh.receiveShadow=mat!==luminous && mat!==warm;
    mesh.castShadow=!small && mesh.receiveShadow && geo!==poleGeo && geo!==twigGeo;
    mesh.computeBoundingSphere();root.add(mesh);
  }
  parts.clear();

  // Falling snow runs on the GPU and is bounded by the two facades so that
  // flakes cannot drift through an open window into the kitchen.
  const count=small?3100:quality==='high'?7400:4860;
  const flakes=new Float32Array(count*3);
  for(let i=0;i<count;i++){
    flakes[3*i]=rand()*40-20;
    flakes[3*i+1]=rand()*17;
    flakes[3*i+2]=rand()*18.46-18.76;
  }
  const sky=new T.BufferGeometry();
  sky.setAttribute('position',new T.BufferAttribute(flakes,3));
  const time={value:0};
  const particles=new T.Points(sky,new T.ShaderMaterial({
    uniforms:{time},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time;
      varying float strength;
      void main(){
        float s=fract(position.z*12.071+position.x*5.657);
        vec3 p=position;
        p.y=mod(p.y-time*(.66+s*1.58),17.);
        p.x=mod(p.x+20.+.74*time+.58*sin(.53*time+position.y),40.)-20.;
        p.z+=.19*sin(position.x+.87*time);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((8.+s*24.)/max(-mv.z,.15),1.,7.);
        strength=(.17+.54*s)*smoothstep(.2,1.9,-mv.z)*smoothstep(0.,.20,p.y);
      }`,
    fragmentShader:`
      varying float strength;
      void main(){
        vec2 uv=gl_PointCoord-.5;
        uv.x+=uv.y*.39;
        float a=1.-smoothstep(.06,.5,length(uv*vec2(1.46,1.)));
        gl_FragColor=vec4(.71,.81,1.,a*strength);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  root.add(particles);
  function update(t,state){
    time.value=t;
    const lit=state?.oppositeLit!==false;
    // Keep the light count constant across the blackout to avoid compiling
    // every material again on the exact frame that the player is watching.
    pendant.visible=windowGlow.visible=lit;
    warm.color.setScalar(lit?1:.007);
    wallpaper.color.setScalar(lit?1.77:.007);
    const pulse=.98+.022*sin(t*49);
    roomLight.intensity=lit?pulse*18:0;windowGlow.material.opacity=.17*pulse;
    for(const [i,{halo,bulb}] of lamps.entries()){
      const fault=i===0 && t%18.7>18.35 && sin(t*58)>.14;
      halo.material.opacity=fault?.14:.78;
      if(bulb)bulb.intensity=fault?1:34;
    }
  }
  return {solids,kiosk,update,root};
}
