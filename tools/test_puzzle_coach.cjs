'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const ctx = vm.createContext({localStorage:{getItem:()=> '["puzzle-001","bogus",1]'}});
for (const file of ['chess','puzzles','puzzle_en','puzzle_replies','puzzle_coach','i18n']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../js',file+'.js'),'utf8'),ctx);
}
const {Chess, PUZZLES, PUZZLE_EN, PuzzleCoach, I18N} =
  vm.runInContext('({Chess,PUZZLES,PUZZLE_EN,PuzzleCoach,I18N})',ctx);
assert.deepEqual([...PuzzleCoach.restore(PUZZLES)], ['puzzle-001']);
const grades = new Set();
let checked = 0;
for (const p of PUZZLES) {
  assert.doesNotMatch(p.title + PUZZLE_EN[p.id][0], /ふくろう|ひよこ|owl|chick/i);
  grades.add(p.difficulty);
  for (const [key, answers] of Object.entries(p.continuations)) {
    const [fen, remaining] = key.split('|');
    const game = new Chess(fen);
    for (const move of game.moves({verbose:true})) {
      if (answers.includes(move.san)) continue;
      const feedback = PuzzleCoach.analyze(p, fen, Number(remaining), move);
      assert.ok(feedback && feedback.key !== 'limit', key+' '+move.san);
      assert.ok(feedback.squares.every(s=>/^[a-h][1-8]$/.test(s)));
      assert.doesNotMatch(I18N.t('coach.'+feedback.key,feedback), /coach\.|\{/, p.id);
      if (feedback.reply) {
        game.move(move);
        assert.ok(game.moves().includes(feedback.reply));
        game.undo();
      }
      checked++;
    }
  }
}
assert.deepEqual([...grades].sort(), [1,2,3,4]);
console.log('Checked feedback for',checked,'legal distractors');
