import assert from 'node:assert/strict';
import test from 'node:test';
import { Scene } from 'three';
import { createCampaign } from '../src/campaign.js';
import { createGameplay } from '../src/gameplay.js';

const sideTargets=[
  {type:'echoConsole',label:'Эхо',room:'307',floor:3,sideMission:true},
  {type:'circuitClock',label:'Часы',room:'411',floor:4,sideMission:true},
  {type:'memoryTerminal',label:'Терминал',room:'507',floor:5,sideMission:true},
];
const testPost = {type:'lineTest',room:'414',floor:4,x:40,y:5,z:42.2};
const serverRack = {type:'serverRestart',room:'415',floor:4,x:55,y:5,z:42.2};
const receiver = {type:'bypass',room:'407',floor:4,x:7,y:5,z:16};
const atMeter = {x:40,y:3.6,z:43};
const atSensors = {x:36,y:7.2,z:29};

function session(saved) {
  const events={checkpoints:[],reads:[],cues:[],sounds:[],endings:[],activated:[]};
  const world={
    targets:[...['drawerKey','login'].map(type=>({type,activate:()=>events.activated.push(type)})),
      ...sideTargets,testPost,serverRack,receiver],
    floorAt:y=>3+Math.round(y/3.6),
    roomAt:p=>p.x>36 && p.x<44 && p.z<16 && p.y===3.6?'403':null,
    campaignEvent:event=>events.cues.push(event),
  };
  const ui={
    notify:message=>{events.message=message;},
    checkpoint:()=>{events.checkpoints.push(campaign.serialize());},
    read:record=>events.reads.push(record),
    choose:(record,submit)=>{events.selection={record,submit};},
    code:(_title,submit)=>{events.submitCode=submit;},
  };
  const campaign=createCampaign(saved,{world,ui,audio:{play:sound=>events.sounds.push(sound)},end:title=>events.endings.push(title)});
  function use(type){return campaign.interact(world.targets.find(target=>target.type===type) ?? {type});}
  function choose(...values){
    for(const value of values){
      assert.ok(events.selection);
      assert.ok(events.selection.record.options.some(option=>option.value===value));
      const {submit}=events.selection;
      events.selection=null;
      submit(value);
    }
  }
  function tick(dt,player=atMeter,options={}){
    campaign.update(player,options.hidden,{dt,players:[{...player,...options}]});
  }
  return {campaign,events,use,choose,tick};
}

test('побочные задания можно решить независимо от маршрута и восстановить из контрольной точки', () => {
  const {campaign,events,use,choose}=session({step:'archiveCopy'});
  const objective=campaign.objective();
  const mainRecords=campaign.casebook.length;
  assert.deepEqual(campaign.sideObjectives.map(mission=>mission.completed),[false,false,false]);
  assert.equal(use('echoConsole'),true);
  choose('listen-a','listen-b','listen-c');
  assert.deepEqual(events.sounds,['printer','knock','ring']);
  choose('a','b','c');
  assert.equal(events.checkpoints.length,0);
  choose('b','c','a');
  use('circuitClock');
  choose('back4','forward2','back4','back5');
  use('memoryTerminal');
  choose('snapshot-a','snapshot-b');
  const [first,second]=events.selection.record.snapshots;
  assert.deepEqual(first.slots.map(slot=>slot.mark),second.slots.map(slot=>slot.mark).reverse());
  choose('key','badge','right','badge','left');
  assert.equal(events.checkpoints.length,3);
  assert.equal(campaign.objective(),objective);
  assert.equal(campaign.casebook.length,mainRecords+3);
  const saved=JSON.parse(JSON.stringify(campaign.serialize()));
  assert.deepEqual(saved.sideMissions,sideTargets.map(target=>target.type));

  const restored=session(saved);
  assert.equal(restored.campaign.objective(),objective);
  assert.deepEqual(restored.campaign.sideObjectives.map(mission=>mission.completed),[true,true,true]);
  assert.deepEqual(restored.campaign.casebook,campaign.casebook);
  restored.use('echoConsole');
  assert.equal(restored.events.checkpoints.length,0);
  assert.equal(restored.events.reads.length,1);

  const replica=session({step:'archiveCopy'});
  replica.campaign.sync(saved);
  assert.deepEqual(replica.campaign.sideObjectives,restored.campaign.sideObjectives);
});

