export default {
  id: 'chess',
  title: { dominoes: 'دومنه', snakes: 'سلم وتعبان', ludo: 'لودو', chess: 'شطرنج' }['chess'],
  icon: { dominoes: '🁣', snakes: '🎲', ludo: '🎯', chess: '♟️' }['chess'],
  ready: false,
  players: 2,
  init() { return {}; },
  apply() { return { error: 'اللعبة لسه بتتبني' }; },
  status() { return { text: 'قريبًا', over: false }; },
  render() {}
};
