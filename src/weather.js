import * as THREE from 'three';
import { usesDirectRendering } from './graphics.js';

export const stormClock={value:0};
export const stormFlash={value:0};

function skyline(){
  const ground=-10;
  const transform=new THREE.Object3D();
  const color=new THREE.Color();
  const buildings=[];
  let seed=127;
  const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  let roofSeed=934;
  const roofRandom=()=>((roofSeed=(1664525*roofSeed+1013904223)>>>0)/4294967296);
  for(let x=-78;x<147;x+=13)for(let z=-67;z<126;z+=13){
    if(x>-10 && x<80 && z>-14 && z<62)continue;
    const w=6.5+random()*4.4,d=6.5+random()*4.4,h=7+random()*21;
    const px=x+(random()-.5)*2,pz=z+(random()-.5)*2;
    const top=ground+h;
    buildings.push([px,ground+h/2,pz,w,h,d,.72+random()*.6]);
    // Keep trim, lift shafts and rooftop aerials in the same instanced draw.
    buildings.push([px,top+.085,pz,w+.18,.17,d+.18,.71]);
    if(random()>.53){
      buildings.push([px-w*.13,top+.89,pz+d*.14,w*.39,1.52,d*.31,.81]);
      buildings.push([px+w*.22,top+.59,pz-d*.19,w*.26,.91,d*.19,.68]);
    }
    if(h>19 && roofRandom()>.45){
      const mastX=px+w*.31,mastZ=pz+d*.25;
      const height=2.7+roofRandom()*3;
      buildings.push([mastX,top+height/2,mastZ,.075,height,.075,.53]);
      buildings.push([mastX,top+height-.8,mastZ,1.2,.056,.06,.65]);
      buildings.push([mastX,top+height,mastZ,.13,.16,.13,new THREE.Color(51,1.5,.5)]);
    }
  }
  const material=new THREE.MeshBasicMaterial({fog:false});
  material.onBeforeCompile=shader=>{
    shader.uniforms.stormFlash=stormFlash;
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec3 vFacadePosition;
      varying vec2 vWindowGrid;
      varying vec3 vFacadeStyle;
      `).replace('#include <begin_vertex>',`#include <begin_vertex>
      vFacadePosition=(modelMatrix*instanceMatrix*vec4(position,1.0)).xyz;
      vec3 size=vec3(instanceMatrix[0].x,instanceMatrix[1].y,instanceMatrix[2].z);
      bool alongZ=abs(normal.x)>.5;
      float width=alongZ?size.z:size.x;
      vec2 local=vec2(alongZ?position.z:position.x,position.y)+.5;
      vec2 bays=floor(vec2(width/1.94,size.y/2.95)+.5);
      vWindowGrid=local*bays;
      // Separate each facade's random pattern so neighbouring houses have independent rooms.
      float id=fract(dot(instanceMatrix[3].xz,vec2(.738,.317))+dot(normal.xz,vec2(.21,.41)));
      float exposure=.88+dot(normal,vec3(.24,.51,-.14));
      float windows=step(6.,size.y)*(1.-abs(normal.y));
      vFacadeStyle=vec3(id,exposure,windows);
      `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vFacadePosition;
      varying vec2 vWindowGrid;
      varying vec3 vFacadeStyle;
      uniform float stormFlash;
      vec3 roomHash(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yxz+33.33);
        return fract((q.xxy+q.yzz)*q.zyx);
      }
      `).replace('#include <color_fragment>',`#include <color_fragment>
      float id=vFacadeStyle.x;
      float distanceFade=smoothstep(3.,83.,distance(cameraPosition,vFacadePosition));
      float groundHaze=1.-smoothstep(-10.,10.,vFacadePosition.y);
      vec3 wall=diffuseColor.rgb*vFacadeStyle.y*(.018+stormFlash*.089);
      vec2 pixel=max(fwidth(vWindowGrid)*.65,vec2(.002));
      if(vFacadeStyle.z>.5){
        vec2 cell=fract(vWindowGrid);
        vec3 seed=roomHash(floor(vWindowGrid)+id*51.);
        float office=step(.64,id);
        vec2 reach=abs(cell-.5)-mix(vec2(.31,.245),vec2(.44,.286),office);
        float border=max(reach.x,reach.y);
        float edge=max(pixel.x,pixel.y);
        float glass=1.-smoothstep(-edge,edge,border);
        float divider=abs(cell.x-.47);
        float mullion=1.-smoothstep(.012-edge,.02+edge,divider);
        float band=smoothstep(.015,.043+edge,abs(cell.y-.15));
        float reflection=smoothstep(-5.,15.,vFacadePosition.y);
        vec3 dark=vec3(.006,.011,.019)*(.39+reflection+.31*seed.y+stormFlash*3.);
        vec3 cold=vec3(.42,.65,.82);
        vec3 warm=vec3(.93,.51,.22);
        vec3 lamp=mix(cold,warm,smoothstep(.29,.64,seed.y-.24*office));
        lamp*=step(.72+office*.09,seed.x)*(.07+.51*seed.z*seed.z);
        float blind=smoothstep(.66,.68,seed.z)*step(.51+seed.x*.18,cell.y);
        float curtain=smoothstep(.025,.055+edge,abs(cell.x-seed.z*.34-.22));
        float shade=(.53+.66*cell.y)*(1.-.72*blind)*mix(.38,1.,curtain);
        vec3 room=(dark+lamp*shade)*(1.-.77*mullion);
        wall*=mix(.60,1.,band)*mix(.48,1.,smoothstep(.01,.055+edge,border));
        wall=mix(wall,room,glass);
        wall+=lamp*.053*(1.-smoothstep(.0,.175,border));
      }
      vec3 mist=mix(vec3(.026,.043,.063),vec3(.063,.061,.061),groundHaze);
      diffuseColor.rgb=mix(wall,mist,distanceFade*.83+groundHaze*.12);
      `);
  };
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),material,buildings.length);
  mesh.name='Ночной город';
  // Draw after the opaque office so most facade fragments fail the depth test early.
  mesh.renderOrder=900;
  buildings.forEach(([x,y,z,w,h,d,tone],i)=>{
    transform.position.set(x,y,z);
    transform.scale.set(w,h,d);
    transform.updateMatrix();
    mesh.setMatrixAt(i,transform.matrix);
    mesh.setColorAt(i,tone.isColor?tone:color.setRGB(tone*.67,tone*.81,tone));
  });
  mesh.computeBoundingSphere();
  return mesh;
}

