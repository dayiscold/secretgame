import * as THREE from 'three';
import { stormFlash } from './weather.js';
import { applyWear } from './surface-wear.js';

// Each floor occupies a band of the atlas. Four samples per metre suffice for
// diffuse illumination and the blurred images of lamps on a polished floor.
const density=4, width=72*density, height=60*density;
const originX=-2, originZ=-7;

// Bake the broad overcast spill and the harder projection of each window
// separately. The second channel is only prominent during lightning.
function windowAtlas(panes,floors,inside){
  const scale=10, w=72*scale, h=60*scale;
  const data=new Uint8Array(w*h*3*2);
  const {smoothstep}=THREE.MathUtils;
  for(const pane of panes){
    const {x,z,ux,uz,floor,room}=pane;
    const poly=floors[floor].rooms.find(r=>r.id===room)?.poly;
    if(!poly)continue;
    const sign=inside(poly,x+pane.nx*.15,z+pane.nz*.15)?1:-1;
    const nx=pane.nx*sign,nz=pane.nz*sign;
    const half=pane.w*.5, bay=pane.w/Math.ceil(pane.w/1.35);
    const spanX=Math.abs(ux)*(half+2.6)+Math.abs(nx)*6;
    const spanZ=Math.abs(uz)*(half+2.6)+Math.abs(nz)*6;
    const cx=(x-originX)*scale,cz=(z-originZ)*scale;
    const endX=Math.min(w,cx+spanX*scale),endZ=Math.min(h,cz+spanZ*scale);
    for(let row=Math.max(0,Math.floor(cz-spanZ*scale));row<endZ;row++){
      for(let col=Math.max(0,Math.floor(cx-spanX*scale));col<endX;col++){
        const dx=(col+.5-cx)/scale,dz=(row+.5-cz)/scale;
        const depth=dx*nx+dz*nz;
        if(depth<=0 || depth>=6 || !inside(poly,x+dx,z+dz))continue;
        const along=dx*ux+dz*uz;
        const index=((row+(floor-3)*h)*w+col)*2;
        const spill=(1-smoothstep(depth,0,6))*(1-smoothstep(Math.abs(along),half-.5,half+1.6));
        data[index]=Math.max(data[index],Math.round(255*spill));
        const u=along+half-depth*(.36*ux-.26*uz);
        const v=depth/1.73;
        if(u<=0 || u>=pane.w || v<=.99 || v>=2.7)continue;
        const distance=Math.min(u%bay,bay-u%bay,v-.99,2.7-v,Math.abs(v-2.22));
        const bars=smoothstep(distance,.025,.13);
        data[index+1]=Math.max(data[index+1],Math.round(255*bars));
      }
    }
  }
  const atlas=new THREE.DataTexture(data,w,h*3,THREE.RGFormat);
  atlas.magFilter=atlas.minFilter=THREE.LinearFilter;
  atlas.needsUpdate=true;
  return atlas;
}

function footprint(light,polygons,inside){
  const cells=[];
  const radius=light.emergency?4.5:5.5;
  const cx=(light.x-originX)*density, cz=(light.z-originZ)*density;
  const startX=Math.max(0,Math.floor(cx-radius*density));
  const startZ=Math.max(0,Math.floor(cz-radius*density));
  for(let row=startZ;row<Math.min(height,cz+radius*density);row++){
    for(let col=startX;col<Math.min(width,cx+radius*density);col++){
      const dx=(col+.5-cx)/density, dz=(row+.5-cz)/density;
      const r2=dx*dx+dz*dz;
      if(r2>=radius*radius)continue;
      if(!polygons.some(poly=>inside(poly,light.x+dx,light.z+dz)))continue;
      const index=4*(row*width+col)+(light.emergency?1:0);
      const spill=Math.max(0,1-r2/(radius*radius))**2/(1+r2*.28);
      const shine=Math.exp(-dx*dx*(light.hall?1.7:3.2)-dz*dz*4.2);
      cells.push(index,Math.round(235*spill),Math.round(255*shine));
    }
  }
  return {light,cells:new Uint32Array(cells),last:-1};
}

