import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from 'three';
import {createHouseGame,validHouseSave} from '../src/house-game.js';
import {points} from '../src/house-plan.js';
import {notebook} from '../src/house-story.js';
import {buildWinterYard} from '../src/winter-yard.js';

const world={yardSolids:buildWinterYard(new Scene(),'integrated',{year:2004}).solids};

// Use the same movement, focus selection and interaction API as the player.
// The route supplies only a direction. It never advances the player's feet.
function play(checkpoint){
  let saved;
  const game=createHouseGame(world,{store:data=>{saved=JSON.parse(JSON.stringify(data));}},checkpoint);
  const s=game.state,p=s.player;
  function wait(seconds){
    for(let i=0;i<Math.ceil(seconds*30);i++)game.update(1/30);
  }
  function walk(x,y,z){
    const goal={x,y,z};
    for(let i=0;i<1200;i++){
      assert.equal(s.phase,'play',s.stage+' '+JSON.stringify(p));
      if(Math.hypot(p.x-x,p.y-y,p.z-z)<.09)return;
      const to=game.route.toward(p,goal);
      assert.ok(to,s.stage+' '+JSON.stringify({p,goal}));
      p.yaw=Math.atan2(p.x-to.x,p.z-to.z);
      game.update(1/30,{forward:1,run:true});
    }
    assert.fail(s.stage+' '+JSON.stringify({p,goal}));
  }
  function use(id,...where){
    if(where.length)walk(...where);
    if(id!=='back'){
      const [x,y,z]=points[id];
      p.yaw=Math.atan2(p.x-x,p.z-z);
      p.pitch=Math.atan2(y-p.y-s.eyeHeight,Math.hypot(x-p.x,z-p.z));
    }
    assert.equal(game.target()?.id,id,s.stage+' '+JSON.stringify(p));
    game.use();
    if(game.task)wait(game.task.seconds+.05);
  }
  function answer(...choices){
    for(const n of choices){
      assert.ok(game.conversation?.choices[n],s.stage);
      game.choose(n);
    }
    assert.equal(game.conversation,null);
  }
  function save(){
    assert.ok(validHouseSave(saved));
    assert.equal(saved.stage,s.stage);
    return saved;
  }
  return {game,s,p,use,answer,wait,save};
}

function evening(){
  const {game,s,p,use,answer,wait,save}=play();
  use('exit',0,0,-1);
  use('neighbour',0,9,8.35);answer(0,1,0);
  use('flat',0,12,8);answer(1);
  assert.equal(s.doors.flat,false);
  use('flat');answer(0);
  use('flat',0,12,6);
  use('coat',1.8,12,5.75);
  use('coat');answer(0);
  assert.deepEqual(notebook(save()).notes.map(([name])=>name),['Чужая квитанция']);
  use('keys',-.8,12,5.4);
  use('bag',-2,12,.8);
  use('note',-2.25,12,3);
  answer(0);
  use('dishes',-2.4,12,1.3);
  use('kettle',-2.4,12,2.4);
  use('tv',1.3,12,1.3);
  use('remote',2.2,12,1.3);answer(0);
  game.phone('reply');
  use('tape',1.55,12,3.3);answer(0);
  use('tape');answer(1);
  use('tape');
  use('kettle',-2.4,12,2.4);
  use('window',-2,12,.8);use('window');
  use('kettle',-2.4,12,2.4);
  use('meal',-2,12,.8);answer(0);
  use('tv',1.3,12,1.3);
  use('peephole',0,12,6);use('back');wait(.1);
  use('meal',-2,12,.8);
  use('dishes',-2.4,12,1.3);
  use('peephole',0,12,6);use('back');wait(.1);answer(0);
  use('note',-2.25,12,3);
  use('garbage',-2.4,12,1.3);
  use('keys',-.8,12,5.4);
  use('flat',0,12,6);use('flat',0,12,8);
  use('neighbour',0,9,8.35);answer(0);
  use('panel',.6,3,8);answer(1);
  game.light();
  assert.equal(s.torch,false);
  use('exit',0,0,1);
  use('bin',9,0,-8);
  p.yaw=Math.atan2(p.x+2,p.z);p.pitch=.75;wait(4.2);
  assert.equal(s.stage,'sms');
  game.phone('unknown');
  assert.ok(s.flags.voicemail);
  answer(0);wait(.1);
  use('exit',0,0,-1);
  use('panel',.6,3,8);use('panel');answer(0);
  assert.equal(s.torch,true);
  game.light();assert.equal(s.torch,false);
  use('flat',0,12,8);answer(0);
  use('flat',0,12,6);
  use('closet',-2.5,12,5.5);
  use('bath',1.8,12,5.45);
  use('meal',-2,12,.8);answer(0);
  use('window');
  use('tv',1.3,12,1.3);
  assert.equal(s.stage,'call');
  return save();
}

