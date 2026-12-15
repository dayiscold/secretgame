import assert from 'node:assert/strict';
import test from 'node:test';
import { Scene } from 'three';
import { createGameplay } from '../src/gameplay.js';

function session(t, saved) {
  const scene = new Scene();
  const events = { endings: [], checkpoints: [], catches: 0, anomalies: 0, glimpses: [] };
  const world = { targets: [], floorAt:y=>Math.min(5,Math.max(3,3+Math.round(y/3.6))), anomaly() { events.anomalies++; } };
  const ui = {
    notify(message) { events.message = message; },
    checkpoint() { events.checkpoints.push(game.serialize()); },
    code(prompt, submit) { events.submitCode = submit; },
    end(title, text) { events.endings.push({ title, text }); },
    caught(id,floor,reason) { events.catches++; events.catchReason=reason; },
    glimpse(floor) { events.glimpses.push(floor); },
  };
  const game = createGameplay(world, scene, ui);
  t.after(() => game.dispose());
  game.start(saved);
  const player = { x: 0, y: 0, z: 0, yaw: 0 };
  function use(type) { game.interact({ type, ...player }); }
  return { game, player, events, use, scene, world };
}

test('ведущий передаёт один пространственный крик преследующего монстра в финале', t => {
  const world = {
    targets: [],
    floorAt: () => 3,
    move: (x,z,y,dx,dz) => ({x:x+dx,y,z:z+dz}),
    visibleTarget: () => true,
  };
  const screams = [];
  let caught = false;
  const game = createGameplay(world, new Scene(), {
    notify() {},
    spatial(event,point,floor,variant) {
      if (event === 'scream') screams.push({point,floor,variant});
    },
    caught() { caught = true; },
  }, {cooperative:true});
  t.after(() => game.dispose());
  game.start({version:3,campaign:{step:'reconcile'}});
  const player = {x:59,y:0,z:39.96,yaw:0};
  for (let frame=0; frame<25; frame++) game.update(.1,player,{protected:true});
  assert.equal(screams.length,0);
  for (let frame=0; frame<40 && !screams.length; frame++) game.update(.1,player);
  const {x,y,z} = game.networkState().finale[2];
  assert.ok(Math.hypot(x-player.x,z-player.z)<2.5);
  assert.deepEqual(screams,[{point:{x,y:y+1.25,z},floor:3,variant:5}]);
  assert.equal(game.networkState().finale[2].variant,5);
  assert.equal(caught,false);
  for (let frame=0; frame<15 && !caught; frame++) game.update(.1,player);
  assert.equal(caught,true);
  assert.equal(screams.length,1);
});

test('запертый выход и сюжетные предметы требуют правильного порядка', t => {
  const { game, events, use } = session(t);
  for (const type of ['exit', 'cabinet', 'terminal', 'panel', 'archive', 'drawer', 'diagram', 'login']) use(type);
  assert.equal(game.serialize().stage, 0);
  assert.equal(events.endings.length, 0);
  assert.equal(events.submitCode, undefined);
  use('drawerKey');
  use('drawer');
  use('drawer');
  assert.ok(game.inventory.includes('Предохранитель'));
  use('panel');
  assert.equal(game.power, false);
  use('diagram');
  use('panel');
  assert.ok(game.power);
  assert.ok(!game.inventory.includes('Предохранитель'));
  use('terminal');
  assert.equal(game.serialize().stage, 2);
  use('login');
  use('terminal');
  use('cabinet');
  events.submitCode('1037');
  use('exit');
  assert.equal(game.serialize().stage, 3);
  assert.equal(events.endings.length, 0);
  use('cabinet');
  events.submitCode('0317');
  assert.ok(game.inventory.includes('Пропуск дежурного'));
  assert.deepEqual(events.checkpoints.map(save => save.stage), [0, 1, 1, 2, 2, 3, 4]);
});

test('сохранения всех этапов восстанавливают предметы и ведут к обеим концовкам', t => {
  const { game, use, events } = session(t);
  const saves = [];
  function remember() {
    saves.push({ data: JSON.parse(JSON.stringify(game.serialize())), items: game.inventory, objective: game.objective });
  }
  remember();
  for (const type of ['drawerKey', 'drawer', 'diagram', 'panel', 'login', 'terminal', 'cabinet', 'archive']) {
    use(type);
    if (type === 'cabinet') events.submitCode('0317');
    remember();
  }
  assert.deepEqual(saves.map(({data}) => session(t, data).game.objectiveRoom),
    ['306', '301', '409', '401', '510', '500', '403', 'exit', 'exit']);
  for (const { data, items, objective } of saves) {
    const stage = data.stage;
    const restored = session(t, data);
    assert.equal(restored.game.serialize().stage, stage);
    assert.deepEqual(restored.game.inventory, items);
    assert.equal(restored.game.objective, objective);
    restored.use('exit');
    if (stage < 4) assert.deepEqual(restored.events.endings, []);
    else assert.equal(restored.events.endings[0].title, stage === 4 ? 'Смена передана' : 'Последний обход');
  }
});

