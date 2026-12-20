// Keep analysis on a disposable board. The live position and undo stack are untouched.
const PuzzleCoach = (() => {
  const targets = {
    'bishop-double-attack':'e7 h4', 'knight-queen-fork':'h8 d8', 'fork-pinned-pawn':'g8 d7',
    'pawn-fork':'d6 f6', 'fork-remove-guard':'f7 b5', 'fork-knight-rooks':'d4 h4',
    'fork-rook-minors':'d7 d1', 'fork-queen-minors':'e7 e1', 'fork-pawn-major':'c6 e6',
    'fork-bishop-minors':'d8 h8', 'absolute-pin':'e7 e8', 'relative-pin':'d5 c6',
    'pin-queen-king':'g7 g8', 'pin-bishop-knight':'f5 g6', 'pin-queen-knight':'c7 c8',
    'pin-bishop-relative':'e7 d8', 'pin-rook-relative':'f5 f8', 'pin-stop-mate':'c6 b7',
    'rook-skewer':'c7 c8', 'skewer-bishop-king':'e6 g8', 'skewer-king-support':'f5 h5',
    'defender-bishop':'e6 d8', 'defender-pawn':'f5 e4', 'defender-bishop-2':'g4 d7',
    'discovered-attack':'e1 e8', 'discovery-knight-queen':'e1 e8', 'discovery-pawn-bishop':'b2 g7',
    'double-check':'e1 e8', 'doublecheck-knight':'d1 d8', 'knight-underpromotion':'e7 a7',
    'promotion-knight-majors':'e7 f6', 'promotion':'a8', 'promotion-capture-check':'a8',
    'rook-underpromotion':'c8', 'castling-kingside':'e1 h1', 'en-passant':'e5 d5',
    'rook-capture-check':'h8', 'bishop-sacrifice-check':'h7'
  };
  function analyze(p, fen, remaining, attempt) {
    const board = new Chess(fen);
    const move = board.move(attempt);
    if (!move) return null;
    const result = { move:move.san, squares:[move.to] };
    if (board.in_draw()) return {...result, key:board.in_stalemate() ? 'stalemate' : 'draw'};
    if (p.objective === 'tactic') {
      const squares = targets[p.id.slice(7)]?.split(' ') || [move.to];
      let key = p.theme;
      if (key === 'stalemate') key = 'avoid';
      if (key === 'promotion') key = squares.length === 2 ? 'promoteFork' : 'promoteQueen';
      if (key === 'discovery' && p.id !== 'tactic-discovery-pawn-bishop') key = 'uncoverCheck';
      return {...result, squares, key, a:squares[0], b:squares[1]};
    }
    if (remaining === 1 && !board.in_check()) return {...result, key:'noCheck'};
    const san = PUZZLE_REPLIES[fen + '|' + remaining]?.[move.from + move.to + (move.promotion || '')];
    const reply = remaining === 1 ? board.moves({verbose:true})[0] : san && board.move(san);
    if (!reply) return {...result, key:'limit'};
    return {...result, key:remaining === 1 ? 'escape' : 'defense',
      reply:reply.san, squares:[reply.from, reply.to], left:remaining - 1};
  }

  const storageKey = 'animalchess_review_v1';
  function restore(puzzles) {
    try {
      const ids = JSON.parse(localStorage.getItem(storageKey));
      const valid = new Set(puzzles.map(p => p.id));
      if (Array.isArray(ids)) return new Set(ids.filter(id => valid.has(id)));
    } catch (_) { /* Storage may be unavailable in private browsing. */ }
    return new Set();
  }
  function save(ids) {
    try { localStorage.setItem(storageKey, JSON.stringify([...ids])); }
    catch (_) { /* Keep the session usable without storage. */ }
  }
  return {analyze, restore, save};
})();
