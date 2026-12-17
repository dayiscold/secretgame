// Both the LAN server and the portable build use the same public asset list.
// Only these four cropped materials have been cleared for use as photos.
const materials = new Set(['ash-floor.jpg', 'oak.jpg', 'plaster.jpg', 'walnut.jpg']);

export function isPublicFile(path) {
  if (path === 'index.html' || path === 'style.css') return true;
  if (/^vendor\/three\.(module|core)\.js$/.test(path)) return true;
  if (/^src\/[\w-]+\.js$/.test(path)) return true;
  if (path.startsWith('assets/materials/')) return materials.has(path.slice('assets/materials/'.length));
  return path === 'assets/audio/scream-credits.txt' ||
    /^assets\/(audio|music)\/[\w-]+\.(wav|ogg|flac|mp3)$/.test(path);
}
