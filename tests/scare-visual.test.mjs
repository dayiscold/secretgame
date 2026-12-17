import assert from 'node:assert/strict';
import test from 'node:test';
import { Color } from 'three';
import { createScareVisual, scareBeat } from '../src/scare-visual.js';

test('крик и пик рывка приходятся на 160 мс и для поимки, и для ложной атаки',()=>{
  for(const [kind,duration] of [['ambush',950],['caught',1450]]){
    const hit=scareBeat(kind,160/duration);
    assert.equal(hit.pulse,1);
    assert.equal(hit.impact,1);
    assert.equal(hit.opacity,1);
    assert.equal(hit.lethal,kind==='caught');
    assert.ok(scareBeat(kind,80/duration).pulse<hit.pulse);
    assert.equal(scareBeat(kind,400/duration).pulse,0);
    assert.equal(scareBeat(kind,1).opacity,0);
    for(let i=0;i<=100;i++)assert.equal(scareBeat(kind,i/100,true).pulse,0);
  }
});

test('ложная атака возвращает игровой кадр и не меняет настройки основного рендера',()=>{
  const color=new Color(0x282733), poses=[], frames=[];
  let target=null,alpha=.7,copies=0;
  const renderer={
    autoClear:true,
    getSize:s=>s.set(800,450),
    getDrawingBufferSize:s=>s.set(800,450),
    getRenderTarget:()=>target,
    setRenderTarget:value=>{target=value;},
    getClearAlpha:()=>alpha,
    getClearColor:out=>out.copy(color),
    setClearColor(c,a){color.set(c);alpha=a;},
    copyFramebufferToTexture(){copies++;},
    render(scene,camera){
      if(target){
        const face=scene.children.find(entry=>entry.isGroup && entry.visible);
        const skin=face.children[0];
        poses.push({jaw:skin.morphTargetInfluences[0],roll:camera.rotation.z});
      }else{
        const values=scene.children[0].material.uniforms;
        frames.push({pulse:values.pulse.value,captured:values.captured.value,lethal:values.lethal.value});
      }
    },
  };
  const scare=createScareVisual(renderer);
  for(const floor of [3,4,5]){
    scare.render(floor,'ambush',.04,false,'west');
    scare.render(floor,'ambush',160/950,false,'west');
    assert.ok(poses.at(-1).jaw>poses.at(-2).jaw);
    assert.deepEqual(frames.at(-1),{pulse:1,captured:true,lethal:false});
    const before=frames.length;
    scare.render(floor,'ambush',1,false,'west');
    assert.equal(frames.length,before);
    scare.render(floor,'ambush',160/950,true,'east');
    assert.equal(Math.abs(poses.at(-1).roll),0);
    assert.deepEqual(frames.at(-1),{pulse:0,captured:false,lethal:false});
    scare.render(floor,'glimpse',.5,false);
    assert.equal(frames.at(-1).captured,false);
    scare.render(floor,'caught',160/1450,false);
    assert.deepEqual(frames.at(-1),{pulse:1,captured:false,lethal:true});
  }
  assert.equal(copies,6);
  assert.equal(target,null);
  assert.equal(renderer.autoClear,true);
  assert.equal(alpha,.7);
  assert.equal(color.getHex(),0x282733);
});