test('аварийное отключение, расход заряда и зарядка от рабочего щита', t => {
  const { game, events, player, use } = session(t);
  assert.ok(game.officeLit);
  game.update(4, player);
  assert.equal(events.anomalies, 1);
  assert.equal(game.officeLit, false);
  game.toggleLight();
  game.update(1, player);
  assert.ok(game.battery < 100);
  const save = game.serialize();
  game.start(save);
  assert.ok(game.flashlight);
  assert.equal(game.battery, save.battery);
  game.start({ ...save, battery: 0.1 });
  game.update(1, player);
  game.toggleLight();
  assert.equal(game.flashlight, false);
  use('drawerKey'); use('drawer'); use('diagram'); use('panel'); use('panel');
  assert.equal(game.battery, 100);
  assert.ok(game.officeLit);
});

test('сохранения предыдущей версии сохраняют доступ к щиту и терминалу', t => {
  const first = session(t, { version: 1, stage: 1 });
  first.use('panel');
  assert.equal(first.game.serialize().stage, 2);
  const second = session(t, { version: 1, stage: 2 });
  second.use('terminal');
  assert.equal(second.game.serialize().stage, 3);
});

test('загрузка вступительной контрольной точки сохраняет момент отключения света', t => {
  const first = session(t);
  first.game.update(2.5,first.player);
  const restored = session(t,first.game.serialize());
  restored.game.update(1.4,restored.player);
  assert.ok(restored.game.officeLit);
  restored.game.update(0.2,restored.player);
  assert.equal(restored.game.officeLit,false);
  assert.equal(restored.events.anomalies,1);
});

test('после отключения света лицо появляется однократно, когда игрок выходит из укрытия', t => {
  const {game,player,events,use}=session(t,{version:3,campaign:{index:5}});
  game.update(5,player);
  assert.deepEqual(events.glimpses,[]);
  use('hide');
  game.update(3,player);
  assert.deepEqual(events.glimpses,[]);
  use('hide');
  game.update(1.1,player);
  assert.deepEqual(events.glimpses,[3]);
  game.update(8,player);
  assert.deepEqual(events.glimpses,[3]);
});

test('сетевой гость видит лицо только рядом с аномалией на своём этаже', t => {
  const scene=new Scene(), glimpses=[];
  const world={targets:[],visibleTarget:()=>true};
  const game=createGameplay(world,scene,{notify(){},glimpse:floor=>glimpses.push(floor)},{replica:true});
  t.after(()=>game.dispose());
  game.start({version:3,campaign:{index:12}});
  const player={x:10,y:0,z:16,yaw:0};
  game.syncState({monster:{x:10,y:3.6,z:20,glimpse:true}});
  game.update(.1,player);
  assert.deepEqual(glimpses,[]);
  game.syncState({monster:{x:10,y:0,z:20,glimpse:true}});
  game.update(.1,player);
  game.update(.1,player);
  assert.deepEqual(glimpses,[3]);
});

test('сервисные зарядки и отвлекающие звонки зависят от питания и занятости линии', t => {
  const before = session(t, { version: 2, stage: 1, battery: 34 });
  before.use('charger'); before.use('diversion');
  assert.equal(before.game.battery, 34);
  assert.match(before.events.message, /обесточена/);
  const after = session(t, { version: 2, stage: 2, battery: 34 });
  after.use('charger');
  assert.equal(after.game.battery, 100);
  after.use('diversion'); assert.match(after.events.message, /зазвонил/);
  after.use('diversion'); assert.match(after.events.message, /занята/);
  after.game.update(36, after.player);
  after.use('diversion'); assert.match(after.events.message, /зазвонил/);
});

function runToNextFloor(player, game) {
  // The trace crosses one floor height, then doubles back along another corridor.
  for (let i = 0; i < 420; i++) {
    if (i < 300) player.x += 0.42;
    else if (i < 340) { player.y += 0.09; player.z += 0.38; }
    else player.x -= 0.42;
    game.update(0.1, player, { moving: true, running: true });
  }
}

test('сущность следует за шумом между этажами и находит остановившегося игрока с фонарём', t => {
  const { game, player, events } = session(t, { version: 1, stage: 1 });
  runToNextFloor(player, game);
  assert.equal(events.catches, 0);
  game.toggleLight();
  for (let i = 0; i < 400; i++) game.update(0.1, player);
  assert.equal(events.catches, 1);
});

