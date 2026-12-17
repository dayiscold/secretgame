import * as THREE from 'three';

function workstationMap(width,height,draw){
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  draw(canvas.getContext('2d'));
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

function drawKeyboard(ctx){
  ctx.fillStyle='#101313';
  ctx.fillRect(0,0,864,288);
  ctx.font='bold 11px Arial';
  ctx.textAlign='center';
  function key(column,row,label,width=1,height=1){
    const x=14+column*36,y=12+row*40;
    const w=width*36-3,h=height*40-4;
    ctx.fillStyle='#252928';
    ctx.fillRect(x,y,w,h);
    ctx.fillStyle='#575b58';
    ctx.fillRect(x+1,y+1,w-2,h-7);
    ctx.fillStyle='#393d3b';
    ctx.fillRect(x+3,y+3,w-6,h-10);
    ctx.fillStyle='#d2d7cf';
    ctx.fillText(label,x+w/2,y+h/2, w-6);
  }
  key(0,0,'Esc');
  for(let i=0;i<12;i++)key(2+i+Math.floor(i/4)*.5,0,'F'+(i+1));
  const letters=[
    ['~1234567890-=',0,'','Back'],
    ['QWERTYUIOP[]',1.5,'Tab','\\'],
    ["ASDFGHJKL;'",1.75,'Caps','Enter'],
    ['ZXCVBNM,./',2.25,'Shift','Shift'],
  ];
  letters.forEach(([labels,start,left,right],i)=>{
    const row=1.35+i;
    if(left)key(0,row,left,start);
    for(let n=0;n<labels.length;n++)key(start+n,row,labels[n]);
    const end=start+labels.length;
    key(end,row,right,15-end);
  });
  key(3.75,5.35,'',6.25);
  ['Ctrl','◆','Alt','Alt','◆','≡','Ctrl'].forEach((label,i)=>{
    key(i*1.25+(i>=3?6.25:0),5.35,label,1.25);
  });
  for(const [row,labels] of [[1.35,['Ins','Home','Pg↑']],[2.35,['Del','End','Pg↓']],[5.35,['←','↓','→']]]){
    labels.forEach((label,i)=>key(15.6+i,row,label));
  }
  key(16.6,4.35,'↑');
  ['N/*-','789','456','123'].forEach((digits,i)=>{
    for(let n=0;n<digits.length;n++)key(19.2+n,1.35+i,digits[n]);
  });
  key(22.2,2.35,'+',1,2);
  key(22.2,4.35,'↵',1,2);
  key(19.2,5.35,'0',2);
  key(21.2,5.35,'.');
}

function drawTerminal(ctx){
  ctx.fillStyle='#092123';
  ctx.fillRect(0,0,640,360);
  ctx.fillStyle='#375551';
  ctx.fillRect(0,0,640,42);
  ctx.fillRect(25,301,590,1);
  ctx.fillStyle='#b8e3cc';
  ctx.font='bold 17px monospace';
  ctx.fillText('АРХИВ   /   ЖУРНАЛ ПРОХОДОВ',25,27);
  ctx.fillText('05',590,27);
  ctx.font='14px monospace';
  ctx.fillText('ВРЕМЯ            ЭТАЖ          СОБЫТИЕ',30,79);
  const entries=['21:46:05         04            ВЫХОД','21:46:13         03            ВЫХОД',
    '21:47:01         05            ВЫХОД','21:47:12         03            ВЫХОД'];
  entries.forEach((entry,i)=>{
    ctx.fillStyle=i%2?'#153133':'#10292a';
    ctx.fillRect(24,93+i*34,592,33);
    ctx.fillStyle='#95bbb1';
    ctx.fillText(entry,30,115+i*34);
  });
  ctx.fillStyle='#e3be80';
  ctx.fillText('ЗАПИСЬ ПРЕРВАНА',30,265);
  ctx.fillStyle='#a8d7c6';
  ctx.fillText('> ОЖИДАНИЕ ОПЕРАТОРА  ▮',30,334);
  ctx.fillStyle='rgba(0,0,0,.12)';
  for(let y=0;y<360;y+=3)ctx.fillRect(0,y,640,1);
}

function drawRecording(ctx){
  // A synthetic camera frame. The only time code is the one from the story.
  ctx.fillStyle='#132323';ctx.fillRect(0,0,640,360);
  const shape=(ink,...points)=>{
    ctx.fillStyle=ink;ctx.beginPath();
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.closePath();ctx.fill();
  };
  shape('#324b47',[0,0],[640,0],[380,145],[310,145]);
  shape('#7a9384',[0,0],[310,145],[310,236],[0,360]);
  shape('#576863',[640,0],[380,145],[380,236],[640,360]);
  shape('#344341',[0,360],[310,236],[380,236],[640,360]);
  for(const s of [.89,.48,.25,.13]){
    shape('#283636',[350-360*s,156-118*s],[350-260*s,156-85*s],
      [350-260*s,222+112*s],[350-360*s,222+155*s]);
    shape('#192c2a',[350+310*s,156-118*s],[350+205*s,156-78*s],
      [350+205*s,222+98*s],[350+310*s,222+147*s]);
    ctx.fillStyle='#e3ffe2';
    ctx.fillRect(345-68*s,145-s*156,136*s,22*s);
  }
  ctx.fillStyle='#091111';ctx.beginPath();ctx.arc(362,165,10,0,Math.PI*2);ctx.fill();
  shape('#091111',[349,178],[365,172],[375,180],[381,226],[375,229],[370,205],
    [375,253],[368,253],[360,222],[354,253],[346,253],[350,200],[342,220],[338,214]);
  ctx.font='bold 20px monospace';ctx.fillStyle='#df4541';ctx.fillText('● REC',23,35);
  ctx.fillStyle='#e1ecd9';ctx.fillText('03:17:12',512,336);
  for(let i=0;i<360;i+=3){
    ctx.fillStyle=i%13===0?'#99a9ac33':'#00000045';ctx.fillRect(0,i,640,1);
  }
}

export function workstationMaterials(){
  // Both desk orientations share the same GPU image. The key field replaces
  // dozens of individual keycaps and retains the narrow gaps at close range.
  const keys=workstationMap(864,288,drawKeyboard);
  const reversed=keys.clone();
  reversed.center.set(.5,.5);
  reversed.rotation=Math.PI;
  const keyboard=map=>new THREE.MeshStandardMaterial({map,bumpMap:map,bumpScale:.0013,roughness:.65});
  const screen=draw=>{
    const map=workstationMap(640,360,draw);
    return new THREE.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.8,roughness:.24});
  };
  return {
    keyboard:keyboard(keys),
    keyboardReverse:keyboard(reversed),
    terminal:screen(drawTerminal),
    cctv:screen(drawRecording),
    replay:screen(ctx=>{
      ctx.fillStyle='#131b19';ctx.fillRect(0,0,640,360);
      ctx.textAlign='center';ctx.fillStyle='#b8d7bb';
      ctx.font='bold 112px monospace';ctx.fillText('03:17:12',320,186);
      ctx.fillStyle='#7fa196';ctx.font='25px monospace';ctx.fillText('ПОВТОР НОЧНОГО ОБХОДА',320,252);
      ctx.fillStyle='#00000039';for(let i=0;i<360;i+=3)ctx.fillRect(0,i,640,1);
    }),
  };
}

