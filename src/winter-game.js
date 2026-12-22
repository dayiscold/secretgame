import {winterRoute,distance} from './winter-route.js';
import {startNight,validDistrict} from './winter-night.js';

export const winterSave='after-shift.window.v1';
export const windowDuration=19;
const entry={x:0,y:3,z:7.88}, kitchen={x:-2,y:3,z:1.04};
const inspection=[kitchen,{x:1.51,y:3,z:1.4},{x:2.55,y:3,z:5.52},{x:-2.3,y:3,z:5.28}];
const knocks=[.4,.72,1.09,5.3,7.8,9.3];
const ready={x:-2,y:3,z:.46,yaw:0,pitch:-.32};
const spawn={x:-2.14,y:3,z:3.09,yaw:1.04,pitch:-.39};
const labels={
  kettle:'Поставить чайник',dishes:'Вымыть посуду',window:'Присмотреться к окну напротив',
  phone:'Снять трубку',closet:'Спрятаться в шкафу',light:'Выключить свет',
  peephole:'Заглянуть в глазок',bolt:'Нажать кнопку выхода',kiosk:'Постучать в окошко',
  note:'Прочесть записку на холодильнике',tv:'Включить телевизор',answer:'Ответить на звонок'
};
const at=(x,y,z)=>({x,y,z});
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const value=(v)=>Number.isFinite(v)?v:0;

export function validWinterSave(data) {
  return data?.version===1 && typeof data.called==='boolean' &&
    (['start','window','stairs','yard'].includes(data.stage) ||
      data.stage==='district' && validDistrict(data));
}

