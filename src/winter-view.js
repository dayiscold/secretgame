import * as T from 'three';
import {buildWinterFlat} from './winter-flat.js';
import {buildWinterYard} from './winter-yard.js';
import {buildWinterStair} from './winter-stair.js';
import {buildDistrict} from './winter-district.js';
import {createWinterActor} from './winter-actors.js';
import {flashlightPattern} from './atmosphere.js';
import {lightProbe,createOfficeRenderer} from './reflections.js';
import {renderPixelRatio,usesDirectRendering} from './graphics.js';

const {PI,sin,cos,atan2}=Math;
const {lerp,damp,smoothstep:ease}=T.MathUtils;
const angle=(a,b,t)=>a+atan2(sin(b-a),cos(b-a))*t;
const outside=t=>Math.min(-.46, -19.9+(t-11)*2.43);

function animateActors(killer,victim,s){
  const k=s.killer, t=s.elapsed;
  const watching=s.phase==='window', quiet=s.phase==='home';
  victim.body.visible=quiet || watching && t<9.2;
  if(victim.body.visible){
    victim.body.position.set(-1.61,3,-19.67);
    victim.body.rotation.y=-PI/2;
    const fall=watching && t>2.91;
    victim.pose(fall?t-2.91:s.time,fall?'fall':'idle');
  }
  killer.body.visible=!quiet && s.phase!=='ride' && s.phase!=='won' && (!watching || t<9.2 || t>=11);
  if(!killer.body.visible)return;
  if(watching && t<10){
    const turn=ease(t,4.1,5.25), depart=ease(t,7.35,8.48), enter=ease(t,0,1.63);
    killer.body.position.set(-3.74+1.35*enter+turn*.28-depart*1.6,3,-19.61-depart*1.7);
    killer.body.rotation.y=PI/2*(1-turn)-2.36*ease(t,7,7.7);
    if(t<2.2)killer.pose(t,t<1.6?'walk':'idle');
    else if(t<4.2)killer.pose(t-2.2,'attack');
    else if(t<7.4)killer.pose(t-4.2,'watch');
    else killer.pose(t-7.4,'walk');
  }else if(watching){
    killer.body.position.set(0,0,outside(t));
    killer.body.rotation.y=0;killer.pose(t,'run');
  }else{
    killer.body.position.set(k.x,k.y,k.z-.14*k.knock);
    killer.body.rotation.y=k.yaw;
    killer.pose(k.anim,k.action,k.knock);
  }
}

// The kitchen window is a clear opening onto the actual courtyard. Keep the
// camera on this side of the glass, including during the focus pull.
function windowView(camera,s){
  const t=s.elapsed, a=s.from;
  const lean=ease(t,0,.92), focus=ease(t,.47,1.58), pull=ease(t,8.58,10.96);
  const approach=ease(t,11,18.55);
  const z=Math.min(outside(t),-3.3);
  const above=atan2(3.43,Math.hypot(2,z-.46));
  const yaw=-atan2(2,.46-z);
  const release=ease(t,17.92,19);
  camera.position.set(lerp(a.x,-2,lean),4.58,lerp(a.z,.46,lean));
  camera.rotation.set(lerp(lerp(a.pitch,lerp(-.016,-above,pull),lean),-.32,release),
    angle(a.yaw,yaw*pull*(1-release),lean),0,'YXZ');
  const zoom=Math.max(9.7,11.9/camera.aspect);
  return lerp(lerp(66,zoom,focus),21+approach*35,pull)+ease(t,17.4,19)*10;
}

