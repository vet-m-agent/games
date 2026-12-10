const V = '7';
const { RoomNet, roomTopic, newRoomId, normalizeCode } = await import('./net.js?v=' + V);
const { Voice } = await import('./voice.js?v=' + V);
const [xo, dominoes, snakes, ludo, chess] = await Promise.all(
  ['xo', 'dominoes', 'snakes', 'ludo', 'chess'].map((g) => import('./games/' + g + '.js?v=' + V).then((m) => m.default))
);

const GAMES = [xo, dominoes, snakes, ludo, chess];
const gameById = (id) => GAMES.find((g) => g.id === id);
const app = document.getElementById('app');
const toastEl = document.getElementById('toast');

/* ---------------- identity ---------------- */
const me = {
  get id() {
    let v = localStorage.getItem('hgm.id');
    if (!v) { v = 'u' + Math.random().toString(36).slice(2, 10); localStorage.setItem('hgm.id', v); }
    return v;
  },
  get name() { return localStorage.getItem('hgm.name') || ''; },
  set name(v) { localStorage.setItem('hgm.name', String(v || '').trim().slice(0, 24)); }
};

const S = { screen: 'home', room: null, game: null };

function toast(text, ms = 2400) {
  toastEl.textContent = text;
  toastEl.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { toastEl.hidden = true; }, ms);
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/* ---------------- home ---------------- */
function renderHome() {
  S.screen = 'home';
  S.room = null;
  app.innerHTML = '';
  const head = el('div', 'col');
  head.appendChild(el('h1', null, 'ألعاب الأصحاب'));
  head.appendChild(el('p', 'muted small', 'خمس ألعاب بين موبايلين. اعمل غرفة وابعت الكود لصاحبك.'));
  app.appendChild(head);

  const nameCard = el('div', 'card col');
  const lab = el('label', null, 'اسمك اللي هيظهر للخصم');
  const input = el('input');
  input.type = 'text';
  input.maxLength = 24;
  input.placeholder = 'مثال: حسام';
  input.value = me.name;
  input.addEventListener('change', () => { me.name = input.value; });
  nameCard.appendChild(lab);
  nameCard.appendChild(input);
  app.appendChild(nameCard);

  const grid = el('div', 'tile-grid');
  GAMES.forEach((g) => {
    const t = el('button', 'tile' + (g.ready ? '' : ' soon'));
    t.type = 'button';
    t.appendChild(el('div', 'em', g.icon));
    t.appendChild(el('div', null, g.title));
    if (!g.ready) t.appendChild(el('div', 'badge', 'قريبًا'));
    t.addEventListener('click', () => {
      if (!g.ready) { toast('اللعبة دي لسه بتتبني'); return; }
      me.name = input.value;
      if (!me.name) { input.focus(); toast('اكتب اسمك الأول'); return; }
      openGameSheet(g);
    });
    grid.appendChild(t);
  });
  app.appendChild(grid);

  const joinRow = el('div', 'card col');
  joinRow.appendChild(el('h3', null, 'عندك كود غرفة؟'));
  const ci = el('input', 'code');
  ci.placeholder = 'ABCD-2345';
  ci.inputMode = 'text';
  ci.autocapitalize = 'characters';
  joinRow.appendChild(ci);
  const jb = el('button', 'btn wide', 'دخول الغرفة');
  jb.type = 'button';
  jb.addEventListener('click', () => {
    me.name = input.value;
    if (!me.name) { toast('اكتب اسمك الأول'); input.focus(); return; }
    const code = normalizeCode(ci.value);
    if (!code) { toast('الكود لازم 8 حروف'); return; }
    joinRoom(code);
  });
  joinRow.appendChild(jb);
  app.appendChild(joinRow);
}

