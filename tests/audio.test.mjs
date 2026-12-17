import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {createOfficeAudio} from '../src/audio.js';

// Trace scheduled sources and their routes without requiring an audio device.
async function setup(t,beforeDecode){
  const starts=[],nodes=[],missing=[];
  const param=()=>({
    value:1,events:[],
    setTargetAtTime(v,time){this.events.push([v,time]);},
    cancelScheduledValues(){this.events=[];},
    setValueAtTime(){},linearRampToValueAtTime(){},
  });
  function node(){
    const n={
      next:[],connect(other){this.next.push(other);return other;},disconnect(){},setPosition(...coords){this.position=coords;},
      gain:param(),delayTime:param(),pan:param(),frequency:param(),Q:param(),playbackRate:param(),
      threshold:param(),ratio:param(),knee:param(),attack:param(),release:param(),
      start(time,offset){if(!this.loop)starts.push({source:this,time,offset,file:this.buffer.file});},
      stop(){},
    };
    nodes.push(n);
    return n;
  }
  const original=globalThis.AudioContext;
  globalThis.AudioContext=class {
    currentTime=4;
    createGain=node;createStereoPanner=node;createPanner=node;createBiquadFilter=node;
    createBufferSource=node;createWaveShaper=node;createDelay=node;createDynamicsCompressor=node;
    destination=node();
    async decodeAudioData(file){return {file,duration:20};}
    async close(){} async suspend(){} async resume(){}
  };
  t.mock.method(globalThis,'fetch',async url=>{
    if(!existsSync(url))missing.push(url.href);
    return {ok:true,arrayBuffer:()=>url.pathname.split('/').at(-1)};
  });
  const audio=createOfficeAudio();
  t.after(()=>{
    audio.dispose();
    if(original===undefined)delete globalThis.AudioContext;
    else globalThis.AudioContext=original;
  });
  audio.resume();
  beforeDecode?.(audio);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(missing,[]);
  return {audio,starts,nodes};
}

test('запись смены не отменяет загружаемые шаги и не сдвигает источник звука',async t=>{
  const {starts,nodes}=await setup(t,audio=>{
    const step={x:1,y:0,z:2};
    audio.play('stalk',step,3);
    step.x=8;
    void audio.recording('incident');
    void audio.recording('archive');
  });
  assert.equal(starts.length,2);
  assert.ok(starts.some(s=>s.file.includes('footstep')));
  assert.ok(starts.some(s=>s.file==='archive.wav'));
  assert.deepEqual(nodes.find(node=>node.position)?.position,[1,0,2]);
});

test('крик запланирован через 160 мс, при повторе меняется дубль, эхо идёт в тот же канал',async t=>{
  const {audio,starts,nodes}=await setup(t);
  audio.setLevels({scares:-1,effects:2});
  const volume=nodes.find(n=>n.gain.events.at(-1)?.[0]===0);
  assert.ok(volume);
  const allPathsMuted=n=>n===volume || n.next.length>0 && n.next.every(allPathsMuted);
  const point={x:1,y:1,z:0};
  audio.play('scare',point,3,4);
  audio.play('scare',point,3,4);
  const direct=starts.filter(s=>s.file==='monster-female-screams.ogg' && s.time===4.16);
  assert.equal(direct.length,2);
  assert.notEqual(direct[0].offset,direct[1].offset);
  assert.ok(starts.every(({source})=>allPathsMuted(source)));
  audio.play('step',point,3);
  assert.equal(allPathsMuted(starts.at(-1).source),false);
  const limiter=nodes.find(n=>n.curve);
  assert.ok(limiter.curve.every(v=>Number.isFinite(v) && Math.abs(v)<.88));
});

test('пауза фона возвращает громкость, а повторная команда не дублирует пространственные события',async t=>{
  const {audio,starts,nodes}=await setup(t);
  audio.hush(.7);
  const hush=nodes.find(n=>n.gain.events.at(-1)?.[1]===4.7);
  assert.deepEqual(hush.gain.events,[[0,4],[1,4.7]]);
  for(const name of ['growl','sob','scrape','stampede','distantCry','heavyBreath','whisper']){
    const count=starts.length;
    for(let i=0;i<2;i++)audio.play(name,{x:2,y:1,z:2},3);
    assert.equal(starts.length-count,name==='stampede'?7:1,name);
  }
});
