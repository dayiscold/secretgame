import * as THREE from 'three';

const {damp, lerp} = THREE.MathUtils;
const jacketColors = [0x495762, 0x605042, 0x40564c, 0x545365];
const bootHeight = .071;
const legLength = .395;

export function createLanAvatars(scene, world) {
  const avatars = new Map();
  const group = new THREE.Group();
  group.name = 'lan-players';
  scene.add(group);

  const oval = new THREE.SphereGeometry(1, 10, 8);
  const rounded = new THREE.CapsuleGeometry(1, 2, 4, 8);
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 12);
  const profile = [[.115, 0], [.153, .08], [.154, .22], [.194, .38], [.207, .46], [.181, .51], [.071, .54], [0, .54]];
  const torsoGeometry = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 16);
  const material = (color, roughness = .86, extra = {}) => new THREE.MeshStandardMaterial({color, roughness, ...extra});
  const jackets = jacketColors.map(color => material(color));
  const trousers = material(0x2b3136);
  const leather = material(0x222020, .62);
  const flesh = material(0xa18671, .72);
  const hair = material(0x302a25);
  const knit = material(0x9f9e91);
  const torchBody = material(0x272d2e, .46, {metalness: .4});
  const lensOn = material(0xf5ebca, .27, {emissive: 0xffe6aa, emissiveIntensity: 1.65});

  const spot = new THREE.SpotLight(0xffe9cf, 0, 10, .45, .68, 2);
  spot.name = 'lan-teammate-light';
  group.add(spot, spot.target);
  group.visible = false;
  const aim = new THREE.Vector3();
  const lightRotation = new THREE.Quaternion();

  function part(parent, geometry, paint, x, y, z, sx, sy, sz) {
    const mesh = new THREE.Mesh(geometry, paint);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function createAvatar(player) {
    const root = new THREE.Group();
    root.name = 'lan-player-' + player.id;
    root.position.set(player.x, player.y, player.z);
    root.rotation.y = player.yaw;
    group.add(root);
    const colorIndex = [...player.id].reduce((sum, char) => sum + char.codePointAt(0), 0) % jackets.length;
    const jacket = jackets[colorIndex];

    const torso = new THREE.Group();
    root.add(torso);
    part(torso, torsoGeometry, jacket, 0, 0, 0, 1, 1, .63).castShadow = true;
    part(torso, oval, trousers, 0, .023, .008, .147, .091, .105);
    part(torso, cube, leather, 0, .057, -.086, .233, .025, .04);
    part(torso, cube, knit, 0, .389, -.118, .015, .225, .009);
    for (const side of [-1, 1]) {
      const lapel = part(torso, cube, jacket, side * .04, .472, -.092, .04, .123, .022);
      lapel.rotation.z = side * -.32;
    }
    part(torso, cylinder, flesh, 0, .543, -.009, .049, .106, .048);
    part(torso, cube, knit, -.079, .363, -.112, .046, .055, .009);

    const head = new THREE.Group();
    head.position.set(0, .665, -.012);
    torso.add(head);
    part(head, oval, flesh, 0, .007, 0, .091, .119, .091).castShadow = true;
    part(head, oval, flesh, 0, -.048, -.02, .074, .063, .073);
    part(head, oval, hair, 0, .051, .022, .094, .087, .09);
    part(head, oval, flesh, 0, -.01, -.089, .019, .025, .021);
    for (const side of [-1, 1]) {
      part(head, oval, flesh, side * .09, -.009, .007, .014, .028, .017);
      part(head, oval, hair, side * .037, .017, -.079, .018, .008, .008);
      part(head, oval, hair, side * .039, .035, -.077, .022, .006, .008);
    }

    const arms = [];
    const legs = [];
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * .194, .456, .002);
      arm.rotation.z = side * .075;
      torso.add(arm);
      part(arm, rounded, jacket, 0, -.122, 0, .061, .082, .060);
      const elbow = new THREE.Group();
      elbow.position.y = -.246;
      arm.add(elbow);
      part(elbow, rounded, jacket, 0, -.105, 0, .048, .068, .046);
      part(elbow, oval, flesh, 0, -.232, 0, .033, .061, .027);
      arms.push({arm, elbow});

      const thigh = new THREE.Group();
      thigh.position.x = side * .081;
      root.add(thigh);
      part(thigh, rounded, trousers, 0, -legLength / 2, 0, .077, .104, .082).castShadow = true;
      const calf = new THREE.Group();
      calf.position.y = -legLength;
      thigh.add(calf);
      part(calf, rounded, trousers, 0, -legLength / 2, 0, .060, .104, .057).castShadow = true;
      const foot = new THREE.Group();
      foot.position.y = -legLength;
      calf.add(foot);
      part(foot, oval, leather, 0, -.028, -.045, .064, .043, .115);
      legs.push({thigh, calf, foot});
    }

    const torch = new THREE.Group();
    torch.position.set(.007, -.215, -.023);
    arms[1].elbow.add(torch);
    part(torch, cylinder, torchBody, 0, 0, 0, .028, .103, .028);
    part(torch, cylinder, torchBody, 0, -.061, 0, .038, .040, .038);
    const lens = part(torch, cylinder, lensOn, 0, -.083, 0, .032, .005, .032);

    const avatar = {root, torso, head, arms, legs, torch, lens, crouch: Number(player.crouch), pitch: player.pitch, gait: 0, stride: 0};
    avatars.set(player.id, avatar);
    return avatar;
  }

  function poseLeg({thigh, calf, foot}, hip, footY, footZ) {
    const y = footY - hip;
    const distance = Math.min(Math.hypot(y, footZ), legLength * 2 - .001);
    const lift = Math.sqrt(legLength ** 2 - (distance / 2) ** 2);
    const kneeY = y / 2 - footZ / distance * lift;
    const kneeZ = footZ / 2 + y / distance * lift;
    const angle = Math.atan2(-kneeZ, -kneeY);
    const lower = Math.atan2(kneeZ - footZ, kneeY - y);
    thigh.position.y = hip;
    thigh.rotation.x = angle;
    calf.rotation.x = lower - angle;
    foot.rotation.x = -lower;
  }

  function pose(avatar, player, dt) {
    const {root, torso, head, arms, legs, torch} = avatar;
    const {x, y, z, yaw} = player;
    const distance = Math.hypot(x - root.position.x, z - root.position.z);
    const teleport = distance > 3.5 || Math.abs(y - root.position.y) > 1.8;
    const t = teleport ? 1 : 1 - Math.exp(-13 * dt);
    root.position.set(lerp(root.position.x, x, t), lerp(root.position.y, y, t), lerp(root.position.z, z, t));
    const angle = yaw - root.rotation.y;
    root.rotation.y += Math.atan2(Math.sin(angle), Math.cos(angle)) * t;
    root.visible = !player.hidden;
    if (!root.visible) return;

    avatar.crouch = damp(avatar.crouch, Number(player.crouch), 10, dt);
    avatar.pitch = damp(avatar.pitch, player.pitch, 13, dt);
    const step = player.running ? .21 : .145;
    avatar.stride = damp(avatar.stride, !teleport && distance > .023 ? step : 0, 12, dt);
    avatar.gait += dt * (player.running ? 16 : 10 - avatar.crouch * 3);
    const hip = lerp(.815, .378, avatar.crouch) + Math.abs(Math.sin(avatar.gait)) * avatar.stride * .1;
    torso.position.y = hip;
    torso.rotation.x = -avatar.crouch * .36;
    head.rotation.x = avatar.pitch * .64 - torso.rotation.x * .7;
    for (const [i, leg] of legs.entries()) {
      const stride = Math.sin(avatar.gait + i * Math.PI) * avatar.stride;
      poseLeg(leg, hip, bootHeight + Math.max(0, stride) * .32, -stride);
      const {arm, elbow} = arms[i];
      const carrying = i === 1 && player.flashlight;
      arm.rotation.x = damp(arm.rotation.x, carrying ? .42 : stride * -1.6 + avatar.crouch * .4, 12, dt);
      elbow.rotation.x = damp(elbow.rotation.x, carrying ? Math.PI / 2 + avatar.pitch - torso.rotation.x - arm.rotation.x : .2 + avatar.crouch * .52, 12, dt);
    }
    torch.visible = player.flashlight;
  }

  function clear() {
    for (const {root} of avatars.values()) root.removeFromParent();
    avatars.clear();
    spot.intensity = 0;
    group.visible = false;
  }

  return {
    update(players, selfId, dt, observer) {
      group.visible = true;
      const seen = new Set();
      const viewer = observer ?? players.find(player => player.id === selfId);
      let lightSource = null;
      let lightDistance = 11;
      for (const player of players) {
        if (player.id === selfId) continue;
        seen.add(player.id);
        const avatar = avatars.get(player.id) ?? createAvatar(player);
        pose(avatar, player, dt);
        if (!player.flashlight || !avatar.root.visible || !viewer) continue;
        const p = avatar.root.position;
        const distance = Math.hypot(p.x - viewer.x, p.y - viewer.y, p.z - viewer.z);
        if (distance >= lightDistance || Math.abs(p.y - viewer.y) > 2.2) continue;
        if (world && !world.visibleTarget(viewer, {x: p.x, z: p.z, floor: player.floor})) continue;
        lightSource = avatar;
        lightDistance = distance;
      }
      for (const [id, {root}] of avatars) {
        if (seen.has(id)) continue;
        root.removeFromParent();
        avatars.delete(id);
      }
      spot.intensity = lightSource ? 36 : 0;
      if (lightSource) {
        lightSource.lens.getWorldPosition(spot.position);
        aim.set(0, -1, 0).applyQuaternion(lightSource.lens.getWorldQuaternion(lightRotation));
        spot.target.position.copy(spot.position).addScaledVector(aim, 4);
      }
    },
    clear
  };
}