function openGameSheet(g) {
  app.innerHTML = '';
  const bar = el('div', 'topbar');
  const back = el('button', 'icon-btn', '→');
  back.type = 'button';
  back.addEventListener('click', renderHome);
  bar.appendChild(back);
  bar.appendChild(el('div', 'title', g.title));
  app.appendChild(bar);

  const card = el('div', 'card col center');
  card.appendChild(el('div', 'em', g.icon));
  card.appendChild(el('p', 'muted small', 'هتفتح غرفة وتشوف كود تبعته لصاحبك، وهو يدخل بيه.'));
  const b = el('button', 'btn wide', 'اعمل غرفة جديدة');
  b.type = 'button';
  b.addEventListener('click', () => createRoom(g.id));
  card.appendChild(b);
  app.appendChild(card);
}

/* ---------------- room ---------------- */
function makeRoom(gameId, id, isHost) {
  return {
    id, isHost, gameId,
    seats: isHost ? [{ id: me.id, name: me.name || 'لاعب' }] : [],
    state: isHost ? gameById(gameId).init(2) : null,
    rev: 0,
    chat: [],
    status: 'connecting',
    peer: 'waiting',
    hostSeen: 0,
    lastSeen: {},
    net: null,
    hb: null,
    joinTimer: null,
    notFound: false,
    closedByPeer: false
  };
}

function broadcastRoom(R) {
  R.rev += 1;
  R.net.publish({
    k: 'room',
    ts: Date.now(),
    from: me.id,
    room: {
      gameId: R.gameId,
      seats: R.seats,
      state: R.state,
      rev: R.rev,
      hostId: R.seats[0] ? R.seats[0].id : me.id
    }
  }, true);
}

function startHeartbeat(R) {
  clearInterval(R.hb);
  R.hb = setInterval(() => {
    if (!R.net || !R.net.connected) return;
    R.net.publish({ k: 'hb', from: me.id });
    const now = Date.now();
    if (R.isHost) {
      const guest = R.seats[1];
      if (guest) {
        const seen = R.lastSeen[guest.id] || 0;
        if (seen && now - seen > 26000 && R.peer !== 'left') { R.peer = 'left'; updateStatus(R); }
      }
    } else {
      if (R.hostSeen && now - R.hostSeen > 26000 && !R.closedByPeer) {
        R.closedByPeer = true;
        updateStatus(R);
      }
    }
  }, 8000);
}

async function createRoom(gameId) {
  const id = newRoomId();
  const R = makeRoom(gameId, id, true);
  S.room = R;
  S.screen = 'room';
  renderRoom(R);
  R.net = new RoomNet(roomTopic(id), {
    onMessage: (m) => onMsg(R, m),
    onStatus: (s) => { R.status = s; updateStatus(R); }
  });
  try {
    await R.net.connect();
  } catch (e) {
    R.status = 'failed';
    renderRoom(R);
    return;
  }
  R.status = 'online';
  broadcastRoom(R);
  startHeartbeat(R);
  renderRoom(R);
}

async function joinRoom(id) {
  const R = makeRoom(null, id, false);
  S.room = R;
  S.screen = 'room';
  renderRoom(R);
  R.net = new RoomNet(roomTopic(id), {
    onMessage: (m) => onMsg(R, m),
    onStatus: (s) => { R.status = s; updateStatus(R); }
  });
  try {
    await R.net.connect();
  } catch (e) {
    R.status = 'failed';
    renderRoom(R);
    return;
  }
  R.status = 'online';
  R.net.publish({ k: 'join', from: me.id, name: me.name || 'لاعب', ts: Date.now() });
  R.joinTimer = setTimeout(() => {
    if (!R.state) { R.notFound = true; renderRoom(R); }
  }, 4500);
  startHeartbeat(R);
}

