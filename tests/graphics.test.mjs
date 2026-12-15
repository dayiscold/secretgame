import assert from 'node:assert/strict';
import test from 'node:test';
import { graphicsQuality,renderPixelRatio,usesDirectRendering } from '../src/graphics.js';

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
