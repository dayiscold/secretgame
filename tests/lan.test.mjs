import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';

async function startServer(t) {
  const server = spawn(process.execPath, ['server.mjs'], {
    cwd: new URL('../', import.meta.url),
    env: { ...process.env, PORT: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const closed = once(server, 'close');
  t.after(async () => {
    server.kill();
    await closed;
  });

  const address = await new Promise((resolve, reject) => {
    let output = '';
    server.once('error', reject);
    server.once('close', code => reject(new Error(`Сервер завершился с кодом ${code}: ${output}`)));
    server.stdout.setEncoding('utf8').on('data', chunk => {
      output += chunk;
      const match = output.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match) resolve(match[0]);
    });
    server.stderr.setEncoding('utf8').on('data', chunk => { output += chunk; });
  });
  return async (route, body, status = 200, origin = address) => {
    const response = await fetch(`${address}/lan/${route}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result));
    return result;
  };
}

test('участники LAN-комнаты обмениваются позами, действиями и состоянием мира', { timeout: 10_000 }, async t => {
  const request = await startServer(t);
  const hostPose = { x: 47.9, y: 0, z: 17.2, yaw: Math.PI / 2, flashlight: false };
  const guestPose = { x: 47.9, y: 3.6, z: 18, yaw: 0, flashlight: true };
  const host = await request('create', { name: 'Ведущий', player: hostPose });
  const guest = await request('join', { code: host.code.toLowerCase(), name: 'Гость' });
  assert.equal(guest.hostId, host.id);
  assert.notEqual(guest.id, host.id);
  assert.deepEqual(guest.players, [
    { id: host.id, name: 'Ведущий', player: hostPose },
    { id: guest.id, name: 'Гость', player: null },
  ]);
  assert.equal(guest.world, null);

  const interact = { seq: 1, type: 'interact', target: 12 };
  await request('update', { token: guest.token, player: guestPose, actions: [interact] });
  await request('update', { token: guest.token, actions: [interact] });
  const pending = await request('update', { token: host.token });
  assert.deepEqual(pending.players.find(player => player.id === guest.id)?.player, guestPose);
  assert.equal(pending.actions.length, 1);
  const [{ cursor, id, action }] = pending.actions;
  assert.equal(id, guest.id);
  assert.deepEqual(action, interact);

  const sharedWorld = { power: true, doors: [false, true], chapter: 3 };
  await request('update', { token: host.token, ack: cursor, world: sharedWorld });
  await request('update', { token: guest.token, world: { power: false } }, 403);
  const synced = await request('update', { token: guest.token, actions: [interact] });
  assert.deepEqual(synced.world, sharedWorld);
  assert.deepEqual(synced.actions, []);
  assert.deepEqual((await request('update', { token: host.token })).actions, []);

  await request('leave', { token: guest.token });
  assert.deepEqual((await request('update', { token: host.token })).players.map(player => player.id), [host.id]);
  const returning = await request('join', { code: host.code, name: 'Гость' });
  assert.deepEqual(returning.world, sharedWorld);
  await request('leave', { token: host.token });
  await request('update', { token: returning.token }, 410);
  await request('join', { code: host.code }, 404);
});

test('LAN-комнаты разделены, принимают до четырёх игроков и проверяют источник запросов', { timeout: 10_000 }, async t => {
  const request = await startServer(t);
  await request('create', { name: 'Гость' }, 403, 'http://other.example');
  const firstRoom = await request('create', { name: 'Первая комната' });
  const secondRoom = await request('create', { name: 'Вторая комната' });
  assert.notEqual(firstRoom.code, secondRoom.code);
  for (const name of ['Первый', 'Второй', 'Третий']) await request('join', { code: firstRoom.code, name });
  await request('join', { code: firstRoom.code }, 409);

  const state = await request('update', { token: secondRoom.token });
  assert.deepEqual(state.players.map(player => player.id), [secondRoom.id]);
  assert.equal(state.world, null);
});
