import * as THREE from 'three';
import { createScareComposite } from './scare-composite.js';
import { addHair } from './monster-body.js';
import { createPortrait } from './monster-face.js';
import { acquireSkin } from './monster-skin.js';

const gaussian=(value,center,width)=>Math.exp(-(((value-center)/width)**2));
const interval=(value,start,end)=>THREE.MathUtils.smoothstep(value,start,end);

function makeFace(floor,dermis){
  const material=(color,roughness,options)=>new THREE.MeshStandardMaterial({color,roughness,...options});
  const mask=createPortrait(floor,{material,dermis,close:true});
  const {root,width}=mask,old=floor===4;
  const collar=new THREE.LatheGeometry([
    [1.32,-1.98],[1.28,-1.54],[.73,-1.28],[.39,-1.19],[.32,-1.03],[.22,-.61],
  ].map(([x,y])=>new THREE.Vector2(x,y)),32);
  const clothes=new THREE.Mesh(collar,material(old?0x28251f:0x202827,.84));
  clothes.position.z=-.29;
  clothes.scale.z=.53;
  root.add(clothes);
  if(floor===5)return mask;
  // Scale the office hairstyle back into the portrait's modelling units.
  const hair=new THREE.Group();
  hair.scale.set(width/(old?.099:.104),1/.19,1/.171);
  root.add(hair);
  const fibers=material(0xffffff,.54,{vertexColors:true,side:THREE.DoubleSide});
  addHair(hair,old,fibers,new Set());
  return mask;
}

export function scareBeat(kind,t,reducedMotion=false){
  const lethal=kind==='caught', rush=lethal || kind==='ambush';
  const seconds=t*(lethal?1.45:rush?.95:.45);
  const opacity=rush
    ? interval(seconds,.0,.117)*(1-interval(t,lethal?.85:.56,lethal?.96:.92))
    : interval(t,.027,.175)*(1-interval(t,.51,.91));
  // Both cries start at 160 ms. Use seconds for the initial lunge so the
  // shorter ambush reaches the camera on precisely the same audio cue.
  const impact=interval(seconds,.024,.160), settle=interval(seconds,.160,.341);
  const pulse=rush && !reducedMotion?impact*(1-settle):0;
  return {lethal,rush,seconds,opacity,impact,settle,pulse};
}

