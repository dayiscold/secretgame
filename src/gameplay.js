import { createFloorMonsters } from './monsters.js';
import { createOfficeAudio } from './audio.js';
import { createCampaign } from './campaign.js';
import { createHorror, monsterSeesPlayer, MONSTER_SCREAM_DISTANCE, MONSTER_SCREAM_INTERVAL } from './horror.js';
import { createFinale } from './finale.js';
import { createPresence } from './presence.js';
import { createHorrorDirector } from './horror-director.js';
import { monsterState, showMonster } from './lan-monsters.js';

const CODE = '0317';
const objectives = [
  'Найдите запасной предохранитель в ящике стола · 301',
  'Установите предохранитель в щит · 401',
  'Прочитайте журнал ночной смены на терминале · 500',
  'Откройте кодом шкаф дежурного и заберите пропуск · 403',
  'Откройте выход на 3-м этаже. Можно вернуться за записью в 505.',
  'Доставьте запись к выходу на 3-м этаже',
];

const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const position = p => ({ x: p.x, y: p.y, z: p.z });
export const PLAYER_SPRINT_SPEED = 4.65;

export function createGameplay(world, scene, ui, {replica=false,cooperative=false}={}) {
  const entity = createFloorMonsters(), officeAudio = createOfficeAudio();
  const audio = cooperative ? {...officeAudio,play(event,point,floor,variant){
    officeAudio.play(event,point,floor,variant);
    if(point && event!=='step')ui.spatial?.(event,position(point),floor,variant);
  }} : officeAudio;
  const presence=createPresence(world,scene,officeAudio);
  const director=createHorrorDirector(world,scene,officeAudio,(floor,kind,id)=>ui.ambush?.(floor,kind,id));
  scene.add(entity.body);
  let campaign = null, horror = null, finale = null, finaleActive = false;
  let stage = 0, charge = 100, light = false, hidden = false, finished = false;
  let drawerKey = false, diagram = false, login = false;
  let trail = [], grace = 24, attention = 0, silence = 0, foot = 0, stalk = 0;
  let elapsed = 0, nextAnomaly = 32, pulse = 0, lastPlayer, session = 0;
  let nextScream = 0;
  let hideView = null, blackoutIn = 0;
  let nextCall = 0, obstructionTime = 0;
  let nextSightCheck = 0, lightVisible = false;
  let activeFloor = null;
  let pursuitPressure = 0;
  let staged=false;
  let refugeChase=false, acousticRoom;
  let pursuitId=null, lastEntityPosition=null, entityMoved=false;
  let replicaState=null, blackoutScareIn=6, glimpseCooldown=0, lastGlimpse=false, lastHunt=false, lungeCooldown=0;
  const floorAt = y => world.floorAt?.(y) ?? Math.min(5,Math.max(3,3+Math.round(y/3.6)));
  const power = () => campaign?.power ?? (stage>=2);
  const officeLit = () => campaign?.officeLit ?? (stage>=2 || blackoutIn>0);

  function retreat(player, delay) {
    entity.body.visible = false;
    trail = player ? [position(player)] : [];
    grace = delay; attention = 0; silence = 0; obstructionTime = 0;
    nextSightCheck = 0; lightVisible = false;
  }
  function start(saved = {}) {
    saved ||= {};
    session++;
    campaign?.dispose();
    campaign = null;
    horror?.reset();
    horror = null;
    finale?.setActive(false);
    finaleActive=false;
    staged=false;
    refugeChase=false;
    presence.reset();
    director.reset();
    stage = Number.isInteger(saved.stage) ? Math.min(5,Math.max(0,saved.stage)) : 0;
    drawerKey = saved.drawerKey === true || stage >= 1;
    diagram = saved.diagram === true || stage >= 2 || (saved.version === 1 && stage >= 1);
    login = saved.login === true || stage >= 3 || (saved.version === 1 && stage >= 2);
    if(saved.campaign || !saved.version && world.targets.some(t=>t.type==='shiftInbox')){
      campaign = createCampaign(saved.campaign,{
        world,ui,audio,end(title,text) {
          if(finished)return;
          finished=true;audio.pause();ui.end(title,text);
        },
      });
      horror=createHorror(world,entity,audio,ui);
      horror.reset();
    }else{
      if(drawerKey) world.targets.find(t=>t.type==='drawerKey')?.activate?.();
      if(login) world.targets.find(t=>t.type==='login')?.activate?.();
    }
    charge = Number.isFinite(saved.battery) ? Math.min(100,Math.max(0,saved.battery)) : 100;
    light = Boolean(saved.flashlight) && charge > 0;
    hidden = false; hideView = null; finished = false; elapsed = 0; foot = 0; stalk = 0;
    blackoutIn = campaign ? 0 : Number.isFinite(saved.blackoutIn) ? Math.min(4, Math.max(0, saved.blackoutIn)) : saved.version ? 0 : 4;
    nextAnomaly = 26; pulse = 0; nextScream = 0; lastPlayer = null;
    nextCall = 0;
    activeFloor = null;
    pursuitPressure = 0;
    replicaState=null;blackoutScareIn=6;glimpseCooldown=0;lastGlimpse=false;lastHunt=false;lungeCooldown=0;
    retreat(null, 26);
    world.setCampaignPhase?.(campaign?.environment);
    audio.resume();
    if (!saved.version) ui.notify(campaign?'Вечерняя смена заканчивается. '+campaign.objective():'Офис опустел. Перед уходом заберите из 306 ключ с биркой «301».');
  }
  function advance(next, text, sound, target) {
    stage = next;
    audio.play(sound, target);
    ui.checkpoint();
    ui.notify(text);
  }
  function objective() {
    if(campaign)return campaign.objective();
    if (stage === 0 && !drawerKey) return 'Заберите ключ от ящика 301 на связке у дежурного · 306';
    if (stage === 1 && !diagram) return 'Найдите схему аварийной линии на стенде · 409';
    if (stage === 2 && !login) return 'Получите карточку оператора в считывателе · 510';
    return objectives[stage];
  }
  function catchPlayer(id, floor, reason) {
    if(cooperative){
      if(!finaleActive)horror?.reset();
    }else finished=true;
    ui.caught(id,floor,reason);
  }
  function witnessHide(actor,lit,id) {
    if(!actor || finished || world.inRefuge?.(actor) || campaign?.stagedEncounter)return false;
    let floor;
    if(finaleActive)floor=finale.witnessHide(actor,{light:lit});
    else {
      const seen=horror ? horror.witnessHide(actor,{light:lit}) :
        monsterSeesPlayer(world,entity.body,actor,{light:lit,hunting:true});
      if(seen)floor=entity.body.userData.floor;
    }
    if(floor==null)return false;
    catchPlayer(id,floor,'witnessedHide');
    return true;
  }
  function interact(target,actor=lastPlayer,actorId) {
    if (finished) return;
    // The host also processes other players' interactions while in cover.
    if (hidden && actor===lastPlayer) {
      director.note('unhidden');
      hidden = false; hideView = null; ui.notify('Вы покинули укрытие.'); return;
    }
    if (!target) return;
    if(actor===lastPlayer && ['drawer','deskDrawer','storage','cabinet'].includes(target.type))director.note('storage');
    if(target.type==='safeRoom' && campaign?.objectiveType==='safeRoom' && actor &&
       world.inRefuge && !world.inRefuge(actor)){
      ui.notify('Войдите в 318, чтобы разомкнуть контур изнутри.');
      return;
    }
    if(campaign?.interact(target))return;
    switch (target.type) {
      case 'hide':
        if(!replica && witnessHide(actor,light && !presence.fault,actorId))return;
        hidden = true; light = false;
        if (!campaign && !entity.body.visible) retreat(lastPlayer,22);
        hideView = position(target.hideView || target);
        if(campaign?.objectiveType!=='inspection' || world.roomAt?.(target)!=='403')
          ui.notify('Вы в укрытии. Прислушайтесь к шагам. E — выйти.');
        break;
      case 'drawerKey':
        if (drawerKey) { ui.notify('Ключ с биркой «301» уже у вас.'); break; }
        drawerKey = true;
        target.activate?.();
        advance(stage,'На связке висит ключ с биркой «301». Он подходит к ящику с запасным предохранителем.','click',target);
        break;
      case 'drawer':
        if (!drawerKey) { ui.notify('Ящик заперт. На наклейке написано: «Ключ у дежурного в 306».'); break; }
        target.activate?.();
        if (stage === 0) advance(1,'У вас предохранитель и ключ от щитовой. На коробке пометка: «Сверить линию со схемой в 409».','door',target);
        else ui.notify('В ящике только пустая коробка от предохранителя.');
        break;
      case 'diagram':
        if (diagram) { ui.notify('На вашей схеме отмечена аварийная линия щита 401.'); break; }
        if (stage < 1) { ui.notify('У каждой вставки свой контур. Принесите предохранитель из ящика 301. Ключ в 306.'); break; }
        diagram = true;
        target.activate?.();
        advance(stage,'Маркировка совпала. Вы сняли со стенда схему и отметили нужный контур в щите 401.','click',target);
        break;
      case 'panel':
        if(campaign && power()){
          charge=100;ui.notify('Фонарь заряжен от сервисной розетки.');break;
        }
        if (stage === 0) ui.notify('Перегорела плавкая вставка. Запасная — в ящике 301, ключ от него у дежурного в 306.');
        else if (!diagram) ui.notify('Клеммы без подписей. Схема аварийной линии висит на стенде в 409.');
        else if (stage === 1) {
          target.activate?.();
          advance(2,'Питание вернулось. Из 510 доносится писк считывателя. Там осталась карточка оператора терминала.','relay',target);
        } else { charge = 100; ui.notify('Фонарь заряжен от сервисной розетки.'); }
        break;
      case 'login':
        if (login) { ui.notify('Карточка оператора уже у вас. Терминал находится в 500.'); break; }
        if (stage < 2) { ui.notify('Карточка зажата в считывателе. Для извлечения восстановите питание в 401.'); break; }
        login = true;
        target.activate?.();
        advance(stage,'Считыватель отпустил карточку оператора. Приложите её к терминалу в 500.','click',target);
        break;
      case 'terminal':
        if (stage < 2) { ui.notify('На мониторе нет питания. ' + objective()); break; }
        if (!login) { ui.notify('Терминал запрашивает карточку оператора. Проверьте считыватель в 510.'); break; }
        target.activate?.();
        if (stage === 2) advance(3,'03:17. Система пропусков снова зарегистрировала погибшего дежурного. Код шкафа 403 — 0317.','ring',target);
        else ui.notify('Журнал доступа • 03:17 • Повторная регистрация. Код шкафа 403 — 0317.');
        break;
      case 'cabinet':
        if (stage < 3) { ui.notify('Замок требует четыре цифры. Код хранится в журнале на терминале 500.'); break; }
        if (stage >= 4) { ui.notify('Шкаф дежурного пуст.'); break; }
        const request = session;
        ui.code('Шкаф 403 · код дежурного', value => {
          if (finished || stage !== 3 || session !== request || value == null) return;
          if (String(value).trim() !== CODE) { audio.play('click', target); ui.notify('Неверный код. Проверьте запись журнала.'); return; }
          target.activate?.();
          advance(4,'Пропуск дежурного у вас. Он открывает выход на 3-м и архив в кабинете 505.','door',target);
        });
        break;
      case 'archive':
        if (stage < 4) ui.notify('Для доступа к архиву нужен пропуск дежурного из 403.');
        else if (stage === 4) {
          target.activate?.();
          advance(5,'На плёнке записан последний обход. Вы извлекли кассету. Теперь в коридоре тише.','relay',target);
          retreat(lastPlayer, 20);
        } else ui.notify('Отсек для кассеты пуст.');
        break;
      case 'exit':
        if (stage < 4) ui.notify(stage < 2 ? 'Аварийный замок заблокирован. Восстановите питание.' : 'Требуется пропуск дежурного из 403.');
        else {
          finished = true; audio.pause();
          if (stage === 5) ui.end('Последний обход','На улице вы перематываете кассету. В конце записи дежурный благодарит вас и кладёт связку ключей. На трёх этажах одновременно гаснет свет.');
          else ui.end('Смена передана','Турникет пропускает вас. Уже на улице звонит телефон. Ваш собственный голос просит следующего дежурного принести предохранитель в 301.');
        } break;
      case 'switch': case 'door':
        target.activate?.(); audio.play(target.type === 'door' ? 'door' : 'click',target);
        attention += target.type === 'door' ? 0.55 : 0.1;
        break;
      case 'charger':
        if (!power()) { ui.notify('Нет напряжения. Восстановите питание щита в 401.'); break; }
        charge = 100;
        audio.play('click',target);
        ui.notify('Зелёный индикатор горит ровно. Фонарь полностью заряжен.');
        break;
      case 'diversion': {
        if (!power()) { ui.notify('В трубке тишина. Телефонная станция обесточена.'); break; }
        if (elapsed < nextCall) { ui.notify('Линия занята. Повторите вызов через ' + Math.ceil(nextCall-elapsed) + ' с.'); break; }
        // Ring a different extension on this floor while the handset is held here.
        const receiver = world.targets.find(t => t.floor === target.floor && t.type === 'hide' &&
          distance(t,target)>5 && distance(t,target)<17) || {x:target.x+8,y:target.y,z:target.z};
        audio.play('ring',receiver);
        if(finaleActive)finale.distract(receiver);
        else if(horror)horror.distract(receiver);
        else retreat(lastPlayer,18);
        nextCall = elapsed+35;
        ui.notify('В другом кабинете зазвонил телефон. Шаги направились туда.');
        break;
      }
      default: target.activate?.();
    }
  }
  function anomaly(player) {
    const local = world.targets.filter(t => Math.abs(t.y-player.y)<2.8 && distance(t,player)>3);
    const target = local[Math.floor(Math.random()*local.length)] || player;
    const event = Math.random();
    if (event < 0.38) audio.play('ring',target);
    else if (event < 0.72) { world.anomaly?.(); audio.play('relay',target); }
    else { audio.play('stalk',target,floorAt(player.y)); audio.play('door',target); }
  }
  function nearbySpawn(player, floor) {
    if (!world.move || !world.canStand) return null;
    for (const range of [6, 4]) {
      for (const turn of [0, Math.PI/3, -Math.PI/3, Math.PI/2, -Math.PI/2, Math.PI]) {
        const yaw = player.yaw + turn;
        const x = player.x + Math.sin(yaw)*range, z = player.z + Math.cos(yaw)*range;
        const start = {x, y:player.y, z};
        if (!world.canStand(start)) continue;
        const end = world.move(x,z,start.y,player.x-x,player.z-z);
        if (floorAt(end.y) === floor && distance(end,player)<.06) return start;
      }
    }
    return null;
  }
  function track(dt, player, input) {
    const floor = floorAt(player.y);
    if (floor !== activeFloor) {
      // The local creature takes over the hunt at a floor transition.
      // Start a fresh trace so it cannot walk into another creature's floor.
      if (activeFloor !== null) retreat(player, 6);
      activeFloor = floor;
      entity.selectFloor(floor);
    }
    const previous = trail[trail.length-1];
    if (!hidden && (!previous || distance(previous,player)>0.42)) trail.push(position(player));
    if (!entity.body.visible) {
      if (trail.length>160) trail.shift();
      grace = Math.max(0,grace-dt);
      if (hidden || grace > 0 || blackoutIn > 0) return;
      attention += dt*(input.running && input.moving ? 2 : light ? 1 : input.moving && !input.crouch ? 0.65 : -0.75);
      attention = Math.max(0,attention);
      if (attention < 9) return;
      // Enter on a route the player already walked on this floor.
      const startIndex = trail.findLastIndex(p => distance(p,player)>8);
      const start = startIndex >= 0 ? trail[startIndex] : nearbySpawn(player,floor);
      if (!start) return;
      entity.body.position.set(start.x,start.y,start.z);
      if (startIndex >= 0) trail.splice(0,startIndex+1);
      else trail = [position(player)];
      entity.body.visible = true; stalk = 0; silence = 0;
      audio.play('door',start);
      audio.play('pursuitCry',{...start,y:start.y+1.25},floor);
    }
    if (trail.length>160) { retreat(player,14); return; }
    const pos = entity.body.position;
    const range = distance(pos,player);
    const audible = input.moving && !input.crouch && range < (input.running ? 24 : 12);
    const detectionRange = light ? 26 : 5;
    if (range < detectionRange && elapsed >= nextSightCheck) {
      lightVisible = !world.visibleTarget || world.visibleTarget(pos,{...player,floor:floorAt(player.y)});
      nextSightCheck = elapsed + 0.2;
    }
    const sensed = !hidden && (audible || range < detectionRange && lightVisible);
    silence = sensed ? 0 : silence+dt;
    if (silence > (hidden ? 3.4 : 7.5)) { retreat(player, 22); return; }
    const speed = hidden ? 0.85 : input.running && input.moving ? 3.72 : 3.22;
    let remaining = dt*speed;
    while (trail.length && remaining>0.00001) {
      const dest = trail[0], segment = distance(pos,dest);
      if (segment < 0.01) { trail.shift(); continue; }
      const step = Math.min(remaining, segment), fraction = step/segment;
      const dx = (dest.x-pos.x)*fraction, dz = (dest.z-pos.z)*fraction;
      const next = world.move ? world.move(pos.x,pos.z,pos.y,dx,dz,door => {
        audio.play('door',door);
        silence = 0;
        obstructionTime = 0;
      }) :
        { x:pos.x+dx, y:pos.y+(dest.y-pos.y)*fraction, z:pos.z+dz };
      const progress = segment-distance(next,dest);
      pos.copy(next);
      if (progress < step*0.15) {
        // The collider stays active until the door leaf clears the path.
        obstructionTime += dt;
        if (obstructionTime >= 3) { retreat(player,14); return; }
        break;
      }
      obstructionTime = 0;
      remaining -= step;
      if (distance(pos,dest)<0.01) trail.shift();
    }
    entity.body.rotation.y = Math.atan2(player.x-pos.x,player.z-pos.z);
    entity.animate(elapsed, trail.length > 0 && obstructionTime === 0,true);
    const near = distance(pos,player);
    stalk -= dt; pulse -= dt;
    if (stalk <= 0) { audio.play('stalk',pos,activeFloor); stalk = 0.9/speed; }
    if (near < 6 && pulse <= 0) { audio.play('pulse'); pulse = 0.72 + near*0.09; }
    if (hidden) return;
    const canScream = near>=0.85 && near<MONSTER_SCREAM_DISTANCE && !obstructionTime && elapsed>=nextScream;
    if ((near<0.85 || canScream) &&
        (!world.visibleTarget || world.visibleTarget(pos,{...player,floor}))) {
      if (near<0.85) {
        finished = true; ui.caught(undefined,activeFloor);
        return;
      }
      audio.play('scream',{x:pos.x,y:pos.y+1.25,z:pos.z},activeFloor);
      nextScream = elapsed+MONSTER_SCREAM_INTERVAL;
    }
  }
  function localHorror(dt,player,input){
    const state=replica ? replicaState : encounterState();
    const floor=floorAt(player.y);
    glimpseCooldown=Math.max(0,glimpseCooldown-dt);
    lungeCooldown=Math.max(0,lungeCooldown-dt);
    let pressure=officeLit()?.025:.095;
    let nearest=null, closest=Infinity;
    for(const enemy of [state?.monster,...(state?.finale??[])]){
      if(!enemy || floorAt(enemy.y)!==floor)continue;
      const range=distance(enemy,player);
      const proximity=Math.max(0,(22-range)/22);
      pressure=Math.max(pressure,proximity*(enemy.hunting?.96:.44));
      if(enemy.hunting && range<closest){nearest=enemy;closest=range;}
    }
    const refuge=world.inRefuge?.(player);
    const hunting=closest<16 && !hidden && !refuge;
    pursuitPressure=hunting ? Math.max(0,1-closest/16) : 0;
    const stagedHere=campaign?.stagedEncounter;
    presence.update(dt,player,{
      phase:campaign?.phase??(officeLit()?1:2),hidden:hidden || refuge || Boolean(stagedHere) || campaign?.phase===5 || director.busy,
      hunting,lit:light,mutate:!replica,step:campaign?.objectiveType,occupied:Boolean(state?.monster),
    });
    const timed=['lineTest','serverRestart','blindEnd','safeRoom'].includes(campaign?.objectiveType);
    director.update(dt,player,{...input,light:light && !presence.fault,hidden,phase:campaign?.phase??(officeLit()?1:2),
      blocked:input.protected || refuge || stagedHere || timed || presence.active || Boolean(state?.monster) ||
        (!campaign && stage>=4) || glimpseCooldown>10});
    if(hidden || refuge)pressure*=stagedHere?.actor?.stoop ? .9 : .35;
    audio.threat(pressure);
    officeAudio.musicScene?.(hidden || refuge || presence.quiet && !hunting?'quiet':
      hunting?'hunt':campaign?.phase===5?'finale':'explore');
    const glimpse=Boolean(state?.monster?.glimpse && floorAt(state.monster.y)===floor &&
      distance(player,state.monster)<13 && world.visibleTarget?.(player,{...state.monster,floor}));
    if(!hidden && !refuge && glimpse && !lastGlimpse && !glimpseCooldown){
      ui.glimpse?.(floor);
      glimpseCooldown=18;
    }
    lastGlimpse=glimpse;
    if((campaign?.phase===2 || !campaign && !officeLit()) && blackoutScareIn>0 && !hidden && !refuge){
      blackoutScareIn-=dt;
      if(blackoutScareIn<=0 && !glimpseCooldown){
        ui.glimpse?.(floor);
        glimpseCooldown=18;
      }
    }
    if(hunting && closest<10 && closest>=MONSTER_SCREAM_DISTANCE && !lungeCooldown && (!lastHunt || closest<3.6)){
      officeAudio.play('lunge',{...nearest,y:nearest.y+1.25},nearest.floor,nearest.variant);
      lungeCooldown=7;
    }
    lastHunt=hunting;
  }
  function encounterState(){
    const monster=monsterState(entity,entityMoved);
    if(monster){
      monster.hunting=!horror || horror.state==='pursuit';
      monster.glimpse=horror?.state==='glimpse';
    }
    return {monster,finale:finaleActive?finale.networkState():null};
  }
  function update(dt,player,input = {}) {
    if (finished) return;
    world.setCampaignPhase?.(campaign?.environment);
    lastPlayer = player;
    if(!input.inactive){
      audio.resume();
      const room=world.roomAt?.(player)??null;
      if(room!==acousticRoom){
        acousticRoom=room;
        officeAudio.setAcoustics?.({reverb:room ? .18 : .52,occluded(point){
          const floor=point.floor??floorAt(point.y-.35);
          return floor!==floorAt(lastPlayer.y) || world.visibleTarget?.(lastPlayer,{...point,floor})===false;
        }});
      }
      audio.listener(player,officeLit(),hidden || input.crouch,hideView);
      officeAudio.exertion(Boolean(input.moving && input.running && !hidden),dt);
    }
    if (blackoutIn>0) {
      blackoutIn = Math.max(0,blackoutIn-dt);
      if (blackoutIn===0 && stage<2) {
        world.anomaly?.();
        audio.play('relay',player);
        ui.notify('Погас свет. Связь оборвалась. ' + objective());
      }
    }
    elapsed += dt;
    if (light) {
      charge = Math.max(0,charge - dt*0.23);
      if (!charge) { light = false; ui.notify('Фонарь разрядился. Сервисная розетка находится в 401.'); }
    }
    if (input.moving && !hidden) {
      foot -= dt;
      if (foot <= 0) {
        if (!input.crouch) audio.play('step',player);
        foot = input.running ? 0.31 : input.crouch ? 0.7 : 0.52;
      }
    }
    if(replica){if(!input.inactive)localHorror(dt,player,input);return;}
    if(horror){
      campaign.update(player,hidden,{dt,players:[
        {...player,pitch:input.pitch,hidden,moving:input.moving,flashlight:light && !presence.fault,protected:input.protected},
        ...(input.peers??[]),
      ]});
      const encounter=campaign.stagedEncounter;
      if(Boolean(encounter)!==staged){
        staged=Boolean(encounter);
        horror.reset();
        presence.reset();
        lastEntityPosition=null;
      }
      if(encounter){
        const {actor}=encounter;
        entity.body.visible=Boolean(actor);
        if(actor){
          if(entity.body.userData.floor!==actor.floor)entity.selectFloor(actor.floor);
          entity.body.position.copy(actor);
          entity.body.rotation.y=actor.yaw;
          entityMoved=actor.moving;
          entity.animate(elapsed,actor.moving,false,false,actor.stoop);
        }
        if(!input.inactive)localHorror(dt,player,input);
        return;
      }
      const local={...input,light:light && !presence.fault,hidden:hidden || input.protected || world.inRefuge?.(player),phase:campaign.phase};
      let focus={player,controls:local,id:input.id};
      const seekingRefuge=campaign.objectiveType==='safeRoom';
      const players=[player,...(input.peers??[])];
      const exitOpen=campaign.objectiveType==='exit';
      const usePatrols=campaign.phase===5 && (exitOpen || players.some(p=>floorAt(p.y)===3));
      if(cooperative){
        const candidates=[focus,...(input.peers??[]).map(peer=>({player:peer,id:peer.id,controls:{
          phase:campaign.phase,moving:peer.moving,running:peer.running,crouch:peer.crouch,
          light:peer.flashlight,hidden:peer.hidden || peer.protected || world.inRefuge?.(peer),
        }}))];
        const available=candidates.filter(entry=>!usePatrols || exitOpen || floorAt(entry.player.y)===3);
        const score=({id,player,controls})=>{
          const proximity=entity.body.visible ? Math.max(0,20-distance(entity.body.position,player))*.65 : 0;
          return controls.hidden ? -100 : proximity+Number(controls.light)+
            (controls.moving ? controls.running?4:controls.crouch?.2:1.6 : 0)+Number(id===pursuitId)*1.5;
        };
        focus=available.reduce((best,next)=>score(next)>score(best)?next:best);
        if(focus.id!==pursuitId){horror.targetChanged();pursuitId=focus.id;}
      }
      if(usePatrols!==finaleActive){
        finaleActive=usePatrols;
        horror.reset();
        if(usePatrols){
          finale??=createFinale(world,scene,audio);
          if(!exitOpen)ui.notify('В коридоре слышны шаги. После каждого переключения они ненадолго стихают.');
        }
        finale?.setActive(usePatrols);
      }
      if(seekingRefuge && !refugeChase && !focus.controls.hidden && floorAt(focus.player.y)===3)
        refugeChase=horror.forcePursuit?.(focus.player)===true;
      const caught=finaleActive
        ? finale.update(dt,focus.player,{...focus.controls,step:campaign.objectiveType,players})
        : horror.update(dt,focus.player,{...focus.controls,directing:director.busy});
      const body=entity.body;
      entityMoved=Boolean(lastEntityPosition && body.visible && distance(body.position,lastEntityPosition)>.001);
      lastEntityPosition=body.visible?position(body.position):null;
      if(caught){
        const face=finaleActive?finale.caughtVariant:entity.body.userData.floor;
        catchPlayer(focus.id,face);
        return;
      }
    }else{
      nextAnomaly -= dt;
      if (nextAnomaly<=0) { anomaly(player); nextAnomaly = 19 + Math.random()*21; }
      track(dt,player,input);
    }
    if(!input.inactive && !finished)localHorror(dt,player,input);
  }
  return {
    start, update, interact,
    resetLocal(){hidden=false;hideView=null;light=false;director.reset();},
    networkState(){return {campaign:campaign?.networkState(),...encounterState()};},
    witnessHide:(peer)=>witnessHide(peer,peer.flashlight,peer.id),
    syncState(state){
      replicaState=state;
      campaign?.sync(state?.campaign);
      world.setCampaignPhase?.(campaign?.environment);
    },
    syncMonsters(state,dt){
      showMonster(entity,state?.monster,dt,elapsed,campaign?.stagedEncounter?.actor?.stoop);
      if(state?.finale)finale??=createFinale(world,scene,audio);
      finale?.sync(state?.finale,dt,elapsed);
    },
    spatial(event,point,floor,variant){officeAudio.play(event,point,floor,variant);},
    setMusic:officeAudio.setMusic,
    setLevels:officeAudio.setLevels,
    inspectAudio(dt){
      officeAudio.threat(0);
      officeAudio.musicScene?.('discovery');
      officeAudio.exertion(false,dt);
    },
    scareAudio(kind,variant){
      director.note('shock');
      officeAudio.resume();
      if(kind==='caught')officeAudio.threat(0);
      officeAudio.play(kind==='glimpse'?'glimpse':'scare',undefined,undefined,variant);
    },
    arriveByLift(player) {
      director.note('lift');
      if(horror)horror.arriveByLift(player);
      else retreat(player, 12);
      audio.resume(); audio.play('lift');
    },
    thunder(){audio.play('thunder');},
    replay(id,lines){audio.recording?.(id,lines);},
    resumeAudio:audio.resume,
    toggleLight() {
      if (hidden || finished) return;
      if (!charge) { ui.notify('Батарея пуста. Зарядите фонарь в 401.'); return; }
      light = !light; audio.play('click');
      if(!light)director.note('extinguished');
    },
    get chapter() { return campaign?.chapter ?? null; },
    get chapterCount() { return campaign?.chapterCount ?? 0; },
    get chapterTitle() { return campaign?.chapterTitle ?? ''; },
    get objectiveType() { return campaign?.objectiveType; },
    get power() { return power(); },
    get officeLit() { return officeLit(); },
    get hidden() { return hidden; },
    get hideView() { return hideView; },
    get battery() { return charge; },
    get flashlight() { return light && !presence.fault; },
    get pursuitPressure() { return pursuitPressure; },
    get objective() { return objective(); },
    get casebook() { return campaign?.casebook ?? []; },
    get sideObjectives() { return campaign?.sideObjectives ?? []; },
    get mainObjectives() { return campaign?.mainObjectives ?? []; },
    get environment() { return campaign?.environment; },
    get objectiveRoom() {
      if(campaign)return campaign.room;
      return [drawerKey ? '301' : '306', diagram ? '401' : '409', login ? '500' : '510', '403'][stage] ?? 'exit';
    },
    get inventory() {
      if(campaign)return campaign.inventory;
      const items = [];
      if (drawerKey) items.push('Ключ от ящика 301');
      if (diagram) items.push('Схема аварийной линии');
      if (login) items.push('Карточка оператора');
      if (stage === 1) items.push('Предохранитель');
      if (stage >= 1) items.push('Ключ щитовой');
      if (stage >= 3) items.push('Запись журнала · 0317');
      if (stage >= 4) items.push('Пропуск дежурного');
      if (stage >= 5) items.push('Архивная кассета');
      return items;
    },
    serialize() {
      if(campaign)return {version:3,stage:campaign.stage,campaign:campaign.serialize(),battery:charge,flashlight:light};
      return {version:2,stage,drawerKey,diagram,login,battery:charge,flashlight:light,blackoutIn};
    },
    pause: audio.pause,
    dispose() { campaign?.dispose(); finale?.dispose(); presence.dispose(); director.dispose(); entity.dispose(); audio.dispose(); },
  };
}
