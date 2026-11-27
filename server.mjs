import { createServer } from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const passages = [
  'The best way to learn is to build. Every mistake teaches you something new, and every small victory gives you the courage to keep going.',
  'The city was quiet before sunrise. One by one, the windows lit up as the first trains carried people across the river.',
  'Somewhere beyond the last streetlight, a road climbed into the hills. The air grew colder and the stars looked close enough to touch.'
];
const scoresPath = fileURLToPath(new URL('./scores.json', import.meta.url));
let scores;
try {
  scores = JSON.parse(await readFile(scoresPath, 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
  scores = [];
}
let saving = Promise.resolve();
const players = new Map();
const rooms = new Map();
const queue = new Set();
let queueSince = 0;
const season = () => new Date().toISOString().slice(0, 7);

function driverName(value) {
  return typeof value === 'string' ? Array.from(value.replace(/[\u0000-\u001f\u007f]/g, '').trim()).slice(0, 20).join('') : '';
}

function send(player, value) {
  player.stream?.write('data: ' + JSON.stringify(value) + '\n\n');
}
function standings(scope) {
  const latestNames = new Map(scores.map(score => [score.player, score.name]));
  return scores.filter(score => scope === 'all' || score.season === season()).sort((a, b) => b.wpm - a.wpm || b.accuracy - a.accuracy).filter((score, index, list) => list.findIndex(other => other.player === score.player) === index).slice(0, 30).map(({ player, ...score }) => ({ ...score, name: latestNames.get(player) }));
}
function stats(racer, room, now) {
  const elapsed = Math.max(1000, (racer.finish || now) - room.start);
  return {
    name: racer.name, id: racer.id, bot: racer.bot, position: racer.position,
    wpm: Math.round(racer.position * 12000 / elapsed),
    accuracy: racer.attempts ? Math.round(racer.correct * 100 / racer.attempts) : 100,
    finish: racer.finish, error: racer.error
  };
}
function publish(room, now = Date.now()) {
  const racers = room.racers.map(racer => stats(racer, room, now));
  for (const racer of room.racers) {
    if (!racer.bot) send(players.get(racer.id), {
      type: 'race', code: room.code, mode: room.mode, passage: room.passage,
      phase: room.phase, start: room.start, now, racers
    });
  }
}
function makeRoom(mode, members) {
  let code;
  do { code = randomBytes(3).toString('hex').toUpperCase(); } while (rooms.has(code));
  const room = { code, mode, phase: 'lobby', start: 0, racers: [], passage: passages[mode === 'practice' ? 0 : randomBytes(1)[0] % passages.length], updated: Date.now() };
  rooms.set(code, room);
  for (const player of members) join(room, player);
  return room;
}
function leave(player) {
  queue.delete(player);
  const room = rooms.get(player.room);
  if (!room) return;
  room.racers = room.racers.filter(racer => racer.id !== player.id);
  player.room = null;
  if (room.racers.some(racer => !racer.bot)) publish(room);
  else rooms.delete(room.code);
}
function join(room, player) {
  leave(player);
  player.room = room.code;
  room.racers.push({ id: player.id, name: player.name, position: 0, attempts: 0, correct: 0, finish: 0, error: false, keyBudget: 32, lastKey: Date.now() });
  room.updated = Date.now();
}
function begin(room) {
  if (room.mode !== 'private') {
    while (room.racers.length < 3) {
      const index = room.racers.length;
      room.racers.push({ id: 'bot-' + index, name: 'Opponent ' + index, bot: true, speed: 36 + index * 9, position: 0, finish: 0 });
    }
  }

  room.phase = 'countdown';
  room.start = Date.now() + 3000;
  publish(room);
}
function record(player, racer, room, now) {
  const { wpm, accuracy } = stats(racer, room, now);
  scores.push({ player: player.profile, name: racer.name, wpm, accuracy, season: season() });
  const snapshot = JSON.stringify(scores);
  saving = saving.catch(() => {}).then(async () => {
    await writeFile(scoresPath + '.tmp', snapshot);
    await rename(scoresPath + '.tmp', scoresPath);
  });
  saving.catch(error => console.error('Could not save standings:', error));
}
function key(player, value) {
  const room = rooms.get(player.room);
  const now = Date.now();
  if (!room || room.phase !== 'running' || now >= room.start + 120000) return;
  const racer = room.racers.find(entry => entry.id === player.id);
  if (racer.finish || typeof value !== 'string' || (value !== 'Backspace' && !/^[ -~]$/.test(value))) return;
  racer.keyBudget = Math.min(32, racer.keyBudget + (now - racer.lastKey) / 24);
  racer.lastKey = now;
  if (racer.keyBudget < 1) return;
  racer.keyBudget--;
  if (value === 'Backspace') {
    racer.error = false;
  } else {
    racer.attempts++;
    if (value === room.passage[racer.position]) {
      racer.error = false;
      racer.position++;
      racer.correct++;
      if (racer.position === room.passage.length) {
        racer.finish = now;
        if (room.mode === 'match' && stats(racer, room, now).wpm <= 250) record(player, racer, room, now);
      }
    } else {
      racer.error = true;
    }
  }
  publish(room, now);
}
setInterval(() => {
  const now = Date.now();
  for (const player of players.values()) {
    if (player.stream || now - player.seen < 30000) continue;
    leave(player);
    players.delete(player.id);
  }
  if (queue.size >= 3 || (queue.size && now - queueSince >= 6500)) {
    const group = [...queue].slice(0, 3);
    begin(makeRoom('match', group));
    queueSince = now;
  }
  for (const room of rooms.values()) {
    if (room.phase === 'lobby' || room.phase === 'finished') continue;
    if (now >= room.start) room.phase = 'running';
    if (room.phase === 'running') {
      for (const racer of room.racers) {
        if (!racer.bot || racer.finish) continue;
        racer.position = Math.min(room.passage.length, Math.floor((now - room.start) * racer.speed / 12000));
        if (racer.position === room.passage.length) racer.finish = now;
      }
      if (room.racers.every(racer => racer.finish) || now >= room.start + 120000) room.phase = 'finished';
    }
    publish(room, now);
  }
}, 150).unref();

const assets = { '/': ['index.html', 'text/html'], '/style.css': ['style.css', 'text/css'], '/app.js': ['app.js', 'text/javascript'] };
const staticFiles = Object.fromEntries(await Promise.all(Object.entries(assets).map(async ([path, [file, type]]) => [path, [await readFile(new URL('./public/' + file, import.meta.url)), type + '; charset=utf-8']])));
function reply(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(value));
}
async function body(request) {
  let data = '';
  for await (const chunk of request) {
    data += chunk;
    if (data.length > 2048) throw new Error('Request too large');
  }
  return JSON.parse(data);
}
const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const path = url.pathname;
  if (request.method === 'GET' && Object.hasOwn(staticFiles, path)) {
    const [content, type] = staticFiles[path];
    response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    return response.end(content);
  }
  if (request.method === 'GET' && path === '/api/rankings') return reply(response, 200, { season: season(), scores: standings(url.searchParams.get('scope')) });
  if (request.method === 'POST' && path === '/api/session') {
    try {
      const session = await body(request);
      const id = randomUUID();
      const profile = typeof session.profile === 'string' && /^[a-f0-9]{48}$/.test(session.profile)
        ? session.profile
        : randomBytes(24).toString('hex');
      const name = driverName(session.name) || 'Driver ' + profile.slice(0, 4).toUpperCase();
      players.set(id, { id, profile, name, seen: Date.now() });
      return reply(response, 201, { id, profile, name });
    } catch {
      return reply(response, 400, { error: 'Invalid session request' });
    }
  }
  if (request.method === 'GET' && path === '/api/events') {
    const player = players.get(url.searchParams.get('id'));
    if (!player) return reply(response, 404, { error: 'Session expired' });
    player.stream?.end();
    response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
    player.stream = response;
    send(player, { type: 'ready' });
    if (rooms.has(player.room)) publish(rooms.get(player.room));
    const heartbeat = setInterval(() => response.write(': heartbeat\n\n'), 12000);
    response.on('close', () => {
      clearInterval(heartbeat);
      if (player.stream === response) {
        player.stream = null;
        player.seen = Date.now();
        queue.delete(player);
      }
    });
    return;
  }
  if (request.method !== 'POST' || path !== '/api/action') return reply(response, 404, { error: 'Not found' });
  try {
    const { id, action, value, name } = await body(request);
    const player = players.get(id);
    if (!player) return reply(response, 404, { error: 'Session expired. Reload to reconnect.' });
    player.seen = Date.now();
    if (['match', 'create', 'join', 'practice'].includes(action)) {
      player.name = driverName(name) || 'Driver ' + player.profile.slice(0, 4).toUpperCase();
    }
    if (action === 'key') key(player, value);
    else if (action === 'practice') begin(makeRoom('practice', [player]));
    else if (action === 'match') {
      leave(player);
      if (!queue.size) queueSince = Date.now();
      queue.add(player);
      send(player, { type: 'queue' });
    } else if (action === 'create') {
      publish(makeRoom('private', [player]));
    } else if (action === 'join') {
      const room = rooms.get(typeof value === 'string' ? value.trim().toUpperCase() : '');
      if (!room || room.mode !== 'private') return reply(response, 404, { error: 'Room code not found.' });
      if (room.phase !== 'lobby' || room.racers.length >= 6) return reply(response, 409, { error: 'This room is full or has already started.' });
      if (player.room !== room.code) join(room, player);
      else room.racers.find(racer => racer.id === id).name = player.name;
      publish(room);
    } else if (action === 'start') {
      const room = rooms.get(player.room);
      if (!room || room.mode !== 'private' || room.phase !== 'lobby' || room.racers[0].id !== id) return reply(response, 403, { error: 'Only the room host can start the race.' });
      begin(room);
    } else if (action === 'leave') leave(player);
    else return reply(response, 400, { error: 'Unknown action' });
    reply(response, 200, { ok: true });
  } catch {
    reply(response, 400, { error: 'Invalid request' });
  }
});
server.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () => console.log('RaceType running on port ' + server.address().port));
