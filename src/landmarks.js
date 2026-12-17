import * as THREE from 'three';

export const floorColors={3:'#3d756f',4:'#ac7840',5:'#51688a'};
export const floorAccents={3:'#90c6bb',4:'#e1b779',5:'#a4bbdc'};

// Each pair is read from opposite sides, looking west/east or north/south.
const routes={
  3:[['↑  304 – 306','←  ВЫХОД'],['↑  301 – 303','→  ЛИФТ'],
    ['↑  301 – 306','→  318'],['↑  308 – 311','→  ВЫХОД'],
    ['↑  301 – 303','→  ЛИФТ'],['↑  312 – 313','←  ЛЕСТНИЦА'],
    ['↑  310 – 311','→  322 – 323'],['↑  312 – 313','←  ЛИФТ']],
  4:[['↑  405 – 407','←  ЛЕСТНИЦА'],['↑  403 – 404','→  ЩИТОВАЯ'],
    ['↑  405 – 410','→  418'],['↑  411 – 413','→  ЛЕСТНИЦА'],
    ['↑  403 – 404','→  ЛИФТ'],['↑  414 – 415','←  ЛЕСТНИЦА'],
    ['↑  413 – 414','→  422 – 424'],['↑  415','←  ЛИФТ']],
  5:[['↑  503 – 505','←  ЛЕСТНИЦА'],['↑  500 – 502','→  ЛИФТ'],
    ['↑  505','→  515'],['↑  507 – 509','→  ЛЕСТНИЦА'],
    ['↑  500 – 502','→  ЛИФТ'],['↑  509 – 510','←  ЛЕСТНИЦА'],
    ['↑  508 – 509','→  521 – 523'],['↑  510','←  ЛИФТ']],
};

