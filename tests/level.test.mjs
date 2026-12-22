import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildWorld } from '../src/world.js';
import { floors } from '../src/layout.js';
import { buildingRoute } from '../src/hall-route.js';
import { createGameplay } from '../src/gameplay.js';

const floorHeight = 3.6;
const levels = [3, 4, 5];
const step = 0.3;

function makeWorld(t, scene = new THREE.Scene()) {
  // Rendering is tested in the browser. Collision, transforms and door animations run normally.
  const pen = new Proxy({}, { get: () => () => {} });
  const savedDocument = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => pen }) };
  t.after(() => {
    if (savedDocument === undefined) delete globalThis.document;
    else globalThis.document = savedDocument;
  });
  t.mock.method(THREE.TextureLoader.prototype, 'load', () => new THREE.Texture());
  return buildWorld(scene);
}

function reachable(world, start) {
  const key = p => [Math.round(p.x / step), Math.round(p.z / step), Math.round(p.y / .1)].join('/');
  const visited = new Set([key(start)]), queue = [start];
  const directions = [[step, 0], [-step, 0], [0, step], [0, -step]];
  const vertices = levels.flatMap(f => floors[f].rooms.flatMap(room => room.poly));
  const outerLimit = Math.max(...vertices.flat().map(Math.abs)) + 20;
  for (let i = 0; i < queue.length; ++i) {
    const p = queue[i];
    for (const [dx, dz] of directions) {
      const q = world.move(p.x, p.z, p.y, dx, dz);
      if (Math.abs(q.x - p.x - dx) + Math.abs(q.z - p.z - dz) > 1e-5) continue;
      assert.ok(Math.max(Math.abs(q.x), Math.abs(q.z)) < outerLimit, 'выход за пределы корпуса');
      const hash = key(q);
      if (!visited.has(hash)) {
        visited.add(hash);
        queue.push(q);
      }
    }
  }
  return queue;
}

function approach(points, world, target, distance = 1.65) {
  return points.find(p =>
    world.floorAt(p.y) === target.floor &&
    Math.hypot(p.x - target.x, p.z - target.z) <= distance &&
    Math.hypot(p.x - target.x, p.z - target.z, p.y + 1.6 - target.y) <= 2.65 &&
    world.visibleTarget(p, target));
}

function inside(x, z, polygon) {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, az] = polygon[j], [bx, bz] = polygon[i];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) hit = !hit;
  }
  return hit;
}

function toggleAll(world, open) {
  const doors = world.targets.filter(t => t.type === 'door');
  world.reset({ doors: doors.map(() => open) });
  return doors;
}

test('маршрут на плане проходим к дверям, на лестницу и от лифта на другом этаже', t=>{
  const world=makeWorld(t);
  const route=(floor,player,room,task,power=false,phase={})=>{
    const result=buildingRoute(floor,player,room,task,phase,{power,canStand:world.canStand});
    assert.ok(result,task);
    for(const [n,path] of Object.entries(result.paths)){
      let p={...path[0],y:(n-3)*floorHeight};
      for(const q of path.slice(1)){
        p=world.move(p.x,p.z,p.y,q.x-p.x,q.z-p.z);
        assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<.001,task+' · '+JSON.stringify({p,q}));
      }
    }
    return result;
  };
  for(const n of levels)for(const room of floors[n].rooms){
    if(room.secret)continue;
    const path=route(n,floors[n].spawn,null,room.id).paths[n];
    const end=path.at(-1);
    assert.ok([room,...room.extraDoors??[]].some(({door:[x,z]})=>Math.hypot(end.x-x,end.z-z)<1),room.id);
  }
  for(const [floor,room,task] of [[3,'301','409'],[4,'413','516'],[5,'501','404'],[4,'417','322'],[5,'506-annex','exit']]){
    const {paths,transfer}=route(floor,floors[floor].spawn,room,task);
    const dest=task==='exit'?3:Number(task[0]);
    const stair=floors[floor].stairs.find(s=>s.id===transfer);
    assert.ok(stair);
    for(const p of [paths[floor].at(-1),paths[dest][0]])assert.ok(Math.hypot(stair.x-p.x,stair.z-p.z)<.5);
  }
  const lift=route(3,world.liftTo(world.spawn,3),null,'501',true);
  assert.equal(lift.transfer,'lift');
  assert.ok(Math.abs(lift.paths[5][0].x-48.64)<.5);
  world.setCampaignPhase({altered:true});
  world.update(.05,world.spawn,true,'integrated');
  route(3,world.spawn,'321','323',true,{altered:true});
});

