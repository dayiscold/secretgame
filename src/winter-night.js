import {gate,stations,blocks,passable} from './winter-district-plan.js';
import {directions} from './winter-path.js';
import {createDevice} from './winter-devices.js';
import {createStalker} from './winter-stalker.js';

// Each clue answers the previous question and gives a reason to go on.
// Field actions keep the player in the street. Only sheltered devices stop pursuit.
export const chapters=['Обрыв','Чужая смена','Голос в эфире','Последний рейс'];
export const trail=[
  [0,'Возьмите линию на почте','Валя закрыла ставни. «Саша, у него ключ от моей двери. Уходи через заднюю! На почте осталась прямая линия до дежурного».','Он не побежал за мной. Он поднял трубку в киоске.'],
  [0,'Верните питание узлу связи','Вместо гудков я услышал мамин голос. «Диспетчерская. Кто вызывает?» Потом погас целый квартал. От почты шёл кабель к ТП № 6.','Шесть лет я ходил по этой улице из школы. Без света не узнал ни одного двора.'],
  [0,'Поймайте волну автопарка','В щитке висела записка электрика. «При аварии переходить на резервную частоту автобазы». Настроиться можно было на радиоузле.','На снегу показались следы тех же широких сапог. Кто-то уже шёл к радиоузлу.'],
  [0,'Примите сообщение у медпункта','В эфир прорвалась фельдшер. «Кто вызывал помощь на Лесную? Подойдите к медпункту, мне надо кое-что вам показать».','У перекрёстка прошла скорая. Мигалка работала, сирена молчала.','read'],
  [1,'Найдите обход на школьном плане','«На вызовы ходит мужик с удостоверением ЖЭКа. Он спрашивал, где работает твоя мать». Путь к автобазе перекрыли. Во дворе школы висел план эвакуации.','Кто-то убрал с дороги все таблички, кроме одной. Стрелка вела обратно к дому.'],
  [1,'Восстановите запись диспетчера','К автопарку можно было выйти со стороны школьного стадиона. Мама записывала все переговоры на кассеты. Я знал, где лежат дубликаты.','За гаражами дважды щёлкнул замок. Так закрывали ворота на ночь.'],
  [1,'Откройте шкаф с путевыми листами','На плёнке водитель третьей машины просил заменить радиостанцию. Он говорил голосом человека, который стоял за моей дверью.','«Вы нас топите». Я всё ещё слышал эти три слова.'],
  [1,'Перехватите чужой вызов','Третью машину списали в июле. Из бокса пропала только рация. Техник обвёл на схеме частоту ретранслятора.','Он слышал всё, что я говорил в эфире. И мог ответить вместо меня.'],
  [2,'Включите красные огни переезда','«Заберу диспетчера на переезде. Машина номер три». Мама согласилась. Нужно закрыть переезд до того, как она туда дойдёт.','По ту сторону путей мелькнули фары. Машина шла без габаритов.'],
  [2,'Соединитесь с дежурным котельной','Красный загорелся. По рации кричали сразу двое. Я вспомнил про отдельную линию котельной, не связанную с автопарком.','Запахло угольным дымом. В первый раз за вечер я подумал, как сильно замёрз.'],
  [2,'Заберите пакет у чёрного входа','Кочегар узнал меня. «Мать у продавщицы в сельпо. Я велел им не открывать никому. Она оставила тебе пакет».','Дверь магазина была закрыта. В витрине кто-то шевельнул занавеску.','read'],
  [2,'Найдите выход из убежища','В пакете был мамин шарф и обрывок схемы. «Ушли в убежище. Вход завален. Ищи второй выход по плану».','Я повязал её шарф. Он всё ещё пах духами.'],
  [3,'Запитайте аварийный выход','Второй лаз был за насосной. Через вентиляцию я услышал стук. Два коротких и один длинный. Мы с мамой так стучали домой без ключей.','Шум насосов мог заглушить шаги. И мои, и его.'],
  [3,'Снимите замок с ворот','Мама выбралась через люк. «В семнадцатом гараже стоит сменный автобус. Отведи его от меня, встретимся на станции». Я взял связку ключей.','Из-за забора донёсся знакомый скрежет. Заводился старый дизель.'],
  [3,'Передайте сигнал водителю','Водитель тронулся без фар. «На станции подай мне знак. Я подберу тебя у столба. Не вздумай садиться в белый фургон».','Из темноты вынырнули две пары фар. Единственный способ узнать наш автобус — условный сигнал.','signal']
].map(([chapter,task,story,echo,action],i)=>({...stations[i],chapter,task,story,echo,action}));
export const clues=[
  'Под дворником зажата квитанция ЖЭКа на имя Нины Павловны. На обороте — номер её квартиры.',
  'В кабине осталась фотография нашего дома. Красной ручкой обведены окна кухни.',
  'В бардачке лежит корешок пропуска с фамилией водителя. Теперь у меня есть его имя.'
];
export const vans=blocks.filter(b=>b.kind==='van');
export const reach=2.4;
export const snowPace={walk:1.65,run:3.8,burst:5,recovery:32};
const separation=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const clamp=v=>Math.max(0,Math.min(1,v));
export function validDistrict(c){
  return Number.isInteger(c.index)&&c.index>=0&&c.index<trail.length &&
    Number.isFinite(c.x)&&Number.isFinite(c.z)&&passable(c.x,c.z)&&
    Array.isArray(c.evidence)&&c.evidence.length<=3&&new Set(c.evidence).size===c.evidence.length &&
    c.evidence.every(v=>Number.isInteger(v)&&!!vans[v]) &&
    Number.isFinite(c.effort)&&c.effort>=0&&c.effort<=1;
}

