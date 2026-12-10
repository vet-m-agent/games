// لودو: ٤ قطع لكل لاعب، رمية ٦ تطلع القطعة من البيت، والنقلة لازم تيجي بالظبط.
const PATH = [];
(function build() {
  const push = (r, c) => PATH.push([r, c]);
  for (let c = 1; c <= 5; c++) push(6, c);
  for (let r = 5; r >= 0; r--) push(r, 6);
  push(0, 7);
  for (let r = 0; r <= 5; r++) push(r, 8);
  for (let c = 9; c <= 14; c++) push(6, c);
  push(7, 14);
  for (let c = 14; c >= 9; c--) push(8, c);
  for (let r = 9; r <= 14; r++) push(r, 8);
  push(14, 7);
  for (let r = 14; r >= 9; r--) push(r, 6);
  for (let c = 5; c >= 0; c--) push(8, c);
  push(7, 0);
  push(6, 0);
})();
const STARTS = [0, 26];
const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
const HOME_COL = [
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]],
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 8]]
];
const BASE = [[[10, 1], [10, 4], [13, 1], [13, 4]], [[1, 10], [1, 13], [4, 10], [4, 13]]];
const FINISH = 56;

const abs = (seat, step) => (STARTS[seat] + step) % 52;

function fresh(round, score) {
  return {
    pos: [[-1, -1, -1, -1], [-1, -1, -1, -1]],
    turn: 0, dice: null, sixes: 0, result: null,
    round: round || 1, score: score || [0, 0], last: null
  };
}

function moves(s, seat, dice) {
  const out = [];
  const mine = s.pos[seat];
  for (let i = 0; i < 4; i++) {
    const p = mine[i];
    if (p === FINISH) continue;
    if (p === -1) { if (dice === 6) out.push({ piece: i, from: p, to: 0 }); continue; }
    const np = p + dice;
    if (np > FINISH) continue;
    out.push({ piece: i, from: p, to: np });
  }
  return out;
}