test('мебель 505 видна в кабинете и через открытую дверь, закрытую комнату можно пропустить',t=>{
  const scene=new THREE.Scene(),world=makeWorld(t,scene);
  const door=toggleAll(world,false).find(d=>d.room==='505');
  const hall=world.liftTo(world.spawn,5);
  const room={...world.menuView.from,y:floorHeight*2};
  assert.equal(world.roomAt(room),'505');
  function count(p){
    world.update(1,p,true,'high');
    let visible=0;
    scene.traverseVisible(obj=>{
      if(obj.isInstancedMesh && obj.instanceMatrix.usage===THREE.DynamicDrawUsage)visible+=obj.count;
    });
    return visible;
  }
  const closed=count(hall);
  assert.ok(count(room)>closed);
  assert.equal(count(hall),closed);
  door.activate();
  assert.ok(count(hall)>closed);
  door.activate();count(hall);
  assert.equal(count(hall),closed);
});

test('звук дверной аномалии привязан к изменившейся двери на этаже игрока', t=>{
  const world=makeWorld(t);
  const player=world.liftTo(world.spawn,5);
  const target=world.anomaly('door',player);
  assert.equal(target.floor,5);
  assert.equal(target.type,'door');
  assert.ok(!target.campaignOnly);
  assert.match(target.label,/Закрыть/);
  assert.equal(world.serialize().doors.filter(Boolean).length,1);
});

test('таблички закреплены на геометрии, а указатель выхода светится в темноте', t => {
  const scene=new THREE.Scene();
  makeWorld(t,scene);
  scene.updateMatrixWorld(true);
  const signs=[];
  scene.traverse(object=>{if(object.name.startsWith('Крепление · '))signs.push(object);});
  assert.ok(signs.length>80);
  for(const holder of signs){
    const face=holder.children.find(child=>child.name.startsWith('Надпись · '));
    const origin=holder.getWorldPosition(new THREE.Vector3());
    const axis=new THREE.Vector3(0,0,1).applyQuaternion(holder.getWorldQuaternion(new THREE.Quaternion()));
    const ray=new THREE.Raycaster(origin.addScaledVector(axis,.032),axis.negate(),0,.075);
    assert.ok(ray.intersectObjects(scene.children,true).some(hit=>hit.object.isInstancedMesh),holder.name);
    const tex=face.material.map.image;
    assert.ok(Math.abs(tex.width/tex.height-face.scale.x/face.scale.y)<.2,holder.name);
  }
  const exit=signs.find(holder=>holder.name==='Крепление · ВЫХОД');
  const face=exit.children.find(child=>child.name==='Надпись · ВЫХОД');
  assert.ok(face.material.emissiveIntensity>=1);
});

test('обе лестничные клетки позволяют пройти каждый пролёт пешком в обоих направлениях', t => {
  const world = makeWorld(t);
  toggleAll(world, true);
  const routes = [0, 1].map(index => world.stairRoute(3, 4, index));
  assert.notDeepEqual(routes[0], routes[1], 'два физически различных маршрута');
  for (const shaft of [0, 1]) {
    for (const [from, to] of [[3, 4], [4, 5], [5, 4], [4, 3]]) {
      const path = world.stairRoute(from, to, shaft);
      assert.ok(path.length >= 3);
      let p = path[0];
      assert.equal(world.floorAt(p.y), from);
      for (const end of path.slice(1)) {
        // Request only horizontal movement, letting the collision system determine every rise.
        p = world.move(p.x, p.z, p.y, end.x - p.x, end.z - p.z);
        assert.ok(Math.hypot(p.x - end.x, p.z - end.z) < .05,
          'blocked stair ' + shaft + ' ' + from + ' → ' + to + ' near ' + JSON.stringify(end));
      }
      assert.equal(world.floorAt(p.y), to);
      assert.ok(Math.abs(p.y - (to - 3) * floorHeight) < .05);
    }
  }
});

test('общая стена кабинета и лестничной клетки доходит до перекрытия', t => {
  const scene = new THREE.Scene();
  makeWorld(t, scene);
  scene.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(64.5, 6.95, 25), new THREE.Vector3(-1, 0, 0), 0, 0.6);
  assert.ok(ray.intersectObject(scene, true).length > 0, 'над стеной кабинета 401 нет просвета');
});

