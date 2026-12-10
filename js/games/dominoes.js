// دومينو مصرية: طقم دوبل-٦ (٢٨ حجر)، ٧ لكل لاعب، الباقي مخزن.
function makeSet() {
  const tiles = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) tiles.push({ a, b });
  return tiles;
}
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const pips = (t) => t.a + t.b;
const isDouble = (t) => t.a === t.b;

function deal() {
  const deck = shuffle(makeSet());
  const hands = [deck.slice(0, 7), deck.slice(7, 14)];
  const stock = deck.slice(14);
  let starter = 0;
  let best = -1;
  for (let seat = 0; seat < 2; seat++) {
    for (const t of hands[seat]) {
      const rank = isDouble(t) ? 100 + pips(t) : pips(t);
      if (rank > best) { best = rank; starter = seat; }
    }
  }
  // المضيف بيبدأ لو مفيش أحجار
  const firstTile = hands[starter].reduce((m, t) => {
    const r = isDouble(t) ? 100 + pips(t) : pips(t);
    return r > m.r ? { t, r } : m;
  }, { t: hands[starter][0], r: -1 }).t;
  const board = [firstTile];
  hands[starter] = hands[starter].filter((t) => t !== firstTile);
  return { board, hands, stock, turn: 1 - starter, passed: [false, false], result: null, score: [0, 0], round: 1 };
}

function canPlay(state, tile) {
  const L = state.board[0].a;
  const R = state.board[state.board.length - 1].b;
  return tile.a === L || tile.b === L || tile.a === R || tile.b === R;
}

function endsOf(state) {
  return { left: state.board[0].a, right: state.board[state.board.length - 1].b };
}

function handPips(hand) { return hand.reduce((s, t) => s + pips(t), 0); }

function finish(state, winner) {
  const loser = 1 - winner;
  const score = state.score.slice();
  score[winner] += handPips(state.hands[loser]);
  return Object.assign({}, state, { result: { winner }, score });
}

