import {initialQuality} from './graphics.js';
import {createHouseGame,houseSave,validHouseSave,eyes} from './house-game.js';
import {createHouseView} from './house-view.js';
import {notebook} from './house-story.js';
import {createWinterAudio} from './winter-audio.js';

const $=id=>document.getElementById(id);
const canvas=$('view'),menu=$('menu'),hud=$('hud'),modal=$('dialog'),panel=$('panel');
const vignette=document.querySelector('.vignette');
const keys=new Set();
function read(key){
  try{return JSON.parse(localStorage.getItem(key));}catch{return null;}
}
const settings=read('after-shift.options')??{},quality=initialQuality(settings.quality,navigator);
const sensitivity=Number(settings.sensitivity)||1;
const view=createHouseView(canvas,quality,settings.tapeLook!==false);
let audio,game,checkpoint=read(houseSave),mode='menu',last=0,drag=false,saveUntil=0,storageOK=true;
let speaking=null,selection=0,messageIndex=0,phone=false;
if(!validHouseSave(checkpoint))checkpoint=null;
document.body.classList.add('house');
canvas.setAttribute('aria-label','Сосед с четвёртого. Сосновка, Лесная, 8');
menu.innerHTML=`
<header><a href="./">←　После смены</a><span class="feed"><i></i>Эпизод 03</span></header>
<section class="titleblock">
  <div class="eyebrow"><span></span>Сосновка　/　24 декабря 2004</div>
  <h1>Сосед<br><em>с четвёртого</em></h1>
  <p>Я тогда впервые жил один. Сосед снизу<br>сказал, что если что-нибудь случится,<br>я могу к нему прийти. Даже ночью.</p>
  <div class="actions"><button id="resume" hidden class="primary">Продолжить</button>
    <button id="begin">Начать историю</button></div>
</section>
<footer><span>18+　Резкие звуки · Сцены преследования</span><span>≈ 25 минут　/　Автосохранение</span></footer>`;
hud.innerHTML=`
  <div id="location"></div><div id="objective"></div><div id="aim"></div>
  <div id="prompt"></div><div id="narration" role="status"></div>
  <div class="hints" id="controls"></div><div id="autosave"></div>
  <div id="messages"></div>
  <div id="stamina" hidden><div></div></div>
  <section id="speech" hidden><small id="speaker"></small><p id="words"></p><div id="answers"></div></section>
  <div id="handset" hidden>
    <section>
      <div class="earpiece"></div><small>СВЯЗЬ　•　04</small>
      <div class="lcd">
        <div id="network"></div><strong id="from"></strong>
        <div id="message"></div><div id="page"></div>
      </div>
      <div class="rocker"><button data-key="prev">◀</button><button data-key="reply">Ответить</button><button data-key="next">▶</button></div>
      <div class="keypad">
        <button data-key="anton">1 <small>Антон</small></button>
        <button data-key="police">2 <small>Милиция</small></button>
        <button data-key="unknown">3 <small>Неизв.</small></button>
        <button data-key="silent">4 <small>Звук</small></button>
        <button data-key="alarm">5 <small>Таймер</small></button>
        <button data-key="close">6 <small>Закрыть</small></button>
      </div>
    </section>
    <p>← →　СМС　 ·　 Enter　Ответить　 ·　 Tab　Убрать</p>
  </div>`;
