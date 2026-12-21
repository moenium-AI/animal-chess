'use strict';
// Unit test search-boundary invariants without exposing diagnostic APIs at runtime.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const context = vm.createContext({Date, console, setTimeout, clearTimeout});
const root = path.resolve(__dirname, '..');
vm.runInContext(fs.readFileSync(path.join(root,'js/chess.js'),'utf8'),context);
let src = fs.readFileSync(path.join(root,'js/engine.js'),'utf8');
const original = 'return { chooseMove, bestMove, cancelPending, mateMoves, LEVELS };';
assert.ok(src.includes(original));
src = src.replace(original, 'return { chooseMove, bestMove, cancelPending, mateMoves, LEVELS, _test:{searchDepth,chooseFromPool,queenThreat,rootRisk,pawnChases,pawnScore,rookScore,intuitiveBonus,selectCandidate,quiesce,search,analyzeRoot,repetitionKey,sideEval,findImmediateMate,findForcedMateInTwo,sparseMatingEndgame,materialBalance,hangingMaterialLoss,safeCandidatePool,basicMatingEndgame} };');
vm.runInContext(src,context);
const {Chess,Engine} = vm.runInContext('({Chess,Engine})',context);
const {quiesce,search,repetitionKey,sideEval,analyzeRoot} = Engine._test;
const config = game => ({rep:new Map([[repetitionKey(game),1]]),nodes:0,history:{},killers:[],tt:new Map(),useQuiesce:true,ply:0});
function q(fen) {const g=new Chess(fen),c=config(g);const s=quiesce(g,-1000000,1000000,Infinity,c,0);return {s,g,c};}
// Checkmate at the quiescence frontier must not be mistaken for material evaluation.
const checkmate = q('7k/6Q1/5K2/8/8/8/8/8 b - - 0 1');
assert.equal(checkmate.g.in_checkmate(),true);
assert.ok(checkmate.s < -90000, 'checkmated leaf score must be decisive');
// Being in check forbids stand pat; every quiet evasion must be searched.
const evasions=q('7k/8/5K2/8/8/8/8/7R b - - 0 1');
assert.equal(evasions.g.in_check(),true);
assert.ok(evasions.g.fast_moves().some(m=>!m.captured));
assert.ok(evasions.c.nodes > 1,'expected quiescence to search quiet evasions');
// Stalemate has value zero even when the static material score is enormous.
const stalemate=q('7k/5K2/6Q1/8/8/8/8/8 b - - 0 1');
assert.equal(stalemate.g.in_stalemate(),true);
assert.equal(stalemate.s,0);
// Repetition is based on the board/turn/castling/en-passant, not move clocks.
const repeated=new Chess('8/8/8/8/8/7k/8/K7 w - - 12 35');
const repeatedCtx=config(repeated);repeatedCtx.rep.set(repetitionKey(repeated),2);
assert.equal(search(repeated,2,-100000,100000,1,Infinity,repeatedCtx),0);
assert.equal(repeatedCtx.rep.get(repetitionKey(repeated)),2,'repetition bookkeeping survives return');
// Replay the finish of a Lv7 vs Lv8 game. Ke3 conceded a third
// occurrence despite the extra bishop. Preserve a draw when behind, too.
function replay(fen, line) {
  const game = new Chess(fen);
  for (const san of line.split(' ')) assert.ok(game.move(san),san);
  assert.ok(!game.game_over());
  return game;
}
const ahead = replay('8/3R3p/6k1/2B1p3/p3P3/2r5/4KP1P/8 w - - 0 48',
  'Bd6 Rc4 Ke3 Rc3+ Kd2 Rc4 Ke3 Rc3+ Kd2 Rc4');
const behind = replay('7k/8/8/8/8/8/3R4/K7 w - - 0 1',
  'Kb1 Kg8 Ka1 Kh8 Kb1 Kg8 Ka1');
