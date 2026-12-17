import * as THREE from 'three';

// One seamless mask shared by the shell. R is mottling at five scales,
// G is vertical seepage, BA store broad rubbing and fine incisions.
let wearMap;
function surfaceWear(){
  if(wearMap)return wearMap;
  const size=512, mask=size-1;
  const pixels=new Uint8Array(size*size*4);
  let seed=30157;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const smooth=t=>t*t*(3-2*t);
  const wrap=(col,row)=>((col&mask)+(row&mask)*size)*4;
  for(const [cells,weight] of [[4,106],[8,60],[16,39],[32,29],[128,21]]){
    const values=Float32Array.from({length:cells*cells},rand);
    for(let y=0;y<size;y++){
      const v=y*cells/size,ty=smooth(v%1);
      const j=Math.floor(v)*cells,k=(j+cells)%values.length;
      for(let x=0;x<size;x++){
        const u=x*cells/size,tx=smooth(u%1);
        const a=Math.floor(u),b=(a+1)%cells;
        const top=values[j+a]*(1-tx)+values[j+b]*tx;
        const bottom=values[k+a]*(1-tx)+values[k+b]*tx;
        pixels[wrap(x,y)]+=Math.floor(weight*(top+(bottom-top)*ty));
      }
    }
  }
  function trail(channel,x,y,angle,length,width,strength,bend){
    const c=Math.cos(angle),s=Math.sin(angle);
    for(let i=0;i<length;i++){
      const t=i/length;
      const offset=bend*t*(1-t)*4;
      const opacity=strength*Math.sin(Math.PI*t)*(.68+rand()*.32);
      for(let j=-width;j<=width;j++){
        const index=wrap(Math.round(x+c*i-s*(j+offset)),Math.round(y+s*i+c*(j+offset)))+channel;
        pixels[index]=Math.max(pixels[index],opacity*(1-Math.abs(j)/(width+1)));
      }
    }
  }
  for(let i=0;i<180;i++){
    const x=rand()*size,y=rand()*size;
    for(let w=0;w<4;w++)trail(1,x+rand()*12,y,Math.PI*.5,12+rand()*127,w%3,110+rand()*145,rand()*2);
  }
  for(let i=0;i<96;i++){
    const x=rand()*size,y=rand()*size,angle=rand()*Math.PI*2;
    const curve=(rand()-.5)*24;
    trail(2,x,y,angle,8+rand()*48,2+Math.floor(rand()*7),90+rand()*165,curve);
    for(let j=0;j<4;j++)trail(3,x+rand()*6,y+rand()*7,angle,9+rand()*77,0,85+rand()*170,curve);
  }
  wearMap=new THREE.DataTexture(pixels,size,size);
  wearMap.wrapS=wearMap.wrapT=THREE.RepeatWrapping;
  wearMap.magFilter=THREE.LinearFilter;
  wearMap.minFilter=THREE.LinearMipmapLinearFilter;
  wearMap.generateMipmaps=true;
  wearMap.needsUpdate=true;
  return wearMap;
}

export function applyWear(shader,kind){
  const floor=kind==='tile' || kind==='vinyl';
  const door=kind==='doors3' || kind==='doors5';
  shader.uniforms.wearMap={value:surfaceWear()};
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
    varying vec2 vWearUv;
    varying float vStoreyHeight;
  `).replace('#include <begin_vertex>',`#include <begin_vertex>
    vec4 wearPos=vec4(transformed,1.);
    #ifdef USE_INSTANCING
      wearPos=instanceMatrix*wearPos;
    #endif
    vec3 surfacePoint=(modelMatrix*wearPos).xyz;
    vStoreyHeight=mod(surfacePoint.y+.1,3.6)-.1;
    vWearUv=${floor || kind==='ceiling'
      ? 'surfacePoint.xz*.147+surfacePoint.y*.094'
      : door?'uv*vec2(.51,.91)'
      : 'vec2((surfacePoint.x+surfacePoint.z)*.162,surfacePoint.y*.24)'};
  `);
  const stain=floor?`
    float polish=smoothstep(.25,.78,wear.r);
    diffuseColor.rgb*=1.04-.105*polish-.22*wear.b+.12*wear.a;
    roughnessFactor=clamp(roughnessFactor+.23*wear.b+.28*wear.a+.1*(.58-polish),.24,.96);
  `:door?`
    float edge=max(abs(vMapUv.x-.5),abs(vMapUv.y-.5));
    float edgeWear=smoothstep(.458,.50,edge)*(.11+wear.a*.5);
    float handle=1.-smoothstep(.028,.12,length(vec2(abs(vMapUv.x-.5)-.365,vMapUv.y-.48)));
    float oil=handle*(.3+wear.r);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.25,.13),edgeWear);
    diffuseColor.rgb*=1.-.23*oil-.21*wear.b+.16*wear.a;
    roughnessFactor=clamp(roughnessFactor+.14*wear.a-.19*oil,.20,.89);
  `:kind==='ceiling'?`
    float humidity=smoothstep(.60,.78,wear.r);
    float watermark=humidity*(1.-smoothstep(.67,.75,wear.r));
    diffuseColor.rgb*=1.-vec3(.16,.24,.34)*(humidity+watermark);
  `:`
    float base=1.-smoothstep(.12,.77,vStoreyHeight);
    float seep=smoothstep(1.63,3.08,vStoreyHeight);
    float stain=smoothstep(.46,.79,wear.r+wear.g*.28)*(seep+.78*base);
    float scuff=wear.b*(.09+.32*base)+wear.a*.16;
    diffuseColor.rgb*=vec3(1.065)-wear.r*.13-vec3(.26,.32,.38)*stain-scuff;
    roughnessFactor=clamp(roughnessFactor-.17*stain+.08*wear.a,.47,1.);
  `;
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    varying vec2 vWearUv;
    varying float vStoreyHeight;
    uniform sampler2D wearMap;
  `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    vec4 wear=texture2D(wearMap,vWearUv);
    ${stain}
  `);
}
