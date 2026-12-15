import * as THREE from 'three';

// Each floor occupies a band of the atlas. Four samples per metre suffice for
// diffuse illumination and the blurred images of lamps on a polished floor.
const density=4, width=72*density, height=60*density;
const originX=-2, originZ=-7;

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

export function createIndirectLight(materials,floors,lamps,emergency,inside,floorHeight){
  const data=new Uint8ClampedArray(width*height*3*4);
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
      shader.uniforms.lightAtlas={value:atlas};
      shader.uniforms.emergencyLevel=emergencyLevel;
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        uniform sampler2D lightAtlas;
        uniform float emergencyLevel;
        vec4 lampField(vec2 p,float band){
          vec2 uv=(p-vec2(${originX}.0,${originZ}.0))/vec2(${width/density}.0,${height/density}.0);
          return texture2D(lightAtlas,vec2(uv.x,(clamp(uv.y,.005,.995)+band)/3.));
        }`).replace('#include <opaque_fragment>',`
        vec3 eyeRay=-(vViewPosition*mat3(viewMatrix));
        vec3 worldPos=cameraPosition+eyeRay;
        float band=clamp(floor((worldPos.y+.1)/${floorHeight}),0.,2.);
        float elevation=worldPos.y-band*${floorHeight};
        vec3 worldNormal=normal*mat3(viewMatrix);
        vec4 field=lampField(worldPos.xz+worldNormal.xz*.14,band);
        vec3 fluorescent=vec3(.72,.93,1.);
        vec3 emergency=vec3(1.,.092,.027)*emergencyLevel;
        float bounce=.24+.36*smoothstep(.15,2.9,elevation);
        ${key==='ceiling'?`
          // Recessed fixtures illuminate the ceiling primarily by reflection.
          outgoingLight-=reflectedLight.directDiffuse*.83+reflectedLight.directSpecular*.90;
        `:''}
        outgoingLight+=diffuseColor.rgb*bounce*(fluorescent*field.r+emergency*field.g);
        ${floor?`
          vec3 ray=reflect(normalize(eyeRay),worldNormal);
          float travel=3./max(.12,ray.y);
          vec2 reflected=lampField(worldPos.xz+ray.xz*travel,band).ba;
          float gloss=1.-smoothstep(.24,.59,roughnessFactor);
          float fresnel=.035+.17*pow(1.-clamp(ray.y,0.,1.),4.);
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