test('оптическая пара прощает ошибку, учитывает движение и свет и сохраняет успешные замеры',()=>{
  const {campaign,tick,use,events}=session({step:'blindEnd'});
  const walk=()=>tick(4,atSensors,{moving:true});
  const stop=options=>tick(2,atSensors,options);
  tick(4,atMeter,{moving:true});
  tick(2,atMeter);
  assert.equal(campaign.serialize().scan.time,0);
  assert.equal(campaign.serialize().scan.samples,0);
  walk();
  stop({flashlight:true});
  assert.equal(campaign.serialize().scan.samples,0);
  assert.equal(events.checkpoints.length,0);
  walk();
  stop();
  walk();
  stop({moving:true});
  use('blindEnd');
  assert.equal(campaign.room,'517');
  assert.match(campaign.objective(),/1\/2/);
  assert.equal(events.checkpoints.length,1);
  assert.equal(events.checkpoints[0].scan.samples,1);
  const restored=session(events.checkpoints[0]);
  restored.tick(4,atSensors,{moving:true});
  const replica=session().campaign;
  replica.sync(restored.campaign.networkState());
  assert.equal(replica.environment.scanning,true);
  assert.equal(replica.objective(),restored.campaign.objective());
  restored.tick(2,atSensors);
  const ready=session(restored.events.checkpoints.at(-1));
  assert.equal(ready.campaign.serialize().scan.samples,2);
  ready.use('blindEnd');
  assert.equal(ready.campaign.room,'510');
});

test('контакты меняют свет крестом, подсказка и сброс работают после загрузки',()=>{
  const {campaign,use,choose,events}=session({step:'gridControl'});
  const initial=campaign.environment.gridMask;
  use('gridControl');
  choose(4);
  assert.equal(initial^campaign.environment.gridMask,0b010111010);
  assert.equal(events.selection.record.gridMask,campaign.environment.gridMask);
  const replica=session().campaign;
  replica.sync(campaign.networkState());
  assert.deepEqual(replica.environment,campaign.environment);
  const loaded=session(events.checkpoints.at(-1));
  loaded.use('gridControl');
  loaded.choose('hint');
  assert.match(loaded.events.selection.record.lines.at(-1),/№ 1/);
  loaded.choose('reset');
  assert.equal(loaded.campaign.environment.gridMask,initial);
  loaded.choose(7,5,0);
  assert.equal(loaded.campaign.objectiveType,'gridSeal');
});

