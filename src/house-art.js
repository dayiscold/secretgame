import * as T from 'three';
import {canvasMap,randomStream} from './winter-yard-art.js';

// Different scales for mortar, paint and the worn concrete aggregate.
function surface(seed,period,roughness,kind){
  const rand=randomStream(seed);
  const map=canvasMap(512,512,c=>{
    const p=c.createImageData(512,512);
    for(let i=0;i<512*512;i++){
      const x=i%512,y=i>>9;
      const n=rand()*22+6*Math.sin(x*.11+y*.08)*Math.sin(y*.055);
      const g=211+Math.floor(n);
      p.data.set([g+3,g+1,g-2,255],4*i);
    }
    c.putImageData(p,0,0);
    if(kind==='floor'){
      for(let i=0;i<28500;i++){
        c.fillStyle=['#342e2a72','#65534544','#fff7dbb2','#53555757'][i%4];
        c.fillRect(rand()*512,rand()*512,.6+3*rand(),.6+rand()*2.2);
      }
      for(let i=0;i<512;i+=128){
        c.fillStyle='#3c343240';c.fillRect(0,i,512,1);c.fillRect(i,0,1,512);
        c.fillStyle='#ffefd935';c.fillRect(0,i+1,512,1);c.fillRect(i+1,0,1,512);
      }
    }else if(kind==='paint'){
      for(let i=0;i<360;i++){
        const x=rand()*512,y=rand()*512,r=.7+rand()**4*9;
        const g=c.createLinearGradient(0,y,0,y+109);
        g.addColorStop(0,'#331e1085');g.addColorStop(1,'#56310b00');
        c.fillStyle=g;c.fillRect(x,y,.38*rand()+.32,88);
        for(let j=0;j<20;j++){
          c.fillStyle=j%3?'#44332539':'#e0ca9b31';
          c.fillRect(x+r*rand(),y+rand()*r*.8,r*rand()*.41,.7+r*rand()*.22);
        }
      }
    }else{
      for(let j=0;j<420;j++){
        const y=rand()*512;
        c.fillStyle='#42302024';c.fillRect(rand()*512,y,rand()*88,rand()*.8);
      }
      for(let i=0;i<512;i+=32)for(let y=0;y<512;y+=32){
        const shade=c.createRadialGradient(i,y,0,i,y,21);
        shade.addColorStop(0,'#26150196');shade.addColorStop(1,'#26110100');
        c.fillStyle=shade;c.fillRect(i-21,y-21,42,42);
      }
    }
  },true);
  const m=new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.0018,roughness,vertexColors:true});
  m.userData.period=period;
  return m;
}

export function buildingMaterials(){
  const frost=canvasMap(256,512,c=>{
    const r=randomStream(68),g=c.createLinearGradient(0,0,0,512);
    for(const [t,col] of [[0,'#18273c'],[.47,'#446287'],[.91,'#29405a'],[1,'#8190a4']])g.addColorStop(t,col);
    c.fillStyle=g;c.fillRect(0,0,256,512);
    for(let i=0;i<40;i++){
      c.fillStyle='#f7e5a331';c.fillRect(r()*256,285+r()*229,14,24);
    }
    for(let i=0;i<6700;i++){
      const x=r()*256,y=r()*512;
      c.fillStyle='rgba(212,235,255,'+(.07+r()*.26)+')';
      if(Math.min(x,256-x,512-y)<r()**3*77)c.fillRect(x,y,r()*5,1+r()*7);
    }
    for(let i=0;i<320;i++){
      c.fillStyle='#bfdff120';c.fillRect(r()*256,0,1,512*r());
    }
  });
  return {
    paint:surface(104,1.66,.58,'paint'),slab:surface(661,1.62,.68,'floor'),
    leather:surface(16,.92,.57,'leather'),frost:new T.MeshBasicMaterial({map:frost}),
    steel:new T.MeshStandardMaterial({roughness:.43,metalness:.38,vertexColors:true}),
    emit:new T.MeshBasicMaterial({vertexColors:true})
  };
}

// A single atlas for enamel plates, painted numbers and folded notices.
export function plaques(){
  const marks=[];
  function sign(x,y,z,w,h,angle,lines,bg='#292823',ink='#e6ca8e',type='Arial'){
    marks.push({x,y,z,w,h,angle,lines:Array.isArray(lines)?lines:[String(lines)],bg,ink,type});
  }
  function bake(root){
    if(!marks.length)return;
    const cols=8,size=256,rows=Math.ceil(marks.length/cols);
    const tex=canvasMap(cols*size,rows*size,c=>{
      marks.forEach(({lines,bg,ink,type,w,h},n)=>{
        c.save();c.translate(n%cols*size,Math.floor(n/cols)*size);
        c.scale(1,w/h);
        const high=h/w*size;
        if(bg){
          c.fillStyle=bg;c.fillRect(0,0,size,high);
          c.strokeStyle=ink;c.lineWidth=2;c.strokeRect(7,high*.078,242,high*.844);
          for(const px of [4,252]){
            c.fillStyle='#938569';c.beginPath();c.arc(px,high/2,2.1,0,Math.PI*2);c.fill();
          }
        }
        c.textAlign='center';c.textBaseline='middle';c.fillStyle=ink;
        c.font='bold '+Math.floor(high*.67/lines.length)+'px '+type;
        lines.forEach((text,i)=>c.fillText(text,128,high*(i+.54)/lines.length,222));
        c.restore();
      });
    });
    const p=[],uv=[],index=[],normals=[];
    marks.forEach(({x,y,z,w,h,angle},i)=>{
      const a=Math.sin(angle),b=Math.cos(angle);
      for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
        p.push(x+b*w*(u-.5),y+h*(v-.5),z-a*w*(u-.5));normals.push(a,0,b);
        uv.push((i%cols+.005+u*.99)/cols,1-(Math.floor(i/cols)+.005+(1-v)*.99)/rows);
      }
      const k=i*4;index.push(k,k+1,k+2,k,k+2,k+3);
    });
    const geo=new T.BufferGeometry();
    for(const [attr,list,n] of [['position',p,3],['normal',normals,3],['uv',uv,2]])
      geo.setAttribute(attr,new T.Float32BufferAttribute(list,n));
    geo.setIndex(index);
    root.add(new T.Mesh(geo,new T.MeshStandardMaterial({map:tex,alphaTest:.32,roughness:.61})));
  }
  return {sign,bake};
}
