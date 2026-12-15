import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {createHorrorScore} from '../src/horror-score.js';

test('звуковые дорожки синхронизируются, а музыкальные сцены плавно меняют баланс',async t=>{
  const starts=[], gains=[], requests=[];
  let releaseOffice, chaseLoaded, loaded;
  const officeReady=new Promise(resolve=>{releaseOffice=resolve;});
  const chaseReady=new Promise(resolve=>{chaseLoaded=resolve;});
  const ready=new Promise(resolve=>{loaded=resolve;});
  t.mock.method(globalThis,'fetch',async url=>{
    const name=url.pathname.split('/').at(-1);
    requests.push(name);
    if(name==='office.wav')await officeReady;
    const bytes=await readFile(url);
    return {ok:true,arrayBuffer:()=>bytes};
  });
  const context={
    currentTime:10,
    state:'running',
    createGain(){
      const gain={value:1,setTargetAtTime(value,time,constant){Object.assign(this,{value,time,constant});}};
      gains.push(gain);
      return {gain,connect(){}};
    },
    async decodeAudioData(bytes){
      assert.equal(bytes.toString('ascii',0,4),'RIFF');
      assert.equal(bytes.readUInt32LE(40),32*24000*4);
      return {};
    },
    createBufferSource(){
      return {connect(){},start(time,offset){
        starts.push({time,offset,loop:this.loop});
        if(starts.length===2)chaseLoaded();
        if(starts.length===5)loaded();
      }};
    },
  };
  const score=createHorrorScore(context,{});
  assert.deepEqual(requests,['office.wav']);
  context.currentTime=10.55;
  score.setScene('hunt');
  await chaseReady;
  assert.deepEqual(requests,['office.wav','hunt.wav','finale.wav']);
  assert.deepEqual(starts,Array.from({length:2},()=>({time:10.55,offset:.5,loop:true})));
  context.currentTime=11.05;
  releaseOffice();
  await ready;
  assert.deepEqual(requests,['office.wav','hunt.wav','finale.wav','presence.wav','evidence.wav']);
  assert.deepEqual(starts.slice(2),Array.from({length:3},()=>({time:11.05,offset:1,loop:true})));
  const [music,office,presence,hunt,evidence,finale]=gains;
  score.setScene('explore');
  score.update(.05);
  assert.ok(office.value>0 && hunt.value===0);
  score.update(.68);
  assert.ok(presence.value>0);
  score.setScene('hunt');
  assert.ok(hunt.value>presence.value && hunt.constant>0);
  score.setScene('discovery');
  assert.ok(evidence.value>.5 && hunt.value===0);
  score.setScene('finale');
  assert.ok(finale.value>.5 && evidence.value===0);
  score.setVolume(.21);
  assert.equal(music.value,.21);
  score.reset();
  assert.ok(gains.slice(1).every(stem=>stem.value===0 && stem.constant>0));
});
