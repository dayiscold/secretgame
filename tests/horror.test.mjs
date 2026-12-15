import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {createHorror} from '../src/horror.js';
import {PLAYER_SPRINT_SPEED} from '../src/gameplay.js';

function chase(){
  const yAt=z=>Math.max(0,Math.min(3.6,(z-50)*.45));
  const floors=[], sounds=[];
  const entity={body:new Group(),selectFloor:floor=>floors.push(floor),animate(){}};
  const world={
    targets:[],
    floorAt:y=>y>=1.8?4:3,
    canStand:p=>Math.abs(p.y-yAt(p.z))<.2,
    visibleTarget:()=>true,
    move(x,z,y,dx,dz){return {x:x+dx,z:z+dz,y:yAt(z+dz)};},
  };
  const horror=createHorror(world,entity,{play:(event,source,floor)=>sounds.push({event,source,floor})},{},()=>.18);
  const player={x:0,z:0,y:0,yaw:Math.PI};
  function walk(phase,seconds,speed=2.85){
    for(let i=0;i<seconds*10;i++){
      Object.assign(player,world.move(player.x,player.z,player.y,0,speed*.1));
      if(horror.update(.1,player,{phase,moving:true,running:true,light:true}))return true;
    }
    return false;
  }
  return {horror,entity,world,player,floors,sounds,walk};
}

test('первая глава оставляет игроку время освоиться и подаёт звуковые сигналы',()=>{
  const {horror,entity,sounds,walk}=chase();
  assert.equal(walk(1,45),false);
  assert.equal(entity.body.visible,false);
  assert.equal(horror.state,'quiet');
  assert.ok(sounds.length>=1);
});

test('во время охоты сущность проходит на следующий этаж без смены позиции скачком',()=>{
  const {horror,entity,player,floors,walk}=chase();
  assert.equal(walk(4,17),false);
  assert.equal(horror.state,'pursuit');
  assert.equal(floors.at(-1),3);
  assert.equal(walk(4,7),false);
  assert.equal(floors.at(-1),4);
  assert.ok(entity.body.position.z<player.z);
  assert.ok(entity.body.position.y>1.8);
});

test('звонок отвлекает сущность от увиденного игрока',()=>{
  const {horror,player,walk}=chase();
  walk(4,20);
  assert.equal(horror.state,'pursuit');
  horror.distract({x:0,y:0,z:34});
  assert.equal(horror.state,'distracted');
  for(let i=0;i<30;i++)assert.equal(horror.update(.1,player,{phase:4,light:true}),false);
});

test('сущность кричит вблизи видимого игрока во время погони с паузой между криками',()=>{
  const {horror,entity,world,player,sounds,walk}=chase();
  walk(4,17);
  assert.equal(horror.state,'pursuit');
  const screams=()=>sounds.filter(({event})=>event==='scream');
  const tick=(gap,hidden=false)=>{
    entity.body.position.set(player.x,player.y,player.z-gap);
    return horror.update(.1,player,{phase:4,light:true,hidden});
  };
  assert.equal(tick(4),false);
  assert.equal(tick(2,true),false);
  world.visibleTarget=()=>false;
  assert.equal(tick(2),false);
  assert.equal(screams().length,0);
  world.visibleTarget=()=>true;
  assert.equal(tick(2),false);
  const {x,y,z}=entity.body.position;
  assert.deepEqual(screams(),[{event:'scream',source:{x,y:y+1.25,z},floor:3}]);
  for(let i=0;i<50;i++)assert.equal(tick(2),false);
  assert.equal(screams().length,1);
  for(let i=0;i<15;i++)assert.equal(tick(2),false);
  assert.equal(screams().length,2);
  for(let i=0;i<65;i++)assert.equal(tick(4),false);
  assert.equal(tick(.2),true);
  assert.equal(screams().length,2);
});