test('от старта можно зайти в комнаты и добраться до всех сюжетных объектов', t => {
  const world = makeWorld(t);
  const doors = toggleAll(world, true);
  const points = reachable(world, world.spawn);
  for (const floor of levels) {
    const plane = points.filter(p => Math.abs(p.y - (floor - 3) * floorHeight) < .02);
    for (const shaft of floors[floor].stairs) {
      assert.ok(plane.some(p => Math.hypot(p.x-shaft.x,p.z-shaft.z)<.65),
        'нет маршрута из коридора на площадку ' + shaft.id + ', этаж ' + floor);
    }
    // Both samples lie inside the rectangular map bounds, outside the real facade.
    // The first checks the stepped wing, the second checks the curved corner.
    const probes = floors[floor].exteriorProbes;
    assert.ok(probes.length >= 2);
    for (const [x, z] of probes) {
      assert.ok(!plane.some(p => Math.hypot(p.x - x, p.z - z) < step),
        'проход за фасад этажа ' + floor + ' около ' + x + ', ' + z);
    }
    for (const room of floors[floor].rooms) {
      assert.ok(plane.some(p => inside(p.x, p.z, room.poly)), 'нет подхода внутрь помещения ' + room.id);
    }
    const lift = world.targets.find(target => target.floor === floor && target.type === 'lift');
    assert.ok(lift && approach(plane, world, lift), 'подход к лифту ' + floor);
  }
  const story = { drawerKey: 3, drawer: 3, diagram: 4, panel: 4, login: 5, terminal: 5, cabinet: 4, archive: 5, exit: 3 };
  for (const [type, floor] of Object.entries(story)) {
    assert.ok(world.targets.some(t => t.floor === floor && t.type === type), 'отсутствует ' + type);
  }
  for (const [type, rooms] of Object.entries({
    drawerKey:['306'], diagram:['409'], login:['510'], charger:['304','414'], diversion:['312','509']
  })) {
    for (const id of rooms) {
      const floor = Number(id[0]), room = floors[floor].rooms.find(r => r.id === id);
      assert.ok(world.targets.some(t => t.type === type && t.floor === floor && inside(t.x,t.z,room.poly)),
        'нет объекта ' + type + ' внутри ' + id);
    }
  }
  const blocked = world.targets.filter(target => !approach(points, world, target));
  assert.deepEqual(blocked.map(t => [t.id,t.label,t.x,t.z]), [], 'нет подхода или закрыта линия обзора');
  t.diagnostic(doors.length + ' дверей, ' + world.targets.length + ' объектов, ' + points.length + ' достижимых позиций');
});

test('перестройка третьего этажа блокирует короткий путь, но оставляет выход через соседний коридор', t => {
  const world=makeWorld(t);
  toggleAll(world,true);
  const start={x:33,y:0,z:40.75};
  const goal=world.targets.find(target=>target.type==='alteredPassage');
  const refuge=world.targets.find(target=>target.type==='safeRoom');
  assert.ok(goal && refuge);
  world.setCampaignPhase({revealed:true,altered:true,refuge:false});
  world.update(0,start,true,'integrated');
  assert.ok(world.move(start.x,start.z,start.y,3,0).x<34.56);
  const route=reachable(world,start);
  assert.ok(approach(route,world,goal));
  assert.ok(approach(route,world,refuge));
  world.setCampaignPhase({revealed:true,altered:false,refuge:true});
  assert.ok(world.move(start.x,start.z,start.y,3,0).x>35.9);
  assert.equal(world.inRefuge({x:refuge.x,y:0,z:refuge.z}),true);
  assert.equal(world.inRefuge(start),false);
});

test('каждая дверь блокирует проход в закрытом состоянии и пропускает в открытом', t => {
  const world = makeWorld(t);
  const doors = toggleAll(world, false);
  assert.ok(doors.length);
  const halls = reachable(world, world.spawn);
  for (const door of doors) {
    // The concealed door is reached from within the normal storage room.
    const approaches=door.room==='506-annex'?reachable(world,world.spawn):halls;
    assert.ok(approach(approaches, world, door), 'закрытая дверь недоступна снаружи ' + door.label);
    const { x, z } = door.normal;
    const floorY = (door.floor - 3) * floorHeight;
    const cross = () => world.move(door.x - x * .64, door.z - z * .64, floorY, x * 1.28, z * 1.28);
    let p = cross();
    assert.ok((p.x - door.x) * x + (p.z - door.z) * z < 0, 'проход сквозь закрытую ' + door.label);
    door.activate();
    world.update(1, world.spawn, true, 'low');
    p = cross();
    assert.ok((p.x - door.x) * x + (p.z - door.z) * z > .38, 'не открылась ' + door.label);
  }
});

