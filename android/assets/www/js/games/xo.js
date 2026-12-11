const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];

function findWin(b) {
  for (const [a, c, d] of LINES) {
    if (b[a] && b[a] === b[c] && b[a] === b[d]) return { who: b[a] === 'X' ? 0 : 1, line: [a, c, d] };
  }
  return null;
}

export default {
  id: 'xo',
  title: 'إكس أو',
  icon: '⭕',
  ready: true,
  players: 2,

  init() {
    return { board: Array(9).fill(null), turn: 0, result: null, score: [0, 0], round: 1 };
  },

  apply(s, action, seat) {
    if (action && action.t === 'rematch') {
      if (!s.result) return { error: 'الجولة لسه شغالة' };
      return { state: { board: Array(9).fill(null), turn: s.round % 2, result: null, score: s.score.slice(), round: s.round + 1 } };
    }
    if (s.result) return { error: 'الجولة خلصت' };
    if (seat !== s.turn) return { error: 'دور الخصم' };
    const i = action && action.cell;
    if (!Number.isInteger(i) || i < 0 || i > 8) return { error: 'حركة غير صحيحة' };
    if (s.board[i]) return { error: 'المربع مشغول' };
    const board = s.board.slice();
    board[i] = seat === 0 ? 'X' : 'O';
    const win = findWin(board);
    const full = board.every((c) => c);
    const score = s.score.slice();
    let result = null;
    if (win) { score[win.who] += 1; result = { who: win.who, line: win.line }; }
    else if (full) result = { draw: true };
    return { state: { board, turn: result ? s.turn : 1 - s.turn, result, score, round: s.round } };
  },

  status(s, seats) {
    const name = (i) => (seats[i] && seats[i].name) || (i === 0 ? 'الأول' : 'التاني');
    if (s.result) {
      if (s.result.draw) return { text: 'تعادل', over: true };
      return { text: name(s.result.who) + ' كسب', over: true, winner: s.result.who };
    }
    return { text: 'دور ' + name(s.turn), over: false };
  },

  render(el, s, ctx) {
    const board = document.createElement('div');
    board.className = 'xo-board';
    const canPlay = !s.result && ctx.seat === s.turn;
    s.board.forEach((cell, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'xo-cell' + (cell === 'X' ? ' x' : cell === 'O' ? ' o' : '');
      if (s.result && s.result.line && s.result.line.includes(i)) b.classList.add('win');
      b.textContent = cell === 'X' ? '✕' : cell === 'O' ? '◯' : '';
      b.disabled = !canPlay || !!cell;
      b.addEventListener('click', () => ctx.act({ cell: i }));
      board.appendChild(b);
    });
    el.appendChild(board);
    const sub = document.createElement('div');
    sub.className = 'row center small muted';
    sub.style.justifyContent = 'center';
    const n0 = (ctx.names && ctx.names[0]) || 'الأول';
    const n1 = (ctx.names && ctx.names[1]) || 'التاني';
    sub.textContent = 'الجولة ' + s.round + ' · ' + n0 + ' ' + s.score[0] + ' : ' + s.score[1] + ' ' + n1;
    el.appendChild(sub);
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