function stormSky(){
  const material=new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,uniforms:{stormClock,stormFlash,simple:{value:false}},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform float stormClock;
      uniform float stormFlash;
      uniform bool simple;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec3 direction=normalize(ray);
        vec2 uv=direction.xz/(max(direction.y,0.)+.28)*3.;
        uv+=vec2(stormClock*.06,stormClock*.018);
        float clouds=noise(uv);
        if(!simple)clouds=clouds*.58+noise(uv*2.7)*.29+noise(uv*6.)*.13;
        float horizon=1.-smoothstep(0.,.62,abs(direction.y));
        vec3 night=mix(vec3(.005,.009,.018),vec3(.037,.053,.077),horizon);
        float glow=pow(max(0.,dot(direction.xz,vec2(.8,-.6))),4.);
        night+=vec3(.062,.029,.008)*glow*horizon;
        // Cloud cover catches the city's upward glow. Fog masks the street far below.
        vec3 cloudLight=night*(.45+clouds*.98);
        vec3 haze=mix(cloudLight,vec3(.031,.040,.051),smoothstep(.0,.44,-direction.y));
        vec3 flashLight=vec3(.14,.20,.31)*stormFlash*(.3+clouds*.85);
        gl_FragColor=vec4(haze+flashLight,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(88,24,12),material);
  mesh.frustumCulled=false;
  mesh.renderOrder=1000;
  return mesh;
}

