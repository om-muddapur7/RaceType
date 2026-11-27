const $ = id => document.getElementById(id);
const defaultPassage = 'The best way to learn is to build. Every mistake teaches you something new, and every small victory gives you the courage to keep going.';
const preview = {
  phase: 'idle', passage: defaultPassage, mode: 'practice',
  racers: [{ id: 'preview', name: 'You', position: 0 }, { id: 'bot-1', name: 'Opponent 1', position: 0 }, { id: 'bot-2', name: 'Opponent 2', position: 0 }]
};
let id;
let room;
let practiceTimer;
let ready = false;
let queued = false;
let sending = Promise.resolve();
let rankingRequest = 0;
let trackSignature = '';
let passageSignature = '';
let cars = [];
const typing = $('typing');
const name = $('name');
const practiceBestKey = 'racetype-practice-best';
name.value = localStorage.getItem('racetype-name') || '';
function chosenName() {
  return name.value.trim() || (name.placeholder === 'Your name' ? 'Driver' : name.placeholder);
}
name.addEventListener('input', () => localStorage.setItem('racetype-name', name.value));

function message(value = '') {
  $('message').textContent = value;
  $('message').hidden = !value;
}
function render(state = preview) {
  const self = state.racers.find(racer => racer.id === (state === preview ? 'preview' : state.local ? state.racers[0].id : id));
  const racers = self ? [self, ...state.racers.filter(racer => racer !== self)] : state.racers;
  const signature = JSON.stringify(racers.map(racer => [racer.id, racer.name]));
  if (signature !== trackSignature) {
    trackSignature = signature;
    cars = racers.map(racer => {
      const lane = document.createElement('div');
      lane.className = 'lane' + (racer === self ? ' you' : '');
      const label = document.createElement('span');
      label.className = 'lane-name';
      label.textContent = racer === self && state === preview ? 'You' : racer.name;
      const road = document.createElement('div');
      road.className = 'road';
      const space = document.createElement('div');
      space.className = 'car-space';
      const car = document.createElement('div');
      car.className = 'car';
      space.append(car);
      road.append(space);
      lane.append(label, road);
      return { lane, car };
    });
    $('track').replaceChildren(...cars.map(entry => entry.lane));
  }
  racers.forEach((racer, index) => {
    const percent = Math.round(racer.position * 100 / state.passage.length);
    cars[index].car.style.setProperty('--position', percent + '%');
    cars[index].lane.setAttribute('aria-label', (racer === self && state === preview ? 'You' : racer.name) + ', ' + percent + '% complete');
  });
  const position = self?.position ?? 0;
  const passageKey = JSON.stringify([state.passage, position, !!self?.error]);
  if (passageKey !== passageSignature) {
    passageSignature = passageKey;
    const done = document.createElement('span');
    done.className = 'done';
    done.textContent = state.passage.slice(0, position);
    const next = document.createElement('span');
    next.className = 'next' + (self?.error ? ' wrong' : '');
    next.textContent = state.passage[position] ?? '';
    $('passage').replaceChildren(done, next, state.passage.slice(position + 1));
  }
  const countdown = Math.max(1, Math.ceil((state.start - state.now) / 1000));
  const place = self?.finish ? [...racers].filter(racer => racer.finish).sort((a, b) => a.finish - b.finish).indexOf(self) + 1 : 0;
  $('phase').textContent = queued ? 'MATCHMAKING' : { idle: 'READY TO RACE', lobby: 'ROOM OPEN', countdown: 'STARTS IN ' + countdown, running: place ? 'FINISHED · P' + place : 'RACE LIVE', finished: place ? 'FINISHED · P' + place : 'TIME UP' }[state.phase];
  $('mode-label').textContent = { practice: 'PRACTICE CIRCUIT', match: 'QUICK MATCH', private: 'PRIVATE ROOM' }[state.mode];
  $('progress').textContent = Math.round(position * 100 / state.passage.length) + '% COMPLETE';
  $('wpm').textContent = self?.wpm || 0;
  $('accuracy').firstChild.textContent = self?.accuracy ?? 100;
  const end = Math.min(self?.finish || state.now || 0, (state.start || 0) + 120000);
  const elapsed = Math.max(0, Math.floor((end - (state.start || 0)) / 1000));
  $('time').textContent = [Math.floor(elapsed / 60), elapsed % 60].map(number => String(number).padStart(2, '0')).join(':');
  const canType = (ready || state.local) && state.phase === 'running' && !!self && !self.finish;
  const typedText = state.passage.slice(0, position);
  if (typing.value !== typedText) typing.value = typedText;
  if (canType && typing.disabled) {
    typing.disabled = false;
    if (!$('race-view').hidden) typing.focus();
  }
  typing.disabled = !canType;
  typing.placeholder = canType ? 'Type the highlighted text here'
    : !ready && !state.local ? 'Start practice or connect to the server'
    : state.phase === 'countdown' ? 'Typing opens when the countdown ends'
    : place ? 'Passage complete'
    : 'Start a race to begin typing';
  $('typing-state').textContent = canType ? (self?.error ? 'Retry the highlighted character' : 'Race in progress') : place ? 'Passage complete' : state.phase === 'finished' ? 'Race ended' : 'Waiting for race';
  $('lobby').hidden = state.mode !== 'private' || state.phase !== 'lobby';
  $('room-code').textContent = state.code ? 'Room code · ' + state.code : '';
  $('start').hidden = state.racers[0]?.id !== id;
  $('leave').hidden = !queued && !room;
  $('leave').textContent = queued ? 'Cancel matchmaking' : 'Leave race';
  $('practice').textContent = room?.mode === 'practice' ? 'Restart practice' : 'Start practice';
  $('match').textContent = queued ? 'Finding drivers…' : 'Find a match';
  $('leave').disabled = !ready && !state.local;
  for (const button of ['match', 'create', 'start']) $(button).disabled = !ready || (button === 'match' && queued);
  $('join-form').querySelector('button').disabled = !ready;
}
async function json(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed.');
  return data;
}
function post(url, payload) {
  return json(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
}
function endPractice() {
  clearInterval(practiceTimer);
  practiceTimer = undefined;
  room = null;
  render();
}

function startPractice() {
  if (room?.local) endPractice();
  if (ready && (room || queued)) action('leave');
  queued = false;
  message();
  const start = Date.now() + 3000;
  const racers = preview.racers.map((racer, index) => ({
    ...racer, name: index ? racer.name : chosenName(), attempts: 0, accuracy: 100, finish: 0
  }));
  const practice = { ...preview, racers, local: true, phase: 'countdown', start, now: Date.now() };
  room = practice;
  function tick() {
    practice.now = Date.now();
    if (practice.now >= start) {
      practice.phase = 'running';
      for (const [index, racer] of racers.entries()) {
        const elapsed = Math.max(1, (racer.finish || practice.now) - start);
        if (index && !racer.finish) {
          racer.position = Math.min(practice.passage.length, Math.floor(elapsed * (36 + 9 * index) / 12000));
          if (racer.position === practice.passage.length) racer.finish = practice.now;
        }
        racer.wpm = Math.round(racer.position * 12000 / Math.max(1000, elapsed));
      }
      if (racers.every(racer => racer.finish) || practice.now >= start + 120000) {
        practice.phase = 'finished';
        clearInterval(practiceTimer);
      }
    }
    render(practice);
  }
  practiceTimer = setInterval(tick, 100);
  tick();
}

function practiceKey(value) {
  if (room.phase !== 'running') return;
  const racer = room.racers[0];
  if (racer.finish) return;
  if (value === 'Backspace') {
    racer.error = false;
  } else {
    racer.attempts++;
    racer.error = value !== room.passage[racer.position];
    if (!racer.error) {
      racer.position++;
      if (racer.position === room.passage.length) racer.finish = Date.now();
    }
    racer.accuracy = Math.round(racer.position * 100 / racer.attempts);
    racer.wpm = Math.round(racer.position * 12000 / Math.max(1000, (racer.finish || Date.now()) - room.start));
    if (racer.finish) {
      const score = { name: racer.name, wpm: racer.wpm, accuracy: racer.accuracy, season: new Date().toISOString().slice(0, 7) };
      const best = JSON.parse(localStorage.getItem(practiceBestKey) || 'null');
      const improved = !best || score.wpm > best.wpm || (score.wpm === best.wpm && score.accuracy > best.accuracy);
      localStorage.setItem(practiceBestKey, JSON.stringify({ ...(improved ? score : best), name: score.name }));
      if (!$('rank-view').hidden && $('scope').value === 'practice') void loadRankings();
    }
  }
  render(room);
}

function action(kind, value) {
  if (kind === 'practice') return startPractice();
  if (room?.local) {
    if (kind === 'key') return practiceKey(value);
    endPractice();
    if (kind === 'leave') return;
  }
  sending = sending.then(async () => {
    if (!ready) return;
    await post('/api/action', { id, action: kind, value, name: name.value });
    if (kind === 'leave' && !room?.local) {
      room = null;
      queued = false;
      message();
      render();
    }
  }).catch(error => message(error.message));
}
async function connect() {
  try {
    const session = await post('/api/session', { profile: localStorage.getItem('racetype-profile'), name: name.value });
    id = session.id;
    localStorage.setItem('racetype-profile', session.profile);
    name.placeholder = 'Driver ' + session.profile.slice(0, 4).toUpperCase();
    const events = new EventSource('/api/events?id=' + encodeURIComponent(id));
    events.onmessage = event => {
      const state = JSON.parse(event.data);
      if (state.type === 'ready') {
        ready = true;
        $('connection').textContent = 'CONNECTED';
        message();
      } else if (room?.local) {
        return;
      } else if (state.type === 'queue') {
        room = null;
        queued = true;
        message('Looking for drivers. Bots fill open grid spots.');
      } else if (state.type === 'race') {
        if (room?.code !== state.code) message();
        queued = false;
        room = state;
      }
      render(room);
    };
    events.onerror = () => {
      ready = false;
      $('connection').textContent = 'RECONNECTING';
      if (queued) {
        queued = false;
        message('Connection interrupted. Rejoin matchmaking when connected.');
      }
      if (events.readyState === EventSource.CLOSED) {
        if (!room?.local) room = null;
        void connect();
      }
      render(room);
    };
  } catch {
    $('connection').textContent = 'OFFLINE';
    if (!room?.local) message('Multiplayer is reconnecting. Practice is available.');
    setTimeout(connect, 2500);
  }
}
function raceKey(value) {
  if (value === 'Backspace') {
    action('key', value);
  } else if (typeof value === 'string' && /^[ -~]{1,32}$/.test(value)) {
    for (const character of value) action('key', character);
  }
}

typing.addEventListener('keydown', event => {
  if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key !== 'Backspace' && !/^[ -~]$/.test(event.key)) return;
  event.preventDefault();
  raceKey(event.key);
});

