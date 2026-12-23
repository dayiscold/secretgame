import * as T from 'three';
import {buildWinterFlat,flatSolids} from './winter-flat.js';
import {buildWinterYard} from './winter-yard.js';
import {winterSurfaces} from './winter-flat-art.js';
import {stairwell} from './house-art-stair.js';
import {furnish} from './house-art-life.js';

// Sample nearby lights into a fixed budget. A switch, a floor change or
// the blackout only changes uniforms, never the material program variants.
export function buildHouse(scene,quality){
  const root=new T.Group();scene.add(root);
  const yard=buildWinterYard(root,quality,{year:2004,openFloors:[3,5]});
  const result={root,flatSolids,yardSolids:yard.solids};
  if(typeof document==='undefined')return {...result,update(){}};
  const small=quality==='integrated'||quality==='low';
  const surfaces=winterSurfaces(2004),lights=[];
  const home=buildWinterFlat(root,quality,{floor:5,surfaces});
  const guest=buildWinterFlat(root,quality,{floor:3,surfaces});
  function collect(group,room){
    const remove=[];
    group.traverse(o=>{
      if(o.isPointLight){
        const {x,y,z}=o.getWorldPosition(new T.Vector3());
        lights.push({x,y,z,color:o.color,power:o.intensity,bulb:o,room:o.intensity?room:'tv'});
        remove.push(o);
      }
    });
    remove.forEach(o=>o.removeFromParent());
  }
  collect(home.root,'home');collect(guest.root,'guest');collect(yard.root,'yard');
  const stairs=stairwell(root,surfaces,lights),life=furnish(root,surfaces,lights);
  const pool=Array.from({length:small?4:7},()=>{
    const l=new T.PointLight(0xffcc88,0,5.6,1.77);root.add(l);return l;
  });
  const guestState={lights:true,dishes:true};
  if(!small){
    home.root.traverse(m=>{if(m.isMesh && !m.material.transparent)m.castShadow=true;});
  }
  function update(time,s,eye){
    const {x,y,z}=eye??s.player,f=s.flags;
    const inside=z>1.3,stair=z>=7;
    yard.root.visible=z<7.7 || y<3;
    guest.root.visible=z<.1||Math.abs(y-7.5)<3.7;
    home.root.visible=z<.1||y>9;
    if(home.root.visible)home.update(time,{
      lights:s.lights,tv:s.tv,channel:f.channel,kettle:f.pot&&!f.meal&&!f.dishes&&s.stage!=='dishes',
      dishes:s.stage!=='dishes',changed:f.changed,
      todo:s.stage==='dishes'&&s.busy?{id:'dishes'}:null
    });
    if(guest.root.visible)guest.update(time,guestState);
    if(yard.root.visible)yard.update(time,{oppositeLit:false});
    stairs(time,s);life(time,s);
    for(const l of lights){
      const d=(l.x-x)**2+(l.z-z)**2+(l.y-y)**2;
      const power=l.bulb?.intensity??l.power;
      let gain=1;
      if(l.room==='stair')gain=s.power?1:0;
      if(l.room==='store')gain=s.doors.store?.76:.36;
      if(l.room==='guest')gain=s.doors.dwelling||!stair||!inside?1:0;
      if(l.room==='home'||l.room==='tv')gain=stair&&!s.doors.flat?0:1;
      if(l.room==='bath')gain=s.lights&&s.doors.bath?1:0;
      if(l.room==='yard'&&inside)gain=0;
      if(l.room==='stair'&&!stair&&z>0&&y>5&&!s.doors.flat)gain=0;
      l.watt=power*gain;
      // The window must remain backlit even from across the yard.
      l.rank=f.figure && l.room==='home' && l.watt && z<0?l.watt:l.watt/(1+d);
    }
    lights.sort((a,b)=>b.rank-a.rank);
    pool.forEach((lamp,i)=>{
      const l=lights[i];
      lamp.position.set(l.x,l.y,l.z);
      lamp.color.set(l.color);
      lamp.distance=l.room==='yard'?8.1:5.35;
      lamp.intensity=l.watt;
    });
  }
  return {...result,update};
}
