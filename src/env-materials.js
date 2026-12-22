import * as THREE from 'three';
import { stormClock, stormFlash } from './weather.js';
import { workstationMaterials } from './office-details.js';

function canvasTexture(size, draw, colorSpace=THREE.SRGBColorSpace) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = colorSpace;
  tex.anisotropy = 4;
  return tex;
}

function repeatPixels(size, data, colorSpace=THREE.NoColorSpace) {
  const tex=new THREE.DataTexture(data,size,size);
  tex.colorSpace=colorSpace;
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.magFilter=THREE.LinearFilter;
  tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;
  tex.anisotropy=4;
  tex.needsUpdate=true;
  return tex;
}

// Generate a matched albedo and finish in one pass so pores and bevels catch
// light where they are visible. R is height and G is perceptual roughness.
function panelMaps(kind,random) {
  // IMG_6335 / 6343: a grey insert interrupts the pale tiled floor.
  // Approximate rhythm: one 40 cm square per 2 m. Ceiling panels are 60 cm.
  const tile=kind==='tile', pitch=tile?96:256, size=tile?pitch*5:pitch;
  const color=new Uint8Array(size*size*4), heights=new Uint8Array(color.length);
  const tones=Array.from({length:25},()=>random()*8-4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=4*(x+y*size),u=x%pitch,v=y%pitch;
    const edge=Math.min(u,v,pitch-u,pitch-v);
    let r,g,b,h,rough;
    if(tile){
      const index=Math.floor(x/pitch)+5*Math.floor(y/pitch);
      const grey=index===12;
      const fleck=random();
      const grit=fleck<.04?-25:fleck>.98?19:0;
      const tone=tones[index]+grit+random()*11-5;
      r=(grey?112:182)+tone; g=(grey?113:175)+tone; b=(grey?112:162)+tone;
      h=162+grit*.28+random()*5; rough=106+random()*14+Math.abs(grit);
      if(edge===1){r-=7;g-=7;b-=7;h=135;rough=133;}
      if(edge===0){r=116;g=111;b=101;h=43;rough=214;}
    }else{
      const pore=random()<.057;
      const grain=random()*13-6-(pore?36:0);
      r=191+grain;g=192+grain;b=184+grain;
      h=145+grain*1.35;rough=pore?245:226;
      // The white T-bar sits just below the mineral fibre, with a dark reveal.
      if(edge<=4){
        const trim=edge===4?114:edge===3?164:183;
        r=trim;g=trim+2;b=trim-3;
        h=edge===4?64:edge===3?183:208;
        rough=edge===4?212:153;
      }
    }
    color[i]=r;color[i+1]=g;color[i+2]=b;color[i+3]=255;
    heights[i]=h;heights[i+1]=rough;heights[i+3]=255;
  }
  const map=repeatPixels(size,color,THREE.SRGBColorSpace), finish=repeatPixels(size,heights);
  if(tile){
    map.repeat.setScalar(.5);
    finish.repeat.copy(map.repeat);
  }
  return {map,finish};
}

