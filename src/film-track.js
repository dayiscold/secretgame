import * as THREE from 'three';
import { splices } from './night-rounds.js';

// Projector registration marks. The two vertical strips stay in peripheral
// vision as the player backs over a mark looking towards the west.
export function createFilmTrack(scene){
  const track=new THREE.Group();
  track.name='film-track';
  track.visible=false;
  scene.add(track);
  const box=new THREE.BoxGeometry();
  const marks=splices.map(({x},index)=>{
    const material=new THREE.MeshBasicMaterial({color:0xffe6af,toneMapped:false});
    const stripe=(dx,y,z,w,h,d)=>{
      const mesh=new THREE.Mesh(box,material);
      mesh.position.set(x+dx,7.2+y,z);
      mesh.scale.set(w,h,d);
      track.add(mesh);
    };
    for(const offset of [-.16,.16])stripe(offset,.012,17.25,.04,.008,2.24);
    for(let i=0;i<14;i++)stripe(0,.012,16.21+.16*i,.095,.008,.075);
    for(const z of [16.12,18.38]){
      for(const dx of [-.8,.8]){
        stripe(dx,1.27,z,.025,2.54,.015);
        for(let i=0;i<=index;i++)stripe(dx,1.6-i*.12,z,.18,.036,.023);
      }
    }
    return material;
  });
  return (environment,floor)=>{
    track.visible=floor===5 && Number.isInteger(environment?.mark);
    if(track.visible)marks.forEach((m,i)=>{
      m.color.setHex(i===environment.mark?0xffe3a2:i<environment.mark?0x275048:0x394147);
    });
  };
}