for (const budget of [-1,Infinity]) {
  const choices = g => analyzeRoot(g.fen(),2,budget,true,100,true,g.prior_positions());
  const wins = choices(ahead);
  assert.ok(wins[0].score > 0);
  assert.ok(wins.every(r=>r.move.from!=='d2' || r.move.to!=='e3'));
  const saves = choices(behind);
  assert.equal(saves.length,1);
  assert.ok(saves[0].score === 0);
  assert.ok(behind.search_child(saves[0].move).repetition_key()===behind.prior_positions()[0]);
}
assert.ok(ahead.move('Ke3') && ahead.in_threefold_repetition());
assert.ok(behind.move('Kh8') && behind.in_threefold_repetition());
// Do not spuriously draw checkmate at the fifty-move threshold.
const mate100=new Chess('7k/6Q1/5K2/8/8/8/8/8 b - - 100 70');
assert.ok(search(mate100,2,-1000000,1000000,1,Infinity,config(mate100)) < -90000);
// The root search must always return legal moves with finite scores.
const initial=new Chess();const results=analyzeRoot(initial.fen(),1,200,true,0);
assert.equal(results.length,20);
for(const result of results){assert.ok(Number.isFinite(result.score));assert.ok(initial.move(result.move));initial.undo();}
// A past-due deadline must never trigger unbounded 'first move' searching.
const fallback=analyzeRoot(initial.fen(),6,-1000,true,0);
assert.equal(fallback.length,20);
for(const r of fallback){assert.ok(Number.isFinite(r.score));assert.ok(initial.move(r.move));initial.undo();}
// Strength dials advance search budgets and decrease random noise monotonically;
// this does NOT claim a strictly monotonic practical Elo.
for(let level=2;level<=10;level++){
 const prev=Engine.LEVELS[level-1], cur=Engine.LEVELS[level];
 assert.ok(cur.depth>=prev.depth && cur.timeMs>=prev.timeMs, 'search budget regressed at '+level);
 assert.ok(cur.margin<=prev.margin && cur.noise<=prev.noise && cur.blunder<=prev.blunder, 'strength noise regressed at '+level);
}

// Lv2 reads a reply in tactical positions, while Lv3 always does.
const {searchDepth} = Engine._test;
assert.equal(searchDepth(initial,Engine.LEVELS[2]),1);
assert.equal(searchDepth(initial,Engine.LEVELS[3]),2);
assert.equal(searchDepth(evasions.g,Engine.LEVELS[2]),2);
const contactBoard = replay(initial.fen(),'e4 d5');
assert.equal(searchDepth(contactBoard,Engine.LEVELS[2]),2);
assert.equal(searchDepth(contactBoard,Engine.LEVELS[1]),1);
assert.equal(searchDepth(initial,Engine.LEVELS[4]),2);
assert.equal(searchDepth(contactBoard,Engine.LEVELS[3]),2);
assert.equal(searchDepth(contactBoard,Engine.LEVELS[4]),3);
assert.equal(searchDepth(evasions.g,Engine.LEVELS[4]),3);
assert.equal(searchDepth(new Chess('7k/P7/8/8/8/8/8/7K w - - 0 1'),Engine.LEVELS[4]),3);
assert.equal(searchDepth(initial,Engine.LEVELS[5]),3);
// Favor the second candidate with a fixed random sequence. Lv4 keeps
// that variety in quiet play but narrows the pool when a capture exists.
function pickKnight(game,level,gap) {
  const fen = game.fen();
  const pool = ['Nf3','Nc3'].map((san,i)=>{
    const move = game.move(san);
    assert.ok(move);
    game.undo();
    return {move,score:-i*gap};
  });
  const math = vm.runInContext('Math',context);
  const saved = math.random;
  const sequence = [0.9,0,0.99];
  try {
    math.random = () => sequence.shift();
    const pick = Engine._test.chooseFromPool(game,pool,Engine.LEVELS[level],false);
    assert.equal(game.fen(),fen);
    return pick.move.san;
  } finally { math.random = saved; }
}
assert.equal(pickKnight(initial,4,25),'Nc3');
assert.equal(pickKnight(contactBoard,3,25),'Nc3');
assert.equal(pickKnight(contactBoard,4,25),'Nf3');
assert.equal(pickKnight(contactBoard,4,20),'Nc3');
// A reduced root probe at depth three overlooked the quiet knight move
// in the Sicilian test game. Compare to an unreduced full search.
const sicilianFen = '2r1r1k1/1p1bbpp1/pq1p1n1p/8/3NP3/2N1B1QP/PP3PP1/1R1R2K1 b - - 1 21';
const exact = analyzeRoot(sicilianFen,3,Infinity,true,0,true)[0];
const probed = analyzeRoot(sicilianFen,3,Infinity,true,0,true,[],5,true)[0];
assert.equal(probed.score,exact.score);
assert.equal(new Chess(sicilianFen).move(probed.move).san,'Nh5');
// Lv4 must not voluntarily skip checkmate, even when no search pass can finish
// and the normal strength configuration would choose a random near-best move.
const mateFen = '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1';
const matePosition = new Chess(mateFen);
const mate = Engine._test.findImmediateMate(matePosition);
assert.ok(mate, 'immediate mate must be recognized');
assert.equal(matePosition.move(mate).san, 'Re8#');
matePosition.undo();
const aborted = analyzeRoot(mateFen, 6, -1000, true, 0);
assert.ok(aborted.length>0);
const fallbackMate = matePosition.move(aborted[0].move);
assert.ok(fallbackMate && matePosition.in_checkmate(),
  'even the time-expired static root must rank mate first');