function onMsg(R, m) {
  if (!m || R !== S.room) return;
  if (m.k === 'closed') {
    if (!R.isHost && R.state) { R.closedByPeer = true; updateStatus(R); }
    return;
  }
  if (m.from === me.id && (m.k === 'hb')) return;

  if (m.k === 'room' && !R.isHost) {
    if (!m.room || m.room.hostId === me.id) return;
    const mine = (m.room.seats || []).some((s) => s.id === me.id);
    R.gameId = m.room.gameId;
    R.seats = m.room.seats || [];
    R.state = m.room.state;
    R.rev = m.room.rev;
    R.hostSeen = Date.now();
    R.closedByPeer = false;
    if (mine) { R.peer = 'here'; clearTimeout(R.joinTimer); R.notFound = false; }
    if (S.screen !== 'room' || !document.getElementById('gameArea')) renderRoom(R);
    else { updateStatus(R); updateGame(R); updateSeats(R); }
    return;
  }

  if (m.k === 'join' && R.isHost) {
    if (m.from === me.id) return;
    const existing = R.seats.find((s) => s.id === m.from);
    if (existing) { broadcastRoom(R); return; }
    if (R.seats.length >= 2) { R.net.publish({ k: 'full', to: m.from }); return; }
    R.seats.push({ id: m.from, name: (m.name || 'لاعب').slice(0, 24) });
    R.lastSeen[m.from] = Date.now();
    R.peer = 'here';
    addSystemChat(R, R.seats[1].name + ' دخل الغرفة');
    broadcastRoom(R);
    updateSeats(R);
    updateStatus(R);
    updateGame(R);
    return;
  }

  if (m.k === 'act' && R.isHost) {
    const seat = R.seats.findIndex((s) => s.id === m.from);
    if (seat < 0) return;
    const g = gameById(R.gameId);
    const res = g.apply(R.state, m.action, seat);
    if (res.error) { R.net.publish({ k: 'err', to: m.from, text: res.error }); return; }
    R.state = res.state;
    broadcastRoom(R);
    updateGame(R);
    updateStatus(R);
    return;
  }

  if (m.k === 'chat') {
    if (R.chat.some((c) => c.mid === m.mid)) return;
    R.chat.push({ mid: m.mid, from: m.from, name: m.name, text: String(m.text || '').slice(0, 500), ts: m.ts || Date.now() });
    appendChat(R);
    return;
  }

  if (m.k === 'hb') {
    R.lastSeen[m.from] = Date.now();
    if (R.isHost) {
      if (R.seats.some((s) => s.id === m.from) && R.peer !== 'here') { R.peer = 'here'; updateStatus(R); }
    } else if (m.from === (R.seats[0] && R.seats[0].id)) {
      R.hostSeen = Date.now();
      if (R.closedByPeer) { R.closedByPeer = false; updateStatus(R); }
    }
    return;
  }

  if (m.k === 'bye') {
    if (R.isHost && R.seats[1] && m.from === R.seats[1].id) {
      addSystemChat(R, R.seats[1].name + ' خرج من الغرفة');
      R.peer = 'left';
      updateStatus(R);
    }
    if (!R.isHost && R.seats[0] && m.from === R.seats[0].id) {
      R.closedByPeer = true;
      updateStatus(R);
    }
    return;
  }

  if (m.k === 'rtc') {
    if (m.from === me.id) return;
    ensureVoice(R).handle(m);
    return;
  }

  if (m.k === 'err' && m.to === me.id) { toast(m.text || 'مش قادر أعمل الحركة'); return; }
  if (m.k === 'full' && m.to === me.id) { toast('الغرفة مليانة'); R.notFound = true; renderRoom(R); return; }
}

function addSystemChat(R, text) {
  R.chat.push({ sys: true, text, mid: 'sys' + Math.random().toString(36).slice(2), ts: Date.now() });
  appendChat(R);
}

/* ---------------- voice ---------------- */
function ensureVoice(R) {
  if (R.voice) return R.voice;
  const seat = R.seats.findIndex((s) => s.id === me.id);
  R.voice = new Voice({
    isOfferer: seat === 0,
    send: (m) => R.net.publish(Object.assign({ from: me.id }, m)),
    onState: (st) => {
      if (st.error) toast(st.error, 4000);
      updateVoice(R);
    }
  });
  return R.voice;
}

function onVoiceState() {}