export function createScareVisual(renderer){
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(54,1,.05,30);
  const composite=createScareComposite(renderer);
  const size=new THREE.Vector2();
  const skin=acquireSkin();
  const maps={map:skin.map,bumpMap:skin.bumpMap,bumpScale:.004};
  const masks=new Map([3,4,5].map(floor=>[floor,makeFace(floor,maps)]));
  for(const mask of masks.values())scene.add(mask.root);
  const key=new THREE.DirectionalLight(0xe3e9e7,1.56);
  key.position.set(-2.2,-1.7,2.4);
  const rim=new THREE.DirectionalLight(0x8c9fa7,.84);
  rim.position.set(1.05,1.25,-2.1);
  const ambient=new THREE.HemisphereLight(0xc2c9c4,0x927766,.08);
  scene.add(key,rim,ambient);
  let lastTime=2,lastKind,take=-1,phase=0;
  return {
    dispose(){
      scene.traverse(node=>{
        if(!node.isMesh)return;
        node.geometry.dispose();
        node.material.dispose();
      });
      skin.dispose();
    },
    render(floor,kind,progress,reducedMotion=false,scenarioId=''){
      const t=THREE.MathUtils.clamp(progress,0,1);
      const {lethal,rush,seconds,opacity,impact,settle,pulse}=scareBeat(kind,t,reducedMotion);
      if(!lethal && opacity<.001)return;
      const selected=masks.get(floor)??masks.get(3);
      for(const mask of masks.values())mask.root.visible=mask===selected;
      renderer.getSize(size);
      const aspect=size.x/Math.max(1,size.y);
      if(aspect!==camera.aspect){camera.aspect=aspect;camera.updateProjectionMatrix();}
      if(t<lastTime || lastKind!==kind){
        take=(take+1)%3;
        let hash=0;
        for(const letter of String(scenarioId))hash=(Math.imul(hash,31)+letter.charCodeAt(0))>>>0;
        phase=(hash%8191)/8191*Math.PI*2+take*2.08;
      }
      lastTime=t;lastKind=kind;
      const {root:face,glint,pose}=selected;
      const old=floor===4, beast=floor===5;
      const side=(old?-1:1)*(Math.cos(phase)<-.4?-1:1);
      const jawWidth=beast?1:old?.95:.84;
      const twitch=reducedMotion?0:interval(t,.36,.415)*(1-interval(t,.44,.55));
      const reach=lethal?interval(t,.56+take*.046,.84):0;
      const withdraw=kind==='ambush'?interval(t,.51,.93):0;
      const motion=reducedMotion?0:1;
      const recoil=pulse*Math.sin(seconds*74+phase);
      const spasm=motion*(twitch+.45*reach)*Math.sin(seconds*63+phase);
      const shake=recoil+.27*spasm;
      const jaw=rush?jawWidth*(.03+.94*impact-.47*settle+.26*twitch+.39*reach+.105*spasm):.26*opacity;
      const snarl=rush?.22*impact+.35*settle+.32*twitch+.11*spasm:.24*opacity;
      const dim=motion*.52*gaussian(seconds,.28,.051);
      key.color.setHex(floor===5?0xc0dbde:floor===4?0xf9d9b7:0xd9e6db);
      key.position.set(-side*(2.5-settle*.6)+.25*shake,old?1.83:beast?-2.3:-1.22,2.4);
      key.intensity=rush?1.77-.28*settle+.17*twitch-dim:1.12;
      rim.intensity=rush?2.4:1.04;
      ambient.intensity=.17;
      camera.position.set(.048*shake,.029*(pulse*Math.cos(seconds*67)+spasm),
        (rush ? (reducedMotion?2.06:4.15-2.40*impact+.31*settle-.076*twitch-.43*reach+.68*withdraw) : 2.71-.24*opacity)+
        Math.max(0,.95/aspect-1));
      camera.rotation.z=side*.052*shake;
      const sideDistance=(camera.position.z-.53)*Math.tan(THREE.MathUtils.degToRad(camera.fov*.5))*aspect;
      if(rush){
        const openingTilt=motion*(1-impact), twist=motion*Math.cos(phase);
        const roll=old?-.42-1.42*openingTilt+.34*twitch*motion:
          beast?.07+.19*openingTilt:-.16+.19*twist*twitch+.35*openingTilt;
        const rise=old?.78:beast?-.96:.13;
        face.position.set(side*(.48*openingTilt-.048*recoil+.03*spasm+.29*withdraw*motion),
          (beast?.22:.13)+rise*openingTilt-.04*recoil-.12*reach*motion,0);
        face.rotation.set(.12-.21*impact+.08*motion*twitch+.073*spasm,
          side*(.49*openingTilt+.16*twist*twitch-.09*twist*reach+.05*spasm),roll+.044*spasm);
      }else{
        const slide=reducedMotion?1:opacity;
        face.position.set(side*(sideDistance+.52-(reducedMotion?.84:1.04)*slide),old?.42:beast?-.32:-.14,0);
        face.rotation.set(-.065,-side*.39,side*(old?1.31:-.22));
      }
      glint.emissiveIntensity=.85+.42*pulse;
      const blink=beast?0:motion*interval(t,.31,.36)*(1-interval(t,.36,.402));
      const dart=motion*(side*(1-impact)-.77*interval(t,.45,.51)*(1-interval(t,.56,.63)));
      pose(jaw,snarl,blink,dart);
      composite(scene,camera,{lethal,opacity,shade:(rush?.86:.55)*opacity,pulse,seconds});
    },
  };
}