matePosition.undo();

// Force mate in two in a sparse rook endgame. A non-checking king move
// prepares the mate; a checks-only detector would fail this test.
const mateTwoFen = '7k/8/5K2/8/8/8/8/R7 w - - 0 1';
const sparse = new Chess(mateTwoFen);
assert.equal(Engine._test.sparseMatingEndgame(sparse), true);
assert.equal(Engine._test.findImmediateMate(sparse), null);
const mateTwo = Engine._test.findForcedMateInTwo(sparse, Date.now() + 10000);
assert.ok(mateTwo, 'forced mate in two should be found in sparse rook ending');
sparse.move(mateTwo);
assert.ok(!sparse.game_over(), 'the first move must not stalemate');
for (const reply of sparse.fast_moves()) {
  sparse.move(reply);
  assert.ok(Engine._test.findImmediateMate(sparse), 'every defence must allow mate in one');
  sparse.undo();
}
sparse.undo();
assert.equal(sparse.fen(), mateTwoFen, 'tactical preflight must restore the position');

// Every level has access to the same basic opening knowledge.
for(let level=1;level<=10;level++)assert.equal(Engine.LEVELS[level].book,true);

// Stalemate is a draw, not a high material score when search times out.
const nearStalemateFen='8/8/8/8/Q7/K7/8/k7 w - - 0 1';
const nearStalemate=new Chess(nearStalemateFen);
const staleMove=nearStalemate.fast_moves().find(m=>m.from==='a4'&&m.to==='b5');
assert.ok(staleMove);
const failSafe=analyzeRoot(nearStalemateFen,5,-1000,true,0);
const staleScore=failSafe.find(r=>r.move.from==='a4'&&r.move.to==='b5').score;
assert.equal(staleScore,0, 'root fallback must value stalemate as a draw');
nearStalemate.move(failSafe[0].move);
assert.ok(nearStalemate.in_checkmate(),'available checkmate must outrank stalemate');
assert.equal(Engine._test.basicMatingEndgame(new Chess(nearStalemateFen)),true);
assert.equal(Engine._test.basicMatingEndgame(new Chess()),false);

// Regression: a queen move onto the rook's open file hangs the queen.
const hanger = new Chess('4k3/8/8/3r4/8/8/4Q3/6K1 w - - 0 1');
const hanging = hanger.fast_moves().find(m=>m.from==='e2'&&m.to==='d2');
const safe = hanger.fast_moves().find(m=>m.from==='e2'&&m.to==='g4');
assert.ok(hanging&&safe);
const scoreBefore=Engine._test.materialBalance(hanger,hanger.turn());
assert.ok(Engine._test.hangingMaterialLoss(hanger,hanging,scoreBefore,hanger.turn())>=800,
 'must see the opponent taking a hanging queen');
