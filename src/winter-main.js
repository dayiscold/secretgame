import {initialQuality} from './graphics.js';
import {createWinterView} from './winter-view.js';
import {createWinterAudio} from './winter-audio.js';
import {createWinterGame,validWinterSave,winterSave} from './winter-game.js';
import {createDistrictHUD} from './winter-hud.js';

const $=id=>document.getElementById(id);
const canvas=$('view'),menu=$('menu'),hud=$('hud'),dialog=$('dialog'),panel=$('panel');
const vignette=document.querySelector('.vignette');
function read(key){
  try{return JSON.parse(localStorage.getItem(key));}catch{return null;}
}
const settings=read('after-shift.options')??{};
const quality=initialQuality(settings.quality,navigator);
const sensitivity=Number(settings.sensitivity)||1;
const keys=new Set();
let audio,game,checkpoint=read(winterSave);
let mode='menu',last=0,drag=false,saveUntil=0,storageOK=true;
if(!validWinterSave(checkpoint))checkpoint=null;

canvas.setAttribute('aria-label','Окно напротив. Зимняя ночь в Сосновке');
const view=createWinterView(canvas,quality,settings.tapeLook!==false);
menu.innerHTML=`
  <header><a href="./">←　После смены</a><span class="feed"><i></i>Эпизод 02</span></header>
  <section class="titleblock">
    <div class="eyebrow"><span></span>Сосновка　 /　 26 декабря 1998</div>
    <h1>Окно<br><em>напротив</em><b>.</b></h1>
    <p>Мне тогда было двадцать. Я ещё жил у мамы.<br>И почему-то думал, что со второго этажа<br>в темноте меня никто не увидит.</p>
    <div class="actions"><button id="resume" class="primary" hidden>Продолжить</button>
    <button id="begin">Начать историю</button></div>
  </section>
  <footer><span>18+　 Сцена насилия · Резкие звуки</span><span>20+ минут　 /　 Автосохранение</span></footer>`;
hud.innerHTML=`
  <div id="location"></div><div id="objective"></div><div id="aim"></div>
  <div id="prompt"></div><div id="narration" role="status"></div>
  <div class="hints" id="controls"></div><div id="autosave"></div>
  <div id="phone" hidden>
    <div id="disc" role="group" aria-label="Дисковый телефон"><small>Милиция 02</small><output id="number"></output></div>
    <button id="hang">E　Положить трубку</button>
  </div>`;