test('семь глав проходятся по порядку, решения и находки сохраняются', () => {
  const {campaign,events,use,choose,tick}=session();
  assert.equal(campaign.chapter,1);
  assert.equal(campaign.officeLit,true);
  use('exit');
  use('preflight');
  assert.equal(events.checkpoints.length,0);
  for(const type of ['shiftInbox','routeTicket'])use(type);
  assert.equal(campaign.objectiveType,'noiseCheck');
  use('noiseCheck');
  assert.match(events.reads.at(-1).title,/310/);
  assert.equal(campaign.room,'312');
  use('nightPhone');
  assert.equal(campaign.serialize().step,'floorRoster');
  use('floorRoster');
  assert.equal(campaign.room,'306');
  for(const type of ['nightPhone','drawerKey','preflight'])use(type);
  assert.equal(campaign.chapter,2);
  assert.equal(campaign.officeLit,false);
  assert.ok(campaign.inventory.includes('Ключ с биркой «301»'));
  use('blackoutCause');
  choose('Перегрев ввода');
  assert.equal(campaign.objectiveType,'blackoutCause');
  use('blackoutCause');
  choose('Ручная команда архива');
  use('drawer');
  use('diagram');
  use('panel');
  choose('СЕТЬ');
  assert.equal(campaign.power,false);
  use('panel');
  choose('АВР','04','Щ-401');
  assert.equal(campaign.power,true);
  assert.equal(campaign.room,'414');
  use('lineTest');
  const wrongLine=events.selection.record.options.find(option=>option.value!=='Линия 04').value;
  choose(wrongLine);
  assert.equal(campaign.serialize().step,'lineTest');
  use('lineTest');
  choose('Линия 04');
  tick(7);
  assert.equal(campaign.chapter,3);
  assert.equal(campaign.room,'413');
  use('securityCameras');
  choose('east','save');
  assert.equal(campaign.objectiveType,'securityCameras');
  choose('lift','back','west');
  assert.deepEqual(events.selection.record.snapshots[0].slots.map(slot=>slot.mark),['03:17:11','03:17:12','03:17:13']);
  choose('save');
  assert.equal(campaign.chapter,4);
  assert.equal(campaign.phase,3);
  assert.equal(campaign.room,'516');
  use('blindStart');
  assert.equal(campaign.room,'517');
  for(let i=0;i<2;i++){
    tick(4,atSensors,{moving:true});
    assert.ok(campaign.environment.scanning);
    tick(2,atSensors);
  }
  use('blindEnd');
  assert.equal(campaign.room,'510');
  use('login');
  use('terminal');
  assert.equal(events.selection,null);
  assert.ok(events.reads.at(-1).lines.some(line=>line.includes('0317')));
  assert.equal(campaign.room,'509');
  use('incidentTape');
  assert.equal(events.reads.at(-1).recording,'incident');
  assert.equal(campaign.room,'508');
  use('archive');
  assert.equal(campaign.serialize().step,'archiveCopy');
  use('archiveCopy');
  assert.equal(campaign.room,'506');
  use('fileRecovery');
  choose('Пломба С-17, входящий 04');
  assert.equal(campaign.objectiveType,'fileRecovery');
  use('fileRecovery');
  choose('Пломба С-17, без входящего');
  assert.ok(campaign.inventory.includes('Изъятое дело · пломба С-17'));
  assert.equal(campaign.room,'505');
  use('secretMemo');
  assert.equal(campaign.serialize().secret,true);
  use('archive');
  assert.equal(campaign.room,'504');
  use('rewindStart');
  use('rewindEnd');
  assert.equal(campaign.room,'503');
  for(const x of [24.5,34.5,45.5]){
    tick(1,{x,y:7.2,z:17.2,yaw:Math.PI/2});
  }
  use('rewindEnd');
  assert.equal(campaign.chapter,5);
  assert.equal(campaign.phase,4);
  use('silentPhone');
  assert.match(events.reads.at(-1).title,/404/);
  use('cabinet');
  events.submitCode('1111');
  assert.equal(campaign.room,'403');
  use('cabinet');
  events.submitCode('0317');
  assert.equal(campaign.objectiveType,'inspection');
  tick(10,{x:41,y:3.6,z:7},{hidden:true});
  assert.equal(campaign.objectiveType,'lineCut');
  use('lineCut');
  use('decodeTerminal');
  choose('ИБП → ДИСКИ → СЕТЬ');
  use('serverRestart');
  assert.equal(campaign.room,'407');
  use('bypass');
  use('bypass');
  choose('Красный','Синий','Белый');
  assert.equal(campaign.chapter,6);
  assert.equal(campaign.room,'410');
  use('gridPlan');
  assert.equal(campaign.room,'418');
  use('gridControl');
  choose(0,5,7);
  assert.equal(campaign.room,'417');
  use('gridSeal');
  assert.deepEqual(campaign.environment,{afterBlackout:true,revealed:false,altered:false,refuge:false,reserve:false});
  use('mirrorGate');
  assert.equal(campaign.objectiveType,'roomProof');
  assert.deepEqual(campaign.environment,{afterBlackout:true,revealed:true,altered:false,refuge:false,reserve:false});
  use('roomProof');
  assert.deepEqual(campaign.environment,{afterBlackout:true,revealed:true,altered:true,refuge:false,reserve:false});
  use('alteredPassage');
  assert.deepEqual(campaign.environment,{afterBlackout:true,revealed:true,altered:false,refuge:true,reserve:false});
  use('safeRoom');
  assert.equal(campaign.chapter,7);
  assert.equal(campaign.phase,5);
  use('reconcile');
  choose('Входящий звонок 306');
  assert.equal(campaign.room,'304');
  use('reconcile');
  choose('Удар грома после отключения кросса');
  use('drain');
  assert.equal(campaign.room,'313');
  use('drainFeed');
  use('drainFeed');
  use('drainLoop');
  use('drain');
  assert.equal(campaign.room,'313');
  use('drainFeed');
  use('drain');
  assert.equal(campaign.room,'305');
  use('exit');
  assert.equal(campaign.serialize().step,'exitRelease');
  use('exitRelease');
  const wrongExit=events.selection.record.options.find(option=>option.value!=='Внешняя линия').value;
  choose(wrongExit);
  assert.equal(campaign.serialize().step,'exitRelease');
  use('exitRelease');
  choose('Внешняя линия');
  assert.equal(campaign.room,'exit');
  assert.deepEqual(events.cues,['blackout','restore','archiveReplay','cutLine','serverRestart','openMirror',
    'alteredFloor','passageCleared','refuge','drain']);
  const visitedChapters=new Set();
  const powerRestored=events.checkpoints.findIndex(saved=>saved.step==='lineTest');
  assert.ok(powerRestored>=0);
  for(const [index,saved] of events.checkpoints.entries()){
    const restored=session(JSON.parse(JSON.stringify(saved)));
    assert.deepEqual(restored.campaign.serialize(),saved);
    assert.equal(saved.routeVersion,2);
    assert.equal(restored.campaign.power,index>=powerRestored);
    const active=restored.campaign.mainObjectives.filter(entry=>entry.current);
    assert.deepEqual(active.map(entry=>entry.type),[saved.step]);
    assert.equal(restored.campaign.environment.altered,saved.step==='alteredPassage');
    visitedChapters.add(restored.campaign.chapter);
  }
  assert.deepEqual([...visitedChapters],[1,2,3,4,5,6,7]);
  for(const [decision,title] of [['erase','Тишина'],['send','Внешняя линия']]){
    const restored=session(campaign.serialize());
    assert.deepEqual(restored.events.activated,['drawerKey','login']);
    assert.ok(restored.campaign.casebook.some(record=>record.recording==='incident'));
    assert.ok(restored.campaign.casebook.some(record=>record.title.includes('кладовой')));
    restored.use('exit');
    restored.choose(decision);
    assert.deepEqual(restored.events.endings,[title]);
  }
});

