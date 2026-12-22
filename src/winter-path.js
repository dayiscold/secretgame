import {blocks,stations,passable} from './winter-district-plan.js';

// Reverse flood from the current landmark. A grid cell has a metre of
// clearance to spare at corners, so the suggested route also works in snow.
const width=241,size=width*211;
const key=(x,z)=>Math.round(x)+120+(Math.round(z)+105)*width;
const point=i=>({x:i%width-120,z:Math.floor(i/width)-105});
let walkable;
function graph(){
  const cells=new Uint8Array(size);
  for(let i=0;i<size;i++){
    const {x,z}=point(i);
    cells[i]=passable(x,z,.72);
  }
  return cells;
}
const obstacles=[...blocks,...stations.map(({x,z})=>({x,z,w:.8,d:.8}))];

// Project each expanded obstacle onto X, Z and the segment's normal. This
// also catches corners and thin fences without sampling every 20 cm.
export function lineFree(a,b,r=.32){
  const dx=b.x-a.x,dz=b.z-a.z,x=(a.x+b.x)*.5,z=(a.z+b.z)*.5;
  const w=Math.abs(dx),h=Math.abs(dz);
  for(const block of obstacles){
    const ox=x-block.x,oz=z-block.z,u=block.w*.5+r,v=block.d*.5+r;
    if(Math.abs(ox)>=w*.5+u || Math.abs(oz)>=h*.5+v)continue;
    if(!w&&!h || Math.abs(ox*dz-oz*dx)<u*h+v*w)return false;
  }
  return true;
}
export function directions(to){
  walkable??=graph();
  const next=new Int32Array(size),q=new Int32Array(size);
  let length=0;
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
    const k=key(to.x+i,to.z+j);
    if(walkable[k] && Math.hypot(i,j)<=2){
      next[k]=-1;q[length++]=k;
    }
  }
  for(let head=0;head<length;head++){
    const from=q[head];
    for(const delta of [-width,width,1,-1]){
      const k=from+delta;
      if(walkable[k] && !next[k]){
        next[k]=from;q[length++]=k;
      }
    }
  }
  return function path(from){
    const origin=key(from.x,from.z);
    // A player pressed against a wall still needs a first step away from it.
    const radius=passable(from.x,from.z,.32)?.32:.25;
    let at=0,best=Infinity;
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      const n=origin+i+j*width;
      if(!next[n])continue;
      const p=point(n),d=Math.hypot(from.x-p.x,from.z-p.z);
      if(d<best && lineFree(from,p,radius)){at=n;best=d;}
    }
    const route=[from];
    while(at>0){
      let end=at;
      while(next[end]>0 && lineFree(route.at(-1),point(next[end]),route.length===1?radius:.32))end=next[end];
      route.push(point(end));
      at=next[end];
    }
    return route;
  };
}
