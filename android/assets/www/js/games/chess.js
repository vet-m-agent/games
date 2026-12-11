import { Chess } from '../../vendor/chess.js';

const GLYPH = {
  wp: '♙', wn: '♘', wb: '♗', wr: '♖', wq: '♕', wk: '♔',
  bp: '♟', bn: '♞', bb: '♝', br: '♜', bq: '♛', bk: '♚'
};
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function game(fen) { return new Chess(fen); }

export default {
  id: 'chess',
  title: 'شطرنج',
  icon: '♟️',
  ready: true,
  players: 2,

  init() {
    return { fen: new Chess().fen(), last: null, result: null, round: 1, score: [0, 0] };
  },

  apply(s, action, seat) {
    if (action && action.t === 'rematch') {
      if (!s.result) return { error: 'الماتش لسه شغال' };
      return { state: { fen: new Chess().fen(), last: null, result: null, round: s.round + 1, score: s.score.slice() } };
    }
    if (s.result) return { error: 'الماتش خلص' };
    const c = game(s.fen);
    const side = seat === 0 ? 'w' : 'b';
    if (c.turn() !== side) return { error: 'دور الخصم' };
    if (!action || action.t !== 'move') return { error: 'حركة غير صحيحة' };
    let mv;
    try {
      mv = c.move({ from: action.from, to: action.to, promotion: action.promotion || 'q' });
    } catch (e) {
      return { error: 'الحركة دي مش قانونية' };
    }
    if (!mv) return { error: 'الحركة دي مش قانونية' };
    let result = null;
    const score = s.score.slice();
    if (c.isGameOver()) {
      if (c.isCheckmate()) {
        const winner = seat;
        score[winner] += 1;
        result = { winner };
      } else if (c.isStalemate()) result = { draw: true, why: 'تعادل بالحصار' };
      else if (c.isThreefoldRepetition()) result = { draw: true, why: 'تعادل بتكرار الحركات' };
      else if (c.isInsufficientMaterial()) result = { draw: true, why: 'تعادل لعدم كفاية القطع' };
      else if (c.isDraw()) result = { draw: true, why: 'تعادل' };
    }
    return { state: { fen: c.fen(), last: { from: mv.from, to: mv.to, san: mv.san }, result, round: s.round, score } };
  },

  status(s, seats) {
    const nm = (i) => (seats[i] && seats[i].name) || (i === 0 ? 'الأول' : 'التاني');
    if (s.result) {
      if (s.result.draw) return { text: s.result.why || 'تعادل', over: true };
      return { text: 'كش مات · ' + nm(s.result.winner) + ' كسب', over: true, winner: s.result.winner };
    }
    const c = game(s.fen);
    const side = c.turn() === 'w' ? 0 : 1;
    const check = c.inCheck() ? ' · كش!' : '';
    return { text: 'دور ' + nm(side) + check, over: false };
  },

  render(el, s, ctx) {
    const c = game(s.fen);
    const seat = ctx.seat;
    const mySide = seat === 0 ? 'w' : 'b';
    const myTurn = !s.result && c.turn() === mySide;
    if (!el._sel) el._sel = null;
    const sel = el._sel;
    const targets = sel ? c.moves({ square: sel, verbose: true }) : [];

    const board = document.createElement('div');
    board.className = 'ch-board';
    let rows = c.board();
    if (mySide === 'b') rows = rows.slice().reverse().map((r) => r.slice().reverse());
    rows.forEach((row, r) => {
      row.forEach((cell, i) => {
        const file = FILES[i];
        const rank = 8 - r;
        const sq = file + rank;
        const dark = (r + i) % 2 === 1;
        const d = document.createElement('button');
        d.type = 'button';
        d.className = 'ch-sq' + (dark ? ' dark' : ' light');
        if (s.last && (s.last.from === sq || s.last.to === sq)) d.classList.add('last');
        if (sel === sq) d.classList.add('sel');
        if (targets.some((t) => t.to === sq)) d.classList.add('target');
        if (cell) {
          const span = document.createElement('span');
          span.className = 'ch-pc ' + cell.color;
          span.textContent = GLYPH[cell.color + cell.type] || '';
          d.appendChild(span);
        }
        d.addEventListener('click', () => {
          if (!myTurn) return;
          if (sel && targets.some((t) => t.to === sq)) {
            const promo = targets.find((t) => t.to === sq);
            const isPromo = promo && promo.piece && promo.piece[1] === 'p' && (rank === 8 || rank === 1);
            el._sel = null;
            if (isPromo) { ctx.askPromotion(sel, sq); return; }
            ctx.act({ t: 'move', from: sel, to: sq });
            return;
          }
          if (cell && cell.color === mySide) {
            el._sel = el._sel === sq ? null : sq;
            ctx.rerender();
            return;
          }
          el._sel = null;
          ctx.rerender();
        });
        board.appendChild(d);
      });
    });
    el.appendChild(board);

    const info = document.createElement('div');
    info.className = 'row small muted';
    info.style.justifyContent = 'center';
    info.textContent = (s.last ? 'آخر حركة: ' + s.last.san + ' · ' : '') + 'نتيجة ' + s.score[0] + ' : ' + s.score[1];
    el.appendChild(info);

    if (s.result) {
      const again = document.createElement('button');
      again.type = 'button';
      again.className = 'btn wide';
      again.style.marginTop = '10px';
      again.textContent = 'ماتش جديد';
      again.addEventListener('click', () => ctx.act({ t: 'rematch' }));
      el.appendChild(again);
    }
  }
};
