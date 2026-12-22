import * as T from 'three';
import {stairs} from './winter-route.js';

function print(width,height,draw) {
  const panel=document.createElement('canvas');
  panel.width=width;panel.height=height;
  draw(panel.getContext('2d'),width,height);
  const texture=new T.CanvasTexture(panel);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

// Small aggregate, islands of missing oil paint and two old coats of limewash.
function finish(floor) {
  let seed=floor?77:21;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const map=print(512,512,(c,n)=>{
    c.fillStyle=floor?'#c2b9ae':'#eee8df';c.fillRect(0,0,n,n);
    for(let i=0;i<32000;i++){
      const d=rand()**3*(floor?7:2)+.55;
      c.fillStyle=rand()<.46?'#514238':'#fffefa';c.globalAlpha=.08+rand()*(floor?.62:.18);
      c.fillRect(rand()*n,rand()*n,d,d*rand());
    }
    for(let i=0;i<175;i++){
      const x=rand()*n,y=rand()*n,w=rand()**3*16;
      for(let j=0;j<20;j++){
        c.fillStyle='#3f3226';c.globalAlpha=rand()*.1;
        c.fillRect(x+rand()*w,y+rand()*w*.4,rand()*w,rand()**7*48+2);
      }
    }
    const fade=c.createLinearGradient(0,0,0,n);
    fade.addColorStop(0,'#2a231b42');fade.addColorStop(.1,'#29170c00');
    fade.addColorStop(.8,'#2c221500');fade.addColorStop(1,'#201e1a8c');
    c.globalAlpha=1;c.fillStyle=fade;c.fillRect(0,0,n,n);
  });
  return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.018,roughness:floor?.53:.82});
}