function intrusion(start,anton){
  const {game,s,use,answer,wait,save}=play(start);
  game.phone('anton');answer(anton?0:1);
  use('tape',1.55,12,3.3);use('tape');answer(0);
  wait(17.2);
  if(anton)use('tape');
  use('peephole',0,12,6);wait(3);answer(1,0);
  assert.equal(s.stage,'hide');
  use('flat');
  assert.equal(s.flags.entry,28);
  if(anton)use('closet',-2.5,12,5.5);
  else {
    use('chair',1.55,12,2.95);
    assert.equal(s.flags.entry,37);
    use('bed',2.25,12,2);
  }
  wait(14);
  assert.equal(s.phase,'play');
  assert.equal(s.stage,'escape');
  game.leave();
  if(anton){
    use('store',-1,6,8);
    use('storeHide',-4.5,6,8);
  }else{
    use('dwelling',0,6,8);
    use('closet3',-2.5,6,5.5);
  }
  wait(15);
  assert.equal(s.stage,'latch');
  return save();
}

function escape(start,ledger){
  const {game,s,use,answer}=play(start);
  assert.equal(s.hidden,s.flags.anton?'storeHide':'closet3');
  game.leave();
  if(ledger){
    use('archive',-3.5,6,8.6);answer(0);
    const book=notebook(s);
    assert.deepEqual(book.notes.map(([name])=>name),['Чужая квитанция','Обратный звонок','Свежий срез','Журнал дежурств']);
    assert.ok(book.items.includes('Кассета с записью'));
    assert.ok(!book.items.includes('Журнал дежурств'));
  }
  use('latch',.4,0,1);
  if(s.flags.anton)use('car',-10,0,-5);
  else use('help',-6,0,-1);
  assert.equal(s.phase,'won');
  return game.ending.title;
}

test('Сосед с четвёртого — весь маршрут с восстановлением из сохранений и тремя развязками',()=>{
  const call=evening();
  const car=intrusion(call,true);
  assert.equal(escape(car,true),'Последнее сообщение');
  assert.equal(escape(car,false),'Я успел');
  assert.equal(escape(intrusion(call,false),false),'Никого не нашли');
});

test('Повреждённые сохранения не загружаются, а рабочая точка не меняется при продолжении',()=>{
  const data=play().save();
  for(const partial of [{stage:'unknown'},{player:null},{flags:'bad'},{doors:{}},{items:[{}]},
    {messages:[null]},{hidden:'sofa'},{eyeHeight:null},{freeDoors:['missing']},{phoneAt:{x:1}}]){
    assert.equal(validHouseSave({...data,...partial}),false);
  }
  const {game,s}=play(data);
  game.phone('silent');game.phone('alarm');
  assert.equal(s.silent,true);
  assert.equal(s.phoneAt,null);
  assert.equal(data.silent,false);
});

test('Мобильный можно забрать до звонка или оставить как приманку на восемь секунд',()=>{
  const sounds=[];
  const game=createHouseGame(world,{sound:(id,at)=>{if(id==='ring')sounds.push(at);}});
  const s=game.state;
  s.hunt=true;s.stage='search';s.neighbor.visible=true;
  game.phone('alarm');
  assert.equal(game.target().id,'pickup');
  game.use();assert.equal(s.phoneAt,null);
  function advance(seconds){for(let i=0;i<seconds*60;i++)game.update(1/60);}
  advance(9);
  assert.deepEqual(sounds,[]);
  game.phone('alarm');
  const dropped={...s.phoneAt};
  advance(7);
  assert.deepEqual(sounds,[]);
  advance(2);
  assert.deepEqual(sounds,[dropped]);
});
