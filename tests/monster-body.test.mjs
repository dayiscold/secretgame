import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Raycaster,Vector3} from 'three';
import {createFloorMonsters} from '../src/monsters.js';

test('у пропуска, воротника и кармана фартука нормали направлены к фонарю',t=>{
  const actor=createFloorMonsters();
  t.after(()=>actor.dispose());
  for(const [floor,x,y] of [[3,.021,1.052],[3,.055,1.355],[4,-.012,.787]]){
    actor.selectFloor(floor);
    const rig=actor.samplePose(0,0,0,0,0);
    const coat=rig.model.getObjectByName('Форма и фурнитура');
    // Cast in garment coordinates. The shadow offset uses the authored normal
    // even on double-sided materials, before the lighting shader flips it.
    const ray=new Raycaster(new Vector3(x,y,.5),new Vector3(0,0,-1));
    const hit=ray.intersectObject(coat,false)[0];
    assert.ok(hit && hit.face.normal.z>0 && hit.normal.z>0, String(floor));
  }
});

test('при погоне хотя бы одна подошва сохраняет опору на всём цикле шага',t=>{
  const actor=createFloorMonsters();
  t.after(()=>actor.dispose());
  for(const floor of [3,4,5]){
    actor.selectFloor(floor);
    for(let i=0;i<60;i++){
      const rig=actor.samplePose(i/30,i/60,1,1,0);
      actor.body.updateMatrixWorld(true);
      const ground=Math.min(...rig.legs.map(({shoe})=>new Box3().setFromObject(shoe,true).min.y));
      assert.ok(ground>=-.0001 && ground<.003,'Этаж '+floor+', фаза '+i+'/60');
    }
  }
});

