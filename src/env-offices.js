import {
  bench, chairCover, copier, deskScreen, fileLockers, lowCabinet, openBookcase, paperStack, serverRack, storageCarton, workstationDetails,
} from './office-details.js';

const archiveRooms=new Set(['301','302','304','403','500','505']);
const dispatchRooms=new Set(['306','309','414','415','500','509','510']);
const supplyRooms=new Set(['304','401','407','409','412']);

// Furnishings are composed in metres and batched with the building shell.
export function furnish({box,bounds,rod,point,shade,movable,room,floor,x,z,side,index,satellite=false}) {
  const oak=['312','313','500','510'].includes(room);
  const top=oak?'wood':'white';
  let seat=0;
  const desk=(cx,cz,face,task=null,finish=top)=>{
    const station=seat++, order=index+station;
    const primary=!satellite && station===0;
    const keyDesk=primary && room==='306';
    const auxDesk=primary && ['304','312','414','415','509','510'].includes(room);
    const kit=room==='311' && primary ? 'print' : dispatchRooms.has(room) && order%3===0 ? 'dispatch' :
      archiveRooms.has(room) && order%3!==1 ? 'files' :
      supplyRooms.has(room) || order%3===1 ? 'supplies' : 'personal';
    shade(cx,cz,3.18,1.81);
    box(cx,.745,cz,2.2,.055,.9,finish);
    for(const dx of [-.98,.98])box(cx+dx,.355,cz,.055,.71,.78,'plastic');
    box(cx,.48,cz+.32*face,1.93,.36,.025,finish);
    bounds(cx,cz,2.2,.9);
    box(cx,.783,cz+.18*face,.28,.021,.19,'black');
    box(cx,.976,cz+.219*face,.068,.37,.056,'frame');
    box(cx,1.157,cz+.195*face,.29,.19,.061,'black');
    box(cx,1.16,cz+.166*face,.59,.35,.029,'black');
    const echo=primary && ['303','318','404','415','505','509'].includes(room);
    box(cx,1.168,cz+.15*face,.569,.318,.004,task==='terminal'?'terminal':echo?'replay':'night');
    box(cx,.995,cz+.146*face,.59,.018,.012,'frame');
    box(cx,.781,cz-.13*face,.45,.017,.15,'black');
    box(cx,.794,cz-.13*face,.436,.009,.138,face>0?'keyboardReverse':'keyboard');
    box(cx+.32,.792,cz-.12*face,.062,.025,.107,'black');
    box(cx+.32,.806,cz-.119*face,.051,.011,.078,'frame');
    box(cx+.32,.812,cz-.086*face,.009,.009,.022,'plastic');
    box(cx-.68,1.018,cz+.12*face,.18,.49,.38,'black');
    box(cx-.68,1.198,cz-.075*face,.156,.051,.014,'frame');
    box(cx-.68,1.203,cz-.085*face,.13,.007,.008,'black');
    box(cx-.68,1.092,cz-.076*face,.029,.029,.014,'plastic');
    box(cx-.68,1.092,cz-.084*face,.013,.012,.006,'green');
    workstationDetails(box,rod,cx,cz,face,order,finish,{
      reserveLeft:keyDesk,reserveRight:auxDesk || kit==='print',kit,
    });
    if(kit==='files' && order%2===0){
      storageCarton(box,cx-.58,.009,cz+.14*face,face,.35,.27,.25);
    }else if(kit==='dispatch'){
      box(cx-.59,.115,cz+.155*face,.236,.21,.288,'frame');
      box(cx-.59,.142,cz+.006*face,.155,.14,.014,'black');
      box(cx-.588,.16,cz-.005*face,.014,.014,.012,'green');
      rod(cx-.58,.204,cz+.27*face,cx-.44,.51,cz+.28*face,.007,'black');
    }
    // Office chair with gas cylinder, five radial feet and upholstered back.
    // In 403 the desk faces north. The chair was pushed east, clearing the view from underneath.
    const chairX=primary && room==='403' ? cx-.95 : cx;
    const chairZ=cz-(.92+.085*(order%4))*face;
    shade(chairX,chairZ,.98,1.10);
    box(chairX,.462,chairZ,.475,.05,.444,'frame');
    box(chairX,.501,chairZ+.02*face,.45,.066,.401,'fabric');
    rod(chairX-.185,.501,chairZ+.21*face,chairX+.185,.501,chairZ+.21*face,.033,'fabric');
    box(chairX,.813,chairZ-.221*face,.408,.386,.044,'black');
    box(chairX,.86,chairZ-.195*face,.411,.295,.052,'fabric');
    box(chairX,.658,chairZ-.175*face,.392,.098,.074,'fabric');
    rod(chairX-.178,1.004,chairZ-.20*face,chairX+.178,1.004,chairZ-.20*face,.031,'fabric');
    rod(chairX,.43,chairZ-.11*face,chairX,.71,chairZ-.255*face,.031,'frame');
    rod(chairX,.135,chairZ,chairX,.352,chairZ,.044,'black');
    rod(chairX,.349,chairZ,chairX,.45,chairZ,.025,'metal');
    for(let i=0;i<5;i++){
      const a=i*Math.PI*2/5, lx=chairX+.28*Math.sin(a),lz=chairZ+.28*Math.cos(a);
      rod(chairX,.17,chairZ,lx,.089,lz,.022,'black');
      rod(lx-.028,.046,lz,lx+.028,.046,lz,.038,'black');
    }
    box(chairX,.447,chairZ,.548,.032,.056,'black');
    for(const side of [-1,1]){
      box(chairX+side*.26,.56,chairZ,.028,.21,.045,'black');
      box(chairX+side*.26,.67,chairZ,.061,.036,.24,'black');
      rod(chairX+side*.193,.625,chairZ-.162*face,chairX+side*.182,.994,chairZ-.203*face,.025,'fabric');
    }
    if(order%4===0)chairCover(box,rod,chairX,chairZ,face,order%8===0?'binderBlue':'binderWine');
    box(cx+.69,.32,cz,.48,.61,.66,finish);
    const hasDrawer=task==='drawer' || task==='deskDrawer';
    for(let i=0;i<(hasDrawer?2:3);i++){
      box(cx+.69,.14+i*.18,cz-.337*face,.46,.168,.026,finish);
      box(cx+.69,.17+i*.18,cz-.355*face,.14,.018,.024,'metal');
    }
    if(task){
      const action=hasDrawer?movable(cx+.69,.50,cz-.337*face,[
        [0,0,0,.46,.168,.026,finish],[0,.03,-.018*face,.14,.018,.024,'metal'],
        [0,-.066,.15*face,.42,.022,.31,'frame'],
        [-.20,.003,.15*face,.021,.132,.31,'plastic'],[.20,.003,.15*face,.021,.132,.31,'plastic']
      ],-.29*face,0,task==='drawer'):null;
      point(task,hasDrawer?'Осмотреть ящик':'Прочитать терминал',cx+(hasDrawer?.68:0),hasDrawer?.54:1.16,cz-(hasDrawer?.47:.36)*face,action);
    }
  };
  const shelf=(cx,cz,full,task=null)=>{
    shade(cx,cz,2.52,1.08);
    const width=1.86;
    box(cx,1.11,cz+.21*side,width,2.22,.04,top);
    const ends=(room==='301' || room==='302') && full?'archiveViolet':top;
    for(const dx of [-.91,.91])box(cx+dx,1.11,cz,.042,2.22,.47,ends);
    bounds(cx,cz,width,.48);
    for(let j=0;j<=5;j++){
      const h=.08+j*.42;box(cx,h,cz,width,.03,.48,top);
      if(j===5)continue;
      const sorted=(j+index)%4!==2;
      const n=full&&sorted?15:4+(j+index)%7;
      for(let k=0;k<n;k++){
        const px=cx-.81+k*.105,offset=((k*7+j*3+index)%5)*.008;
        const binder=['binderGreen','binderWine','binderBlue','binderGrey'][(Math.floor(k/4)+j+index)%4];
        box(px,h+.173-offset*.5,cz,.09,.31-offset,.302,binder);
        box(px,h+.205-offset,cz-.156*side,.06,.12,.007,'white');
        if(!satellite)box(px,h+.088,cz-.157*side,.024,.024,.008,'black');
      }
      if(!full || !sorted){
        const px=cx+.645;
        if(j<2){
          storageCarton(box,px,h+.015,cz-.015*side,side,.31,.33,j===0?.285:.209);
          if(n<=8)storageCarton(box,px-.383,h+.015,cz+.004*side,side,.31,.30,.251);
        }else{
          paperStack(box,px,h+.015,cz-.039*side,.33,.31,'binderWine',.06+j*.008);
          paperStack(box,px-.016,h+.097+j*.008,cz-.028*side,.31,.29,'binderBlue',.033);
        }
      }
    }
    if(task==='archive'){
      for(const dx of [-.54,0,.54]){
        storageCarton(box,cx+dx,2.195,cz,side,.48,.394,.33);
        box(cx+dx+.138,2.35,cz-.201*side,.034,.32,.01,'binderWine');
      }
    }
    if(task){
      const action=task==='cabinet'?movable(cx-.91,1.11,cz-.26*side,[
        [.46,0,0,.92,2.1,.035,top],[.85,-.06,-.035*side,.019,.15,.043,'metal']
      ],0,side*1.35):null;
      point(task,task==='archive'?'Изучить архив':'Осмотреть шкаф',cx,1.18,cz-.32*side,action);
    }
  };
  if(satellite){
    if((room==='301'||room==='302') && index%2===0)shelf(x,z,true);
    else if(room==='500' && index%3===0)shelf(x,z,false);
    else if(room==='306' || room==='505'){
      desk(x,z,side);
      deskScreen(box,x,z+.438*side,2.13,.42);
    }
    else desk(x,z,side);
    return;
  }
  if(room==='312'){
    // Four-way ceiling cassette next to the standard suspended luminaire.
    const cx=x+1.55,cz=z+.54*side;
    box(cx,3.089,cz,1.10,.058,1.10,'frame');
    box(cx,3.072,cz,.91,.08,.91,'white');
    box(cx,3.024,cz,.43,.018,.43,'plastic');
    for(let i=-5;i<=5;i++)box(cx,3.010,cz+i*.037,.413,.014,.017,'white');
    for(const offset of [-.333,.333]){
      box(cx+offset,3.027,cz,.075,.016,.65,'frame');
      box(cx,3.027,cz+offset,.65,.016,.075,'frame');
      box(cx+offset,3.013,cz,.023,.021,.62,'plastic');
      box(cx,3.013,cz+offset,.62,.021,.023,'plastic');
    }
    box(cx+.33,3.023,cz+.36,.017,.007,.017,'green');
  }
  const deskTask=room==='301'?'drawer':room==='500'?'terminal':
    ['311','414','509'].includes(room)?'deskDrawer':null;
  desk(x-1.65,z+.85*side,side,deskTask);
  if(room==='301'||room==='302'){
    shelf(x+1.6,z+.85*side,true);
    shelf(x+1.6,z-1.24*side,true);
  }else if(room==='401'){
    box(x+1.65,1.32,z+2.99*side,1.0,1.20,.20,'metal');
    box(x+1.65,1.35,z+2.87*side,.84,.88,.06,'frame');
    for(let i=0;i<5;i++){
      box(x+1.31+i*.155,1.42,z+2.82*side,.11,.31,.07,'white');
      box(x+1.31+i*.155,1.43,z+2.77*side,.075,.075,.08,'black');
      box(x+1.31+i*.155,1.595,z+2.786*side,.073,.018,.008,'binderGrey');
    }
    for(const offset of [-.25,.25]){
      rod(x+1.65+offset,1.92,z+2.99*side,x+1.65+offset,2.76,z+2.99*side,.028,'metal');
      box(x+1.65+offset,2.57,z+2.99*side,.085,.044,.08,'frame');
    }
    point('panel','Осмотреть электрощит',x+1.65,1.38,z+2.73*side);
  }else if(room==='505'){
    desk(x+.59,z+.85*side,side);
    for(const dx of [-1.65,.59]){
      desk(x+dx,z-2.75*side,-side);
      deskScreen(box,x+dx,z+1.28*side);
      deskScreen(box,x+dx,z-3.18*side);
    }
    box(x+2.14,1.56,z-.10*side,.37,3.12,.42,'plaster');bounds(x+2.14,z-.10*side,.37,.42);
    shelf(x+2.45,z+2.22*side,true,'archive');
  }else if(room==='304'){
    const cx=x+2.42,cz=z+1.72*side;
    shade(cx,cz,2.1,1.1);
    box(cx,1.06,cz+.239*side,1.58,2.12,.038,'white');
    for(const edge of [-.77,.77])box(cx+edge,1.06,cz,.038,2.12,.52,'white');
    for(const y of [.09,.57,1.04,1.51,2.1]){
      box(cx,y,cz,1.56,.034,.50,'white');
      if(y<2){box(cx-.50,y+.137,cz,.24,.244,.33,'binderGrey');box(cx-.19,y+.112,cz,.21,.205,.28,'wood');}
    }
    box(cx-.394,1.08,cz-.273*side,.768,2.03,.026,'white');
    box(cx-.067,1.05,cz-.305*side,.017,.165,.04,'metal');
    const open=movable(cx+.777,1.08,cz-.273*side,[
      [-.382,0,0,.762,2.03,.026,'white'],[-.704,-.03,-.032*side,.017,.165,.04,'metal']
    ],0,-1.47*side,false);
    point('storage','Осмотреть шкаф с расходниками',cx+.14,1.07,cz-.337*side,open);
    bounds(cx,cz,1.58,.52);
    shelf(x+1.77,z-1.08*side,false);
  }else if(room==='403'){
    shelf(x+1.55,z+1.55*side,true,'cabinet');
    lowCabinet(box,bounds,x+2.18,z-1.46*side,side,1.42,'plastic','stationery');
  }else if(room==='303'){
    desk(x+.63,z+.85*side,side);
    desk(x+.63,z+1.81*side,-side);
    deskScreen(box,x+.63,z+1.33*side,2.14,.28);
    shelf(x+2.57,z+.85*side,false);
  }else if(room==='306'){
    desk(x+.64,z+.85*side,side);
    deskScreen(box,x+.64,z+1.28*side,2.13,.51);
    deskScreen(box,x-1.65,z+1.28*side,2.13,.51);
    bench(box,bounds,shade,x+1.78,z-2.16*side,side,1.92);
  }else if(room==='311' || room==='509'){
    desk(x+1.57,z+.26*side,side);
    lowCabinet(box,bounds,x+2.23,z+2.20*side,side,1.68,'white','stationery');
  }else if(room==='312'){
    desk(x+1.69,z-.76*side,-side);
    shelf(x+2.28,z+2.23*side,false);
    fileLockers(box,bounds,x-.74,z+2.68*side,side);
  }else if(room==='313'){
    desk(x+1.64,z+.82*side,side,null,'white');
    openBookcase(box,bounds,x+1.74,z-1.41*side,side);
    const v=z+1.38*side;
    box(x+1.64,1.03,v,2.16,.46,.026,'glass');
    box(x+1.64,.8,v,2.17,.029,.053,'metal');
    box(x+1.64,1.27,v,2.17,.029,.053,'metal');
    for(const edge of [-1.06,1.06])box(x+1.64+edge,1.035,v,.033,.493,.047,'metal');
  }else if(room==='500'){
    shelf(x+2.35,z+1.85*side,true);
    desk(x+1.58,z-.95*side,-side);
    serverRack(box,bounds,shade,x+2.63,z-2.52*side,side);
  }else if(room==='510'){
    desk(x+1.62,z-.83*side,-side);
    // Narrow round support alongside the workstation in IMG_6369.
    const postX=x+2.88,postZ=z-.82*side;
    rod(postX,0,postZ,postX,3.12,postZ,.10,'white');
    for(const y of [0,3.064])rod(postX,y,postZ,postX,y+.056,postZ,.127,'plastic');
    shade(postX,postZ,.58,.58);
    bounds(postX,postZ,.255,.255);
    lowCabinet(box,bounds,x+2.09,z+1.90*side,side,2.14,'wood');
    for(const h of [1.50,1.93,2.35])box(x+2.09,h,z+1.93*side,2.16,.047,.35,'wood');
    box(x+1.65,1.61,z+1.92*side,.148,.172,.214,'binderGreen');
    box(x+1.82,1.62,z+1.93*side,.131,.189,.201,'binderGrey');
    for(const dx of [-1.05,1.05])box(x+2.09+dx,1.59,z+1.98*side,.038,1.57,.43,'wood');
    box(x+2.09,1.59,z+2.152*side,2.17,1.57,.032,'wood');
    // Alternating closed and open sections above the oak counter.
    box(x+2.09,1.923,z+1.93*side,.03,.81,.35,'wood');
    for(const [u,y] of [[1.56,2.14],[2.62,1.715]]){
      box(x+u,y,z+1.735*side,1.026,.394,.033,'wood');
      box(x+u,y-.139,z+1.705*side,.16,.017,.041,'metal');
    }
    paperStack(box,x+2.59,1.954,z+1.93*side,.39,.27,'binderGrey',.136);
  }else if(room==='415'){
    for(const dx of [.45,1.2,1.95,2.7]){
      serverRack(box,bounds,shade,x+dx,z+2.42*side,side);
      rod(x+dx,1.95,z+2.42*side,x+dx,2.82,z+2.42*side,.04,'black');
    }
    box(x+1.57,2.82,z+2.42*side,3.05,.105,.23,'metal');
    for(const dx of [.25,2.91])rod(x+dx,2.82,z+2.42*side,x+dx,3.12,z+2.42*side,.018,'metal');
    desk(x+1.53,z-.61*side,-side);
  }else if(room==='409'){
    copier(box,bounds,shade,x+2.25,z+2.14*side,side);
    lowCabinet(box,bounds,x+1.15,z+.33*side,side,1.50,'plastic','stationery');
  }else if(room==='Учебный зал'){
    const cx=x+1.56,cz=z+1.10*side;
    box(cx,2.50,cz+.34*side,2.39,.093,.13,'frame');
    box(cx,1.78,cz+.34*side,2.31,1.42,.022,'white');
    box(cx,1.069,cz+.34*side,2.34,.038,.045,'black');
    box(cx,3.015,cz-1.37*side,.40,.12,.294,'plastic');
    box(cx,2.936,cz-1.37*side,.292,.061,.215,'white');
    box(cx+.073,2.936,cz-1.26*side,.078,.050,.036,'black');
    for(const offset of [-.40,-1.47])bench(box,bounds,shade,cx,cz+offset*side,-side,2.02);
  }else if(floor===4 && index%3===1){
    desk(x+1.68,z+.33*side,side);
    copier(box,bounds,shade,x+2.59,z+2.20*side,side);
  }else if(floor===5 && index%3===2){
    desk(x+1.65,z+.31*side,side);
    shelf(x+2.22,z+2.31*side,false);
  }else if(index%3===0 || oak){
    shelf(x+2.35,z+1.85*side,false);
    desk(x+1.72,z-.86*side,-side);
  }else{
    desk(x+1.6,z-.25*side,-side);
  }
  if(index%2===0) {
    const wx=x-3, wz=z-1.95*side;
    box(wx,1.04,wz,.80,2.08,.54,'wood');
    for(const dx of [-.195,.195]){
      box(wx+dx,1.04,wz-.282*side,.38,2.02,.04,'wood');
      box(wx+dx*.38,1.02,wz-.312*side,.018,.16,.03,'metal');
    }
    bounds(wx,wz,.8,.54);
    const hide=point('hide','Спрятаться в шкафу',wx,1.22,wz-.32*side);
    hide.hideView={x:wx,y:(floor-3)*3.6+1.27,z:wz};
  }else {
    const hide=point('hide','Спрятаться под столом',x-1.65,.43,z+.31*side);
    hide.hideView={x:x-1.65,y:(floor-3)*3.6+.41,z:z+.60*side};
  }
  // The actual facade windows follow the room polygon in world.js.
  const outer=z+3.04*side;
  if(room==='510'||room==='313'||room==='311'){
    const px=x-2.99,pz=outer-.63*side;
    rod(px,.03,pz,px,.42,pz,.20,'wood');
    for(let k=0;k<12;k++){
      const a=k*2.39,b=.95+.35*Math.sin(k*8),ox=px+Math.cos(a)*.32,oz=pz+Math.sin(a)*.32;
      rod(px,.34,pz,px+.06*Math.cos(a),b,pz+.06*Math.sin(a),.011,'binderGreen');
      rod(px+.06*Math.cos(a),b,pz+.06*Math.sin(a),ox,b+.10,oz,.037,'binderGreen');
      rod(ox,b+.10,oz,ox+Math.cos(a)*.18,b-.025,oz+Math.sin(a)*.18,.018,'binderGreen');
    }
  }
}