export function createWinterView(canvas,quality,tape){
  const slow=usesDirectRendering(quality);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const context=canvas.getContext('webgl2',{alpha:true,powerPreference:slow?'default':'high-performance'})
    ??canvas.getContext('webgl2');
  if(!context)throw Object.assign(new Error('WebGL 2 unavailable'),{code:'NO_WEBGL2'});
  const renderer=new T.WebGLRenderer({canvas,context});
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.12;
  renderer.shadowMap.enabled=!slow;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(66,1,.032,90);
  scene.add(camera);camera.rotation.order='YXZ';
  scene.background=new T.Color(0x15233a);
  scene.fog=new T.FogExp2(0x26374a,.019);
  if(!slow){lightProbe(renderer,scene);scene.environmentIntensity=.12;}
  const moon=new T.DirectionalLight(0xa6c8ff,1.05);
  moon.target.position.set(-2,1,-8);
  moon.position.set(-11,21,-14);
  moon.castShadow=quality==='high';
  Object.assign(moon.shadow.camera,{left:-17,right:17,top:15,bottom:-15,near:.5,far:48});
  moon.shadow.camera.updateProjectionMatrix();
  moon.shadow.mapSize.set(2048,2048);
  moon.shadow.bias=-.00015;moon.shadow.normalBias=.018;
  moon.shadow.autoUpdate=false;moon.shadow.needsUpdate=true;
  scene.add(moon,moon.target,new T.HemisphereLight(0xb4c9ff,0x443b4a,.68));
  const torch=new T.SpotLight(0xffecc8,47,19,.49,.5,2);
  torch.map=flashlightPattern();
  torch.position.set(.13,-.14,-.12);
  torch.target.position.set(.02,-.06,-6);
  torch.shadow.camera.near=.1;torch.shadow.bias=-.0003;torch.shadow.normalBias=.018;
  const depth=quality==='high'?1024:512;
  torch.castShadow=!slow;
  torch.shadow.mapSize.set(depth,depth);
  camera.add(torch,torch.target);
  const home=new T.Group(),flatRoot=new T.Group();
  scene.add(home);home.add(flatRoot);
  const flat=buildWinterFlat(flatRoot,quality);
  flatRoot.traverse(m=>{if(m.isMesh && !m.material.transparent)m.castShadow=true;});
  const yard=buildWinterYard(home,quality);
  const stairs=buildWinterStair(home);
  let district;
  const killer=createWinterActor(),victim=createWinterActor('victim');
  scene.add(killer.body,victim.body);
  // Contact on the snow must also read on the direct rendering presets.
  const shadow=new T.Mesh(new T.PlaneGeometry(1.25,1.04),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 coord;
      void main(){
        coord=uv-.5;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 coord;
      void main(){
        gl_FragColor=vec4(.008,.011,.018,.65*exp(-dot(coord,coord)*23.));
      }`
  }));
  shadow.rotation.x=-PI/2;scene.add(shadow);
  const post=createOfficeRenderer(renderer,scene,camera,{polishedFloors:false});
  let eye=1.58, bob=0;
  function resize(){
    camera.aspect=innerWidth/innerHeight;
    camera.updateProjectionMatrix();
    renderer.setDrawingBufferSize(innerWidth,innerHeight,renderPixelRatio(quality,innerWidth,innerHeight,devicePixelRatio));
  }
  function render(s,dt,title=false){
    const p=s.player,t=s.time,away=!!s.district;
    if(away&&!district)district=buildDistrict(scene,quality);
    if(home.visible===away){
      home.visible=!away;
      if(district)district.root.visible=away;
      scene.fog.density=away?.025:.019;
      moon.shadow.needsUpdate=true;
    }
    let fov=66;
    if(title){
      camera.position.set(-2.21,4.57,.54);
      camera.rotation.set(-.04,.196+sin(t*.19)*.012,0);
      fov=28;
    }else if(s.phase==='window') {
      fov=windowView(camera,s);
    }else if(s.phase==='ride'||s.phase==='won'){
      camera.position.set(65.7,1.56,64.7);
      camera.lookAt(62,1.49,43.4+16*ease(s.elapsed,0,5.6));
      fov=46;
    }else if(s.phase==='caught' || s.phase==='lost') {
      const k=s.killer,a=atan2(p.x-k.x,p.z-k.z),move=ease(s.elapsed,0,.6);
      camera.position.set(k.x+sin(a)*(1.26-.26*move),k.y+1.55,k.z+cos(a)*(1.26-.26*move));
      camera.rotation.set(-.08-.21*move,a,reduced?0:.048*sin(s.elapsed*32));
      fov=73;
    }else if(s.hidden){
      camera.position.set(-2.51,4.28,6.35);camera.rotation.set(-.064,0,0);
      fov=51;
    }else if(s.peeking){
      camera.position.set(0,4.57,7.072);camera.rotation.set(-.15,PI,0);
      fov=87;
    }else{
      eye=damp(eye,s.crouch?1.04:1.58,12,dt);
      bob=damp(bob,reduced?0:Math.min(.038,s.pace*.009),12,dt);
      camera.position.set(p.x,p.y+eye+sin(s.motion*2)*bob,p.z);
      camera.rotation.set(p.pitch,p.yaw,sin(s.motion)*bob*.25);
      if(s.pace>3)fov+=3;
    }
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix();}
    torch.visible=s.torch && !title;
    if(away)district.update(t,s);
    else {flat.update(t,s);stairs(t,s);yard.update(t,s);}
    animateActors(killer,victim,s);
    const feet=killer.body.position;
    shadow.visible=killer.body.visible && (away || feet.z>-19 && (feet.z<9 || feet.z>12));
    shadow.position.set(feet.x,feet.y+.012,feet.z);
    // Only the moving actor and the opening door change the courtyard map.
    if(away){
      moon.target.position.set(Math.round(p.x),0,Math.round(p.z));
      moon.position.copy(moon.target.position).add(moonOffset);
    }else{
      moon.target.position.set(-2,1,-8);
      moon.position.set(-11,21,-14);
    }
    const outsideAction=away || killer.body.visible && feet.z<1.6 || s.exit && t-(s.unlocked??-1)<.25;
    if(moon.castShadow && (outsideAction || moon.userData.wasMoving))moon.shadow.needsUpdate=true;
    moon.userData.wasMoving=outsideAction;
    moon.intensity=away?1.05:lerp(1.05,.14,ease(camera.position.z,-.5,2.4));
    renderer.toneMappingExposure=damp(renderer.toneMappingExposure,!s.lights && p.y>2 && p.z<7 && !s.torch?1.56:1.12,1.2,dt);
    post(quality,tape,reduced?0:t);
  }
  const moonOffset=new T.Vector3(-9,20,-6);
  resize();
  return {render,flat,yard,resize};
}