test('после затишья сущность патрулирует и проверяет место, откуда донёсся шум',()=>{
  const {horror,entity,world,player,sounds}=chase();
  world.visibleTarget=()=>false;
  const tick=(controls={})=>horror.update(.1,player,{phase:3,...controls});
  for(let i=0;i<200;i++)assert.equal(tick(),false);
  assert.equal(horror.state,'quiet');
  assert.equal(entity.body.visible,false);
  for(let i=0;i<200 && horror.state==='quiet';i++)assert.equal(tick(),false);
  assert.equal(horror.state,'patrol');
  assert.ok(world.canStand(entity.body.position));
  const entry=entity.body.position.clone();
  for(let i=0;i<8;i++)assert.equal(tick(),false);
  assert.ok(entity.body.position.distanceTo(entry)>.6);
  assert.ok(sounds.some(({event})=>event==='stalk'));
  for(let i=0;i<3;i++)assert.equal(tick({moving:true,running:true}),false);
  assert.equal(horror.state,'investigate');
  const noise=entity.body.position.clone().copy(player);
  player.x+=9;
  for(let i=0;i<100 && horror.state==='investigate';i++)assert.equal(tick({hidden:true}),false);
  assert.equal(horror.state,'search');
  assert.ok(entity.body.position.distanceTo(noise)<.2);
  for(let i=0;i<30;i++)assert.equal(tick({hidden:true}),false);
  assert.ok(entity.body.position.distanceTo(noise)>1);
  for(let i=0;i<90;i++)assert.equal(tick({hidden:true}),false);
  assert.equal(horror.state,'quiet');
  assert.equal(entity.body.visible,false);
});

test('сценарная погоня начинается только с доступного места',()=>{
  const {horror,world,entity,player}=chase();
  const canStand=world.canStand;
  world.canStand=()=>false;
  assert.equal(horror.forcePursuit(player),false);
  assert.equal(horror.state,'quiet');
  world.canStand=canStand;
  assert.equal(horror.forcePursuit(player),true);
  assert.equal(horror.state,'pursuit');
  const start=entity.body.position.clone();
  assert.ok(world.canStand(start));
  assert.ok(start.distanceTo(player)>5);
  assert.equal(horror.forcePursuit(player),true);
  assert.deepEqual(entity.body.position,start);
});

test('вход в укрытие проверяется по линии зрения в момент взаимодействия',()=>{
  const {horror,entity,world,player}=chase();
  assert.equal(horror.witnessHide(player,{light:true}),false);
  assert.equal(horror.forcePursuit(player),true);
  entity.body.position.set(player.x,player.y,player.z-3);
  assert.equal(horror.update(.1,player,{phase:4,light:true}),false);
  assert.equal(horror.witnessHide(player,{light:true}),true);
  world.visibleTarget=()=>false;
  assert.equal(horror.witnessHide(player,{light:true}),false);
  world.visibleTarget=()=>true;
  assert.equal(horror.witnessHide({...player,y:3.6},{light:true}),false);
  assert.equal(horror.witnessHide(player,{light:true}),true);
});

test('сущность кричит при начале погони и бросается на игрока в прямом проходе',()=>{
  const {horror,entity,player,sounds}=chase();
  const motion=[];
  entity.animate=(time,moving,hunting,lunging)=>motion.push({moving,hunting,lunging});
  assert.equal(horror.forcePursuit(player),true);
  const {x,y,z}=entity.body.position;
  assert.deepEqual(sounds,[{event:'pursuitCry',source:{x,y:y+1.25,z},floor:3},{event:'door',source:{x,y,z},floor:undefined}]);
  horror.update(.5,player,{phase:4});
  assert.deepEqual(motion.at(-1),{moving:true,hunting:true,lunging:false});
  entity.body.position.set(x,y,player.z-3.1);
  horror.update(.12,player,{phase:4});
  assert.deepEqual(motion.at(-1),{moving:true,hunting:true,lunging:true});
  assert.ok(entity.body.position.z>player.z-2.6);
});

test('бег увеличивает дистанцию даже после рывка монстра и позволяет уйти из поля зрения',()=>{
  const {horror,entity,world,player,walk}=chase();
  assert.equal(horror.forcePursuit(player),true);
  for(let i=0;i<5;i++)assert.equal(horror.update(.1,player,{phase:4,light:true}),false);
  entity.body.position.set(player.x,player.y,player.z-2.6);
  const gap=()=>entity.body.position.distanceTo(player);
  const startingGap=gap();
  assert.equal(walk(4,4,PLAYER_SPRINT_SPEED),false);
  assert.ok(gap()>startingGap+2.5);
  world.visibleTarget=()=>false;
  for(let i=0;i<61;i++)assert.equal(horror.update(.1,player,{phase:4,crouch:true}),false);
  assert.equal(horror.state,'search');
});
