import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RedFormat,RepeatWrapping,SRGBColorSpace} from 'three';

// One tile for the entire cast. Low-frequency mottling survives mipmapping
// in the corridor, while the finer pits and veins show up in the torch beam.
let tile,owners=0;
function createTile(){
  const n=512,rgba=new Uint8ClampedArray(n*n*4),relief=new Uint8ClampedArray(n*n);
  let seed=914;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x*Math.PI*2/n,v=y*Math.PI*2/n;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const pores=(seed>>>24)-128;
    const swirl=Math.sin(v*4+u*2)+.32*Math.sin(v*15-u*5)+.07*Math.sin(u*19+v*33);
    const vein=Math.exp(-340*Math.sin(6*u+v+swirl)**2)*(.55+.45*Math.cos(3*v+2*u));
    const spots=Math.sin(u*8+swirl)*Math.cos(6*v+swirl)*.6+
      Math.cos(u*22+v*9)*Math.sin(23*v+swirl)*.4;
    const bruise=Math.max(0,spots-.08)*Math.max(0,Math.sin(v*3-u*7+swirl));
    const fold=Math.pow(.5+.5*Math.sin(42*v+swirl*4),14);
    const pore=pores>112?1:0;
    const freckle=pores<-116 && spots>.22?1:0;
    const value=221+pores*.089+spots*13-6*fold-pore*16;
    const i=4*(y*n+x);
    rgba[i]=value-42*vein-9*bruise-37*freckle;
    rgba[i+1]=value-35*vein-44*bruise-58*freckle;
    rgba[i+2]=value-22*vein-36*bruise-65*freckle;
    rgba[i+3]=255;
    relief[y*n+x]=148+pores*.14-pore*74-28*fold-7*vein;
  }
  const map=new DataTexture(new Uint8Array(rgba.buffer),n,n);
  const bumpMap=new DataTexture(new Uint8Array(relief.buffer),n,n,RedFormat);
  map.colorSpace=SRGBColorSpace;
  for(const tex of [map,bumpMap]){
    tex.wrapS=tex.wrapT=RepeatWrapping;
    tex.generateMipmaps=true;
    tex.minFilter=LinearMipmapLinearFilter;
    tex.magFilter=LinearFilter;
    tex.needsUpdate=true;
  }
  return {map,bumpMap};
}

export function acquireSkin(){
  tile??=createTile();
  owners++;
  let released=false;
  return {...tile,bumpScale:.00083,
    dispose(){
      if(released)return;
      released=true;
      if(--owners===0){tile.map.dispose();tile.bumpMap.dispose();tile=null;}
    }};
}