function surface(kind) {
  let seed = 41;
  const random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
  const colors = {
    wood:'#957451', plaster:'#bcbbae', vinyl:'#928a80', fabric:'#424644',
    stairWall:'#b5b4a9', stairTread:'#85847d',
  };
  const panels = kind==='tile' || kind==='ceiling' ? panelMaps(kind,random) : null;
  const map = panels?.map ?? canvasTexture(256, (ctx, n) => {
    ctx.fillStyle = colors[kind];
    ctx.fillRect(0,0,n,n);
    for (let i=0; i<27000; i++) {
      ctx.fillStyle = random()>.5 ? 'rgba(255,255,255,.065)' : 'rgba(12,10,7,.065)';
      ctx.fillRect(random()*n, random()*n, 1 + random()*2, 1);
    }
    if(kind==='stairTread'){
      const aggregate=['#6c6d68','#a19e92','#939085','#777771'];
      for(let i=0;i<3200;i++){
        ctx.fillStyle=aggregate[Math.floor(random()*aggregate.length)];
        ctx.fillRect(random()*n,random()*n,.6+random()*1.8,.7+random()*1.4);
      }
    }
    if (kind==='wood' || kind==='vinyl') {
      for (let i=0; i<2400; i++) {
        ctx.strokeStyle = random()>.5 ? 'rgba(240,219,182,.12)' : 'rgba(46,27,19,.13)';
        const x=random()*n, y=random()*n;
        ctx.beginPath(); ctx.moveTo(x,y);
        ctx.bezierCurveTo(x+2,y+20,x-2,y+34,x,y+random()*84); ctx.stroke();
      }
      if (kind==='vinyl') {
        ctx.fillStyle='rgba(53,50,45,.4)';
        for(let i=0;i<4;i++){ctx.fillRect(i*64,0,1,256);ctx.fillRect(i*64,(i*97)%256,64,1);}
      }
    }
  });
  const roughness={wood:.64,vinyl:.56,plaster:.93,stairTread:.78,fabric:.96};
  const relief={plaster:.00042,vinyl:.0023,tile:.0025,ceiling:.0041,stairWall:.00065,stairTread:.0025,
    wood:.0014,fabric:.00065};
  const mat = new THREE.MeshStandardMaterial({
    map,roughness:panels?1:roughness[kind]??.84,roughnessMap:panels?.finish??null,
    bumpMap:panels?.finish??map,bumpScale:relief[kind]??.004,
  });
  const frequency = {ceiling:1/.6,tile:.5,vinyl:1/2.4,wood:1.55,stairTread:2.4,stairWall:2.8,fabric:4}[kind]??1;
  mat.onBeforeCompile = shader => {
    if(kind==='plaster'){
      // Continuous projection across adjacent lintels, wall panels and aprons.
      // Keep the 26 cm paint sample at the same scale on pivoting secret doors.
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
        varying float wallHeight;
      `).replace('#include <uv_vertex>', `#include <uv_vertex>
        mat4 wallMatrix=modelMatrix;
        #ifdef USE_INSTANCING
          wallMatrix=wallMatrix*instanceMatrix;
        #endif
        vec3 wallPoint=(wallMatrix*vec4(position,1.)).xyz;
        vec3 wallNormal=normalize(mat3(wallMatrix)*normal);
        wallHeight=mod(wallPoint.y+.1,3.6)-.1;
        vec2 paintUv=abs(wallNormal.y)>.5 ? wallPoint.xz :
          vec2(dot(wallPoint.xz,vec2(wallNormal.z,-wallNormal.x)),wallPoint.y);
        vMapUv=paintUv*(1./.26);
        vBumpMapUv=vMapUv;
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv=vMapUv;
        #endif
      `);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        varying float wallHeight;
      `).replace('#include <map_fragment>', `#include <map_fragment>
        float baseShadow=1.-smoothstep(.10,.36,wallHeight);
        float ceilingShadow=smoothstep(2.84,3.14,wallHeight);
        diffuseColor.rgb*=1.-.33*baseShadow-.23*ceilingShadow;
      `);
      return;
    }
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
    #ifdef USE_INSTANCING
      vec3 dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vec2 span=abs(normal.x)>.5?dims.zy:(abs(normal.y)>.5?dims.xz:dims.xy);
      vMapUv=uv*span*${frequency.toFixed(5)};
      vBumpMapUv=vMapUv;
      #ifdef USE_ROUGHNESSMAP
        vRoughnessMapUv=vMapUv;
      #endif
    #endif`);
  };
  mat.customProgramCacheKey=()=>kind;
  return mat;
}

