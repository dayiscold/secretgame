import { cp, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';

await mkdir('dist/vendor', { recursive: true });
for (const path of ['index.html','style.css','src','assets','server.mjs','lan-server.mjs']) {
  if (existsSync(path)) await cp(path, 'dist/' + path, { recursive:true });
}
for (const name of ['three.module.js','three.core.js']) await cp('node_modules/three/build/' + name, 'dist/vendor/' + name);
await cp('node_modules/three/LICENSE','dist/vendor/THREE-LICENSE');
console.log('Готово. Запуск автономной сборки — node dist/server.mjs');
