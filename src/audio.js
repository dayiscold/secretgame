import {createHorrorScore} from './horror-score.js';

const steps=['sfx100v2_footstep_01.ogg','sfx100v2_footstep_02.ogg','sfx100v2_footstep_wood_01.ogg',
  'sfx100v2_footstep_wood_02.ogg','sfx100v2_footstep_wood_03.ogg'];
const sounds={
  step:steps,
  door:['sfx100v2_door_01.ogg','sfx100v2_door_03.ogg'],
  knock:['wood_hit_03.ogg','wood_hit_04.ogg'],
  metal:['metal_slam_01.ogg','sfx100v2_metal_04.ogg'],
  shift:['wood_squeak_01.ogg','wood_cracking_04.ogg','metal_sheet_04.ogg'],
  static:['metal_sheet_04.ogg'],
  relay:['sfx100v2_switch_01.ogg','sfx100v2_switch_02.ogg'],
  pulse:['heartbeat.flac'],
  thunder:['sfx100v2_thunder_01.ogg'],
  whisper:['whisper.wav'],
  breath:['ghostbreath.flac'],
  ring:['phone.mp3'],
  printer:['sfx100v2_loop_machine_01.ogg'],
};
const aliases={creak:'shift',arc:'metal',click:'relay',lift:'relay',glimpse:'breath'};
const screamFile='monster-female-screams.ogg';
const monsterVoices={
  3:{
    take:{offset:.067,limit:1.07},caught:{offset:1.803,limit:.91},fallback:'scream-macro-1.wav',
    rate:1.13,echoGain:.48,echoDelay:0,echoRate:1.15,
    feet:{files:[steps[1],steps[4]],gain:.39,rate:1.18,limit:.53},
    lunge:{file:'ghostbreath.flac',gain:.29,rate:1.26,limit:.72},
  },
  4:{
    take:{offset:3.415,limit:.96},fallback:'scream-macro-3.wav',
    rate:.86,echoGain:.83,echoDelay:.06,echoRate:.84,
    feet:{files:['wood_squeak_01.ogg','wood_cracking_04.ogg'],gain:.37,rate:.86,limit:.48},
    lunge:{file:'ghostbreath.flac',gain:.29,rate:.78,limit:.66},
  },
  5:{
    take:{offset:5.211,limit:.89},fallback:'scream-macro-5.wav',
    rate:.78,echoGain:1.47,echoDelay:.115,echoRate:.73,
    feet:{files:['sfx100v2_metal_04.ogg','metal_sheet_04.ogg'],gain:.29,rate:.82,limit:.44},
    lunge:{file:'metal_sheet_04.ogg',gain:.27,rate:.71,limit:.63},
  },
};
const screamMix={
  pursuitCry:{gain:1.36,refDistance:6.5,rolloff:1.06,lowpass:5000,blockedLowpass:1150,blockedGain:.48,
    rate:.87,attack:.035,release:.24,echoGain:.30,echoDelay:.11,echoRate:.72,reverbMix:1.42},
  scream:{gain:1.64,refDistance:2.5,rolloff:1.17,lowpass:9500,blockedLowpass:850,blockedGain:.30,
    rate:1.02,attack:.009,release:.15,echoGain:.35,echoDelay:.037,echoRate:.71,reverbMix:1.06},
  scare:{gain:1.85,rate:1.04,attack:.007,release:.12,delay:.160,echoGain:.44,echoDelay:.034,echoRate:.75},
};
const ambienceSamples=['sfx100v2_loop_ambient_02.ogg','sfx100v2_loop_machine_01.ogg'];
const recordings=new Set(['incident','archive','mirror','dispatch']);
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));

function roomResponse(context){
  const res=context.createBuffer(2,Math.floor(context.sampleRate*1.35),context.sampleRate);
  for(let channel=0;channel<2;channel++){
    const data=res.getChannelData(channel);
    for(let i=0;i<data.length;i++){
      const time=i/context.sampleRate;
      if(time>.018)data[i]=(Math.random()*2-1)*.056*Math.exp(-(time-.018)*5.8);
    }
    for(const [delay,gain] of [[.031,.22],[.061,.14],[.119,.09],[.187,.06]]){
      const offset=Math.floor((delay+channel*.007)*context.sampleRate);
      if(offset<data.length)data[offset]+=gain;
    }
  }
  return res;
}

