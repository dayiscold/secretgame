import { floors } from './layout.js';
import { floorColors } from './landmarks.js';
import { splices } from './night-rounds.js';

function roomLabelPosition(poly) {
  const xs=poly.map(([x])=>x),zs=poly.map(([,z])=>z);
  const left=Math.min(...xs),top=Math.min(...zs);
  const width=Math.max(...xs)-left,depth=Math.max(...zs)-top;
  const edges=poly.map(([ax,az],i)=>{
    const [bx,bz]=poly[(i+1)%poly.length];
    return {ax,az,dx:bx-ax,dz:bz-az};
  });
  const centerX=left+width/2,centerZ=top+depth/2;
  let best=[centerX,centerZ],clearance=-Infinity;
  // Place labels on the widest usable part of irregular rooms.
  for(let col=0;col<9;col++)for(let row=0;row<9;row++){
    const x=left+(col+.5)*width/9,z=top+(row+.5)*depth/9;
    let inside=false,nearest=Infinity;
    for(const {ax,az,dx,dz} of edges){
      if((az>z)!==(az+dz>z) && x<ax+dx*(z-az)/dz)inside=!inside;
      const length=dx*dx+dz*dz;
      const t=length?Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/length)):0;
      nearest=Math.min(nearest,(x-ax-t*dx)**2+(z-az-t*dz)**2);
    }
    const score=nearest-.01*((x-centerX)**2+(z-centerZ)**2);
    if(inside && score>clearance){best=[x,z];clearance=score;}
  }
  return best;
}

