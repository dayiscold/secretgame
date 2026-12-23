import * as T from 'three';
import {builder} from './winter-flat.js';
import {plaques} from './house-art.js';

const turn=Math.PI/2,ink=0x202126,ivory=0xe7ded0,red=0xab392b,brass=0xc39d59;

// Coordinates in the apartment are relative to its finished floor. Build
// static batches once and give each moving prop a separate local pivot.
export function furnish(root,art,lights){
  const home=new T.Group();
  home.position.y=12;root.add(home);
  const {box,orb,rod,cyl,bend,put,at,shadow,flush}=builder(home,art);
  const wood=[art.oak,0x966041],steel=new T.MeshStandardMaterial({color:0xbfc4c1,metalness:.45,roughness:.31});
  const labels=plaques();
  function prop(name,x=0,y=0,z=0,parent=home){
    const obj=new T.Group();
    obj.name=name;obj.position.set(x,y,z);
    flush(obj);parent.add(obj);
    return obj;
  }

  // The fifth floor has a balcony and a separate bathroom.
  box(1.8,-.091,-.61,2.95,.18,1.3,0x7d7a75);
  box(1.8,.009,-.61,2.88,.021,1.24,0xb7c5d2);
  for(const x of [.38,3.22]){
    box(x,.52,-.62,.054,.92,1.24,0x435f63);
    box(x,1.08,-.62,.074,.061,1.24,0xdddfe1);
    for(let i=0;i<6;i++)box(x,.59,-.13-.21*i,.04,1,.04,ink);
  }
  box(1.8,.52,-1.24,2.89,.91,.048,0x435f63);
  box(1.8,1.05,-1.24,2.92,.053,.08,ink);
  box(1.8,1.09,-1.24,2.93,.042,.084,0xdbe3e7);
  for(let i=0;i<17;i++)box(.38+.1775*i,.54,-1.21,.021,1.06,.023,0x2d3e40);
  flush();

  for(const z of [4.5,6.45]){
    box(2.6,1.35,z,.1,2.7,.999,art.hall);
    box(2.54,.06,z,.03,.12,.957,wood);
  }
  box(2.6,2.42,5.45,.1,.56,1,art.hall);
  for(const z of [4.92,5.98])box(2.6,1.07,z,.17,2.14,.056,ivory);
  box(2.6,2.13,5.45,.18,.072,1.11,ivory);
  box(3.3,.005,5.5,1.3,.01,2.9,art.tile);
  box(3.938,1.35,5.5,.018,2.69,2.9,art.tile);
  for(const z of [4.062,6.938])box(3.3,1.35,z,1.3,2.69,.019,art.tile);
  box(3.3,.018,5.59,.67,.011,.64,[art.cloth,0x618880]);
  // Cast iron bath with a glazed rim, wall taps and gathered shower curtain.
  box(3.3,.23,6.56,1.29,.44,.72,ivory);
  box(3.3,.454,6.56,1.28,.022,.7,0x94a9a7);
  for(const k of [-1,1]){
    box(3.3,.505,6.56+k*.324,1.27,.13,.074,ivory);
    box(3.3+.603*k,.505,6.56,.075,.13,.655,ivory);
    cyl(3.85,.803,6.54+k*.105,.036,.16,steel,.037,0,turn);
  }
  bend([[3.91,.73,6.55],[3.77,.76,6.55],[3.65,.71,6.55]],.018,steel);
  rod(2.64,2.1,6.24,3.94,2.1,6.24,.014,steel);
  for(let j=0;j<10;j++){
    const x=3.375+j*.052,z=6.248+.038*Math.cos(j*2.7);
    cyl(x,1.248,z,.055,1.59,[art.cloth,j%3?0x9abdbb:0x5e9191],.047);
    cyl(x,2.067,z,.008,.087,ivory);
  }
  cyl(3.48,.396,4.39,.116,.779,ivory,.076);
  orb(3.48,.812,4.39,.316,.159,.265,ivory);
  orb(3.48,.939,4.39,.218,.048,.184,0xbacaca);
  bend([[3.48,.87,4.15],[3.48,1.13,4.15],[3.48,1.134,4.345],[3.48,1.09,4.345]],.016,steel);
  box(3.48,1.617,4.104,.616,.894,.054,ivory);
  box(3.48,1.617,4.139,.569,.839,.019,[art.tile,0x829fa8]);
  box(3.48,1.223,4.192,.718,.034,.218,ivory);
  for(let i=0;i<3;i++){
    cyl(3.24+i*.091,1.32,4.2,.038,.16,[0x548576,ivory,0xad6f44][i]);
    cyl(3.24+i*.091,1.42,4.2,.021,.051,0x375050);
  }
  orb(3.31,2.614,5.53,.168,.083,.168,ivory);
  lights.push({x:3.31,y:14.42,z:5.53,color:0xdbf8ff,power:4,room:'bath'});
  flush();

  // Hallway. One hook remains empty until Sergei takes his jacket off.
  box(1.94,1.828,6.895,1.08,.157,.087,wood);
  box(1.94,1.961,6.777,1.1,.051,.337,wood);
  box(1.94,.317,6.768,1.08,.035,.329,wood);
  for(const k of [-1,1]){
    box(1.94+.49*k,.153,6.77,.041,.309,.32,wood);
    orb(1.86+k*.084,.068,6.721,.078,.062,.157,ink);
    cyl(1.86+k*.084,.15,6.792,.074,.21,0x49332b);
  }
  for(const x of [1.57,1.88,2.21])
    bend([[x,1.857,6.86],[x,1.807,6.727],[x,1.87,6.694]],.012,brass,8);
  box(-.011,.008,6.499,.909,.014,.565,[art.cloth,0x65443a]);
  for(let i=0;i<9;i++)box(.358-i*.093,.016,6.499,.023,.004,.559,0x32271f);
  box(.658,1.34,6.927,.08,.102,.049,brass);
  box(.377,1.34,6.943,.225,.063,.029,brass);
  box(-.55,.776,4.306,.254,.008,.268,0xcac0a6,.073);
  for(let j=0;j<13;j++)box(-.55,.781,4.191+j*.016,.223,.001,j?.004:.013,0x726557,.073);
  flush();
  const blue=[art.cloth,0x2f4555];
  cyl(0,-.416,0,.209,.762,blue,.153);
  orb(0,-.06,0,.238,.116,.126,blue);
  for(const k of [-1,1]){
    bend([[k*.162,-.05,0],[k*.224,-.327,-.02],[k*.185,-.72,-.129]],.073,blue);
    box(k*.081,-.559,-.174,.115,.028,.022,ink,0,k*.22);
    rod(k*.123,-.042,-.13,0,-.256,-.174,.027,ink);
  }
  for(let i=0;i<5;i++)orb(0,-.315-i*.096,-.189,.012,.012,.012,brass);
  const coat=prop('Куртка',1.88,1.8,6.796);
  box(.082,-.539,-.178,.062,.062,.004,0xe68c88,0,.31);
  const receipt=prop('Квитанция',0,0,0,coat);
  put(new T.TorusGeometry(.026,.003,6,18),0,0,0,1,1,1,steel,0,0,turn);
  for(let j=-1;j<=1;j++)at(0,.004*j,0,j*.63,()=>{
    cyl(0,0,0,.014,.004,j?brass:0x2084ec);
    box(0,0,.05,.009,.004,.079,steel);
    for(let i=0;i<3;i++)box(.006,0,.069+i*.009,.011,.004,.006,steel);
  });
  const keys=prop('Связка ключей',-.553,.789,4.271);
  for(let i=0;i<13;i++)put(new T.TorusGeometry(.014,.0038,6,10),.416+i*.02,1.34-.066*Math.sin(i*Math.PI/12),6.898,1,1,1,steel,0,0,i%2?turn:0);
  const chain=prop('Цепочка');

  // Tape deck in the gap between the books and the porcelain collection.
  box(2.43,1.312,3.424,.512,.252,.161,ink);
  box(2.43,1.314,3.338,.502,.216,.019,0x90897e);
  box(2.43,1.312,3.326,.154,.094,.012,0x181717);
  for(const x of [2.26,2.6]){
    cyl(x,1.309,3.32,.074,.023,ink,.073,turn);
    for(let i=-5;i<=5;i++)box(x,1.31+i*.012,3.305,.131-.003*i*i,.004,.009,0x534e49);
  }
  for(let i=0;i<6;i++)box(2.342+i*.035,1.244,3.319,.031,.023,.042,i===5?red:ivory);
  for(const x of [2.221,2.639])box(x,1.478,3.44,.023,.104,.028,ink);
  box(2.43,1.526,3.44,.436,.02,.026,ink);
  labels.sign(2.43,1.386,3.321,.174,.031,Math.PI,'СТЕРЕО  202','#392c23','#e9dcb6');
  at(3.184,.753,1.398,.29,()=>{
    box(0,0,0,.068,.025,.201,ink);
    for(let j=0;j<8;j++)for(let k=-1;k<=1;k++)
      box(k*.018,.015,-.078+j*.021,.011,.006,.011,j===0?red:ivory);
  });
  flush();
  box(2.43,1.31,3.317,.124,.068,.009,0xc89b66);
  for(const x of [2.401,2.459]){
    cyl(x,1.31,3.309,.019,.008,ink,.019,turn);
    cyl(x,1.31,3.304,.01,.006,ivory,.01,turn);
  }
  const cassette=prop('МК-60');
  const led=new T.MeshBasicMaterial({color:0xf32612});
  orb(2.528,1.398,3.32,.009,.009,.008,led);
  const record=prop('Запись');
  for(const k of [-1,1]){
    for(const z of [-.166,.166])box(k*.166,.229,z,.037,.459,.037,wood);
    box(k*.166,.696,.166,.037,.484,.038,wood);
    rod(k*.166,.202,.164,k*.166,.202,-.164,.013,wood);
  }
  box(0,.464,0,.428,.059,.428,wood);
  for(const y of [.767,.9])box(0,y,.166,.363,.078,.03,wood);
  shadow(0,0,0,.64,.59);
  const chair=prop('Стул');

  // Kitchen props move between the sink, the hob and the table.
  cyl(0,.095,0,.135,.185,0x3e7980,.148);
  cyl(0,.19,0,.151,.012,ivory);
  cyl(0,.197,0,.141,.005,0x213934);
  for(const k of [-1,1])bend([[0,.128,.139*k],[0,.14,.196*k],[.065,.14,.194*k],[.065,.128,.13*k]],.013,ink);
  const pot=prop('Кастрюля');
  cyl(0,.2,0,.139,.003,0x929681);
  const broth=prop('Вода в кастрюле',0,0,0,pot);
  cyl(-3.605,1.083,1.25,.007,.176,0x9dbbd1);
  const water=prop('Вода');
  function dumplings(x,y,z){
    for(let j=0;j<10;j++){
      const a=j*2.4,r=.032*Math.sqrt(j);
      orb(x+r*Math.sin(a),y+.008*Math.cos(j),z+r*Math.cos(a),.037,.021,.024,0xf1d89c,a,.29);
    }
  }
  dumplings(0,.204,0);
  const boiling=prop('Пельмени',0,0,0,pot);
  cyl(-1.131,.808,.942,.112,.049,ivory,.16);
  cyl(-1.131,.834,.942,.143,.005,0x35608a);
  cyl(-1.131,.838,.942,.138,.005,ivory);
  dumplings(-1.131,.864,.942);
  rod(-.93,.791,.837,-.93,.791,1.02,.007,steel);
  for(let i=-1;i<=1;i++)rod(-.93,.791,.85,-.93+i*.009,.791,.797,.003,steel);
  const dinner=prop('Ужин');
  box(-1.108,.918,.559,.29,.269,.216,0x917152);
  for(let k of [-1,1])bend([[-1.2,1.05,.559+k*.082],[-1.105,1.163,.559+k*.082],[-1.012,1.05,.559+k*.082]],.009,0x674428);
  const bag=prop('Пакет');
  box(-.789,.919,.659,.102,.266,.108,ivory);
  box(-.789,.948,.659,.105,.104,.111,0x2e789e);
  cyl(-.789,1.067,.659,.028,.026,red);
  const milk=prop('Молоко');
  box(-.819,.826,.974,.24,.082,.177,0xab4436,-.13);
  const pack=prop('Упаковка');
  orb(-3.216,.198,1.314,.156,.208,.164,0x283335);
  cyl(-3.216,.4,1.314,.034,.066,ink,.068);
  shadow(-3.216,0,1.314,.49,.5);
  const garbage=prop('Мусор');
  labels.bake(home);

  // Physical traces discovered on the second visit.
  cyl(-1.112,.84,.931,.043,.115,0x3f8689,.058);
  cyl(-1.112,.898,.931,.052,.004,0x4c2816);
  bend([[-1.068,.875,.931],[-1.026,.851,.931],[-1.069,.813,.931]],.008,0x3f8689);
  rod(-1.112,.895,.931,-1.035,1.002,.95,.006,steel);
  rod(-1.051,.98,.947,-.998,1.054,.959,.019,red);
  orb(-1.165,.888,1.24,.031,.006,.014,0xe7bc32);
  const wet=new T.MeshStandardMaterial({color:0x2e261f,transparent:true,opacity:.61,roughness:.06,depthWrite:false});
  for(let i=0;i<6;i++)at(-.049-.434*i,.023,6.49-.196*i+.091*(i%2),1.08+.58*i/6,()=>{
    orb(0,0,.092,.049,.004,.043,wet);
    orb(0,0,-.055,.061,.005,.089,wet);
  });
  rod(-2.659,.131,6.25,-2.628,.131,6.191,.006,ivory);
  rod(-2.628,.131,6.191,-2.621,.131,6.176,.006,0xc27a3c);
  const traces=prop('Следы');

  box(0,0,0,.055,.024,.123,0x293049);
  box(0,.012,0,.049,.005,.109,0x9799a5);
  const lcd=new T.MeshBasicMaterial({color:0x90d474});
  box(0,.016,-.022,.042,.004,.049,lcd);
  for(let i=0;i<4;i++)for(let j=-1;j<=1;j++)
    box(j*.014,.017,.013+i*.011,.012,.006,.008,ink);
  const phone=prop('Мобильный',0,0,0,root);

  // A single outline plays both appearances. A backlight inside the
  // kitchen keeps the outline distinct even if the hall circuit is off.
  const dark=new T.MeshBasicMaterial({color:0x090d14});
  orb(0,1.647,0,.13,.177,.138,dark);
  orb(0,1.217,0,.239,.36,.15,dark);
  cyl(0,1,0,.238,.531,dark,.218);
  for(const k of [-1,1]){
    rod(.203*k,1.382,0,.266*k,.747,.08,.068,dark);
    rod(.102*k,.8,0,.139*k,.061,0,.086,dark);
  }
  const silhouette=prop('Второй',0,0,0,root);
  const backlight={x:-2,y:13.6,z:1.04,power:0,color:0xffbc68,room:'home'};
  const rescue={x:-6,y:1.52,z:-.43,power:0,color:0xffbc65,room:'yard'};
  lights.push(backlight,rescue);
  const beam=new T.MeshBasicMaterial({color:0xffe6a3});
  for(const k of [-1,1]){
    box(-12.427,.687,-3.36+k*.596,.02,.165,.387,beam);
    box(-8.074,.687,-3.36+k*.596,.02,.166,.388,led);
  }
  const headlights=prop('Фары',0,0,0,root);
  box(-6,1.665,.018,1.548,1.571,.012,beam);
  box(-6,2.06,0,1.58,.058,.045,0x806956);
  box(-5.83,1.665,0,.074,1.584,.045,0x806956);
  const window=prop('Окно первого этажа',0,0,0,root);
  bend([[1.46,4.701,7.53],[1.365,4.423,7.578],[1.394,4.218,7.693]],.011,red);
  rod(1.394,4.218,7.693,1.398,4.201,7.711,.007,brass);
  const wire=prop('Оборванный провод',0,0,0,root);

  return (time,s)=>{
    const {stage,flags:f}=s;
    home.visible=s.player.y>9||s.player.z<0;
    coat.visible=!!f.coat;receipt.visible=!f.invoice;keys.visible=!!f.keys;
    chain.visible=!!f.chain;
    cassette.visible=!f.tape;
    record.visible=stage==='stop'||(f.changed&&!f.threat&&['secure','trail','bath','cups','frame','wrongChannel','call','rewind'].includes(stage));
    if(f.chair)chair.position.set(.366,0,6.65);
    else chair.position.set(2.34,0,2.95);
    chair.rotation.y=f.chair?0:-.16;
    bag.visible=stage==='bags'&&s.busy||stage==='fridge';
    milk.visible=stage==='fridge';
    pack.visible=!!f.bag&&!f.boil&&!f.meal&&!f.dishes&&stage!=='dishes';
    pot.visible=!f.meal&&!f.dishes&&stage!=='dishes';
    if(f.pot)pot.position.set(-3.508,.967,2.611);
    else pot.position.set(-3.605,.905,1.25);
    boiling.visible=!!f.boil;water.visible=stage==='water'&&s.busy;
    broth.visible=!!f.pot||stage==='pan'||water.visible;
    dinner.visible=!!f.meal;garbage.visible=!f.bin&&!f.outside;
    traces.visible=!!f.changed;
    phone.visible=!!s.phoneAt;
    if(s.phoneAt){
      const {x,y,z}=s.phoneAt;
      // The route tracks the continuous slope. Set the phone down on the
      // actual tread so that it cannot disappear inside the next riser.
      if(z>=9 && z<12){
        const step=9+(Math.floor((z-9)/.3)+.5)*.3;
        phone.position.set(x,y-.043+Math.sign(x)*(step-z)*.5,step);
      }else phone.position.set(x,y-.04+(z<0&&y<1?.095:0),z);
      lcd.color.setHex(s.alarmAt?0x90d474:0x39402e);
    }
    wire.visible=!!f.outside;
    silhouette.visible=!!(f.shadow||f.figure);
    if(f.shadow)silhouette.position.set(-5.64,.08,-12.1);
    else silhouette.position.set(-2.2+.06*Math.sin(time),12,.19);
    backlight.power=f.figure?19+Math.sin(17*time):0;
    window.visible=stage==='yard'&&!f.anton;
    headlights.visible=stage==='yard'&&!!f.anton;
    rescue.x=f.anton?-12.8:-6;
    rescue.y=f.anton?.8:1.52;
    rescue.z=f.anton?-3.36:-.43;
    rescue.power=window.visible?12:headlights.visible?(time%1.3<.4?24:5):0;
  };
}