export function createOfficeAudio(){
  const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
  const levels={music:.65,ambience:.9,effects:.9};
  const buffers=new Map(), samples=new Map(), last=new Map(), activeSources=new Set();
  const activeVoices=new Map();
  const acoustics={reverb:.34,occluded:()=>false};
  let context, master, bed, effects, ambience, wet, send, score, powered, weather, speech, recording, active=false;
  let breathIn=0, runningTime=0, revision=0, voiceRevision=0, lastCry=-Infinity, listenerPosition=null;

  function prime(file){
    if(!context)return Promise.resolve();
    if(!samples.has(file)){
      const owner=context;
      samples.set(file,fetch(new URL('../assets/audio/'+file,import.meta.url))
        .then(response=>{if(!response.ok)throw Error('Audio unavailable');return response.arrayBuffer();})
        .then(data=>owner.state==='closed'?undefined:owner.decodeAudioData(data))
        .then(buffer=>{if(buffer && owner===context)buffers.set(file,buffer);return buffer;})
        .catch(()=>undefined));
    }
    return samples.get(file);
  }
  function background(file,bus){
    const owner=context;
    void prime(file).then(buffer=>{
      if(!buffer || context!==owner || owner.state==='closed')return;
      const source=context.createBufferSource();
      source.buffer=buffer;source.loop=true;source.connect(bus);source.start();
    });
  }
  function resume(){
    if(!Audio || active)return;
    if(!context){
      try{context=new Audio();}catch{return;}
      master=context.createGain();master.gain.value=.60;
      const limiter=context.createDynamicsCompressor();
      master.connect(limiter).connect(context.destination);
      bed=context.createGain();bed.connect(master);
      effects=context.createGain();effects.gain.value=levels.effects;effects.connect(master);
      ambience=context.createGain();ambience.gain.value=levels.ambience;ambience.connect(bed);
      const music=context.createGain();music.connect(bed);
      score=createHorrorScore(context,music,levels.music);
      wet=context.createConvolver();wet.buffer=roomResponse(context);
      send=context.createGain();send.gain.value=acoustics.reverb;
      wet.connect(send).connect(effects);
      weather=context.createGain();weather.gain.value=.08;weather.connect(ambience);
      powered=context.createGain();powered.gain.value=0;powered.connect(ambience);
      background(ambienceSamples[0],weather);background(ambienceSamples[1],powered);
      const fallbacks=Object.values(monsterVoices).map(voice=>voice.fallback);
      for(const file of new Set([...Object.values(sounds).flat(),screamFile,...fallbacks]))void prime(file);
    }
    active=true;
    const owner=context;
    void owner.resume().catch(()=>{if(context===owner)active=false;});
  }
  function pause(){
    active=false;revision++;voiceRevision++;runningTime=breathIn=0;lastCry=-Infinity;
    for(const source of activeSources)source.stop();
    activeSources.clear();
    activeVoices.clear();
    if(speech){globalThis.speechSynthesis?.cancel();speech=null;}
    recording=null;
    if(!context)return;
    score.reset();
    bed.gain.cancelScheduledValues(context.currentTime);
    bed.gain.setValueAtTime(1,context.currentTime);
    void context.suspend().catch(()=>{});
  }
  function listener(player,power,crouch,eye=null){
    if(!context || !active)return;
    const l=context.listener;
    const x=eye?.x??player.x,y=eye?.y??(player.y+(crouch?1:1.6)),z=eye?.z??player.z;
    listenerPosition={x,y,z};
    const dx=-Math.sin(player.yaw),dz=-Math.cos(player.yaw);
    if(l.positionX){
      l.positionX.value=x;l.positionY.value=y;l.positionZ.value=z;
      l.forwardX.value=dx;l.forwardY.value=0;l.forwardZ.value=dz;
      l.upX.value=0;l.upY.value=1;l.upZ.value=0;
    }else{
      l.setPosition(x,y,z);l.setOrientation(dx,0,dz,0,1,0);
    }
    powered.gain.setTargetAtTime(power?.10:0,context.currentTime,.25);
    weather.gain.setTargetAtTime(crouch?.051:.08,context.currentTime,.32);
  }
  function setLevels(values){
    for(const name of Object.keys(levels)){
      if(Number.isFinite(values[name]))levels[name]=clamp(values[name],0,1);
    }
    if(!context)return;
    score.setVolume(levels.music);
    ambience.gain.setTargetAtTime(levels.ambience,context.currentTime,.08);
    effects.gain.setTargetAtTime(levels.effects,context.currentTime,.08);
  }
  function setAcoustics(next){
    Object.assign(acoustics,next);
    if(context)send.gain.setTargetAtTime(acoustics.reverb,context.currentTime,.32);
  }
  function take(key,files){
    const other=files.filter(file=>file!==last.get(key));
    const pool=other.length?other:files;
    const file=pool[Math.floor(Math.random()*pool.length)];
    last.set(key,file);
    return file;
  }
  function playSample(file,point,options={}){
    if(!context || !active || !file)return;
    const {gain=.38,delay=0,limit=2.2,offset=0,floor,rate=1,attack=.01,release,
      refDistance=2,rolloff=1.19,lowpass,blockedLowpass=780,blockedGain=.32,reverbMix=1,voice=false}=options;
    const owner=context, rev=revision, requested=context.currentTime;
    function schedule(buffer){
      if(!buffer || !active || context!==owner || revision!==rev || context.currentTime-requested>.38)return;
      const t=Math.max(context.currentTime,requested+delay);
      const source=context.createBufferSource(), envelope=context.createGain();
      const length=Math.min(limit,buffer.duration-offset);
      if(length<=0)return;
      const duration=length/rate;
      source.buffer=buffer;source.playbackRate.value=rate;
      const spatial=point && [point.x,point.y,point.z].every(Number.isFinite);
      const position=spatial ? {...point,floor:point.floor??floor} : null;
      const capped=position && acoustics.occluded(position);
      const peak=gain*(capped?blockedGain:1);
      const fade=Math.min(release??duration*.16,duration*.55);
      envelope.gain.setValueAtTime(0,t);
      envelope.gain.linearRampToValueAtTime(peak,t+Math.min(attack,duration*.18));
      envelope.gain.setValueAtTime(peak,t+duration-fade);
      envelope.gain.linearRampToValueAtTime(0,t+duration);
      source.connect(envelope);
      const nodes=[source,envelope];
      let output=envelope;
      if(position || lowpass){
        const filter=context.createBiquadFilter();
        filter.type='lowpass';filter.frequency.value=capped?blockedLowpass:lowpass??7600;
        output.connect(filter);output=filter;nodes.push(filter);
      }
      if(position){
        const pan=context.createPanner();
        pan.panningModel='HRTF';pan.refDistance=refDistance;pan.maxDistance=42;pan.rolloffFactor=rolloff;
        pan.setPosition(position.x,position.y,position.z);
        output.connect(pan);output=pan;nodes.push(pan);
        if(reverbMix===1)pan.connect(wet);
        else{
          const roomGain=context.createGain();
          roomGain.gain.value=reverbMix;
          pan.connect(roomGain).connect(wet);nodes.push(roomGain);
        }
      }
      output.connect(effects);
      activeSources.add(source);
      if(voice)activeVoices.set(source,envelope);
      source.onended=()=>{
        activeSources.delete(source);activeVoices.delete(source);
        for(const node of nodes)node.disconnect();
      };
      source.start(t,offset,length);
      return source;
    }
    if(buffers.has(file))return schedule(buffers.get(file));
    void prime(file).then(schedule);
  }

  function duckBed(level,hold){
    const now=context.currentTime;
    bed.gain.cancelScheduledValues(now);
    bed.gain.setTargetAtTime(level,now,.045);
    bed.gain.setTargetAtTime(1,now+hold,.22);
  }
  function playMonsterVoice(event,point,floor,profile){
    const caught=event==='scare', now=context.currentTime;
    if(caught){
      voiceRevision++;
      lastCry=now+.85;
      for(const [source,envelope] of activeVoices){
        const gain=envelope.gain;
        if(gain.cancelAndHoldAtTime)gain.cancelAndHoldAtTime(now);
        else gain.cancelScheduledValues(now);
        gain.linearRampToValueAtTime(0,now+.045);
        source.stop(now+.05);
      }
      duckBed(.035,1.05);
    }else{
      if(now-lastCry<.32)return;
      lastCry=now;
      const eye=listenerPosition;
      if(event==='scream' && point && eye &&
        Math.hypot(point.x-eye.x,point.y-eye.y,point.z-eye.z)<4.4 &&
        !acoustics.occluded({...point,floor:point.floor??floor}))duckBed(.44,.55);
    }
    const sample=caught && profile.caught ? profile.caught : profile.take;
    const rev=voiceRevision, owner=context, mix=screamMix[event];
    const variation=.98+Math.random()*.04;
    function voice(buffer){
      if(!active || context!==owner || voiceRevision!==rev || context.currentTime-now>.20)return;
      const options={
        ...mix,...(buffer?sample:{offset:0,limit:.79}),
        floor,voice:true,rate:mix.rate*profile.rate*variation,
        delay:Math.max(0,now+(mix.delay??0)-context.currentTime),
      };
      const file=buffer?screamFile:profile.fallback;
      playSample(file,point,options);
      playSample(file,point,{
        ...options,gain:mix.echoGain*profile.echoGain,delay:options.delay+mix.echoDelay+profile.echoDelay,
        rate:mix.echoRate*profile.echoRate*variation,
        attack:.033,release:.26,lowpass:1750,blockedLowpass:640,
      });
    }
    if(buffers.has(screamFile))voice(buffers.get(screamFile));
    else void prime(screamFile).then(voice);
  }
  function play(event,point,floor,variant=floor){
    if(!active)return;
    const profile=Object.hasOwn(monsterVoices,variant)?monsterVoices[variant]:monsterVoices[3];
    if(Object.hasOwn(screamMix,event)){
      playMonsterVoice(event,point,floor,profile);
      return;
    }
    if(event==='stalk'){
      const {files,gain,rate,limit}=profile.feet;
      playSample(take('stalk'+variant,files),point,{gain,rate,limit,floor});
      return;
    }
    if(event==='lunge'){
      const {file,gain,rate,limit}=profile.lunge;
      playSample(file,point,{gain,rate,limit,floor});
      return;
    }
    if(event==='falseSteps' || event==='knock'){
      const files=event==='knock'?sounds.knock:steps;
      for(const delay of [0,.28,.66]){
        const source=point && event==='falseSteps'?{...point,z:point.z-.75*delay}:point;
        playSample(take(event,files),source,{gain:event==='knock'?.44:.30,delay,limit:.55,floor});
      }
      return;
    }
    const key=Object.hasOwn(aliases,event)?aliases[event]:event;
    const files=Object.hasOwn(sounds,key)?sounds[key]:null;
    if(!files)return;
    const gain={step:.26,ring:.33,pulse:.29,breath:.20,whisper:.25,thunder:.42,shift:.41}[key]??.36;
    playSample(take(key,files),point,{
      gain,floor,offset:key==='ring'?.36:0,limit:key==='breath'?.81:key==='ring'?3.1:2,
    });
  }
  function exertion(running,dt){
    if(!active)return;
    runningTime=running?runningTime+dt:0;
    breathIn=Math.max(0,breathIn-dt);
    if(runningTime<1.6 || breathIn>0)return;
    playSample('ghostbreath.flac',null,{gain:.11,limit:.75});
    breathIn=2.3+Math.random()*.55;
  }
  async function replay(id,lines=[]){
    resume();
    const rev=++revision;
    recording?.stop();recording=null;
    if(speech){globalThis.speechSynthesis?.cancel();speech=null;}
    if(context && recordings.has(id)){
      const file=id+'.wav', buffer=await prime(file);
      if(rev!==revision || !active)return;
      if(buffer){recording=playSample(file,null,{gain:.78,limit:buffer.duration});return;}
    }
    const synth=globalThis.speechSynthesis, Utterance=globalThis.SpeechSynthesisUtterance;
    const voice=synth?.getVoices().find(v=>v.localService && /^ru(?:[-_]|$)/i.test(v.lang));
    if(!voice || !Utterance || !lines.length)return;
    speech=new Utterance(lines.join(' '));speech.voice=voice;speech.lang=voice.lang;
    speech.volume=levels.effects*.75;synth.speak(speech);
  }
  function dispose(){
    pause();
    const owner=context;
    context=null;samples.clear();buffers.clear();
    if(owner)void owner.close().catch(()=>{});
  }
  return {
    resume,pause,listener,play,exertion,dispose,setLevels,setAcoustics,
    recording:replay,
    threat(level){if(active && Number.isFinite(level))score?.update(clamp(level,0,1));},
    musicScene(scene){if(active)score?.setScene(scene);},
    setMusic(music){setLevels({music});},
  };
}