export function createWinterGame(flat,yard,{cue=()=>{},save=()=>{}}={},checkpoint=null) {
  const way=winterRoute(flat.solids,yard.solids);
  const stage=validWinterSave(checkpoint)?checkpoint.stage:'start';
  const player={...(stage==='stairs'?ready:spawn)};
  const killer={x:0,y:0,z:-.46,yaw:0,action:'walk',anim:0,knock:0};
  const s={
    phase:'home',time:0,elapsed:0,oppositeLit:true,kettle:false,dishes:false,lights:true,
    open:false,exit:false,torch:false,hidden:false,peeking:false,dial:null,called:false,
    tv:false,ringing:false,answered:false,
    crouch:false,pace:0,motion:0,effort:1,alarm:0,chase:false,noise:0,knock:0,
    text:'',until:0,todo:null,player,killer
  };
  const {kiosk}=yard;
  const spots={...flat.spots,answer:flat.spots.phone,peephole:[0,1.56,6.94],bolt:[.85,1.2,.39],
    kiosk:[kiosk.x,kiosk.y,kiosk.z]};
  let wait=0,search=0,sighted=0,step=0,boots=0,shout=false,met=false;
  let nextRing=0,ringCount=0,checkingTV=false;
  let previousSight=null,night;
  function tell(text,seconds=4){
    s.text=text;s.until=s.time+seconds;
  }
  function mark(stage,extra={}){
    save({version:1,stage,called:s.called,tv:s.tv,lights:s.lights,answered:s.answered,...extra});
  }
  function leaveKiosk(data){
    night=startNight(s,{cue,tell,mark,caught,phase},data);
  }
  function phase(next){
    s.phase=next;s.elapsed=0;
  }
  function beginThreat(){
    phase('stairs');
    Object.assign(player,ready);
    s.oppositeLit=false;
    s.kettle=s.dishes=true;
    tell('Внизу хлопнула железная дверь. В прихожей у меня был телефон.',5);
    cue('slam',killer);
  }
  if(stage!=='start'){
    s.tv=checkpoint.tv===true;
    s.lights=checkpoint.lights!==false;
    s.answered=checkpoint.answered===true;
  }
  if(stage==='district'){
    s.called=checkpoint.called;
    leaveKiosk(checkpoint);
  }else if(stage==='yard') {
    s.open=s.exit=s.kettle=s.dishes=s.chase=true;
    s.called=checkpoint.called;
    s.oppositeLit=false;
    Object.assign(player,{x:0,y:0,z:-.58,yaw:1.02,pitch:-.06});
    Object.assign(killer,{x:0,y:0,z:6,yaw:Math.PI});
    phase('escape');tell('В окошке киоска горел свет.');
  } else if(stage==='stairs') {
    s.called=checkpoint.called;
    beginThreat();
  } else if(stage==='window') {
    s.dishes=s.kettle=true;
    tell('За стеклом что-то разбилось. Во втором окне напротив мелькнула тень.');
  } else tell('Мама уехала на ночную смену. Я обещал помыть посуду до её возвращения.',6);

  function objective() {
    if(s.phase==='district')return night.objective();
    if(s.todo)return s.todo.id==='kettle'?'Зажигаю газ…':'Смываю пену с тарелок…';
    switch(s.phase) {
      case 'home':return !s.kettle?'Поставьте чайник на плиту':!s.dishes?
        (s.ringing?'Помойте посуду. В прихожей звонит телефон':'Помойте посуду у раковины'):'Подойдите к окну на кухне';
      case 'window':case 'ride':case 'caught':case 'lost':case 'won': return '';
    }
    if(s.dial!==null)return 'Наберите 02 на телефоне';
    if(s.peeking)return 'Не открывайте дверь';
    if(s.hidden)return met && killer.z<3.86?'Он ушёл в комнату. Выходите и бегите на лестницу':'Не шумите. Дождитесь, пока он пройдёт мимо';
    if(!s.open)return s.called?'Спрячьтесь в шкафу у входной двери':
      'Спрячьтесь в шкафу в прихожей. Если успеете, наберите 02';
    if(player.y>2.99 && player.z<7)return 'Выскользните из квартиры, пока он вас ищет';
    if(player.y>1.55)return 'Спускайтесь по лестнице справа от перил';
    if(player.z>9)return 'Обогните перила и спускайтесь на первый этаж';
    if(!s.exit)return 'Нажмите кнопку справа от железной двери';
    return 'Бегите налево к киоску «Продукты 24 ч» и постучите в окошко';
  }
  function target(){
    if(s.phase==='district')return night.target();
    if(s.todo || s.phase==='window' || ['ride','caught','lost','won'].includes(s.phase))return null;
    if(s.dial!==null)return {id:'hang',label:'Положить трубку'};
    if(s.hidden)return {id:'leave',label:'Выйти из шкафа'};
    if(s.peeking)return {id:'back',label:'Отойти от двери'};
    const choices=[];
    if(s.phase==='home'){
      choices.push(!s.kettle?'kettle':!s.dishes?'dishes':'window','note');
      if(s.ringing)choices.push('answer');
    }
    if(s.phase==='stairs' || s.phase==='hunt') {
      choices.push('closet');
      if(!s.open)choices.push('peephole');
      if(!s.called)choices.push('phone');
    }
    if(player.y===3)choices.push('light','tv');
    if(s.open && !s.exit)choices.push('bolt');
    if(s.exit)choices.push('kiosk');
    let best=null,score=Infinity;
    for(const id of choices) {
      const [x,,z]=spots[id],dx=x-player.x,dz=z-player.z,d=Math.hypot(dx,dz);
      if((id==='bolt'||id==='kiosk') ? player.y!==0 : player.y!==3 || player.z>7)continue;
      if(d>(id==='kiosk'?2.15:id==='window'?1.3:1.58))continue;
      if(['phone','closet','answer'].includes(id) && player.z<4)continue;
      if(['kettle','dishes','note'].includes(id) && (player.x>-.6 || player.z>4))continue;
      if(id==='tv' && player.x<.27)continue;
      const aim=-(dx*Math.sin(player.yaw)+dz*Math.cos(player.yaw))/(d||1);
      if(id==='note' && (aim<.89 || d>1.34))continue;
      if(aim<.47 && d>.62 && id!=='bolt')continue;
      const v=d-.78*aim;
      if(v<score) {
        best={id,label:id==='light'&&!s.lights?'Включить свет':id==='tv'&&s.tv?'Выключить телевизор':labels[id]};
        score=v;
      }
    }
    return best;
  }
  function digit(num) {
    if(s.dial===null || !/^\d$/.test(num))return;
    cue('dial');
    s.dial+=num;
    if(s.dial==='02') {
      s.called=true;s.dial=null;
      cue('radio');
      tell('— Дежурный.\n— Лесная, восемь. Второй подъезд. Он идёт за мной!\n— Наряд рядом. Держитесь.',5.8);
    }else if(s.dial.length===2){
      s.dial='';tell('Короткие гудки. Нужно набрать 02.',2);
    }
  }
  function seen() {
    const d=distance(killer,player);
    const dot=((player.x-killer.x)*Math.sin(killer.yaw)+(player.z-killer.z)*Math.cos(killer.yaw))/(d||1);
    const reach=s.torch?13:s.lights?8:s.crouch?1.9:3.5;
    return s.open && d<reach && (d<1.38 || dot>0.08 || s.torch) && way.clear(killer,player,s);
  }
  function caught() {
    s.hidden=s.peeking=false;s.dial=null;s.torch=false;
    phase('caught');s.text='';cue('caught');
    killer.yaw=Math.atan2(player.x-killer.x,player.z-killer.z);
    killer.action='catch';killer.anim=0;
  }
  function use(){
    if(s.phase==='district')return night.use();
    const id=target()?.id;
    switch(id){
      case 'kettle':case 'dishes':
        s.todo={id,left:id==='kettle'?1.35:3.2};
        cue(id);s.text='';
        break;
      case 'window':
        phase('window');s.torch=false;s.text='';s.ringing=false;
        s.from={...player};
        break;
      case 'note':
        tell('«Саш, я до семи. Тётя Валя сегодня в ночном киоске. Если что, беги к ней. Мама».',5.7);
        break;
      case 'answer':
        s.answered=true;s.ringing=false;cue('phone');
        tell('— Саш, это Нина, из дома напротив. Тут ко мне сантехник пришёл. Разве ЖЭК работает так поздно?..',6);
        if(s.dishes)mark('window');
        break;
      case 'tv':
        s.tv=!s.tv;cue('switch');
        if(s.tv)tell(s.phase==='home'?'Передачи уже кончились. Один шорох.':'Из прихожей слышно. Может, он пойдёт на звук.',4);
        break;
      case 'light':s.lights=!s.lights;cue('switch');break;
      case 'phone':s.dial='';cue('phone');s.text='';break;
      case 'hang':s.dial=null;cue('phone');break;
      case 'peephole':s.peeking=true;s.torch=false;break;
      case 'back':s.peeking=false;break;
      case 'closet':
        if(seen()){caught();break;}
        s.hidden=true;s.torch=false;cue('creak');
        break;
      case 'leave':s.hidden=false;cue('creak');break;
      case 'bolt':
        s.exit=true;s.unlocked=s.time;cue('slam');
        tell('Слева за сугробами ещё торговала тётя Валя.',2.6);
        break;
      case 'kiosk':cue('knock');leaveKiosk();break;
    }
  }
  function light(){
    if(s.phase==='district')return night.light();
    if(!s.hidden && !s.peeking && s.dial===null && ['home','stairs','hunt','escape'].includes(s.phase)) {
      s.torch=!s.torch;cue('switch');
    }
  }

  function windowScene(dt){
    const t=s.elapsed, trigger=beat=>t-dt<beat && t>=beat;
    if(trigger(1.3))tell(s.answered?'Это был тот самый «сантехник».':'Я узнал кофту Нины Павловны. Она жила одна.',2.8);
    if(trigger(2.94))cue('impact');
    if(trigger(5.2)){tell('Мы смотрели прямо друг на друга.',3.1);cue('notice');}
    if(trigger(9.2)){s.oppositeLit=false;cue('switch');}
    if(trigger(11.25)){cue('slam',at(0,0,-18));tell('Он вышел из её подъезда.',2.55);}
    if(trigger(14.55))tell('И шёл прямиком к моему.',3.4);
    if(t>=windowDuration){beginThreat();mark('stairs');}
  }
  function walkKiller(to,speed,dt){
    const point=way.toward(killer,to);
    if(!point || distance(to,killer)<.085){killer.action='idle';return true;}
    const d=Math.hypot(point.x-killer.x,point.z-killer.z);
    const n=Math.min(speed*dt,d);
    if(d>0){
      const yaw=Math.atan2(point.x-killer.x,point.z-killer.z);
      killer.yaw+=Math.atan2(Math.sin(yaw-killer.yaw),Math.cos(yaw-killer.yaw))*Math.min(1,dt*12);
      way.move(killer,(point.x-killer.x)*n/d,(point.z-killer.z)*n/d,{open:true,exit:true});
    }
    killer.action=speed>2?'run':'walk';
    boots-=n;
    if(boots<=0){cue('boots',killer);boots=.76;}
    return false;
  }
  function visit(dt){
    const t=s.elapsed;
    if(t<1.5){killer.action='idle';return;}
    if(!walkKiller(entry,1.08,dt))return;
    killer.yaw=Math.PI;
    killer.action='watch';
    const old=s.knock;
    s.knock+=dt;
    killer.knock=0;
    for(const beat of knocks){
      if(old<beat && s.knock>=beat)cue('knock',entry);
      killer.knock=Math.max(killer.knock,Math.exp(-(((s.knock-beat)/.178)**2)));
    }
    if(old<1.4 && s.knock>=1.4)tell('— Сосед снизу. Вы нас топите. Откройте.',3.3);
    if(old<5.4 && s.knock>=5.4)tell('Я жил над проходом в подъезд. Снизу квартир не было.',3.8);
    if(s.knock>=10){
      s.open=true;s.peeking=false;s.dial=null;killer.knock=0;
      checkingTV=s.tv;
      phase('hunt');
      cue('break',entry);
      tell('Цепочка вылетела вместе с шурупами.',3);
    }
  }
  function pursue(dt){
    const d=distance(killer,player), escaping=s.phase==='escape';
    const hears=!s.hidden && s.noise>0 && d<(s.pace>3?7.2:2.6);
    if(!s.hidden && d<.94 && way.clear(killer,player,s)){caught();return;}
    if(escaping || (!s.hidden && (seen() || hears))) {
      previousSight=at(player.x,player.y,player.z);
      sighted=3.4;
      if(!s.chase)cue('notice');
      s.chase=true;
    }
    if(s.chase){
      sighted-=dt;
      if(sighted<=0 || walkKiller(previousSight,escaping?2.95:2.55,dt) && !escaping) {
        s.chase=false;wait=0;
      }
    } else {
      if(s.elapsed<.65)return;
      if(!met && killer.z<3.86) {
        met=true;
        if(s.hidden)tell(checkingTV?'Он пошёл на шум телевизора. Пора.':'С кухни донёсся свист чайника. Пора.',3.4);
        if(!checkingTV)cue('whistle',kitchen);
      }
      if(wait>0) {
        wait-=dt;killer.action='watch';killer.yaw+=dt*.32;
      }else if(checkingTV){
        if(walkKiller(inspection[1],1.22,dt)){
          checkingTV=false;s.tv=false;cue('switch',killer);wait=6.5;
        }
      }else if(walkKiller(inspection[search],1.22,dt)) {
        wait=search===0?5.8:1.5;
        search=(search+1)%inspection.length;
      }
    }
    if(!escaping && player.z>=7.32 && player.y>2.9) {
      phase('escape');cue('notice');s.text='';shout=true;
    }else if(escaping && shout && player.z<-.4){
      shout=false;mark('yard');
    }
  }

  function update(dt,input={}){
    if(['won','lost'].includes(s.phase))return;
    if(s.phase==='district'){
      if(!s.district.map && !s.district.open){
        s.time+=dt;s.elapsed+=dt;
        if(s.time>s.until)s.text='';
      }
      night.update(dt,input);
      return;
    }
    s.time+=dt;s.elapsed+=dt;killer.anim+=dt;
    if(s.time>s.until)s.text='';
    if(s.phase==='ride'){
      if(s.elapsed>=3.16 && s.elapsed-dt<3.16)tell('Два коротких. Один длинный. Это наши.',3);
      if(s.elapsed>=6.3)s.phase='won';
      return;
    }
    if(s.phase==='caught'){if(s.elapsed>=1.1)phase('lost');return;}
    if(s.phase==='window'){windowScene(dt);return;}
    if(s.todo) {
      s.todo.left-=dt;
      if(s.todo.left<=0){
        s[s.todo.id]=true;
        if(s.dishes){
          cue('glass');tell('Звон стекла. Из дома напротив.',4);mark('window');
        }else{
          tell('Пока закипит, как раз управлюсь с тарелками.',3.6);
          nextRing=s.time+.85;
        }
        s.todo=null;
      }
    }
    if(s.phase==='home' && nextRing && !s.answered && s.time>=nextRing){
      s.ringing=ringCount<3;
      if(s.ringing){
        cue('ring',at(-.82,3.94,4.39));
        ringCount++;nextRing=s.time+4;
      }else nextRing=0;
    }
    s.pace=0;s.noise=Math.max(0,s.noise-dt);
    if(!s.todo && !s.hidden && !s.peeking && s.dial===null) {
      player.yaw+=value(input.turn)*dt*2.35;
      player.pitch=clamp(player.pitch+value(input.look)*dt*1.52,-1.38,1.38);
      s.crouch=!!input.crouch;
      const f=value(input.forward),r=value(input.right), n=Math.hypot(f,r);
      const run=input.run && !s.crouch && s.effort>0 && n>0;
      const speed=s.crouch?.98:run?4.6:2.08;
      s.effort=clamp(s.effort+(run?-.096:.15)*dt,0,1);
      if(n){
        const {x,z,yaw}=player,sin=Math.sin(yaw),cos=Math.cos(yaw);
        way.move(player,(r*cos-f*sin)*speed*dt/n,(-f*cos-r*sin)*speed*dt/n,s);
        const travel=Math.hypot(x-player.x,z-player.z);
        s.pace=travel/dt;
        s.motion+=travel*4.15;
        if(!s.crouch && travel>0)s.noise=.13;
        step-=travel;
        if(step<=0){step=run?.93:.73;cue(s.crouch?'soft':player.z<0?'snow':'step');}
      }
    }
    if(s.phase==='stairs')visit(dt);
    else if(s.phase==='hunt' || s.phase==='escape')pursue(dt);
    s.alarm=s.phase==='escape'?1:s.phase==='home'?0:clamp(1-distance(killer,player)/9,.12,1);
  }
  function press(key){if(s.phase==='district')night.press(key);}
  return {state:s,way,update,use,digit,light,target,objective,press};
}