function updateVoice(R) {
  const btn = document.getElementById('micBtn');
  const status = document.getElementById('voiceStatus');
  if (!btn || !status) return;
  const v = R.voice;
  const on = !!(v && v.micOn);
  btn.classList.toggle('on', on);
  btn.textContent = on ? '🎙️' : '🔇';
  const talking = v && v.remoteLevel > 12;
  let text = 'الصوت مقفول';
  if (v && v.error) text = v.error;
  else if (talking) text = 'صاحبك بيتكلم';
  else if (on && v.connection === 'connected') text = 'الصوت شغال';
  else if (on && v.connection && v.connection !== 'connected') text = 'بيتصل بالصوت…';
  else if (on) text = 'المايك شغال، مستني صاحبك';
  else if (v && v.remote) text = 'صاحبك فتح المايك';
  status.textContent = text;
  status.className = 'small ' + (talking ? 'talk' : 'muted');
}

/* ---------------- room UI ---------------- */
function renderRoom(R) {
  app.innerHTML = '';
  const bar = el('div', 'topbar');
  const back = el('button', 'icon-btn', '→');
  back.type = 'button';
  back.addEventListener('click', () => { leaveRoom(R); });
  bar.appendChild(back);
  const g = R.gameId ? gameById(R.gameId) : null;
  bar.appendChild(el('div', 'title', g ? g.title : 'غرفة'));
  const sp = el('div', 'spacer');
  bar.appendChild(sp);
  const pill = el('div', 'pill', '');
  pill.id = 'statusPill';
  bar.appendChild(pill);
  app.appendChild(bar);

  if (R.notFound) {
    const c = el('div', 'card col center');
    c.appendChild(el('h3', null, 'الغرفة مش موجودة'));
    c.appendChild(el('p', 'muted small', 'مفيش حد فاتح الغرفة دي دلوقتي. اتأكد من الكود أو اعمل غرفة جديدة.'));
    const b = el('button', 'btn wide', 'رجوع');
    b.type = 'button';
    b.addEventListener('click', renderHome);
    c.appendChild(b);
    app.appendChild(c);
    return;
  }

  const codeCard = el('div', 'card col');
  const codeBox = el('div', 'code-big', R.id);
  codeCard.appendChild(codeBox);
  const shareRow = el('div', 'row');
  const shareBtn = el('button', 'btn sm', 'ابعت الكود');
  shareBtn.type = 'button';
  shareBtn.addEventListener('click', () => shareRoom(R));
  const copyBtn = el('button', 'btn sm ghost', 'انسخ');
  copyBtn.type = 'button';
  copyBtn.addEventListener('click', () => copyText(R.id, 'الكود اتنسخ'));
  shareRow.appendChild(shareBtn);
  shareRow.appendChild(copyBtn);
  codeCard.appendChild(shareRow);
  app.appendChild(codeCard);

  const seats = el('div', 'card row wrap');
  seats.id = 'seatsRow';
  app.appendChild(seats);

  const vbar = el('div', 'card micbar');
  const micBtn = el('button', 'mic', '🔇');
  micBtn.type = 'button';
  micBtn.id = 'micBtn';
  micBtn.addEventListener('click', async () => {
    const v = ensureVoice(R);
    if (v.micOn) { v.disableMic(); updateVoice(R); return; }
    const ok = await v.enableMic();
    updateVoice(R);
    if (!ok) return;
  });
  const vstatus = el('div', 'muted small', 'الصوت مقفول');
  vstatus.id = 'voiceStatus';
  vbar.appendChild(micBtn);
  vbar.appendChild(vstatus);
  app.appendChild(vbar);

  const gameCard = el('div', 'card col');
  gameCard.id = 'gameArea';
  app.appendChild(gameCard);

  const chatCard = el('div', 'card col');
  chatCard.appendChild(el('h3', null, 'الدردشة'));
  const list = el('div', 'chat');
  list.id = 'chatList';
  chatCard.appendChild(list);
  const inputRow = el('div', 'chat-input');
  const ci = el('input');
  ci.placeholder = 'اكتب رسالة…';
  ci.maxLength = 500;
  const sb = el('button', 'btn', 'بعت');
  sb.type = 'button';
  const sendChat = () => {
    const text = ci.value.trim();
    if (!text) return;
    ci.value = '';
    R.net.publish({ k: 'chat', mid: me.id + '-' + Date.now().toString(36), from: me.id, name: me.name || 'لاعب', text, ts: Date.now() });
  };
  sb.addEventListener('click', sendChat);
  ci.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChat(); });
  inputRow.appendChild(ci);
  inputRow.appendChild(sb);
  chatCard.appendChild(inputRow);
  app.appendChild(chatCard);

  R.chat.forEach(() => {});
  appendChat(R, true);
  updateStatus(R);
  updateSeats(R);
  updateGame(R);
  updateVoice(R);
}

