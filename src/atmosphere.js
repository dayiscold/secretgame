import * as THREE from 'three';
import { usesDirectRendering } from './graphics.js';

// The flashlight has a bright center and a softer pool from its reflector.
export function flashlightPattern() {
  const size=64, data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5)/size*2-1, v=(y+.5)/size*2-1;
    const radius=Math.hypot(u,v*.95);
    const spill=1-THREE.MathUtils.smoothstep(radius,.5,.98);
    const hotspot=Math.exp(-radius*radius*8);
    const value=Math.round(255*spill*(.42+.58*hotspot));
    const i=4*(y*size+x);
    data[i]=data[i+1]=data[i+2]=value;data[i+3]=255;
  }
  const texture=new THREE.DataTexture(data,size,size);
  texture.magFilter=texture.minFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

// Keep airborne dust local to the working corridor fixtures.
export function createHaze(scene) {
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
            float radius = .22 + clamp(down,0.,1.)*.62;
            float radial = 1.-smoothstep(0.,radius,length(p.xz*vec2(.72,1.)));
            integrated += radial * smoothstep(0.,.13,down) * (1.-smoothstep(.24,1.,down));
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
    shafts.forEach((shaft,i) => {
      const light = lights[i];
      shaft.visible = !usesDirectRendering(quality) && light.intensity>0 && light.userData.haze;
      if (!shaft.visible) return;
      shaft.position.copy(light.position);shaft.position.y-=1;
      shaft.material.uniforms.tint.value.copy(light.color);
      shaft.material.uniforms.strength.value=light.intensity*.0032;
    });
  };
}