const filtered=Engine._test.safeCandidatePool(hanger,[
 {move:hanging,score:100},{move:safe,score:80}],90);
assert.ok(filtered.length===1&&filtered[0].move===safe,
 'prefer a safe human-like move over a gratuitous queen drop');
assert.equal(hanger.fen(),'4k3/8/8/3r4/8/8/4Q3/6K1 w - - 0 1',
 'safety evaluation must restore the board and clocks');

// A defended-queen exchange is a fair trade, not a forbidden sacrifice.
const trade=new Chess('3k4/4q3/8/8/8/8/4Q3/6K1 w - - 0 1');
const take=trade.fast_moves().find(m=>m.from==='e2'&&m.to==='e7');
assert.ok(take);
assert.ok(Engine._test.hangingMaterialLoss(trade,take,
 Engine._test.materialBalance(trade,trade.turn()),trade.turn())<250,
 'an equal queen exchange must not be rejected as a blunder');

// Forced mates outrank material constraints: winning sacrifices are legal.
const winning=Engine._test.safeCandidatePool(hanger,
 [{move:hanging,score:99998},{move:safe,score:0}],90);
assert.equal(winning[0].move,hanging,'proven mating score cannot be overridden');

// Check the gate is bounded: all candidates are actual legal move objects.
for(let i=0;i<10;i++){
 const g=new Chess();
 const legal=g.fast_moves(), results=legal.map((move,index)=>({move,score:100-index}));
 Engine._test.safeCandidatePool(g,results,200);
 assert.equal(g.fen(),new Chess().fen(),'repeated tactical checks must not mutate the game');
}

// Exercise the publicly exposed asynchronous selector repeatedly, including
// low clock settings where ordinary iterative deepening cannot complete.
// Keep the full-window diagnostic search as an oracle for the narrower
// production window. All candidates in range must retain exact scores.
for (const fen of [initial.fen(), '4k3/2p5/8/3pP3/8/2N5/8/4K3 w - d6 0 12']) {
  const all = analyzeRoot(fen,2,Infinity,true,0);
  for (const margin of [0,45,120]) {
    const selected = analyzeRoot(fen,2,Infinity,true,margin,true);
    const candidates = rows => Array.from(rows.filter(r=>r.score>=rows[0].score-margin),
      r=>r.move.from+r.move.to+':'+r.score).sort();
    assert.deepEqual(candidates(selected),candidates(all),'root pruning changed playable moves');
  }
}

const {pawnScore,rookScore,intuitiveBonus,selectCandidate} = Engine._test;
const empty = Array(8).fill(0);
const pawns = [...empty];
pawns[0] = 1 << 2;
const isolated = pawnScore(pawns,empty,0,2,true,true);
const enemy = [...empty];
enemy[1] = 1 << 1;
assert.ok(isolated > pawnScore(pawns,enemy,0,2,true,true),'advanced passer');
assert.equal(isolated,pawnScore([32,...empty.slice(1)],empty,0,5,false,true),'symmetric files');
pawns[1] = 1 << 3;
assert.ok(pawnScore(pawns,empty,0,2,true,true)>isolated,'protected passer');
pawns[0] |= 1 << 4;
assert.ok(pawnScore(pawns,empty,0,4,true,true)<0,'doubled rear pawn');
assert.ok(rookScore(empty,empty,1)>rookScore(empty,enemy,1));
assert.ok(rookScore(empty,enemy,1)>rookScore(pawns,enemy,1));
const develop = {piece:'n',color:'w',from:'g1',to:'f3'};
const wander = {piece:'n',color:'w',from:'f3',to:'g5'};
assert.ok(intuitiveBonus(develop,true)>intuitiveBonus(wander,true));
assert.equal(intuitiveBonus(wander,false),0);
const choices = [{move:wander,score:20},{move:develop,score:10}];
assert.equal(selectCandidate(choices,Engine.LEVELS[10],true),choices[0]);