function updateStatus(R) {
  const pill = document.getElementById('statusPill');
  if (!pill) return;
  let cls = 'pill';
  let text = '';
  if (R.status === 'connecting') { text = 'بيتصل…'; }
  else if (R.status === 'failed') { text = 'مش قادر يتصل'; cls += ' warn'; }
  else if (R.status === 'offline') { text = 'النت قطع'; cls += ' warn'; }
  else if (!R.isHost && R.closedByPeer) { text = 'المضيف خرج'; cls += ' warn'; }
  else if (R.isHost && R.peer === 'waiting') { text = 'مستني الخصم'; cls += ' warn'; }
  else if (R.isHost && R.peer === 'left') { text = 'الخصم خرج'; cls += ' warn'; }
  else { text = 'متصل'; cls += ' ok'; }
  pill.className = cls;
  pill.innerHTML = '';
  const d = el('span', 'dot' + (cls.includes('ok') ? ' ok' : cls.includes('warn') ? ' warn' : ''));
  pill.appendChild(d);
  pill.appendChild(el('span', null, text));
}

function updateSeats(R) {
  const row = document.getElementById('seatsRow');
  if (!row) return;
  row.innerHTML = '';
  for (let i = 0; i < 2; i++) {
    const s = R.seats[i];
    const box = el('div', 'seat');
    box.appendChild(el('span', 'dot' + (s ? ' ok' : '')));
    box.appendChild(el('span', 'nm', s ? (s.id === me.id ? 'أنت' : s.name) : 'مستني…'));
    row.appendChild(box);
  }
}

function updateGame(R) {
  const area = document.getElementById('gameArea');
  if (!area) return;
  area.innerHTML = '';
  if (!R.state || !R.gameId) {
    area.appendChild(el('p', 'muted small center', R.isHost ? 'ابعت الكود لصاحبك يبدأ اللعب.' : 'بندخل الغرفة…'));
    return;
  }
  const g = gameById(R.gameId);
  const seat = R.seats.findIndex((s) => s.id === me.id);
  const st = g.status(R.state, R.seats);
  const bar = el('div', 'turnbar');
  bar.appendChild(el('span', null, st.text));
  bar.appendChild(el('span', 'muted small', seat >= 0 ? (R.isHost ? 'المضيف' : 'ضيف') : 'مش لاعب'));
  area.appendChild(bar);
  if (seat < 0) return;
  g.render(area, R.state, {
    seat,
    names: R.seats.map((s) => s.name),
    over: st.over,
    chooseEnd: (tile) => showEndChooser(R, tile),
    act: (action) => {
      if (R.isHost) {
        const res = g.apply(R.state, action, seat);
        if (res.error) { toast(res.error); return; }
        R.state = res.state;
        broadcastRoom(R);
        updateGame(R);
        updateStatus(R);
      } else {
        R.net.publish({ k: 'act', from: me.id, action });
      }
    }
  });
}

