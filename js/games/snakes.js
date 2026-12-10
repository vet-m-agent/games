// سلم وتعبان: لوح ١٠٠ مربع، الزهر ١-٦، لازم توصل ١٠٠ بالظبط.
const LADDERS = { 1: 38, 4: 14, 9: 31, 21: 42, 28: 84, 36: 44, 51: 67, 71: 91, 80: 100 };
const SNAKES = { 16: 6, 47: 26, 49: 11, 56: 53, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 78 };

export default {
  id: 'snakes',
  title: 'سلم وتعبان',
  icon: '🐍',
  ready: true,
  players: 2,

  init() {
    return { pos: [0, 0], turn: 0, dice: null, result: null, round: 1, last: null };
  },

  apply(s, action, seat) {
    if (action && action.t === 'rematch') {
      if (!s.result) return { error: 'الجولة لسه شغالة' };
      return { state: { pos: [0, 0], turn: 0, dice: null, result: null, round: s.round + 1, last: null } };
    }
    if (s.result) return { error: 'اللعبة خلصت' };
    if (seat !== s.turn) return { error: 'دور الخصم' };
    if (!action || action.t !== 'roll') return { error: 'ارمي الزهر' };
    const dice = 1 + Math.floor(Math.random() * 6);
    let p = s.pos[seat] + dice;
    if (p > 100) p = s.pos[seat]; // لازم رقم بالظبط
    let jumped = null;
    if (LADDERS[p]) { jumped = { from: p, to: LADDERS[p], kind: 'ladder' }; p = LADDERS[p]; }
    else if (SNAKES[p]) { jumped = { from: p, to: SNAKES[p], kind: 'snake' }; p = SNAKES[p]; }
    const pos = s.pos.slice();
    pos[seat] = p;
    const result = p === 100 ? { winner: seat } : null;
    return { state: { pos, turn: result ? s.turn : 1 - seat, dice, result, round: s.round, last: { seat, dice, jumped } } };
  },

  status(s, seats) {
    const nm = (i) => (seats[i] && seats[i].name) || (i === 0 ? 'الأول' : 'التاني');
    if (s.result) return { text: nm(s.result.winner) + ' وصل ١٠٠ وكسب', over: true, winner: s.result.winner };
    let extra = '';
    if (s.last && s.last.jumped) extra = s.last.jumped.kind === 'ladder' ? ' · سلم!' : ' · تعبان!';
    return { text: 'دور ' + nm(s.turn) + (s.last ? ' · آخر رمي ' + s.last.dice + extra : ''), over: false };
  },

  render(el, s, ctx) {
    const wrap = document.createElement('div');
    wrap.className = 'snake-wrap';
    const grid = document.createElement('div');
    grid.className = 'snake-grid';
    // 100 at top-right, boustrophedon
    for (let row = 9; row >= 0; row--) {
      const cells = [];
      for (let col = 0; col < 10; col++) {
        const n = row * 10 + (row % 2 === 0 ? col + 1 : 10 - col);
        cells.push(n);
      }
      cells.forEach((n) => {
        const c = document.createElement('div');
        c.className = 'sq' + (LADDERS[n] ? ' lad' : '') + (SNAKES[n] ? ' snk' : '');
        const num = document.createElement('span');
        num.className = 'num';
        num.textContent = n;
        c.appendChild(num);
        if (LADDERS[n]) { const m = document.createElement('span'); m.className = 'mk'; m.textContent = '🪜'; c.appendChild(m); }
        if (SNAKES[n]) { const m = document.createElement('span'); m.className = 'mk'; m.textContent = '🐍'; c.appendChild(m); }
        s.pos.forEach((p, i) => {
          if (p === n) {
            const tok = document.createElement('span');
            tok.className = 'tok p' + i;
            tok.textContent = i === ctx.seat ? '●' : '○';
            c.appendChild(tok);
          }
        });
        grid.appendChild(c);
      });
    }
    wrap.appendChild(grid);
    el.appendChild(wrap);

    const info = document.createElement('div');
    info.className = 'row small muted';
    info.style.justifyContent = 'center';
    info.textContent = 'أنت في ' + (s.pos[ctx.seat] || 'البداية') + ' · الخصم في ' + (s.pos[1 - ctx.seat] || 'البداية');
    el.appendChild(info);

    const myTurn = ctx.seat === s.turn && !s.result;
    const roll = document.createElement('button');
    roll.type = 'button';
    roll.className = 'btn wide';
    roll.style.marginTop = '10px';
    roll.textContent = s.dice && s.last && s.last.seat === s.turn ? 'الزهر: ' + s.last.dice + ' · ارمي تاني' : 'ارمي الزهر';
    roll.disabled = !myTurn;
    if (myTurn) roll.addEventListener('click', () => ctx.act({ t: 'roll' }));
    el.appendChild(roll);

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
