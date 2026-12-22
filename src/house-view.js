import * as T from 'three';
import {buildHouse} from './house-world.js';
import {createWinterActor} from './winter-actors.js';
import {flashlightPattern} from './atmosphere.js';
import {lightProbe,createOfficeRenderer} from './reflections.js';
import {renderPixelRatio,usesDirectRendering} from './graphics.js';
import {eyes} from './house-game.js';

const {PI,sin,cos,atan2}=Math;
const {damp,smoothstep:ease}=T.MathUtils;

// Knitted cuff, hand with separate joints, and the ribbed aluminium flashlight.
function hands(camera){
  const rig=new T.Group();camera.add(rig);
  const ball=new T.SphereGeometry(1,14,10),tube=new T.CylinderGeometry(1,1,1,20);
  const materials=new Map();
  function part(x,y,z,a,b,c,color,geo=ball){
    if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:.72}));
    const m=new T.Mesh(geo,materials.get(color));
    m.position.set(x,y,z);m.scale.set(a,b,c);rig.add(m);
    return m;
  }
  const flesh=0xb98262;
  part(.032,-.085,.15,.058,.07,.17,0x263743).rotation.x=.51;
  part(.008,-.012,.045,.047,.05,.058,0x4c5253).rotation.x=.5;
  part(0,0,0,.043,.049,.074,flesh);
  for(let i=0;i<4;i++){
    const z=-.009-i*.019;
    part(-.021,.009,z,.033,.016,.011,flesh).rotation.z=.34;
    part(-.047,.024,z,.012,.02,.011,flesh).rotation.z=.28;
  }
  part(.002,.032,-.034,.017,.016,.049,0xcf9676).rotation.y=.5;
  const lamp=new T.Group();rig.add(lamp);
  for(const [z,r,d,col] of [[-.042,.023,.174,0x20201f],[-.114,.035,.063,0x4c4a43],[-.15,.036,.016,0x171719]]){
    const piece=part(-.027,.049,z,r,d,r,col,tube);
    piece.rotation.x=PI/2;lamp.add(piece);
  }
  return (s,t,bob)=>{
    const progress=Math.min(1,(t-s.gesture)/.64),reach=s.busy?.8:sin(PI*progress);
    lamp.visible=s.torch;
    rig.visible=(s.torch||reach>.02)&&!s.hidden&&!s.peeking&&s.phase==='play';
    rig.position.set(.192-.11*reach,-.202+.13*reach+bob,-.269-.13*reach);
    rig.rotation.set(.05,.13,-.31+.47*reach);
  };
}

export function createHouseView(canvas,quality,tape){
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
  if(!slow){lightProbe(renderer,scene);scene.environmentIntensity=.06;}
  const moon=new T.DirectionalLight(0xa6c8ff,1.05);
  moon.target.position.set(-2,1,-8);
  moon.position.set(-11,21,-14);
  moon.castShadow=quality==='high';
  Object.assign(moon.shadow.camera,{left:-17,right:17,top:15,bottom:-15,near:.5,far:48});
  moon.shadow.camera.updateProjectionMatrix();
  moon.shadow.mapSize.set(2048,2048);
  moon.shadow.bias=-.00015;moon.shadow.normalBias=.018;
  moon.shadow.autoUpdate=false;moon.shadow.needsUpdate=true;
  const sky=new T.HemisphereLight(0xb4c9ff,0x443b4a,.65);scene.add(moon,moon.target,sky);
  const torch=new T.SpotLight(0xffecc8,47,19,.49,.5,2);
  torch.map=flashlightPattern();
  torch.position.set(.13,-.14,-.12);
  torch.target.position.set(.02,-.06,-6);
  torch.shadow.camera.near=.1;torch.shadow.bias=-.0003;torch.shadow.normalBias=.018;
  const depth=quality==='high'?1024:512;
  torch.castShadow=!slow;
  torch.shadow.mapSize.set(depth,depth);
  camera.add(torch,torch.target);

  const world=buildHouse(scene,quality);
  const actor=createWinterActor('neighbor'),hand=hands(camera);
  const escort=new T.SpotLight(0xffdd9c,0,9,.83,.68,1.56);
  scene.add(actor.body,escort,escort.target);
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
  let bob=0;
  function resize(){
    camera.aspect=innerWidth/innerHeight;
    camera.updateProjectionMatrix();
    renderer.setDrawingBufferSize(innerWidth,innerHeight,renderPixelRatio(quality,innerWidth,innerHeight,devicePixelRatio));
  }

  function render(s,dt,title=false,talking=false){
    const t=s.time,n=s.neighbor,p=s.player;
    const at=eyes(s);
    const caught=s.phase==='caught'||s.phase==='lost';
    const shake=reduced?0:Math.exp(-5*(t-s.shock));
    let fov=66;
    if(title){
      camera.position.set(-1.22,10.43,8.85);
      camera.rotation.set(.02,-.84+.04*sin(t*.17),0);
      fov=58;
    }else if(caught){
      const a=atan2(p.x-n.x,p.z-n.z),d=1.18-.53*ease(s.endTime,0,.87);
      camera.position.set(n.x+sin(a)*d,n.y+1.52,n.z+cos(a)*d);
      camera.rotation.set(-.06,a,reduced?0:.046*sin(s.endTime*32));
    }else{
      bob=damp(bob,reduced||s.hidden||s.peeking?0:Math.min(.04,s.pace*.009),11,dt);
      camera.position.set(at.x,at.y+sin(s.motion*2)*bob,at.z);
      camera.rotation.set(at.pitch+.018*shake*sin(t*47),at.yaw,sin(s.motion)*bob*.28+.034*shake*sin(t*31),'YXZ');
      fov=s.peeking?91:s.hidden?55:s.pace>3?70:66;
    }
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix();}
    torch.visible=s.torch&&!title;
    hand(s,t,sin(s.motion)*bob*.4);
    if(title)camera.children.at(-1).visible=false;
    const outside=camera.position.z<0&&camera.position.y<3;
    moon.intensity=outside?1.1:.064;
    sky.intensity=outside?.65:s.power?.32:.21;
    moon.shadow.needsUpdate=outside;
    renderer.toneMappingExposure=damp(renderer.toneMappingExposure,(!s.power||!s.lights)&&!outside&&!s.torch?1.62:1.13,1.3,dt);
    world.update(t,s,camera.position);
    actor.body.visible=!!n.visible;
    if(n.visible){
      actor.body.position.set(n.x,n.y,n.z);actor.body.rotation.y=n.yaw;
      const action=title?'idle':talking&&!s.hunt?'talk':n.action;
      actor.pose(title||talking?t:n.anim,action,action==='knock'?.67+.32*sin(t*16):0,!s.hunt&&!s.flags.threat);
    }
    shadow.visible=n.visible;shadow.position.set(n.x,n.y+.014,n.z);
    escort.intensity=n.visible&&!s.power&&!s.hunt?21:0;
    escort.position.set(n.x,n.y+1.12,n.z+.21);
    escort.target.position.set(p.x,p.y,p.z);
    post(quality,tape,reduced?0:t);
  }
  resize();
  return {world,render,resize};
}