function showEndChooser(R, tile) {
  const box = document.getElementById('gameArea');
  if (!box) return;
  const old = document.getElementById('endChooser');
  if (old) old.remove();
  const wrap = document.createElement('div');
  wrap.id = 'endChooser';
  wrap.className = 'row';
  wrap.style.marginTop = '8px';
  const mk = (label, end) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn wide';
    b.textContent = label;
    b.addEventListener('click', () => {
      wrap.remove();
      const g = gameById(R.gameId);
      const seat = R.seats.findIndex((x) => x.id === me.id);
      const action = { t: 'play', tile: { a: tile.a, b: tile.b }, end };
      if (R.isHost) {
        const res = g.apply(R.state, action, seat);
        if (res.error) { toast(res.error); return; }
        R.state = res.state; broadcastRoom(R); updateGame(R); updateStatus(R);
      } else {
        R.net.publish({ k: 'act', from: me.id, action });
      }
    });
    return b;
  };
  wrap.appendChild(mk('على الشمال', 'left'));
  wrap.appendChild(mk('على اليمين', 'right'));
  box.appendChild(wrap);
}

function appendChat(R, reset = false) {
  const list = document.getElementById('chatList');
  if (!list) return;
  if (reset) list.innerHTML = '';
  const last = list.dataset.count ? Number(list.dataset.count) : 0;
  R.chat.slice(last).forEach((c) => {
    if (c.sys) { list.appendChild(el('div', 'sys', c.text)); return; }
    const d = el('div', 'msg' + (c.from === me.id ? ' me' : ''));
    d.appendChild(el('div', 'who', c.from === me.id ? 'أنت' : c.name || 'لاعب'));
    d.appendChild(el('div', 'body', c.text));
    list.appendChild(d);
  });
  list.dataset.count = String(R.chat.length);
  list.scrollTop = list.scrollHeight;
}

function leaveRoom(R) {
  if (R.voice) { try { R.voice.disableMic(); } catch (e) {} }
  if (R.net) {
    R.net.publish({ k: 'bye', from: me.id });
    setTimeout(() => R.net.close(R.isHost), 120);
  }
  clearInterval(R.hb);
  clearTimeout(R.joinTimer);
  if (S.room === R) S.room = null;
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  renderHome();
}

function roomLink(id) {
  return location.origin + location.pathname + '#/r/' + id;
}

async function shareRoom(R) {
  const text = 'تعالى نلعب ' + (gameById(R.gameId) ? gameById(R.gameId).title : '') + ' على ألعاب الأصحاب. كود الغرفة: ' + R.id + '\n' + roomLink(R.id);
  if (navigator.share) {
    try { await navigator.share({ text }); return; } catch (e) {}
  }
  copyText(text, 'اللينك اتنسخ، ابعته لصاحبك');
}

function copyText(text, okMsg) {
  const done = () => toast(okMsg);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => fallback());
  } else fallback();
  function fallback() {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { toast(text, 6000); }
    ta.remove();
  }
}

/* ---------------- boot ---------------- */
function handleHash() {
  const m = location.hash.match(/#\/r\/([A-Za-z0-9-]+)/);
  if (m) {
    const code = normalizeCode(m[1]);
    if (code && (!S.room || S.room.id !== code)) {
      if (!me.name) { askName(() => joinRoom(code)); return; }
      joinRoom(code);
    }
  }
}

function askName(then) {
  app.innerHTML = '';
  app.appendChild(el('h1', null, 'اسمك إيه؟'));
  app.appendChild(el('p', 'muted small', 'الاسم اللي هيظهر لصاحبك في الغرفة.'));
  const input = el('input');
  input.placeholder = 'مثال: حسام';
  input.maxLength = 24;
  app.appendChild(input);
  const b = el('button', 'btn wide', 'دخول');
  b.type = 'button';
  const go = () => {
    const v = input.value.trim();
    if (!v) { input.focus(); return; }
    me.name = v;
    then();
  };
  b.addEventListener('click', go);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  app.appendChild(b);
  input.focus();
}

window.addEventListener('hashchange', handleHash);
renderHome();
if (location.hash) handleHash();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

window.__hgm = { S, me };
