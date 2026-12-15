import * as THREE from 'three';

export function createHeldFlashlight(camera,torch){
  const rig=new THREE.Group(), hand=new THREE.Group();
  rig.name='held-flashlight';camera.add(rig);rig.add(hand);
  const polymer=new THREE.MeshStandardMaterial({color:0x262b2c,roughness:.71});
  const alloy=new THREE.MeshStandardMaterial({color:0x667277,roughness:.34,metalness:.7,emissive:0x162128});
  const rubber=new THREE.MeshStandardMaterial({color:0x1e2221,roughness:.95});
  const sleeve=new THREE.MeshStandardMaterial({color:0x30363c,roughness:.91});
  const leather=new THREE.MeshStandardMaterial({color:0x383633,roughness:.76});
  const lens=new THREE.MeshStandardMaterial({color:0x9ca6a0,roughness:.22,metalness:.52,emissive:0xc4cdab});
  function ring(radius,length,z,material){
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,length,24),material);
    mesh.rotation.x=Math.PI/2;mesh.position.z=z;rig.add(mesh);
  }
  function capsule(radius,length,point,rx,rz){
    const mesh=new THREE.Mesh(new THREE.CapsuleGeometry(radius,length,4,8),leather);
    mesh.rotation.set(rx,0,rz);mesh.position.set(...point);hand.add(mesh);
  }
  ring(.033,.15,.035,polymer);
  for(let i=0;i<8;i++)ring(.034,.009,.025+i*.015,rubber);
  ring(.054,.063,-.069,alloy);ring(.055,.014,-.102,rubber);ring(.047,.006,-.113,lens);
  for(let i=0;i<4;i++)ring(.0548,.003,-.054-i*.009,rubber);
  ring(.041,.009,-.033,alloy);
  ring(.035,.005,.003,alloy);
  const button=new THREE.Mesh(new THREE.BoxGeometry(.024,.012,.033),rubber);
  button.position.set(0,.035,.01);rig.add(button);
  const arm=new THREE.Mesh(new THREE.CapsuleGeometry(.048,.22,6,12),sleeve);
  arm.rotation.x=1.86;arm.rotation.z=-.42;arm.position.set(.069,-.102,.139);hand.add(arm);
  capsule(.036,.054,[.025,-.044,.045],1.2,-.18);
  for(let i=0;i<4;i++)capsule(.011,.041,[-.021,-.021,.009+i*.021],.25,-.87);
  capsule(.015,.047,[.032,.006,.003],1.58,-.38);
  let stride=0, amplitude=0, raise=0, lateral=0, vertical=0;
  return function pose(dt,{moving,running,crouch,hidden,lit,turn,look}){
    stride+=dt*(running?14.1:crouch?7.2:10.1);
    amplitude=THREE.MathUtils.damp(amplitude,moving?(running?1:crouch?.3:.54):0,8,dt);
    raise=THREE.MathUtils.damp(raise,lit?1:0,9,dt);
    lateral=THREE.MathUtils.damp(lateral,THREE.MathUtils.clamp(turn*3,-.17,.17),7,dt);
    vertical=THREE.MathUtils.damp(vertical,THREE.MathUtils.clamp(look*2,-.12,.12),7,dt);
    const gait=Math.sin(stride), breathing=Math.sin(stride*.12);
    rig.visible=!hidden && raise>.015;
    rig.position.set(.222 + gait*amplitude*.020,-.207-(1-raise)*.24+Math.cos(stride*2)*amplitude*.011,-.49);
    rig.rotation.set(.04+(1-raise)*.43+vertical+breathing*.012,.025+lateral,gait*amplitude*.047);
    lens.emissiveIntensity=lit?.55:0;
    // Keep the near cone clear of the first-person model, even while running.
    torch.position.set(.025+gait*amplitude*.015,-.035+Math.cos(stride*2)*amplitude*.011,-.19);
    torch.target.position.set(.02+lateral*3.2,-.06+vertical*3.4+breathing*.035,-6);
  };
}