test('поездка на лифте оставляет игрока у доступного выхода на выбранном этаже', t => {
  const world = makeWorld(t);
  toggleAll(world, true);
  for (const from of levels) for (const to of levels.filter(n => n !== from)) {
    const source = world.targets.find(t => t.type === 'lift' && t.floor === from);
    const target = world.targets.find(t => t.type === 'lift' && t.floor === to);
    assert.ok(source && target);
    const p = world.liftTo({ x: source.x, y: (from - 3) * floorHeight, z: source.z }, to);
    assert.equal(world.floorAt(p.y), to);
    assert.ok(Math.hypot(target.x - p.x, target.z - p.z) < 3);
    const escape = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => world.move(p.x, p.z, p.y, dx, dz));
    assert.ok(escape.some(q => Math.hypot(q.x - p.x, q.z - p.z) > .6), 'выход из лифта ' + to);
  }
});

test('монстр догоняет стоящего с фонарём игрока на каждом этаже с реальными коллизиями', t => {
  const world = makeWorld(t);
  for (const floor of levels) {
    const player = {x: 25.75, y: (floor - 3) * floorHeight, z: 25, yaw: Math.PI / 2};
    assert.ok(world.canStand(player), 'позиция в коридоре этажа ' + floor);
    let catches = 0;
    const game = createGameplay(world, new THREE.Scene(), {notify() {}, caught() { catches++; }});
    t.after(() => game.dispose());
    game.start({version: 2, stage: 0, flashlight: true});
    for (let frame = 0; frame < 900; frame++) game.update(.05, player);
    assert.equal(catches, 1, 'монстр должен поймать игрока на этаже ' + floor);
  }
});

test('на третьем этаже патрули сменяются по одному и исчезают после отключения реле', t => {
  const scene=new THREE.Scene();
  const world=makeWorld(t,scene);
  const player={x:16.5,y:0,z:17.2,yaw:0};
  const game=createGameplay(world,scene,{notify(){},caught(){assert.fail('игрок вне маршрутов патруля');}});
  t.after(()=>game.dispose());
  const visible=()=>scene.children.filter(node=>node.name==='floor-monster' && node.visible);
  game.start({version:3,campaign:{index:15}});
  game.update(.05,player);
  assert.equal(visible().length,0);
  for(const [step,variant] of [['reconcile',5],['drain',3],['exitRelease',4]]){
    game.start({version:3,campaign:{step}});
    game.update(.05,{...player,y:3.6});
    assert.equal(visible().length,0);
    game.update(.05,player);
    assert.equal(visible().length,1);
    const [actor]=visible();
    assert.equal(actor.userData.floor,variant);
    const start=actor.position.clone();
    for(let i=0;i<100;i++)game.update(.05,player);
    assert.ok(actor.visible && world.canStand(actor.position));
    assert.ok(Math.abs(actor.position.y)<.01 && actor.position.distanceTo(start)>2);
  }
  game.update(.05,{...player,y:3.6});
  assert.equal(visible().length,0);
  game.start({version:3,campaign:{step:'exit'}});
  for(let i=0;i<400;i++)game.update(.05,player);
  assert.equal(visible().length,0);
});

test('монстр открывает закрытую за игроком дверь и продолжает погоню', t => {
  const world = makeWorld(t);
  t.mock.method(Math, 'random', () => .1);
  const door = world.targets.find(target => target.type === 'door' && target.room === '306');
  const player = {x: door.x + 13, z: door.z + 1.25, y: 0, yaw: Math.PI / 2};
  let catches = 0;
  const game = createGameplay(world, new THREE.Scene(), {notify() {}, caught() { catches++; }});
  t.after(() => game.dispose());
  game.start({version: 2});
  const tick = () => {
    game.update(.05, player);
    world.update(.05, player, false, 'low');
  };
  for (let frame = 0; frame < 530; frame++) tick();
  door.activate();
  for (let frame = 0; frame < 100; frame++) {
    Object.assign(player, world.move(player.x,player.z,player.y,Math.max(-.215,door.x-player.x),0));
    game.update(.05, player, {moving:true,running:true});
    world.update(.05, player, false, 'low');
    if (Math.abs(player.x-door.x)<.001) break;
  }
  for (let frame = 0; frame < 13; frame++) {
    Object.assign(player, world.move(player.x,player.z,player.y,0,-.215));
    game.update(.05, player, {moving:true,running:true});
    world.update(.05, player, false, 'low');
  }
  assert.ok(player.z < door.z-1, 'игрок успел войти в кабинет');
  door.activate();
  assert.match(door.label,/Открыть/);
  game.toggleLight();
  for (let frame = 0; frame < 320 && !catches; frame++) tick();
  assert.match(door.label,/Закрыть/, 'монстр открыл дверь');
  assert.equal(catches,1);
});