function outdoorRain(){
  const positions=[],ends=[];
  let seed=139;
  const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  for(let side=0;side<4;side++)for(let i=0;i<740;i++){
    const along=random(), depth=.4+random()*21, y=random()*28;
    const x=side<2?-5+along*79:side===2?-1.65-depth:69.65+depth;
    const z=side<2?(side===0?-6.5-depth:51.5+depth):-7+along*61;
    positions.push(x,y,z,x,y,z);
    ends.push(0,.1+random()*.23);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('streakLength',new THREE.Float32BufferAttribute(ends,1));
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{stormClock,stormFlash},
    vertexShader:`
      attribute float streakLength;
      uniform float stormClock;
      varying float nearby;
      void main(){
        vec3 p=position;
        float speed=fract(dot(position,vec3(.33,.51,.28)));
        float gust=sin(stormClock*.73+position.x*.2+position.z*.08);
        p.y=mod(p.y-stormClock*(7.8+speed*3.1),28.)-9.+streakLength;
        p.xz+=vec2(.082+gust*.045,.089)*(p.y-5.);
        float fade=1.-smoothstep(3.,21.,distance(cameraPosition,p));
        nearby=fade*(.67+speed*.79)*(1.-streakLength*2.7);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float stormFlash;
      varying float nearby;
      void main(){
        gl_FragColor=vec4(vec3(.26,.39,.56),nearby*(.15+stormFlash*.25));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const rain=new THREE.LineSegments(geometry,material);
  rain.frustumCulled=false;
  rain.renderOrder=-1;
  return rain;
}

function collectPanes(scene){
  const matrix=new THREE.Matrix4(), position=new THREE.Vector3();
  const direction=new THREE.Vector3(), indoor=new THREE.Vector3();
  const center=new THREE.Vector3(34,2,22);
  const panes=[];
  scene.updateMatrixWorld(true);
  scene.traverse(mesh=>{
    if(mesh.material?.name!=='office-exterior-glazing' || !mesh.isInstancedMesh)return;
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix);
      matrix.premultiply(mesh.matrixWorld);
      position.setFromMatrixPosition(matrix);
      direction.set(0,0,1).transformDirection(matrix);
      if(direction.dot(indoor.subVectors(center,position))<0)direction.negate();
      panes.push({position:position.clone().addScaledVector(direction,.19),mesh});
    }
  });
  return panes;
}

export function createWeather(scene,{onThunder}={}){
  const panes=collectPanes(scene);
  const sky=stormSky();
  const rain=outdoorRain();
  const spill=new THREE.PointLight(0xb1cfff,0,6.6,2);
  scene.add(sky,skyline(),rain,spill);
  let nextFlash=8;
  let flashAge=2;
  let nextThunder=Infinity;
  return {
    update(dt,camera,quality){
      stormClock.value+=dt;
      const time=stormClock.value;
      const integrated=quality==='integrated';
      sky.position.copy(camera.position);
      sky.scale.setScalar(integrated?.70:1);
      sky.material.uniforms.simple.value=integrated;
      rain.visible=!usesDirectRendering(quality);
      spill.visible=!integrated;
      if(time>=nextFlash){
        flashAge=0;
        nextFlash=time+18+Math.random()*18;
        nextThunder=time+1.25+Math.random()*2.15;
      }
      flashAge+=dt;
      const primary=Math.max(0,1-flashAge*4.8);
      const secondary=Math.max(0,1-Math.abs(flashAge-.25)*13)*.38;
      const flash=Math.max(primary,secondary);
      stormFlash.value=flash;
      if(time>=nextThunder){
        nextThunder=Infinity;
        onThunder?.();
      }
      spill.intensity=0;
      if(flash>0 && !integrated){
        let nearest=null,distance=32;
        for(const pane of panes){
          if(!pane.mesh.parent.visible)continue;
          const d=pane.position.distanceToSquared(camera.position);
          if(d<distance){nearest=pane;distance=d;}
        }
        if(nearest){
          spill.position.copy(nearest.position);
          spill.intensity=flash*21*(1-distance/32);
        }
      }
      return flash;
    }
  };
}
