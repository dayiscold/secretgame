import {flatSolids as furnishings} from './winter-flat.js';
import {points} from './house-plan.js';

const radius=.22;
const [chairX,,chairZ]=points.chair;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const allOpen={flat:true,bath:true,store:true,dwelling:true,exit:true};
const hits=(x,z,r,boxes)=>boxes.some(([cx,cz,w,d])=>
  Math.abs(x-cx)<w*.5+r && Math.abs(z-cz)<d*.5+r);
const leaves={
  flat:[[0,7,1.16,.11],[-.58,7.58,.05,1.16]],
  bath:[[2.6,5.45,.09,1],[3.1,4.95,1,.05]],
  exit:[[0,0,1.5,.12],[.75,-.675,.07,1.5]],
  store:[[-1.75,8,.1,1],[-2.25,7.5,1,.05]]
};
function blocked(id,x,z,r,open){
  const [a,b,w,d]=leaves[id==='dwelling'?'flat':id][open[id]?1:0];
  return Math.abs(a-x)<w/2+r && Math.abs(b-z)<d/2+r;
}
export function createRoute(s,flat=furnishings,yard=[]){
  // The upstairs kitchen shares a footprint with the third-floor flat.
  // Replace the front wall, balcony sill, couch and two hallway cupboards.
  const home=flat.filter(([x,z])=>z!==0 && !(x>1&&z>4&&z<7) &&
    !(x>1&&z<.2) && !(x>3&&z<3)).concat([
    [-1.35,0,5.3,.1],[3.15,0,1.7,.1],[3.45,1.97,1,2.52],
    [2.6,4.475,.1,.95],[2.6,6.45,.1,1],[3.48,4.38,.49,.59],
    [3.3,6.57,1.34,.72],[1.94,6.77,1.08,.32]
  ]);
  function ground(x,z,prev,open=s.doors,r=radius,low=true){
    if(z>13.6-r||Math.abs(x)>16-r||z< -19+r)return null;
    if(prev===6 && z>7-r && x< -1.75+r){
      if(x< -5.75+r || z<7+r || z>10-r)return null;
      if(x< -4.95+r || (x< -3.4+r && z>9.37-r))return null;
      if(Math.abs(x+1.75)<r+.05 && Math.abs(z-8)>.5-r)return null;
      if(blocked('store',x,z,r,open))return null;
      return 6;
    }
    if(z>=9){
      if(Math.abs(x)>1.75-r || (z<12+r && Math.abs(x)<.04+r))return null;
      // Each landing joins two different half-flights. Recover the storey
      // from the previous feet height, never from a binary upstairs flag.
      const rise=Math.min(1.5,(z-9)*.5);
      const local=x<0?3-rise:rise;
      const floor=Math.round((prev-local)/3);
      const height=3*floor+local;
      if(floor<0||floor>3||Math.abs(prev-height)>.24)return null;
      return height;
    }
    const y=3*Math.round(prev/3);
    if(Math.abs(y-prev)>.24||y<0||y>12)return null;
    if(z>9-r && ((x<.04+r && y===0)||(x>-.04-r && y===12)))return null;
    if(z>=7 && Math.abs(x)>1.75-r)return null;
    if(!y){
      if(z>0&&z<7 && Math.abs(x)>1.35-r)return null;
      if(Math.abs(z-7)<r && Math.abs(x)>1.35-r)return null;
      if(z>-.06-r && z<.41+r && Math.abs(x)>.75-r)return null;
      if(blocked('exit',x,z,r,open))return null;
      if(z<0 && hits(x,z,r,yard))return null;
    }else if(y===3||y===9){
      if(z<7+r)return null;
    }else{
      if(blocked(y===12?'flat':'dwelling',x,z,r,open))return null;
      if(y===6&&blocked('store',x,z,r,open))return null;
      if(y===12&&blocked('bath',x,z,r,open))return null;
      if(y===12&&low&&!s.flags?.chair && Math.abs(x-chairX)<.215+r && Math.abs(z-chairZ)<.215+r)return null;
      if(z<0 && (y!==12 || x<.38+r || x>3.22-r || z< -1.24+r))return null;
      if(z<7+r+.05 && hits(x,z,r,y===12?home:flat))return null;
      if(Math.abs(x)>4-r)return null;
    }
    return y;
  }
  function move(p,dx,dz){
    // If a swinging door closes over the player, resolve to the nearer side.
    if(ground(p.x,p.z,p.y)===null){
      outer:for(let d=.05;d<.51;d+=.05){
        for(const [x,z] of [[p.x+d,p.z],[p.x-d,p.z],[p.x,p.z+d],[p.x,p.z-d]]){
          const y=ground(x,z,p.y);
          if(y!==null){Object.assign(p,{x,y,z});break outer;}
        }
      }
    }
    const steps=Math.ceil(Math.hypot(dx,dz)/.065);
    for(let i=0;i<steps;i++){
      const x=p.x+dx/steps,z=p.z+dz/steps;
      const y=ground(x,p.z,p.y);
      if(y!==null){p.x=x;p.y=y;}
      const next=ground(p.x,z,p.y);
      if(next!==null){p.z=z;p.y=next;}
    }
  }
  function clear(a,b,r=.012,open=s.doors,walking=false){
    let y=a.y;
    const steps=Math.ceil(dist(a,b)/.08);
    for(let i=1;i<=steps;i++){
      const k=i/steps;
      // The chair blocks feet, but not a glance or a reach to the recorder.
      y=ground(a.x+(b.x-a.x)*k,a.z+(b.z-a.z)*k,y,open,r,walking);
      if(y===null || Math.abs(y-a.y-(b.y-a.y)*k)>.63)return false;
    }
    return Math.abs(y-b.y)<.22;
  }
  const walkable=(a,b,open)=>clear(a,b,radius,open,true);
  function canReach(p,goal){
    const [x,y,z]=Array.isArray(goal)?goal:[goal.x,goal.y,goal.z];
    if(y<p.y-.2||y>p.y+2.55)return false;
    const d=Math.hypot(x-p.x,z-p.z);
    const k=Math.max(0,1-.39/(d||1));
    return clear(p,{x:p.x+(x-p.x)*k,z:p.z+(z-p.z)*k,y:p.y});
  }
  function acoustic(a,b){
    const y=Math.abs(a.y-b.y);
    const adjacent=a.z>7 && b.z>7;
    const same=clear(a,b);
    return same?1:(adjacent?.86:.55)*Math.exp(-y*(adjacent?.13:.41));
  }

  // A radio or TV can be well inside a solid cabinet. Choose a spot
  // beside it before requesting a path, leaving the sound origin intact.
  function approach(source){
    const {x,y,z}=source;
    if(ground(x,z,y,allOpen)!==null)return source;
    for(let i=1;i<=9;i++)for(let j=0;j<16;j++){
      const a=j*Math.PI/8,u=x+i*.1*Math.cos(a),v=z+i*.1*Math.sin(a);
      const h=ground(u,v,y,allOpen);
      if(h!==null)return {x:u,y:h,z:v};
    }
    return null;
  }

  // Build a shared lattice for the five floors. Each row on a step has
  // a unique elevation key. Door changes invalidate only the path search.
  const key=(x,y,z)=>((z*4+80)*140+x*4+66)*100+Math.round(y*8);
  const nodes=new Map();
  function build(){
    const queue=[];
    function append(x,y,z){
      const k=key(x,y,z);
      if(nodes.has(k))return nodes.get(k);
      const n={x,y,z,edges:[]};
      nodes.set(k,n);queue.push(n);
      return n;
    }
    append(0,0,7.5);
    for(const n of queue){
      for(const [dx,dz] of [[.25,0],[-.25,0],[0,.25],[0,-.25]]){
        const x=n.x+dx,z=n.z+dz,y=ground(x,z,n.y,allOpen);
        if(y!==null)n.edges.push(append(x,y,z));
      }
    }
  }
  function nearest(p,open){
    let best,dBest=.95;
    const x=Math.round(p.x*4)/4,z=Math.round(p.z*4)/4;
    for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
      const nx=x+i*.25,nz=z+j*.25,ny=ground(nx,nz,p.y,open);
      if(ny===null)continue;
      const node=nodes.get(key(nx,ny,nz));
      if(!node)continue;
      const d=dist(node,p);
      if(d<dBest&&walkable(p,node,open)){best=node;dBest=d;}
    }
    return best;
  }
  let goal,version=0,previous='',chairMoved;
  let queue=[],head=0;
  function toward(a,b,allowDoors=false){
    const open=allowDoors?allOpen:s.doors;
    if(walkable(a,b,open))return b;
    if(!nodes.size||chairMoved!==!!s.flags?.chair){
      chairMoved=!!s.flags?.chair;
      nodes.clear();build();
    }
    const start=nearest(a,open),end=nearest(b,open);
    if(!start||!end)return null;
    const signature=Object.keys(leaves).concat('dwelling').map(id=>+!!open[id]).join('');
    if(goal!==end||previous!==signature){
      goal=end;previous=signature;
      version++;
      goal.version=version;goal.next=null;
      queue=[goal];head=0;
    }
    // Expand the reverse search only as far as the actor. Reuse its
    // frontier while following the same target, even on the next flight.
    while(start.version!==version && head<queue.length){
      const n=queue[head++];
      for(const e of n.edges){
        if(e.version===version)continue;
        if(!allowDoors && ground(e.x,e.z,e.y,open)===null)continue;
        e.version=version;e.next=n;queue.push(e);
      }
    }
    if(start.version!==version)return null;
    let node=start;
    while(node.next&&walkable(a,node.next,open))node=node.next;
    return {x:node.x,y:node.y,z:node.z};
  }
  return {ground,move,clear,toward,canReach,acoustic,approach};
}