// The signs, timepiece and residue share one 1024px atlas and one draw per floor.
function makeAtlas(floor,group){
  const c=document.createElement('canvas');
  c.width=c.height=1024;
  const ctx=c.getContext('2d');
  ctx.textAlign='center';ctx.textBaseline='middle';
  routes[floor].forEach(([ahead,turn],i)=>{
    const x=(i%2)*512,y=(i>>1)*128;
    ctx.fillStyle='#242d2e';ctx.fillRect(x,y,512,128);
    ctx.fillStyle=floorColors[floor];ctx.fillRect(x,y,119,128);
    ctx.fillStyle='#f6f1dc';ctx.font='bold 80px Arial';ctx.fillText('0'+floor,x+60,y+68);
    ctx.font='bold 48px Arial';ctx.fillText(ahead,x+312,y+40,344);
    ctx.font='bold 37px Arial';ctx.fillStyle=floorAccents[floor];ctx.fillText(turn,x+312,y+95,344);
  });
  const circle=(x,y,r,color)=>{
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  };
  function dial(night){
    ctx.save();ctx.translate(128,640);
    circle(0,0,125,'#282826');circle(0,0,114,'#a9a798');circle(0,0,110,'#dfdfcd');
    for(let i=0;i<60;i++){
      ctx.fillStyle='#393e37';
      ctx.fillRect(-1,-109,2,i%5?5:12);
      ctx.rotate(Math.PI/30);
    }
    ctx.font='bold 24px Arial';
    for(let i=1;i<=12;i++)ctx.fillText(i,82*Math.sin(i*Math.PI/6),-82*Math.cos(i*Math.PI/6));
    const minutes=night?17:47;
    for(const [a,width,len,ink] of [[((night?3:9)+minutes/60)*5,10,57,'#252526'],
      [minutes,6,82,'#252526'],[night?12:37,3,92,'#a23229']]){
      ctx.save();ctx.rotate(a*Math.PI/30);ctx.fillStyle=ink;
      ctx.fillRect(-width/2,-len,width,len+17);ctx.restore();
    }
    circle(0,0,7,'#762519');
    ctx.restore();
  }
  dial(false);
  // Dry patches interrupt the heel, tread and finger smears.
  ctx.fillStyle='#292724';
  ctx.fillRect(295,681,52,54);
  for(let i=0;i<9;i++){
    const w=30+9*Math.sin(i*.47);
    ctx.fillRect(321-w,532+i*14,w*2,10);
  }
  circle(522,675,51,'#292724');
  for(let i=0;i<5;i++){
    ctx.save();ctx.translate(480+i*20,642+Math.abs(i-2)*5);ctx.rotate((i-2)*.22);
    ctx.fillRect(-7,-87+Math.abs(i-2)*15,14,86);
    ctx.fillStyle='#302822a0';ctx.fillRect(-5,48,9,65);
    ctx.restore();
  }
  let seed=211+floor;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<3200;i++)ctx.clearRect(256+random()*371,515+random()*248,1+random()*4,1+random()*3);
  // A fan of abandoned duty slips with a repeated, fictitious time stamp.
  ctx.fillStyle='#d5d4bc';ctx.fillRect(640,512,256,360);
  ctx.fillStyle='#555a52';ctx.fillRect(660,532,216,3);
  ctx.font='bold 21px monospace';ctx.fillText('ЛИСТ ОБХОДА',768,562);
  for(let i=0;i<9;i++){
    ctx.fillStyle='#898c7e';ctx.fillRect(661,610+26*i,212,1);
    ctx.font='16px monospace';ctx.fillStyle='#75342f';ctx.fillText('03:17',701,597+26*i);
    ctx.fillStyle='#535b56';ctx.fillRect(751,595+i*26,70+random()*42,4);
  }
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  const positions=[],uv=[],indices=[];
  function stamp(x,y,z,angle,w,h,l,t,sw,sh,flat=false){
    const a=positions.length/3,cos=Math.cos(angle),sin=Math.sin(angle);
    for(const [i,j] of [[0,0],[1,0],[1,1],[0,1]]){
      const u=(i-.5)*w,v=(j-.5)*h;
      positions.push(x+cos*u-(flat?sin*v:0),y+(flat?0:v),z-sin*u-(flat?cos*v:0));
      uv.push((l+2+i*(sw-4))/1024,1-(t+2+(1-j)*(sh-4))/1024);
    }
    indices.push(a,a+1,a+2,a,a+2,a+3);
  }
  function attach(permanent){
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    const signs=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
      map,alphaTest:.32,roughness:.71,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.19,
    }));
    signs.name='Навигация · 0'+floor;signs.receiveShadow=true;group.add(signs);
    geometry.setDrawRange(0,permanent);
    return {blackout(active){
      geometry.setDrawRange(0,active?indices.length:permanent);
      dial(active);map.needsUpdate=true;
    }};
  }
  return {stamp,attach,get count(){return indices.length;}};
}

