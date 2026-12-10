export default {
  id: 'snakes',
  title: { dominoes: 'دومنه', snakes: 'سلم وتعبان', ludo: 'لودو', chess: 'شطرنج' }['snakes'],
  icon: { dominoes: '🁣', snakes: '🎲', ludo: '🎯', chess: '♟️' }['snakes'],
  ready: false,
  players: 2,
  init() { return {}; },
  apply() { return { error: 'اللعبة لسه بتتبني' }; },
  status() { return { text: 'قريبًا', over: false }; },
  render() {}
};
