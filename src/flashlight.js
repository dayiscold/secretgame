import * as THREE from 'three';

// Static first-person model, in millimetres. Batch all parts sharing a finish;
// the beam, its target and the camera remain independent of this geometry.
function buildTorch(rig){
  const parts=new Map();
  function add(shape,material){
    if(!parts.has(material))parts.set(material,[]);
    parts.get(material).push(shape.index ? shape.toNonIndexed() : shape);
  }
  function turned(profile,material,segments=40){
    const geometry=new THREE.LatheGeometry(profile.map(([z,r])=>new THREE.Vector2(r,z)),segments);
    add(geometry.rotateX(Math.PI/2),material);
  }
  function trace(points,radius,material,steps=12){
    const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    add(new THREE.TubeGeometry(path,steps,radius,5),material);
  }

  // One small deterministic height map for the pebbled glove and cloth.
  const pixels=new Uint8Array(128*128);
  let seed=807;
  for(let i=0;i<pixels.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    pixels[i]=seed>>>24;
  }
  const grain=new THREE.DataTexture(pixels,128,128,THREE.RedFormat);
  grain.wrapS=grain.wrapT=THREE.RepeatWrapping;
  grain.magFilter=THREE.LinearFilter;
  grain.generateMipmaps=true;
  grain.minFilter=THREE.LinearMipmapLinearFilter;
  grain.needsUpdate=true;
  const finish=(color,roughness,metalness,emissive,relief=0)=>new THREE.MeshStandardMaterial({
    color,roughness,metalness,emissive,bumpMap:relief?grain:null,bumpScale:relief
  });
  const graphite=finish(0x42494d,.39,.61,0x10151a);
  const steel=finish(0x929995,.29,.82,0x242c2e);
  const rubber=finish(0x1e2224,.81,.04,0x080a0b);
  const brass=finish(0xb87537,.38,.72,0x392513);
  const leather=finish(0x564f46,.64,.04,0x191510,.00016);
  const cloth=finish(0x444c57,.88,.01,0x101418,.00024);
  const indicator=finish(0x7f9e94,.2,.26,0x8de9be);

  // Bevels, cooling fins and the tapered shoulder of the head.
  turned([[-128,38],[-128,46],[-125,49],[-121,49],[-120,47],[-105,47],
    [-103,45],[-78,45],[-74,44],[-52,29],[-48,28],[-46,26],
    [76,26],[80,25],[81,0]],graphite);
  turned([[-129,39],[-129,47],[-128,49],[-125,50],[-121,50],[-120,48]],rubber);
  turned([[-121,48],[-120,49],[-118,49],[-117,47]],steel);
  turned([[-115,46],[-114,48],[-108,48],[-107,46]],brass);
  for(let z=-102;z<=-81;z+=7){
    turned([[z,44],[z+.6,48],[z+1.6,49],[z+3.5,49],[z+4.5,48],[z+5,44]],graphite);
  }
  turned([[-79,44],[-78,46],[-76,46],[-75,44]],steel);
  turned([[-56,30],[-55,33],[-51,33],[-50,28]],rubber);
  turned([[-51,28],[-50,31],[-47,31],[-46,27]],steel);
  turned([[-44,26],[-43,28],[-39,28],[-38,26]],brass);
  turned([[-12,25],[-11,27],[70,27],[72,25]],rubber);
  turned([[70,25],[71,27],[73,27],[74,25]],steel);
  turned([[74,25],[76,28],[87,28],[90,25],[90,19],[88,17],[88,0]],rubber);
  turned([[87.9,14],[89,13],[89,0]],graphite);
  add(new THREE.TorusGeometry(9,.7,6,26,.8*Math.PI*2).rotateZ(Math.PI*.7).translate(0,0,89.3),rubber);
  add(new THREE.BoxGeometry(1.7,9,1).translate(0,7,89.35),rubber);
  // Shallow knurling on the battery cap and longitudinal grip on the bezel.
  for(let i=0;i<32;i++){
    const angle=Math.PI*i/16;
    add(new THREE.BoxGeometry(1.4,1.3,9).translate(0,28,81).rotateZ(angle),graphite);
    if(i%2===0)add(new THREE.BoxGeometry(3,1.8,7).translate(0,48,-111).rotateZ(angle),rubber);
  }
  // Recessed side switch in a machined socket, with a luminous status dot.
  function button(radius,y,height,z,material){
    add(new THREE.CylinderGeometry(radius-1,radius,height,24).translate(0,y,z).rotateZ(.69),material);
  }
  button(13,25,6,-25,graphite);
  button(11,28,2,-25,steel);
  button(9.5,29,3,-25,rubber);
  button(3.2,30.5,1.3,-25,indicator);

  // Sweep shaped sections along each finger. The last two columns control
  // width and depth independently to flatten the pads against the barrel.
  function sweep(rows,material,axis,sides=16,seam=-1){
    const vertices=[],uv=[],indices=[],ridge=[];
    const centers=rows.map(([x,y,z])=>new THREE.Vector3(x,y,z));
    const guide=new THREE.Vector3(...axis);
    for(let i=0;i<rows.length;i++){
      const tangent=centers[Math.min(i+1,rows.length-1)].clone().sub(centers[Math.max(0,i-1)]).normalize();
      const depth=tangent.clone().cross(guide).normalize();
      const width=depth.clone().cross(tangent);
      const [,,,a,b]=rows[i];
      for(let j=0;j<=sides;j++){
        const angle=j*Math.PI*2/sides;
        const p=centers[i].clone().addScaledVector(width,Math.cos(angle)*a).addScaledVector(depth,Math.sin(angle)*b);
        if(j===seam && i>0 && i<rows.length-1)ridge.push(p.toArray());
        vertices.push(p.x,p.y,p.z);
        uv.push(j/sides,i/(rows.length-1));
        if(i>0 && j>0){
          const k=i*(sides+1)+j;
          indices.push(k-sides-2,k-sides-1,k,k-sides-2,k,k-1);
        }
      }
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    add(geometry,material);
    if(ridge.length)trace(ridge,.64,rubber,2*ridge.length);
  }

  // Right palm, thumb and the creases at the flexed knuckles.
  sweep([[25,-17,-7,4,4],[25,-18,0,13,16],[25,-19,18,19,23],[27,-19,44,21,28],
    [29,-21,61,23,29],[33,-24,74,25,27],[39,-27,91,26,25],[47,-32,102,24,24]],leather,[1,0,0]);
  for(let i=0;i<4;i++){
    const z=2+i*19, tip=[8,4,6,16][i], r=[9.4,10,9.5,8.6][i];
    sweep([[21,-27,z,10,12],[13,-32,z,10,12],[2,-35,z,r,11],
      [-9,-34,z,r,10],[-15,-31,z,r-.6,9],[-21,-28,z,r,10],
      [-28,-22,z,r,10],[-32,-14,z,r-.5,8.8],[-34,-9,z,r-1,8],
      [-35,-2,z,r,8.8],[-34,10,z,r,8.7],[-30,19,z,r-.8,8],
      [-24,26,z,r,8.4],[-tip,32-i,z,r-1,7.8],[-tip+4,32-i,z,r*.65,5],
      [-tip+6,32-i,z,.1,.1]],leather,[0,0,1],16,14);
  }
  sweep([[34,-8,72,17,14],[36,4,56,17,16],[33,16,42,16,15],[26,27,27,14,14],
    [19,34,16,13,12],[13,39,7,12,10],[9,40,-3,13,11],[6,37,-12,12,10],
    [4,33,-20,10,9],[4,32,-24,7,6],[4,32,-26,.2,.2]],leather,[1,0,0],16,10);
  // Gathered jacket fabric and elastic cuff.
  sweep([[40,-30,91,29,27],[45,-33,105,34,32],[49,-35,109,42,40],[52,-37,115,44,43],
    [54,-38,121,38,38],[59,-40,127,45,43],[62,-43,134,48,46],[67,-45,143,45,44],[68,-48,153,49,49],
    [84,-59,180,51,52],[115,-84,239,57,58]],cloth,[1,0,0],24);
  sweep([[35,-27,80,24,23],[37,-28,82,32,31],[38,-29,86,34,33],[40,-30,90,33,32],
    [43,-32,97,34,32],[45,-33,103,34,32],[46,-34,106,32,31]],rubber,[1,0,0],24);

  for(const [material,shapes] of parts){
    const geometry=new THREE.BufferGeometry();
    for(const key of ['position','normal','uv']){
      const {itemSize}=shapes[0].attributes[key];
      const data=new Float32Array(shapes.reduce((sum,g)=>sum+g.attributes[key].array.length,0));
      let offset=0;
      for(const shape of shapes){
        const src=shape.attributes[key].array;
        data.set(src,offset); offset+=src.length;
      }
      geometry.setAttribute(key,new THREE.BufferAttribute(data,itemSize));
    }
    rig.add(new THREE.Mesh(geometry,material));
  }
  rig.scale.setScalar(.001);
  return indicator;
}

export function createHeldFlashlight(camera,torch){
  const rig=new THREE.Group();
  rig.name='held-flashlight';camera.add(rig);
  const indicator=buildTorch(rig);
  let stride=0, amplitude=0, raise=0, lateral=0, vertical=0;
  return function pose(dt,{moving,running,crouch,hidden,lit,turn,look}){
    stride+=dt*(running?14.1:crouch?7.2:10.1);
    amplitude=THREE.MathUtils.damp(amplitude,moving?(running?1:crouch?.3:.54):0,8,dt);
    raise=THREE.MathUtils.damp(raise,lit?1:0,9,dt);
    lateral=THREE.MathUtils.damp(lateral,THREE.MathUtils.clamp(turn*3,-.17,.17),7,dt);
    vertical=THREE.MathUtils.damp(vertical,THREE.MathUtils.clamp(look*2,-.12,.12),7,dt);
    const gait=Math.sin(stride), breathing=Math.sin(stride*.12);
    rig.visible=!hidden && raise>.015;
    rig.position.set(.211 + gait*amplitude*.020,-.162-(1-raise)*.24+Math.cos(stride*2)*amplitude*.011,-.49);
    rig.rotation.set(.04+(1-raise)*.43+vertical+breathing*.012,.088+lateral,gait*amplitude*.047);
    indicator.emissiveIntensity=lit?.85:0;
    // Keep the near cone clear of the first-person model, even while running.
    torch.position.set(.025+gait*amplitude*.015,-.035+Math.cos(stride*2)*amplitude*.011,-.19);
    torch.target.position.set(.02+lateral*3.2,-.06+vertical*3.4+breathing*.035,-6);
  };
}
