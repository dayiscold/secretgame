import * as T from 'three';
import {canvasMap,randomStream} from './winter-yard-art.js';

export function legend(labels){
  return canvasMap(2048,1536,c=>{
    c.textAlign='center';c.textBaseline='middle';
    labels.forEach((text,i)=>{
      const x=i%4*512,y=Math.floor(i/4)*96;
      c.fillStyle=text.includes('№')?'#20405c':'#762d20';
      c.fillRect(x,y,512,96);
      c.strokeStyle=c.fillStyle='#ffeabd';c.lineWidth=3;
      c.strokeRect(x+7,y+6,498,84);
      c.font='bold 56px Arial';c.fillText(text.toUpperCase(),x+256,y+50,458);
    });
  });
}

export function decals(root,list,map){
  const xyz=[],uv=[],colors=[],index=[];
  for(const [x,y,z,w,h,a,u,v,du,dv,gain] of list){
    const n=xyz.length/3;
    for(const [i,j] of [[0,0],[1,0],[1,1],[0,1]]){
      xyz.push(x+Math.cos(a)*(i-.5)*w,y+(j-.5)*h,z-Math.sin(a)*(i-.5)*w);
      uv.push(u+i*du,1-v-(1-j)*dv);
      colors.push(gain,gain,gain);
    }
    index.push(n,n+1,n+2,n+2,n+3,n);
  }
  const geo=new T.BufferGeometry();
  for(const [k,p,size] of [['position',xyz,3],['uv',uv,2],['color',colors,3]])
    geo.setAttribute(k,new T.Float32BufferAttribute(p,size));
  geo.setIndex(index);
  root.add(new T.Mesh(geo,new T.MeshBasicMaterial({map,vertexColors:true})));
}

// World-space tracks, pooled light and contact shadows on a single snow sheet.
export function street(root,blocks,lights,small){
  const rand=randomStream(889);
  const surface=canvasMap(small?1536:3072,small?1344:2688,(c,w,h)=>{
    c.scale(w/240,h/210);c.translate(120,105);
    c.fillStyle='#d3d9e3';c.fillRect(-120,-105,240,210);
    for(let i=0;i<28000;i++){
      c.fillStyle=i%2?'#ffffff2e':'#3742641b';
      c.beginPath();c.ellipse(rand()*240-120,rand()*210-105,rand()*1.4,rand()*.41,.37,0,Math.PI*2);c.fill();
    }
    for(let k=0;k<23;k++){
      c.save();if(k%2)c.rotate(Math.PI/2);
      c.translate(0,-100+Math.floor(k/2)*18+rand()*5);
      for(const sign of [-1,1]){
        c.beginPath();
        for(let x=-121;x<=121;x+=.5)c.lineTo(x,sign*.84+Math.sin(x*.09+k)+.024*rand());
        for(const [t,col] of [[2.3,'#45434626'],[.27,'#27293336'],[.15,'#2729355a']]){
          c.setLineDash(t<.2?[.07,.08]:[]);c.lineWidth=t;c.strokeStyle=col;c.stroke();
        }
      }
      c.restore();
    }
    for(const {x,z,kind} of blocks){
      if(kind!=='van')continue;
      c.fillStyle='#19213760';
      for(let j=0;j<20;j++){
        c.save();c.translate(x-1.6+j*.11+(j%2)*.22,z+1.6+j*.42+rand()*.11);
        c.rotate(rand()*.4-.32);
        c.beginPath();c.ellipse(0,0,.079,.153,0,0,Math.PI*2);c.fill();c.restore();
      }
    }
    c.shadowColor='#080c22';c.shadowBlur=w/230;
    c.fillStyle='#141d35cc';
    for(const {x,z,w,d} of blocks){
      c.fillRect(x-w/2,z-d/2,w,d);
      if(w>2&&d>2)c.fillRect(x-w/2+.5,z-d/2+.35,w,d);
    }
    c.shadowBlur=0;
  });
  const grain=canvasMap(256,256,c=>{
    const data=c.createImageData(256,256);
    for(let i=0;i<data.data.length;i+=4){
      const g=95+rand()*65;data.data.set([g,g,g,255],i);
    }
    c.putImageData(data,0,0);
  },true);
  if(grain){grain.repeat.set(56,49);grain.colorSpace=T.NoColorSpace;}
  const floor=new T.PlaneGeometry(240,210,240,210).rotateX(-Math.PI/2);
  const pos=floor.attributes.position,colors=[];
  const warm=new T.Color(0xff9a41),cold=new T.Color(0x9fe5ff),tint=new T.Color();
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i);
    pos.setY(i,-.024+.019*Math.sin(x*1.7+z*.71)+.016*rand());
    tint.setScalar(.61+.14*rand());
    for(const l of lights){
      const r2=(l.x-x)**2+(l.z-z)**2;
      if(r2<l.r*l.r)tint.add((l.cold?cold:warm).clone().multiplyScalar(4.2*(1-Math.sqrt(r2)/l.r)**2));
    }
    colors.push(tint.r,tint.g,tint.b);
  }
  floor.setAttribute('color',new T.Float32BufferAttribute(colors,3));floor.computeVertexNormals();
  const ground=new T.Mesh(floor,new T.MeshStandardMaterial({map:surface,vertexColors:true,
    roughness:.74,bumpMap:grain,bumpScale:.048}));
  ground.receiveShadow=true;root.add(ground);
}

export function snowfall(root,small){
  const rand=randomStream(839);
  const flakes=new Float32Array((small?3200:6400)*3);
  for(let i=0;i<flakes.length;i++)flakes[i]=rand()*40;
  const sky=new T.BufferGeometry(),clock={value:0},center={value:new T.Vector2()};
  sky.setAttribute('position',new T.BufferAttribute(flakes,3));
  const snow=new T.Points(sky,new T.ShaderMaterial({
    uniforms:{clock,center},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float clock;
      uniform vec2 center;
      varying float strength;
      void main(){
        float s=fract(position.x*1.724);
        vec3 p=position;
        p.y=mod(p.y-clock*(.84+s*1.16),14.);
        p.x+=.87*clock+.46*sin(.65*clock+position.y);
        p.xz=mod(p.xz-center+20.,40.)-20.;
        float fade=1.-smoothstep(14.,20.,length(p.xz));
        p.xz+=center;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((10.+s*21.)/max(-mv.z,.15),1.,7.);
        strength=fade*(.2+.49*s)*smoothstep(.2,1.3,-mv.z);
      }`,
    fragmentShader:`
      varying float strength;
      void main(){
        vec2 p=gl_PointCoord-.5;
        p.x+=p.y*.48;
        gl_FragColor=vec4(.71,.81,1.,(1.-smoothstep(.03,.5,length(p)))*strength);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  snow.frustumCulled=false;root.add(snow);
  return (time,x,z)=>{clock.value=time;center.value.set(x,z);};
}
