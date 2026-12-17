import { MeshBasicMaterial } from 'three';
import { createFloorMonsters } from './monsters.js';

export function createPresence(world,scene,audio,random=Math.random){
  let time=0,next=21,faultUntil=0,quietUntil=0,task=null,figure=null,started=0;
  const crossings=new Set();
  // Sight lines through the two main junctions. The early shift cannot kill.
  const passages={
    routeTicket:{x:48.2,z:40.76,dx:-1,dz:0},
    nightPhone:{x:25.74,z:17.24,dx:0,dz:1},
    alteredPassage:{x:48.2,z:35,dx:0,dz:1},
  };
  const behind=(p,range,side=0)=>({
    x:p.x+Math.sin(p.yaw)*range+Math.cos(p.yaw)*side,
    y:p.y+.15,z:p.z+Math.cos(p.yaw)*range-Math.sin(p.yaw)*side,
  });
  const shadow=new MeshBasicMaterial({color:0x101514});
  function show(point,player){
    if(!figure){
      figure=createFloorMonsters(4);
      figure.body.traverse(node=>{if(node.isMesh){node.material=shadow;node.castShadow=false;}});
      scene.add(figure.body);
    }
    figure.body.position.copy(point);
    figure.body.rotation.y=Math.atan2(player.x-point.x,player.z-point.z);
    figure.body.visible=true;
    started=time;task=point;
  }
  function update(dt,player,{phase,hidden,hunting,lit,mutate,step,occupied}){
    time+=dt;
    const crossing=passages[step];
    if(crossing && !crossings.has(step) && !hidden && !occupied && !task && world.floorAt(player.y)===3){
      const {x,z,dx,dz}=crossing;
      const dist=Math.hypot(player.x-x,player.z-z);
      const facing=(player.x-x)*Math.sin(player.yaw)+(player.z-z)*Math.cos(player.yaw);
      const point={x,y:0,z,floor:3,dx,dz,yaw:Math.atan2(player.x-x,player.z-z)};
      if(dist>=7 && dist<14 && facing>dist*.86 && world.visibleTarget?.(player,point)){
        crossings.add(step);
        show(point,player);
        audio.play('metal',point,3);
        quietUntil=time+5;
        next=time+20;
      }
    }
    if(task){
      const age=time-started;
      if(hidden || occupied || world.floorAt(player.y)!==task.floor)resetFigure();
      else if(!task.normal){
        const run=Math.max(0,age-.65);
        figure.body.rotation.y=Math.atan2(task.dx,task.dz)*Math.min(1,run*7)+task.yaw*Math.max(0,1-run*7);
        figure.body.position.set(task.x+task.dx*run*4.3,task.y,task.z+task.dz*run*4.3);
        figure.animate(age,run>0,run>0);
        if(age>1.95){
          audio.play('whisper',behind(player,1.3,-.4),3);
          resetFigure();
        }
      }else if(age>1.3)resetFigure();
      else{
        const retreat=Math.max(0,age-.55);
        figure.body.position.set(task.x+task.normal.x*retreat*.45,task.y,task.z+task.normal.z*retreat*.45);
        figure.animate(age,false);
      }
    }
    if(phase<2 || hidden || time<next)return;
    next=time+18+random()*27;
    const floor=world.floorAt(player.y);
    const roll=random();
    if(hunting){
      if(lit && roll<.62){
        faultUntil=time+.39+random()*.32;
        audio.play('static');
      }
      return;
    }
    const doorways=world.observerDoor?.(player)??[];
    if(!occupied && doorways.length && roll<.34){
      show(doorways[Math.floor(random()*doorways.length)],player);
    }else if(roll<.52 && mutate){
      const prop=world.anomaly?.('shift',player);
      if(prop)audio.play('shift',prop,prop.floor);
    }else if(roll<.75){
      const whisper=roll<.64;
      const possible=whisper && roll<.57 ? world.targets.filter(target=>{
        const distance=Math.hypot(target.x-player.x,target.z-player.z);
        return target.type==='door' && target.floor!==floor && Math.abs(target.floor-floor)===1 && distance<9;
      }):[];
      const point=possible[Math.floor(random()*possible.length)]??behind(player,4.2,whisper?-1.5:1.9);
      audio.play(whisper?'whisper':'falseSteps',point,point.floor??floor);
    }else{
      quietUntil=time+5+random()*5;
    }
  }
  function resetFigure(){
    if(figure)figure.body.visible=false;
    task=null;
  }
  return {
    update,
    reset(){time=0;next=21;faultUntil=0;quietUntil=0;crossings.clear();resetFigure();},
    get fault(){return time<faultUntil;},
    get quiet(){return time<quietUntil;},
    get active(){return Boolean(task);},
    dispose(){figure?.dispose();shadow.dispose();},
  };
}