const text=(id,value)=>{const el=$(id);if(el.textContent!==value)el.textContent=value;};
function save(data){
  checkpoint=data;
  try{localStorage.setItem(houseSave,JSON.stringify(checkpoint));}catch{storageOK=false;}
  saveUntil=data.time+2.6;
}
function unlock(){
  keys.clear();drag=false;
  if(document.pointerLockElement)document.exitPointerLock();
}
function lock(){
  if(mode!=='play'||phone||game.conversation)return;
  try{canvas.requestPointerLock?.()?.catch(()=>{});}catch{/* Drag mode. */}
}
function title(){
  mode='menu';unlock();modal.close();
  audio?.dispose();audio=null;
  game=createHouseGame(view.world);
  menu.hidden=false;hud.hidden=true;
  $('resume').hidden=!checkpoint;
  $('begin').classList.toggle('primary',!checkpoint);
  vignette.classList.remove('peephole');
  vignette.style.removeProperty('--pursuit');
  last=0;
}
function play(){
  mode='play';modal.close();keys.clear();menu.hidden=true;hud.hidden=false;
  audio.resume();refresh();lock();last=0;
}
function start(data){
  audio?.dispose();
  audio=createWinterAudio(settings.levels??settings,true);
  audio.resume();phone=false;speaking=null;saveUntil=0;
  game=createHouseGame(view.world,{store:save,sound:audio.cue},data);
  play();
}
function show(name,heading,lines,actions){
  mode=name;unlock();hud.hidden=true;
  modal.classList.toggle('notebook',name==='notes');
  if(name!=='won')audio?.pause();
  panel.replaceChildren();
  const h=document.createElement('h2');h.textContent=heading;panel.append(h);
  for(const line of lines){
    const p=document.createElement('p');p.textContent=line;panel.append(p);
  }
  for(const [label,callback] of actions){
    const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=callback;
    if(!panel.querySelector('button'))b.classList.add('primary');
    panel.append(b);
  }
  if(!modal.open)modal.showModal();
}
const retry=()=>start(checkpoint);
function notes(){
  const {items,notes:entries}=notebook(game.state);
  show('notes','Записи Сергея',[
    game.objective(),
    items.length?'С собой — '+items.join(', '):'Карманы пусты.',
    ...(!entries.length?['Пока ничего необычного.']:[])
  ],[['Вернуться в игру',play]]);
  const list=document.createElement('dl');
  for(const [name,body] of entries){
    const dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=name;dd.textContent=body;list.append(dt,dd);
  }
  if(entries.length)panel.querySelector('button').before(list);
  modal.scrollTop=0;
}
function pause(){
  if(mode!=='play')return;
  show('pause','Пауза',[
    game.objective(),
    'WASD — идти, Shift — бежать, C — красться. E или щелчок — действие. F — фонарь после получения. Обзор мышью, стрелками или перетаскиванием.',
    'Tab — телефон и СМС. I — вещи и записи. В укрытии Q и E — выглянуть, R — выйти.',
    storageOK?'Прогресс сохраняется автоматически.':'Сохранение доступно до закрытия страницы.'
  ],[['Вернуться',play],['Вещи и записи',notes],['С контрольной точки',retry],['В меню эпизода',title]]);
}
function finish(){
  if(game.state.phase==='lost'){
    show('lost','Он меня нашёл',[
      'Надо было уйти из поля зрения, прежде чем прятаться. А если оставить телефон с будильником за поворотом, Виктор Петрович пойдёт на звонок.'
    ],[['Попробовать снова',retry],['В меню эпизода',title]]);
  }else{
    const {title:heading,lines}=game.ending;
    show('won',heading,lines,[['В меню эпизода',title],['Сыграть заново',()=>start(null)]]);
  }
}
$('begin').onclick=()=>{
  if(!checkpoint||checkpoint.stage==='home'){start(null);return;}
  show('confirm','Начать заново?',['Текущая контрольная точка будет заменена.'],
    [['Отмена',title],['Начать заново',()=>start(null)]]);
};
$('resume').onclick=retry;
modal.oncancel=e=>{
  e.preventDefault();
  if(mode==='pause'||mode==='notes')play();
  else if(mode==='confirm')title();
};

