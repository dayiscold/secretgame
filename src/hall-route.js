import { floors } from './layout.js';
import { splices } from './night-rounds.js';

// A paper route between doorways. Stay on the floor plan's passage polygons
// and leave the choice of path through furniture to the player.
const spacing=.5, width=140;
function graph(floor,environment,canStand){
  const plan=floors[floor], y=(floor-3)*3.6;
  const nodes=new Map();
  function add(left,top,right,bottom){
    for(let i=Math.ceil(left/spacing-.5);i<right/spacing-.5;i++){
      for(let j=Math.ceil(top/spacing-.5);j<bottom/spacing-.5;j++){
        const x=(i+.5)*spacing,z=(j+.5)*spacing;
        if(floor===3 && environment?.altered && Math.abs(x-34.56)<.45 && z>39.5 && z<42)continue;
        if(canStand && !canStand({x,y,z}))continue;
        nodes.set(i+j*width,{x,z});
      }
    }
  }
  for(const [[left,top],,[right,bottom]] of plan.halls)add(left,top,right,bottom);
  for(const {x,z} of plan.stairs)add(x-2,z-.86,x+2,z+.86);
  return nodes;
}
function nearest(nodes,{x,z}){
  let best,score=Infinity;
  for(const [id,p] of nodes){
    const d=(p.x-x)**2+(p.z-z)**2;
    if(d<score){score=d;best=id;}
  }
  return best;
}
function pathBetween(nodes,starts,goals){
  if(!nodes.size || !goals.length)return [];
  const ends=new Set(goals.map(point=>nearest(nodes,point)));
  const queue=starts.map(point=>nearest(nodes,point));
  const parents=new Map(queue.map(id=>[id,null]));
  for(let i=0;i<queue.length;i++){
    const id=queue[i];
    if(ends.has(id)){
      const path=[];
      let direction;
      for(let n=id;n!==null;n=parents.get(n)){
        const delta=n-parents.get(n);
        if(direction!==delta || parents.get(n)===null)path.push(nodes.get(n));
        direction=delta;
      }
      return path.reverse();
    }
    for(const delta of [1,-1,width,-width]){
      const next=id+delta;
      if(!nodes.has(next) || parents.has(next))continue;
      parents.set(next,id);
      queue.push(next);
    }
  }
  return [];
}

const doorways=room=>[room,...(room.extraDoors??[])].map(({door:[x,z]})=>({x,z}));
const length=path=>path.reduce((sum,p,i)=>i?sum+Math.hypot(p.x-path[i-1].x,p.z-path[i-1].z):0,0);

// Evaluate both ends of each transfer together so switching tabs never changes
// the staircase. Only the two landing areas, not the flights, belong to the grid.
export function buildingRoute(floor,player,currentRoom,objective,environment,{power=false,canStand}={}){
  const destination=objective==='exit'?3:Number(objective?.[0]);
  const plan=floors[floor], end=floors[destination];
  if(!plan || !end)return null;
  const target=end.rooms.find(r=>r.id===objective && !r.secret);
  const mark=destination===5 && splices[environment?.mark];
  const goals=mark?[{x:mark.x,z:17.25}]:target?doorways(target):objective==='exit'?[end.exit]:[];
  if(!goals.length || (!mark && currentRoom===objective))return null;
  const start=plan.rooms.find(r=>r.id===(currentRoom==='506-annex'?'506':currentRoom));
  const stair=plan.stairs.find(s=>Math.abs(player.x-s.x)<2 && player.z<s.z-.86 && player.z>=s.z-9.08);
  const starts=start?doorways(start):[stair??player];
  const nodes=graph(floor,environment,canStand);
  if(floor===destination){
    const path=pathBetween(nodes,starts,goals);
    return path.length?{paths:{[floor]:path}}:null;
  }
  const arrival=graph(destination,environment,canStand);
  const levels=Math.abs(destination-floor);
  const transfers=plan.stairs.map(({id,x,z})=>({id,x,z,cost:levels*19}));
  if(power)transfers.push({id:'lift',x:plan.lift.x-.86,z:plan.lift.z,cost:4});
  let best=null, distance=Infinity;
  for(const transfer of transfers){
    const approach=pathBetween(nodes,starts,[transfer]);
    const departure=pathBetween(arrival,[transfer],goals);
    if(!approach.length || !departure.length)continue;
    const total=length(approach)+transfer.cost+length(departure);
    if(total>=distance)continue;
    distance=total;
    best={paths:{[floor]:approach,[destination]:departure},transfer:transfer.id};
  }
  return best;
}

export function hallRoute(floor,player,currentRoom,objective,environment){
  return buildingRoute(floor,player,currentRoom,objective,environment)?.paths[floor]??[];
}
