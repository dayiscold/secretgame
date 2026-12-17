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
const aliases={creak:'shift',arc:'metal',click:'relay',lift:'relay'};
const screamFile='monster-female-screams.ogg';
const growls=[
  {file:'growl-4.ogg',offset:0},{file:'growl-6.ogg',offset:.29},
  {file:'growl-8.ogg',offset:.19},{file:'growl-11.ogg',offset:.24},
];
const sobs=['sob-1.wav','sob-2.wav','sob-3.wav'];
const scrapes=['scrape-1.ogg','scrape-5.ogg','scrape-7.ogg'];
const distant=['scream-macro-1.wav','scream-macro-3.wav','scream-macro-5.wav'];
const calls={growl:1.55,sob:4,scrape:1.6,stampede:2.1,distantCry:5,heavyBreath:2.8,whisper:2.4};
const takes=[
  {offset:.088,limit:1.07},{offset:1.825,limit:.91},
  {offset:3.445,limit:.96},{offset:5.241,limit:.89},
];
const monsterVoices={
  3:{
    take:takes[0],caught:[takes[1],takes[0]],fallback:'scream-macro-1.wav',
    rate:1.13,echoGain:.48,echoDelay:0,echoRate:1.15,
    feet:{files:[steps[1],steps[4]],gain:.39,rate:1.18,limit:.53},
    lunge:{file:'ghostbreath.flac',gain:.29,rate:1.26,limit:.72},
  },
  4:{
    take:takes[2],caught:[takes[2],takes[1]],fallback:'scream-macro-3.wav',
    rate:.86,echoGain:.83,echoDelay:.06,echoRate:.84,
    feet:{files:['wood_squeak_01.ogg','wood_cracking_04.ogg'],gain:.37,rate:.86,limit:.48},
    lunge:{file:'ghostbreath.flac',gain:.29,rate:.78,limit:.66},
  },
  5:{
    take:takes[3],caught:[takes[3],takes[2]],fallback:'scream-macro-5.wav',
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
  scare:{gain:1.46,rate:1.04,attack:.006,release:.17,delay:.160,echoGain:.33,echoDelay:.034,echoRate:.75},
};
const ambienceSamples=['sfx100v2_loop_ambient_02.ogg','sfx100v2_loop_machine_01.ogg'];
const recordings=new Set(['incident','archive','mirror','dispatch']);
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));

// Reflect the source recordings through three unequal paths. Keep each return
// on the same volume bus as its dry signal, including any lingering echoes.
function roomReturn(context,bus,level){
  const input=context.createBiquadFilter(), send=context.createGain();
  input.type='lowpass';input.frequency.value=3550;
  for(const [seconds,level,side] of [[.031,.36,-.44],[.069,.25,.58],[.131,.16,-.19]]){
    const delay=context.createDelay(.2), gain=context.createGain(), pan=context.createStereoPanner();
    delay.delayTime.value=seconds;gain.gain.value=level;pan.pan.value=side;
    input.connect(delay).connect(gain).connect(pan).connect(send);
  }
  send.gain.value=level;send.connect(bus);
  return {input,send};
}

