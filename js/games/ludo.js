export default {
  id: 'ludo',
  title: { dominoes: 'دومنه', snakes: 'سلم وتعبان', ludo: 'لودو', chess: 'شطرنج' }['ludo'],
  icon: { dominoes: '🁣', snakes: '🎲', ludo: '🎯', chess: '♟️' }['ludo'],
  ready: false,
  players: 2,
  init() { return {}; },
  apply() { return { error: 'اللعبة لسه بتتبني' }; },
  status() { return { text: 'قريبًا', over: false }; },
  render() {}
};
