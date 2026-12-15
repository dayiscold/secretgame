import { floors } from './layout.js';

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
export function drawFloorMap(floor,player,currentFloor,objectiveRoom,targets,missions=[],environment) {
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
  for(const hall of plan.halls)area(hall,'#d7dbc9');
  for(const room of plan.rooms){
    if(room.secret)continue;
    const active=room.id===objectiveRoom;
    const sideMission=missions.find(mission=>mission.room===room.id && !mission.completed);
    const fill=active?'#eec582':sideMission?'#b4d8ca':room.kind==='office'?'#f0efdc':'#cbd2bd';
    area(room.poly,fill,active?'#87602f':sideMission?'#326859':'#5b695b');
    const [cx,cz]=roomLabelPosition(room.poly);
    if(room.id!=='321' || !environment || environment.revealed)
      label(cx,cz,room.label,'#24372d',room.label.length>5?.88:1.36);
    pen.fillStyle='#be8754';
    for(const {door:[x,z],side} of [room,...(room.extraDoors || [])]){
      const horizontal=side==='N'||side==='S';
      pen.fillRect(x-(horizontal?.48:.12),z-(horizontal?.12:.48),horizontal?.96:.24,horizontal?.24:.96);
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
    label(x,z-.03,'ЛК','#2a4739',.91);
  }
  for(const a of plan.areas || []){
    const x=a.poly.map(p=>p[0]),z=a.poly.map(p=>p[1]);
    label((Math.min(...x)+Math.max(...x))/2,(Math.min(...z)+Math.max(...z))/2,a.label,'#465b49');
  }
  const lift=plan.lift;
  pen.fillStyle='#3d6555';pen.fillRect(lift.x,lift.z-1.18,2,2.36);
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
  if(currentFloor===floor){
    pen.save();pen.translate(player.x,player.z);pen.rotate(-player.yaw);
    area([[0,-.8],[.54,.56],[0,.36],[-.54,.56]],'#ba492d','#fff');pen.restore();
  }
  return canvas;
}