export function paperStack(box,x,y,z,width=.27,depth=.34,cover='binderGrey',height=.041) {
  box(x,y+.008,z,width+.016,.016,depth+.019,cover);
  box(x+.005,y+.016+height/2,z,width-.015,height,depth-.012,'white');
  for(const seam of [.32,.71]){
    box(x+.009,y+.016+height*seam,z,width-.024,.002,depth-.007,'plastic');
  }
  box(x-.008,y+.019+height,z-.005,width-.031,.006,depth-.022,'white');
}

export function storageCarton(box,x,y,z,face,width=.33,depth=.31,height=.23) {
  box(x,y+height/2,z,width,height,depth,'wood');
  box(x,y+height-.009,z,width+.018,.031,depth+.018,'binderGrey');
  box(x,y+height*.55,z-depth/2*face,.116,.064,.006,'white');
  box(x,y+height*.77,z-depth*.511*face,.10,.018,.009,'black');
}

export function workstationDetails(box,rod,x,z,face,index,top,{reserveLeft=false,reserveRight=false,kit}={}) {
  const place=(u,y,v,w,h,d,m)=>box(x+u,y,z+v*face,w,h,d,m);
  const cable=(u,y,v,u2,y2,v2)=>rod(x+u,y,z+v*face,x+u2,y2,z+v2*face,.007,'black');
  // Edge banding, grommet, and a return underneath the monitor cables.
  place(0,.746,-.445,2.18,.023,.013,top==='wood'?'binderGrey':'white');
  place(.27,.775,.32,.068,.011,.061,'frame');
  cable(.028,.944,.228,.18,.81,.298);
  cable(.18,.81,.298,.27,.777,.32);
  cable(.27,.715,.32,.27,.337,.33);
  place(.27,.623,.345,.45,.029,.071,'plastic');

  place(.329,.776,-.124,.188,.007,.235,index%3===0?'binderGreen':'fabric');
  place(0,.995,.139,.043,.005,.004,'plastic');
  place(.262,.995,.139,.008,.005,.004,'green');
  for(let i=0;i<5;i++)place(-.68,.848+i*.021,-.074,.136,.009,.009,'frame');
  if(kit==='print'){
    place(.74,.924,.147,.56,.30,.441,'white');
    place(.74,1.08,.15,.57,.047,.45,'plastic');
    place(.74,1.106,.198,.39,.01,.275,'white');
    place(.74,.87,-.08,.46,.085,.025,'frame');
    place(.74,.819,-.209,.402,.021,.27,'plastic');
    place(.74,.842,-.224,.29,.027,.293,'white');
    place(.74,.867,-.254,.255,.006,.326,'white');
    place(.952,.987,-.087,.026,.015,.011,'green');
  }else if(kit==='files'){
    paperStack(box,x+.72,.774,z+.214*face,.27,.25,'binderWine',.059);
    paperStack(box,x+.71,.855,z+.206*face,.21,.23,'binderBlue',.022);
  }else if(kit==='dispatch'){
    place(.74,.916,.21,.40,.267,.042,'black');
    place(.74,.927,.183,.367,.219,.009,'night');
    place(.74,.801,.233,.072,.077,.055,'frame');
    place(.74,.78,.226,.19,.018,.128,'black');
    cable(.74,.84,.249,.85,.793,.35);
  }else if(kit==='supplies'){
    place(.76,.783,.22,.33,.021,.28,'frame');
    for(const edge of [-.155,.155])place(.76+edge,.835,.22,.024,.10,.27,'frame');
    place(.76,.835,.351,.31,.10,.020,'frame');
    paperStack(box,x+.76,.797,z+.222*face,.266,.217,'binderGreen',.045);
  }else{
    place(.80,.873,.285,.23,.192,.075,'binderBlue');
    place(.80,.969,.285,.24,.016,.085,'white');
    for(let i=0;i<3;i++)place(.739+i*.060,.996+i*.013,.287,.014,.060,.013,'frame');
  }
  if(!reserveLeft){
    if(index%2===0)paperStack(box,x-.65,.773,z-.235*face,.277,.244,'binderGrey',.045);
    else {
      place(-.66,.787,-.256,.295,.027,.233,'binderBlue');
      place(-.66,.805,-.261,.245,.023,.189,'white');
      cable(-.759,.825,-.303,-.641,.825,-.272);
    }
  }
  if(reserveRight)return;
  if(index%3===0) {
    place(.67,.773,-.27,.20,.009,.142,'binderWine');
    place(.67,.781,-.267,.186,.012,.132,'white');
    place(.67,.791,-.262,.199,.007,.143,'binderWine');
    rod(x+.595,.798,z-.30*face,x+.746,.798,z-.259*face,.005,'black');
  } else if(index%3===1) {
    place(.68,.785,-.27,.215,.031,.148,'frame');
    place(.68,.802,-.27,.178,.018,.116,'plastic');
    for(let i=0;i<4;i++)place(.624+i*.035,.816,-.289,.019,.012,.025,'black');
  } else {
    const mugX=x+.69,mugZ=z-.245*face;
    rod(mugX,.777,mugZ,mugX,.851,mugZ,.039,'white');
    rod(mugX,.852,mugZ,mugX,.854,mugZ,.031,'binderGrey');
    rod(mugX+.03,.834,mugZ,mugX+.061,.834,mugZ,.008,'white');
    rod(mugX+.061,.834,mugZ,mugX+.057,.805,mugZ,.008,'white');
    rod(mugX+.057,.805,mugZ,mugX+.03,.805,mugZ,.008,'white');
  }
}

