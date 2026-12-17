import * as THREE from 'three';
import { usesDirectRendering } from './graphics.js';

// The flashlight has a bright center and a softer pool from its reflector.
export function flashlightPattern() {
  const size=128, data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5)/size*2-1, v=(y+.5)/size*2-1;
    const radius=Math.hypot(u,v*.95);
    const spill=1-THREE.MathUtils.smoothstep(radius,.5,.98);
    const hotspot=Math.exp(-radius*radius*8);
    const ring=.13*Math.exp(-((radius-.42)**2)*720)+.056*Math.exp(-((radius-.73)**2)*330);
    const facets=1.+.035*Math.cos(Math.atan2(v,u)*11)*radius;
    const value=Math.min(255,Math.round(255*spill*(.36+.64*hotspot+ring)*facets));
    const i=4*(y*size+x);
    data[i]=data[i+1]=data[i+2]=value;data[i+3]=255;
  }
  const texture=new THREE.DataTexture(data,size,size);
  texture.magFilter=texture.minFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

// Tile one small cloud in world space around the viewer. Motes stay still
// relative to the office when turning, catching light as the beam passes.
function makeDust(scene,camera,torch){
  const geometry=new THREE.BufferGeometry();
  let seed=127;
  const coordinates=Float32Array.from({length:1450*3},()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  });
  geometry.setAttribute('position',new THREE.BufferAttribute(coordinates,3));
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{time:{value:0},axis:{value:new THREE.Vector3()}},
    vertexShader:`
      uniform float time;
      uniform vec3 axis;
      varying float strength;
      void main(){
        float speed=.014+position.y*.029;
        float wave=position.z*137.+time*.56;
        vec3 drift=vec3(sin(wave)*.096,-time*speed+.048*sin(wave*1.41),cos(wave)*.065);
        vec3 relative=mod(position*10.+drift-cameraPosition+5.,10.)-5.;
        vec3 eye=mat3(viewMatrix)*relative;
        vec3 beam=eye-vec3(.22,-.20,-.61);
        float along=dot(beam,axis);
        float lateral=length(beam-axis*along);
        float rim=1.-smoothstep(.09,.44,lateral/max(along,.01));
        float size=.35+.65*position.x;
        strength=rim*smoothstep(.15,.80,along)*(1.-smoothstep(2.,4.9,length(eye)))*size;
        gl_PointSize=clamp(7.*size/max(1.,-eye.z),1.,4.);
        gl_Position=projectionMatrix*vec4(eye,1.);
      }`,
    fragmentShader:`
      varying float strength;
      void main(){
        vec2 radius=gl_PointCoord*2.-1.;
        float grain=1.-smoothstep(.0,1.,dot(radius,radius));
        gl_FragColor=vec4(1.,.89,.68,grain*strength*.28);
      }`
  });
  const dust=new THREE.Points(geometry,material);
  dust.frustumCulled=false;
  dust.visible=false;
  scene.add(dust);
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  return quality=>{
    dust.visible=camera.visible && torch.visible && !usesDirectRendering(quality);
    if(!dust.visible)return;
    material.uniforms.time.value=motion.matches?0:performance.now()*.001;
    material.uniforms.axis.value.subVectors(torch.target.position,torch.position).normalize();
    geometry.setDrawRange(0,quality==='high'?1450:780);
  };
}

// Keep airborne dust local to the working corridor fixtures.
export function createHaze(scene) {
  const camera=scene.children.find(entry=>entry.isPerspectiveCamera);
  const torch=camera?.children.find(entry=>entry.isSpotLight);
  const dust=torch?makeDust(scene,camera,torch):null;
  const lights = scene.children.filter(object => object.isPointLight);
  const geometry = new THREE.BoxGeometry(1.9,2,1.9);
  const shafts = lights.map(() => {
    const material = new THREE.ShaderMaterial({
      uniforms: { tint:{value:new THREE.Color()}, strength:{value:0} },
      transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
      blending:THREE.AdditiveBlending,
      vertexShader:`
        varying vec3 localPos;
        varying vec3 toSurface;
        void main() {
          localPos = position;
          vec4 wp = modelMatrix * vec4(position,1.);
          toSurface = wp.xyz - cameraPosition;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader:`
        varying vec3 localPos;
        varying vec3 toSurface;
        uniform vec3 tint;
        uniform float strength;
        void main() {
          vec3 ray = normalize(toSurface);
          vec3 origin = localPos-toSurface;
          vec3 bounds = vec3(.95,1.,.95);
          bool inside=all(lessThan(abs(origin),bounds));
          if(inside==gl_FrontFacing) discard;
          vec3 invRay=sign(ray+vec3(1e-6))/max(abs(ray),vec3(1e-5));
          vec3 far=max((-bounds-origin)*invRay,(bounds-origin)*invRay);
          float enter=inside?0.:length(toSurface);
          float leave=min(far.x,min(far.y,far.z));
          float walk=max(0.,leave-enter)/10.;
          float integrated = 0.;
          for(int i=0;i<10;i++){
            vec3 p = origin + ray * (enter+(float(i)+.5)*walk);
            float down = (1.-p.y)*.5;
            vec2 spread=vec2(.58,.25)+clamp(down,0.,1.)*vec2(.32,.68);
            float radial = 1.-smoothstep(.08,1.,length(p.xz/spread));
            integrated += radial * smoothstep(0.,.036,down) * (1.-smoothstep(.16,1.,down));
          }
          gl_FragColor = vec4(tint,clamp(integrated*walk*strength,0.,.08));
          #include <colorspace_fragment>
        }`
    });
    const shaft = new THREE.Mesh(geometry,material);
    scene.add(shaft);
    return shaft;
  });
  return quality => {
    dust?.(quality);
    shafts.forEach((shaft,i) => {
      const light = lights[i];
      shaft.visible = !usesDirectRendering(quality) && light.intensity>0 && light.userData.haze;
      if (!shaft.visible) return;
      shaft.position.copy(light.position);shaft.position.y-=1;
      shaft.material.uniforms.tint.value.copy(light.color);
      shaft.material.uniforms.strength.value=light.intensity*.0044;
    });
  };
}
