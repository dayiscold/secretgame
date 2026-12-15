import { MeshBasicMaterial } from 'three';
import { createFloorMonsters } from './monsters.js';

export function createPresence(world,scene,audio,random=Math.random){
  let time=0,next=21,faultUntil=0,quietUntil=0,task=null,figure=null,started=0;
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
  function update(dt,player,{phase,hidden,hunting,lit,mutate}){
    time+=dt;
    if(task){
      const age=time-started;
      if(hidden || age>1.3 || world.floorAt(player.y)!==task.floor)resetFigure();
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
    if(doorways.length && roll<.34){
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
    reset(){time=0;next=21;faultUntil=0;quietUntil=0;resetFigure();},
    get fault(){return time<faultUntil;},
    get quiet(){return time<quietUntil;},
    dispose(){figure?.dispose();shadow.dispose();},
  };
}
