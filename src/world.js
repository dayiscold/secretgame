import * as THREE from 'three';
import {palette,plaque} from './env-materials.js';
import {furnish} from './env-offices.js';
import {chairParts} from './chairs.js';
import {floors} from './layout.js';
import {furnishExtras} from './office-extras.js';
import {furnishService} from './office-details.js';
import {campaignProps} from './campaign-props.js';
import {createIndirectLight} from './indirect-light.js';
import {floorContact} from './floor-contact.js';
import {drawFloorMap} from './floor-map.js';
import {floorColors,addLandmarks} from './landmarks.js';

const H=3.6, R=.245;
const directions={N:[0,-1],E:[1,0],S:[0,1],W:[-1,0]};
const reserveRooms=new Set(['401','413','414','415','500','506','509','510','517']);
const glazedDoors=new Set(['301','302','303','313']);
const names={301:'АРХИВ',302:'АРХИВ',306:'ДЕЖУРНЫЙ',401:'ЭЛЕКТРОЩИТОВАЯ',403:'БЮРО ПРОПУСКОВ',409:'СЛУЖБА ЭКСПЛУАТАЦИИ',500:'ОПЕРАТОРСКАЯ',505:'ДЕЛОПРОИЗВОДСТВО',510:'УЧЁТНЫЕ КАРТЫ'};
const floorAt=y=>3+THREE.MathUtils.clamp(Math.round(y/H),0,2);
const edges=p=>p.map((a,i)=>[a,p[(i+1)%p.length]]);
const rect=(x0,z0,x1,z1)=>[[x0,z0],[x1,z0],[x1,z1],[x0,z1]];
function settle(value,target,dt){
  const next=THREE.MathUtils.damp(value,target,8,dt);
  return Math.abs(next-target)<.0005?target:next;
}
function inside(poly,x,z){
  let yes=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [ax,az]=poly[i],[bx,bz]=poly[j];
    if((az>z)!==(bz>z) && x<(bx-ax)*(z-az)/(bz-az)+ax)yes=!yes;
  }
  return yes;
}
function extent(poly){
  const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]);
  return {x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)};
}
// Broad-phase lookup for movement through corridors with many small neighbours.
function spatial(){
  const cells=new Map(), key=(x,z)=>Math.floor(x/4)*8192+Math.floor(z/4);
  return {add(item,{x0,z0,x1,z1}){
    for(let i=Math.floor(x0/4);i<=Math.floor(x1/4);i++)for(let j=Math.floor(z0/4);j<=Math.floor(z1/4);j++){
      const k=i*8192+j;
      if(!cells.has(k))cells.set(k,[]);cells.get(k).push(item);
    }
  },get(x,z){return cells.get(key(x,z))||[];}};
}

// Find an interior furnishing rectangle, including for concave and curved rooms.
function fitRoom(poly){
  const b=extent(poly), cx=(b.x0+b.x1)/2,cz=(b.z0+b.z1)/2;
  const fits=(x,z,w,d)=>[-1,0,1].every(i=>[-1,0,1].every(j=>inside(poly,x+i*w/2,z+j*d/2)));
  let best={x:cx,z:cz,w:0,d:0};
  for(const u of [.5,.32,.68,.18,.82])for(const v of [.5,.35,.65,.18,.82]){
    const x=b.x0+(b.x1-b.x0)*u,z=b.z0+(b.z1-b.z0)*v;
    for(const ratio of [1,.75,.5,.3]){
      const w=Math.min(11,2*Math.min(x-b.x0,b.x1-x))*.95*ratio;
      let d=Math.min(8.8,2*Math.min(z-b.z0,b.z1-z))*.95;
      while(d>.45 && w*d>best.w*best.d){
        if(fits(x,z,w,d)){best={x,z,w,d};break;}
        d*=.83;
      }
    }
  }
  return best;
}

