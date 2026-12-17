import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPublicFile } from '../public-files.mjs';

test('сервер и сборка пропускают игровые ресурсы и исключают офисные снимки и журналы', () => {
  for (const path of ['index.html','style.css','src/hall-route.js','vendor/three.core.js',
    'assets/materials/ash-floor.jpg','assets/audio/scream-credits.txt','assets/music/hunt.wav',
    'assets/audio/sfx100v2_door_01.ogg']) assert.equal(isPublicFile(path),true,path);
  for (const path of ['officephoto/312/IMG_0001.JPG','officephoto.zip','debug.log',
    'assets/IMG_0001.jpg','assets/materials/IMG_0001.jpg','assets/materials/office.jpg',
    'assets/music/officephoto.7z','assets/audio/debug.log','src/notes.txt',
    'assets/materials/../officephoto/oak.jpg']) assert.equal(isPublicFile(path),false,path);
});