test('звонок уводит преследователя от игрока с включённым фонарём', t => {
  const {game, player, events, use} = session(t, { version: 2, stage: 2 });
  runToNextFloor(player, game);
  game.toggleLight();
  use('diversion');
  for (let i = 0; i < 160; i++) game.update(.1, player);
  assert.equal(events.catches, 0);
});

test('непроходимое препятствие заставляет преследователя потерять след', t => {
  const {game,player,events,world,scene} = session(t,{version:2,stage:2});
  for (let i=0;i<330;i++) {
    player.x += 0.42;
    game.update(0.1,player,{moving:true,running:true});
  }
  const entity = scene.children[0];
  assert.ok(entity.visible);
  const doorX = entity.position.x + 0.5;
  world.move = (x,z,y,dx,dz) => ({x:Math.min(doorX,x+dx),y,z:z+dz});
  game.toggleLight();
  for(let i=0;i<42;i++) {
    game.update(0.1,player);
    assert.ok(entity.position.x<=doorX);
  }
  assert.equal(entity.visible,false);
  assert.equal(events.catches,0);
});

test('укрытие за преградой прерывает преследование и сохраняет позицию выхода', t => {
  const { game, player, events, world } = session(t, { version: 1, stage: 1 });
  runToNextFloor(player, game);
  world.visibleTarget=()=>false;
  const returnPoint = { ...player };
  const eye = { x: player.x + 0.8, y: player.y + 0.4, z: player.z };
  game.toggleLight();
  game.interact({ type: 'hide', hideView: eye });
  assert.deepEqual(game.hideView, eye);
  assert.equal(game.flashlight, false);
  for (let i = 0; i < 100; i++) game.update(0.1, player);
  assert.ok(game.hidden);
  game.interact(null);
  assert.equal(game.hidden, false);
  assert.equal(game.hideView, null);
  assert.deepEqual(player, returnPoint);
  game.toggleLight();
  for (let i = 0; i < 100; i++) game.update(0.1, player);
  assert.equal(events.catches, 0);
});

test('монстр ловит игрока в момент замеченной попытки спрятаться под столом', t => {
  const {game,player,events,world,scene}=session(t,{version:2,stage:2});
  game.update(.1,player);
  const entity=scene.children[0];
  entity.visible=true;
  entity.position.set(0,0,-4);
  world.visibleTarget=()=>true;
  game.interact({type:'hide',hideView:{x:1,y:.41,z:0}});
  assert.equal(events.catches,1);
  assert.equal(events.catchReason,'witnessedHide');
  assert.equal(game.hidden,false);
  game.interact(null);
  assert.equal(events.catches,1);
});

test('после передышки активный патруль может заметить попытку спрятаться', t => {
  const world={
    targets:[],floorAt:()=>3,visibleTarget:()=>true,
    move:(x,z,y,dx,dz)=>({x:x+dx,y,z:z+dz}),
  };
  const catches=[];
  const game=createGameplay(world,new Scene(),{
    notify(){},caught:(id,floor,reason)=>catches.push({floor,reason}),
  });
  t.after(()=>game.dispose());
  game.start({version:3,campaign:{step:'reconcile'}});
  const player={x:59,y:0,z:39.96,yaw:0};
  for(let i=0;i<51;i++)game.update(.1,player);
  game.interact({type:'hide',hideView:{x:59,y:.41,z:40.45}});
  assert.deepEqual(catches,[{floor:5,reason:'witnessedHide'}]);
});

test('на каждом этаже появляется своё существо и получает маршрут только этого этажа', t => {
  const {game,player,scene,events} = session(t,{version:2,stage:2});
  const entity=scene.children[0];
  const names=[];
  for(const floor of [3,4,5,3]){
    player.y=(floor-3)*3.6;
    game.update(.1,player);
    assert.equal(entity.visible,false);
    assert.equal(entity.userData.floor,floor);
    const models=entity.children.filter(child=>child.visible);
    assert.equal(models.length,1);
    assert.equal(models[0].userData.floor,floor);
    names.push(models[0].name);
    let appeared=false;
    for(let i=0;i<330;i++){
      player.x+=.42;
      game.update(.1,player,{moving:true,running:true});
      if(entity.visible){
        appeared=true;
        assert.equal(entity.position.y,player.y);
      }
    }
    assert.ok(appeared,'существо вышло на маршрут этажа '+floor);
    assert.equal(events.catches,0);
  }
  assert.equal(new Set(names).size,3);
  assert.equal(names[0],names[3]);
});