export default {
  id: 'ludo',
  title: 'لودو',
  icon: '🎯',
  ready: true,
  players: 2,

  init() { return fresh(); },

  apply(s, action, seat) {
    if (action && action.t === 'rematch') {
      if (!s.result) return { error: 'اللعبة لسه شغالة' };
      return { state: fresh(s.round + 1, s.score.slice()) };
    }
    if (s.result) return { error: 'اللعبة خلصت' };
    if (seat !== s.turn) return { error: 'دور الخصم' };

    if (action.t === 'roll') {
      if (s.dice != null) return { error: 'اختار قطعة تتحرك' };
      const dice = 1 + Math.floor(Math.random() * 6);
      const sixes = dice === 6 ? s.sixes + 1 : 0;
      if (sixes >= 3) {
        return { state: Object.assign({}, s, { dice: null, sixes: 0, turn: 1 - seat, last: { seat, dice, note: 'ثلاث ستات' } }) };
      }
      const opts = moves(s, seat, dice);
      if (!opts.length) {
        const next = Object.assign({}, s, { dice: null, sixes: dice === 6 ? sixes : 0, last: { seat, dice, note: 'مفيش نقلة' } });
        if (dice === 6 && sixes < 3) return { state: Object.assign(next, { turn: seat, last: { seat, dice, note: 'رمي تاني' } }) };
        return { state: Object.assign(next, { turn: 1 - seat, sixes: 0 }) };
      }
      return { state: Object.assign({}, s, { dice, sixes, last: { seat, dice } }) };
    }

    if (action.t === 'move') {
      if (s.dice == null) return { error: 'ارمي الزهر الأول' };
      const opts = moves(s, seat, s.dice);
      const pick = opts.find((o) => o.piece === action.piece);
      if (!pick) return { error: 'النقلة دي مش متاحة' };
      const pos = [s.pos[0].slice(), s.pos[1].slice()];
      pos[seat][pick.piece] = pick.to;
      let captured = false;
      if (pick.to <= 50) {
        const sq = abs(seat, pick.to);
        if (!SAFE.has(sq)) {
          const other = 1 - seat;
          for (let j = 0; j < 4; j++) {
            const op = pos[other][j];
            if (op >= 0 && op <= 50 && abs(other, op) === sq) { pos[other][j] = -1; captured = true; }
          }
        }
      }
      const done = pos[seat].every((p) => p === FINISH);
      const score = s.score.slice();
      if (done) score[seat] += 1;
      const extra = (s.dice === 6 || captured) && !done;
      const next = Object.assign({}, s, {
        pos, dice: null, sixes: s.dice === 6 ? s.sixes : 0,
        turn: done ? seat : extra ? seat : 1 - seat,
        result: done ? { winner: seat } : null,
        score,
        last: { seat, dice: s.dice, captured }
      });
      if (!extra && !done) next.sixes = 0;
      return { state: next };
    }

    return { error: 'حركة غير معروفة' };
  },

  status(s, seats) {
    const nm = (i) => (seats[i] && seats[i].name) || (i === 0 ? 'الأول' : 'التاني');
    if (s.result) return { text: nm(s.result.winner) + ' خلّص كل قطعه وكسب', over: true, winner: s.result.winner };
    const who = nm(s.turn);
    if (s.dice != null) return { text: 'دور ' + who + ' · الزهر ' + s.dice + ' · اختار قطعة', over: false };
    return { text: 'دور ' + who, over: false };
  },

  render(el, s, ctx) {
    const wrap = document.createElement('div');
    wrap.className = 'ludo-wrap';
    const grid = document.createElement('div');
    grid.className = 'ludo-grid';

    const cellMap = {};
    PATH.forEach((rc, i) => { cellMap[rc[0] + ',' + rc[1]] = { kind: 'track', i }; });
    HOME_COL.forEach((col, seat) => col.forEach((rc, i) => { cellMap[rc[0] + ',' + rc[1]] = { kind: 'home', seat, i }; }));

    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        const key = r + ',' + c;
        const cell = document.createElement('div');
        const meta = cellMap[key];
        if (meta && meta.kind === 'track') {
          cell.className = 'lc track' + (SAFE.has(meta.i) ? ' safe' : '');
        } else if (meta && meta.kind === 'home') {
          cell.className = 'lc home h' + meta.seat;
        } else if (r >= 6 && r <= 8 && c >= 6 && c <= 8) {
          cell.className = 'lc center';
          if (r === 7 && c === 7) { const t = document.createElement('span'); t.className = 'fin'; t.textContent = 'البيت'; cell.appendChild(t); }
        } else if (r >= 9 && c <= 5) {
          cell.className = 'lc base b0';
        } else if (r <= 5 && c >= 9) {
          cell.className = 'lc base b1';
        } else if ((r <= 5 && c <= 5) || (r >= 9 && c >= 9)) {
          cell.className = 'lc base';
        } else {
          cell.className = 'lc blank';
        }
        cell.dataset.rc = key;
        grid.appendChild(cell);
      }
    }

    const at = (r, c) => grid.querySelector('[data-rc="' + r + ',' + c + '"]');
    // base slots
    for (let seat = 0; seat < 2; seat++) {
      BASE[seat].forEach((slot) => {
        const cell = at(slot[0], slot[1]);
        if (cell) { const ring = document.createElement('span'); ring.className = 'ring p' + seat; cell.appendChild(ring); }
      });
      const inBase = s.pos[seat].map((p, i) => ({ p, i })).filter((x) => x.p === -1);
      inBase.forEach((x, k) => {
        const slot = BASE[seat][k % 4];
        const cell = at(slot[0], slot[1]);
        if (cell) { const d = document.createElement('span'); d.className = 'pc p' + seat; d.textContent = '●'; cell.appendChild(d); }
      });
      s.pos[seat].forEach((p, i) => {
        if (p < 0) return;
        let rc;
        if (p === FINISH) rc = [7, 7];
        else if (p >= 51) rc = HOME_COL[seat][p - 51];
        else rc = PATH[abs(seat, p)];
        const cell = at(rc[0], rc[1]);
        if (cell) {
          const d = document.createElement('span');
          d.className = 'pc p' + seat + (ctx.seat === seat ? ' mine' : '');
          d.textContent = '●';
          cell.appendChild(d);
        }
      });
    }
    wrap.appendChild(grid);
    el.appendChild(wrap);

    const info = document.createElement('div');
    info.className = 'row small muted';
    info.style.justifyContent = 'center';
    const home = (seat) => s.pos[seat].filter((p) => p === FINISH).length;
    info.textContent = 'أنت: ' + home(ctx.seat) + '/4 في البيت · الخصم: ' + home(1 - ctx.seat) + '/4';
    el.appendChild(info);

    const myTurn = ctx.seat === s.turn && !s.result;
    if (myTurn && s.dice == null) {
      const roll = document.createElement('button');
      roll.type = 'button';
      roll.className = 'btn wide';
      roll.style.marginTop = '10px';
      roll.textContent = 'ارمي الزهر';
      roll.addEventListener('click', () => ctx.act({ t: 'roll' }));
      el.appendChild(roll);
    }
    if (myTurn && s.dice != null) {
      const opts = moves(s, ctx.seat, s.dice);
      const row = document.createElement('div');
      row.className = 'row wrap';
      row.style.marginTop = '10px';
      opts.forEach((o) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn sm';
        const label = o.from === -1 ? 'قطعة ' + (o.piece + 1) + ' تطلع' : 'قطعة ' + (o.piece + 1) + ' → ' + (o.to >= 51 ? 'البيت' : 'خانة ' + (o.to + 1));
        b.textContent = label;
        b.addEventListener('click', () => ctx.act({ t: 'move', piece: o.piece }));
        row.appendChild(b);
      });
      el.appendChild(row);
    }

    if (s.result) {
      const again = document.createElement('button');
      again.type = 'button';
      again.className = 'btn wide';
      again.style.marginTop = '10px';
      again.textContent = 'لعبة جديدة';
      again.addEventListener('click', () => ctx.act({ t: 'rematch' }));
      el.appendChild(again);
    }
  }
};
