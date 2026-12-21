'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Chess = vm.runInNewContext(fs.readFileSync(__dirname+'/../js/chess.js','utf8')+';Chess');

// Published standard perft positions. Exercise the same API as AI search.
function perft(game,depth) {
  const moves = game.fast_moves();
  if (depth === 1) return moves.length;
  let nodes = 0;
  for (const move of moves) {
    assert.ok(game.move(move));
    nodes += perft(game,depth-1);
    assert.ok(game.undo());
  }
  return nodes;
}
for (const [fen,counts] of [
  [undefined,[20,400,8902,197281]],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',[48,2039,97862]],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',[14,191,2812,43238]],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',[6,264,9467]],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8',[44,1486,62379]]
]) {
  const g = new Chess(fen), start = g.fen();
  counts.forEach((count,i) => {
    assert.equal(perft(g,i+1),count,start);
    assert.equal(g.fen(),start);
    assert.equal(g.history().length,0);
  });
}

// Tactical generation must preserve en passant and quiet underpromotions.
for (const fen of ['4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 7',
                   '1r2k3/P7/8/8/8/8/8/4K3 w - - 0 1',
                   '7k/5K2/6Q1/8/8/8/8/8 b - - 0 1']) {
  const position = new Chess(fen);
  const all = position.fast_moves();
  assert.equal(position.has_moves(),all.length > 0);
  assert.deepEqual(position.fast_moves(true),all.filter(m=>m.captured || m.promotion));
}

// Compare quiet checking moves with full SAN generation, including a
// discovered check and a rook giving check immediately after castling.
for (const fen of ['5k2/8/8/8/8/8/8/4K2R w K - 0 1',
                   '4k3/8/8/8/8/8/4B3/4R1K1 w - - 0 1']) {
  const g = new Chess(fen);
  const keys = moves => Array.from(moves,m=>m.from+m.to).sort();
  const expected = g.moves({verbose:true}).filter(m=>!m.captured && !m.promotion && /[+#]$/.test(m.san));
  assert.ok(expected.length);
  assert.deepEqual(keys(g.quiet_checks()),keys(expected));
  assert.equal(g.fen(),fen);
}
const defended = new Chess();
assert.equal(defended.is_attacked('e3','w'),true);
assert.equal(defended.is_attacked('e3','b'),false);
assert.equal(defended.is_attacked('z9','w'),false);

const game = new Chess(), start = game.fen();
assert.equal(game.move('e5'),null);
assert.equal(game.load('8/8/8/8/8/8/8/8 w - - 0 1'),false);
assert.equal(game.fen(),start);
game.fast_moves()[0].to = 'a8';
game.move('e4').san = 'garbage';
assert.equal(game.history()[0],'e4');
assert.ok(game.fen().endsWith(' b KQkq e3 0 1'));
function cycle(g) {
  for (const san of ['Nf6','Nf3','Ng8','Ng1']) assert.ok(g.move(san));
}
assert.equal(game.prior_positions().length,0);
cycle(game);
const prior = game.prior_positions();
assert.equal(prior.length,4);
assert.equal(prior[0],game.repetition_key()); // uncapturable e3
const child = game.search_child({from:'e7',to:'e5'});
assert.equal(child.history().length,0);
assert.equal(child.halfmove_clock(),0);
assert.ok(game.move('e5'));
assert.equal(game.fen(),child.fen());
assert.equal(game.prior_positions().length,0);
game.undo();
assert.deepEqual(game.prior_positions(),prior);
cycle(game);
assert.ok(game.in_threefold_repetition());
game.undo();
assert.ok(!game.in_threefold_repetition());
const ep = new Chess('4k1n1/8/8/8/3pP3/8/8/4K1N1 b - e3 0 1');
cycle(ep);
assert.notEqual(ep.prior_positions()[0],ep.repetition_key()); // legal en passant
cycle(ep);
assert.ok(!ep.in_threefold_repetition());
assert.equal(new Chess('4k3/8/8/r4pPK/8/8/8/8 w - f6 0 1').move('gxf6'),null);
const castle = new Chess('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
assert.equal(castle.move('O-O'),null);
assert.ok(castle.move('O-O-O'));
assert.equal(castle.get('d1').type,'r');
assert.ok(new Chess('4k3/8/8/8/8/8/8/1N2KN2 w - - 0 1').moves({square:'b1'}).includes('Nbd2'));
const mate = new Chess('7k/6Q1/5K2/8/8/8/8/8 b - - 100 70');
assert.ok(mate.in_checkmate() && !mate.in_draw());
assert.ok(new Chess('7k/8/5K2/8/8/8/8/7R w - - 100 70').in_draw());
assert.ok(new Chess('7k/8/8/8/8/8/2B5/1B5K w - - 0 1').insufficient_material());

const pgn = new Chess();
assert.ok(pgn.load_pgn('[Event "Round 1"]\n\n1.e4{note} e5 (1...c5 (2.Nf3)) 2.Nf3 $1 Nc6; line\n3.Bb5 a6 *'));
assert.equal(pgn.history().join(' '),'e4 e5 Nf3 Nc6 Bb5 a6');
const saved = pgn.pgn();
for (const bad of ['1.e4 (','1.e4 {','1.e4 e6 2.Qxe8#','[SetUp "1"]\n*','[FEN "bad"]\n*']) {
  assert.equal(pgn.load_pgn(bad),false);
  assert.equal(pgn.pgn(),saved);
}
assert.ok(pgn.load_pgn('[FEN "7K/8/8/8/8/8/p7/4k3 b - - 0 23"]\n23... a1=N *'));
assert.equal(pgn.header().SetUp,'1');
assert.ok(pgn.pgn().includes('23... a1=N'));
const copy = new Chess();
assert.ok(copy.load_pgn(pgn.pgn()));
assert.equal(copy.fen(),pgn.fen());
console.log('PASS: 17 perft counts, special moves, repetition, SAN, PGN and undo');
