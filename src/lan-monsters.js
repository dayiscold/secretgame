import { MathUtils } from 'three';

export function monsterState(monster,moving){
  if(!monster.body.visible)return null;
  const {position,rotation,userData}=monster.body;
  const {x,y,z}=position;
  return {x,y,z,yaw:rotation.y,floor:userData.floor,moving,lunging:userData.lunging===true};
}

export function showMonster(monster,state,dt,time,stoop=0){
  const {body}=monster;
  if(!state || ![state.x,state.y,state.z,state.yaw].every(Number.isFinite)){
    body.visible=false;
    return;
  }
  const variant=state.variant??state.floor;
  if(body.userData.floor!==variant)monster.selectFloor(variant);
  const snap=!body.visible || body.position.distanceToSquared(state)>16;
  const blend=snap?1:1-Math.exp(-dt*14);
  body.position.lerp(state,blend);
  const yaw=state.yaw-body.rotation.y;
  body.rotation.y+=MathUtils.euclideanModulo(yaw+Math.PI,2*Math.PI)*blend-Math.PI*blend;
  body.visible=true;
  monster.animate(time,state.moving===true,state.hunting===true,state.lunging===true,stoop);
}