test('прежние номера заданий при загрузке остаются теми же этапами', () => {
  const originalSteps=[
    'shiftInbox','routeTicket','nightPhone','drawerKey','preflight','drawer','diagram','panel','login',
    'terminal','incidentTape','archive','cabinet','lineCut','bypass','mirrorGate','reconcile','drain','exit',
  ];
  for(const [index,step] of originalSteps.entries()){
    const restored=session({index,secret:true,wiring:3,evidence:1});
    assert.deepEqual(restored.campaign.serialize(),{routeVersion:2,step,secret:true,wiring:3});
    assert.equal(restored.campaign.power,index>7);
    assert.ok(restored.campaign.inventory.includes('Записка о наружной линии'));
  }
  const restored=session({index:9,evidence:1});
  restored.use('terminal');
  assert.equal(restored.events.selection,undefined);
  assert.equal(restored.campaign.serialize().step,'incidentTape');
  assert.ok(restored.events.reads.at(-1).lines.some(line=>line.includes('0317')));
});

test('замер зависит от положения, фонаря и движения и не ставит обход на паузу', () => {
  const {campaign,events,use,choose,tick}=session({step:'lineTest'});
  use('lineTest');
  choose('Линия 04');
  tick(4);
  assert.match(campaign.objective(),/3 с/);
  assert.ok(events.sounds.includes('knock'));
  tick(.1,atMeter,{moving:true});
  assert.match(campaign.objective(),/замрите/);
  tick(4,atMeter,{flashlight:true});
  assert.equal(campaign.networkState().task.seconds,7);
  assert.equal(events.checkpoints.length,0);
  tick(.1,{...atMeter,y:0});
  assert.equal(campaign.networkState().task,undefined);
  assert.match(events.message,/Замер прерван/);
  use('lineTest');
  choose('Линия 04');
  tick(6.99);
  assert.equal(campaign.objectiveType,'lineTest');
  tick(.02);
  assert.equal(campaign.objectiveType,'securityCameras');
  assert.equal(events.checkpoints.length,1);
  assert.equal(events.reads.length,0);
  assert.ok(campaign.casebook.some(record=>record.title.includes('414')));
});

