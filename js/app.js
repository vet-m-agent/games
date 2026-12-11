const V = '20';
const { RoomNet, roomTopic, newRoomId, normalizeCode } = await import('./net.js?v=' + V);
const { Voice } = await import('./voice.js?v=' + V);
const { auth } = await import('./auth.js?v=' + V);
const [xo, dominoes, snakes, ludo, chess] = await Promise.all(
  ['xo', 'dominoes', 'snakes', 'ludo', 'chess'].map((g) => import('./games/' + g + '.js?v=' + V).then((m) => m.default))
);

const GAMES = [xo, dominoes, snakes, ludo, chess];
const gameById = (id) => GAMES.find((g) => g.id === id);

const SVG = (body) => '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + body + '</svg>';
const GICON = {
  xo: SVG('<path d="M9 3v18M15 3v18M3 9h18M3 15h18"/><path d="M4.3 4.3l3 3M7.3 4.3l-3 3"/><circle cx="17.6" cy="17.6" r="2.2"/>'),
  dominoes: SVG('<rect x="4" y="2.5" width="16" height="19" rx="2.5"/><path d="M4 12h16"/><circle cx="8.6" cy="7.2" r="1.1" fill="currentColor" stroke="none"/><circle cx="15.4" cy="7.2" r="1.1" fill="currentColor" stroke="none"/><circle cx="12" cy="16.8" r="1.1" fill="currentColor" stroke="none"/><circle cx="8.6" cy="16.8" r="1.1" fill="currentColor" stroke="none"/><circle cx="15.4" cy="16.8" r="1.1" fill="currentColor" stroke="none"/>'),
  snakes: SVG('<path d="M7 21V3M17 21V3"/><path d="M7 7h10M7 12h10M7 17h10"/>'),
  ludo: SVG('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 3v18M3 12h18"/><circle cx="7.6" cy="7.6" r="1.5"/><circle cx="16.4" cy="16.4" r="1.5"/>'),
  chess: SVG('<circle cx="12" cy="6.4" r="2.5"/><path d="M9 15.4c0-2.2 1.3-3.6 3-5.2 1.7 1.6 3 3 3 5.2z"/><path d="M8 15.4h8"/><path d="M7.6 19.4h8.8l-1-2.6H8.6z"/>')
};
function iconEl(g, cls) {
  const d = el('div', cls);
  if (GICON[g.id]) d.innerHTML = GICON[g.id]; else d.textContent = g.icon || '';
  return d;
}

const app = document.getElementById('app');
const toastEl = document.getElementById('toast');

