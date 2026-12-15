const tracks=['office','presence','hunt','evidence','finale'];
const duration=32;

export function createHorrorScore(context, output, volume=.65){
  const music=context.createGain();
  music.gain.value=volume;
  music.connect(output);
  const stems=tracks.map(name=>{
    const bus=context.createGain();
    bus.gain.value=0;
    bus.connect(music);
    return {name,bus,level:0};
  });
  const start=context.currentTime+.05;
  function load(stem){
    if(context.state==='closed')return;
    stem.loading??=fetch(new URL('../assets/music/'+stem.name+'.wav',import.meta.url))
      .then(response=>{
        if(!response.ok)throw Error('Score unavailable');
        return response.arrayBuffer();
      })
      .then(async data=>{
        if(context.state==='closed')return;
        const buffer=await context.decodeAudioData(data);
        if(context.state==='closed')return;
        const source=context.createBufferSource();
        source.buffer=buffer;source.loop=true;source.connect(stem.bus);
        const time=Math.max(start,context.currentTime);
        source.start(time,(time-start)%duration);
      }).catch(()=>{});
    return stem.loading;
  }
  async function preload(){
    for(const stem of stems)await load(stem);
  }
  void preload();

  let scene='explore', threat=0;
  function mix(){
    const t=context.currentTime;
    const floor=scene==='quiet'?0:scene==='hunt'?.10:.27;
    const levels=[
      scene==='discovery'?.07:floor,
      scene==='quiet'?0:Math.min(.62,Math.max(0,(threat-.10)*.88)),
      scene==='hunt'?.87:0,
      scene==='discovery'?.77:0,
      scene==='finale'?.69:scene==='hunt'?.12:0,
    ];
    for(const [i,state] of stems.entries()){
      const target=levels[i];
      if(target>0 && !state.loading)void load(state);
      if(Math.abs(target-state.level)<.016 && target!==0)continue;
      if(target===state.level)continue;
      state.level=target;
      state.bus.gain.setTargetAtTime(target,t,i===2?.37:.81);
    }
  }
  return {
    update(level){threat=level;mix();},
    setScene(value){if(value!==scene){scene=value;mix();}},
    setVolume(value){music.gain.setTargetAtTime(value,context.currentTime,.12);},
    reset(){scene='quiet';threat=0;mix();},
  };
}