export function startNight(s,{cue,tell,mark,caught,phase},checkpoint){
  phase('district');
  s.torch=false;s.tv=false;s.kettle=false;s.lights=false;s.chase=false;s.alarm=0;
  const p=s.player;
  Object.assign(p,{x:checkpoint?.x??gate.x,z:checkpoint?.z??gate.z,y:0,pitch:-.08});
  s.effort=checkpoint?.effort??1;
  const d=s.district={index:checkpoint?.index??0,evidence:checkpoint?.evidence.slice()??[],
    elapsed:0,map:false,device:null,open:false,resting:s.effort<.2,signal:0};
  let mission,guide,echo,step=0,stalker,challenge,noise=0,actionTime=0;
  function save(){
    mark('district',{index:d.index,evidence:d.evidence.slice(),x:p.x,z:p.z,effort:s.effort});
  }
  function navigate(){
    const route=guide({x:p.x,z:p.z});
    d.route=route;d.distance=separation(p,mission);
    d.waypoint=route.slice(1).find(n=>separation(n,p)>1.25)??mission;
    if(d.distance<reach)d.waypoint=mission;
  }
  function load(first){
    mission=trail[d.index];d.target=mission.id;
    d.elapsed=0;d.signal=0;d.open=false;d.device=challenge=null;
    guide=directions(mission);navigate();echo=false;actionTime=0;
    if(first)p.yaw=Math.atan2(p.x-d.waypoint.x,p.z-d.waypoint.z);
    const intro=d.index===3 && s.called?'«Нину нашли живой. Хорошо, что ты позвонил». ':''; 
    tell(intro+mission.story,11);
    if(!first || !checkpoint)save();
  }
  load(true);stalker=createStalker(s,cue);
  function finish(){
    s.chase=false;s.alarm=0;
    d.device=null;d.open=false;s.torch=false;
    if(d.index===trail.length-1){
      s.text='';s.pace=0;phase('ride');cue('diesel');return;
    }
    cue('radio');
    d.index++;load(false);
  }
  function nearby(){
    if(d.evidence.length>=3)return -1;
    return vans.findIndex((v,i)=>!d.evidence.includes(i)&&Math.max(0,Math.abs(p.x-v.x)-v.w/2)**2+
      Math.max(0,Math.abs(p.z-v.z)-v.d/2)**2<2.2**2);
  }
  function target(){
    if(d.map)return {id:'fold',label:'Свернуть карту'};
    if(d.open)return {id:'close',label:'Отойти'};
    if(separation(p,mission)<reach){
      if(mission.action==='signal')return d.signal?null:{id:'signal',label:'Подать световой сигнал'};
      return {id:mission.id,label:mission.action?'Осмотреть':'Работать с устройством'};
    }
    if(nearby()>=0)return {id:'clue',label:'Осмотреть кабину'};
    return null;
  }
  function use(){
    const key=target()?.id;
    if(!key)return;
    if(key==='fold'){d.map=false;return;}
    if(key==='close'){d.open=false;return;}
    if(key==='clue'){
      const i=nearby();
      tell(clues[d.evidence.length],7);d.evidence.push(i);cue('creak',p);
      noise=1;save();return;
    }
    if(key==='signal'){
      if(!d.signal){d.signal=1;actionTime=0;s.torch=false;cue('switch');}
      return;
    }
    if(mission.action==='read'){finish();return;}
    const variant=trail.slice(0,d.index).filter(t=>t.device===mission.device&&!t.action).length;
    challenge??=createDevice(mission.device,variant);
    d.open=true;d.device=challenge;cue('switch');s.text='';s.pace=0;
  }
  function press(key){
    if(d.open){challenge.press(key);cue('switch');if(challenge.done)finish();}
    else if(key==='KeyM')d.map=!d.map;
  }
  function light(){
    if(d.open||d.map)return;
    s.torch=!s.torch;cue('switch');
    if(d.signal && !s.torch){
      const long=d.signal===3;
      if(actionTime>=.08 && (long?actionTime>=1:actionTime<1)){
        if(long){finish();return;}
        d.signal++;cue('dial');
      }else{tell('Сначала два коротких. Потом один длинный.',3);d.signal=1;}
    }
    actionTime=0;
  }
  function objective(){
    if(d.signal)return 'F · Две короткие вспышки и одна длинная. '+(!s.torch?
      'Включите фонарь ('+d.signal+'/3)':d.signal===3?
      (actionTime>=1?'Теперь выключите':'Дождитесь секунды…'):'Выключите до конца секунды');
    return mission.name+'  ·  '+mission.task;
  }
  function update(dt,input){
    if(d.map)return;
    if(d.open){challenge.update(dt);if(challenge.done)finish();return;}
    d.elapsed+=dt;
    p.yaw+=(input.turn||0)*2.35*dt;
    p.pitch=Math.max(-1.38,Math.min(1.38,p.pitch+(input.look||0)*1.52*dt));
    s.crouch=!!input.crouch;
    const f=input.forward||0,r=input.right||0,n=Math.hypot(f,r);
    const running=n && input.run && !s.crouch && !d.resting;
    const {walk,run,burst,recovery}=snowPace;
    s.effort=clamp(s.effort+dt*(running?-1/burst:1/recovery));
    if(s.effort===0)d.resting=true;
    if(s.effort>=.95)d.resting=false;
    const speed=s.crouch?1:running?run:walk;
    const {x,z,yaw}=p;
    if(n){
      const dx=(r*Math.cos(yaw)-f*Math.sin(yaw))*speed*dt/n;
      const dz=(-f*Math.cos(yaw)-r*Math.sin(yaw))*speed*dt/n;
      if(passable(x+dx,z))p.x+=dx;
      if(passable(p.x,z+dz))p.z+=dz;
    }
    const moved=Math.hypot(p.x-x,p.z-z);
    s.pace=moved/dt;s.motion+=moved*4.15;
    step-=moved;
    if(step<=0 && moved){step=running?.94:.74;cue(s.crouch?'soft':'snow');}
    noise=Math.max(0,noise-dt);s.noise=noise;
    if(separation(p,d.route[0])>.67)navigate();
    d.distance=separation(p,mission);
    if(!echo && d.elapsed>16 && d.distance<94){
      echo=true;tell(mission.echo,6);cue(d.index%2?'knock':'radio',{...mission,y:1.6});
    }
    if(d.signal){
      if(s.torch)actionTime+=dt;
      if(d.distance>reach+.6)d.signal=0;
    }
    if(stalker.update(dt))caught();
  }
  return {update,target,use,press,light,objective};
}