export function chairCover(box,rod,x,z,face,material) {
  const front=z-.161*face, back=z-.254*face;
  box(x-.065,.893,back,.31,.255,.029,material);
  box(x-.078,1.023,z-.208*face,.285,.021,.100,material);
  box(x-.066,.957,front,.30,.124,.026,material);
  rod(x-.211,1.012,back,x-.275,.80,back-.017*face,.033,material);
  rod(x-.275,.80,back-.017*face,x-.251,.714,back-.039*face,.028,material);
}

export function lowCabinet(box,bounds,x,z,face,width,material='white',topItems='files') {
  box(x,.42,z,width,.78,.40,material);
  box(x,.827,z,width+.04,.031,.445,material);
  box(x,.054,z,width-.09,.074,.32,'frame');
  for(const side of [-1,1]) {
    box(x+side*width*.25,.427,z-.214*face,width/2-.019,.707,.029,material);
    box(x+side*.067,.521,z-.237*face,.021,.145,.024,'metal');
  }
  bounds(x,z,width,.45);
  if(topItems==='stationery'){
    storageCarton(box,x-width*.22,.843,z+.013*face,face,.38,.32,.195);
    storageCarton(box,x+width*.17,.843,z-.017*face,face,.29,.26,.164);
  }else{
    paperStack(box,x-width*.25,.843,z,.32,.31,'binderBlue',.061);
    paperStack(box,x-width*.24,.926,z+.012*face,.29,.25,'binderWine',.027);
    for(let i=0;i<4;i++){
      const u=x+width*.07+i*.088;
      box(u,1.002-i*.008,z+.087*face,.072,.316-i*.016,.21,i<2?'binderGreen':'binderGrey');
      box(u,1.01-i*.008,z-.021*face,.050,.09,.007,'white');
    }
  }
}