// The black c-pawn can chase a bishop with a double push. A blocked
// pawn on the same file must never be used as a speculative reply.
const chase = new Chess('6k1/2p5/8/8/3B4/8/8/6K1 b - - 0 1');
const blocked = new Chess('6k1/2p5/2n5/8/3B4/8/8/6K1 b - - 0 1');
assert.deepEqual(Array.from(Engine._test.pawnChases(chase,'d4'),m=>m.to),['c5']);
assert.equal(Engine._test.pawnChases(blocked,'d4').length,0);
const chaseFen = chase.fen();
const chaseCtx = config(chase);
quiesce(chase,-1000000,1000000,Infinity,chaseCtx,1,{captured:'p',piece:'b',to:'d4'});
assert.ok(chaseCtx.nodes > 2,'the chased bishop gets quiet retreats');
assert.equal(chase.fen(),chaseFen);
assert.equal(chaseCtx.rep.size,1);

// A tempting neutral move must not invite Fool's Mate when a safe
// alternative scores within the beginner's selection margin.
const exposed = new Chess();
exposed.move('f3'); exposed.move('e5');
const fromG2 = exposed.fast_moves().find(m=>m.from==='g2' && m.to==='g4');
const fromE2 = exposed.fast_moves().find(m=>m.from==='e2' && m.to==='e4');
const before = exposed.fen();
const screened = Engine._test.safeCandidatePool(exposed,
  [{move:fromG2,score:40},{move:fromE2,score:20}],50);
assert.equal(screened.length,1);
assert.equal(screened[0].move,fromE2);
assert.equal(exposed.fen(),before);

// The bishop can take a pawn, but a rook can chase it while the knight
// is attacked twice and tied to the queen. Verify both colors.
for (const [fen,raid,defence] of [
  ['r2r2k1/ppp2pp1/4b1qp/2b1P3/3N4/P3B1P1/5PBP/R2Q2KR w - - 1 18','Bxb7','Qa4'],
  ['r2q2kr/5pbp/p3b1p1/3n4/2B1p3/4B1QP/PPP2PP1/R2R2K1 b - - 1 18','Bxb2','Qa5']
]) {
  const g = new Chess(fen);
  const capture = g.move(raid);
  const after = g.fen();
  assert.ok(Engine._test.rootRisk(g,capture)>100);
  assert.equal(g.fen(),after,'testing a chase must preserve the position');
  g.undo();
  const expired = analyzeRoot(fen,4,-1,true,0,true);
  assert.equal(expired[0].move.piece,'q','fallback must untie the queen from the knight');
  assert.ok(g.move(expired[0].move));
  g.undo();
  for (const prune of [true,false]) {
    const rows = analyzeRoot(fen,1,Infinity,true,0,prune);
    assert.equal(g.move(rows[0].move).san,defence);
    g.undo();
  }
}
const freePawn = new Chess('r3k3/1p6/8/8/8/8/6B1/6K1 w - - 0 1');
const profit = freePawn.move('Bxb7');
assert.equal(Engine._test.rootRisk(freePawn,profit),0,'a sound pawn capture has no blanket penalty');
freePawn.undo();
assert.equal(freePawn.move(analyzeRoot(freePawn.fen(),2,Infinity,true,0,true)[0].move).san,'Bxb7');

// The quiet knight check after the rook captures the queen ends the game.
const smother = new Chess('5r1k/6pp/7N/8/2Q5/8/8/K7 w - - 0 1');
const forced = analyzeRoot(smother.fen(),2,Infinity,true,0,true)[0];
assert.ok(forced.score>99000);
assert.equal(smother.move(forced.move).san,'Qg8+');
assert.ok(smother.move('Rxg8'));
assert.equal(smother.move(smother.quiet_checks().find(m=>m.to==='f7')).san,'Nf7#');

