export default {
  id: 'dominoes',
  title: { dominoes: 'دومنه', snakes: 'سلم وتعبان', ludo: 'لودو', chess: 'شطرنج' }['dominoes'],
  icon: { dominoes: '🁣', snakes: '🎲', ludo: '🎯', chess: '♟️' }['dominoes'],
  ready: false,
  players: 2,
  init() { return {}; },
  apply() { return { error: 'اللعبة لسه بتتبني' }; },
  status() { return { text: 'قريبًا', over: false }; },
  render() {}
};