function glazing(exterior){
  const material=new THREE.MeshPhysicalMaterial({
    color:exterior?0x9caab2:0xb1c1bf,roughness:.13,metalness:0,
    transparent:true,opacity:.08,depthWrite:false,ior:1.52,
    clearcoat:.55,clearcoatRoughness:.16
  });
  if(exterior)material.name='office-exterior-glazing';
  material.onBeforeCompile=shader=>{
    shader.uniforms.stormClock=stormClock;
    shader.uniforms.stormFlash=stormFlash;
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec3 vGlazingPosition;
      `).replace('#include <begin_vertex>',`#include <begin_vertex>
      vec4 glassPosition=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        glassPosition=instanceMatrix*glassPosition;
      #endif
      vGlazingPosition=(modelMatrix*glassPosition).xyz;
      `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vGlazingPosition;
      uniform float stormClock;
      uniform float stormFlash;
      `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      float incidence=abs(dot(normal,normalize(vViewPosition)));
      diffuseColor.a+=.42*pow(1.-incidence,4.);
      ${exterior?`
        float paneX=(vGlazingPosition.x*.86+vGlazingPosition.z)*34.;
        float paneY=vGlazingPosition.y;
        float seed=fract(sin(floor(paneX)*52.187)*43758.5453);
        float streamY=fract(paneY*(.75+seed*.31)+stormClock*(.19+seed*.38)+seed*15.);
        float streamX=fract(paneX)-(.14+seed*.71)+sin(paneY*7.+seed*21.)*.03;
        float edge=max(fwidth(streamX),.011);
        float track=1.-smoothstep(edge*.14,edge*.87+.048,abs(streamX));
        float streak=track*smoothstep(.45,.88,streamY)*(1.-smoothstep(.93,.99,streamY));
        float bead=track*(1.-smoothstep(.018,.064,abs(streamY-.92)));
        // Condensation clings to the pane between faster rivulets. Use the
        // continuous coordinate for derivatives to avoid seams at cell edges.
        vec2 droplet=vec2(paneX*.68,paneY*21.);
        float fogSeed=fract(sin(dot(floor(droplet),vec2(31.3,17.91)))*13652.34);
        vec2 center=vec2(.24+.54*fogSeed,.28+.44*fract(fogSeed*13.));
        vec2 offset=(fract(droplet)-center)*vec2(1.45,1.);
        float aa=fwidth(droplet.y)+fwidth(droplet.x);
        float edgeDrop=length(offset)-.049-.123*fogSeed;
        float speck=(1.-smoothstep(-.02,.04+aa*.39,edgeDrop))*(1.-smoothstep(.17,.55,aa));
        float wet=(streak*.56+bead*.71)*step(.44,seed)+speck*.63;
        diffuseColor.a=clamp(diffuseColor.a+wet*(.21+stormFlash*.2),0.,.66);
        roughnessFactor=mix(roughnessFactor,.24,wet);
        normal=normalize(normal+vec3(streamX*wet*.68+offset.x*speck,bead*.025+speck*offset.y,0.));
        float glint=speck*smoothstep(-.12,.12,offset.y);
        totalEmissiveRadiance+=vec3(.11,.18,.27)*(wet+glint*2.)*(.13+stormFlash*.9);
      ` : ''}
      `);
  };
  material.customProgramCacheKey=()=>exterior?'exterior-glazing':'partition-glazing';
  return material;
}

// A 2.4 m repeat contains twelve strips of staggered 20 × 120 cm boards.
const boardWidth=64, boardLength=384, floorSize=2*boardLength;
function eachBoard(draw){
  for(let x=0;x<floorSize;x+=boardWidth){
    const strip=x/boardWidth;
    const offset=(strip*149)%boardLength;
    for(let y=offset-boardLength;y<floorSize;y+=boardLength){
      // Both halves of a board split by the texture boundary use the same cut.
      draw(x,y,strip+(y===offset?12:0));
    }
  }
}

function floorBoards(image){
  const texture=canvasTexture(floorSize,ctx=>{
    eachBoard((x,y,index)=>{
      const tint=(index*17%23-11)/186;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x,y,boardWidth,boardLength);
      ctx.clip();
      ctx.translate(x+boardWidth/2,y+boardLength/2);
      ctx.rotate(.26+(index%2)*Math.PI);
      ctx.drawImage(image,-256+(index*53%241)-120,-256,512,512);
      ctx.restore();
      ctx.fillStyle=tint>0?'#eadfc7':'#392d21';
      ctx.globalAlpha=Math.abs(tint);
      ctx.fillRect(x,y,boardWidth,boardLength);
      ctx.globalAlpha=1;
      ctx.fillStyle='rgba(44,37,32,.39)';
      ctx.fillRect(x,y,1,boardLength);
      ctx.fillRect(x,y,boardWidth,1);
      ctx.fillStyle='rgba(244,235,219,.14)';
      ctx.fillRect(x+1,y+1,1,boardLength-1);
      ctx.fillRect(x+1,y+1,boardWidth-1,1);
    });
  });
  texture.repeat.setScalar(1/2.4);
  return texture;
}

// Correct the very different exposures of the four office samples. Retain
// the grain, without baking the photograph's directional light into the wall.
function photoAlbedo(image,kind){
  const [r,g,b,gain]={
    plaster:[189,187,177,.14],
    wood:[148,105,64,2.1],
    doors3:[95,70,48,1.08],
    vinyl:[149,141,130,.94],
  }[kind];
  return canvasTexture(kind==='plaster'?256:512,(ctx,n)=>{
    ctx.drawImage(image,0,0,n,n);
    const sample=ctx.getImageData(0,0,n,n),pixels=sample.data;
    let sum=0;
    for(let i=0;i<pixels.length;i+=4)sum+=pixels[i]+2*pixels[i+1]+pixels[i+2];
    const mean=sum/pixels.length;
    for(let i=0;i<pixels.length;i+=4){
      const lum=(pixels[i]+2*pixels[i+1]+pixels[i+2])*.25;
      const detail=(lum-mean)*gain;
      pixels[i]=r+detail;
      pixels[i+1]=g+detail;
      pixels[i+2]=b+detail;
    }
    ctx.putImageData(sample,0,0);
  });
}

function photoFinish(image,kind){
  const plaster=kind==='plaster', floor=kind==='vinyl';
  return canvasTexture(floor?floorSize:256,(ctx,n)=>{
    ctx.drawImage(image,0,0,n,n);
    const finish=ctx.getImageData(0,0,n,n);
    const {data}=finish;
    const mid={plaster:187,wood:111,doors3:74,vinyl:142}[kind];
    for(let i=0;i<data.length;i+=4){
      const value=data[i]*.21+data[i+1]*.72+data[i+2]*.07-mid;
      data[i]=128+value*(plaster?4:floor?.4:.52);
      data[i+1]=(plaster?237:floor?194:188)-value*(plaster?1.8:.69);
      data[i+2]=0;
    }
    ctx.putImageData(finish,0,0);
    if(floor){
      // Recessed joints and fine scuffs scatter more light than the laminate.
      ctx.fillStyle='rgb(52,251,0)';
      eachBoard((x,y)=>{
        ctx.fillRect(x,y,1,boardLength);
        ctx.fillRect(x,y,boardWidth,1);
      });
      ctx.lineWidth=.85;
      ctx.strokeStyle='rgba(117,251,0,.60)';
      for(let i=0;i<85;i++){
        const x=58+(i*137)%650,y=58+(i*357)%650;
        ctx.beginPath();
        ctx.arc(x,y,18+i%37,i,i+.25+(i%7)*.09);
        ctx.stroke();
      }
    }
  },THREE.NoColorSpace);
}

function brushedMetal(){
  const grain=canvasTexture(128,(ctx,n)=>{
    ctx.fillStyle='rgb(128,197,0)';
    ctx.fillRect(0,0,n,n);
    for(let i=0;i<1900;i++){
      const x=(i*37.27)%n,y=(i*15.37)%n,length=7+(i*5.7)%48;
      ctx.fillStyle=i%3?'rgba(130,250,0,.68)':'rgba(126,91,0,.7)';
      ctx.fillRect(x,y,length,.77);
      if(x+length>n)ctx.fillRect(x-n,y,length,.77);
    }
  },THREE.NoColorSpace);
  // Align polishing lines with the long axis of a rail or extrusion. Vary
  // roughness only, so thin handles do not need extra normal map samples.
  const orient=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      mat3 brushedAxes=mat3(modelMatrix);
      #ifdef USE_INSTANCING
        brushedAxes=mat3(instanceMatrix);
      #endif
      vec3 dims=vec3(length(brushedAxes[0]),length(brushedAxes[1]),length(brushedAxes[2]));
      vec2 span=abs(normal.x)>.5 ? dims.zy : (abs(normal.y)>.5 ? dims.xz : dims.xy);
      vec2 grainUv=uv*span;
      vRoughnessMapUv=(span.x>span.y ? grainUv : grainUv.yx)*6.;
    `);
  };
  return {roughnessMap:grain,onBeforeCompile:orient};
}

