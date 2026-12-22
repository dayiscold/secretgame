// The two storeys share the same x/z footprint. The switchback joins them
// only at the half-landing. All distances, including collision radii, are metres.
export const stairs = { halfWidth:1.75, start:9, turn:12, back:13.6 };
export const flatDoor = [0,7,1.16,.11];
const leaf=[[-.58,7.58,.05,1.16]], outsideLeaf=[[.75,-.675,.07,1.5]];
export const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z,a.y-b.y);
const radius = .22;

function hits(x,z,boxes,r) {
  return boxes.some(([bx,bz,w,d]) => Math.abs(x-bx)<w/2+r && Math.abs(z-bz)<d/2+r);
}

export function winterRoute(flat, yard) {
  const {halfWidth,start,turn,back}=stairs;
  function ground(x,z,previousY,doors={},r=radius) {
    if (z>back-r) return null;
    if (z>7-r && Math.abs(x)>halfWidth-r && (z>=7 || previousY<1.5)) return null;
    if(z>start-r && z<start && (previousY>1.5 ? x> -r : x<r))return null;
    if (z>=start) {
      // The centre banister extends to the last riser.
      if (z<turn+r && Math.abs(x)<.04+r) return null;
      const rise=Math.min(1,(z-start)/(turn-start))*1.5;
      const y=x<0 ? 3-rise : rise;
      return Math.abs(y-previousY)>.3 ? null : y;
    }
    const upstairs=previousY>1.5;
    if (upstairs) {
      if (z<0 || Math.abs(x)>4 || hits(x,z,flat,r)) return null;
      if (!doors.open && hits(x,z,[flatDoor],r)) return null;
      // The door opens against the partition on the landing.
      if (doors.open && hits(x,z,leaf,r)) return null;
      return 3;
    }
    if (z>0 && z<7 && Math.abs(x)>1.35-r) return null;
    if (Math.abs(z-7)<r && Math.abs(x)>1.35-r) return null;
    if (Math.abs(z)<r+.06 && (!doors.exit || Math.abs(x)>.75-r)) return null;
    if (doors.exit && hits(x,z,outsideLeaf,r))return null;
    if (z<0 && (Math.abs(x)>16-r || z< -19+r || hits(x,z,yard,r))) return null;
    return 0;
  }
  function move(p,dx,dz,doors) {
    // Split long frames, then slide along the remaining free axis.
    const steps=Math.ceil(Math.hypot(dx,dz)/.07);
    for(let i=0;i<steps;i++) {
      const x=p.x+dx/steps, z=p.z+dz/steps;
      const y=ground(x,p.z,p.y,doors);
      if(y!==null){p.x=x;p.y=y;}
      const next=ground(p.x,z,p.y,doors);
      if(next!==null){p.z=z;p.y=next;}
    }
  }
  function clear(a,b,doors,r=.015) {
    const n=Math.ceil(distance(a,b)/.09);
    let y=a.y;
    for(let i=1;i<=n;i++) {
      const s=i/n;
      y=ground(a.x+(b.x-a.x)*s,a.z+(b.z-a.z)*s,y,doors,r);
      if(y===null) return false;
    }
    return Math.abs(y-b.y)<.2;
  }

  // Navigation is built lazily when the visitor first enters the stairwell.
  // Generate links by actually traversing each threshold in the collision map.
  const nodes=new Map(), step=.25, through={open:true,exit:true};
  const id=(x,z,y)=>((z*4+80)*140+x*4+66)*2+Number(y>1.5);
  function build() {
    const queue=[];
    function link(x,z,y) {
      const key=id(x,z,y);
      let node=nodes.get(key);
      if(!node) {
        node={x,z,y,edges:[]};
        queue.push(node);
        nodes.set(key,node);
      }
      return node;
    }
    link(0,7.5,3);
    for(const n of queue) {
      for(const [dx,dz] of [[step,0],[-step,0],[0,step],[0,-step]]) {
        const x=n.x+dx,z=n.z+dz;
        const y=ground(x,z,n.y,through);
        if(y!==null && Math.abs(n.y-y)<.3) n.edges.push(link(x,z,y));
      }
    }
  }
  function nearest(p) {
    const x=Math.round(p.x/step)*step,z=Math.round(p.z/step)*step;
    let best=null, dist=.68;
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++){
      const n=nodes.get(id(x+i*step,z+j*step,p.y));
      if(!n)continue;
      const d=distance(n,p);
      if(d<dist && clear(p,n,through,radius)){dist=d;best=n;}
    }
    return best;
  }
  let goal, generation=0;
  function toward(p,target) {
    if(clear(p,target,through,radius))return target;
    if(!nodes.size)build();
    const first=nearest(p),last=nearest(target);
    if(!first || !last)return null;
    if(last!==goal) {
      goal=last;
      goal.gen=++generation;
      goal.next=null;
      const queue=[goal];
      for(const node of queue)for(const e of node.edges)if(e.gen!==generation) {
        e.gen=generation;e.next=node;queue.push(e);
      }
    }
    if(first.gen!==generation)return null;
    let next=first;
    while(next.next && clear(p,next.next,through,radius))next=next.next;
    return next;
  }
  return {ground,move,clear,toward};
}
