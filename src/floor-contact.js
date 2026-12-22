import { Vector3, Vector4 } from 'three';

// Keep references out of serializable userData. The active rig changes when
// the pursuer enters another storey or a scripted actor changes appearance.
const feet=new WeakMap();
export function trackFeet(body,rig){
  feet.set(body,rig.legs.map(leg=>leg.shoe));
}

export function floorContact(scene){
  const position=new Vector3();
  const contacts=[new Vector4(),new Vector4()];
  function update(viewer){
    let nearest=16*16,actor;
    for(const node of scene.children){
      if(!node.visible || node.scale.x<0 || !feet.has(node))continue;
      const d=node.position.distanceToSquared(viewer);
      if(d<nearest){nearest=d;actor=node;}
    }
    for(const [i,target] of contacts.entries()){
      if(!actor){target.w=0;continue;}
      const shoe=feet.get(actor)[i];
      shoe.getWorldPosition(position);
      target.set(position.x,position.y,position.z,shoe.scale.x);
    }
  }
  return {update,contacts};
}

export const footShadow=`
  float shoeOcclusion(vec3 p,vec4 foot){
    if(foot.w<=0.)return 0.;
    vec3 dp=foot.xyz-p;
    float lift=max(0.,abs(dp.y)-.048);
    float r=dot(dp.xz,dp.xz);
    float spread=foot.w+.045+lift*.55;
    return (.63*exp(-r/(spread*spread))+.33*exp(-r*7.))*exp(-lift*11.);
  }
`;