/* ---------------- identity ---------------- */
const me = {
  get id() {
    const u = auth.user;
    if (u) return u.id;
    let v = localStorage.getItem('hgm.id');
    if (!v) { v = 'u' + Math.random().toString(36).slice(2, 10); localStorage.setItem('hgm.id', v); }
    return v;
  },
  get name() {
    const u = auth.user;
    if (u && u.display_name) return u.display_name;
    return localStorage.getItem('hgm.name') || '';
  },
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


/* ---------------- auth ---------------- */
function renderAuth(mode) {
  S.screen = 'auth';
  app.innerHTML = '';
  const head = el('div', 'col');
  head.appendChild(el('h1', null, 'هنجمة'));
  head.appendChild(el('p', 'muted small', 'خمس ألعاب بين موبايلين: إكس أو، دومينو، سلم وتعبان، لودو، شطرنج.'));
  app.appendChild(head);

  const card = el('div', 'card col');
  const tabs = el('div', 'row');
  const tLogin = el('button', 'btn sm' + (mode === 'signup' ? ' ghost' : ''), 'دخول');
  const tSign = el('button', 'btn sm' + (mode === 'signup' ? '' : ' ghost'), 'حساب جديد');
  tLogin.type = 'button';
  tSign.type = 'button';
  tLogin.addEventListener('click', () => renderAuth('login'));
  tSign.addEventListener('click', () => renderAuth('signup'));
  tabs.appendChild(tLogin);
  tabs.appendChild(tSign);
  card.appendChild(tabs);

  const email = el('input');
  email.type = 'email';
  email.placeholder = 'الإيميل';
  email.dir = 'ltr';
  email.autocomplete = 'email';
  const pass = el('input');
  pass.type = 'password';
  pass.placeholder = 'الباسورد';
  pass.autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
  card.appendChild(email);
  card.appendChild(pass);

  let nameInput = null;
  if (mode === 'signup') {
    nameInput = el('input');
    nameInput.placeholder = 'اسمك اللي هيظهر للاعبين';
    nameInput.maxLength = 24;
    card.appendChild(nameInput);
  }

  const go = el('button', 'btn wide', mode === 'signup' ? 'اعمل حساب' : 'دخول');
  go.type = 'button';
  const err = el('p', 'small', '');
  err.style.color = '#e2726d';
  go.addEventListener('click', async () => {
    const e = email.value.trim();
    const pw = pass.value;
    if (!e || !pw) { toast('اكتب الإيميل والباسورد'); return; }
    go.disabled = true;
    go.textContent = 'لحظة…';
    try {
      if (mode === 'signup') {
        const nm = (nameInput.value || '').trim() || e.split('@')[0];
        await auth.signup(e, pw, nm.slice(0, 24));
      } else {
        await auth.login(e, pw);
      }
      renderHome();
      if (location.hash) handleHash();
    } catch (ex) {
      err.textContent = ex.message || 'حصل خطأ';
      go.disabled = false;
      go.textContent = mode === 'signup' ? 'اعمل حساب' : 'دخول';
    }
  });
  card.appendChild(go);
  card.appendChild(err);
  app.appendChild(card);
}

/* ---------------- friends & history ---------------- */
function screenShell(title) {
  app.innerHTML = '';
  const bar = el('div', 'topbar');
  const back = el('button', 'icon-btn', '→');
  back.type = 'button';
  back.addEventListener('click', renderHome);
  bar.appendChild(back);
  bar.appendChild(el('div', 'title', title));
  app.appendChild(bar);
  return app;
}

async function renderFriends() {
  screenShell('الأصدقاء');
  const card = el('div', 'card col');
  const email = el('input');
  email.type = 'email';
  email.placeholder = 'إيميل صاحبك';
  email.dir = 'ltr';
  const add = el('button', 'btn wide', 'ابعت طلب صداقة');
  add.type = 'button';
  add.addEventListener('click', async () => {
    const v = email.value.trim();
    if (!v) return;
    try {
      const p = await auth.findPlayer(v);
      if (!p) { toast('مفيش حساب بالإيميل ده'); return; }
      if (p.id === auth.user.id) { toast('ده إيميلك'); return; }
      await auth.addFriend(p.id);
      toast('اتبعت الطلب');
      email.value = '';
      renderFriends();
    } catch (e) { toast(e.message || 'مش قادر أبعت الطلب'); }
  });
  card.appendChild(email);
  card.appendChild(add);
  app.appendChild(card);

  const list = el('div', 'card col');
  list.appendChild(el('h3', null, 'قائمة الأصدقاء'));
  app.appendChild(list);
  try {
    const rows = await auth.friends();
    if (!rows.length) list.appendChild(el('p', 'muted small', 'لسه مفيش أصدقاء. ابعت طلب بالإيميل.'));
    rows.forEach((f) => {
      const row = el('div', 'row');
      row.style.justifyContent = 'space-between';
      const nm = el('span', 'seat');
      nm.appendChild(el('span', 'nm', f.name));
      row.appendChild(nm);
      const actions = el('div', 'row');
      if (f.status === 'pending' && f.incoming) {
        const a = el('button', 'btn sm', 'قبول');
        a.type = 'button';
        a.addEventListener('click', async () => { await auth.acceptFriend(f.id); renderFriends(); });
        actions.appendChild(a);
      } else if (f.status === 'pending') {
        actions.appendChild(el('span', 'small muted', 'مستني قبول'));
      } else {
        actions.appendChild(el('span', 'small muted', 'صديق'));
      }
      const del = el('button', 'btn sm ghost', 'حذف');
      del.type = 'button';
      del.addEventListener('click', async () => { await auth.removeFriend(f.id); renderFriends(); });
      actions.appendChild(del);
      row.appendChild(actions);
      list.appendChild(row);
    });
  } catch (e) {
    list.appendChild(el('p', 'small', e.message || 'مش قادر أجيب القائمة'));
  }
}

async function renderHistory() {
  screenShell('سجل الماتشات');
  const card = el('div', 'card col');
  app.appendChild(card);
  try {
    const rows = await auth.history();
    if (!rows.length) card.appendChild(el('p', 'muted small', 'لسه مفيش ماتشات.'));
    rows.forEach((m) => {
      const g = gameById(m.game);
      const row = el('div', 'row');
      row.style.justifyContent = 'space-between';
      const left = el('div', 'col');
      left.style.gap = '0';
      left.appendChild(el('div', null, (g ? g.title : m.game) + ' ضد ' + m.opponent));
      left.appendChild(el('div', 'small muted', new Date(m.when).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' })));
      row.appendChild(left);
      row.appendChild(el('span', 'pill' + (m.won === true ? ' ok' : m.won === false ? ' warn' : ''), m.won === true ? 'كسبت' : m.won === false ? 'خسرت' : 'تعادل'));
      card.appendChild(row);
    });
  } catch (e) {
    card.appendChild(el('p', 'small', e.message || 'مش قادر أجيب السجل'));
  }
}

/* ---------------- home ---------------- */
function renderHome() {
  S.screen = 'home';
  S.room = null;
  app.innerHTML = '';
  const head = el('div', 'col');
  const hrow = el('div', 'row');
  hrow.style.justifyContent = 'space-between';
  hrow.appendChild(el('h1', null, 'هنجمة'));
  const out = el('button', 'icon-btn', '⎋');
  out.type = 'button';
  out.title = 'خروج';
  out.addEventListener('click', () => { auth.logout(); S.room = null; renderAuth('login'); });
  hrow.appendChild(out);
  head.appendChild(hrow);
  head.appendChild(el('p', 'muted small', 'أهلاً ' + (me.name || '') + ' · اعمل غرفة وابعت الكود لصاحبك.'));
  const nav = el('div', 'row');
  const bFriends = el('button', 'btn sm ghost', 'الأصدقاء');
  bFriends.type = 'button';
  bFriends.addEventListener('click', renderFriends);
  const bHist = el('button', 'btn sm ghost', 'سجل الماتشات');
  bHist.type = 'button';
  bHist.addEventListener('click', renderHistory);
  nav.appendChild(bFriends);
  nav.appendChild(bHist);
  head.appendChild(nav);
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
    t.appendChild(iconEl(g, 'em'));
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
  card.appendChild(iconEl(g, 'em'));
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
  const ttl = el('div', 'title', g ? g.title : 'غرفة');
  ttl.id = 'roomTitle';
  bar.appendChild(ttl);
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
  const ttl = document.getElementById('roomTitle');
  if (ttl) { const gg = R.gameId ? gameById(R.gameId) : null; if (gg && ttl.textContent !== gg.title) ttl.textContent = gg.title; }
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
  if (st.over && R.isHost && !R.savedMatch && auth.user && R.seats.length === 2 && R.seats.every((x) => x.id && x.id.length > 20)) {
    R.savedMatch = true;
    const winnerId = st.winner != null ? R.seats[st.winner].id : null;
    auth.saveMatch(R.gameId, R.seats[0].id, R.seats[1].id, winnerId).catch(() => { R.savedMatch = false; });
  }
  const bar = el('div', 'turnbar');
  bar.appendChild(el('span', 't', st.text));
  bar.appendChild(el('span', 'role', seat >= 0 ? (R.isHost ? 'المضيف' : 'ضيف') : 'مش لاعب'));
  area.appendChild(bar);
  if (seat < 0) return;
  g.render(area, R.state, {
    seat,
    names: R.seats.map((s) => s.name),
    over: st.over,
    chooseEnd: (tile) => showEndChooser(R, tile),
    rerender: () => updateGame(R),
    askPromotion: (from, to) => showPromotion(R, from, to),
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

function showPromotion(R, from, to) {
  const box = document.getElementById('gameArea');
  if (!box) return;
  const row = document.createElement('div');
  row.className = 'row';
  row.style.marginTop = '8px';
  const opts = [['q', '♕'], ['r', '♖'], ['b', '♗'], ['n', '♘']];
  opts.forEach(([piece, glyph]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn sm';
    b.textContent = glyph;
    b.addEventListener('click', () => {
      row.remove();
      const g = gameById(R.gameId);
      const seat = R.seats.findIndex((x) => x.id === me.id);
      const action = { t: 'move', from, to, promotion: piece };
      if (R.isHost) {
        const res = g.apply(R.state, action, seat);
        if (res.error) { toast(res.error); return; }
        R.state = res.state; broadcastRoom(R); updateGame(R); updateStatus(R);
      } else {
        R.net.publish({ k: 'act', from: me.id, action });
      }
    });
    row.appendChild(b);
  });
  box.appendChild(row);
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
  const text = 'تعالى نلعب ' + (gameById(R.gameId) ? gameById(R.gameId).title : '') + ' على هنجمة. كود الغرفة: ' + R.id + '\n' + roomLink(R.id);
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
if (auth.session) {
  auth.loadProfile().catch(() => {}).then(() => {
    renderHome();
    if (location.hash) handleHash();
  });
} else {
  renderAuth('login');
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

window.__hgm = { S, me };