function updatePhone(){
  const s=game.state,all=s.messages;
  const entry=all[messageIndex];
  const mins=20*60+17+Math.floor(s.time/60);
  text('network','▂▅▇　'+(s.silent?'Без звука':'Сеть')+'　'+Math.floor(mins/60)+':'+String(mins%60).padStart(2,'0'));
  text('from',entry?.name??'Сообщения');
  text('message',entry?.text??'Нет новых сообщений');
  text('page',all.length?'◀　'+(messageIndex+1)+' / '+all.length+'　▶':'');
  $('handset').querySelector('[data-key="alarm"]').disabled=!s.hunt;
  $('handset').querySelector('[data-key="silent"] small').textContent=s.silent?'Со звуком':'Без звука';
}
function mobile(id){
  const s=game.state;
  if(id==='prev'||id==='next'){
    messageIndex=Math.max(0,Math.min(s.messages.length-1,messageIndex+(id==='prev'?-1:1)));
    updatePhone();return;
  }
  if(id==='silent'){game.phone(id);updatePhone();return;}
  if(id==='alarm'&&!s.hunt)return;
  phone=false;
  if(id!=='close')game.phone(id);
  refresh();lock();
}
$('handset').onclick=e=>{
  const id=e.target.closest('button')?.dataset.key;
  if(id)mobile(id);
};
function openPhone(){
  const s=game.state;
  if(game.task)return;
  if(s.phoneAt){s.text='Я оставил телефон на полу.';s.until=s.time+2.5;return;}
  phone=true;s.unread=0;messageIndex=Math.max(0,s.messages.length-1);
  unlock();updatePhone();refresh();
}
function answer(i){
  if(!game.conversation?.choices[i])return;
  game.choose(i);refresh();lock();
}
function refresh(){
  const s=game.state,c=game.conversation;
  if(c!==speaking){
    speaking=c;
    if(c){
      phone=false;unlock();selection=0;
      text('speaker',c.name);text('words',c.text);
      $('answers').replaceChildren(...c.choices.map(([label],i)=>{
        const b=document.createElement('button');
        b.textContent=(i+1)+'　'+label;b.onclick=()=>answer(i);
        return b;
      }));
      if(c.name.includes('Виктор'))audio.cue('mutter',s.neighbor);
    }
  }
  $('speech').hidden=!c;
  if(c)Array.from($('answers').children).forEach((el,i)=>el.classList.toggle('selected',selection===i));
  $('handset').hidden=!phone;
  const cut=c||phone||s.phase!=='play';
  const t=cut?null:game.target();
  vignette.classList.toggle('peephole',s.peeking);
  vignette.style.setProperty('--pursuit',s.phase==='caught'?1:s.alarm*.47);
  $('aim').hidden=!!cut||s.hidden!==null||s.peeking;
  text('location',cut?'':s.chapter);
  text('objective',cut?'':game.objective());
  text('prompt',cut?'':game.task?game.task.label+'　'+Math.ceil(game.task.left)+' с':t?'E　'+t.label:'');
  text('narration',cut?'':s.text);
  text('autosave',!cut&&s.time<saveUntil?(storageOK?'✓  Сохранено':'Сохранено до закрытия страницы'):'');
  text('messages',!cut&&s.unread?'✉　'+s.unread+'　 Tab':'');
  const stamina=$('stamina');
  stamina.hidden=!!cut||s.hidden!==null||s.peeking||s.effort>=1;
  if(!stamina.hidden){
    stamina.firstElementChild.style.transform='scaleX('+s.effort+')';
    stamina.classList.toggle('tired',!!s.exhausted);
  }
  const help=s.hidden?'Q / E　Выглянуть　·　R　Выйти':s.peeking?'E　Отойти':
    s.time<25?'WASD　Идти　·　E　Действие　·　Tab　Телефон　·　I　Записи　·　Esc　Пауза':
    s.hunt?'C　Тише　·　Shift　Бег　·　Tab　Телефон':!s.power&&s.flags.panel?'F　Фонарь　·　Tab　Телефон':'';
  text('controls',cut?'':help);
}
function input(){
  const held=code=>Number(keys.has(code));
  return {
    forward:held('KeyW')-held('KeyS'),right:held('KeyD')-held('KeyA'),
    turn:held('ArrowLeft')-held('ArrowRight'),look:held('ArrowUp')-held('ArrowDown'),
    run:held('ShiftLeft')||held('ShiftRight'),crouch:held('KeyC'),lean:held('KeyQ')-held('KeyE')
  };
}
function use(){game.use();refresh();}
window.addEventListener('keydown',e=>{
  if(mode==='notes'&&e.code==='KeyI'&&!e.repeat){play();return;}
  if(mode!=='play')return;
  if(['Tab','Space','Enter','Escape'].includes(e.code))e.preventDefault();
  if(e.repeat||game.state.phase!=='play')return;
  const code=e.code.replace(/^Numpad/,'Digit');
  if(phone){
    const id={Tab:'close',Escape:'close',Digit1:'anton',Digit2:'police',Digit3:'unknown',Digit4:'silent',
      Digit5:'alarm',Digit6:'close',Enter:'reply',ArrowLeft:'prev',ArrowRight:'next'}[code];
    if(id)mobile(id);return;
  }
  if(code==='Escape'){pause();return;}
  if(speaking){
    const count=speaking.choices.length;
    if(code==='ArrowUp'||code==='ArrowDown')selection=(selection+(code==='ArrowUp'?-1:1)+count)%count;
    if(code==='Enter'||code==='Space')answer(selection);
    if(/^Digit[1-4]$/.test(code))answer(Number(code.at(-1))-1);
    return;
  }
  if(code==='Tab'){openPhone();return;}
  if(code==='KeyI'){notes();return;}
  if(code==='KeyE'&&!game.state.hidden){use();return;}
  if(code==='KeyR'){game.leave();return;}
  if(code==='KeyF')game.light();
  keys.add(code);
});
window.addEventListener('keyup',e=>keys.delete(e.code));
canvas.addEventListener('mousedown',e=>{
  if(mode!=='play'||phone||speaking||e.button!==0)return;
  if(document.pointerLockElement){use();return;}
  drag=true;lock();
});
window.addEventListener('mouseup',()=>drag=false);
window.addEventListener('mousemove',e=>{
  if(mode!=='play'||phone||speaking||(!document.pointerLockElement&&!drag))return;
  const s=game.state;
  if(s.hidden||s.peeking||s.phase!=='play')return;
  s.player.yaw-=e.movementX*.00235*sensitivity;
  s.player.pitch=Math.max(-1.38,Math.min(1.38,s.player.pitch-e.movementY*.00235*sensitivity));
});
document.addEventListener('pointerlockchange',()=>{
  if(mode==='play'&&!document.pointerLockElement&&!phone&&!game.conversation)pause();
});
window.addEventListener('blur',pause);
window.addEventListener('resize',view.resize);
window.addEventListener('pagehide',()=>{pause();audio?.pause();});
function frame(stamp){
  requestAnimationFrame(frame);
  if(mode!=='play'&&mode!=='menu')return;
  if(last&&stamp-last<(mode==='menu'?50:quality==='integrated'?32:0))return;
  const dt=last?Math.min(.15,(stamp-last)/1000):1/60;
  last=stamp;
  const s=game.state;
  if(mode==='menu')s.time+=dt;
  else{
    const controls=input(),n=Math.ceil(dt*60);
    for(let i=0;i<n&&!phone;i++)game.update(dt/n,controls);
    audio.update(s,dt,eyes(s),a=>game.route.acoustic(s.player,a));
    refresh();
  }
  view.render(s,dt,mode==='menu',!!speaking);
  if(s.phase==='won'||s.phase==='lost')finish();
}
title();
requestAnimationFrame(frame);
