import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCampaign } from '../src/campaign.js';
import { createLanSession } from '../src/lan-session.js';

test('гость решает сюжетное и побочное задания, а ведущий применяет результаты для всей комнаты', () => {
  const panel={type:'panel',x:10,y:1.41,z:12,floor:3,activate(){this.open=true;}};
  const echo={type:'echoConsole',room:'307',sideMission:true,x:10,y:1.41,z:14,floor:3};
  const players=['host','guest'].map(id=>({
    id,name:id,player:{x:10,y:0,z:13,yaw:0,pitch:0},
  }));
  const actions=[];
  let latest=null, cursor=0;
  const clients=new Map();
  function connection(id){
    return {
      id,host:id==='host',code:'TEST23',initial:{players},
      start(snapshot,receive){clients.set(id,{snapshot,receive,ack:0});},
      send(action){actions.push({id,action,cursor:++cursor});},
    };
  }
  function pump(){
    const host=clients.get('host'), guest=clients.get('guest');
    host.ack=host.receive({players,actions},host.ack);
    latest=JSON.parse(JSON.stringify(host.snapshot().world));
    guest.receive({players,world:latest});
  }
  const noop=()=>{};
  const world={
    targets:[panel,echo],floorAt:()=>3,visibleTarget:()=>true,
    networkState:()=>({open:panel.open===true}),
  };
  const host=createLanSession(connection('host'),world,{
    choose(){assert.fail('Диалог гостя открылся у ведущего');},
    notify:noop,status:noop,networkTick:noop,
  });
  let dialog, office, campaign, record;
  const guest=createLanSession(connection('guest'),{...world,sync(state){office=state;}},{
    choose(record,answer){dialog={record,answer};},
    read(result){record=result;},
    notify:noop,status:noop,
  });
  const authoritative=createCampaign({index:7},{world,ui:host.gameplayUi,audio:{play:noop}});
  host.start({power:false,interact:authoritative.interact,networkState:()=>({campaign:authoritative.serialize()})},()=>players[0].player);
  guest.start({
    power:false,
    interact(){assert.fail('Гость изменил локальную копию щита');},
    syncState(state){campaign=state.campaign;},
    spatial:noop,
  },()=>players[1].player);
  pump();
  guest.interact(panel);
  pump();
  for(const [label,value] of [['Источник резерва','АВР'],['Гнездо для вставки','04'],['Выходная шина','Щ-401']]){
    assert.ok(dialog.record.lines.includes(label));
    const reply=dialog.answer;
    reply(value);
    reply(value); // Only the answer to the current step is accepted.
    pump();
  }
  assert.equal(authoritative.power,true);
  assert.deepEqual(campaign,authoritative.serialize());
  assert.equal(office.open,true);
  guest.interact(echo);
  pump();
  for(const value of ['listen-b','b','c','a']){
    assert.ok(dialog.record.options.some(option=>option.value===value));
    dialog.answer(value);
    pump();
  }
  assert.deepEqual(campaign.sideMissions,['echoConsole']);
  assert.equal(record.title,'Мёртвая линия');
  assert.equal(campaign.step,authoritative.serialize().step);
});

test('ведущий проверяет попытку гостя спрятаться и возвращает причину поимки', () => {
  const table={type:'hide',floor:3,x:1,y:.7,z:1};
  const players=['host','guest'].map(id=>({
    id,name:id,player:{x:1,y:0,z:0,yaw:0,pitch:0},
  }));
  const world={
    targets:[table],floorAt:()=>3,visibleTarget:()=>true,networkState:()=>({}),sync(){},
  };
  const clients=new Map(), actions=[], catches=[], checked=[], sounds=[];
  function connection(id){
    return {
      id,host:id==='host',code:'TEST23',initial:{players},
      start(snapshot,receive){clients.set(id,{snapshot,receive});},
      send(action){actions.push({id,action,cursor:actions.length+1});},
    };
  }
  const ui={notify(){},status(){},networkTick(){},caught(){assert.fail('Поймали ведущего вместо гостя');}};
  const host=createLanSession(connection('host'),world,ui);
  const guest=createLanSession(connection('guest'),world,{
    ...ui,caught:(floor,reason)=>catches.push({floor,reason}),
  });
  host.start({
    networkState:()=>({}),
    witnessHide(peer){
      checked.push(peer);
      host.gameplayUi.caught(peer.id,4,'witnessedHide');
    },
  },()=>players[0].player);
  const local={
    flashlight:true,
    interact(target){
      assert.equal(target,table);
      this.flashlight=false;
      players[1].player.hidden=true;
    },
    syncState(){},
    spatial:(...sound)=>sounds.push(sound),
  };
  guest.start(local,()=>players[1].player);
  guest.interact(table);
  const leading=clients.get('host');
  leading.receive({players,actions},0);
  host.gameplayUi.spatial('pursuitCry',{x:0,y:1.25,z:2},3,5);
  clients.get('guest').receive({players,world:leading.snapshot().world});
  assert.equal(checked.length,1);
  assert.equal(checked[0].id,'guest');
  assert.equal(checked[0].flashlight,true);
  assert.deepEqual(catches,[{floor:4,reason:'witnessedHide'}]);
  assert.deepEqual(sounds,[['pursuitCry',{x:0,y:1.25,z:2},3,5]]);
});
