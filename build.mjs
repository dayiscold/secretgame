import { cp, mkdir, readdir } from 'node:fs/promises';
import { isPublicFile } from './public-files.mjs';

await mkdir('dist/vendor', { recursive: true });
for (const path of ['index.html','style.css','server.mjs','lan-server.mjs','public-files.mjs']) {
  await cp(path, 'dist/' + path);
}
for (const dir of ['src','assets/materials','assets/audio','assets/music']) {
  for (const file of await readdir(dir, {withFileTypes:true})) {
    const path = dir + '/' + file.name;
    if (file.isFile() && isPublicFile(path)) await cp(path, 'dist/' + path);
  }
}
for (const name of ['three.module.js','three.core.js']) await cp('node_modules/three/build/' + name, 'dist/vendor/' + name);
await cp('node_modules/three/LICENSE','dist/vendor/THREE-LICENSE');
console.log('Готово. Запуск автономной сборки — node dist/server.mjs');