export function buildWinterStair(scene) {
  const root=new T.Group();
  scene.add(root);
  const slab=finish(true),paint=finish(false),iron=new T.MeshStandardMaterial({roughness:.48,metalness:.24});
  const lit=new T.MeshBasicMaterial(),box=new T.BoxGeometry(),tube=new T.CylinderGeometry(1,1,1,10);
  const batches=new Map(),tmp=new T.Object3D();
  const cream=0xc5c1a8,green=0x478078,base=0x29413d,black=0x272324,metal=0xa49775;
  function shape(geo,mat,c,x,y,z,w,h,d,rx=0,rz=0){
    tmp.position.set(x,y,z);tmp.rotation.set(rx,0,rz);tmp.scale.set(w,h,d);tmp.updateMatrix();
    if(!batches.has(geo))batches.set(geo,new Map());
    const set=batches.get(geo);
    if(!set.has(mat))set.set(mat,[]);
    set.get(mat).push([tmp.matrix.clone(),new T.Color(c)]);
  }
  const b=(...args)=>shape(box,...args);
  const pipe=(x,y,z,r,h,c=metal,angle=0)=>shape(tube,iron,c,x,y,z,r,h,r,angle);
  function label(parent,x,y,z,w,h,angle,lines,bg,fg,font='Arial') {
    const map=print(512,Math.round(512*h/w),(c,u,v)=>{
      if(bg){c.fillStyle=bg;c.fillRect(0,0,u,v);c.strokeStyle=fg;c.lineWidth=6;c.strokeRect(9,9,u-18,v-18);}
      c.fillStyle=fg;c.textAlign='center';c.textBaseline='middle';
      c.font='bold '+Math.min(260,Math.floor(v*.65/lines.length))+'px '+font;
      lines.forEach((s,i)=>c.fillText(s,u/2,v*(i+.54)/lines.length,u*.9));
    });
    const sign=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map,transparent:true}));
    sign.position.set(x,y,z);sign.rotation.y=angle;parent.add(sign);
  }
  const {start,turn,back,halfWidth}=stairs;
  b(slab,0x958e83,0,-.1,3.5,2.7,.2,7);
  b(paint,cream,0,2.84,3.5,2.72,.3,7);
  b(slab,0x99958c,0,-.095,8,3.5,.19,2);
  b(slab,0x9f9b8b,0,2.91,8,3.5,.18,2);
  b(slab,0x918a7f,0,1.4,12.8,3.5,.2,1.6);
  b(paint,cream,0,5.86,10.3,3.6,.24,6.65);
  for(const sign of [-1,1]) {
    const x=sign*halfWidth;
    const wall=(wx,y,z,h,d,color)=>b(paint,color,wx+sign*.08,y,z,.16,h,d);
    for(let i=0;i<3;i++){
      const z=1.17+i*2.33;
      wall(sign*1.35,.72,z,1.44,2.34,green);
      wall(sign*1.35,2.07,z,1.26,2.34,cream);
      b(iron,base,sign*1.34,.07,z,.032,.14,2.34);
      b(iron,base,sign*1.34,1.44,z,.027,.035,2.34);
    }
    wall(x,2.86,10.3,5.72,6.6,cream);
    for(const y of [0,3])wall(x-sign*.018,y+.74,8,1.48,2,green);
    wall(x-sign*.018,2.24,12.8,1.48,1.6,green);
    b(iron,base,x-sign*.03,1.57,12.8,.04,.14,1.6);
    b(paint,cream,sign*1.55,1.38,7.04,.4,2.76,.08);
    // Opposite flights. Concrete treads follow the continuous walking surface.
    const delta=sign*.15;
    for(let i=0;i<10;i++){
      const z=start+(i+.5)*(turn-start)/10;
      const y=(sign===1?0:3)+delta*(i+.5);
      const cx=sign*.88;
      b(slab,0xaca8a0,cx,y-.125,z,1.7,.25,.303);
      b(iron,0x625e51,cx,y-.01,z-.14*sign,1.71,.025,.025);
      b(iron,black,sign*.066,y+.46,z,.024,.94,.024);
      b(paint,green,x-sign*.022,y+.72,z,.045,1.52,.302);
      b(iron,base,x-sign*.04,y+.047,z,.045,.112,.3);
    }
    const tilt=-Math.atan(sign*.5);
    for(const h of [.22,.87,.954]){
      const cap=h>.9;
      b(iron,cap?0x612f16:black,sign*.066,(sign===1?.75:2.25)+h,10.5,cap?.081:.032,cap?.064:.038,3.42,tilt);
    }
    b(iron,black,sign*.066,2,12,.052,1.02,.054);
    b(paint,cream,sign*.98,1.15,.22,.46,2.3,.28);
    b(paint,green,sign*1.16,.71,.22,.38,1.42,.28);
    for(const f of [0,3]){
      b(iron,base,x-sign*.03,f+.05,8,.045,.1,2);
      // Old padded neighbour doors on the side landings.
      b(paint,0x362622,x-sign*.04,f+1.06,8,.09,2.12,1.1);
      b(paint,sign>0?0x744f3d:0x504136,x-sign*.09,f+1.02,8,.03,2.04,.98);
      for(const k of [-1,1])b(iron,metal,x-sign*.117,f+1,8+k*.42,.015,2,.014);
      b(iron,metal,x-sign*.135,f+.96,8.32,.08,.2,.068);
      label(root,x-sign*.12,f+1.62,8,.18,.1,-sign*Math.PI/2,[String(f ? 8+sign : 4+sign)],'#31261c','#ebcf8e');
    }
    for(const z of [.82,6.84,13.4]) {
      const px=z>7?1.59:1.26;
      pipe(sign*px,z>7?3.6:1.4,z,.036,z>7?4.2:2.8,0x866446);
      for(const y of [.36,1.87,2.17])pipe(sign*px,y+(z>7?1.5:0),z,.049,.072,0x3e382a);
    }
  }
  // Guard the drop above the lower flight. Under the upper flight there is
  // a locked storage door, so the two blocked approaches are easy to read.
  for(let n=0;n<11;n++)b(iron,black,.07+.157*n,3.47,9,.029,.94,.029);
  for(const h of [.18,.87])b(iron,black,.87,3+h,9,1.73,.038,.038);
  b(iron,0x612f16,.87,3.954,9,1.75,.064,.081);
  b(paint,green,-.88,1.36,9.05,1.75,2.72,.1);
  b(iron,base,-.88,1,8.98,1.13,2,.07);
  for(const x of [-1.34,-.42])b(iron,black,x,1,8.93,.038,2,.023);
  label(root,-.88,1.57,8.937,.48,.16,Math.PI,['ПОДВАЛ'],'#bfbfa4','#302c22');
  // Old glazed landing and enamelled cast-iron radiator.
  b(paint,cream,0,3.6,back+.08,3.52,4.2,.16);
  b(paint,green,0,2.24,back-.02,3.5,1.48,.06);
  b(iron,0x9b947d,0,3.57,13.51,2.14,1.79,.16);
  for(const x of [-.67,0,.67])for(const y of [3.32,4.12])
    b(lit,0x364961,x,y,13.42,.61,y<4?1.03:.45,.022);
  for(let i=-6;i<=6;i++)b(paint,0xaaa593,i*.1,1.92,13.44,.079,.55,.215);
  b(paint,cream,0,2.68,13.39,2.28,.07,.39);
  label(root,-1.7,3.05,12.82,.85,.39,Math.PI/2,['↓ ВЫХОД'],null,'#242f26');
  label(root,1.7,3.16,12.75,.65,.38,-Math.PI/2,['1 ЭТ. →'],null,'#162a20');
  // Lighting, conduit runs, mail slots and notices in the vestibule.
  const lamps=[];
  for(const [y,z] of [[5.37,8.23],[4.92,12.72],[2.5,5.32],[2.5,1.12]]) {
    pipe(0,y+.045,z,.215,.082,black);
    shape(tube,lit,0xffdb94,0,y-.023,z,.173,.084,.173);
    for(const x of [-.15,-.075,0,.075,.15])b(iron,black,x,y-.067,z,.011,.014,.24);
    const lamp=new T.PointLight(y>4?0xffbe79:0xe9daa9,y>4?7.4:5,5.2,2);
    lamp.position.set(0,y-.18,z);root.add(lamp);lamps.push(lamp);
  }
  for(const x of [-.18,0,.18]){
    pipe(x,2.65,4.47,.014,8.92,0x655f46,Math.PI/2);
    pipe(x,5.66,10.28,.014,6.53,0x655f46,Math.PI/2);
  }
  for(let i=0;i<12;i++){
    const y=1+Math.floor(i/4)*.26,z=3+i%4*.49;
    b(iron,0x303935,1.293,y,z,.111,.259,.488);
    b(iron,i===8?0x526554:0x526265,1.232,y,z,.018,.246,.476);
    b(iron,black,1.22,y+.07,z,.012,.026,.29);
    b(iron,metal,1.21,y-.046,z+.17,.023,.04,.04);
    if(i===2 || i===10)b(paint,0xf5eddb,1.195,y+.03,z,.06,.09,.16,.08,.28);
  }
  label(root,-1.32,1.52,3,.75,.9,Math.PI/2,['ЖЭК № 4','УВАЖАЕМЫЕ ЖИЛЬЦЫ','28 ДЕКАБРЯ','С 8 ДО 17 ЧАСОВ','ОТКЛЮЧЕНИЕ ВОДЫ','АДМИНИСТРАЦИЯ'],'#c5b790','#352f26','Courier New');
  b(paint,cream,0,2.47,.21,2.7,.54,.32);
  b(iron,0x514638,.85,1.2,.39,.19,.27,.11);
  b(lit,0x91de83,.85,1.2,.454,.095,.08,.02);
  label(root,.89,1.48,.397,.38,.119,0,['ВЫХОД'],'#0a4926','#e4f6da');

  function door(width,height,z,y,color) {
    const side=y>0?1:-1;
    const pivot=new T.Group();root.add(pivot);pivot.position.set(-side*width*.5,y,z);
    function piece(x,h,d,w,a,l,tint) {
      const panel=new T.Mesh(box,new T.MeshStandardMaterial({color:tint,roughness:.6}));
      panel.position.set(x*side,h,d);panel.scale.set(w,a,l);panel.castShadow=true;pivot.add(panel);
    }
    piece(width/2,height/2,0,width,height,.07,color);
    for(const x of [.041,width-.041])piece(x,height/2,-.038,.052,height,.038,0x35231b);
    piece(width-.13,1.01,0,.087,.23,.102,0x352b1e);
    piece(width-.185,1.02,0,.164,.035,.15,0xc0ad76);
    if(y>0){
      piece(width/2,1.57,0,.033,.033,.102,metal);
      for(const a of [.54,1.55])piece(width/2,a,-.042,width-.29,.85,.019,0x6a4830);
      label(pivot,width/2,1.81,.041,.19,.11,0,['8'],'#31261c','#ebcf8e');
    }else{
      label(pivot,-width/2,1.69,.041,.75,.28,0,['БЕРЕГИ ТЕПЛО','ЗАКРОЙ ДВЕРЬ'],'#9f9f8c','#292e2d');
    }
    return pivot;
  }
  const top=door(1.15,2.13,7,3,0x543b2b),bottom=door(1.5,2.2,.075,0,0x233d38);
  for(const [geo,set] of batches)for(const [mat,parts] of set) {
    const batch=new T.InstancedMesh(geo,mat,parts.length);
    parts.forEach(([matrix,color],i)=>{batch.setMatrixAt(i,matrix);batch.setColorAt(i,color);});
    batch.receiveShadow=true;batch.castShadow=mat!==lit;root.add(batch);
  }
  return (time,s)=>{
    const swing=T.MathUtils.smoothstep;
    top.rotation.y=s.open?-Math.PI/2*swing(s.phase==='hunt'?s.elapsed:1,0,.4):
      s.knock>5?Math.sin(s.knock*48)*.018:0;
    const opening=s.exit?swing(time-(s.unlocked??-1),0,.22):
      s.phase==='stairs'?1-swing(s.elapsed,1.3,3.2):0;
    bottom.rotation.y=-Math.PI/2*opening;
    lamps[0].intensity=s.open && (time%3.37<.13 || time%3.37<.28 && time%3.37>.2)?.33:7.4;
    // The upper slab separates the vestibule fixtures from the flat above.
    lamps[2].intensity=s.player.y>2.9 && s.player.z<7?0:4.8+.35*Math.sin(time*38);
  };
}