for(let i=1;i<=10;i++){
  const a=(i*30-55)*Math.PI/180;
  const digit=document.createElement('button');
  digit.textContent=i%10;
  digit.style.left=50+38*Math.cos(a)+'%';
  digit.style.top=50-38*Math.sin(a)+'%';
  digit.onclick=()=>dial(digit.textContent);
  $('disc').append(digit);
}
const text=(id,value)=>{const el=$(id);if(el.textContent!==value)el.textContent=value;};
const districtHUD=createDistrictHUD(hud,text);
function save(data){
  checkpoint=data;
  try{localStorage.setItem(winterSave,JSON.stringify(checkpoint));}catch{storageOK=false;}
  saveUntil=game.state.time+2.7;
}
function unlock(){
  keys.clear();drag=false;
  if(document.pointerLockElement)document.exitPointerLock();
}
function lock(){
  if(game.state.dial!==null)return;
  try{canvas.requestPointerLock?.()?.catch(()=>{});}catch{/* Drag and arrows also work. */}
}
function title(){
  mode='menu';unlock();dialog.close();
  audio?.dispose();audio=null;
  game=createWinterGame(view.flat,view.yard);
  menu.hidden=false;hud.hidden=true;
  $('resume').hidden=!checkpoint;
  $('begin').classList.toggle('primary',!checkpoint);
  vignette.classList.remove('peephole');
  vignette.style.removeProperty('--pursuit');
  last=0;
}
function play(){
  mode='play';dialog.close();keys.clear();menu.hidden=true;hud.hidden=false;
  audio.resume();refresh();lock();last=0;
}
function start(data){
  audio?.dispose();
  audio=createWinterAudio(settings.levels??settings);
  audio.resume();
  game=createWinterGame(view.flat,view.yard,{save,cue:audio.cue},data);
  saveUntil=0;
  if(!data)save({version:1,stage:'start',called:false});
  play();
}
function modal(name,heading,lines,actions){
  mode=name;unlock();hud.hidden=true;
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
  if(!dialog.open)dialog.showModal();
}
const retry=()=>start(checkpoint);
function pause(){
  if(mode!=='play')return;
  modal('pause','Пауза',[
    game.objective(),
    'WASD — идти, Shift — бежать, C — красться. E — действие, F — фонарь. Обзор мышью, стрелками или перетаскиванием.',
    game.state.district && 'M — карта и записи. Стрелка ведёт к следующему повороту. Полоса под ней показывает запас сил для бега.',
    storageOK?'Контрольные точки сохраняются автоматически.':'Сохранение доступно до закрытия страницы.'
  ].filter(Boolean),[['Вернуться',play],['С контрольной точки',retry],['В меню эпизода',title]]);
}
function finish(){
  if(game.state.phase==='lost'){
    modal('lost','Он меня нашёл',[
      game.state.district?'Он заметил меня на улице. Надо беречь силы для рывка. За углом погасить фонарь и идти тихо, зажав C.':
      'Надо было переждать в шкафу, пока он пройдёт на кухню. А потом бежать, не оглядываясь.'
    ],[['Попробовать снова',retry],['В меню эпизода',title]]);
    return;
  }
  const {called,district}=game.state,identified=district.evidence.length===3;
  modal('won',identified?'Путевой лист № 3':called?'Два коротких, один длинный':'За стеклом',[
    'Автобус моргнул в ответ. Из запотевшего окна мама ладонью протёрла кружок. Пока я поднимался по ступенькам, она всё стучала пальцем по стеклу. Два коротких. Один длинный.',
    identified?'В отделении я выложил на стол квитанцию, снимок и пропуск. К утру бывшего водителя третьей машины задержали. В его фургоне нашли рацию и связку ключей от нашего дома.':
      'Наутро у переезда нашли белый фургон. На сиденье лежала рация. Кто выдавал себя за водителя третьей машины, мы так и не узнали.',
    called?'В феврале Нина Павловна вернулась из больницы. Врачи сказали, что вызов пришёл вовремя. С тех пор, проходя мимо её окна, я всегда махал ей рукой.':
      'В окне Нины Павловны больше не зажигали свет. Я до сих пор помню, как близко тогда был телефон.'
  ],[['В меню эпизода',title],['Сыграть заново',()=>start(null)]]);
}
$('begin').onclick=()=>{
  if(!checkpoint || checkpoint.stage==='start'){start(null);return;}
  modal('confirm','Начать заново?',['Текущая контрольная точка «Окна напротив» будет заменена.'],
    [['Отмена',title],['Начать заново',()=>start(null)]]);
};
$('resume').onclick=retry;
dialog.oncancel=e=>{
  e.preventDefault();
  if(mode==='pause')play();
  else if(mode==='confirm')title();
};
function use(){
  const phone=game.state.dial!==null;
  if(game.state.district)keys.clear();
  game.use();
  if(!phone && game.state.dial!==null)unlock();
  if(phone && game.state.dial===null)lock();
  refresh();
}
function dial(value){
  game.digit(value);
  if(game.state.dial===null)lock();
  refresh();
}
$('hang').onclick=use;
function refresh(){
  const s=game.state;
  const cut=s.phase==='window'||s.phase==='caught'||s.phase==='ride'||s.phase==='won';
  const phone=s.dial!==null;
  const t=game.target();
  $('phone').hidden=!phone;
  if(phone)text('number',s.dial.padEnd(2,'_'));
  vignette.classList.toggle('peephole',s.peeking);
  vignette.style.setProperty('--pursuit',s.phase==='caught'?1:s.alarm*.47);
  $('aim').hidden=cut||phone||s.hidden||s.peeking;
  if(!s.district||cut)text('location',cut?'':s.player.z<0?'Двор':s.player.z>7||s.player.y<3?'Подъезд № 2':'Лесная, 8　 /　 кв. 8');
  districtHUD(s);
  text('objective',game.objective());
  text('prompt',t && !phone?'E　'+t.label:'');
  text('narration',s.text);
  text('autosave',s.time<saveUntil?(storageOK?'✓  Сохранено':'Сохранено до закрытия страницы'):'');
  const help=s.district?'M　Карта　 ·　 C　Тихо　 ·　 F　Фонарь　 ·　 Shift　Бег':
    !document.pointerLockElement?'Обзор　Стрелки или перетаскивание мышью':
    s.phase==='home'?'WASD　Движение　 ·　 E　Действие　 ·　 Esc　Пауза':
    s.phase==='escape'?'Shift　Бежать　 ·　 E　Действие':'C　Красться　 ·　 F　Фонарь　 ·　 Shift　Бежать';
  text('controls',cut||s.hidden||s.peeking?'':phone?'Нажмите цифры на диске или на клавиатуре':help);
}
function input(){
  const held=code=>Number(keys.has(code));
  return {
    forward:held('KeyW')-held('KeyS'),right:held('KeyD')-held('KeyA'),
    turn:held('ArrowLeft')-held('ArrowRight'),look:held('ArrowUp')-held('ArrowDown'),
    run:held('ShiftLeft')||held('ShiftRight'),crouch:held('KeyC')
  };
}
window.addEventListener('keydown',e=>{
  if(mode!=='play'||e.repeat)return;
  if(e.code==='Escape'){e.preventDefault();pause();return;}
  if(e.code==='KeyE'){use();return;}
  const d=game.state.district;
  if(d && (d.open || d.map || e.code==='KeyM')){
    e.preventDefault();keys.clear();
    game.press(e.code.replace(/^Numpad(\d)$/,'Digit$1'));
    refresh();return;
  }
  if(game.state.dial!==null){
    if(/^(Digit|Numpad)\d$/.test(e.code))dial(e.code.slice(-1));
    return;
  }
  if(e.code==='KeyF')game.light();
  keys.add(e.code);
});
window.addEventListener('keyup',e=>keys.delete(e.code));
canvas.addEventListener('mousedown',e=>{
  if(mode==='play' && game.state.dial===null && e.button===0){
    drag=true;
    if(!document.pointerLockElement)lock();
  }
});
window.addEventListener('mouseup',()=>drag=false);
window.addEventListener('mousemove',e=>{
  if(mode!=='play' || (!document.pointerLockElement && !drag))return;
  const s=game.state;
  if(s.hidden||s.peeking||s.dial!==null||s.phase==='window'||s.district?.map||s.district?.open)return;
  s.player.yaw-=e.movementX*.00235*sensitivity;
  s.player.pitch=Math.max(-1.38,Math.min(1.38,s.player.pitch-e.movementY*.00235*sensitivity));
});
document.addEventListener('pointerlockchange',()=>{
  if(mode==='play'&&!document.pointerLockElement && game.state.dial===null)pause();
});
window.addEventListener('blur',pause);
window.addEventListener('resize',view.resize);
window.addEventListener('pagehide',()=>{pause();audio?.pause();});
function frame(stamp){
  requestAnimationFrame(frame);
  if(mode!=='play' && mode!=='menu')return;
  if(last && stamp-last<(mode==='menu'?50:quality==='integrated'?32:0))return;
  const dt=last?Math.min(.15,(stamp-last)/1000):1/60;
  last=stamp;
  const s=game.state;
  if(mode==='menu')s.time+=dt;
  else{
    // Bounded physics steps keep the stairs and AI consistent at low FPS.
    const controls=input(),n=Math.ceil(dt*60);
    for(let i=0;i<n;i++)game.update(dt/n,controls);
    audio.update(s,dt);
    refresh();
  }
  view.render(s,dt,mode==='menu');
  if(s.phase==='won'||s.phase==='lost')finish();
}
title();
requestAnimationFrame(frame);