test('пуск ИБП задаёт новый пункт команды, истекает и допускает повтор', () => {
  const {campaign,events,use,tick}=session({step:'serverRestart'});
  use('bypass');
  assert.equal(campaign.room,'415');
  use('serverRestart');
  assert.equal(campaign.room,'407');
  assert.match(campaign.objective(),/34 с/);
  tick(25);
  assert.ok(events.sounds.includes('arc'));
  const replica=session({step:'serverRestart'}).campaign;
  replica.sync(JSON.parse(JSON.stringify(campaign.networkState())));
  assert.equal(replica.objective(),campaign.objective());
  assert.equal(replica.mainObjectives.find(entry=>entry.current).room,'407');
  assert.equal(session(campaign.serialize()).campaign.room,'415');
  tick(9);
  assert.match(events.message,/ушёл в защиту/);
  assert.equal(campaign.room,'415');
  assert.equal(events.checkpoints.length,0);
  use('bypass');
  assert.equal(campaign.objectiveType,'serverRestart');
  use('serverRestart');
  tick(20);
  use('bypass');
  assert.equal(campaign.objectiveType,'bypass');
  assert.equal(events.checkpoints.length,1);
  assert.equal(events.reads.length,0);
  assert.equal(campaign.networkState().task,undefined);
});

test('закрытый сеанс отклоняет сохранённый обработчик выбора', () => {
  const {campaign,use,choose}=session({index:18});
  assert.equal(campaign.room,'exit');
  use('exit');
  campaign.dispose();
  choose('send');
  assert.equal(campaign.interact({type:'exit'}),false);
});

test('новая игра и контрольная точка выбирают кампанию, старые сохранения открывают исходный маршрут', t => {
  const inbox={type:'shiftInbox'};
  const world={targets:[inbox],floorAt:()=>3};
  const ui={notify(){},checkpoint(){},read(){}};
  const game=createGameplay(world,new Scene(),ui);
  t.after(()=>game.dispose());
  game.start();
  assert.equal(game.chapter,1);
  assert.equal(game.objectiveRoom,'302');
  game.interact(inbox);
  assert.equal(game.objectiveRoom,'311');
  const save=game.serialize();
  assert.deepEqual(save.campaign,{routeVersion:2,step:'routeTicket',secret:false,wiring:0});
  game.start(save);
  assert.equal(game.objectiveRoom,'311');
  assert.ok(game.casebook[0].title.includes('302'));
  game.start({version:2,stage:2,login:true});
  assert.equal(game.chapter,null);
  assert.equal(game.objectiveRoom,'500');
  assert.deepEqual(game.casebook,[]);
});