export function addLandmarks({floor,box,rod,group}){
  const atlas=makeAtlas(floor,group),{stamp}=atlas;
  const half=Math.PI/2;
  // The brackets hang below the lighting grid, above the tallest door.
  const signs=[[31,17.25,half],[25.75,25,0],[48.25,27,0],[41,40.75,half]];
  signs.forEach(([x,z,a],index)=>{
    box(x,2.56,z,1.71,.442,.066,'frame',a);
    for(const side of [-1,1]){
      const u=Math.cos(a)*side,v=Math.sin(a)*side;
      rod(x+u*.58,2.77,z-v*.58,x+u*.58,3.12,z-v*.58,.011,'metal');
      const i=index*2+Number(side<0);
      stamp(x+v*.035,2.56,z+u*.035,side>0?a:a+Math.PI,1.68,.414,(i%2)*512,(i>>1)*128,512,128);
    }
  });
  const [x,z,a]=floor===5?[53,7.36,-half]:floor===4?[24.2,16,0]:[40.4,16,0];
  const nx=Math.sin(a),nz=Math.cos(a);
  rod(x+nx*.07,2.16,z+nz*.07,x+nx*.12,2.16,z+nz*.12,.224,'frame');
  stamp(x+nx*.122,2.16,z+nz*.122,a,.484,.484,0,512,256,256);
  // Each cabinet is flush against an uninterrupted stretch of wall.
  const ax={3:33,4:38.2,5:35.8}[floor];
  box(ax,1.25,18.375,.774,1.035,.13,'binderWine');
  box(ax,1.25,18.305,.71,.96,.021,'white');
  box(ax,1.35,18.288,.53,.56,.022,'frame');
  for(const off of [-.118,.118]){
    rod(ax+off,1.118,18.261,ax+off,1.489,18.261,.059,'binderWine');
    box(ax+off,1.51,18.261,.039,.08,.04,'metal');
    box(ax+off,1.54,18.261,.091,.022,.042,'red');
  }
  box(ax+.311,1.12,18.27,.024,.15,.057,'metal');
  box(ax, .961,18.288,.24,.082,.022,'binderWine');
  if(floor===4){
    // Exposed overhead conduits lead from the transfer switch to the plant room.
    for(const offset of [0,.095,.19]){
      const key=offset?'metal':'binderWine',u=47.22+offset;
      rod(5.5,2.85,18.27-offset,u,2.85,18.27-offset,.031,key);
      rod(u,2.85,18.27-offset,u,2.85,41.72-offset,.031,key);
      rod(u,2.85,41.72-offset,57,2.85,41.72-offset,.031,key);
      rod(57,2.85,41.72-offset,57,2.85,42,.031,key);
    }
    for(let i=0;i<13;i++)box(6+i*3.4,2.85,18.26,.072,.113,.39,'frame');
    for(let i=0;i<7;i++){
      box(47.23,2.85,19+i*3.4,.4,.113,.072,'frame');
      rod(47.23,2.9,19+i*3.4,47.23,3.12,19+i*3.4,.014,'metal');
    }
    // The security station occupies the inward face of the short northern wall in 413.
    for(let i=0;i<4;i++){
      const mx=30.91+(i%2)*.79,my=1.38+Math.floor(i/2)*.49;
      box(mx,my,42.14,.783,.48,.15,'black');
      box(mx,my,42.218,.732,.411,.009,i===1?'night':'cctv');
      box(mx+.337,my-.22,42.218,.013,.008,.01,i===1?'red':'green');
    }
    for(const mx of [30.91,31.7])rod(mx,.085,42.115,mx,1.3,42.115,.019,'frame');
  }
  const permanent=atlas.count;
  const trail=(x,z,a,n)=>{
    const cos=Math.cos(a),sin=Math.sin(a);
    for(let j=0;j<n;j++){
      const side=j%2?.084:-.084;
      stamp(x-j*.56*sin+side*cos,.004,z-j*.56*cos-side*sin,a-side,.16,.31,256,512,128,255,true);
    }
  };
  const slips=(x,z,count)=>{
    for(let i=0;i<count;i++){
      stamp(x+.39*Math.sin(i*7),.005+i*.0004,z+.198*i,Math.sin(i*12)*2,.212,.298,640,512,256,360,true);
    }
  };
  if(floor===3){
    slips(40,40.06,9);slips(40.2,42.51,6);
    trail(37.56,40.61,half,9);
    for(let i=0;i<3;i++)stamp(31.52+i*.19,1.7-i*.092,39.58,0,.196,.275,384,512,255,255);
  }else if(floor===4){
    trail(48.2,36.82,0,11);
    stamp(47.08,1.54,24.09,half,.255,.34,384,512,255,255);
    slips(57.16,42.35,7);
  }else{
    trail(36.8,29.24,Math.PI,3);
    trail(36.5,29.24,Math.PI,3);
    stamp(36.64,1.53,30.426,Math.PI,.24,.325,384,512,255,255);
    slips(29.35,40.71,6);
  }
  return atlas.attach(permanent);
}
