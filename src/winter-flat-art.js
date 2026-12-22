import * as THREE from 'three';

// All prints and textiles are drawn locally. The source office photographs
// never enter this scene, including the calendar and family keepsakes.
export function winterSurfaces(year=1998){
  let seed=1998;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const TAU=Math.PI*2;
  function paint(size,draw,period=0,roughness=.82,bump=0){
    const c=document.createElement('canvas');
    c.width=c.height=size;
    const ctx=c.getContext('2d');
    draw(ctx,size);
    const map=new THREE.CanvasTexture(c);
    map.colorSpace=THREE.SRGBColorSpace;
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    map.anisotropy=4;
    const m=new THREE.MeshStandardMaterial({map,roughness,vertexColors:true,
      bumpMap:bump?map:null,bumpScale:bump});
    m.userData.period=period;
    return m;
  }
  function noise(ctx,n,count,alpha){
    ctx.save();ctx.globalAlpha=alpha;
    for(let i=0;i<count;i++){
      ctx.fillStyle=rand()<.5?'#382a16':'#ffffef';
      ctx.fillRect(rand()*n,rand()*n,1+rand()*2,1.3);
    }
    ctx.restore();
  }
  function rect(c,x,y,w,h,ink){c.fillStyle=ink;c.fillRect(x,y,w,h);}
  function dot(c,x,y,r,ink){
    c.fillStyle=ink;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
  }
  function line(c,x,y,u,v,w,ink){
    c.lineWidth=w;c.strokeStyle=ink;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
  }
  function polygon(c,points,ink){
    c.fillStyle=ink;c.beginPath();
    for(const [x,y] of points)c.lineTo(x,y);
    c.closePath();c.fill();
  }
  function wallpaper(ground,leaf,flower){
    return paint(512,(c,n)=>{
      rect(c,0,0,n,n,ground);
      for(let x=0;x<n;x+=64){
        rect(c,x,0,9,n,'#7e562016');rect(c,x+3,0,2,n,'#fffae033');
        rect(c,x+31,0,1,n,'#59463429');
      }
      for(let i=-1;i<5;i++)for(let j=-1;j<5;j++){
        c.save();c.translate(128*i+(j%2)*64,128*j+36);
        for(const s of [-1,1]){
          c.save();c.scale(s,1);
          c.lineWidth=1.6;c.strokeStyle=leaf;c.beginPath();c.moveTo(0,55);
          c.bezierCurveTo(29,36,51,2,18,-28);c.stroke();
          for(const [x,y,a] of [[15,35,.3],[23,21,-.5],[30,-7,.6],[10,-28,-1.2]]){
            c.save();c.translate(x,y);c.rotate(a);
            polygon(c,[[0,0],[6,-8],[16,-11],[13,-4]],leaf);c.restore();
          }
          c.restore();
        }
        for(let k=0;k<8;k++){
          c.rotate(TAU/8);
          c.fillStyle=flower;c.beginPath();c.ellipse(0,-12,4,11,0,0,TAU);c.fill();
        }
        dot(c,0,0,6,leaf);dot(c,0,0,3,ground);
        c.restore();
      }
      for(let i=0;i<180;i++)dot(c,rand()*n,rand()*n,4+rand()*27,'#56372106');
      rect(c,0,0,1,n,'#39210640');rect(c,1,0,1,n,'#ffffff3b');
      noise(c,n,18000,.094);
    },1.06,.87,.00058);
  }
  const kitchen=wallpaper('#d8cca9','#77795680','#bd794c88');
  const hall=wallpaper('#bb9c78','#73593f87','#8546326e');
  const room=wallpaper('#c4b397','#7c785b85','#895e697d');
  const oak=paint(512,(c,n)=>{
    rect(c,0,0,n,n,'#b48459');
    for(let i=0;i<2700;i++){
      const x=rand()*n,w=rand()*3;
      c.strokeStyle=rand()<.5?'#4b210d1c':'#f3d9aa19';c.lineWidth=.25+rand()*1.75;
      c.beginPath();c.moveTo(x,0);
      c.bezierCurveTo(x+w*2,132,x-w,352,x,n);c.stroke();
    }
    noise(c,n,8000,.1);
  },1.28,.43,.00042);
  const planks=paint(512,(c,n)=>{
    for(let row=0;row<8;row++){
      const y=row*64;
      rect(c,0,y,n,64,['#87563c','#86533a','#976248','#9b6b49','#815136'][row%5]);
      for(let i=0;i<190;i++){
        const v=rand()*64;
        rect(c,rand()*n,y+v,rand()*165,rand()*1.6,rand()<.5?'#f7d8ac28':'#41200e38');
      }
      rect(c,0,y,n,1.5,'#402918');rect(c,0,y+1.5,n,1,'#c69772');
      rect(c,(row*171)%512,y,1,64,'#482919');
    }
    noise(c,n,24000,.13);
  },1.28,.51,.0024);
  const lino=paint(512,(c,n)=>{
    for(let x=0;x<n;x+=128)for(let y=0;y<n;y+=128){
      rect(c,x,y,128,128,'#765845');rect(c,x+2,y+2,126,126,'#b88d65');
      rect(c,x+8,y+8,112,112,'#cda67e');
      rect(c,x+14,y+14,100,100,'#b28e6c');
      polygon(c,[[x+11,y+64],[x+64,y+11],[x+117,y+64],[x+64,y+117]],'#c5a180');
      dot(c,x+64,y+64,19,'#9b7958');dot(c,x+64,y+64,16,'#c3a489');
    }
    noise(c,n,30000,.18);
  },1.44,.55,.001);
  const tile=paint(256,(c,n)=>{
    for(let x=0;x<n;x+=64)for(let y=0;y<n;y+=64){
      rect(c,x,y,64,64,'#85775c');
      rect(c,x+1,y+1,63,63,'#e1ddc2');
      rect(c,x+2,y+2,61,61,rand()<.6?'#afc2ae':'#b8c5ae');
    }
    noise(c,n,3500,.08);
  },.6,.33,.0016);
  const cloth=paint(128,(c,n)=>{
    rect(c,0,0,n,n,'#e5e2d9');
    for(let i=0;i<n;i+=3){
      rect(c,0,i,n,1,'#47342a47');rect(c,i,0,1,n,'#4e2c1740');
    }
    noise(c,n,1400,.18);
  },.22,.96,.0011);
  const plaid=paint(256,(c,n)=>{
    rect(c,0,0,n,n,'#e1d8b7');
    for(let i=0;i<n;i+=64){
      rect(c,i,0,30,n,'#892e2896');rect(c,0,i,n,30,'#892e2896');
      rect(c,i+39,0,2,n,'#6846329e');rect(c,0,i+39,n,2,'#6846329e');
    }
    noise(c,n,5600,.11);
  },.52,.88,.00065);
  const carpet=paint(768,(c,n)=>{
    const gold='#d3ab6b',ivory='#eddfb3',red='#842b26',navy='#272833',rose='#bb6250';
    function medal(x,y,s){
      c.save();c.translate(x,y);c.scale(s,s);
      for(const [r,ink] of [[1,navy],[.95,gold],[.91,red],[.86,ivory],[.8,navy],[.55,rose],[.46,gold],[.42,red],[.3,navy],[.22,gold]]){
        const points=[];
        for(let k=0;k<32;k++){
          const a=k*TAU/32,rad=r*(k%2?75:k%4?90:100);
          points.push([Math.cos(a)*rad,Math.sin(a)*rad]);
        }
        polygon(c,points,ink);
      }
      for(let k=0;k<12;k++){
        c.rotate(TAU/12);
        polygon(c,[[0,47],[6,55],[0,62],[-6,55]],ivory);
        dot(c,0,33,2.4,gold);
      }
      c.restore();
    }
    rect(c,0,0,n,n,red);
    for(const [d,ink] of [[3,navy],[9,gold],[14,red],[24,ivory],[27,navy],[72,gold],[77,red],[90,ivory],[94,navy],[99,red]]){
      rect(c,d,d,n-2*d,n-2*d,ink);
    }
    for(let side=0;side<4;side++){
      for(let x=48;x<720;x+=48){
        medal(x,49,.24);dot(c,x+24,49,4,ivory);
        polygon(c,[[x,78],[x+8,84],[x,90],[x-8,84]],gold);
      }
      c.translate(n,0);c.rotate(Math.PI/2);
    }
    for(let x=144;x<706;x+=80)for(let y=144;y<706;y+=80){
      medal(x,y,.23);
      if(x<608 && y<608)medal(x+40,y+40,.12);
    }
    medal(384,384,2.50);medal(384,384,1.35);
    for(const x of [180,588])for(const y of [180,588])medal(x,y,.72);
    for(let i=0;i<n;i+=3)rect(c,0,i,n,1,'#25131e22');
    noise(c,n,55000,.16);
  },0,.98,.0017);
  const calendar=paint(512,(c,n)=>{
    rect(c,0,0,n,n,'#e0d9c4');
    const sky=c.createLinearGradient(0,0,0,222);
    sky.addColorStop(0,'#2b4460');sky.addColorStop(1,'#c2af96');
    rect(c,0,0,n,248,sky);dot(c,300,90,25,'#fbe6b2');
    for(let i=0;i<52;i++){
      const x=rand()*n,y=182+rand()*53,h=rand()*122+17;
      for(let k=0;k<5;k++)polygon(c,[[x-h*.16,y-k*h*.132],[x,y-(k+3)*h*.132],[x+h*.16,y-k*h*.132]],'#334a50');
    }
    rect(c,205,158,109,66,'#673d30');
    polygon(c,[[182,157],[262,114],[333,157]],'#ede1ca');
    rect(c,245,177,20,20,'#ffc469');
    polygon(c,[[0,213],[150,202],[325,225],[512,197],[512,240],[0,240]],'#b8c8d2');
    c.fillStyle='#952e1a';c.font='bold 43px Georgia';c.fillText(String(year),374,288);
    c.fillStyle='#292527';c.font='bold 34px Georgia';c.fillText('ДЕКАБРЬ',26,287);
    for(let i=0;i<7;i++){
      c.font='bold 20px Arial';c.fillStyle=i>4?'#b23224':'#252323';
      c.fillText(['ПН','ВТ','СР','ЧТ','ПТ','СБ','ВС'][i],24+i*71,322);
      c.font='bold 25px Arial';
      const start=(new Date(year,11,1).getDay()+6)%7;
      for(let cell=i;cell<start+31;cell+=7)if(cell>=start)c.fillText(String(cell-start+1),24+i*71,356+Math.floor(cell/7)*34);
    }
    noise(c,n,9000,.085);
  });
  const rotary=paint(256,(c,n)=>{
    dot(c,128,128,128,'#d7cdb5');dot(c,128,128,114,'#332823');
    c.font='bold 25px Arial';c.textAlign='center';
    for(let i=0;i<10;i++){
      const a=i*.49-.13,x=128+Math.cos(a)*86,y=128-Math.sin(a)*86;
      dot(c,x,y,19,'#c6c1a8');c.fillStyle='#23170e';c.fillText(String((i+1)%10),x,y+8);
    }
    dot(c,128,128,58,'#b3a995');dot(c,128,128,52,'#2e2925');dot(c,128,128,44,'#e5dbc6');
    c.fillStyle='#8c2f26';c.font='bold 16px Arial';c.fillText('01 02 03',128,134);
    line(c,195,170,215,191,8,'#b3a995');
  },0,.36);
  const shade=paint(64,(c,n)=>{
    const dark=c.createRadialGradient(32,32,1,32,32,32);
    dark.addColorStop(0,'rgba(18,9,5,.82)');dark.addColorStop(.63,'rgba(18,9,5,.41)');dark.addColorStop(1,'rgba(18,9,5,0)');
    rect(c,0,0,n,n,dark);
  });
  const shadow=new THREE.MeshBasicMaterial({map:shade.map,transparent:true,opacity:.83,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  return {kitchen,hall,room,oak,planks,lino,tile,cloth,plaid,carpet,calendar,rotary,shadow};
}
