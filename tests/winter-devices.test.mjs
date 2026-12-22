import test from 'node:test';
import assert from 'node:assert/strict';
import {createDevice} from '../src/winter-devices.js';
import {trail} from '../src/winter-night.js';
import {gate} from '../src/winter-district-plan.js';
import {directions} from '../src/winter-path.js';
import {createWinterGame,validWinterSave} from '../src/winter-game.js';

const solutions={
  phone:['8362','1947'],
  power:['24','135','235'],
  radio:['WWWDDDD','SSDDDDDDD'],
  lock:['042','375'],
  tape:['31425'],
  map:['DDSSAASSDDDDWWWWDDSSSSDDDDWWAAWWDDD','DDDDDDDDDDWWAAAWWDWWAAASSAAWWAASSA']
};
const arrows={W:'ArrowUp',S:'ArrowDown',A:'ArrowLeft',D:'ArrowRight'};
const counts={};
const flat={solids:[],spots:{}},yard={solids:[],kiosk:gate};
const start={version:1,stage:'district',called:true,index:0,evidence:[],effort:1,...gate};

test('От почты до автобуса — карта, все переходы, загрузка контрольных точек и сигнал',()=>{
  let saved=start;
  const resume=()=>createWinterGame(flat,yard,{save:data=>saved=data},saved);
  const variants={};
  for(const [index,goal] of trail.entries()){
    assert.ok(validWinterSave(saved));
    const game=resume(),s=game.state,d=s.district;
    assert.equal(d.index,index);
    assert.equal(d.target,goal.id);
    assert.ok(s.called);
    game.press('KeyM');
    game.update(5,{forward:1});
    assert.ok(d.map && !s.time && s.player.x===saved.x);
    game.use();
    assert.ok(!d.map);
    // The district tests exercise the walk itself. Start at its last step.
    Object.assign(s.player,directions(goal)(saved).at(-1));
    game.update(.05);
    game.use();
    if(goal.action==='signal'){
      const blink=duration=>{game.light();game.update(duration);game.light();};
      blink(1.2);
      assert.equal(d.signal,1);
      blink(.3);blink(.2);
      assert.equal(d.signal,3);
      blink(1.2);
      assert.equal(s.phase,'ride');
      assert.equal(game.target(),null);
      game.update(6.4);
      assert.equal(s.phase,'won');
      continue;
    }
    if(!goal.action){
      assert.ok(d.open);
      game.update(10,{forward:1});
      assert.equal(s.time,.05);
      const variant=variants[goal.device]??0;
      variants[goal.device]=variant+1;
      for(const key of solutions[goal.device][variant])game.press(arrows[key]??'Digit'+key);
      game.press('Enter');
    }
    assert.equal(saved.index,index+1);
    assert.equal(d.index,saved.index);
    assert.ok(!d.open && !d.device);
  }
});

test('Сохранение у фургона не позволяет дважды собрать одну улику',()=>{
  let data;
  const load=snapshot=>createWinterGame(flat,yard,{save:value=>data=value},snapshot);
  const game=load({...start,x:-90,z:95});
  assert.equal(game.target().id,'clue');
  game.use();
  assert.equal(data.evidence.length,1);
  assert.equal(load(data).target(),null);
  for(const extra of [{index:trail.length},{evidence:[0,0]},{x:Infinity},{effort:-1},{x:-90,z:97}]){
    assert.equal(validWinterSave({...data,...extra}),false);
  }
});
for(const {name,device:kind,action} of trail){
  if(action)continue;
  const variant=counts[kind]??0;
  counts[kind]=variant+1;
  test(name+' — устройство решается с клавиатуры',()=>{
    const challenge=createDevice(kind,variant);
    challenge.press('Enter');
    assert.ok(challenge.view().status);
    challenge.update(5);
    assert.equal(challenge.view().status,'');
    const solution=solutions[kind][variant];
    for(const key of solution){
      challenge.press(arrows[key]?(variant?'Key'+key:arrows[key]):'Digit'+key);
      challenge.update(1/60);
      const {title,instruction,hint,lines}=challenge.view();
      assert.ok(title && instruction && hint);
      assert.ok(lines.length<=8 && lines.every(line=>line.length<=32));
      assert.equal(challenge.done,false);
    }
    challenge.press('Enter');
    assert.ok(challenge.done,JSON.stringify(challenge.view()));
  });
}

test('после неверного кода замок позволяет исправить набор и повторить попытку',()=>{
  const lock=createDevice('lock');
  for(const key of ['Digit1','Digit2','Digit3','Enter','Numpad0','Numpad5','Space','Numpad4','Numpad2']){
    lock.press(key);
    assert.equal(lock.done,false);
  }
  lock.press('NumpadEnter');
  assert.ok(lock.done);
});