// At the nominal capture limit, finish a recapture on the same square.
const exchange = new Chess('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1');
const exchangeFen = exchange.fen();
const leaf = quiesce(exchange,-1000000,1000000,Infinity,config(exchange),4,
  {captured:'r',piece:'q',to:'d5'});
assert.ok(leaf>300,'a hanging queen is not safe at the horizon');
assert.equal(exchange.fen(),exchangeFen);

// Shallow searches must distinguish a mate threat with a second target
// from a threat that a single knight retreat can parry.
const evans = new Chess('r1bqk2r/pppp1ppp/2n5/b7/2BNn3/2P5/P4PPP/RNBQ1RK1 w kq - 0 9');
const evansFen = evans.fen();
function threat(san) {
  const move = evans.move(san);
  const after = evans.fen();
  const bonus = Engine._test.queenThreat(evans,move);
  assert.equal(evans.fen(),after);
  evans.undo();
  return bonus;
}
assert.ok(threat('Qh5') > threat('Qf3'));
assert.equal(evans.fen(),evansFen);
for (const prune of [true,false]) {
  const rows = analyzeRoot(evansFen,1,Infinity,true,45,prune);
  assert.equal(evans.move(rows[0].move).san,'Qh5');
  evans.undo();
}

// Trading rooks on different squares is a legal defensive resource.
const defence = new Chess('r1b4R/ppp1k1p1/1bp4p/8/2B1Nn2/8/P4PPP/3R2K1 b - - 4 22');
const defenceFen = defence.fen();
const block = defence.move('Bg4');
assert.ok(defence.move('Rxa8'));
assert.ok(defence.move('Bxd1'));
for (let n=0;n<3;n++) defence.undo();
assert.equal(Engine._test.hangingMaterialLoss(defence,block,
  Engine._test.materialBalance(defence,'b'),'b'),0);
assert.equal(defence.fen(),defenceFen);

const french = new Chess('r3r1k1/1ppq1ppp/p1b1p3/3pP3/2PP4/P3Q2P/2PN1PPK/R4R2 w - - 3 18');
const active = analyzeRoot(french.fen(),1,Infinity,true,45,true);
assert.ok(['c5','cxd5'].includes(french.move(active[0].move).san));

const english = new Chess('r2q1rk1/ppp2ppp/3b4/3Nn3/4P1b1/6P1/PP1P1PBP/R1B1QR1K b - - 4 13');
const englishFen = english.fen();
const options = ['Nd3','Nf3'].map((san,i)=>{
  const move = english.move(san);
  english.undo();
  return {move,score:-42-5*i};
});
assert.equal(Engine._test.chooseFromPool(english,options,Engine.LEVELS[5],false),options[0]);
assert.equal(english.fen(),englishFen);

async function regression() {
  const saved = Engine.LEVELS[4].timeMs;
  try {
    Engine.LEVELS[4].timeMs = -1;
    for (let attempt = 0; attempt < 4; attempt++) {
      const selected = await new Promise(resolve => Engine.chooseMove(mateFen, 4, resolve));
      const g = new Chess(mateFen);
      assert.ok(g.move(selected), 'selector returned an illegal move');
      assert.ok(g.in_checkmate(), 'Lv4 must deliver mate regardless of random choice');
    }
    Engine.LEVELS[4].timeMs = saved;
    const m2Selected = await new Promise(resolve => Engine.chooseMove(mateTwoFen, 4, resolve));
    const g = new Chess(mateTwoFen);
    assert.ok(g.move(m2Selected), 'Lv4 mate-in-two choice must be legal');
    for (const reply of g.fast_moves()) {
      g.move(reply);
      assert.ok(Engine._test.findImmediateMate(g), 'Lv4 should convert a sparse mate-in-two within budget');
      g.undo();
    }
  } finally { Engine.LEVELS[4].timeMs = saved; }
  console.log('PASS: check evasions, draws, root scoring, Lv4 immediate mate and bounded mate-in-two');
}
regression().catch(error => { console.error(error); process.exitCode = 1; });
