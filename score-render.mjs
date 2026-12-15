import {mkdir, writeFile} from 'node:fs/promises';

// Original score for «После смены». Render all five stems on the same 32-second grid.
const dir=new URL('./assets/music/',import.meta.url), rate=24000, seconds=32, length=rate*seconds;
const tau=2*Math.PI;
const tone=(hz,time)=>Math.sin(tau*hz*time);
const stems=['office','presence','hunt','evidence','finale'];
const notes=[[43,65.41,103.83],[46,69.30,110],[41.2,61.74,97.99],[43,64.42,103.83]];
const clamp=(value,lo,hi)=>Math.min(hi,Math.max(lo,value));

function render(name){
  const left=new Float32Array(length), right=new Float32Array(length);
  let seed=8730;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1;};
  function add(t,duration,pan,voice){
    const l=Math.sqrt((1-pan)/2), r=Math.sqrt((1+pan)/2), start=Math.round(t*rate);
    for(let i=0;i<Math.round(rate*duration);i++){
      const sample=voice(i/rate,duration), index=(start+i)%length;
      left[index]+=sample*l;right[index]+=sample*r;
    }
  }
  function bow(t,duration,hz,level,pan){
    const chaos=random(), direction=random();let friction=0;
    add(t,duration,pan,(s,d)=>{
      const rise=Math.sin(Math.PI*s/d)**1.4;
      const vibrato=.21*tone(3.2+direction,s)+.11*tone(.65,s+chaos);
      const base=tau*hz*s+vibrato;
      friction=.78*friction+.22*random();
      const wood=Math.sin(base)+.41*Math.sin(base*2.002)+.19*Math.sin(base*3.009)
        +.12*Math.sin(base*4.011)+.052*Math.sin(base*8.01);
      const rubbing=(.22+tone(.43,s+chaos)*.12)*friction;
      return level*rise*(wood*.65+rubbing);
    });
  }
  function metal(t,duration,hz,level,pan){
    const modes=[1,1.42,2.77,3.55,5.25];let dust=0;
    add(t,duration,pan,(s,d)=>{
      dust=.62*dust+.38*random();
      const attack=Math.min(1,s/.035), tail=(1-s/d)**2;
      const resonances=modes.reduce((sum,ratio,i)=>sum+tone(hz*ratio,s)*Math.exp(-s*(.7+i*.92))/(1+i*.7),0);
      return level*attack*tail*(resonances*.66+dust*.45*Math.exp(-s*4));
    });
  }
  function drum(t,level,pan){
    let felt=0;const hz=45+random()*11;
    add(t,1.4,pan,(s,d)=>{
      felt=.87*felt+.13*random();
      const travel=tau*(hz*s+3.3*(1-Math.exp(-s*14)));
      return level*Math.min(1,s*210)*(1-s/d)**2*(Math.sin(travel)*Math.exp(-s*5)+felt*.46*Math.exp(-s*14));
    });
  }
  for(let bar=0;bar<4;bar++){
    const at=bar*8, [root,fifth,tension]=notes[bar];
    if(name==='office'){
      bow(at,11,root*2,.087,-.46);bow(at+2,11,fifth*2,.071,.42);
      metal(at+5.25,4.7,tension*2,.028,bar%2?.55:-.58);
    }else if(name==='presence'){
      bow(at,12,root,.166,-.25);bow(at+1.6,10,root*1.028,.125,.32);
      bow(at+3.1,8,tension*2,.068,bar%2?.68:-.68);
    }else if(name==='hunt'){
      bow(at,9,root*2,.075,-.48);bow(at+.3,8,tension,.075,.48);
      for(const [offset,gain,pan] of [[.25,.25,0],[1.75,.16,-.32],[2.5,.20,.32],[4,.27,0],[5.3,.16,.38],[6,.23,-.27],[7.2,.19,.3]])
        drum(at+offset,gain,pan);
      metal(at+2.67,1.4,75,.108,-.49);metal(at+6.46,1.7,93,.088,.47);
    }else if(name==='evidence'){
      bow(at,14,fifth*2,.086,-.48);bow(at+1.2,12,tension*2,.068,.51);
      metal(at+2,6,root*8,.087,-.29);metal(at+5.5,7,fifth*4,.065,.51);
    }else{
      bow(at,11,root,.16,0);bow(at+.35,12,tension*2,.09,.63);bow(at+2,11,fifth*3,.085,-.63);
      for(const offset of [0,2.9,4.0,6.1,7.44])drum(at+offset,offset===0?.27:.16,offset===0?0:-.29);
      metal(at+3.2,5,183,.10,.53);metal(at+6.8,5.2,134,.081,-.54);
    }
  }
  const out=Buffer.alloc(44+length*4);
  out.write('RIFF',0);out.writeUInt32LE(out.length-8,4);out.write('WAVEfmt ',8);
  out.writeUInt32LE(16,16);out.writeUInt16LE(1,20);out.writeUInt16LE(2,22);
  out.writeUInt32LE(rate,24);out.writeUInt32LE(rate*4,28);out.writeUInt16LE(4,32);out.writeUInt16LE(16,34);
  out.write('data',36);out.writeUInt32LE(out.length-44,40);
  for(let i=0;i<length;i++){
    const echo=(i+length-4023)%length;
    out.writeInt16LE(Math.round(clamp(left[i]+right[echo]*.14,-1,1)*32767),44+i*4);
    out.writeInt16LE(Math.round(clamp(right[i]+left[echo]*.14,-1,1)*32767),46+i*4);
  }
  return out;
}

await mkdir(dir,{recursive:true});
for(const name of stems)await writeFile(new URL(name+'.wav',dir),render(name));