// 312, IMG_6306. Two full-height pairs of doors with separate upper cupboards.
export function fileLockers(box,bounds,x,z,face) {
  const width=1.87;
  bounds(x,z,width,.45);
  box(x,.043,z,width-.08,.086,.35,'frame');
  box(x,1.30,z+.016*face,width,2.44,.402,'white');
  box(x,1.30,z-.189*face,width-.014,2.41,.012,'trim');
  for(const i of [-1.5,-.5,.5,1.5]){
    const center=x+i*width/4;
    for(const [y,height,handleY] of [[1.03,1.86,1.08],[2.237,.531,2.09]]){
      box(center,y,z-.21*face,.456,height,.03,'white');
      const handleX=center+(Math.abs(i)===1.5?-1:1)*Math.sign(i)*.177;
      box(handleX,handleY,z-.252*face,.014,.14,.018,'metal');
      for(const dy of [-.062,.062])box(handleX,handleY+dy,z-.235*face,.014,.014,.026,'metal');
    }
  }
  for(let i=0;i<6;i++){
    const u=x-.79+i*.091;
    box(u,2.685,z,.085,.33,.31,i<3?'binderWine':'binderBlue');
    box(u,2.71,z-.157*face,.054,.107,.008,'white');
  }
  paperStack(box,x-.27,2.52,z,.29,.315,'binderGrey',.078);
}

// 313, IMG_6309. Open cubbies with batches of files and loose paper.
export function openBookcase(box,bounds,x,z,face) {
  bounds(x,z,2.20,.45);
  box(x,.049,z,2.11,.098,.37,'frame');
  box(x,.68,z+.20*face,2.20,1.14,.03,'white');
  for(const offset of [-1.083,0,1.083])box(x+offset,.68,z-.012*face,.033,1.14,.394,'white');
  for(const y of [.11,.49,.87,1.25])box(x,y,z,2.20,.035,.445,'white');
  const rows=[['binderBlue','binderGreen'],['binderGreen',null],[null,'binderGrey']];
  rows.forEach((row,i)=>row.forEach((color,j)=>{
    const u=x+(j-.5)*1.08,y=.128+i*.38;
    if(!color){
      paperStack(box,u-.234,y,z,.35,.32,'binderBlue',.094);
      paperStack(box,u-.222,y+.116,z,.313,.29,'binderGrey',.05);
      storageCarton(box,u+.231,y,z,face);
      return;
    }
    for(let k=0;k<8-i;k++){
      const cx=u-.441+k*.097;
      box(cx,y+.158,z,.089,.316,.322,color);
      box(cx,y+.209,z-.164*face,.058,.132,.007,'white');
      box(cx,y+.073,z-.164*face,.022,.022,.007,'frame');
    }
  }));
}