// Draw in the same x/z coordinates used for construction and collision.
export function drawFloorMap(floor,player,currentFloor,objectiveRoom,targets,missions=[],environment,details={}) {
  const plan=floors[floor];
  const areas=[...plan.halls,...plan.rooms.map(room=>room.poly)];
  const points=areas.flat();
  const xs=points.map(([x])=>x), zs=points.map(([,z])=>z);
  const left=Math.min(...xs)-1, top=Math.min(...zs)-1;
  const w=Math.max(...xs)+1-left, h=Math.max(...zs)+1-top;
  const canvas=document.createElement('canvas');
  canvas.className='floor-map';
  canvas.width=1440;canvas.height=Math.round(canvas.width*h/w);
  canvas.setAttribute?.('role','img');
  canvas.setAttribute?.('aria-label','План '+floor+'-го этажа с номерами помещений, лестницами и лифтом');
  const pen=canvas.getContext('2d'), scale=canvas.width/w;
  pen.scale(scale,scale);pen.translate(-left,-top);
  pen.lineJoin='round';pen.lineCap='round';
  function area(poly,fill,outline){
    pen.beginPath();poly.forEach(([x,z],i)=>i?pen.lineTo(x,z):pen.moveTo(x,z));pen.closePath();
    pen.fillStyle=fill;pen.fill();
    if(outline){pen.strokeStyle=outline;pen.lineWidth=.09;pen.stroke();}
  }
  function label(x,z,text,color,size=1.04){
    pen.fillStyle=color;pen.font='600 '+size+'px Arial';pen.textAlign='center';pen.textBaseline='middle';pen.fillText(text,x,z);
  }
  const accent=floorColors[floor];
  const rewind=floor===5 && splices[environment?.mark];
  for(const hall of plan.halls)area(hall,'#f9f5e5');
  for(const room of plan.rooms){
    if(room.secret)continue;
    const active=!rewind && room.id===objectiveRoom;
    const sideMission=missions.find(mission=>mission.room===room.id && !mission.completed);
    const fill=active?'#ffc270':sideMission?'#9bd8c9':details.completed?.has(room.id)?'#bdc5bb':room.kind==='office'?'#e3e5da':'#ced7cf';
    area(room.poly,fill,active?'#87602f':sideMission?'#326859':'#5b695b');
    const [cx,cz]=roomLabelPosition(room.poly);
    if(room.id!=='321' || !environment || environment.revealed){
      const overlaps=targets?.some(t=>t.floor===floor && ['charger','diversion'].includes(t.type) &&
        Math.abs(t.x-cx)<2.1 && Math.abs(t.z-cz)<1.55);
      label(cx,cz-(overlaps?2:0),room.label,'#182c27',room.label.length>5?.95:1.48);
    }
    pen.fillStyle=active?'#b04b22':accent;
    for(const {door:[x,z],side} of [room,...(room.extraDoors || [])]){
      const horizontal=side==='N'||side==='S';
      pen.fillRect(x-(horizontal?.62:.18),z-(horizontal?.18:.62),horizontal?1.24:.36,horizontal?.36:1.24);
    }
  }
  for(const stair of plan.stairs){
    const x=stair.x,z=stair.z;
    pen.fillStyle='#9fb7a5';pen.fillRect(x-1.94,z-9.08,3.88,10.15);
    pen.strokeStyle='#506b5c';pen.lineWidth=.09;
    pen.strokeRect(x-1.94,z-9.08,3.88,10.15);
    pen.beginPath();
    for(let i=0;i<12;i++){
      const stepZ=z-1.1-i*.58;
      pen.moveTo(x-1.94,stepZ);pen.lineTo(x+1.94,stepZ);
    }
    pen.moveTo(x,z-1.1);pen.lineTo(x,z-7.5);pen.stroke();
    pen.fillStyle='#b9ccbd';pen.fillRect(x-1,z-3.32,2,1.34);
    label(x,z-2.65,'ЛК','#2a4739',.91);
  }
  for(const a of plan.areas || []){
    const x=a.poly.map(p=>p[0]),z=a.poly.map(p=>p[1]);
    label((Math.min(...x)+Math.max(...x))/2,(Math.min(...z)+Math.max(...z))/2,a.label,'#465b49');
  }
  const lift=plan.lift;
  pen.fillStyle=accent;pen.fillRect(lift.x,lift.z-1.18,2,2.36);
  label(lift.x+1,lift.z,'Л','#f5f2d9',1.18);
  if(plan.exit && floor===3){
    const {x,z}=plan.exit;
    const active=objectiveRoom==='exit';
    pen.fillStyle=active?'#eec582':'#3d6555';
    pen.fillRect(x-2.0,z-.74,4,1.48);
    label(x,z,'ВЫХОД',active?'#43331b':'#f5f2d9',.94);
  }
  for(const t of targets || []){
    if(t.floor!==floor || !['charger','diversion'].includes(t.type))continue;
    pen.fillStyle='#48626c';
    pen.beginPath();pen.arc(t.x,t.z,.68,0,Math.PI*2);pen.fill();
    label(t.x,t.z,t.type==='charger'?'З':'Т','#fff',.92);
  }
  if(floor===3 && environment?.altered){
    pen.fillStyle='#77423c';
    pen.fillRect(34.4,39.5,.32,2.5);
  }
  if(rewind){
    for(const [i,{x}] of splices.entries()){
      pen.fillStyle=i===environment.mark?'#c86d1e':i<environment.mark?'#397664':'#8c8d89';
      pen.fillRect(x-.17,16,.34,2.5);
    }
  }
  const path=details.route?.paths?.[floor];
  if(path?.length){
    pen.save();pen.beginPath();
    path.forEach(({x,z},i)=>i?pen.lineTo(x,z):pen.moveTo(x,z));
    pen.lineWidth=.48;pen.strokeStyle='#fff7e2';pen.stroke();
    pen.setLineDash([.62,.38]);pen.lineWidth=.3;pen.strokeStyle='#a5401e';pen.stroke();
    pen.restore();
  }
  const via=details.route?.transfer;
  const isLift=via==='lift';
  const stop=isLift?{x:lift.x+1,z:lift.z}:plan.stairs.find(s=>s.id===via);
  if(stop && (path || (!isLift && floor===4))){
    const z=isLift?stop.z:stop.z-2.65;
    pen.beginPath();pen.arc(stop.x,z,1.18,0,Math.PI*2);
    pen.fillStyle='#ffcb88';pen.fill();
    pen.strokeStyle='#a5401e';pen.lineWidth=.16;pen.stroke();
    label(stop.x,z,isLift?'Л':'ЛК','#572513',1.05);
  }
  for(const peer of details.peers??[]){
    if(peer.floor!==floor)continue;
    pen.fillStyle='#244e85';pen.beginPath();pen.arc(peer.x,peer.z,.62,0,Math.PI*2);pen.fill();
    pen.strokeStyle='#fff';pen.lineWidth=.14;pen.stroke();
  }
  if(currentFloor===floor){
    pen.save();pen.translate(player.x,player.z);pen.rotate(-player.yaw);
    area([[0,-1.34],[.91,.86],[0,.53],[-.91,.86]],'#bc3021','#fff');pen.restore();
  }
  return canvas;
}
