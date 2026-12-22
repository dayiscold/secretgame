import * as THREE from 'three';
import { buildWorld } from './world.js';
import { createGameplay, PLAYER_SPRINT_SPEED } from './gameplay.js';
import { lightProbe, createOfficeRenderer } from './reflections.js';
import { createHaze, flashlightPattern } from './atmosphere.js';
import { drawFloorMap } from './floor-map.js';
import { buildingRoute } from './hall-route.js';
import { floorAccents } from './landmarks.js';
import { createWeather } from './weather.js';
import { createHeldFlashlight } from './flashlight.js';
import { createFilmTrack } from './film-track.js';
import { connectLan } from './lan-client.js';
import { createLanSession } from './lan-session.js';
import { createLanAvatars } from './lan-avatars.js';
import { createScareVisual } from './scare-visual.js';
import { createFloorMonsters } from './monsters.js';
import { graphicsPresets, initialQuality, usesDirectRendering, renderPixelRatio } from './graphics.js';

const $ = id => document.getElementById(id);
const canvas = $('view');
const saveKey = 'after-shift.save.v1';
const settings = read('after-shift.options');
let quality=initialQuality(settings?.quality,navigator);
let tapeLook=settings?.tapeLook===true;
let showRoute=settings?.showRoute===true;
let renderer;
try { renderer = new THREE.WebGLRenderer({canvas, powerPreference:quality==='integrated'?'default':'high-performance'}); }
catch { $('new').textContent = 'Для игры требуется WebGL 2'; throw new Error('WebGL 2 unavailable'); }
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
if(quality!=='integrated')lightProbe(renderer,scene);
let officeEnvironment=scene.environment;
scene.background=new THREE.Color(0x090d11);
scene.fog=new THREE.FogExp2(0x101b23,.043);
const camera = new THREE.PerspectiveCamera(68,1,.05,95);
camera.rotation.order = 'YXZ';
scene.add(camera);
const torch = new THREE.SpotLight(0xffefdb,94,23,.46,.54,2);
torch.map = flashlightPattern();
torch.position.set(.13,-.14,-.12);
torch.target.position.set(.02,-.06,-6);
torch.shadow.camera.near = .15;
torch.shadow.bias = -.00025;
torch.shadow.normalBias = .018;
camera.add(torch,torch.target);
const world = buildWorld(scene);
const filmTrack=createFilmTrack(scene);
const avatars = createLanAvatars(scene,world);
const scareVisual=createScareVisual(renderer);
const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
const vignette=document.querySelector('.vignette');
const updateHaze = createHaze(scene);
const weather = createWeather(scene,{onThunder:()=>game?.thunder()});
const renderOffice = createOfficeRenderer(renderer,scene,camera);
const poseFlashlight = createHeldFlashlight(camera,torch);
const player = {...world.spawn,yaw:Math.PI/2};
const keys = new Set();
let pitch = 0, mode = 'menu', game, previous = 0, age = 0, toastUntil = 0;
let target = null, checkpoint = null, eyeHeight = 1.6, drag = false;
let modalSerial=0, cancelModal=null, lastYaw=0, lastPitch=0, stride=0, headBob=0;
let sensitivity = 1, needsRender = true;
const levels={music:.65,ambience:.9,effects:.9,scares:.8};
let lan=null, controls={}, lastLanTick=0;
let scare=null, queuedScare=null;
let pursuitVignette=0;
let nextFrame=0, renderScale=1, measuredFrames=0, measuredTime=0;
function read(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } }
function store(key,value) { try {localStorage.setItem(key,JSON.stringify(value)); return true;} catch {return false;} }
sensitivity = Number(settings?.sensitivity) || sensitivity;
for(const name of Object.keys(levels)){
  const value=settings?.levels?.[name]??settings?.[name];
  if(Number.isFinite(value))levels[name]=THREE.MathUtils.clamp(value,0,1);
}
function applyRenderSize(){
  const ratio=renderPixelRatio(quality,innerWidth,innerHeight,devicePixelRatio,renderScale);
  renderer.setDrawingBufferSize(innerWidth,innerHeight,ratio);
}
function resize() {
  needsRender = true;
  renderScale=1;measuredFrames=0;measuredTime=0;nextFrame=0;
  camera.aspect = innerWidth/innerHeight;
  camera.far=quality==='integrated'?64:95;
  camera.updateProjectionMatrix();
  applyRenderSize();
  renderer.shadowMap.enabled = !usesDirectRendering(quality);
  torch.castShadow = renderer.shadowMap.enabled;
  if(usesDirectRendering(quality) && torch.shadow.map){
    torch.shadow.map.dispose();
    torch.shadow.map=null;
  }
  const shadowSize=quality==='high'?1024:512;
  if(torch.shadow.mapSize.x!==shadowSize){
    torch.shadow.map?.dispose();
    torch.shadow.map=null;
    torch.shadow.mapSize.set(shadowSize,shadowSize);
  }
}
window.addEventListener('resize',resize);
resize();
function notify(message) { $('toast').textContent = message; toastUntil = performance.now()+5500; }
function snapshot() {
  if (!game || lan) return;
  checkpoint = {layoutVersion:2,player:{...player},pitch,state:game.serialize(),world:world.serialize?.()};
  const persisted=store(saveKey,checkpoint);
  if (!persisted) notify('Контрольная точка доступна до закрытия страницы.');
  return persisted;
}
function button(text,action,primary=false) {
  const b = document.createElement('button'); b.type='button'; b.textContent=text;
  if (primary) b.className='primary';
  b.onclick=action; $('panel').append(b); return b;
}
function paragraph(text) {const p=document.createElement('p'); p.textContent=text; $('panel').append(p);}
function modal(title,nextMode) {
  modalSerial++;cancelModal=null;scare=null;
  mode=nextMode; keys.clear(); drag=false;
  if(mode==='story' || mode==='code')game?.resumeAudio();
  else game?.pause();
  if(document.pointerLockElement) document.exitPointerLock();
  $('panel').replaceChildren(); $('panel').onsubmit=e=>e.preventDefault();
  const h=document.createElement('h2'); h.textContent=title; $('panel').append(h);
  if(!$('dialog').open) $('dialog').showModal();
}
function closeDialog(){cancelModal=null;if($('dialog').open) $('dialog').close();}
function run(){
  closeDialog(); mode='play'; $('hud').hidden=false; $('menu').hidden=true;
  const fallback=()=>notify('Для обзора удерживайте левую кнопку мыши или используйте стрелки.');
  try {
    if(canvas.requestPointerLock)canvas.requestPointerLock()?.catch(fallback);
    else fallback();
  } catch {fallback();}
}
function menu(){
  scare=null;queuedScare=null;
  pursuitVignette=0;vignette.style.removeProperty('--pursuit');
  lan?.close();lan=null;avatars.clear();$('lan-status').hidden=true;
  closeDialog(); mode='menu'; keys.clear(); game?.pause(); game?.dispose(); game=null;
  if(document.pointerLockElement) document.exitPointerLock();
  $('menu').hidden=false; $('hud').hidden=true; $('continue').hidden=!(checkpoint || read(saveKey));
}
function newShift(){
  if(!(checkpoint || read(saveKey)))return start();
  modal('Начать заново?','restart');
  paragraph('Новая смена заменит контрольную точку одиночной игры.');
  cancelModal=menu;
  button('Отмена',menu);
  button('Начать заново',()=>start(),true);
}
function resolveModal(callback,value){
  const serial=modalSerial;
  game?.resumeAudio();
  callback?.(value);
  if(serial===modalSerial)run();
}
function readStory({title,lines,recording},callback){
  modal(title,'story');
  for(const text of lines)paragraph(text);
  if(recording)button('Воспроизвести запись',()=>game.replay(recording,lines));
  const close=()=>resolveModal(callback);
  cancelModal=close;button('Закрыть',close,true);
}
function showSnapshot({caption,slots}){
  const figure=document.createElement('figure');
  figure.className='mission-snapshot';
  const title=document.createElement('figcaption');
  title.textContent=caption;
  const list=document.createElement('ol');
  list.setAttribute('role','list');
  for(const {item,mark,symbol} of slots){
    const slot=document.createElement('li');
    const marker=document.createElement('span');
    marker.textContent=symbol;
    marker.setAttribute('role','img');
    marker.setAttribute('aria-label',mark);
    slot.append(marker,item);
    list.append(slot);
  }
  figure.append(title,list);
  $('panel').append(figure);
}
const securityFeeds={
  west:{from:[21.54,6.36,31.42],at:[21.54,4.9,24.5]},
  east:{from:[62.85,6.43,31.9],at:[65.9,4.13,30.0]},
  lift:{from:[47.55,6.43,27.2],at:[49.45,4.48,23.75]},
};
const securityCamera=new THREE.PerspectiveCamera(73,1,.05,47);
let recordedFigure;
// The same figure is caught by two cameras. Cut between fixed positions
// instead of letting it walk through the desks when the tape skips.
let monitorTime=0;
function monitorLoop(dt){
  monitorTime=(monitorTime+dt)%41;
  const cut=monitorTime>28 && monitorTime<29.45?2:
    monitorTime>16 && monitorTime<18?1:monitorTime>7 && monitorTime<9.5?0:-1;
  if(cut<0 || reducedMotion.matches || mode!=='menu'){
    recordedFigure?.body.removeFromParent();
    return false;
  }
  recordedFigure??=createFloorMonsters(4);
  const {body}=recordedFigure;
  if(!body.parent)scene.add(body);
  const [x,z]=[[1.10,12.05],[3.95,11.13],[6.81,10.21]][cut];
  body.visible=true;
  body.position.set(x,7.2,z);
  body.rotation.y=Math.atan2(camera.position.x-x,camera.position.z-z);
  recordedFigure.animate(monitorTime,false);
  return true;
}
function showSecurityFeed(feed,slots){
  if(!Object.hasOwn(securityFeeds,feed))return;
  const {from,at}=securityFeeds[feed];
  const frame=document.createElement('canvas');
  frame.className='security-frame';
  frame.width=640;frame.height=300;
  frame.setAttribute('role','img');
  frame.setAttribute('aria-label','Кадр выбранной камеры наблюдения на четвёртом этаже');
  securityCamera.aspect=canvas.width/canvas.height;
  securityCamera.updateProjectionMatrix();
  securityCamera.position.set(...from);
  securityCamera.lookAt(...at);
  const lit=torch.visible;
  const occupants=lan?.host?[player,...lan.peers]:[player];
  const ctx=frame.getContext('2d');
  const exposure=renderer.toneMappingExposure;
  const present=scene.children.filter(o=>o.visible && ['floor-monster','lan-players','film-track'].includes(o.name));
  // Replay at fixed positions, independent of the current monster and team.
  if(feed==='west')recordedFigure??=createFloorMonsters(4);
  const recording=feed==='west'?recordedFigure:null;
  const frames=[];
  try{
    torch.visible=false;
    for(const node of present)node.visible=false;
    if(recording)scene.add(recording.body);
    world.update(0,{x:from[0],y:3.6,z:from[2]},game.officeLit,quality,occupants);
    const height=Math.min(canvas.height,canvas.width*frame.height/frame.width);
    for(let i=0;i<3;i++){
      renderer.toneMappingExposure=feed==='east'?[.75,2.1,2.1][i]:feed==='lift'?[2,1.1,.92][i]:2.2;
      if(recording){
        const z=[25.2,28.35,30][i];
        recording.body.position.set(21.54,3.6+(31.1-z)*1.8/7,z);
        recording.body.rotation.y=i===0?Math.PI:0;
        recording.body.visible=true;
        recording.animate(i*.42,true,i===2);
      }
      renderer.render(scene,securityCamera);
      const snap=document.createElement('canvas');
      snap.width=frame.width;snap.height=frame.height;
      snap.getContext('2d').drawImage(canvas,0,(canvas.height-height)/2,canvas.width,height,0,0,frame.width,frame.height);
      frames.push(snap);
    }
  }finally{
    renderer.toneMappingExposure=exposure;
    recording?.body.removeFromParent();
    for(const node of present)node.visible=true;
    world.update(0,player,game.officeLit,quality,occupants);
    torch.visible=lit;needsRender=true;
  }
  $('panel').append(frame);
  const timeline=document.createElement('div');
  timeline.className='security-time';
  $('panel').append(timeline);
  const caption=document.createElement('p');
  caption.setAttribute('aria-live','polite');
  $('panel').append(caption);
  const pick=i=>{
    ctx.drawImage(frames[i],0,0);
    caption.textContent=slots?.[i]?.item??'';
    ctx.fillStyle='#06141338';
    for(let y=0;y<frame.height;y+=4)ctx.fillRect(0,y,frame.width,1);
    ctx.fillStyle='#091414cb';ctx.fillRect(14,14,252,31);
    ctx.font='bold 20px monospace';ctx.fillStyle='#d2e6d3';
    ctx.fillText('КАМ. 0'+(Object.keys(securityFeeds).indexOf(feed)+1)+'   03:17:1'+(i+1),26,36);
    [...timeline.children].forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
  };
  for(let i=0;i<3;i++)timeline.append(button('03:17:1'+(i+1),()=>pick(i)));
  pick(0);
}
function chooseStory({title,lines,options,snapshots,cameraFeed,gridMask},callback){
  modal(title,'story');
  showSecurityFeed(cameraFeed,snapshots?.[0]?.slots);
  if(!cameraFeed)for(const snapshot of snapshots??[])showSnapshot(snapshot);
  for(const text of lines)paragraph(text);
  if(Number.isInteger(gridMask)){
    const grid=document.createElement('div');
    grid.className='contact-grid';
    $('panel').append(grid);
    for(const {value,label} of options.slice(0,9)){
      const lit=Boolean(gridMask & (1<<value));
      const key=button((lit?'● ':'○ ')+label,()=>resolveModal(callback,value));
      key.setAttribute('aria-pressed',String(lit));
      key.setAttribute('aria-label','Контакт '+label+(lit?', горит':', погашен'));
      grid.append(key);
    }
    options=options.slice(9);
  }
  for(const option of options)button(option.label,()=>resolveModal(callback,option.value));
  cancelModal=()=>resolveModal(callback);
  button('Отойти',cancelModal);
}
function codeStory(prompt,callback){
  modal('Код доступа','code');paragraph(prompt);
  const field=document.createElement('input');field.inputMode='numeric';field.maxLength=8;field.autocomplete='off';field.setAttribute('aria-label','Код доступа');$('panel').append(field);
  const submit=()=>resolveModal(callback,field.value.trim());
  cancelModal=()=>resolveModal(callback);
  button('Ввести',submit,true);button('Отойти',cancelModal);$('panel').onsubmit=e=>{e.preventDefault();submit();};field.focus();
}
function endStory(title,text){
  modal(title,'end');paragraph(text);button('В главное меню',menu,true);
}
function presentScare(floor,kind,after,scenarioId){
  if(kind!=='caught' && (mode!=='play' || scare))return;
  if(kind==='caught'){
    queuedScare=null;
    closeDialog();
    mode='scare';keys.clear();drag=false;
    $('hud').hidden=true;
    if(document.pointerLockElement)document.exitPointerLock();
  }
  scare={floor:floor??world.floorAt(player.y),kind,started:performance.now(),
    duration:kind==='caught'?1450:kind==='ambush'?950:450,after,scenarioId};
  game.scareAudio(kind,scare.floor);
}
function ambush(floor,kind,id){
  if(!queuedScare)presentScare(floor,kind,null,id);
}
function queueScare(floor){
  queuedScare={floor:floor??world.floorAt(player.y),delay:.65};
}
function showCaught(floor,reason){
  presentScare(floor,'caught',()=>{
    modal('Вас нашли','caught');
    paragraph(reason==='witnessedHide'?'Существо видело, как вы спрятались.':'Шаги умолкли прямо за спиной.');
    button('С контрольной точки',()=>start(checkpoint || read(saveKey)),true);
    button('В меню',menu);
  });
}
function respawnLan(floor,reason){
  game.resetLocal();
  Object.assign(player,world.spawn,{yaw:Math.PI/2});
  pitch=0;eyeHeight=1.6;target=null;controls={};needsRender=true;
  presentScare(floor,'caught',()=>{
    modal('Вас нашли','caught');
    if(reason==='witnessedHide')paragraph('Существо видело, как вы спрятались.');
    paragraph('Вы вернулись к началу обхода. Найденные предметы и прогресс остались у команды.');
    button('Продолжить',run,true);button('Покинуть комнату',menu);
  });
}
function lanStatus(message){
  const status=$('lan-status');
  status.hidden=!lan;
  const text=lan?(message || 'Комната '+lan.code+' · '+lan.size+'/4'):'';
  if(status.textContent!==text)status.textContent=text;
  const memberList=$('lan-members');
  if(lan && memberList){
    const names=lan.members.map(({id,name})=>id===lan.id?name+' (вы)':name).join(', ');
    if(memberList.textContent!==names)memberList.textContent=names;
  }
}
function localPose(){
  return {...player,pitch,floor:world.floorAt(player.y),crouch:!!controls.crouch,
    moving:mode==='play' && !!controls.moving,running:mode==='play' && !!controls.running,
    hidden:game.hidden || mode==='caught' || mode==='scare',flashlight:game.flashlight};
}
function lanMenu(disconnectedMessage){
  modal('Локальная сеть','lan');
  paragraph('Откройте игру по одному сетевому адресу. Создайте комнату или введите код, который сообщил ведущий.');
  const field=(labelText,name,limit)=>{
    const label=document.createElement('label');label.textContent=labelText;
    const input=document.createElement('input');input.name=name;input.maxLength=limit;input.autocomplete='off';
    label.append(input);$('panel').append(label);return input;
  };
  const name=field('Имя игрока','player',24);
  name.value=read('after-shift.lan.name')||'';
  const room=field('Код комнаты','room',6);
  room.autocapitalize='characters';room.spellcheck=false;
  const message=document.createElement('p');message.className='lan-message';message.setAttribute('role','status');
  message.textContent=disconnectedMessage||'';$('panel').append(message);
  const connect=async kind=>{
    const serial=modalSerial;
    const code=room.value.trim().toUpperCase();
    if(kind==='join' && code.length!==6){message.textContent='Введите код из шести символов.';room.focus();return;}
    create.disabled=join.disabled=true;message.textContent='Подключение…';
    try {
      const connection=await connectLan(kind,{name:name.value.trim(),code});
      if(mode!=='lan' || serial!==modalSerial){connection.close();return;}
      store('after-shift.lan.name',name.value.trim());
      lan=createLanSession(connection,world,{
        notify,read:readStory,choose:chooseStory,code:codeStory,caught:respawnLan,end:endStory,status:lanStatus,
        glimpse:floor=>presentScare(floor,'glimpse'),shock:queueScare,ambush,
        networkTick(){
          if(!document.hidden)return;
          const now=performance.now(),dt=Math.min(.3,(now-lastLanTick)/1000);
          lastLanTick=now;
          for(let remaining=dt;remaining>0;remaining-=.05)advanceLan(Math.min(.05,remaining));
        },
        disconnected(reason){menu();lanMenu(reason);},
      });
      start();
      lanStatus();
      if(lan.host)roomInfo(true);
      lan.start(game,localPose);
    }catch(error){
      if(mode!=='lan' || serial!==modalSerial)return;
      create.disabled=join.disabled=false;
      message.textContent=error.status?error.message:'Не удалось связаться с сервером игры.';
    }
  };
  const create=button('Создать комнату',()=>connect('create'),true);
  const join=button('Подключиться',()=>connect('join'));
  $('panel').onsubmit=e=>{e.preventDefault();if(!join.disabled)connect('join');};
  cancelModal=menu;button('Назад',menu);
}
function roomInfo(created=false){
  modal('Комната',created?'lobby':'room');
  const code=document.createElement('p');code.className='lan-code';code.textContent=lan.code;$('panel').append(code);
  paragraph('Передайте код игрокам, открывшим тот же сетевой адрес.');
  const members=document.createElement('p');members.id='lan-members';$('panel').append(members);lanStatus();
  cancelModal=run;
  button(created?'Начать обход':'Продолжить',run,true);
  button('Покинуть комнату',menu);
}
function start(saved){
  scare=null;queuedScare=null;target=null;
  recordedFigure?.body.removeFromParent();
  monitorTime=0;
  $('toast').textContent='';
  pursuitVignette=0;vignette.style.removeProperty('--pursuit');
  game?.dispose(); game=null;
  const samePlan = saved?.layoutVersion === 2;
  world.reset(samePlan ? saved.world : undefined);
  const resumePosition = samePlan && world.canStand(saved.player);
  const savedHeight = saved?.player?.y;
  const oldFloor = world.floorAt(Number.isFinite(savedHeight) ? savedHeight : 0);
  const arrival = resumePosition ? saved.player
    : oldFloor > 3 ? world.liftTo(player,oldFloor) : world.spawn;
  Object.assign(player,{yaw:Math.PI/2},arrival || world.spawn);
  if(!saved){
    const door=world.targets.find(t=>t.type==='door' && t.room==='302');
    player.yaw=Math.atan2(player.x-door.x,player.z-door.z);
  }
  if(lan && !lan.host){
    const offset=Math.min(.9,.38*(lan.size-1));
    Object.assign(player,world.move(player.x,player.z,player.y,0,offset));
  }
  if(!Number.isFinite(player.yaw)) player.yaw=Math.PI/2;
  pitch=resumePosition && Number.isFinite(saved.pitch) ? saved.pitch : 0;
  eyeHeight=1.6;lastYaw=player.yaw;lastPitch=pitch;headBob=0;controls={};lastLanTick=performance.now();
  game=createGameplay(world,scene,lan?.gameplayUi??{
    notify,checkpoint:snapshot,read:readStory,choose:chooseStory,
    code:codeStory,
    caught:(_,floor,reason)=>showCaught(floor,reason),
    glimpse:floor=>presentScare(floor,'glimpse'),shock:queueScare,ambush,
    end:endStory,
  },{replica:lan&&!lan.host,cooperative:lan?.host});
  if(game.setLevels)game.setLevels(levels);
  else game.setMusic(levels.music);
  if(lan?.host){$('hud').hidden=false;$('menu').hidden=true;mode='room';}
  else run();
  game.start(saved?.state);
  if(resumePosition) checkpoint=saved; else snapshot();
  if(saved && !resumePosition)notify('Вы вернулись в коридор своего этажа. Инвентарь и сюжетный прогресс восстановлены.');
}
function chooseFloor(current){
  if(!game.power){notify('Лифт обесточен. Между этажами можно пройти по лестнице.');return;}
  modal('Лифт','lift');
  paragraph('Вы на '+current+'-м этаже. Выберите этаж назначения.');
  for(const floor of [3,4,5]){
    if(floor===current)continue;
    button('Этаж '+floor,()=>{
      const destination=world.liftTo(player,floor);
      if(!destination){run();notify('Лифт недоступен.');return;}
      Object.assign(player,destination);
      pitch=0;target=null;run();game.arriveByLift(player);
      notify('Этаж '+floor);snapshot();
    });
  }
  button('Отойти',run);
}
function pause(){
  modal(lan?'Меню игрока':'Пауза','pause');paragraph(game.objective);
  button('Продолжить',run,true);
  if(lan){
    paragraph('Обход команды продолжается.');
    button('Код комнаты',()=>roomInfo());button('Настройки',()=>options(true));button('Покинуть комнату',menu);
    return;
  }
  const saveButton=button('Сохранить',()=>{
    saveButton.textContent=snapshot()?'Сохранено':'Сохранено до закрытия страницы';
    saveButton.disabled=true;
  });
  button('Настройки',()=>options(true));button('В меню',menu);
}
function showMap(floor=world.floorAt(player.y)){
  modal('План корпуса','map');
  const current=world.floorAt(player.y);
  const taskFloor=game.objectiveRoom==='exit'?3:Number(game.objectiveRoom?.[0]);
  const tabs=document.createElement('div');tabs.className='map-tabs';
  $('panel').append(tabs);
  for(const n of [3,4,5]){
    const b=button('Этаж '+n,()=>showMap(n));
    b.style.setProperty('--floor-color',floorAccents[n]);
    if(n===taskFloor)b.classList.add('map-destination');
    b.setAttribute('aria-pressed',String(n===floor));tabs.append(b);
  }
  const missions=game.sideObjectives.filter(mission=>mission.floor===floor);
  const viewport=document.createElement('div');viewport.className='map-viewport';
  const completed=new Set(game.mainObjectives.filter(entry=>entry.completed).map(entry=>entry.room));
  const guidance=document.createElement('p');
  guidance.className='map-guidance';
  const draw=()=>{
    const route=showRoute && buildingRoute(current,player,world.roomAt(player),game.objectiveRoom,game.environment,{
      power:game.power,canStand:world.canStand,
    });
    viewport.replaceChildren(drawFloorMap(floor,player,current,game.objectiveRoom,world.targets,missions,game.environment,{
      completed,peers:lan?.peers,route,
    }));
    const via={west:'Западная лестница',east:'Восточная лестница',lift:'Лифт'}[route?.transfer];
    guidance.textContent=via ? via+' → этаж '+taskFloor+(game.power?'':' · Лифт обесточен')
      :current!==taskFloor ? (game.power?'Смените этаж на лестнице или в лифте.':'Лифт обесточен. Воспользуйтесь лестницей.')
      :showRoute && !route && game.objectiveRoom===world.roomAt(player) ? 'Вы на месте. Осмотрите помещение.' : '';
    guidance.hidden=!guidance.textContent;
  };
  draw();
  const path=button('Маршрут',()=>{
    showRoute=!showRoute;
    store('after-shift.options',{...read('after-shift.options'),showRoute});
    path.setAttribute('aria-pressed',String(showRoute));
    draw();
  });
  path.setAttribute('aria-pressed',String(showRoute));
  tabs.append(path);
  const zoom=button('Увеличить',()=>{
    const expanded=viewport.classList.toggle('zoomed');
    zoom.textContent=expanded?'Весь этаж':'Увеличить';zoom.setAttribute('aria-pressed',String(expanded));
  });
  tabs.append(zoom);
  $('panel').append(viewport);
  paragraph('▲ Вы на '+current+'-м этаже'+(lan?'  ·  Синие точки — напарники':'')+'   /   ЛК — лестница, Л — лифт, З — зарядка, Т — телефон');
  paragraph('◆ Этаж '+taskFloor+'   /   '+game.objective);
  $('panel').append(guidance);
  for(const mission of missions){
    paragraph((mission.completed?'Выполнено':'Побочное задание')+' · '+mission.label+' · '+mission.room);
  }
  button('Закрыть',run,true);
}
function options(inGame){
  modal('Настройки','settings'); const parent=$('panel');
  const label=document.createElement('label');label.textContent='Графика';const select=document.createElement('select');
  for(const [value,title] of Object.entries(graphicsPresets))select.add(new Option(title,value));
  select.value=quality; label.append(select);parent.append(label);
  const sens=document.createElement('label');sens.textContent='Чувствительность мыши';const slider=document.createElement('input');
  slider.type='range';slider.min='.4';slider.max='2';slider.step='.1';slider.value=sensitivity;sens.append(slider);parent.append(sens);
  const saveOptions=()=>store('after-shift.options',{quality,sensitivity,levels,tapeLook,showRoute});
  const tapeLabel=document.createElement('label');
  tapeLabel.className='check-option';
  const tape=document.createElement('input');
  tape.type='checkbox';tape.checked=tapeLook;
  tapeLabel.append(tape,'Эффект видеокассеты');parent.append(tapeLabel);
  tape.onchange=()=>{tapeLook=tape.checked;saveOptions();needsRender=true;};
  for(const [name,text] of [['music','Громкость музыки'],['ambience','Громкость окружения'],['effects','Громкость эффектов'],['scares','Громкость скримеров']]){
    const label=document.createElement('label');label.textContent=text;
    const volume=document.createElement('input');
    volume.type='range';volume.min='0';volume.max='1';volume.step='.05';volume.value=levels[name];
    volume.oninput=()=>{
      levels[name]=Number(volume.value);
      if(game?.setLevels)game.setLevels(levels);
      else game?.setMusic(levels.music);
      saveOptions();
    };
    label.append(volume);parent.append(label);
  }
  select.onchange=()=>{
    quality=select.value;
    if(quality==='integrated')scene.environment=null;
    else {
      if(!officeEnvironment){lightProbe(renderer,scene);officeEnvironment=scene.environment;}
      scene.environment=officeEnvironment;
    }
    saveOptions();resize();
  };
  slider.oninput=()=>{sensitivity=Number(slider.value);saveOptions();};
  paragraph('WASD — движение, мышь или стрелки — обзор, Shift — бег, C — приседание. E — взаимодействие, F — фонарь, M — план этажей, I — инвентарь.');
  button('Готово',()=>inGame?pause():menu(),true);
}
function inventory(){
  modal('Инвентарь','inventory');for(const item of game.inventory) paragraph(item);
  if(!game.inventory.length)paragraph('Карманы пусты.');
  paragraph(game.objective);
  if(game.mainObjectives.length)button('Журнал заданий',showObjectives);
  if(game.casebook?.length)button('Журнал смены',showCasebook);
  button('Закрыть',run,true);
}
function showObjectives(){
  modal('Журнал заданий','story');
  const list=document.createElement('ol');
  for(const entry of game.mainObjectives){
    if(!entry.completed && !entry.current)continue;
    const item=document.createElement('li');
    item.textContent=entry.label+(entry.room==='exit'?'':' · '+entry.room);
    if(entry.current)item.setAttribute('aria-current','step');
    else item.className='completed-objective';
    list.append(item);
  }
  $('panel').append(list);
  cancelModal=inventory;
  button('К инвентарю',inventory,true);
}
function showCasebook(){
  modal('Журнал смены','story');
  for(const entry of game.casebook)button(entry.title,()=>readStory(entry,showCasebook));
  cancelModal=inventory;
  button('К инвентарю',inventory,true);
}
$('dialog').addEventListener('cancel',e=>{
  e.preventDefault();
  if(cancelModal)cancelModal();
  else if(['inventory','pause','lift','map'].includes(mode))run();
  else if(mode==='settings')game?pause():menu();
});
$('new').disabled=false;$('new').textContent='Начать смену';$('new').onclick=newShift;$('continue').onclick=()=>start(checkpoint || read(saveKey));$('settings').onclick=()=>options(false);menu();
$('lan').disabled=false;$('lan').onclick=()=>lanMenu();
document.addEventListener('keydown',e=>{
  if(mode==='map' && e.code==='KeyM'){e.preventDefault();if(!e.repeat)run();return;}
  if(mode==='inventory' && e.code==='KeyI'){e.preventDefault();if(!e.repeat)run();return;}
  if(mode!=='play')return;
  e.preventDefault(); keys.add(e.code); if(e.repeat)return;
  if(e.code==='Escape')pause();
  if(e.code==='KeyI')inventory();
  if(e.code==='KeyM')showMap();
  if(e.code==='KeyF')game.toggleLight();
  if(e.code==='KeyE'){
    const wasHidden=game.hidden;
    if(!game.hidden && target?.type==='lift')chooseFloor(target.floor);
    else if(lan)lan.interact(game.hidden?null:target);
    else game.interact(game.hidden?null:target);
    if(!wasHidden && game.hidden && game.objectiveType==='inspection' && world.roomAt(player)==='403'){
      player.yaw=Math.PI;pitch=.06;
    }
  }
});
document.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>{keys.clear();if(mode==='play')pause();});
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement && mode==='play')pause();});
canvas.addEventListener('mousedown',()=>{drag=true;});window.addEventListener('mouseup',()=>drag=false);
document.addEventListener('mousemove',e=>{if(mode!=='play'||(!document.pointerLockElement&&!drag))return;player.yaw-=e.movementX*.002*sensitivity;pitch=THREE.MathUtils.clamp(pitch-e.movementY*.002*sensitivity,-1.45,1.45);});
const direction=new THREE.Vector3(), delta=new THREE.Vector3();
function aimAt(){
  camera.getWorldDirection(direction);let best=null, bestScore=Infinity;
  for(const t of world.targets){
    if(t.floor!==world.floorAt(player.y))continue;
    if(t.campaignOnly && !game.chapter)continue;
    delta.set(t.x-camera.position.x,t.y-camera.position.y,t.z-camera.position.z);
    const dist=delta.length();if(dist>2.65 || dist<.05)continue;
    const align=delta.multiplyScalar(1/dist).dot(direction); const score=dist*.12+(1-align)*5;
    if(align>.91 && score<bestScore && (world.visibleTarget?.(player,t) ?? true)){best=t;bestScore=score;}
  }return best;
}
function advanceLan(dt){
  if(!lan.host || lan.ended)return;
  const peers=lan.peers;
  game.update(dt,player,{id:lan.id,inactive:true,
    protected:lan.protected || mode==='lobby' || mode==='caught' || mode==='scare',peers});
  world.update(dt,player,game.officeLit,quality,[player,...peers]);
}
function frame(stamp){
  requestAnimationFrame(frame);
  if(quality==='integrated'){
    const interval=1000/(game?30:15);
    if(!needsRender && stamp+2<nextFrame)return;
    nextFrame=Math.max(stamp,nextFrame+interval);
    if(nextFrame-stamp<interval/2)nextFrame=stamp+interval;
  }
  const frameTime=stamp-previous, dt=Math.min(.05,frameTime/1000);previous=stamp;age+=dt;
  if(game && lan){
    lastLanTick=stamp;
    avatars.update(lan.players,lan.id,dt,player);
    lan.syncMonsters(dt);
    if(mode!=='play')advanceLan(dt);
  }
  if(mode==='scare' && scare){
    const progress=Math.max(0,stamp-scare.started)/scare.duration;
    if(progress<1){needsRender=false;scareVisual.render(scare.floor,'caught',progress,reducedMotion.matches);return;}
    const after=scare.after;
    scare=null;
    after();
    needsRender=true;
  }
  if(mode==='story' || mode==='code')game?.inspectAudio(dt);
  if(game && mode!=='play' && !needsRender)return;
  if(quality==='integrated' && mode==='play' && !scare && frameTime>0 && frameTime<250 && renderScale>.64){
    measuredTime+=frameTime;
    measuredFrames++;
    if(measuredTime>=1500){
      if(measuredTime/measuredFrames>40){
        renderScale=Math.max(.64,renderScale-.12);
        applyRenderSize();
      }
      measuredFrames=0;measuredTime=0;
    }
  }
  needsRender=false;
  if(mode==='play'){
    const held=k=>Number(keys.has(k));
    player.yaw+=(held('ArrowLeft')-held('ArrowRight'))*dt*1.7;
    pitch=THREE.MathUtils.clamp(pitch+(held('ArrowUp')-held('ArrowDown'))*dt*1.45,-1.45,1.45);
    const crouch=keys.has('KeyC');
    const running=!crouch && !!(held('ShiftLeft')||held('ShiftRight'));
    const x=held('KeyD')-held('KeyA'),z=held('KeyS')-held('KeyW'),n=Math.hypot(x,z);
    const ox=player.x,oz=player.z;
    if(n && !game.hidden){const step=dt*(crouch?1.05:running?PLAYER_SPRINT_SPEED:2.55)/n, c=Math.cos(player.yaw),s=Math.sin(player.yaw);
      Object.assign(player,world.move(player.x,player.z,player.y,(x*c+z*s)*step,(-x*s+z*c)*step));}
    const moving=Math.hypot(player.x-ox,player.z-oz)>.0005;
    controls={moving,running:running&&moving,crouch,pitch};
    const peers=lan?.host?lan.peers:[];
    game.update(dt,player,lan?.host?{...controls,id:lan.id,protected:lan.protected,peers}:controls);
    if(mode==='scare'){
      scareVisual.render(scare.floor,'caught',0,reducedMotion.matches);
      return;
    }
    eyeHeight=THREE.MathUtils.damp(eyeHeight,game.hidden?.61:crouch?.94:1.6,10,dt);
    pursuitVignette=THREE.MathUtils.damp(pursuitVignette,game.pursuitPressure,5,dt);
    const panic=reducedMotion.matches?0:pursuitVignette;
    const heartbeat=.84+.16*Math.sin(age*12);
    vignette.style.setProperty('--pursuit',(pursuitVignette*(reducedMotion.matches?1:heartbeat)).toFixed(3));
    stride+=dt*(running?15.6:crouch?7.3:10.1);
    headBob=THREE.MathUtils.damp(headBob,moving?running?.036:crouch?.009:.019:0,7,dt);
    camera.position.set(player.x+Math.cos(player.yaw)*Math.sin(stride)*headBob*.4,
      player.y+eyeHeight+Math.cos(stride*2)*headBob,player.z-Math.sin(player.yaw)*Math.sin(stride)*headBob*.4);
    if(game.hideView)camera.position.copy(game.hideView);
    const shake=scare?.kind==='ambush' && !reducedMotion.matches?
      Math.exp(-Math.abs(stamp-scare.started-160)/69):0;
    camera.rotation.set(pitch+shake*.038*Math.sin(stamp*.085),player.yaw,
      Math.sin(stride)*headBob*.18+Math.sin(age*8)*panic*.014+shake*.054*Math.cos(stamp*.068),'YXZ');
    poseFlashlight(dt,{moving,running,crouch,hidden:game.hidden,lit:game.flashlight,turn:player.yaw-lastYaw,look:pitch-lastPitch});
    lastYaw=player.yaw;lastPitch=pitch;camera.updateMatrixWorld();
    const inspecting=game.hidden && game.objectiveType==='inspection' && world.roomAt(player)==='403';
    target=aimAt();$('prompt').textContent=inspecting?'':game.hidden?'E　 Выйти из укрытия':target?'E　 '+target.label:'';
    $('hud').classList.toggle('inspection',inspecting);
    $('objective').textContent=game.objective;$('battery').textContent='Фонарь　'+Math.round(game.battery)+'%　'+(game.flashlight?'ВКЛ':'ВЫКЛ');
    $('chapter').textContent=game.chapter?game.chapter+' / '+game.chapterCount+' · '+game.chapterTitle:'Задача';
    const scanning=game.environment?.scanning;
    $('objective').classList.toggle('scan-stop',scanning===true);
    $('objective').classList.toggle('scan-walk',scanning===false);
    const floor=world.floorAt(player.y);
    if($('level').dataset.floor!==String(floor)){
      $('level').dataset.floor=floor;
      $('level').textContent='0'+floor;
      $('hud').style.setProperty('--floor-color',floorAccents[floor]);
    }
    if(stamp>toastUntil)$('toast').textContent='';
    torch.visible=game.flashlight && !game.hidden;
    world.update(dt,player,game.officeLit,quality,lan?(lan.host?[player,...peers]:[]):undefined,shake<.01?0:shake);
    if(mode==='play' && queuedScare && !scare && !game.hidden){
      queuedScare.delay-=dt;
      if(queuedScare.delay<=0){
        if(queuedScare.floor===world.floorAt(player.y))presentScare(queuedScare.floor,'glimpse');
        queuedScare=null;
      }
    }
    renderer.toneMappingExposure=THREE.MathUtils.damp(renderer.toneMappingExposure,game.flashlight?1:game.officeLit?.98:1.17,game.officeLit?2:.65,dt);
  }else if(!game){
    const {from,at}=world.menuView;
    camera.position.copy(from);
    camera.lookAt(at.x,at.y,at.z+Math.sin(age*.12)*.08);torch.visible=false;
    poseFlashlight(dt,{hidden:true,lit:false,turn:0,look:0});
    const interrupted=monitorLoop(dt);
    renderer.toneMappingExposure=interrupted?.66:1.08;
    world.update(dt,{x:from.x,y:from.y-1.6,z:from.z},true,quality);
    $('clock').textContent=interrupted?'03:17:12':new Date((21*3600+48*60+age)*1000).toISOString().slice(11,19);
  }
  updateHaze(quality);
  filmTrack(game?.environment,world.floorAt(player.y));
  weather.update(dt,camera,quality);
  renderOffice(quality,tapeLook,reducedMotion.matches?0:age);
  if(scare && scare.kind!=='caught'){
    const progress=Math.max(0,stamp-scare.started)/scare.duration;
    if(progress<1)scareVisual.render(scare.floor,scare.kind,progress,reducedMotion.matches,scare.scenarioId);
    else scare=null;
  }
}
requestAnimationFrame(frame);
window.addEventListener('pagehide',event=>{if(lan){if(event.persisted)menu();else lan.close();}});
