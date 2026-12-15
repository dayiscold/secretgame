import { randomBytes, randomInt, randomUUID } from 'node:crypto';

const codeAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const heartbeatMs = 30_000;
const maxRooms = 48;
const maxPlayers = 4;
const maxRequestBytes = 64 * 1024;
const maxPlayerBytes = 1024;
const maxActionBytes = 2048;
const maxActionBatch = 32;
const maxQueuedActions = 128;
const routes = new Set(['/lan/create', '/lan/join', '/lan/update', '/lan/leave']);

function send(res, status, payload, headers) {
  if (res.destroyed) return;
  const data = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  }).end(data);
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validStructure(value, depth = 0) {
  if (value === null || typeof value !== 'object') return true;
  return depth < 16 && Object.entries(value).every(([key, child]) =>
    key !== '__proto__' && validStructure(child, depth + 1));
}

function sameOrigin(req) {
  if (req.headers['sec-fetch-site'] === 'cross-site') return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  const scheme = req.socket.encrypted ? 'https' : 'http';
  try {
    return new URL(`${scheme}://${req.headers.host}`).origin === origin;
  } catch {
    return false;
  }
}

function readBody(req) {
  return new Promise(resolve => {
    let bytes = 0;
    let chunks = [];
    req.on('data', chunk => {
      bytes += chunk.length;
      if (bytes <= maxRequestBytes) {
        chunks.push(chunk);
      } else {
        chunks = [];
        resolve({ status: 413, error: 'Данные игры превышают допустимый размер.' });
      }
    });
    req.on('end', () => {
      if (bytes > maxRequestBytes) return;
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (isRecord(body) && validStructure(body)) {
          resolve({ body });
          return;
        }
      } catch {
        // A truncated request or malformed JSON cannot change a room.
      }
      resolve({ status: 400, error: 'Запрос должен содержать объект JSON.' });
    });
    req.on('error', () => resolve({ status: 400, error: 'Запрос прерван.' }));
  });
}

function validPlayer(player) {
  return player === undefined || (isRecord(player) && Buffer.byteLength(JSON.stringify(player)) <= maxPlayerBytes);
}

