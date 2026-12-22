import * as T from 'three';

export function randomStream(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

export function canvasMap(w,h,paint,repeat=false){
  if(typeof document==='undefined')return null;
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  const ctx=c.getContext('2d');
  if(!ctx?.createLinearGradient?.(0,0,1,1))return null;
  paint(ctx,w,h);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  if(repeat)map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=4;
  return map;
}

// The individual recesses, sashes and sills are geometry. Each pane looks
// into a different section of this atlas of curtain folds and reflected sky.
export function windows(){
  const rand=randomStream(1998);
  return canvasMap(1024,512,c=>{
    for(let i=0;i<8;i++){
      c.save();c.translate(i%4*256,Math.floor(i/4)*256);
      c.beginPath();c.rect(0,0,256,256);c.clip();
      const shade=c.createLinearGradient(0,0,26,256);
      shade.addColorStop(0,['#213044','#27384b','#1f2b34','#142336','#c9824e','#687278','#855644','#d6ae6e'][i]);
      shade.addColorStop(.38,['#111d29','#17202b','#161f28','#111927','#ffdda3','#cfdee4','#f39e5e','#f9d38c'][i]);
      shade.addColorStop(1,i>3?'#3b2420':'#080e13');
      c.fillStyle=shade;c.fillRect(0,0,256,256);
      if(i>3){
        c.fillStyle='#23181988';c.fillRect(0,48,256,5);
        c.fillRect(20,68,71,188);
        c.fillStyle='#120e10aa';c.fillRect(26,73,3,155);
        c.fillRect(127,0,2,70);
        c.fillStyle='#fff9dc';c.beginPath();c.ellipse(128,70,23,11,0,0,Math.PI*2);c.fill();
      }
      for(let x=0;x<256;x+=2){
        if(i%3 && x>93 && x<172)continue;
        const weight=.5+.4*Math.sin(x*.17)+.1*Math.sin(x*.54);
        c.fillStyle='rgba(20,13,16,'+(.14+.46*weight)+')';c.fillRect(x,0,2,256);
      }
      for(let k=0;k<110;k++){
        c.fillStyle='rgba(10,12,16,'+rand()*.16+')';c.fillRect(256*rand(),0,1+rand()*2,179*rand());
      }
      c.restore();
    }
  });
}

export function plaster(){
  const rand=randomStream(8731);
  return canvasMap(512,512,c=>{
    const data=c.createImageData(512,512);
    for(let i=0;i<512*512;i++){
      const x=i%512,y=i>>9;
      const grain=203+rand()*45+Math.sin(y*.086+x*.026)*6+Math.sin(x*.17)*Math.cos(y*.11)*8;
      data.data.set([grain,grain-2,grain-8,255],i*4);
    }
    c.putImageData(data,0,0);
    for(let i=0;i<950;i++){
      const x=rand()*512,y=rand()*512;
      const gradient=c.createLinearGradient(0,y,0,y+147);
      gradient.addColorStop(0,'rgba(51,43,33,.083)');gradient.addColorStop(1,'rgba(53,42,37,0)');
      c.fillStyle=gradient;c.fillRect(x,y,rand()*8,152);
    }
  },true);
}

export function signage(){
  const rand=randomStream(348);
  return canvasMap(1024,512,c=>{
    c.fillStyle='#f6e2ae';c.fillRect(0,0,1024,192);
    c.strokeStyle='#9f331d';c.lineWidth=7;c.strokeRect(8,8,1008,176);
    c.textAlign='center';c.textBaseline='middle';
    c.font='900 96px Arial';c.fillStyle='#ad291e';
    c.fillText('ПРОДУКТЫ',344,75,627);
    c.font='bold 41px Arial';c.fillText('К Р У Г Л О С У Т О Ч Н О',343,145,621);
    c.fillStyle='#8c2619';c.fillRect(682,14,330,166);
    c.fillStyle='#ffebae';c.font='900 122px Arial';c.fillText('24 ч',846,101,304);
    for(let i=0;i<4;i++){
      const x=i*256;
      c.fillStyle=['#7b2c1e','#193444','#e4d6aa','#1c464a'][i];c.fillRect(x,192,256,320);
      c.fillStyle=i===2?'#322518':'#f1cb85';
      c.font='bold 53px Georgia';
      c.fillText(['СОКИ','МОРОЖЕНОЕ','ХЛЕБ','ЛИМОНАД'][i],x+128,246,232);
      c.beginPath();c.arc(x+128,370,75,0,Math.PI*2);c.fill();
      c.fillStyle=['#9c4019','#4178a3','#e5ad5d','#31754e'][i];
      c.beginPath();c.ellipse(x+128,367,63,38,-.6,0,Math.PI*2);c.fill();
      c.fillStyle='#421e13';c.font='900 48px Arial';c.fillText(['3 р.','2 р.','1,50','4 р.'][i],x+128,376);
    }
    for(let i=0;i<14000;i++){
      c.fillStyle='rgba(39,23,17,'+rand()*.27+')';
      c.fillRect(rand()*1024,rand()*512,1+rand()*4,rand()*3);
    }
  });
}

// Backlit floral paper with faded edges. It lives on the far wall of the
// apartment, leaving four metres of parallax for the lamp and furniture.
export function paper(){
  const rand=randomStream(75);
  return canvasMap(768,512,c=>{
    const g=c.createRadialGradient(330,177,6,330,177,435);
    g.addColorStop(0,'#fff6b8');g.addColorStop(.46,'#ffc980');
    g.addColorStop(.8,'#c58148');g.addColorStop(1,'#734832');
    c.fillStyle=g;c.fillRect(0,0,768,512);
    for(let i=0;i<34;i++){
      const x=i*24;
      c.fillStyle='#62251024';c.fillRect(x,0,1.3,512);
      for(let j=0;j<12;j++){
        const y=j*48+24*(i%2);
        for(const k of [-1,1]){
          c.fillStyle='#83432d33';
          c.beginPath();c.ellipse(x+12+k*3,y,2,6,k*.56,0,Math.PI*2);c.fill();
        }
      }
    }
    for(let i=0;i<62000;i++){
      c.fillStyle='rgba(54,27,10,'+rand()*.16+')';c.fillRect(rand()*768,rand()*512,2,1.5);
    }
  });
}

export function hatch(){
  const rand=randomStream(994);
  return canvasMap(768,384,c=>{
    const g=c.createLinearGradient(0,0,45,384);
    g.addColorStop(0,'#ffe2a1');g.addColorStop(.33,'#f3c776');g.addColorStop(1,'#663924');
    c.fillStyle=g;c.fillRect(0,0,768,384);
    for(let i=0;i<1000;i++){
      c.fillStyle='rgba(55,39,26,'+rand()*.24+')';c.fillRect(rand()*768,0,rand()*1.7,rand()*176);
    }
    c.save();c.translate(226,177);c.rotate(-.045);
    c.fillStyle='#432e1f66';c.fillRect(-144,-115,319,254);
    c.fillStyle='#e3d6af';c.fillRect(-150,-120,316,249);
    c.fillStyle='#422414';c.font='bold 33px Georgia';c.fillText('СЕГОДНЯ',-88,-78);
    c.strokeStyle='#7b694a';c.lineWidth=2;
    for(let i=0;i<4;i++){
      const y=-33+i*45;
      c.font='italic 29px Georgia';c.fillText(['Молоко','Батон','Сахар','Чай'][i],-131,y);
      c.fillText(['4–50','2–00','6–00','8–50'][i],62,y);
      c.beginPath();c.moveTo(-137,y+6);c.lineTo(153,y+6);c.stroke();
    }
    c.restore();c.translate(575,179);c.rotate(.029);
    c.fillStyle='#dbd4a9';c.fillRect(-124,-85,248,170);
    c.fillStyle='#7a241a';c.textAlign='center';c.font='900 33px Arial';
    c.fillText('НОЧЬЮ',0,-43);c.fillText('СТУЧАТЬ',0,2);c.fillText('В ОКОШКО',0,48);
  });
}

export function snowSurface(small,contacts){
  const n=small?1024:2048;
  return canvasMap(n,n,(c,w,h)=>{
    const rand=randomStream(2212);
    const data=c.createImageData(w,h);
    let k=0;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const value=220+rand()*33-11*Math.sin(x*.076)*Math.cos(y*.069);
      data.data[k++]=value-13;data.data[k++]=value-6;data.data[k++]=value;data.data[k++]=255;
    }
    c.putImageData(data,0,0);
    c.scale(w/44,h/22);c.translate(22,20.5);
    function wash(x,z,rx,rz,color){
      c.save();c.translate(x,z);c.scale(rx,rz);
      const g=c.createRadialGradient(0,0,.03,0,0,1);
      g.addColorStop(0,color);g.addColorStop(1,'#17223900');
      c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
    }
    for(let i=-22;i<22;i+=.3){
      wash(i,-19,.98,1.66,'#27304276');wash(i,0,.9,1.26,'#1c243863');
      wash(i,-10,.54,1.74,'#69635b65');
    }
    for(let z=0;z>-19;z-=.26)wash(0,z,1.67,.61,'#67605349');
    for(const lane of [-1,1]){
      for(let i=0;i<590;i++){
        const x=i*.076-22,z=-10+lane*.76+.22*Math.sin(x*.29)+.046*rand();
        c.fillStyle='rgba(44,40,44,'+(.08+rand()*.24)+')';
        c.fillRect(x,z,.048,.207);c.fillRect(x,z+.075,.084,.023);
      }
    }
    for(let i=0;i<3100;i++){
      const x=rand()*44-22,z=-10+rand()*2.2-1;
      c.fillStyle='rgba(63,49,42,'+.34*rand()+')';
      c.fillRect(x,z,rand()*.043,rand()*.032);
    }
    for(let track=0;track<11;track++){
      const turn=track>=4;
      const offset=rand()*1.5-.75;
      for(let i=0;i<34;i++){
        const x=turn?-12+i*.48:offset+.31*Math.sin(i*.27);
        const z=turn?-10+offset:-18.5+i*.56;
        c.save();c.translate(x+rand()*.09,z+rand()*.118);c.rotate((turn?-Math.PI/2:0)+rand()*.46-.23);
        const foot=i%2?.1:-.1;
        c.fillStyle='rgba(54,46,43,'+(.07+rand()*.29)+')';
        c.beginPath();c.ellipse(foot,0,.052,.086,0,0,Math.PI*2);c.fill();
        c.fillRect(foot-.042,.088,.084,.065);c.restore();
      }
    }
    for(const [x,z,a,b] of contacts){
      wash(x,z,a*.91+.53,b*.91+.45,'#0e101dfa');
      wash(x+.25,z+.15,a*.96+.74,b*.96+.66,'#142130ce');
      if(a>4){
        for(const side of [-1,1])for(const k of [-1,1]){
          wash(x+side*1.37,z+k*.79,.42,.29,'#090d17fe');
          wash(x+side*1.37,z+k*.79,.61,.41,'#152230e8');
        }
      }
    }
  });
}