export function palette(){
  const solid=(color,roughness=.7,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
  const m=Object.fromEntries(['plaster','wood','ceiling','vinyl','tile','fabric','stairWall','stairTread'].map(k=>[k,surface(k)]));
  Object.assign(m,workstationMaterials());
  Object.assign(m,{
    white:solid(0xc0c0b5,.51), trim:solid(0x64625b,.64), metal:solid(0xacafae,.39,.75),
    stairRail:solid(0x545856,.60,.48), stairNosing:solid(0x636661,.58,.61),
    black:solid(0x252928,.58), frame:solid(0x353330,.48,.14), plastic:solid(0x777976,.55),
    glass:glazing(false), window:glazing(true),
    night:new THREE.MeshStandardMaterial({color:0x11232a,emissive:0x12262c,roughness:.18,metalness:.45}),
    lit:new THREE.MeshStandardMaterial({color:0xe6e5bb,emissive:0xc9d2b2,emissiveIntensity:2.4}),
    red:new THREE.MeshStandardMaterial({color:0x8c321f,emissive:0x81321d,emissiveIntensity:1.2}),
    green:new THREE.MeshStandardMaterial({color:0x798c77,emissive:0x366954}),
    exitSteel:solid(0xa6a7a0,.74,.15),
    doors3:m.wood.clone(), doors5:m.wood.clone()
  });
  const brushed=brushedMetal();
  for(const key of ['metal','stairRail','stairNosing','exitSteel'])Object.assign(m[key],brushed);
  m.exitSteel.map=canvasTexture(256,(ctx,n)=>{
    ctx.fillStyle='#a7a9a0';ctx.fillRect(0,0,n,n);
    for(let i=0;i<5000;i++){
      const x=(i*67.123)%n,y=(i*33.719)%n;
      ctx.fillStyle=i%3?'#8b8b7c28':'#eeeece30';
      ctx.fillRect(x,y,1+i%3,.65);
    }
    for(let i=0;i<14;i++){
      const length=11+(i*19)%53;
      const x=12+(i*97)%230,y=n*.60+(i*41)%98;
      ctx.fillStyle='#696e6550';ctx.fillRect(x,y,.95,length);
      ctx.fillStyle='#e2dfcb55';ctx.fillRect(x+1.1,y,1,length);
    }
    ctx.fillStyle='#6864502a';ctx.fillRect(0,245,n,11);
  });
  // An unpowered fluorescent tube keeps reflecting the room's ambient light.
  m.lit.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      #ifdef USE_COLOR
        totalEmissiveRadiance *= clamp((vColor.r - 0.68) / 0.32, 0.0, 1.0);
      #endif`);
  };
  const contact=canvasTexture(64,(ctx,n)=>{
    for(let i=30;i>0;i--){
      ctx.fillStyle='rgba(8,10,9,.044)';
      ctx.beginPath();ctx.arc(n/2,n/2,i,0,Math.PI*2);ctx.fill();
    }
  });
  m.shadow=new THREE.MeshBasicMaterial({map:contact,transparent:true,opacity:.76,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  m.doors3.color.setHex(0x76604a); m.doors5.color.setHex(0xdeab75);
  for(const key of ['doors3','doors5']){m[key].onBeforeCompile=m.wood.onBeforeCompile;m[key].customProgramCacheKey=m.wood.customProgramCacheKey;}
  const loader=new THREE.TextureLoader();
  for(const [keys,url] of [
    [['doors3'],new URL('../assets/materials/walnut.jpg',import.meta.url)],
    [['wood','doors5'],new URL('../assets/materials/oak.jpg',import.meta.url)],
    [['vinyl'],new URL('../assets/materials/ash-floor.jpg',import.meta.url)],
    [['plaster'],new URL('../assets/materials/plaster.jpg',import.meta.url)]
  ]){
    loader.load(url.href,tex=>{
      tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=4;
      const sample=photoAlbedo(tex.image,keys[0]);
      const albedo=keys[0]==='vinyl'?floorBoards(sample.image):sample;
      const finish=photoFinish(albedo.image,keys[0]);
      finish.repeat.copy(albedo.repeat);
      for(const key of keys){
        if(key==='doors3' || key==='doors5')m[key].color.setHex(0xffffff);
        m[key].map=albedo;
        m[key].bumpMap=finish;
        m[key].roughnessMap=finish;
        m[key].needsUpdate=true;
      }
      if(albedo!==sample)sample.dispose();
      tex.dispose();
    });
  }
  return m;
}

const plaqueGeometry=new THREE.PlaneGeometry(1,1);
const plaqueMaterials=new Map();

export function plaque(parent,text,x,y,z,angle=0,width=.56,height=.22,finish=false){
  const assetWidth=Math.min(1536,Math.max(128,Math.round(width/height*4)*32));
  const style=finish==='exit'?'exit':finish?'dark':'light';
  const key=style+'/'+assetWidth+'/'+text;
  let material=plaqueMaterials.get(key);
  if(!material){
    const exit=style==='exit',dark=style==='dark',padding=exit?17:10;
    const c=document.createElement('canvas');c.width=assetWidth;c.height=128;
    const ctx=c.getContext('2d');
    ctx.fillStyle=exit?'#156143':dark?'#262e2a':'#bcbdb0';ctx.fillRect(0,0,assetWidth,128);
    ctx.fillStyle=exit?'#c5f6d2':dark?'#c5d3c7':'#333831';
    ctx.strokeStyle=exit?'#bceecbc0':dark?'#88968ab2':'#666a5e92';
    ctx.lineWidth=exit?3:2;
    ctx.strokeRect(5,5,assetWidth-10,118);
    const textStart=exit?110:padding;
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`bold ${exit?68:67}px Arial`;
    ctx.fillText(text,(textStart+assetWidth-padding)/2,66,assetWidth-padding-textStart);
    if(exit){
      ctx.strokeRect(31,28,40,67);
      ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(43,64);ctx.lineTo(91,64);
      ctx.lineTo(80,52);ctx.moveTo(91,64);ctx.lineTo(80,76);ctx.stroke();
    }
    const map=new THREE.CanvasTexture(c);
    map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
    material=new THREE.MeshStandardMaterial({map,roughness:.56,emissiveMap:map,
      emissive:exit?0xc2ffe1:dark?0x96a799:0xcae0c3,emissiveIntensity:exit?1.08:dark?.34:.09});
    plaqueMaterials.set(key,material);
  }
  const mesh=new THREE.Mesh(plaqueGeometry,material);
  mesh.name='Надпись · '+text;
  mesh.scale.set(width,height,1);
  mesh.position.set(x,y,z);mesh.rotation.y=angle;parent.add(mesh);return mesh;
}
