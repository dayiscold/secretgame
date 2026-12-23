import * as T from 'three';
import {builder} from './winter-flat.js';
import {buildingMaterials,plaques} from './house-art.js';

const PI=Math.PI, turn=PI/2;
const cream=0xc5c1a8,base=0x28413b,black=0x241e1a,metal=0xa49775,wood=0x723824;
const colors=[0x498078,0x597c73,0x5c7764,0x467671,0x477672];

// The floor levels are shared by both flights. No slabs run across the stair
// void. Landing walls are split where the storeroom and both apartments open.
export function stairwell(root,art,lights){
  const m=buildingMaterials(),{at,box,cyl,card,rod,orb,shadow,bend,flush}=builder(root,art);
  const panel=plaques(),doors=[];
  const iron=[m.steel,black],brass=[m.steel,metal],snow=[m.paint,cream];
  const concrete=[m.slab,0xaba498];
  const lit=new T.MeshBasicMaterial({color:0xffe6aa});
  const amber=new T.MeshBasicMaterial({color:0xffad45});
  function leaf(id,x,y,z,yaw,w,tint,angle,label){
    const hinge=new T.Group(),face=plaques();
    root.add(hinge);hinge.position.set(x,y,z);
    box(w/2,1.05,0,w,2.1,.07,[m.leather,tint]);
    for(const k of [-1,1]){
      for(const u of [.035,w-.035])box(u,1.05,.044*k,.045,2.1,.019,iron);
      for(const h of [.035,2.065])box(w/2,h,.043*k,w-.06,.049,.016,iron);
      box(w-.134,.986,.051*k,.082,.226,.025,brass);
      rod(w-.134,1.032,.049*k,w-.134,1.032,.119*k,.019,brass);
      rod(w-.134,1.032,.119*k,w-.253,1.032,.119*k,.017,brass);
      cyl(w-.134,.94,k*.065,.012,.022,iron,.012,turn);
      if(id!=='exit')cyl(w/2,1.56,.045*k,.019,.016,brass,.019,turn);
      if(k===-1 && id==='flat'){
        for(let i=0;i<2;i++)box(w-.108,.55+i*.88,-.055,.128,.059,.044,brass);
        rod(w-.079,1.43,-.091,w-.205,1.43,-.091,.017,brass);
      }
    }
    if(label)face.sign(w/2,1.82,.047,id==='store'?.7:.21,.128,0,label);
    if(id==='exit')face.sign(w/2,1.65,-.047,.72,.24,PI,['БЕРЕГИ ТЕПЛО','ЗАКРОЙ ДВЕРЬ'],'#9e9b81','#141510');
    flush(hinge);face.bake(hinge);doors.push({id,hinge,yaw,angle,a:0});
  }
  leaf('flat',-.58,12,7,0,1.15,0x723d2a,-turn,'20');
  leaf('dwelling',-.58,6,7,0,1.15,0x44332e,-turn,'12');
  leaf('store',-1.75,6,7.5,-turn,1,0x38625c,-turn,'КЛАДОВАЯ');
  leaf('bath',2.6,12,4.95,-turn,.99,0xb4b193,turn);
  leaf('exit',.75,0,.027,PI,1.5,0x254437,-turn,null);

  function lamp(y,z){
    cyl(0,y+.045,z,.215,.082,iron);
    cyl(0,y-.023,z,.173,.084,lit);
    for(let i=-2;i<=2;i++)box(i*.07,y-.067,z,.011,.014,.235,iron);
    lights.push({x:0,y:y-.2,z,power:9.1,color:0xffc777,room:'stair'});
  }
  function otherDoor(x,y,z,rot,no){
    at(x,y,z,rot,()=>{
      box(0,1.07,0,1.12,2.14,.074,iron);
      box(0,1.04,.045,.984,2.08,.044,[m.leather,[0x614338,0x47392e,0x724b41,0x4f4546][no%4]]);
      for(const k of [-1,1])box(k*.456,1.04,.076,.022,2.03,.024,brass);
      box(.36,.963,.084,.093,.209,.035,brass);
      rod(.36,.983,.116,.235,.983,.14,.018,brass);
      cyl(0,1.534,.076,.022,.021,brass,.022,turn);
      box(-.637,1.292,.036,.064,.125,.043,black);
      orb(-.637,1.289,.068,.018,.018,.014,cream);
      box(0,.01,.329,.84,.019,.445,[art.cloth,0x6d462e]);
      shadow(0,0,.152,1.64,.72);
    });
    panel.sign(x+Math.sin(rot)*.079,y+1.794,z+Math.cos(rot)*.079,.176,.105,rot,no);
  }

  for(let i=0;i<5;i++){
    const y=i*3,green=[m.paint,colors[i]];
    box(0,y-.08,8,3.54,.16,2,concrete);
    lamp(y+2.626,8.12);
    if(i===4)box(0,14.85,10.31,3.68,.22,6.94,snow);
    if(i===1||i===3){
      box(0,y+1.5,6.94,3.51,3,.12,snow);
      box(0,y+.699,7.011,3.51,1.398,.024,green);
      otherDoor(0,y,7.032,0,i*4+4);
    }else if(i>0){
      for(const k of [-1,1]){
        box(k*1.204,y+1.5,7.023,1.091,3,.079,snow);
        box(k*1.204,y+.71,7.067,1.091,1.42,.022,green);
        box(k*.595,y+1.065,7.081,.061,2.13,.061,wood);
      }
      box(0,y+2.58,7.013,1.35,.86,.152,snow);
    }
    for(const k of [-1,1]){
      const x=1.75*k;
      const segment=(z,d)=>{
        box(x+k*.07,y+1.5,z,.14,3,d,snow);
        box(x-.018*k,y+.72,z,.045,1.442,d,green);
        for(const h of [.071,1.44])box(x-.042*k,y+h,z,.029,h>1?.022:.135,d,base);
      };
      if(k<0 && i===2){
        segment(7.25,.5);segment(8.75,.5);
        box(-1.82,8.58,8,.14,.847,1.06,snow);
      }else{
        segment(8,2);
        if(k===1 && i===1){
          box(1.63,y+1.29,8,.162,1.07,1.08,iron);
          for(let j=0;j<3;j++){
            box(1.532,y+1.41,7.72+j*.28,.062,.254,.215,0x665c4d);
            box(1.496,y+1.404,7.72+j*.28,.014,.074,.119,black);
            for(let f=-1;f<=1;f++)cyl(1.478,y+1.071,7.72+j*.28+f*.079,.032,.063,cream,.033,0,turn);
          }
          panel.sign(1.533,y+1.729,8,.49,.103,-turn,'ЩЭ  220 В','#efd182','#3b2b26');
          for(const d of [-.35,-.18,.27])rod(1.672,y+1.8,8+d,1.672,y+2.85,8+d,.014,black);
        }else otherDoor(x-k*.053,y,8,-turn*k,i*4+(k<0?1:3));
      }
      box(x+k*.07,y+1.5,11.3,.14,3,4.6,snow);
      rod(k*1.637,y,13.43,k*1.637,y+3,13.43,.037,0x916345);
      for(const h of [.26,1.11,2.24])cyl(k*1.637,y+h,13.43,.048,.095,iron);
    }
    panel.sign(-1.067,y+1.84,7.091,.42,.49,0,String(i+1),'#234c61','#dde0ca');
    panel.sign(1.07,y+1.54,7.09,.73,.182,0,i?'ВЫХОД  ↓':'ВЫХОД  ↑','#234929','#f2e7c2');
    if(i===4){
      for(let j=0;j<11;j++)box(.077+j*.151,y+.47,9,.028,.94,.03,iron);
      box(.86,y+.95,9,1.72,.076,.075,wood);
      for(const x of [.67,1.37]){
        const tor=new T.TorusGeometry(.298,.024,7,28);
        const b=builder(root,art);
        b.put(tor,x,12.329,9.12,1,1,1,black);b.flush();
        for(let j=0;j<18;j++)rod(x,12.329,9.12,x+.28*Math.sin(j*PI/9),12.329+.28*Math.cos(j*PI/9),9.12,.003,brass);
        rod(x,12.329,9.12,.926,12.59,9.12,.018,0xa44f32);
        rod(x,12.329,9.12,1.05,12.298,9.12,.022,0xa44f32);
      }
      rod(.99,12.31,9.12,.858,12.817,9.12,.022,iron);
      box(.856,12.817,9.12,.215,.064,.083,black);
      rod(1.38,12.33,9.12,1.376,12.937,9.12,.021,brass);
      box(1.376,12.943,9.12,.051,.041,.33,iron);
    }
    if(i===0){
      box(-.89,1.395,9.058,1.738,2.79,.124,green);
      box(-.889,1,8.986,1.22,2,.08,base);
      panel.sign(-.887,1.476,8.934,.52,.163,PI,'ПОДВАЛ','#e0d9b8','#211e17');
    }
    // Rear glazing at every half landing.
    box(0,y+1.5,13.683,3.63,3,.16,snow);
    if(i===4)continue;
    box(0,y+1.411,12.8,3.5,.178,1.60,concrete);
    box(0,y+2.135,13.591,3.5,1.27,.048,green);
    for(const k of [-1,1]){
      box(k*1.722,y+2.231,12.8,.062,1.462,1.6,green);
      panel.sign(k*1.676,y+3.006,12.78,.692,.244,-k*turn,(i+1)+'  ↓   ↑  '+(i+2),'#e1ddc2','#163c39');
      const tilt=-Math.atan(k*.5);
      const mid=y+(k>0?.75:2.25);
      for(let j=0;j<10;j++){
        const z=9+(j+.5)*.30,h=mid+k*(z-10.5)*.5;
        box(k*.88,h-.12,z,1.733,.24,.307,concrete);
        box(k*.88,h-.01,z-.14*k,1.72,.024,.027,0x59554a);
        box(k*.071,h+.47,z,.027,.94,.027,iron);
      }
      box(k*.89,mid-.225,10.5,1.705,.117,3.36,concrete,0,0,tilt);
      box(k*1.723,mid+.727,10.5,.061,1.449,3.36,green,0,0,tilt);
      box(k*1.682,mid+.054,10.5,.037,.13,3.36,base,0,0,tilt);
      for(const h of [.18,.87,.954])box(k*.071,mid+h,10.5,h>.9?.082:.04,.05,3.39,h>.9?wood:iron,0,0,tilt);
    }
    lamp(y+4.108,12.737);
    // Cold spill from the landing windows when the common circuit fails.
    lights.push({x:0,y:y+3.45,z:13.12,power:1.55,color:0x9ebdff,room:'window'});
    box(0,y+3.607,13.515,2.14,1.784,.16,[m.paint,0x938872]);
    for(const x of [-.669,0,.669])for(const dy of [3.32,4.12])
      card(x,y+dy,13.427,.61,dy<4?1.034:.454,m.frost,PI);
    box(0,y+2.68,13.392,2.29,.072,.399,snow);
    for(let j=-6;j<=6;j++)box(j*.1,y+1.956,13.42,.08,.54,.212,snow);
    for(const h of [1.764,2.12])rod(-1.63,y+h,13.432,1.63,y+h,13.432,.031,0x867869);
  }
  // Mail boxes, conduit and draught lobby.
  box(0,-.076,3.5,2.72,.151,7,concrete);
  box(0,2.84,3.5,2.72,.3,7,snow);
  lamp(2.55,1.33);lamp(2.55,5.28);
  for(const k of [-1,1]){
    box(k*1.432,1.4,3.5,.164,2.8,7,snow);
    box(k*1.34,.72,3.5,.036,1.44,7,[m.paint,colors[0]]);
    box(k*1.31,.069,3.5,.034,.138,7,base);
    box(k*1.555,1.43,7.029,.412,2.86,.129,snow);
    box(k*1.053,1.107,.203,.607,2.22,.415,[m.paint,colors[0]]);
    rod(k*1.242,0,6.57,k*1.242,2.684,6.57,.035,brass);
    rod(k*.216,2.65,0,k*.216,2.65,7,.012,iron);
  }
  for(let i=0;i<20;i++){
    const z=2.1+i%5*.396,y=.817+Math.floor(i/5)*.261;
    box(1.274,y,z,.141,.257,.39,iron);
    box(1.195,y,z,.025,.246,.382,i%2?0x635e46:0x5a5c46);
    box(1.18,y+.068,z,.018,.022,.228,black);
    panel.sign(1.175,y-.04,z,.093,.057,-turn,i+1,'#e1dcb8','#353128');
    if(i===11||i===3)box(1.165,y+.09,z,.012,.103,.188,cream,0,0,.282);
  }
  panel.sign(-1.321,1.57,3.22,.882,1.067,turn,['ЖЭК № 4','УВАЖАЕМЫЕ ЖИЛЬЦЫ','28 ДЕКАБРЯ','С 8 ДО 17 ЧАСОВ','ОТКЛЮЧЕНИЕ ВОДЫ','АДМИНИСТРАЦИЯ'],'#c5b790','#352f26','Courier New');
  box(.864,1.239,.451,.212,.231,.107,iron);
  box(.864,1.248,.511,.098,.082,.021,amber);
  panel.sign(.927,1.51,.425,.353,.128,0,'ВЫХОД','#265535','#e3dfbc');
  box(0,2.45,.223,2.71,.542,.452,snow);
  // Dark utility closet off the third floor.
  box(-3.75,5.92,8.5,4,.16,3,concrete);
  box(-3.75,8.78,8.5,4,.12,3,snow);
  for(const z of [7.05,9.95])box(-3.75,7.4,z,4,2.8,.11,[m.paint,colors[2]]);
  box(-5.77,7.4,8.5,.135,2.8,3,[m.paint,colors[2]]);
  box(-1.822,7.365,9.5,.135,2.73,1,snow);
  for(let i=0;i<4;i++){
    const y=6.294+i*.462;
    box(-4.52,y,9.63,2.25,.055,.52,wood);
    for(let j=0;j<5;j++)cyl(-5.32+j*.402,y+.144,9.63,.127,.234,[0x895d4b,0x434844,0x675a32][j%3]);
  }
  box(-3.673,7.26,9.479,.38,.064,.301,0xab9d67,.14);
  for(const k of [-1,1])box(-4.986,7,8+k*.35,.044,1.953,.617,wood);
  rod(-5.59,7.997,7.117,-5.59,7.997,9.458,.026,brass);
  for(let j=0;j<9;j++)if(j!==3)box(-5.083,7.018,7.257+j*.226,.049,1.824,.229,[art.cloth,j%2?0x776a57:0x5d5c56],.184);
  lights.push({x:-3.24,y:8.28,z:8.395,power:3.46,color:0xc2dcde,room:'store'});
  flush();panel.bake(root);

  const cover=new T.Group(),torch=new T.Group();root.add(cover,torch);
  cover.position.set(1.486,4.29,7.49);
  box(0,0,.513,.05,1.072,1.029,[m.paint,0x687372]);
  box(-.043,0,.94,.055,.16,.062,brass);
  flush(cover);
  cyl(1.317,3.089,7.831,.05,.38,black,.05,turn);
  cyl(1.317,3.089,8.039,.082,.092,brass,.048,turn);
  cyl(1.317,3.089,8.094,.068,.024,new T.MeshBasicMaterial({color:0xffe6aa}),.067,turn);
  flush(torch);
  const spill={x:1.22,y:3.26,z:8.39,power:0,color:0xffcc88,room:'torch'};
  lights.push(spill);
  let previous;
  return (time,s)=>{
    const dt=time-previous;
    previous=time;
    const powered=s.power!==false;
    lit.color.setHex(powered?0xffe6aa:0x18202d);
    cover.rotation.y=powered&&!s.flags.panel?0:-1.71;
    torch.visible=!powered&&!s.flags.panel&&!!s.flags.outside;
    spill.power=torch.visible?1.18:0;
    for(const d of doors){
      const target=s.doors[d.id]?1:0;
      const step=dt>=0?dt*(s.hunt?8:5):1;
      d.a+=T.MathUtils.clamp(target-d.a,-step,step);
      d.hinge.rotation.y=d.yaw+d.a*d.angle;
    }
  };
}