export function createOfficeAudio(){
  const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
  const levels={music:.65,ambience:.9,effects:.9,scares:.8};
  const buffers=new Map(), samples=new Map(), last=new Map(), activeSources=new Set();
  const activeVoices=new Map();
  const acoustics={reverb:.34,occluded:()=>false};
  let context, master, bed, hushBus, effects, scares, ambience, room, scareRoom, score, powered, weather, speech, recording, active=false;
  const nextCall=new Map();
  let breathIn=0, runningTime=0, revision=0, voiceRevision=0, lastCry=-Infinity, listenerPosition=null;
  let nextGlimpse=0, recordingRevision=0;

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
      limiter.threshold.value=-12;limiter.ratio.value=8;limiter.knee.value=6;
      limiter.attack.value=.004;limiter.release.value=.19;
      // The compressor can pass fast transients. Round only the top of the
      // waveform, leaving headroom for coincident voices and spatial effects.
      const ceiling=context.createWaveShaper();
      ceiling.curve=Float32Array.from({length:4097},(_,i)=>{
        const x=i/2048-1;
        return Math.abs(x)<.68?x:Math.sign(x)*(.68+.2*Math.tanh((Math.abs(x)-.68)*5));
      });
      master.connect(limiter).connect(ceiling).connect(context.destination);
      hushBus=context.createGain();hushBus.connect(master);
      bed=context.createGain();bed.connect(hushBus);
      effects=context.createGain();effects.gain.value=levels.effects;effects.connect(master);
      scares=context.createGain();scares.gain.value=levels.scares;scares.connect(master);
      ambience=context.createGain();ambience.gain.value=levels.ambience;ambience.connect(bed);
      const music=context.createGain();music.connect(bed);
      score=createHorrorScore(context,music,levels.music);
      room=roomReturn(context,effects,acoustics.reverb);
      scareRoom=roomReturn(context,scares,acoustics.reverb);
      for(const file of [screamFile,...growls.map(item=>item.file),'exhaustion.wav'])void prime(file);
      weather=context.createGain();weather.gain.value=.08;weather.connect(ambience);
      powered=context.createGain();powered.gain.value=0;powered.connect(ambience);
      background(ambienceSamples[0],weather);background(ambienceSamples[1],powered);
      const fallbacks=Object.values(monsterVoices).map(voice=>voice.fallback);
      for(const file of [...Object.values(sounds).flat(),...fallbacks,...sobs,...scrapes])void prime(file);
    }
    active=true;
    const owner=context;
    void owner.resume().catch(()=>{if(context===owner)active=false;});
  }
  function pause(){
    active=false;revision++;voiceRevision++;recordingRevision++;runningTime=breathIn=nextGlimpse=0;lastCry=-Infinity;
    for(const source of activeSources)source.stop();
    activeSources.clear();
    activeVoices.clear();
    nextCall.clear();
    if(speech){globalThis.speechSynthesis?.cancel();speech=null;}
    recording=null;
    if(!context)return;
    score.reset();
    bed.gain.cancelScheduledValues(context.currentTime);
    bed.gain.setValueAtTime(1,context.currentTime);
    hushBus.gain.cancelScheduledValues(context.currentTime);
    hushBus.gain.setValueAtTime(1,context.currentTime);
    void context.suspend().catch(()=>{});
  }
  function listener(player,power,crouch,eye=null){
    if(!context || !active)return;
    const l=context.listener;
    const x=eye?.x??player.x,y=eye?.y??(player.y+(crouch?1:1.6)),z=eye?.z??player.z;
    const dx=-Math.sin(player.yaw),dz=-Math.cos(player.yaw);
    listenerPosition={x,y,z,dx,dz};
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
    scares.gain.setTargetAtTime(levels.scares,context.currentTime,.015);
  }
  function setAcoustics(next){
    Object.assign(acoustics,next);
    if(context)for(const path of [room,scareRoom])path.send.gain.setTargetAtTime(acoustics.reverb,context.currentTime,.32);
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
    const owner=context, rev=revision, cry=voiceRevision, requested=context.currentTime;
    // Footsteps may be requested while the clip is still decoding. Keep the
    // place of impact even when the caller reuses the actor's position vector.
    const position=point && [point.x,point.y,point.z].every(Number.isFinite)
      ? {...point,floor:point.floor??floor} : null;
    function schedule(buffer){
      if(!buffer || !active || context!==owner || revision!==rev || (voice && cry!==voiceRevision) || context.currentTime-requested>.38)return;
      const t=Math.max(context.currentTime,requested+delay);
      const source=context.createBufferSource(), envelope=context.createGain();
      const length=Math.min(limit,buffer.duration-offset);
      if(length<=0)return;
      const duration=length/rate;
      source.buffer=buffer;source.playbackRate.value=rate;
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
      if(options.formant){
        const band=context.createBiquadFilter();
        band.type='peaking';band.frequency.value=options.formant;band.Q.value=1.6;band.gain.value=5;
        output.connect(band);output=band;nodes.push(band);
      }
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
        const wet=(voice?scareRoom:room).input;
        if(reverbMix===1)pan.connect(wet);
        else{
          const roomGain=context.createGain();
          roomGain.gain.value=reverbMix;
          pan.connect(roomGain).connect(wet);nodes.push(roomGain);
        }
      }
      output.connect(voice?scares:effects);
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
  function hush(seconds){
    if(!active || !Number.isFinite(seconds) || seconds<=0)return;
    const now=context.currentTime,gain=hushBus.gain;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0,now,.008);
    gain.setTargetAtTime(1,now+seconds,.21);
  }
  // Place the close sounds in listener space. In the finale the monster's
  // appearance can belong to a different floor than the listener's room.
  function nearEar(side,forward,height=0){
    if(!listenerPosition)return null;
    const {x,y,z,dx,dz}=listenerPosition;
    return {x:x+dx*forward-dz*side,y:y+height,z:z+dz*forward+dx*side};
  }
  function closeSound(profile,caught){
    const old=profile===monsterVoices[4], beast=profile===monsterVoices[5];
    const side=old?-1:1;
    const variation=.95+Math.random()*.1;
    const inhale=take('inhale',old?['whisper.wav','ghostbreath.flac']:['ghostbreath.flac','exhaustion.wav']);
    playSample(inhale,nearEar(.46*side,.23,old?.38:beast?-.34:.04),{
      gain:inhale==='exhaustion.wav'?4:1.12,rate:variation*(beast?.71:old?.86:1.14),
      offset:inhale==='exhaustion.wav'?.13:inhale==='whisper.wav'?.41:1.0,
      limit:caught?.33:.47,attack:.029,release:.13,voice:true,reverbMix:.63,
    });
    if(!caught)return;
    const rasp=take('rasp',growls);
    playSample(rasp.file,nearEar(-.12*side,.49),{
      delay:.164,offset:rasp.offset,limit:.96,gain:beast?.61:old?.42:.26,voice:true,
      rate:variation*(beast?.59:old?.77:1),release:.26,lowpass:3200,
    });
    const hit=beast?'metal_slam_01.ogg':old?'wood_cracking_04.ogg':'wood_hit_04.ogg';
    playSample(hit,nearEar(.07,.58),{
      delay:beast?.25:.18,gain:.32,rate:variation*(beast?.58:.76),lowpass:1800,
      limit:.49,release:.21,reverbMix:1.35,voice:true,
    });
    playSample('ghostbreath.flac',nearEar(-.38*side,-.16),{
      delay:.82,gain:1.05,offset:1.4,rate:.73*variation,limit:.44,attack:.08,release:.17,voice:true,
    });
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
      nextGlimpse=now+3;
      closeSound(profile,true);
    }else{
      if(now-lastCry<.32)return;
      lastCry=now;
      const eye=listenerPosition;
      if(event==='scream' && point && eye &&
        Math.hypot(point.x-eye.x,point.y-eye.y,point.z-eye.z)<4.4 &&
        !acoustics.occluded({...point,floor:point.floor??floor}))duckBed(.44,.55);
    }
    const sample=caught?take(profile,profile.caught):profile.take;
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
      playSample(file,caught?nearEar(profile===monsterVoices[4]?.35:-.35,.27):point,{
        ...options,gain:mix.echoGain*profile.echoGain,delay:options.delay+mix.echoDelay+profile.echoDelay,
        rate:mix.echoRate*profile.echoRate*variation,
        attack:.033,release:.26,lowpass:1900,blockedLowpass:640,formant:take('resonance',[490,730,1080]),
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
    if(event==='glimpse'){
      if(context.currentTime<nextGlimpse)return;
      nextGlimpse=context.currentTime+3;
      closeSound(profile,false);
      return;
    }
    if(Object.hasOwn(calls,event)){
      const now=context.currentTime;
      if(now<(nextCall.get(event)??0))return;
      nextCall.set(event,now+calls[event]);
      const rate=.93+Math.random()*.14;
      const origin=point??nearEar(Math.random()<.5?-.6:.6,-.65);
      const options={floor,rate,refDistance:3.9};
      switch(event){
        case 'growl':{
          const rasp=take(event,growls);
          playSample(rasp.file,origin,{...options,offset:rasp.offset,rate:rate*profile.rate*.88,
            gain:.71,formant:430,release:.24,lowpass:4200});
          break;
        }
        case 'sob':
          playSample(take(event,sobs),origin,{...options,gain:.39,rate:rate*.95,limit:2.8,
            attack:.13,release:.34,refDistance:5,lowpass:3400,reverbMix:1.75});
          break;
        case 'scrape':{
          const file=take(event,scrapes);
          playSample(file,origin,{...options,gain:file===scrapes[0]?.37:.84,rate:rate*.73,release:.26});
          break;
        }
        case 'stampede':{
          const direction=listenerPosition && origin?{
            x:listenerPosition.x-origin.x,z:listenerPosition.z-origin.z,
          }:null;
          for(const [i,delay] of [0,.28,.52,.73,.92,1.08,1.24].entries()){
            const step=direction?{...origin,x:origin.x+direction.x*i*.07,z:origin.z+direction.z*i*.07}:origin;
            playSample(take(event,steps),step,{...options,delay,gain:.58+i*.06,rate:rate*(i%2?.78:.67),limit:.45});
          }
          break;
        }
        case 'distantCry':
          playSample(take(event,distant),origin,{...options,gain:.38,rate:rate*.86,
            attack:.16,release:.59,refDistance:7,rolloff:.8,lowpass:1470,reverbMix:2.2});
          break;
        case 'heavyBreath':
          playSample('exhaustion.wav',origin,{...options,gain:5,rate:rate*.88,limit:3.17,release:.24});
          break;
        case 'whisper':
          playSample('whisper.wav',origin,{...options,gain:2.3,offset:take(event,[.33,1.8,6.1,10.8]),
            limit:1.7,formant:2070,release:.32,attack:.12});
          break;
      }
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
    const gain={step:.26,ring:.33,pulse:.29,breath:.76,thunder:.42,shift:.41}[key]??.36;
    playSample(take(key,files),point,{
      gain,floor,offset:key==='ring'?.36:key==='breath'?.78:0,limit:key==='breath'?.81:key==='ring'?3.1:2,
    });
  }
  function exertion(running,dt){
    if(!active)return;
    runningTime=running?runningTime+dt:0;
    breathIn=Math.max(0,breathIn-dt);
    if(runningTime<1.6 || breathIn>0)return;
    playSample('exhaustion.wav',null,{gain:1.65,limit:2.15,rate:.98+Math.random()*.08});
    breathIn=2.3+Math.random()*.55;
  }
  async function replay(id,lines=[]){
    resume();
    const rev=++recordingRevision;
    recording?.stop();recording=null;
    if(speech){globalThis.speechSynthesis?.cancel();speech=null;}
    if(context && recordings.has(id)){
      const file=id+'.wav', buffer=await prime(file);
      if(rev!==recordingRevision || !active)return;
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
    resume,pause,listener,play,exertion,dispose,setLevels,setAcoustics,hush,
    recording:replay,
    threat(level){if(active && Number.isFinite(level))score?.update(clamp(level,0,1));},
    musicScene(scene){if(active)score?.setScene(scene);},
    setMusic(music){setLevels({music});},
  };
}