export function buildWorld(scene) {
  const m=palette();
  const panes=[], landmarks=[];
  for(const [floor,color] of Object.entries(floorColors))
    m['band'+floor]=new THREE.MeshStandardMaterial({color,roughness:.58,emissive:color,emissiveIntensity:.065});
  m.replay.color.setScalar(.02);
  m.replay.emissiveIntensity=0;
  for(const [k,c] of Object.entries({binderGreen:0x5b7467,binderWine:0x864949,binderBlue:0x535679,binderGrey:0x5c6060,archiveViolet:0x574767}))
    m[k]=new THREE.MeshStandardMaterial({color:c,roughness:.65});
  const cube=new THREE.BoxGeometry(1,1,1);
  const chairGeometry=chairParts();
  const cylinder=new THREE.CylinderGeometry(1,1,1,8);
  const lever=new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    [0,0,.033],[0,0,.071],[-.013,.002,.091],[-.065,.001,.097],[-.12,-.004,.095],[-.145,-.005,.082]
  ].map(p=>new THREE.Vector3(...p))),14,.011,10,false);
  const opticalRing=new THREE.TorusGeometry(.098,.011,6,36);
  m.signal=new THREE.MeshStandardMaterial({emissive:0x28ff86,emissiveIntensity:2.2,color:0x38413f});
  const gridLights=[];
  let gridMask=-1;
  const floorGroups=[], targets=[], doors=[], props=[], transientProps=[], scenery=[], obstacles=[[],[],[]], lamps=[], emergencyLights=[], batches=new Map();
  const detailGroups=new Map(), sectorsByFloor=[[],[],[]];
  const partitionGroups=[[],[],[]];
  const furnitureBatches=[[],[],[]],roomVisibility=[new Set(),new Set(),new Set()];
  const collision=[spatial(),spatial(),spatial()],walk=[spatial(),spatial(),spatial()];
  let menuView, reroute, campaignPhase;
  const plane=new THREE.PlaneGeometry(1,1);
  const transform=new THREE.Object3D(), up=new THREE.Vector3(0,1,0);
  let currentFloor=3,group,base=0,time=0,disturbance=0,roomX=null,roomZ=0,furnitureRoom=null;
  let lightingDue=0, lastLightingFloor=-1, lastLightingMask=-1, lastLightingPower, lastLightingQuality;
  const push=(geometry,key,lamp)=>{
    transform.updateMatrix();
    const detail=roomX!==null && Math.max(transform.scale.x,transform.scale.y,transform.scale.z)<.33;
    const detailKey=detail?currentFloor+'/'+roomX+'/'+roomZ:null;
    if(detail && !detailGroups.has(detailKey)){
      const node=new THREE.Group();
      node.matrixAutoUpdate=false;
      group.add(node);
      detailGroups.set(detailKey,{node,x:roomX,z:roomZ,floor:currentFloor,room:furnitureRoom});
    }
    const tag=currentFloor+'/'+key+'/'+geometry.id+(detail?'/'+detailKey:furnitureRoom?'/furniture':'');
    if(!batches.has(tag))batches.set(tag,{geometry,material:m[key],parent:detailGroups.get(detailKey)?.node??group,
      items:[],detail,floor:currentFloor});
    const batch=batches.get(tag);
    if(furnitureRoom && !detail){
      batch.spans??=[];
      if(batch.spans.at(-1)?.room!==furnitureRoom)batch.spans.push({room:furnitureRoom,start:batch.items.length,count:0});
      batch.spans.at(-1).count++;
    }
    if(lamp){
      batch.tubes??=[];
      batch.tubes.push({lamp,index:batch.items.length});
    }
    batch.items.push(transform.matrix.clone());
  };
  const shade=(x,z,w,d)=>{
    transform.rotation.set(-Math.PI/2,0,0);transform.position.set(x,.004,z);transform.scale.set(w,d,1);push(plane,'shadow');
  };
  function chair(x,z,face,index,angle=0,sw=1,sd=1){
    const swivel=Math.sin(index*14.37+x*.83)*.38;
    transform.position.set(x,0,z);
    transform.rotation.set(0,angle+(face<0?Math.PI:0)+swivel,0);
    transform.scale.set(sw,1,sd);
    push(chairGeometry.frame,'black');
    push(chairGeometry.cushion,'fabric');
    if(index%4===0)push(chairGeometry.coat,index%8===0?'binderBlue':'binderWine');
  }
  function movable(x,y,z,parts,travel,angle=0,orient=0,persist=true) {
    const node=new THREE.Group(); group.add(node);
    for(const [px,py,pz,w,h,d,key] of parts){
      const mesh=new THREE.Mesh(cube,m[key]);mesh.position.set(px,py,pz);mesh.scale.set(w,h,d);
      mesh.castShadow=mesh.receiveShadow=true;node.add(mesh);
    }
    node.position.set(x,y,z);
    const state={open:false,amount:0,apply(v){node.position.set(x+Math.sin(orient)*travel*v,y,z+Math.cos(orient)*travel*v);node.rotation.y=orient+angle*v;}};
    (persist?props:transientProps).push(state);return ()=>{state.open=!state.open;};
  }
  const box=(x,y,z,w,h,d,key,angle=0,lamp)=>{
    transform.rotation.set(0,angle,0);transform.position.set(x,y,z);transform.scale.set(w,h,d);push(cube,key,lamp);
  };
  function mountedPlaque(text,x,y,z,angle,width,height,style=false){
    const holder=new THREE.Group();
    holder.name='Крепление · '+text;
    holder.position.set(x,y,z);holder.rotation.y=angle;
    const housing=new THREE.Mesh(cube,m.frame);
    const depth=style==='exit'?.046:.018;
    housing.position.z=depth/2;housing.scale.set(width+.026,height+.023,depth);
    housing.receiveShadow=true;holder.add(housing);
    plaque(holder,text,0,0,depth+.0008,0,width,height,style);
    group.add(holder);
    return holder;
  }
  const rod=(ax,ay,az,bx,by,bz,r,key)=>{
    const vec=new THREE.Vector3(bx-ax,by-ay,bz-az);
    transform.position.set((ax+bx)/2,(ay+by)/2,(az+bz)/2);
    transform.scale.set(r,vec.length(),r); transform.quaternion.setFromUnitVectors(up,vec.normalize());push(cylinder,key);
  };
  const bounds=(x,z,w,d,structural=false,angle=0)=>{
    const c=Math.cos(angle),s=Math.sin(angle);
    const rect={x,z,w,d,c,s,active:true,structural};
    const hx=Math.abs(c)*w/2+Math.abs(s)*d/2+R,hz=Math.abs(s)*w/2+Math.abs(c)*d/2+R;
    collision[currentFloor-3].add(rect,{x0:x-hx,x1:x+hx,z0:z-hz,z1:z+hz});
    obstacles[currentFloor-3].push(rect);return rect;
  };
  const point=(type,label,x,y,z,activate)=>{
    const t={type,label,id:type+'-'+currentFloor+'-'+targets.length,floor:currentFloor,x,y:y+base,z,activate};
    targets.push(t);return t;
  };
  const fixture=(x,z,hall=false)=>{
    const lamp={x,y:base+2.86,z,enabled:true,initial:true,hall,floor:currentFloor,tubes:[],
      phase:(x*.37+z*.61+currentFloor*1.72)%8, output:-1};
    box(x,3.06,z,hall?1.32:.62,.075,.62,'metal');
    box(x,3.015,z,hall?1.25:.58,.015,.55,'white');
    for(let i=0;i<3;i++)box(x,2.99,z+(i-1)*.153,hall?1.21:.55,.033,.072,'lit',0,lamp);
    for(let j=0;j<(hall?10:5);j++)box(x+(j-(hall?4.5:2))*.119,2.977,z,.009,.038,.55,'metal');
    lamps.push(lamp);return lamp;
  };
  const tubeColor=new THREE.Color();
  function showTube(lamp,output){
    const level=Math.round(output*16)/16;
    if(level===lamp.output)return;
    lamp.output=level;
    tubeColor.setScalar(.68+.32*level);
    for(const {mesh,index} of lamp.tubes){
      mesh.setColorAt(index,tubeColor);
      mesh.instanceColor.needsUpdate=true;
    }
  }
  function setLamp(lamp,enabled){
    lamp.enabled=enabled;
    showTube(lamp,enabled&&!lamp.failed?1:0);
    lightingDue=0;
  }
  m.beacon=new THREE.MeshStandardMaterial({color:0xb23920,emissive:0xff3613,emissiveIntensity:2.6});
  function emergency(x,y,z,angle=0,stair=false){
    box(x,y+.045,z,.34,.105,.18,'frame',angle);
    box(x,y-.026,z,.29,.055,.15,'beacon',angle);
    emergencyLights.push({x,y:base+y-.08,z,floor:currentFloor,hall:true,emergency:true,stair});
  }
  function corridorDetails(){
    // The printed plan uses the same room outlines as the player's map.
    const x=currentFloor===5?42.9:44.75;
    const sheet=document.createElement('canvas');
    sheet.width=1024;sheet.height=736;
    const pen=sheet.getContext('2d');
    pen.fillStyle='#e7e5d6';pen.fillRect(0,0,1024,736);
    pen.fillStyle='#294842';pen.fillRect(0,0,206,736);
    pen.fillStyle='#f2efdb';pen.font='bold 142px Arial';
    pen.fillText('0'+currentFloor,22,157);
    pen.font='bold 33px Arial';pen.fillText('ЭТАЖ',30,205);
    pen.font='22px Arial';pen.fillText('ЛК    Лестница',27,628);pen.fillText('Л      Лифт',27,671);
    pen.fillStyle='#294842';pen.font='bold 33px Arial';pen.fillText('ПЛАН ЭТАЖА',247,62);
    const plan=drawFloorMap(currentFloor,null,null,null,[],[],{revealed:false});
    pen.drawImage(plan,235,88,760,760*plan.height/plan.width);
    const map=new THREE.CanvasTexture(sheet);
    map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
    const poster=new THREE.Mesh(plane,new THREE.MeshStandardMaterial({map,roughness:.48}));
    poster.scale.set(1.28,.92,1);poster.position.set(x,1.56,16.113);
    poster.receiveShadow=true;group.add(poster);
    box(x,1.56,16.09,1.33,.97,.044,'frame');
    for(const sign of [-1,1]){
      box(x+sign*.65,1.56,16.112,.02,.96,.025,'metal');
      box(x,1.56+sign*.47,16.112,1.32,.02,.025,'metal');
      for(const side of [-1,1]){
        const sx=x+sign*.608,sy=1.56+side*.428;
        rod(sx,sy,16.113,sx,sy,16.124,.013,'metal');
      }
    }
  }
  function airVent(x,z){
    box(x,3.108,z,.56,.026,.55,'white');
    box(x,3.089,z,.48,.015,.47,'frame');
    for(let slat=-5;slat<=5;slat++)box(x+slat*.041,3.077,z,.024,.016,.47,'metal');
  }
  function buildDoor(room){
    const [x,z]=room.door,[ox,oz]=directions[room.side],nx=-ox,nz=-oz;
    const label=room.label||room.id, angle=Math.atan2(nx,nz);
    const pivot=new THREE.Group(), anchor=new THREE.Group();
    anchor.position.set(x,0,z);anchor.rotation.y=angle;group.add(anchor);pivot.position.x=-.61;anchor.add(pivot);
    const fittings=[];
    const add=(cx,cy,cz,w,h,d,key,geometry=cube)=>{
      const mesh=new THREE.Mesh(geometry,m[key]);mesh.position.set(cx,cy,cz);mesh.scale.set(w,h,d);
      mesh.castShadow=mesh.receiveShadow=true;pivot.add(mesh);
      if(geometry!==cube || w<.7 && h<1.3 && w*h<.14)fittings.push(mesh);
      return mesh;
    };
    if(glazedDoors.has(label)){
      add(.61,1.15,0,1.17,1.91,.033,'glass');
      for(const dx of [.035,1.18])add(dx,1.075,0,.068,2.15,.068,'metal');
      for(const y of [.10,.94,2.1])add(.61,y,0,1.17,y===.1?.2:.07,.066,'metal');
      for(const y of [1.31,1.35,1.39])add(.61,y,0,1.13,.012,.036,'plastic');
    }else if(room.id==='322' || room.secret){
      add(.61,1.075,0,1.20,2.15,.058,'plaster');
      add(.91,.99,0,.12,.19,.075,'metal');
    }else add(.61,1.075,0,1.20,2.15,.058,currentFloor===5?'doors5':'doors3');
    // Both sides of the mortise lock turn with the leaf. The strike, stops
    // and barrel hinges remain on the jamb.
    add(1.106,1.018,0,.063,.193,.079,'metal');
    add(1.106,1.056,0,.026,.097,.026,'frame',cylinder).rotation.x=Math.PI/2;
    add(1.106,.974,0,.015,.089,.015,'trim',cylinder).rotation.x=Math.PI/2;
    add(1.106,.97,0,.004,.09,.019,'black');
    for(const s of [-1,1])add(1.106,1.056,0,1,1,s,'metal',lever);
    for(const y of [.29,1.18,1.91]){
      const ax=x-nz*.606+nx*.036, az=z+nx*.606+nz*.036;
      rod(ax,y-.052,az,ax,y+.052,az,.014,'metal');
      rod(ax,y-.007,az,ax,y+.007,az,.015,'frame');
    }
    for(const t of [-.65,.65]){
      box(x+nz*t,1.11,z-nx*t,.077,2.22,.21,'frame',angle);
      box(x+nz*t,1.11,z-nx*t,.042,2.22,.218,'trim',angle);
      box(x+nz*t,.116,z-nx*t,.081,.224,.219,'metal',angle);
    }
    box(x,.005,z,1.24,.009,.087,'metal',angle);
    box(x,2.21,z,1.37,.085,.21,'frame',angle);box(x,2.69,z,1.37,.87,.145,'plaster',angle);
    const collider=bounds(x,z,1.28,.13,true,angle);
    const d={anchor,pivot,fittings,labels:[],angle:0,open:false,side:1,collider,x,z,floor:currentFloor,secondary:room.secondaryEntrance===true};
    const doorLabel=()=>d.unmarked?(d.open?'Закрыть дверь без номера':'Открыть дверь без номера'):room.secret?(d.open?'Закрыть скрытую дверцу':'Нажать на утопленную защёлку')
      :(d.open?'Закрыть дверь ':'Открыть дверь ')+label;
    const target=point('door',doorLabel(),x,1.36,z,()=>{
      d.open=!d.open;target.label=doorLabel();
    });
    target.normal={x:nx,z:nz};target.room=room.id;
    if(room.secret)target.campaignOnly=true;
    collider.target=target;collider.door=d;
    Object.assign(d,{target,room:label,initial:false,doorLabel});doors.push(d);
    if(!room.secret){
      const name=names[room.id], text=name?label+'  ·  '+name:label;
      const width=name || label.length>6?1.22:.38;
      d.labels.push(mountedPlaque(text,x+ox*.072,2.40,z+oz*.072,angle+Math.PI,width,.148));
    }
  }
  function slab(poly,h,key){
    const shape=new THREE.Shape(poly.map(([x,z])=>new THREE.Vector2(x,-z)));
    const geom=new THREE.ShapeGeometry(shape);
    geom.rotateX(-Math.PI/2);
    if(key==='ceiling') {
      // The material is shared with the upwards-facing surfaces of the joinery.
      const indices=geom.index.array;for(let i=0;i<indices.length;i+=3)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
      geom.computeVertexNormals();
    }
    const uv=geom.attributes.uv, frequency=key==='ceiling'?1/.6:1;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*frequency,uv.getY(i)*frequency);
    const mesh=new THREE.Mesh(geom,m[key]);mesh.position.y=h;mesh.receiveShadow=true;group.add(mesh);
  }
  function shaftPoly(s){return rect(s.x-2,s.z-9.08,s.x+2,s.z+.86);}
  function shell(layout){
    const roomPolys=layout.rooms.map(r=>r.poly), shafts=layout.stairs.map(shaftPoly);
    const volumes=[...roomPolys,...layout.halls,...shafts];
    const otherEdges=volumes.flatMap(edges);
    const doorData=layout.rooms.flatMap(room=>[room,...(room.extraDoors||[])])
      .filter(entrance=>entrance.door)
      .map(entrance=>({x:entrance.door[0],z:entrance.door[1],side:entrance.side}));
    const used=new Set();
    function drawEdge(a,b,fromRoom,fromStair){
      const vx=b[0]-a[0],vz=b[1]-a[1],len=Math.hypot(vx,vz);
      if(len<.01)return;
      const ux=vx/len,uz=vz/len,nx=-uz,nz=ux,angle=Math.atan2(-uz,ux);
      const project=([x,z])=>(x-a[0])*ux+(z-a[1])*uz;
      const dLine=([x,z])=>(x-a[0])*nx+(z-a[1])*nz;
      const cut=[0,len],open=[];
      if(fromStair && Math.abs(uz)>.99){
        // The entire side of a switchback may share a wall with a corridor.
        // Split at the start of the landing so that its entrance remains open.
        for(const s of layout.stairs)cut.push((s.z-.86-a[1])/uz);
      }
      for(const [p,q] of otherEdges){
        const dp=dLine(p),dq=dLine(q);
        if(Math.abs(dp)<.002)cut.push(project(p));
        if(dp*dq<0)cut.push(project(p)+(project(q)-project(p))*dp/(dp-dq));
      }
      for(const door of doorData){
        if(Math.abs(dLine([door.x,door.z]))>.025)continue;
        const [dx,dz]=directions[door.side];if(Math.abs(nx*dx+nz*dz)<.98)continue;
        const t=project([door.x,door.z]);cut.push(t-.682,t+.682);open.push(t);
      }
      const valid=cut.filter(t=>t>=0 && t<=len).sort((a,b)=>a-b);
      for(let j=1;j<valid.length;j++){
        const start=valid[j-1],end=valid[j],t=(start+end)/2,w=end-start;
        if(w<.012 || open.some(g=>Math.abs(t-g)<.683))continue;
        const x=a[0]+ux*t,z=a[1]+uz*t;
        const exterior=!volumes.some(p=>inside(p,x+nx*.035,z+nz*.035)) ||
          !volumes.some(p=>inside(p,x-nx*.035,z-nz*.035));
        if(!fromRoom && !exterior){
          if(!fromStair)continue;
          // The landing is open wherever it meets circulation space.
          const stair=layout.stairs.find(s=>Math.abs(x-s.x)<=2.02 && z>=s.z-9.10 && z<=s.z+.88);
          if(stair && z>=stair.z-.83){
            // The open landing still has a lintel between the two floors.
            box(x,3.21,z,w,H-2.82,.14,'stairWall',angle);
            continue;
          }
        }
        const key=[Math.round(x*100),Math.round(z*100),Math.round(w*100)].join('/');
        if(used.has(key))continue;used.add(key);
        // A shared room wall also encloses the stairwell. Extend it to the
        // next structural floor so the stairwell cannot see over the ceiling.
        const stairWall=fromStair || layout.stairs.some(s=>{
          const u=Math.abs(x-s.x),v=z-s.z;
          return (Math.abs(u-2)<.01 && v>=-9.09 && v<=.87) ||
            (u<=2.01 && (Math.abs(v+9.08)<.01 || Math.abs(v-.86)<.01));
        });
        const glazing=exterior && fromRoom && !stairWall && w>1.9;
        const partition=!exterior && fromRoom==='313' && !stairWall && w>1.55 && Math.abs(ux)>.98;
        if(glazing){
          box(x,.49,z,w,.98,.15,'plaster',angle);box(x,2.91,z,w,.42,.15,'plaster',angle);
          box(x,1.85,z,w,1.73,.076,'window',angle);
          panes.push({x,z,w,ux,uz,nx,nz,room:fromRoom,floor:currentFloor});
          const count=Math.ceil(w/1.35);
          for(let k=0;k<=count;k++){
            const along=w*(k/count-.5);box(x+ux*along,1.85,z+uz*along,.057,1.73,.16,'white',angle);
          }
          for(const y of [.99,2.22,2.7])box(x,y,z,w,.047,.16,'white',angle);
          box(x,.95,z,w,.065,.30,'white',angle);
          if(w>3.1){
            const side=volumes.some(p=>inside(p,x+nx*.14,z+nz*.14))?1:-1;
            const cx=x+nx*.15*side,cz=z+nz*.15*side;
            box(cx,.47,cz,2.18,.54,.16,'plastic',angle);
            for(let k=0;k<23;k++){
              const along=(k-11)*.091;box(cx+ux*along+nx*.09*side,.47,cz+uz*along+nz*.09*side,.055,.52,.06,'white',angle);
            }
          }
        }else if(partition){
          box(x,.34,z,w,.68,.14,'frame',angle);
          box(x,2.88,z,w,.48,.14,'plaster',angle);
          box(x,1.66,z,w,1.96,.034,'glass',angle);
          for(const y of [.68,1.44,2.64])box(x,y,z,w,.045,.099,'metal',angle);
          const columns=Math.ceil(w/1.26);
          for(let k=0;k<=columns;k++){
            const u=w*(k/columns-.5);
            box(x+ux*u,1.66,z+uz*u,.042,1.96,.098,'metal',angle);
          }
        }else{
          const height=stairWall?H:3.12;
          box(x,height/2,z,w,height,.14,stairWall?'stairWall':'plaster',angle);
          // A painted wayfinding stripe follows the actual corridor wall, stopping at openings.
          for(const s of [-1,1]){
            if(!layout.halls.some(hall=>inside(hall,x+nx*s*.16,z+nz*s*.16)))continue;
            const bx=x+nx*s*.073,bz=z+nz*s*.073;
            box(bx,1.02,bz,w,.134,.009,'band'+currentFloor,angle);
            box(bx,.916,bz,w,.016,.009,'band'+currentFloor,angle);
          }
        }
        box(x,.06,z,w,.12,.17,'trim',angle);bounds(x,z,w,.14,true,angle);
      }
    }
    layout.rooms.forEach(r=>edges(r.poly).forEach(([a,b])=>drawEdge(a,b,r.id,false)));
    shafts.forEach(poly=>edges(poly).forEach(([a,b])=>drawEdge(a,b,false,true)));
    layout.halls.forEach(poly=>edges(poly).forEach(([a,b])=>drawEdge(a,b,false,false)));
    for(const p of volumes)walk[currentFloor-3].add(p,extent(p));
  }
  function buildStair(s){
    const {x,z}=s;
    box(x,-.09,z,4,.18,1.72,'stairTread');
    if(currentFloor===3)box(x,-.09,z-4.97,4,.18,8.22,'stairTread');
    if(currentFloor===5)box(x,3.18,z-4.11,4,.12,9.94,'ceiling');
    const startZ=z-.86,endZ=startZ-7;
    mountedPlaque('ЭТАЖ '+currentFloor,x+1.931,1.78,z-1.42,-Math.PI/2,.82,.22,true);
    if(currentFloor===5)return;
    // Solid concrete stringers close the gaps beneath the stacked treads.
    const rise=H/2;
    for (const direction of [-1,1]){
      const midpointY=direction<0?rise/2:H-rise/2;
      transform.rotation.set(-direction*Math.atan2(rise,7),0,0);
      transform.position.set(x+direction,midpointY-.16,startZ-3.5);
      transform.scale.set(1.94,.26,Math.hypot(7,rise));
      push(cube,'stairWall');
    }
    for(let i=0;i<12;i++){
      const dz=7/12,cz=startZ-(i+.5)*dz, h=(i+1)*H/24;
      box(x-1,h-.095,cz,1.96,.19,dz+.01,'stairTread');
      box(x+1,H-h+.15-.095,cz,1.96,.19,dz+.01,'stairTread');
      box(x-1,h+.006,cz+dz*.45,1.94,.012,.047,'stairNosing');
      box(x+1,H-h+.156,cz-dz*.45,1.94,.012,.047,'stairNosing');
      box(x-1.91,h+.062,cz,.035,.124,dz+.004,'trim');
      box(x+1.91,H-h+.212,cz,.035,.124,dz+.004,'trim');
    }
    box(x,H/2-.10,endZ-.61,4,.20,1.22,'stairTread');
    for(const offset of [-.035,.035]){
      const start=offset<0?0:H,end=H/2;
      rod(x+offset,start+.94,startZ,x+offset,end+.94,endZ,.038,'stairRail');
      for(let k=0;k<=6;k++){
        const cz=startZ-k*7/6,y=start+(end-start)*k/6;rod(x+offset,y,cz,x+offset,y+.94,cz,.021,'stairRail');
      }
      const wallX=x+Math.sign(offset)*1.84;
      rod(wallX,start+.93,startZ,wallX,end+.93,endZ,.031,'stairRail');
      for(const k of [.1,.38,.65,.92]){
        const cz=startZ-k*7,y=start+(end-start)*k+.93;
        rod(wallX,y,cz,wallX+Math.sign(offset)*.12,y-.04,cz,.017,'stairRail');
      }
    }
    rod(x-1.84,rise+.93,endZ,x-1.84,rise+.93,endZ-.99,.031,'stairRail');
    rod(x+1.84,rise+.93,endZ,x+1.84,rise+.93,endZ-.99,.031,'stairRail');
    rod(x-1.84,rise+.93,endZ-.99,x+1.84,rise+.93,endZ-.99,.031,'stairRail');
  }
  function decorateRoom(room,index){
    const {x,z,w,d}=fitRoom(room.poly);
    if(w<=0 || d<=0)return;
    const roomLights=[fixture(x,z)];
    roomLights[0].room=room.id;
    roomLights[0].added=room.secret===true;
    if(room.door){
      const [dx,dz]=room.door,[ox,oz]=directions[room.side];
      const sx=dx+ox*.12-oz*.85,sz=dz+oz*.12+ox*.85;
      const direction=Math.atan2(ox,oz);
      box(sx-ox*.034,1.16,sz-oz*.034,.102,.116,.032,'white',direction);
      box(sx-ox*.014,1.16,sz-oz*.014,.074,.086,.009,'trim',direction);
      box(sx-ox*.008,1.16,sz-oz*.008,.069,.081,.013,'white',direction);
      box(sx,1.135,sz,.024,.004,.004,'green',direction);
      point('switch','Переключить свет',sx,1.16,sz,()=>{
        const enabled=!roomLights[0].enabled;
        for(const lamp of roomLights)setLamp(lamp,enabled);
      });
      if(campaignProps[room.id])buildCampaignProp(room,dx,dz,ox,oz);
      if(room.id==='313'){
        buildCampaignProp(room,dx+oz*4.85,dz-ox*4.85,ox,oz,['drainFeed','Переключить внешний разъём','ВНЕШНЯЯ ЛИНИЯ']);
        buildCampaignProp(room,dx-oz*3.15,dz+ox*3.15,ox,oz,['drainLoop','Переключить размыкатель повтора','ВНУТРЕННИЙ ПОВТОР']);
      }
    }
    if(room.kind==='service' && !names[room.id]){
      if(w>1.85 && d>1.85){
        const cx=x+w*.23,cz=z+d*.25;
        box(cx,1,cz,.69,2,.4,'plastic');bounds(cx,cz,.69,.40);
        for(let i=0;i<5;i++)box(cx,1.80-i*.04,cz-.206,.49,.015,.013,'frame');
        box(cx+.24,1.05,cz-.218,.055,.14,.026,'metal');
      }
      furnishService({box,rod,x,z,w,d,room:room.id,floor:currentFloor,index});
      return;
    }
    const [ox,oz]=directions[room.side||'N'], nx=-ox,nz=-oz, angle=Math.atan2(nx,nz);
    const sw=Math.min(1.16,(nx?d:w)/8),sd=Math.min(1.18,(nx?w:d)/6.45);
    const local=(u,v)=>({x:x+nz*u*sw+nx*v*sd,z:z-nx*u*sw+nz*v*sd});
    const furniturePoint=(type,label,u,y,v,act)=>{
      const p=local(u,v),target=point(type,label,p.x,y,p.z,act);
      return new Proxy(target,{set(t,k,value){
        if(k==='hideView'){const h=local(value.x,value.z);value={...h,y:value.y};}
        t[k]=value;return true;
      }});
    };
    const rotated=(u,y,v,w,h,d,k)=>{const p=local(u,v);box(p.x,y,p.z,w*sw,h,d*sd,k,angle);};
    roomX=x;roomZ=z;furnitureRoom=room.id;
    furnish({
      room:room.label||room.id,floor:currentFloor,x:0,z:0,side:1,index,
      box:rotated,point:furniturePoint,
      chair:(u,v,face,order)=>{const p=local(u,v);chair(p.x,p.z,face,order,angle,sw,sd);},
      bounds:(u,v,w,d)=>{const p=local(u,v);return bounds(p.x,p.z,w*sw,d*sd,false,angle);},
      rod:(u,y,v,u2,y2,v2,r,k)=>{const a=local(u,v),b=local(u2,v2);rod(a.x,y,a.z,b.x,y2,b.z,r*Math.min(sw,sd),k);},
      shade:(u,v,w,d)=>{const p=local(u,v);shade(p.x,p.z,nx?d*sd:w*sw,nx?w*sw:d*sd);},
      movable:(u,y,v,parts,travel,a,persist)=>{const p=local(u,v);return movable(p.x,y,p.z,parts.map(([px,py,pz,w,h,d,key])=>[px*sw,py,pz*sd,w*sw,h,d*sd,key]),travel*sd,a,angle,persist);}
    });
    furnishExtras({room:room.id,box:rotated,point:furniturePoint});
    if(['306','409','510'].includes(room.id)){
      const addPart=(node,u,y,v,w,h,d,key)=>{
        const mesh=new THREE.Mesh(cube,m[key]);mesh.position.set(u,y,v);mesh.scale.set(w,h,d);
        mesh.castShadow=mesh.receiveShadow=true;node.add(mesh);
      };
      const makeGroup=(u,y,v)=>{
        const p=local(u,v),node=new THREE.Group();node.position.set(p.x,y,p.z);
        node.rotation.y=angle;node.scale.set(sw,1,sd);group.add(node);return node;
      };
      const take=(node)=>{
        const state={open:false,amount:0,apply(v){node.visible=v<.5;}};
        props.push(state);return ()=>{state.open=true;};
      };
      if(room.id==='306'){
        const key=makeGroup(-2.39,.79,.53);
        // A numbered red rubber tag hangs from the brass key ring.
        addPart(key,0,.022,0,.22,.034,.14,'binderWine');
        const ring=new THREE.Mesh(new THREE.TorusGeometry(.053,.009,6,16),m.metal);
        ring.rotation.x=Math.PI/2;ring.position.set(.13,.027,0);key.add(ring);
        addPart(key,.226,.025,0,.13,.017,.024,'metal');
        for(const u of [.25,.278])addPart(key,u,.025,.02,.014,.017,.032,'metal');
        const num=plaque(key,'301',0,.041,0,0,.14,.075);
        num.rotation.x=-Math.PI/2;
        furniturePoint('drawerKey','Взять ключ с биркой «301»',-2.39,.83,.53,take(key));
      }else if(room.id==='510'){
        const reader=makeGroup(-.94,.777,.59);
        addPart(reader,0,.045,0,.36,.09,.24,'frame');
        addPart(reader,0,.094,-.01,.22,.008,.035,'black');
        addPart(reader,.135,.097,-.075,.026,.008,.024,'green');
        const card=makeGroup(-.94,.87,.58);
        addPart(card,0,.09,0,.17,.19,.012,'white');
        addPart(card,0,.145,-.009,.16,.034,.005,'binderBlue');
        plaque(card,'ID  500',0,.077,-.009,Math.PI,.15,.053);
        furniturePoint('login','Извлечь карточку оператора',-.94,1.01,.58,take(card));
      }else{
        const stand=makeGroup(2.55,0,-1.69);
        for(const u of [-.57,.57]){addPart(stand,u,.76,0,.053,1.52,.053,'metal');addPart(stand,u,.038,0,.16,.06,.65,'frame');}
        addPart(stand,0,1.40,0,1.44,.95,.07,'metal');
        const c=document.createElement('canvas');c.width=640;c.height=396;
        const ctx=c.getContext('2d');ctx.fillStyle='#ded9bd';ctx.fillRect(0,0,640,396);
        ctx.fillStyle='#883c33';ctx.fillRect(0,0,640,69);ctx.fillStyle='#f8efd9';ctx.font='bold 34px Arial';ctx.fillText('АВАРИЙНОЕ ПИТАНИЕ',26,48);
        ctx.strokeStyle='#435454';ctx.fillStyle='#283631';ctx.lineWidth=4;ctx.font='24px monospace';
        for(let i=0;i<3;i++){
          const x=83+181*i;ctx.strokeRect(x,124,112,54);ctx.fillText(['СЕТЬ','АВР','Щ-401'][i],x+13,159);
          ctx.beginPath();ctx.moveTo(x+52,180);ctx.lineTo(x+52,258);ctx.lineTo(500,258);ctx.stroke();
        }
        ctx.fillStyle='#883c33';ctx.fillText('ЛИНИЯ 04   /   РЕЗЕРВ',80,329);
        const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
        const sheet=new THREE.Mesh(new THREE.PlaneGeometry(1.37,.86),new THREE.MeshStandardMaterial({map,roughness:.83}));
        sheet.position.set(0,1.4,-.038);sheet.rotation.y=Math.PI;stand.add(sheet);
        furniturePoint('diagram','Снять копию схемы аварийной линии',2.55,1.40,-1.81);
      }
    }
    if(room.id==='505'){
      const from=local(3.20,-2.62),at=local(-1.5,.9);
      menuView={from:{...from,y:base+1.73},at:{...at,y:base+1.24}};
    }
    // Populate secondary bays in the long rooms and around the curved facade.
    // Reserve circulation at doors and the principal cluster containing story items.
    const b=extent(room.poly);
    const [doorX,doorZ]=room.door;
    let bay=0;
    for(let cx=b.x0+2.35;cx<b.x1-1.8;cx+=4.65)for(let cz=b.z0+2.1;cz<b.z1-1.8;cz+=4.25){
      if(Math.abs(cx-x)<w/2+2 && Math.abs(cz-z)<d/2+1.9)continue;
      if(Math.hypot(cx-doorX,cz-doorZ)<3.15)continue;
      if(![-1.85,0,1.85].every(a=>[-1.75,0,1.75].every(b=>inside(room.poly,cx+a,cz+b))))continue;
      roomX=cx;roomZ=cz;
      furnish({box,bounds,rod,shade,chair,room:room.id,floor:currentFloor,x:cx,z:cz,side:bay%2?-1:1,index:bay,satellite:true});
      roomX=null;
      if(bay++%2===0){
        furnitureRoom=null;
        const lamp=fixture(cx,cz);
        furnitureRoom=room.id;
        lamp.room=room.id;
        roomLights.push(lamp);
      }
    }
    roomX=null;furnitureRoom=null;
  }
  function buildCampaignProp(room,dx,dz,ox,oz,configuration=campaignProps[room.id]){
    const [type,label,caption,device]=configuration;
    const side=inside(room.poly,dx-ox*.18+oz*1.22,dz-oz*.18-ox*1.22)?1:-1;
    const x=dx-ox*.17+oz*1.22*side,z=dz-oz*.17-ox*1.22*side;
    const angle=Math.atan2(-ox,-oz);
    const part=(u,y,v,w,h,d,key,lamp)=>box(x-oz*u-ox*v,y,z+ox*u-oz*v,w,h,d,key,angle,lamp);
    const labelAt=(text,u,y,v,w,h,dark)=>plaque(group,text,x-oz*u-ox*v,y,z+ox*u-oz*v,angle,w,h,dark);
    const panel=type==='mirrorGate' || type==='secretMemo';
    let lever;
    if(device==='optical'){
      part(0,1.42,0,.49,.59,.19,'metal');
      part(0,1.42,.101,.455,.55,.033,'frame');
      labelAt(caption,0,1.61,.12,.397,.077,true);
      labelAt('БЕЗ ФОНАРЯ',0,1.207,.12,.34,.062,false);
      for(const [front,radius,key] of [[.14,.144,'metal'],[.157,.123,'black'],[.168,.069,'night']]){
        rod(x-ox*.118,1.39,z-oz*.118,x-ox*front,1.39,z-oz*front,radius,key);
      }
      transform.rotation.set(0,angle,0);
      transform.position.set(x-ox*.159,1.39,z-oz*.159);
      transform.scale.setScalar(1);
      push(opticalRing,'signal');
    }else if(device==='diagram'){
      part(0,1.43,0,.69,.66,.17,'frame');
      part(0,1.43,.09,.65,.62,.019,'white');
      labelAt(caption,0,1.676,.101,.5,.078,true);
      labelAt('418   →   417',0,1.188,.101,.36,.069,false);
      for(const i of [-1,0,1]){
        part(.134*i,1.43,.102,.005,.28,.004,'trim');
        part(0,1.43+.134*i,.102,.28,.005,.004,'trim');
        for(const j of [-1,0,1]){
          part(.134*i,1.43+.134*j,.108,.073,.073,.009,'frame');
          part(.134*i,1.43+.134*j,.115,.056,.056,.007,i && j?'white':'binderWine');
        }
      }
    }else if(device==='grid'){
      part(0,1.43,0,.58,.67,.19,'metal');
      part(0,1.43,.101,.54,.63,.03,'frame');
      labelAt(caption,0,1.664,.118,.43,.075,true);
      for(let i=0;i<9;i++){
        const u=(i%3-1)*.142,h=1.38+(1-Math.floor(i/3))*.142;
        const lamp={tubes:[],output:-1};
        gridLights.push(lamp);
        part(u,h,.125,.12,.12,.023,'black');
        part(u,h,.142,.085,.085,.023,'lit',lamp);
      }
    }else if(device==='lever'){
      part(0,1.43,0,.43,.62,.18,'metal');
      part(0,1.4,.102,.31,.41,.035,'black');
      labelAt(caption,0,1.664,.093,.37,.075,true);
      for(const u of [-.123,.123])part(u,1.4,.14,.037,.27,.078,'frame');
      const handle=new THREE.Group();
      handle.position.set(x-ox*.16,1.4,z-oz*.16);
      handle.rotation.order='YXZ';
      handle.rotation.y=angle;
      for(const [offset,w,h,d,key] of [[.087,.052,.045,.18,'metal'],[.18,.21,.057,.062,'red']]){
        const piece=new THREE.Mesh(cube,m[key]);
        piece.position.z=offset;
        piece.scale.set(w,h,d);
        handle.add(piece);
      }
      group.add(handle);
      lever={open:false,amount:0,apply(v){handle.rotation.x=(v-.5)*2.1;}};
      transientProps.push(lever);
    }else if(device==='echo' || type==='nightPhone' || type==='silentPhone'){
      part(0,1.42,0,.46,.54,.2,'plastic');
      part(.06,1.43,.107,.29,.45,.025,'white');
      const dropped=type==='silentPhone';
      const receiver=dropped ? .83 : 1.43;
      part(-.13,receiver,.13,.06,.33,.06,'frame');
      for(const y of [receiver-.11,receiver+.11])part(-.13,y,.16,.12,.10,.079,'black');
      if(dropped){
        const cord=(u,h,v,u2,h2,v2)=>rod(x-oz*u-ox*v,h,z+ox*u-oz*v,x-oz*u2-ox*v2,h2,z+ox*u2-oz*v2,.007,'black');
        cord(-.13,receiver+.15,.13,-.108,1.07,.116);
        cord(-.108,1.07,.116,-.053,1.18,.076);
      }
      for(let i=0;i<5;i++)part(.04,1.47-i*.019,.126,.118,.008,.012,'frame');
      for(const u of [-.018,.055,.128])part(u,1.284,.135,.041,.039,.025,'frame');
      part(.142,1.505,.134,.022,.021,.014,'green');
      labelAt(caption,.06,1.605,.125,.25,.056,false);
    }else if(device==='clock'){
      part(0,1.46,0,.61,.41,.19,'metal');
      part(0,1.49,.104,.53,.23,.035,'black');
      labelAt('--:--',0,1.5,.128,.33,.16,true);
      for(const u of [-.195,0,.195])part(u,1.323,.121,.055,.039,.029,'frame');
      labelAt(caption,0,1.276,.106,.32,.045,false);
    }else if(device==='memory'){
      part(0,1.44,.015,.62,.49,.21,'frame');
      part(0,1.49,.126,.51,.288,.032,'plastic');
      part(0,1.491,.146,.414,.216,.018,'black');
      labelAt(caption,0,1.491,.158,.39,.09,true);
      part(0,1.257,.13,.56,.11,.08,'metal');
      labelAt('○    △    □',-.045,1.257,.174,.37,.076,false);
      part(.204,1.257,.177,.034,.024,.02,'red');
    }else if(device==='callSheet' || device==='register'){
      const register=device==='register';
      part(0,1.39,0,.54,.56,.11,register?'metal':'wood');
      part(0,1.40,.061,.46,.49,.014,'white');
      for(let i=0;i<6;i++){
        const y=1.43-i*.043;
        part(-.087,y,.074,.174,.007,.008,'trim');
        part(.108,y,.074,i%3===0?.080:.113,.007,.008,i===4?'binderWine':'trim');
      }
      part(0,1.665,.063,.20,.076,.031,'metal');
      if(register)part(0,1.147,.099,.51,.048,.095,'frame');
      plaque(group,caption,x-ox*.085,1.55,z-oz*.085,angle,.42,.092,false);
    }else if(device==='meter' || device==='release'){
      const release=device==='release';
      part(0,1.41,0,.62,.48,.16,'metal');
      part(0,1.40,.091,.54,.34,.031,'frame');
      for(const u of [-.205,.205])part(u,1.285,.12,.029,.029,.022,'metal');
      if(release){
        part(0,1.353,.117,.37,.075,.025,'black');
        part(-.11,1.353,.133,.067,.046,.023,'red');
        part(.10,1.353,.133,.080,.045,.023,'green');
      }else{
        part(0,1.365,.122,.42,.105,.031,'black');
        for(let i=0;i<8;i++)part(.043*(i-3.5),1.371,.144,.012,.036,.008,i>4?'plastic':'green');
      }
      plaque(group,caption,x-ox*.117,1.51,z-oz*.117,angle,.46,.091,true);
    }else{
      part(0,1.41,0,.54,panel?.66:.43,.16,'frame');
      part(0,1.44,.088,.46,panel?.58:.27,.035,panel?'metal':'black');
      part(-.17,1.26,.105,.055,.022,.015,'green');
      part(.16,1.26,.105,.035,.022,.017,'red');
      for(let i=0;i<4;i++)part(.075*(i-1.5),1.26,.11,.029,.019,.017,'plastic');
      plaque(group,caption,x-ox*.115,1.48,z-oz*.115,angle,.39,.105,true);
    }
    const t=point(type,label,x-ox*.14,1.41,z-oz*.14);
    t.room=room.id;t.campaignOnly=true;
    if(['echo','clock','memory'].includes(device))t.sideMission=true;
    if(panel || lever){
      const shutter=lever ? ()=>{lever.open=true;} :
        movable(x,1.45,z,[[0,0,.12,.47,.29,.042,'metal'],[.15,0,.148,.048,.095,.023,'frame']],.22,.28,angle,false);
      t.hasShutter=true;
      t.activate=()=>{if(!t.open){t.open=true;shutter();}};
    }
    if(['preflight','lineCut','mirrorGate','incidentTape','drain'].includes(type)){
      const art=new THREE.Group();
      art.position.set(x-ox*.09-oz*.67*side,2.14,z-oz*.09+ox*.67*side);
      art.rotation.y=angle;
      const back=new THREE.Mesh(cube,m.frame);back.scale.set(.5,.32,.034);art.add(back);
      plaque(art,'ПЛАН  •  '+currentFloor,0,0,.019,0,.46,.28);
      group.add(art);
      const state={open:false,amount:0,apply(v){
        art.rotation.z=-v*1.57;art.position.y=2.14-v*.17;
        art.visible=type!=='incidentTape' && type!=='preflight' || v<.88;
      }};
      transientProps.push(state);
      scenery.push({x,z,floor:currentFloor,shift(){state.open=!state.open;}});
    }
  }
  function liftTo(player,floor){
    const lift=floors[floor]?.lift;
    if(!lift)return {...player};
    const [nx,nz]=directions[lift.side||'S'];
    return {x:lift.x+nx*.86,y:(floor-3)*H,z:lift.z+nz*.86,yaw:Math.atan2(-nx,-nz)};
  }
  function buildLift(lift){
    const [nx,nz]=directions[lift.side||'S'],angle=Math.atan2(nx,nz);
    const part=(u,y,v,w,h,d,key)=>box(lift.x+nz*u+nx*v,y,lift.z-nx*u+nz*v,w,h,d,key,angle);
    part(0,1.17,.078,1.68,2.34,.12,'frame');
    for(const u of [-.38,.38])part(u,1.14,.153,.748,2.24,.058,'metal');
    part(.98,1.25,.148,.19,.35,.095,'frame');part(.98,1.29,.21,.08,.08,.03,'green');
    mountedPlaque('ЛИФТ  '+currentFloor,lift.x+nx*.07,2.51,lift.z+nz*.07,angle,.86,.20,true);
    point('lift','Вызвать лифт',lift.x+nx*.23,1.34,lift.z+nz*.23);
  }
  function buildExit(exit){
    const {x,z,side}=exit, [nx,nz]=directions[side], angle=Math.atan2(nx,nz);
    const part=(u,y,v,w,h,d,key)=>box(x+nz*u+nx*v,y,z-nx*u+nz*v,w,h,d,key,angle);
    part(0,1.095,.079,1.32,2.19,.105,'frame');
    part(0,1.032,.137,1.15,2.054,.036,'exitSteel');
    for(const u of [-.61,.61])part(u,1.092,.153,.046,2.18,.076,'exitSteel');
    part(0,2.164,.153,1.262,.055,.076,'exitSteel');
    part(0,.154,.162,1.106,.215,.014,'metal');
    for(const u of [-.451,.451])part(u,1.014,.175,.102,.127,.065,'frame');
    part(0,1.014,.221,.987,.049,.039,'metal');
    for(const y of [.35,1.77])part(-.552,y,.17,.053,.134,.043,'metal');
    part(.86,1.24,.104,.153,.26,.073,'frame');
    part(.86,1.288,.145,.086,.022,.013,'red');
    mountedPlaque('ВЫХОД',x+nx*.07,2.36,z+nz*.07,angle,.81,.19,'exit');
    point('exit','Проверить выход',x+nx*.19,1.18,z+nz*.19);
  }
  for(let f=3;f<=5;f++){
    currentFloor=f;base=(f-3)*H;group=new THREE.Group();group.position.y=base;
    group.updateMatrix();group.matrixAutoUpdate=false;
    scene.add(group);floorGroups.push(group);
    const layout=floors[f];shell(layout);
    for(const [hallIndex,hall] of layout.halls.entries()){
      slab(hall,-.005,f===5?'tile':'vinyl');slab(hall,3.12,'ceiling');
      const b=extent(hall), dx=b.x1-b.x0,dz=b.z1-b.z0,n=Math.max(1,Math.ceil(Math.max(dx,dz)/5));
      for(let i=0;i<n;i++){
        const x=b.x0+dx*(dx>dz?(i+.5)/n:.5),z=b.z0+dz*(dz>=dx?(i+.5)/n:.5);
        if(inside(hall,x,z)){
          const lamp=fixture(x,z,true);
          const circuit=(i+hallIndex+f)%5;
          lamp.failed=n>2 && (circuit===1 || circuit===2);
          lamp.unstable=!lamp.failed && circuit===3;
          if(n>=4 && i%3===2 && i<n-1){
            airVent(x+(dx>dz?dx/(2*n):0),z+(dx>dz?0:dz/(2*n)));
          }
          if(n>=3 && i%3===0){
            const offset=Math.min(.99,Math.max(dx,dz)/n*.36);
            emergency(x+(dx>dz?offset:0),3.02,z+(dx>dz?0:offset),dx>dz?0:Math.PI/2);
          }
        }
      }
    }
    for(const [index,room] of layout.rooms.entries()){
      slab(room.poly,0,f===5&&room.id==='505'?'tile':'vinyl');slab(room.poly,3.12,'ceiling');
      if(room.door)buildDoor(room);
      for(const entrance of room.extraDoors||[])buildDoor({...room,...entrance,secondaryEntrance:true});
      decorateRoom(room,index);
    }
    for(const stair of layout.stairs){
      buildStair(stair);
      emergency(stair.x+1.87,2.73,stair.z+.36,Math.PI/2,true);
      if(f<5)emergency(stair.x,3.98,stair.z-8.99,0,true);
    }
    corridorDetails();
    landmarks.push(addLandmarks({floor:f,box,rod,group}));
    buildLift(layout.lift);
    for(const area of layout.areas||[]){
      const b=extent(area.poly),cx=(b.x0+b.x1)/2,cz=(b.z0+b.z1)/2;
      for(const u of [-.54,.54])rod(cx+u,2.77,cz,cx+u,3.125,cz,.013,'metal');
      box(cx,2.64,cz,1.4,.28,.05,'frame');
      for(const s of [-1,1])plaque(group,area.label+'  ·  ЛИФТ',cx,2.64,cz+s*.029,s<0?Math.PI:0,1.34,.235,true);
    }
    if(f===3){
      const diversion=new THREE.Group();
      const barrier=new THREE.Mesh(cube,m.plaster);
      barrier.position.set(34.56,1.55,40.75);barrier.scale.set(.18,3.10,2.52);
      barrier.castShadow=true;barrier.receiveShadow=true;diversion.add(barrier);
      for(const side of [-1,1])plaque(diversion,'ПРОХОД ПЕРЕНЕСЁН',34.56+side*.096,1.66,40.75,side*Math.PI/2,1.4,.24,true);
      group.add(diversion);
      const collider=bounds(34.56,40.75,.18,2.52,true);
      reroute={node:diversion,collider};diversion.visible=collider.active=false;
      buildExit(layout.exit);
    }
  }
  // Keep the 85 original save indices stable; new entrances follow them.
  doors.sort((a,b)=>Number(a.secondary)-Number(b.secondary));
  lamps.sort((a,b)=>Number(a.added===true)-Number(b.added===true));
  function instanceMesh(geometry,material,instances){
    const mesh=new THREE.InstancedMesh(geometry,material,instances.length);
    mesh.matrixAutoUpdate=false;
    for(const [index,{matrix,lamp}] of instances.entries()){
      mesh.setMatrixAt(index,matrix);
      lamp?.tubes.push({mesh,index});
    }
    mesh.receiveShadow=true;mesh.castShadow=material!==m.glass && material!==m.window && material!==m.shadow;
    return mesh;
  }
  for(const {geometry,material,parent,items,detail,tubes,floor,spans} of batches.values()){
    const tubeByIndex=new Map((tubes??[]).map(({lamp,index})=>[index,lamp]));
    const instances=items.map((matrix,index)=>({matrix,lamp:tubeByIndex.get(index)}));
    const full=instanceMesh(geometry,material,instances);
    full.computeBoundingSphere();parent.add(full);
    if(spans){
      const matrices=full.instanceMatrix;
      matrices.setUsage(THREE.DynamicDrawUsage);
      furnitureBatches[floor-3].push({full,spans,source:matrices.array.slice()});
      continue;
    }
    if(detail || material.transparent || items.length<218)continue;
    const sections=new Map();
    for(const item of instances){
      const {matrix}=item;
      const {elements}=matrix;
      const key=Math.floor(elements[12]/23)+'/'+Math.floor(elements[14]/23);
      if(!sections.has(key))sections.set(key,[]);
      sections.get(key).push(item);
    }
    // Keep sparsely occupied sector edges together so they cost just one draw.
    const sparse=[];
    for(const [key,section] of sections){
      if(section.length>=18)continue;
      sparse.push(...section);sections.delete(key);
    }
    if(sparse.length)sections.set('sparse',sparse);
    if(sections.size<2)continue;
    const local=new THREE.Group();
    local.matrixAutoUpdate=false;local.visible=false;parent.add(local);
    partitionGroups[floor-3].push({full,local});
    for(const section of sections.values()){
      const mesh=instanceMesh(geometry,material,section);
      mesh.computeBoundingBox();
      mesh.boundingSphere=mesh.boundingBox.getBoundingSphere(new THREE.Sphere());
      sectorsByFloor[floor-3].push(mesh);
      local.add(mesh);
    }
  }
  batches.clear();
  const detailByFloor=[3,4,5].map(floor=>[...detailGroups.values()].filter(detail=>detail.floor===floor));
  detailGroups.clear();
  // Keep the original bounds for frustum culling. Compact GPU instance ranges
  // only when a door opens/closes or the camera enters a different room.
  function showFurniture(index,room){
    const next=new Set([room]);
    if(room==='506-annex')next.add('506');
    for(const door of doors){
      if(door.floor===index+3 && (door.open || door.angle>.002 || glazedDoors.has(door.room))){
        next.add(door.target.room);
      }
    }
    const last=roomVisibility[index];
    if(next.size===last.size && [...next].every(id=>last.has(id)))return;
    roomVisibility[index]=next;
    for(const {full,spans,source} of furnitureBatches[index]){
      full.count=0;
      for(const {room,start,count} of spans){
        if(!next.has(room))continue;
        full.instanceMatrix.array.set(source.subarray(start*16,(start+count)*16),full.count*16);
        full.count+=count;
      }
      full.visible=full.count>0;
      full.instanceMatrix.needsUpdate=true;
    }
  }
  const lampsByFloor=[3,4,5].map(floor=>lamps.filter(lamp=>lamp.floor===floor));
  const emergencyByFloor=[3,4,5].map(floor=>emergencyLights.filter(lamp=>lamp.floor===floor));
  const contact=floorContact(scene);
  const indirectLight=createIndirectLight(m,floors,lamps,emergencyLights,inside,H,panes,obstacles,contact.contacts);
  const hemi=new THREE.HemisphereLight(0xc0cddb,0x584b42,.22);scene.add(hemi);
  const lights=Array.from({length:5},()=>{
    const light=new THREE.PointLight(0xd8dec7,0,12,2);scene.add(light);return light;
  });
  // Split the nearest working fixture into soft fill and a shadowed downlight.
  const downlight=new THREE.SpotLight(0xffffff,0,9,1.14,.42,2);
  downlight.castShadow=true;
  downlight.shadow.mapSize.set(1024,1024);
  downlight.shadow.camera.near=.12;
  downlight.shadow.bias=-.00022;
  downlight.shadow.normalBias=.018;
  downlight.visible=false;
  scene.add(downlight,downlight.target);
  let shadowSource=null;
  function ground(x,z,y){
    const floor=floorAt(y);
    for(const s of floors[floor].stairs){
      const u=x-s.x, v=s.z-.86-z;
      if(Math.abs(u)>2 || v<0 || v>8.22)continue;
      if(Math.abs(u)<R && v<7 && v>.02)return null;
      const progress=Math.min(v/7,1),offset=H/2*(u<0?progress:2-progress);
      const lower=THREE.MathUtils.clamp(Math.round((y-offset)/H),0,1);
      return lower*H+offset;
    }
    const cells=walk[floor-3].get(x,z);
    if(cells.some(p=>inside(p,x,z)))return (floor-3)*H;
    return null;
  }
  function allowed(x,z,y,onDoorOpened){
    const h=ground(x,z,y);
    if(h===null || Math.abs(h-y)>.28)return null;
    for(const r of collision[floorAt(h)-3].get(x,z)){
      const dx=x-r.x,dz=z-r.z;
      if(r.active && Math.abs(r.c*dx-r.s*dz)<r.w/2+R && Math.abs(r.s*dx+r.c*dz)<r.d/2+R){
        if(onDoorOpened && r.door && !r.door.open && r.door.floor===floorAt(y)){
          r.target.activate();
          onDoorOpened(r.target);
        }
        return null;
      }
    }
    return h;
  }
  function move(x,z,y,dx,dz,onDoorOpened){
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.14));
    for(let i=0;i<steps;i++){
      const nx=x+dx/steps,nz=z+dz/steps;
      let h=allowed(nx,z,y,onDoorOpened); if(h!==null){x=nx;y=h;}
      h=allowed(x,nz,y,onDoorOpened);if(h!==null){z=nz;y=h;}
    }
    return {x,y,z};
  }
  function canStand(p){
    return p!=null && [p.x,p.y,p.z].every(Number.isFinite) && allowed(p.x,p.z,p.y)!==null;
  }
  function visibleTarget(p,t){
    if(floorAt(p.y)!==t.floor)return false;
    for(const r of obstacles[t.floor-3]){
      if(!r.structural || !r.active || r.target===t)continue;
      let near=0,far=.998;
      const ax=p.x-r.x,az=p.z-r.z,bx=t.x-r.x,bz=t.z-r.z;
      for(const [a,b,c,half] of [[r.c*ax-r.s*az,r.c*bx-r.s*bz,0,r.w/2],[r.s*ax+r.c*az,r.s*bx+r.c*bz,0,r.d/2]]){
        const delta=b-a;
        if(Math.abs(delta)<.00001){if(Math.abs(a-c)>half){far=-1;break;}}
        else{
          const v=(c-half-a)/delta,w=(c+half-a)/delta;
          near=Math.max(near,Math.min(v,w));far=Math.min(far,Math.max(v,w));
        }
      }
      if(near<=far)return false;
    }
    return true;
  }
  function roomAt(p){
    return floors[floorAt(p.y)].rooms.find(room=>inside(room.poly,p.x,p.z))?.id;
  }
  function inRefuge(p){return Boolean(campaignPhase?.refuge && floorAt(p.y)===3 && roomAt(p)==='318');}
  function observerDoor(player){
    return doors.filter(d=>d.floor===floorAt(player.y) && d.angle>1.17 && !d.target.campaignOnly).flatMap(d=>{
      const {normal}=d.target, dx=d.x-player.x, dz=d.z-player.z, distance=Math.hypot(dx,dz);
      if(distance<3.6 || distance>15 || dx*normal.x+dz*normal.z<0 ||
        (-Math.sin(player.yaw)*dx-Math.cos(player.yaw)*dz)/distance<.28)return [];
      const point={x:d.x+normal.x*.84,y:(d.floor-3)*H,z:d.z+normal.z*.84,floor:d.floor,normal};
      return visibleTarget(player,point)?[point]:[];
    });
  }
  function setCampaignPhase(phase){
    if(Boolean(phase?.afterBlackout)!==Boolean(campaignPhase?.afterBlackout)){
      m.replay.emissiveIntensity=phase?.afterBlackout ? .78 : 0;
      for(const set of landmarks)set.blackout(Boolean(phase?.afterBlackout));
    }
    const mask=phase?.gridMask & 511;
    if(mask!==gridMask){
      for(const [i,lamp] of gridLights.entries())showTube(lamp,(mask>>i)&1);
      gridMask=mask;
    }
    if(Boolean(phase?.scanning)!==Boolean(campaignPhase?.scanning))
      m.signal.emissive.setHex(phase?.scanning?0xff2411:0x28ff86);
    if(campaignPhase?.revealed!==phase?.revealed){
      const door=doors.find(d=>d.target.room==='321' && d.floor===3);
      if(door){
        door.unmarked=Boolean(phase && !phase.revealed);
        door.target.label=door.doorLabel();
      }
    }
    if(campaignPhase?.reserve!==phase?.reserve || campaignPhase?.inspection!==phase?.inspection)lightingDue=0;
    campaignPhase=phase;
    if(!phase?.altered)reroute.node.visible=reroute.collider.active=false;
  }
  function stairRoute(from,to,index=0){
    const path=[];
    for(let f=Math.min(from,to);f<Math.max(from,to);f++){
      const y=(f-3)*H,s=floors[f].stairs[index];
      for(const [u,h,v] of [[-1,0,0],[-1,H/2,-8.46],[1,H/2,-8.46],[1,H,0]])
        path.push({x:s.x+u,y:y+h,z:s.z+v});
    }
    return from<to?path:path.reverse();
  }
  function update(dt,player,power,quality,protectPlayers,impact=0){
    time+=dt; disturbance=Math.max(0,disturbance-dt);
    const p=player?.position||player||{x:0,y:0,z:0};
    const y=p.y||0, floor=floorAt(y);
    const room=roomAt(p), inOffice=Boolean(room);
    contact.update(p);
    const integrated=quality==='integrated';
    const detailDistance=integrated?5.4:quality==='low'?8:quality==='high'?21:13;
    const nearStair=floors[floor].stairs.some(s=>Math.abs(p.x-s.x)<(integrated?3.7:6) &&
      Math.abs(p.z-s.z+4)<(integrated?6.45:9));
    let activeFloors=0;
    for(let i=0;i<3;i++){
      const visible=i===floor-3 || (nearStair && Math.abs(i*H-y)<H+1);
      floorGroups[i].visible=visible;
      if(!visible)continue;
      activeFloors|=1<<i;
      showFurniture(i,i===floor-3?room:null);
      for(const detail of detailByFloor[i]){
        const range=detailDistance+(integrated && detail.node.visible ? .65 : 0);
        detail.node.visible=roomVisibility[i].has(detail.room) && (detail.x-p.x)**2+(detail.z-p.z)**2<range*range;
      }
      for(const {full,local} of partitionGroups[i]){
        full.visible=!integrated;local.visible=integrated;
      }
      if(!integrated)continue;
      for(const mesh of sectorsByFloor[i]){
        const {min,max}=mesh.boundingBox;
        const dx=Math.max(min.x-p.x,p.x-max.x,0), dz=Math.max(min.z-p.z,p.z-max.z,0);
        mesh.visible=dx*dx+dz*dz<44*44;
      }
    }
    const occupants=protectPlayers??[p];
    if(campaignPhase?.altered && !reroute.collider.active &&
      !occupants.some(player=>floorAt(player.y)===3 && Math.abs(player.x-34.56)<.45 && Math.abs(player.z-40.75)<1.55)){
      reroute.node.visible=reroute.collider.active=true;
    }
    for(const d of doors){
      if(floorGroups[d.floor-3].visible){
        const distance=(d.x-p.x)**2+(d.z-p.z)**2;
        d.anchor.visible=!integrated || distance<34*34;
        for(const piece of d.fittings)piece.visible=distance<(integrated?8*8:15*15);
        for(const label of d.labels)label.visible=!d.unmarked && (!integrated || distance<14*14);
      }
      // Do not crush the player when a closing leaf crosses the doorway.
      if(!d.open && d.angle>.9 && occupants.some(occupant=>{
        const dx=occupant.x-d.x,dz=occupant.z-d.z,n=d.target.normal;
        return floorAt(occupant.y)===d.floor && Math.abs(n.z*dx-n.x*dz)<.83 && Math.abs(n.x*dx+n.z*dz)<.43;
      })){
        d.open=true;d.target.label=d.doorLabel();
      }
      const target=d.open?1.53:0;
      if(d.angle!==target){
        d.angle=settle(d.angle,target,dt);
        d.pivot.rotation.y=-d.side*d.angle;
        d.collider.active=d.angle<1.01;
      }
    }
    for(const list of [props,transientProps])for(const obj of list){
      const target=Number(obj.open);
      if(obj.amount!==target){
        obj.amount=settle(obj.amount,target,dt);
        obj.apply(obj.amount);
      }
    }
    const inspection=campaignPhase?.inspection===true;
    const locallyPowered=(inspection && room==='403') || power && (!campaignPhase?.reserve || !room || reserveRooms.has(room));
    // The integrated preset omits the environment probe, so retain a little more diffuse fill.
    const fill=integrated ? (locallyPowered ? inOffice?.47:.23 : .088) : (locallyPowered ? inOffice?.39:.18 : .078);
    hemi.intensity=THREE.MathUtils.damp(hemi.intensity,fill,6,dt);
    scene.environmentIntensity=THREE.MathUtils.damp(scene.environmentIntensity,power?(inOffice?.23:.09):.055,6,dt);
    const contextChanged=floor!==lastLightingFloor || activeFloors!==lastLightingMask ||
      power!==lastLightingPower || quality!==lastLightingQuality;
    if(integrated && dt>0 && !contextChanged && time<lightingDue)return;
    lastLightingFloor=floor;lastLightingMask=activeFloors;
    lastLightingPower=power;lastLightingQuality=quality;lightingDue=time+1/18;
    const nearby=[];
    const addLight=(source,intensity,range)=>{
      const distance=Math.hypot(source.x-p.x,source.y-y-1.6,source.z-p.z);
      if(distance>=range)return;
      // Interior fixtures should only spill into a corridor through an opening.
      if((source.room!==room || source.floor!==floor) && !visibleTarget(p,source))intensity*=.04;
      nearby.push({source,intensity,range,distance,score:intensity/(distance*distance+3)});
    };
    for(let i=0;i<3;i++){
      if(!(activeFloors&(1<<i)))continue;
      for(const lamp of lampsByFloor[i]){
        const localTime=time+lamp.phase;
        const badContact=lamp.unstable && localTime%5.8<.45
          && Math.sin(localTime*39)+Math.sin(localTime*73)>.08;
        const surge=disturbance>0 && Math.sin(localTime*27)*Math.cos(localTime*6)>.23;
        const rewind=lamp.floor===5 && lamp.hall && lamp.z>=16 && lamp.z<=18.5 &&
          lamp.x<(campaignPhase?.rewindX ?? -Infinity)+1;
        const output=inspection && lamp.room==='403' ? 1 :
          power && !rewind && (!campaignPhase?.reserve || lamp.hall || reserveRooms.has(lamp.room)) && lamp.enabled && !lamp.failed
          ? badContact || surge ? .09 : lamp.unstable ? .81 : 1
          : 0;
        const brightness=output*(1-.89*impact);
        showTube(lamp,brightness);
        if(brightness>0)addLight(lamp,(lamp.hall?13:24)*brightness,lamp.hall?7.3:9);
      }
      for(const source of emergencyByFloor[i])addLight(source,(power?1.05:4.2)*(1-.68*impact),6.8);
    }
    indirectLight(activeFloors,power);
    m.beacon.emissiveIntensity=power?.63:3.1;
    nearby.sort((a,b)=>b.score-a.score);
    downlight.visible=quality==='high';
    downlight.intensity=0;
    let shadowEntry=null;
    if(downlight.visible){
      for(const entry of nearby.slice(0,lights.length)){
        if(entry.source.emergency || entry.source.floor!==floor || entry.intensity<2)continue;
        const score=entry.score*(entry.source===shadowSource?1.3:1);
        if(!shadowEntry || score>shadowEntry.score)shadowEntry={source:entry.source,score};
      }
    }else if(downlight.shadow.map){
      downlight.shadow.map.dispose();
      downlight.shadow.map=null;
    }
    shadowSource=shadowEntry?.source;
    lights.forEach((light,i)=>{
      const entry=nearby[i];
      // Keep the shader light count stable as fixtures move between occupied slots.
      light.visible=!integrated || i<2;
      if(!entry || ((quality==='low' || integrated) && i>=2)){light.intensity=0;return;}
      const {source,intensity,range,distance}=entry;
      light.position.set(source.x,source.y,source.z);
      light.distance=range;
      light.color.setHex(source.emergency?0xff5938:source.hall?0xc2dedc:0xe9e5d5);
      light.intensity=intensity*(1-THREE.MathUtils.smoothstep(distance,range-1.5,range));
      light.userData.haze=source.hall && !source.emergency;
      if(source===shadowSource){
        downlight.position.copy(light.position);
        downlight.target.position.set(source.x,source.y-2.7,source.z);
        downlight.color.copy(light.color);
        downlight.distance=range;
        downlight.intensity=light.intensity*.70;
        light.intensity-=downlight.intensity;
      }
    });
    downlight.shadow.autoUpdate=downlight.intensity>0;
  }
  function serialize(){return {doors:doors.map(d=>d.open),lamps:lamps.map(l=>l.enabled),props:props.map(obj=>obj.open),
    openedPanels:targets.filter(t=>t.hasShutter && t.open).map(t=>t.type)};}
  function networkState(){
    return {...serialize(),shifted:transientProps.map(obj=>obj.open)};
  }
  function sync(state,instant=false){
    if(!Array.isArray(state?.doors) || !Array.isArray(state.lamps) ||
       !Array.isArray(state.props) || !Array.isArray(state.openedPanels))return;
    if(instant)reset(state);
    else {
      for(const [i,d] of doors.entries())if(typeof state.doors[i]==='boolean' && d.open!==state.doors[i]){
        d.open=state.doors[i];d.target.label=d.doorLabel();
      }
      for(const [i,lamp] of lamps.entries())if(typeof state.lamps[i]==='boolean' && lamp.enabled!==state.lamps[i]){
        setLamp(lamp,state.lamps[i]);
      }
      for(const [i,obj] of props.entries())obj.open=state.props[i]===true;
      for(const t of targets)if(t.hasShutter && !t.open && state.openedPanels.includes(t.type))t.activate();
    }
    for(const [i,obj] of transientProps.entries())obj.open=state.shifted?.[i]===true;
  }
  function reset(saved){
    disturbance=0;
    setCampaignPhase(null);
    for(const [i,d] of doors.entries()){
      d.open=typeof saved?.doors?.[i]==='boolean'?saved.doors[i]:d.initial;
      d.angle=d.open?1.53:0;d.pivot.rotation.y=-d.side*d.angle;
      d.collider.active=!d.open;d.target.label=d.doorLabel();
    }
    for(const [i,lamp] of lamps.entries())setLamp(lamp,typeof saved?.lamps?.[i]==='boolean'?saved.lamps[i]:lamp.initial);
    for(const [i,obj] of props.entries()){obj.open=saved?.props?.[i]===true;obj.amount=Number(obj.open);obj.apply(obj.amount);}
    for(const obj of transientProps){obj.open=false;obj.amount=0;obj.apply(0);}
    for(const t of targets.filter(t=>t.hasShutter)){
      t.open=false;
      if(Array.isArray(saved?.openedPanels) && saved.openedPanels.includes(t.type))t.activate();
    }
  }
  function anomaly(kind,origin){
    disturbance=1.8;
    lightingDue=0;
    if(kind==='shift'){
      const nearby=scenery.filter(s=>floorGroups[s.floor-3].visible && (!origin ||
        Math.hypot(s.x-origin.x,s.z-origin.z)<18 && (!Number.isFinite(origin.yaw) ||
        (s.x-origin.x)*Math.sin(origin.yaw)+(s.z-origin.z)*Math.cos(origin.yaw)>1)));
      const source=nearby[Math.floor(Math.random()*nearby.length)];
      if(source){
        source.shift();
        return {x:source.x,y:(source.floor-3)*H+.9,z:source.z,floor:source.floor};
      }
      return null;
    }
    const candidates=doors.filter(d=>!d.target.campaignOnly && (kind==='door' || d.open) &&
      (origin ? d.floor===floorAt(origin.y) && Math.hypot(d.x-origin.x,d.z-origin.z)<18
              : floorGroups[d.floor-3].visible));
    if(!candidates.length)return null;
    const {target}=candidates[Math.floor(Math.random()*candidates.length)];
    target.activate();
    return target;
  }
  function campaignEvent(event,t){
    if(event==='cutLine' || event==='openMirror')anomaly('shift',t);
    if(event==='blackout' || event==='drain')anomaly();
    if(event==='serverRestart' || event==='alteredFloor' || event==='passageCleared'){
      disturbance=1.5;
      lightingDue=0;
    }
  }
  reset();
  return {spawn:{...floors[3].spawn,y:0},targets,menuView,move,canStand,update,floorAt,stairRoute,liftTo,anomaly,campaignEvent,
    reset,serialize,networkState,sync,visibleTarget,roomAt,inRefuge,observerDoor,setCampaignPhase,panes};
}