export function deskScreen(box,x,z,width=2.16,height=.45,trim='metal') {
  box(x,.772+height/2,z,width,height,.041,'plastic');
  for(const end of [-1,1]){
    box(x+end*width*.49,.775+height*.48,z,.029,height,.071,trim);
    box(x+end*width*.45,.778,z,.069,.021,.18,trim);
  }
  box(x,.772+height,z,width,.025,.060,trim);
}

export function copier(box,bounds,shade,x,z,face) {
  shade(x,z,1.15,.85);
  box(x,.49,z,.64,.92,.57,'plastic');
  box(x,.38,z-.294*face,.594,.60,.037,'white');
  box(x,.58,z-.317*face,.41,.035,.025,'frame');
  box(x,.854,z,.74,.18,.62,'frame');
  box(x,.952,z,.72,.041,.59,'white');
  box(x,.992,z+.04*face,.56,.056,.47,'plastic');
  box(x,1.028,z+.12*face,.58,.021,.31,'white');
  box(x+.25,.953,z-.28*face,.153,.022,.104,'black');
  box(x+.25,.967,z-.273*face,.108,.008,.057,'green');
  box(x-.054,1.003,z-.171*face,.265,.009,.196,'white');
  box(x-.061,1.012,z-.190*face,.231,.009,.189,'white');
  bounds(x,z,.74,.65);
}

export function bench(box,bounds,shade,x,z,face,width=1.5) {
  shade(x,z,width+.35,.77);
  for(const i of [-1,0,1]){
    box(x+i*width/3,.463,z,width/3-.024,.097,.475,'fabric');
    box(x+i*width/3,.731,z+.217*face,width/3-.024,.43,.074,'fabric');
  }
  box(x,.373,z,width,.054,.072,'metal');
  for(const offset of [-.42,.42]){
    box(x+width*offset,.191,z,.038,.395,.393,'frame');
    box(x+width*offset,.041,z,.095,.044,.48,'black');
  }
  bounds(x,z,width,.49);
}

export function serverRack(box,bounds,shade,x,z,face) {
  shade(x,z,1.05,1.08);
  box(x,.99,z,.68,1.98,.70,'frame');
  box(x,1.025,z-.356*face,.59,1.84,.025,'black');
  for(const side of [-1,1])box(x+side*.308,1.01,z-.376*face,.033,1.86,.033,'metal');
  for(let slot=0;slot<8;slot++){
    const y=.20+slot*.215;
    box(x,y,z-.374*face,.541,.170,.061,slot%4===0?'plastic':'frame');
    for(let n=0;n<3;n++)box(x-.153+n*.092,y,z-.406*face,.071,.016,.009,'black');
    box(x+.227,y+.017,z-.407*face,.012,.014,.010,slot%4===3?'red':'green');
  }
  bounds(x,z,.69,.76);
}

// Utility rooms use the building geometry directly, so their runs hug the
// nearest interior edge and leave the middle open for movement.
export function furnishService({box,rod,x,z,w,d,room,floor,index}) {
  if(w<.7 || d<.7)return;
  const back=z+d*.42, left=x-w*.36;
  const span=Math.min(w*.64,2.3);
  if(floor===4 || room==='506'){
    box(left+.17,1.24,back,.34,.51,.19,'metal');
    box(left+.17,1.28,back-.102,.26,.38,.034,'frame');
    box(left+.17,1.32,back-.125,.116,.07,.017,'white');
    box(left+.238,1.19,back-.126,.018,.026,.015,'red');
    for(const offset of [.08,.22]) {
      rod(left+offset,1.49,back,left+offset,2.51,back,.017,'metal');
      rod(left+offset,2.51,back,left+span,2.51,back,.017,'metal');
    }
  } else {
    const shelfZ=back-.063;
    for(const height of [.93,1.43,1.94]){
      box(x-.04,height,shelfZ,span,.036,.225,'metal');
      for(const offset of [-.31,.31]){
        box(x+span*offset,height-.082,shelfZ+.061,.028,.16,.062,'frame');
      }
    }
    const item=index%2===0?'binderGrey':'wood';
    box(x-span*.30,1.059,shelfZ,.158,.22,.144,item);
    box(x-span*.11,1.049,shelfZ,.174,.198,.136,item);
    box(x+span*.23,1.516,shelfZ,.181,.132,.153,'plastic');
  }
}
