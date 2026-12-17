import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping,SRGBColorSpace} from 'three';

// One tile for the entire cast. Low-frequency mottling survives mipmapping
// in the corridor, while the finer pits and veins show up in the torch beam.
let tile,owners=0;
function createTile(){
  const n=256,rgba=new Uint8ClampedArray(n*n*4);
  let seed=914;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x*Math.PI*2/n,v=y*Math.PI*2/n;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const pores=(seed>>>24)-128;
    const swirl=Math.sin(v*4+u*2)+.32*Math.sin(v*15-u*5)+.07*Math.sin(u*19+v*33);
    const vein=Math.exp(-90*Math.sin(6*u+v+swirl)**2)*(.55+.45*Math.cos(3*v+2*u));
    const spots=Math.sin(u*8+swirl)*Math.cos(6*v+swirl)*.6+
      Math.cos(u*22+v*9)*Math.sin(23*v+swirl)*.4;
    const bruise=Math.max(0,spots-.08)*Math.max(0,Math.sin(v*3-u*7+swirl));
    const fold=Math.pow(.5+.5*Math.sin(30*v+swirl*4),8);
    const value=219+pores*.23+spots*38-18*fold;
    const i=4*(y*n+x);
    rgba[i]=value-62*vein-29*bruise;
    rgba[i+1]=value-48*vein-122*bruise;
    rgba[i+2]=value-32*vein-93*bruise;
    rgba[i+3]=255;
  }
  const map=new DataTexture(new Uint8Array(rgba.buffer),n,n);
  map.wrapS=map.wrapT=RepeatWrapping;
  map.colorSpace=SRGBColorSpace;
  map.generateMipmaps=true;
  map.minFilter=LinearMipmapLinearFilter;
  map.magFilter=LinearFilter;
  map.needsUpdate=true;
  return map;
}

export function acquireSkin(){
  tile??=createTile();
  owners++;
  let released=false;
  return {map:tile,bumpMap:tile,bumpScale:.0018,
    dispose(){
      if(released)return;
      released=true;
      if(--owners===0){tile.dispose();tile=null;}
    }};
}