export function createIndirectLight(materials,floors,lamps,emergency,inside,floorHeight,panes=[]){
  const data=new Uint8ClampedArray(width*height*3*4);
  const windows=windowAtlas(panes,floors,inside);
  const atlas=new THREE.DataTexture(new Uint8Array(data.buffer),width,height*3);
  atlas.magFilter=atlas.minFilter=THREE.LinearFilter;
  const emergencyLevel={value:1};
  const bands=[3,4,5].map(floor=>{
    const layout=floors[floor];
    const stamps=[];
    for(const light of [...lamps,...emergency]){
      if(light.floor!==floor || light.stair || light.failed)continue;
      const polygons=light.hall?layout.halls:[layout.rooms.find(room=>room.id===light.room).poly];
      stamps.push(footprint(light,polygons,inside));
    }
    return stamps;
  });
  for(const key of ['vinyl','tile','plaster','doors3','doors5','ceiling']){
    const material=materials[key];
    const compile=material.onBeforeCompile;
    const baseKey=material.customProgramCacheKey();
    const floor=key==='vinyl'||key==='tile';
    material.customProgramCacheKey=()=>baseKey+'-indirect';
    material.onBeforeCompile=(shader,renderer)=>{
      compile.call(material,shader,renderer);
      applyWear(shader,key);
      shader.uniforms.lightAtlas={value:atlas};
      shader.uniforms.windows={value:windows};
      shader.uniforms.skyPulse=stormFlash;
      shader.uniforms.emergencyLevel=emergencyLevel;
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        uniform sampler2D lightAtlas;
        uniform sampler2D windows;
        uniform float skyPulse;
        uniform float emergencyLevel;
        vec2 lightUV(vec2 p,float band){
          vec2 uv=(p-vec2(${originX}.0,${originZ}.0))/vec2(${width/density}.0,${height/density}.0);
          return vec2(uv.x,(clamp(uv.y,.005,.995)+band)/3.);
        }`).replace('#include <opaque_fragment>',`
        vec3 eyeRay=-(vViewPosition*mat3(viewMatrix));
        vec3 worldPos=cameraPosition+eyeRay;
        float band=clamp(floor((worldPos.y+.1)/${floorHeight}),0.,2.);
        float elevation=worldPos.y-band*${floorHeight};
        vec3 worldNormal=normal*mat3(viewMatrix);
        vec2 atlasUV=lightUV(worldPos.xz+worldNormal.xz*.14,band);
        vec4 field=texture2D(lightAtlas,atlasUV);
        vec2 sky=texture2D(windows,atlasUV).rg;
        vec3 fluorescent=vec3(.72,.93,1.);
        vec3 emergency=vec3(1.,.092,.027)*emergencyLevel;
        float bounce=.24+.36*smoothstep(.15,2.9,elevation);
        ${key==='ceiling'?`
          // Recessed fixtures illuminate the ceiling primarily by reflection.
          outgoingLight-=reflectedLight.directDiffuse*.83+reflectedLight.directSpecular*.90;
        `:''}
        outgoingLight+=diffuseColor.rgb*bounce*(fluorescent*field.r+emergency*field.g);
        vec3 cityLight=vec3(.32,.54,.93)*(.073+skyPulse*.27);
        outgoingLight+=diffuseColor.rgb*cityLight*sky.x;
        ${floor?`
          outgoingLight+=diffuseColor.rgb*vec3(.46,.69,1.)*sky.y*(.072+.72*skyPulse);
          vec3 ray=reflect(normalize(eyeRay),worldNormal);
          float travel=3./max(.12,ray.y);
          vec2 reflected=texture2D(lightAtlas,lightUV(worldPos.xz+ray.xz*travel,band)).ba;
          float gloss=1.-smoothstep(.25,.62,roughnessFactor);
          float fresnel=.048+.24*pow(1.-clamp(ray.y,0.,1.),4.);
          float fade=1.-smoothstep(8.,16.,travel);
          outgoingLight+=gloss*fade*fresnel*(fluorescent*reflected.x+emergency*reflected.y);
        `:''}
        #include <opaque_fragment>`);
    };
  }
  return function update(activeFloors,power){
    emergencyLevel.value=power?.20:1;
    for(const [index,stamps] of bands.entries()){
      if(!(activeFloors&(1<<index)))continue;
      if(!stamps.some(stamp=>stamp.last!==(stamp.light.output??1)))continue;
      const offset=index*width*height*4;
      data.fill(0,offset,offset+width*height*4);
      for(const stamp of stamps){
        const {light,cells}=stamp;
        stamp.last=light.output??1;
        if(!stamp.last)continue;
        for(let i=0;i<cells.length;i+=3){
          const pixel=offset+cells[i];
          data[pixel]+=cells[i+1]*stamp.last;
          data[pixel+2]+=cells[i+2]*stamp.last;
        }
      }
      atlas.needsUpdate=true;
    }
  };
}
