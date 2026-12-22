import assert from 'node:assert/strict';
import test from 'node:test';
import { graphicsQuality,initialQuality,renderPixelRatio,usesDirectRendering } from '../src/graphics.js';
import {Group,Scene,Vector3} from 'three';
import {floorContact,trackFeet} from '../src/floor-contact.js';

test('тени у ступней следуют за новой моделью и исчезают вместе с преследователем',()=>{
  const scene=new Scene(),body=new Group(),view=new Vector3();
  scene.add(body);body.position.set(1,0,2);
  const feet=[new Group(),new Group(),new Group(),new Group()];
  feet.forEach((f,i)=>{body.add(f);f.position.x=i+.5;f.scale.x=.08;});
  const bind=(i)=>trackFeet(body,{legs:feet.slice(i,i+2).map(shoe=>({shoe}))});
  const {contacts,update}=floorContact(scene);
  bind(0);update(view);
  assert.deepEqual(contacts.map(v=>v.x),[1.5,2.5]);
  body.position.x+=2;bind(2);update(view);
  assert.deepEqual(contacts.map(v=>v.x),[5.5,6.5]);
  body.visible=false;update(view);
  assert.ok(contacts.every(v=>v.w===0));
});

test('первый запуск выбирает высокое качество с учётом ресурсов и сохранённых настроек',()=>{
  assert.equal(initialQuality(undefined,{deviceMemory:8,hardwareConcurrency:8}),'high');
  assert.equal(initialQuality(undefined,{deviceMemory:4,hardwareConcurrency:12}),'integrated');
  assert.equal(initialQuality(undefined,{hardwareConcurrency:4}),'integrated');
  assert.equal(initialQuality('medium',{deviceMemory:8}),'medium');
  assert.equal(initialQuality('high',{deviceMemory:2}),'high');
  assert.equal(initialQuality('integrated',{}),'integrated');
  assert.equal(renderPixelRatio('high',3840,2160,2),1);
  assert.equal(renderPixelRatio('high',1280,720,2),1.65);
});

test('режим встроенной графики ограничивает размер буфера на полноэкранных дисплеях',()=>{
  assert.equal(graphicsQuality(undefined),'integrated');
  assert.equal(graphicsQuality('medium'),'medium');
  assert.ok(usesDirectRendering('integrated'));
  const ratio=renderPixelRatio('integrated',3840,2160,2);
  assert.equal(3840*ratio,1152);
  assert.equal(2160*ratio,648);
  assert.equal(renderPixelRatio('integrated',800,450,2),.70);
  assert.ok(renderPixelRatio('integrated',3840,2160,2,.64)<ratio);
});