typing.addEventListener('beforeinput', event => {
  if (!event.cancelable) return;
  event.preventDefault();
  if (event.inputType === 'deleteContentBackward') raceKey('Backspace');
  if (event.inputType === 'insertText' && !event.isComposing) raceKey(event.data);
});

typing.addEventListener('input', event => {
  if (event.isComposing) return;
  const self = room?.local ? room.racers[0] : room?.racers.find(racer => racer.id === id);
  typing.value = room?.passage.slice(0, self?.position ?? 0) ?? '';
  if (event.inputType === 'deleteContentBackward') raceKey('Backspace');
  if (event.inputType === 'insertText') raceKey(event.data);
});

for (const [button, kind] of Object.entries({ practice: 'practice', match: 'match', create: 'create', start: 'start', leave: 'leave' })) {
  $(button).onclick = () => { message(); action(kind); };
}
$('join-form').onsubmit = event => {
  event.preventDefault();
  message();
  action('join', $('code').value);
};
function renderScores(scores) {
  scores.forEach((score, index) => {
    const row = $('scores').insertRow();
    for (const value of [index + 1, score.name, score.wpm, score.accuracy + '%', score.season]) row.insertCell().textContent = value;
  });
}

async function loadRankings() {
  const request = ++rankingRequest;
  $('scores').replaceChildren();
  $('rank-message').textContent = 'Loading standings…';
  try {
    const scope = $('scope').value;
    if (scope === 'practice') {
      const best = JSON.parse(localStorage.getItem(practiceBestKey) || 'null');
      if (best) renderScores([best]);
      $('rank-message').textContent = best ? '' : 'Finish a practice race to set a personal best on this device.';
      return;
    }
    const result = await json('/api/rankings?scope=' + scope);
    if (request !== rankingRequest) return;
    renderScores(result.scores);
    $('rank-message').textContent = result.scores.length ? '' : 'No ranked finishes yet' + ($('scope').value === 'season' ? ' for ' + result.season : '') + '.';
  } catch {
    if (request === rankingRequest) $('rank-message').textContent = 'Rankings are unavailable.';
  }
}
function tab(rank) {
  $('race-view').hidden = rank;
  $('rank-view').hidden = !rank;
  $('race-tab').classList.toggle('active', !rank);
  $('rank-tab').classList.toggle('active', rank);
  $('race-tab').setAttribute('aria-pressed', String(!rank));
  $('rank-tab').setAttribute('aria-pressed', String(rank));
  if (rank) void loadRankings();
}
$('race-tab').onclick = () => tab(false);
$('rank-tab').onclick = () => tab(true);
$('scope').onchange = loadRankings;
tab(false);
render();
void connect();