function makeRoomCode(rooms) {
  let code;
  do {
    code = Array.from({ length: 6 }, () => codeAlphabet[randomInt(codeAlphabet.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function view(room, member) {
  return {
    hostId: room.hostId,
    players: [...room.members.values()].map(({ id, name, player }) => ({ id, name, player })),
    world: room.world,
    actions: member.id === room.hostId ? room.actions : [],
  };
}

function collectActions(room, member, actions) {
  const fresh = [];
  let lastSeq = member.lastSeq;
  for (const action of actions) {
    if (action.seq <= lastSeq) continue;
    lastSeq = action.seq;
    fresh.push(action);
  }
  if (room.actions.length + fresh.length > maxQueuedActions) return false;
  member.lastSeq = lastSeq;
  for (const action of fresh) {
    room.actions.push({ id: member.id, action, cursor: ++room.cursor });
  }
  return true;
}

export function createLanHandler() {
  const rooms = new Map();
  const sessions = new Map();
  let nextSweep = 0;

  function remove(room, member) {
    if (room.hostId === member.id) {
      for (const token of room.members.keys()) sessions.delete(token);
      rooms.delete(room.code);
      return;
    }
    room.members.delete(member.token);
    sessions.delete(member.token);
    room.actions = room.actions.filter(entry => entry.id !== member.id);
  }

  function sweep(now) {
    if (now < nextSweep) return;
    nextSweep = now + 1000;
    for (const room of rooms.values()) {
      for (const member of room.members.values()) {
        if (now - member.heartbeat > heartbeatMs) {
          remove(room, member);
          if (member.id === room.hostId) break;
        }
      }
    }
  }

  return async function handleLan(req, res, path) {
    if (!routes.has(path)) {
      send(res, 404, { error: 'Команда сетевой игры не найдена.' });
      return;
    }
    if (req.method !== 'POST') {
      send(res, 405, { error: 'Для этой команды требуется POST.' }, { Allow: 'POST' });
      return;
    }
    if (!sameOrigin(req)) {
      send(res, 403, { error: 'Откройте игру по адресу сервера комнаты.' });
      return;
    }
    if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      send(res, 415, { error: 'Запрос должен иметь тип application/json.' });
      return;
    }
    if (Number(req.headers['content-length']) > maxRequestBytes) {
      send(res, 413, { error: 'Данные игры превышают допустимый размер.' }, { Connection: 'close' });
      return;
    }

    const { body, status, error } = await readBody(req);
    if (!body) {
      send(res, status, { error }, status === 413 ? { Connection: 'close' } : undefined);
      return;
    }
    const now = performance.now();
    sweep(now);

    if (path === '/lan/create' || path === '/lan/join') {
      if (!validPlayer(body.player) || (body.world != null && !isRecord(body.world)) ||
          (body.name !== undefined && typeof body.name !== 'string')) {
        send(res, 400, { error: 'Неверные данные игрока или комнаты.' });
        return;
      }
      const creating = path === '/lan/create';
      if (creating && rooms.size >= maxRooms) {
        send(res, 503, { error: 'На сервере достигнут предел комнат. Попробуйте позже.' });
        return;
      }
      const code = creating ? makeRoomCode(rooms) : (typeof body.code === 'string' ? body.code.trim().toUpperCase() : '');
      const id = randomUUID();
      const room = creating
        ? { code, hostId: id, members: new Map(), world: body.world ?? null, actions: [], cursor: 0 }
        : rooms.get(code);
      if (!room) {
        send(res, 404, { error: 'Комната с таким кодом не найдена.' });
        return;
      }
      if (room.members.size >= maxPlayers) {
        send(res, 409, { error: 'Комната заполнена (до 4 игроков).' });
        return;
      }
      const token = randomBytes(24).toString('base64url');
      const name = Array.from((body.name ?? '').replace(/[\p{Cc}\p{Cf}]/gu, '').trim()).slice(0, 24).join('');
      const member = { id, token, name: name || `Игрок ${room.members.size + 1}`, player: body.player ?? null, heartbeat: now, lastSeq: 0 };
      room.members.set(token, member);
      rooms.set(code, room);
      sessions.set(token, { room, member });
      send(res, 200, { code, id, token, ...view(room, member) });
      return;
    }

    const session = sessions.get(body.token);
    if (!session) {
      send(res, 410, { error: 'Комната закрыта или соединение прервано.' });
      return;
    }
    const { room, member } = session;
    if (path === '/lan/leave') {
      remove(room, member);
      send(res, 200, {});
      return;
    }

    const host = member.id === room.hostId;
    if ((!host && (body.world !== undefined || body.ack !== undefined)) ||
        (host && body.actions?.length > 0)) {
      send(res, 403, { error: 'Команда недоступна для этой роли в комнате.' });
      return;
    }
    const actions = body.actions === undefined ? [] : body.actions;
    if (!validPlayer(body.player) || (body.world !== undefined && !isRecord(body.world)) ||
        (body.ack !== undefined && (!Number.isSafeInteger(body.ack) || body.ack < 0 || body.ack > room.cursor)) ||
        !Array.isArray(actions) || actions.length > maxActionBatch || actions.some((action, index) =>
          !isRecord(action) || !Number.isSafeInteger(action.seq) || action.seq < 1 ||
          (index > 0 && action.seq <= actions[index - 1].seq) || Buffer.byteLength(JSON.stringify(action)) > maxActionBytes)) {
      send(res, 400, { error: 'Неверное состояние или действие игрока.' });
      return;
    }
    member.heartbeat = now;
    if (!collectActions(room, member, actions)) {
      send(res, 429, { error: 'Ведущий ещё обрабатывает действия. Повторите запрос.' });
      return;
    }
    if (body.player !== undefined) member.player = body.player;
    if (body.world !== undefined) room.world = body.world;
    if (body.ack !== undefined) room.actions = room.actions.filter(entry => entry.cursor > body.ack);
    send(res, 200, view(room, member));
  };
}
