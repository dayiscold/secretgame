// The flat, stairwell and courtyard share one audio clock. No wall-clock
// timers: pausing the context also pauses a ringing glass or a returning dial.
const stepFiles=['sfx100v2_footstep_01','sfx100v2_footstep_02'];
const woodFiles=['sfx100v2_footstep_wood_01','sfx100v2_footstep_wood_02','sfx100v2_footstep_wood_03'];
const samples=[...stepFiles,...woodFiles,'wood_hit_03','wood_hit_04','wood_cracking_04',
  'wood_squeak_01','metal_slam_01','metal_sheet_04','sfx100v2_switch_01','sfx100v2_switch_02'];
const defaults={ambience:.9,effects:.9,music:.65,scares:.8};
const clamp=x=>Math.min(1,Math.max(0,x));
const pick=a=>a[Math.floor(Math.random()*a.length)];

export function createWinterAudio(levels,house=false){
  const floor=house?12:3;
  const sink={x:-3.6,y:floor+.98,z:1.26},stove={x:-3.53,y:floor+1.08,z:2.61};
  let ear=null,attenuation,nextBreath=0;
  const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
  const buffers=new Map(),bus={},abort=new AbortController();
  let ctx,noise,live=false,disposed=false,state;
  let wind,whine,hum,hiss,staticNoise,strings,pulse=0,beat=0,nextTick=0,dialUntil=0;
  let lastPhase='',lastDial='',left=false;
  function gain(out,level=1){
    const node=ctx.createGain();node.gain.value=level;node.connect(out);return node;
  }
  function filter(out,type,hz,q=.7){
    const node=ctx.createBiquadFilter();node.type=type;
    node.frequency.value=hz;node.Q.value=q;node.connect(out);return node;
  }
  function spatial(out,p,ref=2.3){
    const node=ctx.createPanner();
    node.panningModel='HRTF';
    node.distanceModel='inverse';node.refDistance=ref;node.rolloffFactor=.67;
    node.positionX.value=p.x;node.positionY.value=p.y;node.positionZ.value=p.z;
    node.connect(house&&attenuation?gain(out,attenuation(p)):out);return node;
  }
  function loop(out,hz,q){
    const level=gain(out,0),band=filter(level,'bandpass',hz,q);
    const src=ctx.createBufferSource();
    src.buffer=noise;src.loop=true;src.connect(band);src.start(0,Math.random()*1.8);
    return {level:level.gain,freq:band.frequency};
  }
  function drone(out,hz,volume,type='sine'){
    const osc=ctx.createOscillator();osc.frequency.value=hz;osc.type=type;
    osc.connect(gain(out,volume));osc.start();
  }
  function prepare(){
    const limiter=ctx.createDynamicsCompressor();
    limiter.threshold.value=-14;limiter.knee.value=9;limiter.ratio.value=8;
    limiter.attack.value=.004;limiter.release.value=.21;
    limiter.connect(ctx.destination);
    const master=gain(limiter,.77);
    for(const [name,value] of Object.entries(defaults)){
      bus[name]=gain(master,Number.isFinite(levels?.[name])?clamp(levels[name]):value);
    }
    const owner=ctx;
    for(const name of samples){
      fetch(new URL('../assets/audio/'+name+'.ogg',import.meta.url),{signal:abort.signal})
        .then(r=>r.ok?r.arrayBuffer():null)
        .then(data=>data&&!disposed?owner.decodeAudioData(data):null)
        .then(buffer=>{if(buffer&&!disposed)buffers.set(name,buffer);})
        .catch(()=>{}); // Every essential cue has a synthesized layer.
    }
    noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
    const data=noise.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    wind=loop(bus.ambience,287,.53);
    whine=loop(bus.ambience,620,12);
    hum=gain(spatial(bus.ambience,{x:-3.61,y:floor+.46,z:3.45}),0);
    drone(hum,50,.68);drone(hum,100.8,.26);drone(hum,149.5,.1);
    hiss=loop(spatial(bus.ambience,stove),1630,.85);
    staticNoise=loop(spatial(bus.effects,{x:.43,y:floor+.85,z:1.3}),1950,.76);
    // Quiet bowed intervals. The two upper partials beat against each other.
    strings=gain(bus.music,0);
    for(const [hz,vol] of [[48.999,.35],[73.35,.24],[97.65,.21],[98.42,.14],[147,.05],[207.61,.045]]){
      drone(strings,hz,vol,'triangle');
    }
  }
  function resume(){
    if(!Audio||disposed)return;
    if(!ctx){
      try{ctx=new Audio();}catch{return;}
      prepare();
    }
    live=true;
    return ctx.resume().catch(()=>{});
  }
  function pause(){
    live=false;
    if(ctx&&!disposed)return ctx.suspend().catch(()=>{});
  }
  function dispose(){
    if(disposed)return;
    disposed=true;live=false;abort.abort();buffers.clear();
    if(ctx)return ctx.close().catch(()=>{});
  }
  function envelope(out,amount,start,duration,attack=.004){
    const amp=gain(out,0);
    amp.gain.setValueAtTime(0,start);
    amp.gain.linearRampToValueAtTime(amount,start+attack);
    amp.gain.exponentialRampToValueAtTime(.00001,start+duration);
    return amp;
  }
  function note(out,hz,level,duration,delay=0,to=hz,attack=.004,type='sine'){
    const start=ctx.currentTime+delay,src=ctx.createOscillator();
    src.type=type;
    src.frequency.setValueAtTime(hz,start);
    src.frequency.exponentialRampToValueAtTime(to,start+duration);
    src.connect(envelope(out,level,start,duration,attack));
    src.start(start);src.stop(start+duration);
  }
  function rustle(out,hz,level,duration,delay=0,hold=0){
    const start=ctx.currentTime+delay,amp=gain(out,0),source=ctx.createBufferSource();
    source.buffer=noise;source.loop=true;
    amp.gain.setValueAtTime(0,start);
    amp.gain.linearRampToValueAtTime(level,start+.009);
    amp.gain.setValueAtTime(level,start+Math.max(.009,hold));
    amp.gain.exponentialRampToValueAtTime(.00001,start+duration);
    source.connect(filter(amp,'bandpass',hz,1.1));
    source.start(start,Math.random()*2);source.stop(start+duration);
  }
  function sample(out,name,level,rate=1,delay=0){
    const buffer=buffers.get(name);
    if(!buffer)return;
    const source=ctx.createBufferSource();
    source.buffer=buffer;source.playbackRate.value=rate;
    source.connect(gain(out,level));source.start(ctx.currentTime+delay);
  }
  function listener(s){
    const p=s.player,l=ctx.listener;
    const x=s.hidden?-2.51:s.peeking?0:p.x;
    const y=s.hidden?4.28:s.peeking?4.56:p.y+(s.crouch?1.09:1.58);
    const z=s.hidden?6.35:s.peeking?6.86:p.z;
    const yaw=s.hidden?0:s.peeking?Math.PI:p.yaw;
    const fx=-Math.sin(ear?.yaw??yaw),fz=-Math.cos(ear?.yaw??yaw);
    if(l.positionX){
      l.positionX.value=ear?.x??x;l.positionY.value=ear?.y??y;l.positionZ.value=ear?.z??z;
      l.forwardX.value=fx;l.forwardY.value=0;l.forwardZ.value=fz;
    }else{
      l.setPosition(x,y,z);l.setOrientation(fx,0,fz,0,1,0);
    }
  }
  function footsteps(id,pos){
    const pursuer=id==='boots',p=pursuer?pos:state?.player;
    if(!p)return;
    const soft=id==='soft',snow=id==='snow'||p.z<0||!!state?.district;
    const timber=p.y>2.95&&p.z<7;
    const hard=!timber&&!snow;
    let out=bus.effects;
    if(pursuer){
      // Capture the heel strike in world space before the killer walks on.
      // Stairwell reflections are shorter once he crosses into the flat.
      const blocked=state?.hidden || (!state?.open && p.z>7 && state?.player.z<7);
      const direct=spatial(out,{x:p.x,y:p.y+.07,z:p.z},3.3);
      if(!snow){
        const echo=ctx.createDelay(.2);
        echo.delayTime.value=hard?.084:.039;
        direct.connect(echo).connect(gain(out,hard?.26:.12));
      }
      out=filter(direct,'lowpass',blocked?1160:hard?4300:6200);
    }
    const level=pursuer?.68:soft?.094:.26;
    left=!left;
    if(snow){
      rustle(out,2120,level*.48,.30);
      rustle(out,850,level*.64,.22,.069);
    }else{
      const names=timber?woodFiles:stepFiles;
      sample(out,names[left?0:1],level,pursuer?.74+Math.random()*.1:1+Math.random()*.16);
      rustle(out,hard?1550:570,level*.29,.16);
    }
    note(out,pursuer?118:162,level*.32,.23,0,pursuer?47:72);
    if(pursuer)note(out,82,.118,.24,.079,46);
  }

  function cue(id,position){
    if(!live||!ctx)return;
    if(['boots','step','snow','soft'].includes(id)){footsteps(id,position);return;}
    const busName=['impact','notice','break','caught','glass'].includes(id)?'scares':'effects';
    const out=position?spatial(bus[busName],position,id==='slam'?6:3.8):bus[busName];
    switch(id){
      case 'sms':
        for(const [i,f] of [1175,880,1175,0,1319,1319].entries())if(f)note(out,f,.044,.094,i*.106,f,.004,'square');
        break;
      case 'buzz':
        for(const t of [0,.3]){note(out,121,.103,.25,t,85,.072,'triangle');rustle(out,238,.087,.19,t);}
        break;
      case 'door':
        sample(out,'wood_squeak_01',.24,.82);sample(out,'wood_hit_04',.22,.93,.29);
        rustle(out,1305,.24,.14);note(out,142,.15,.23,.31,57);break;
      case 'tape':
        sample(out,'sfx100v2_switch_02',.55,.8);
        rustle(out,3240,.068,2.4,.17,1.4);
        note(out,542,.04,1.1,.14,1380,.2,'triangle');break;
      case 'breath':
        rustle(out,523,.15,1.7,0,.39);rustle(out,1480,.075,.94,.18,.27);break;
      case 'mutter':
        for(const [i,f] of [118,97,104,86].entries()){
          note(out,f,.041,.19,i*.146,f*.91,.048,'triangle');
          note(out,3*f,.021,.17,i*.146,f*2.6,.063,'triangle');
          rustle(out,954,.026,.13,i*.16);
        }break;
      case 'blackout':
        sample(out,'metal_sheet_04',.45,.65);note(out,252,.23,1.6,0,38);break;
      case 'diesel':
        for(const f of [56,84,112])note(out,f,.062,6.6,0,f*.66,4.35,'triangle');
        rustle(out,115,.23,6.4,1.2,3.8);
        rustle(out,2350,.13,1.12,4.85,.29);
        sample(out,'metal_slam_01',.24,.86,5.65);
        break;
      case 'kettle':{
        const near=spatial(out,stove);
        sample(near,'sfx100v2_switch_02',.31,.86,.54);
        rustle(near,570,.32,.56,.63,.1);
        for(const f of [592,1130,1760])note(near,f,.042,.47,1.03);
        rustle(near,2200,.15,.13,1.03);
        break;
      }
      case 'dishes':{
        const near=spatial(out,sink);
        rustle(near,2460,.17,3.2,0,2.88);
        rustle(near,830,.13,3.19,.01,2.9);
        for(const t of [.18,.47,.75,1.54,1.76,2.35,2.82]){
          const f=1050+Math.random()*270;
          note(near,f,.031,.33,t);note(near,f*1.76,.022,.27,t+.012);
          rustle(near,1870,.068,.25,t);
        }
        break;
      }
      case 'glass':{
        const outside=spatial(out,{x:-2,y:4.4,z:-18.5},11);
        rustle(out,3100,.18,.64);
        for(let i=0;i<17;i++){
          const hz=1290+Math.random()*3700;
          note(outside,hz,.045,.34+Math.random()*.48,Math.random()**2*.79,hz*.97);
        }
        break;
      }
      case 'switch':
        sample(out,pick(['sfx100v2_switch_01','sfx100v2_switch_02']),.34);
        rustle(out,1980,.145,.081);break;
      case 'creak':
        sample(out,'wood_squeak_01',.3,.89);note(out,263,.022,.66,0,417,.08,'triangle');
        break;
      case 'knock':
        sample(out,pick(['wood_hit_03','wood_hit_04']),.55,.91+Math.random()*.13);
        note(out,157,.28,.338,0,96);rustle(out,740,.37,.19);break;
      case 'slam':
        sample(out,'metal_slam_01',.52,.88);
        note(out,107,.24,.57,0,43);rustle(out,450,.4,.32);
        break;
      case 'break':
        sample(out,'wood_cracking_04',.65);
        sample(out,'metal_sheet_04',.49,1.39,.14);
        note(out,171,.33,.41,.13,45);rustle(out,1400,.42,.49,.09);
        for(let j=0;j<7;j++)note(out,1600+Math.random()*1200,.048,.29,.26+j*.046);
        break;
      case 'ring':
        for(let i=0;i<13;i++){
          note(out,i%2?1098:897,.076,.12,i*.058);
          note(out,i%2?2322:2105,.04,.16,i*.058);
        }
        break;
      case 'phone':
        sample(out,'sfx100v2_switch_02',.32,.81);
        rustle(out,1010,.26,.092);rustle(out,704,.16,.14,.08);
        if(state?.dial==='')note(out,425,.035,.68,.13,425,.027);
        break;
      case 'dial':{
        const start=Math.max(0,dialUntil-ctx.currentTime);
        const count=state?.dial==='0'?2:10;
        for(let i=0;i<count;i++){
          rustle(out,1790,.134,.043,start+i*.066);
          note(out,840,.041,.046,start+i*.066,540);
        }
        dialUntil=ctx.currentTime+start+count*.066;
        break;
      }
      case 'radio':{
        const delay=Math.max(0,dialUntil-ctx.currentTime);
        rustle(out,1710,.064,2.9,delay,2.35);
        note(out,425,.046,.53,delay,425,.06);
        sample(out,'sfx100v2_switch_01',.24,.79,delay+.61);
        break;
      }
      case 'whistle':
        note(out,1350,.066,3.36,0,1740,.92);
        note(out,2720,.026,3.17,.23,3470,.84);
        rustle(out,2060,.12,3,0,1.71);
        break;
      case 'notice':
        note(out,147,.095,2.31,0,98,.044,'triangle');
        note(out,294,.048,2.14,.033,207,.12,'triangle');
        rustle(out,291,.28,1.3);
        break;
      case 'impact':
      case 'caught':
        sample(out,'wood_hit_04',.43,.68);
        note(out,130,.32,.79,0,36);rustle(out,430,.47,.46);
        if(id==='caught'){
          sample(out,'metal_sheet_04',.32,.59);
          note(out,465,.086,1.09,0,61,.03,'triangle');
        }
        break;
    }
  }

  function update(s,dt,listenerPose,acoustic){
    ear=listenerPose;attenuation=acoustic;
    state=s;
    if(!live||!ctx)return;
    listener(s);
    const now=ctx.currentTime,player=s.player;
    const set=(param,value,speed=.18)=>param.setTargetAtTime(value,now,speed);
    const end=s.phase==='caught'||s.phase==='lost'||s.phase==='won';
    const yard=player.z<0||s.district,window=s.phase==='window';
    const gust=.72+.17*Math.sin(s.time*.63)+.11*Math.sin(s.time*1.63);
    const air=end?0:s.hidden?.011:yard?.26:window?.12:.033;
    set(wind.level,air*gust);set(wind.freq,184+gust*215);
    set(whine.level,air*.57*gust);set(whine.freq,479+gust*116);
    set(hum.gain,!end&&s.lights&&!s.hidden?.035:0);
    set(hiss.level,!end&&s.kettle&&!s.hidden?.026:0);
    set(staticNoise.level,s.tv&&!end?(s.hidden?.025:.135):0,.06);
    const danger=window?clamp((s.elapsed-2)/4):s.chase?1:Math.max(s.alarm||0,house&&s.flags.threat?.32:0);
    if(house&&!end){
      const indoors=player.z>0&&player.z<7&&player.y>11.8;
      set(hum.gain,indoors&&s.lights?.042:0);
      const cooking=s.flags.pot&&!s.flags.meal&&!s.flags.dishes&&s.stage!=='dishes';
      set(hiss.level,indoors&&cooking?.045:0);
      set(staticNoise.level,s.tv&&indoors?(s.hidden?.021:.096):0);
      if(s.time>=nextTick){
        nextTick=Math.floor(s.time)+1;
        if(indoors)rustle(spatial(bus.ambience,{x:-.61,y:14,z:1.55}),nextTick%2?1750:1330,.047,.061);
      }
      if((s.hidden||s.chase||s.pace>3)&&s.time>nextBreath){
        nextBreath=s.time+(s.chase?.76:1.39);
        rustle(bus.effects,511,s.hidden?.047:.079,.68,.03,.19);
        for(const t of [0,.16])note(bus.effects,83,.094,.21,t,37);
      }
    }
    set(strings.gain,end?0:(s.hidden?.034:.129)*danger,end?.091:.66);
    // A wall clock in the quiet kitchen. Let it disappear at the first crash.
    if(s.phase==='home'&&!s.dishes&&s.time>=nextTick){
      nextTick=Math.floor(s.time)+1;
      const tick=spatial(bus.ambience,{x:-.61,y:5,z:1.55});
      rustle(tick,nextTick%2?1750:1330,.047,.061);
    }
    if(!end&&danger>.25){
      pulse-=dt;
      if(pulse<=0){
        const level=s.hidden?.017:.052*danger;
        const f=[49,49,73.42,49,51.91,49,65.41,49][beat++%8];
        note(bus.music,f*1.5,level,.52,0,f,.034,'triangle');
        if(house&&s.chase){
          const bass=[36.71,36.71,38.89,36.71,49,46.25,36.71,34.65][beat%8];
          note(bus.music,bass*2,.124,.39,0,bass,.01,'triangle');
          note(bus.music,bass*6.02,.054,.56,.11,bass*5.98,.15,'triangle');
          if(beat%4===0)rustle(bus.music,228,.18,.53);
          if(beat%8===0)note(bus.music,466,.037,2.13,0,451,.53);
        }
        if(s.chase)note(bus.music,f*2,level*.62,.26,.119,f,.019);
        pulse=s.chase?.394:1.42-.61*danger;
      }
    }else pulse=0;
    if(s.dial===''&&lastDial.length===1){
      for(const t of [0,.38,.76])note(bus.effects,425,.031,.24,Math.max(0,dialUntil-now)+t,425,.042);
    }
    lastDial=s.dial??'';
    if(lastPhase!==s.phase&&s.phase==='won'){
      for(const [i,f] of [146.83,220,293.66].entries())note(bus.music,f,.053,3,i*.26,f,.14);
    }
    lastPhase=s.phase;
  }
  return {resume,pause,dispose,cue,update};
}
