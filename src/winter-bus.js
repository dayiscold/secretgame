import * as T from 'three';
import {canvasMap} from './winter-yard-art.js';

// The open service lane west of the boiler house runs toward the bus stop.
// Only construct the bus once the player has sent the recognition signal.
export function lastBus(root,bloom){
  const bus=new T.Group();
  root.add(bus);
  const cube=new T.BoxGeometry(),rubber=new T.CylinderGeometry(.49,.49,.28,24);
  const paint=new T.MeshStandardMaterial({color:0xd9ba78,roughness:.48});
  const band=new T.MeshStandardMaterial({color:0x9b4726,roughness:.51});
  const dark=new T.MeshStandardMaterial({color:0x1b2122});
  const glass=new T.MeshStandardMaterial({color:0x172526,roughness:.17,metalness:.48});
  const cabin=new T.MeshBasicMaterial({color:0x86623b});
  const amber=new T.MeshBasicMaterial({color:0xff8a30});
  const lamps=new T.MeshBasicMaterial();
  const contact=canvasMap(128,256,c=>{
    c.shadowColor='#000';c.shadowBlur=10;c.fillRect(23,28,82,200);
  });
  const shade=new T.Mesh(new T.PlaneGeometry(4.25,9.3),new T.MeshBasicMaterial({
    map:contact,color:0x10131e,transparent:true,opacity:.73,depthWrite:false
  }));
  shade.rotation.x=-Math.PI/2;shade.position.y=.036;bus.add(shade);
  function part(x,y,z,w,h,d,m,geo=cube){
    const mesh=new T.Mesh(geo,m);
    mesh.position.set(x,y,z);mesh.scale.set(w,h,d);bus.add(mesh);
    return mesh;
  }
  part(0,1.42,0,2.44,1.92,7.44,paint);
  part(0,1.93,0,2.46,1.16,7.47,glass);
  part(0,2.65,0,2.47,.34,7.45,paint);
  part(0,2.84,0,2.38,.075,7.39,new T.MeshStandardMaterial({color:0xc2d0e0}));
  part(0,1.17,0,2.49,.21,7.51,band);
  part(0,.44,3.8,2.5,.2,.24,dark);
  part(0,1.92,3.75,.056,1.14,.043,paint);
  part(0,.85,3.75,1.13,.52,.06,dark);
  for(let i=0;i<6;i++)part(0,.64+i*.08,3.79,1.09,.025,.02,paint);
  const board=canvasMap(512,64,c=>{
    c.fillStyle='#ffde97';c.fillRect(0,0,512,64);
    c.fillStyle='#281e12';c.font='bold 53px Arial';c.textAlign='center';
    c.fillText('СЛУЖЕБНЫЙ',256,52);
  });
  part(0,2.65,3.74,1.7,.24,.02,new T.MeshBasicMaterial({map:board}));
  const halos=[];
  for(const k of [-1,1]){
    part(k*1.18,1.93,3.74,.092,1.2,.06,paint);
    part(k*.49,1.57,3.78,.83,.03,.027,dark).rotation.z=.34;
    part(k*1.35,2.3,3.48,.33,.041,.046,dark);
    part(k*1.48,2.12,3.48,.17,.4,.11,dark);
    part(k*.96,2.69,3.75,.12,.083,.05,amber);
    for(let i=0;i<5;i++){
      part(k*1.237,1.93,3-i*1.46,.032,1.13,.095,paint);
      if(i>0)part(k*1.235,2.26,3.73-i*1.46,.025,.32,1.28,cabin);
    }
    for(const z of [-2.4,2.31]){
      part(k*1.16,.45,z,1,1,1,dark,rubber).rotation.z=Math.PI/2;
      part(k*1.19,.45,z,.56,1,.56,paint,rubber).rotation.z=Math.PI/2;
    }
    part(k*.89,.84,3.77,.49,.38,.1,dark);
    part(k*.89,.84,3.84,.32,.25,.048,lamps);
    const halo=new T.Sprite(new T.SpriteMaterial({map:bloom,color:0xffd69a,transparent:true,
      blending:T.AdditiveBlending,depthWrite:false}));
    halo.position.set(k*.89,.84,3.91);halo.scale.setScalar(5);bus.add(halo);halos.push(halo);
  }
  const pool=new T.PointLight(0xffdfaa,0,10);
  bus.add(pool);pool.position.set(0,.96,5.6);
  return t=>{
    bus.visible=t!==null;
    if(!bus.visible)return;
    const on=t>.43&&t<.75 || t>1&&t<1.32 || t>1.68&&t<3.12 || t>3.74;
    lamps.color.setScalar(on?5:.13);
    pool.intensity=on?45:0;
    for(const halo of halos)halo.visible=on;
    bus.position.set(62,0,55.6-16*(1-Math.min(1,t/5.6))**2);
  };
}