export default {
  id: 'dominoes',
  title: 'دومينو',
  icon: '🁫',
  ready: true,
  players: 2,

  init() {
    return deal();
  },

  apply(s, action, seat) {
    if (action && action.t === 'rematch') {
      if (!s.result) return { error: 'الجولة لسه شغالة' };
      const fresh = deal();
      return { state: Object.assign(fresh, { score: s.score.slice(), round: s.round + 1, turn: 0 }) };
    }
    if (s.result) return { error: 'الجولة خلصت' };
    if (seat !== s.turn) return { error: 'دور الخصم' };

    if (action.t === 'play') {
      const hand = s.hands[seat];
      const idx = hand.findIndex((t) => t.a === action.tile.a && t.b === action.tile.b);
      if (idx < 0) return { error: 'الحجر مش في إيدك' };
      const tile = hand[idx];
      const { left, right } = endsOf(s);
      const canL = tile.a === left || tile.b === left;
      const canR = tile.a === right || tile.b === right;
      if (!canL && !canR) return { error: 'الحجر مش متطابق' };
      let end = action.end;
      if (end === 'left' && !canL) end = 'right';
      if (end === 'right' && !canR) end = 'left';
      if (!end) {
        if (canL && !canR) end = 'left';
        else if (canR && !canL) end = 'right';
        else return { error: 'اختار الناحية' };
      }
      const board = s.board.slice();
      if (end === 'left') {
        const v = tile.a === left ? tile.b : tile.a;
        board.unshift({ a: v, b: left });
      } else {
        const v = tile.a === right ? tile.b : tile.a;
        board.push({ a: right, b: v });
      }
      const hands = [s.hands[0].slice(), s.hands[1].slice()];
      hands[seat].splice(idx, 1);
      const next = Object.assign({}, s, { board, hands, passed: [false, false], turn: 1 - seat });
      if (hands[seat].length === 0) return { state: finish(next, seat) };
      return { state: next };
    }

    if (action.t === 'draw') {
      if (!s.stock.length) return { error: 'المخزن فاضي' };
      const stock = s.stock.slice();
      const tile = stock.shift();
      const hands = [s.hands[0].slice(), s.hands[1].slice()];
      hands[seat].push(tile);
      const next = Object.assign({}, s, { stock, hands, passed: [false, false] });
      // لو الحجر اللي سحبه مش متطابق، يقدر يسحب تاني
      return { state: next };
    }

    if (action.t === 'pass') {
      const playable = s.hands[seat].some((t) => canPlay(s, t));
      if (playable) return { error: 'عندك حجر ينفع' };
      if (s.stock.length) return { error: 'لسه في المخزن، اسحب الأول' };
      const passed = s.passed.slice();
      passed[seat] = true;
      const next = Object.assign({}, s, { passed, turn: 1 - seat });
      if (next.passed[0] && next.passed[1]) {
        const p0 = handPips(s.hands[0]);
        const p1 = handPips(s.hands[1]);
        if (p0 === p1) return { state: Object.assign(next, { result: { draw: true } }) };
        return { state: finish(next, p0 < p1 ? 0 : 1) };
      }
      return { state: next };
    }

    return { error: 'حركة غير معروفة' };
  },

  status(s, seats) {
    const nm = (i) => (seats[i] && seats[i].name) || (i === 0 ? 'الأول' : 'التاني');
    if (s.result) {
      if (s.result.draw) return { text: 'تعادل', over: true };
      return { text: nm(s.result.winner) + ' كسب الجولة', over: true, winner: s.result.winner };
    }
    return { text: 'دور ' + nm(s.turn), over: false };
  },

  render(el, s, ctx) {
    const { left, right } = endsOf(s);
    const boardWrap = document.createElement('div');
    boardWrap.className = 'dom-board';
    s.board.forEach((t, i) => boardWrap.appendChild(tileEl(t, 'dom-tile small' + (i === 0 || i === s.board.length - 1 ? ' end' : ''))));
    el.appendChild(boardWrap);

    const ends = document.createElement('div');
    ends.className = 'row center small muted';
    ends.style.justifyContent = 'center';
    ends.textContent = 'الأطراف: ' + left + ' و ' + right + ' · المخزن: ' + s.stock.length;
    el.appendChild(ends);

    const myHand = s.hands[ctx.seat] || [];
    const hand = document.createElement('div');
    hand.className = 'dom-hand';
    const myTurn = ctx.seat === s.turn && !s.result;
    myHand.forEach((t) => {
      const playable = canPlay(s, t);
      const b = tileEl(t, 'dom-tile' + (playable && myTurn ? ' playable' : ''));
      if (playable && myTurn) {
        b.addEventListener('click', () => {
          const canL = t.a === left || t.b === left;
          const canR = t.a === right || t.b === right;
          if (canL && canR) ctx.chooseEnd(t);
          else ctx.act({ t: 'play', tile: { a: t.a, b: t.b }, end: canL ? 'left' : 'right' });
        });
      }
      hand.appendChild(b);
    });
    el.appendChild(hand);

    if (myTurn && !myHand.some((t) => canPlay(s, t))) {
      const row = document.createElement('div');
      row.className = 'row';
      if (s.stock.length) {
        const d = document.createElement('button');
        d.type = 'button';
        d.className = 'btn wide';
        d.textContent = 'اسحب حجر (' + s.stock.length + ')';
        d.addEventListener('click', () => ctx.act({ t: 'draw' }));
        row.appendChild(d);
      } else {
        const p = document.createElement('button');
        p.type = 'button';
        p.className = 'btn wide';
        p.textContent = 'باص';
        p.addEventListener('click', () => ctx.act({ t: 'pass' }));
        row.appendChild(p);
      }
      el.appendChild(row);
    }

    const info = document.createElement('div');
    info.className = 'row small muted';
    info.style.justifyContent = 'center';
    const opp = s.hands[1 - ctx.seat] || [];
    info.textContent = 'إيد الخصم: ' + opp.length + ' حجر · نتيجة ' + s.score[0] + ' : ' + s.score[1];
    el.appendChild(info);

    if (s.result) {
      const again = document.createElement('button');
      again.type = 'button';
      again.className = 'btn wide';
      again.style.marginTop = '10px';
      again.textContent = 'جولة جديدة';
      again.addEventListener('click', () => ctx.act({ t: 'rematch' }));
      el.appendChild(again);
    }
  }
};

function tileEl(t, cls) {
  const d = document.createElement('div');
  d.className = cls;
  const top = document.createElement('span');
  top.className = 'pip';
  top.textContent = String(t.a);
  const mid = document.createElement('span');
  mid.className = 'div';
  const bot = document.createElement('span');
  bot.className = 'pip';
  bot.textContent = String(t.b);
  d.appendChild(top); d.appendChild(mid); d.appendChild(bot);
  return d;
}
