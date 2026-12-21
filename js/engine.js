// Lightweight chess AI engine (alpha-beta search + iterative deepening). / シンプルなチェスAIエンジン（アルファベータ探索＋反復深化）。
// Provides strength levels 1–10, an opening book, endgame evaluation, hint search, and a mate solver for puzzles. / レベル1〜10、オープニングブック、終盤評価、ヒント探索、パズル用メイトソルバーを提供する。
const Engine = (() => {
  const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  const MATE = 100000;
  const INF = 1000000;
  const TIMEOUT = { timeout: true };

  // Piece-Square Tables, based on the "Simplified Evaluation Function". / "Simplified Evaluation Function"由来の駒位置テーブル。
  // The first row is rank 8 (a8..h8); White uses it directly and Black uses a mirrored view. / 先頭行は8段目（a8..h8）。白はそのまま、黒は反転して参照する。
  const PST = {
    p: [
       0,  0,  0,  0,  0,  0,  0,  0,
      50, 50, 50, 50, 50, 50, 50, 50,
      10, 10, 20, 30, 30, 20, 10, 10,
       5,  5, 10, 25, 25, 10,  5,  5,
       0,  0,  0, 20, 20,  0,  0,  0,
       5, -5,-10,  0,  0,-10, -5,  5,
       5, 10, 10,-20,-20, 10, 10,  5,
       0,  0,  0,  0,  0,  0,  0,  0,
    ],
    n: [
      -50,-40,-30,-30,-30,-30,-40,-50,
      -40,-20,  0,  0,  0,  0,-20,-40,
      -30,  0, 10, 15, 15, 10,  0,-30,
      -30,  5, 15, 20, 20, 15,  5,-30,
      -30,  0, 15, 20, 20, 15,  0,-30,
      -30,  5, 10, 15, 15, 10,  5,-30,
      -40,-20,  0,  5,  5,  0,-20,-40,
      -50,-40,-30,-30,-30,-30,-40,-50,
    ],
    b: [
      -20,-10,-10,-10,-10,-10,-10,-20,
      -10,  0,  0,  0,  0,  0,  0,-10,
      -10,  0,  5, 10, 10,  5,  0,-10,
      -10,  5,  5, 10, 10,  5,  5,-10,
      -10,  0, 10, 10, 10, 10,  0,-10,
      -10, 10, 10, 10, 10, 10, 10,-10,
      -10,  5,  0,  0,  0,  0,  5,-10,
      -20,-10,-10,-10,-10,-10,-10,-20,
    ],
    r: [
       0,  0,  0,  0,  0,  0,  0,  0,
       5, 10, 10, 10, 10, 10, 10,  5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
       0,  0,  0,  5,  5,  0,  0,  0,
    ],
    q: [
      -20,-10,-10, -5, -5,-10,-10,-20,
      -10,  0,  0,  0,  0,  0,  0,-10,
      -10,  0,  5,  5,  5,  5,  0,-10,
       -5,  0,  5,  5,  5,  5,  0, -5,
        0,  0,  5,  5,  5,  5,  0, -5,
      -10,  5,  5,  5,  5,  5,  0,-10,
      -10,  0,  5,  0,  0,  0,  0,-10,
      -20,-10,-10, -5, -5,-10,-10,-20,
    ],
    k: [
      -30,-40,-40,-50,-50,-40,-40,-30,
      -30,-40,-40,-50,-50,-40,-40,-30,
      -30,-40,-40,-50,-50,-40,-40,-30,
      -30,-40,-40,-50,-50,-40,-40,-30,
      -20,-30,-30,-40,-40,-30,-30,-20,
      -10,-20,-20,-20,-20,-20,-20,-10,
       20, 20,  0,  0,  0,  0, 20, 20,
       20, 30, 10,  0,  0, 10, 30, 20,
    ],
    // Endgame king table: the king should move toward the center when few pieces remain. / 終盤用キングテーブル。駒が少ないときはキングを中央へ出す。
    kEnd: [
      -50,-40,-30,-20,-20,-30,-40,-50,
      -30,-20,-10,  0,  0,-10,-20,-30,
      -30,-10, 20, 30, 30, 20,-10,-30,
      -30,-10, 30, 40, 40, 30,-10,-30,
      -30,-10, 30, 40, 40, 30,-10,-30,
      -30,-10, 20, 30, 30, 20,-10,-30,
      -30,-30,  0,  0,  0,  0,-30,-30,
      -50,-30,-30,-30,-30,-30,-30,-50,
    ],
  };

  // Middlegame king safety: missing pawn cover or a king in the center is dangerous. / 中盤のキングの安全性。ポーンの盾が欠けたり中央にいるキングは危険。
  // Return danger (larger means more dangerous) to discourage reckless attacks with an exposed king. / 危険度（大きいほど危険）を返し、露出したキングでの無謀な攻めを抑える。
  function kingDanger(board, kr, kc, color) {
    const dir = color === 'w' ? -1 : 1; // Forward direction: White moves toward lower rows. / 前方向。白は上（行が減る）。
    let danger = 0;
    for (let dc = -1; dc <= 1; dc++) {
      const c = kc + dc;
      if (c < 0 || c > 7) { danger += 8; continue; } // No pawn shield can be built on the board edge. / 盤端では盾を作れない。
      let shield = false;
      for (let step = 1; step <= 2; step++) {
        const r = kr + dir * step;
        if (r < 0 || r > 7) break;
        const pc = board[r][c];
        if (pc && pc.type === 'p' && pc.color === color) { shield = true; break; }
      }
      if (!shield) danger += 16; // No shield pawn on this file. / この列に盾ポーンがない。
    }
    if (kc >= 2 && kc <= 5) danger += 14; // A king staying in the center is dangerous. / 中央に留まるキングは危険。
    return danger;
  }

  // File masks use bit 0 for rank 8. The same masks describe both the
  // pawn structure and the files available to rooks.
  const passedBonus = [0, 0, 6, 12, 22, 40, 72, 0];
  function pawnScore(files, enemy, file, rank, white, endgame) {
    const adjacent = (files[file-1] || 0) | (files[file+1] || 0);
    const ahead = white ? (1 << rank)-1 : 255 ^ ((2 << rank)-1);
    const opposition = enemy[file] | enemy[file-1] | enemy[file+1];
    let value = adjacent ? 0 : -12;
    if (files[file] & ahead) value -= 14;
    else if (!(opposition & ahead)) {
      const bonus = passedBonus[white ? 7-rank : rank];
      value += endgame ? bonus : bonus >> 1;
    }
    if (adjacent & (1 << (rank + (white ? 1 : -1)))) value += 6;
    return value;
  }

  function rookScore(files, enemy, file) {
    return files[file] ? 0 : enemy[file] ? 10 : 20;
  }

  // Evaluation from White's perspective, in centipawns. / 白から見た評価値（センチポーン）。
  function evaluate(game) {
    const board = game.board();
    let score = 0;
    let material = 0;
    let wMat = 0, bMat = 0;
    const pawns = {w:[0,0,0,0,0,0,0,0], b:[0,0,0,0,0,0,0,0]};
    const bishops = {w:0, b:0};
    const kings = { w: null, b: null };
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const pc = board[r][c];
        if (!pc) continue;
        if (pc.type === 'k') { kings[pc.color] = [r, c]; continue; }
        if (pc.type === 'p') pawns[pc.color][c] |= 1 << r;
        if (pc.type === 'b') bishops[pc.color] |= 1 << ((r+c)&1);
        material += VAL[pc.type];
        if (pc.color === 'w') wMat += VAL[pc.type]; else bMat += VAL[pc.type];
      }
    }
    score += (bishops.w === 3 ? 30 : 0) - (bishops.b === 3 ? 30 : 0);
    const endgame = material < 2600; // Treat queen plus a few rooks or less as an endgame. / クイーン＋ルーク数枚以下なら終盤扱い。
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const pc = board[r][c];
        if (!pc) continue;
        const idx = pc.color === 'w' ? r * 8 + c : (7 - r) * 8 + c;
        const table = pc.type === 'k' && endgame ? PST.kEnd : PST[pc.type];
        let v = VAL[pc.type] + table[idx];
        const white = pc.color === 'w';
        const enemy = white ? 'b' : 'w';
        if (pc.type === 'p') v += pawnScore(pawns[pc.color],pawns[enemy],c,r,white,endgame);
        if (pc.type === 'r') v += rookScore(pawns[pc.color],pawns[enemy],c);
        // Reward bringing the remaining minor pieces into play. No move
        // history is needed, so transpositions still have identical scores.
        if (material >= 6600 && r === (white ? 7 : 0) &&
            ((pc.type === 'n' && (c === 1 || c === 6)) ||
             (pc.type === 'b' && (c === 2 || c === 5)))) v -= 16;
        score += pc.color === 'w' ? v : -v;
        // A valuable piece (N/B/R/Q) attacked by an enemy pawn is dangerous. Penalize it statically to avoid blunders that search may miss, such as a queen being chased and trapped. / 高価な駒が敵ポーンに狙われる位置を静的に減点し、探索で見落としやすいクイーンの追い込みなどを防ぐ。
        if (pc.type === 'n' || pc.type === 'b' || pc.type === 'r' || pc.type === 'q') {
          const pr = pc.color === 'w' ? r - 1 : r + 1; // Rank from which the enemy pawn could capture. / 敵ポーンが取ってくる段。
          if (pr >= 0 && pr <= 7) {
            const foe = pc.color === 'w' ? 'b' : 'w';
            let attacked = false;
            for (const dc of [-1, 1]) {
              const cc = c + dc;
              if (cc < 0 || cc > 7) continue;
              const q = board[pr][cc];
              if (q && q.type === 'p' && q.color === foe) { attacked = true; break; }
            }
            if (attacked) {
              const pen = pc.type === 'q' ? 70 : pc.type === 'r' ? 40 : 22;
              score += pc.color === 'w' ? -pen : pen;
            }
          }
        }
      }
    }
    // Endgame knowledge: when far ahead, drive the enemy king to a corner and bring your own king closer to make mate easier. / 終盤の寄せ。大きく駒得した側は相手キングを隅へ追い、自分のキングを近づけると詰ませやすい。
    if (endgame && kings.w && kings.b && Math.abs(wMat - bMat) >= 400) {
      const winner = wMat > bMat ? 'w' : 'b';
      const lk = winner === 'w' ? kings.b : kings.w;   // Losing side's king. / 負けている側のキング。
      const wk = winner === 'w' ? kings.w : kings.b;   // Winning side's king. / 勝っている側のキング。
      const cmd = Math.min(Math.abs(lk[0] - 3), Math.abs(lk[0] - 4)) +
                  Math.min(Math.abs(lk[1] - 3), Math.abs(lk[1] - 4)); // Distance from center (0 center to 6 corner). / 中央からの距離（0が中央、6が隅）。
      const md = Math.abs(wk[0] - lk[0]) + Math.abs(wk[1] - lk[1]);   // Distance between the kings. / 両キング間の距離。
      // Stronger direction when the opponent has a bare king: a weak
      // level may overlook deep mates but should still know the technique.
      const bareKing = (winner === 'w' ? bMat : wMat) === 0;
      const bonus = (bareKing ? 13 : 8) * cmd +
                    (bareKing ? 6 : 3) * (14 - md);
      score += winner === 'w' ? bonus : -bonus;
    }
    // Apply king safety in the middlegame to avoid reckless attacks with an exposed king. / 中盤はキングの安全性を評価し、露出したキングでの無謀な攻めを避ける。
    if (!endgame && kings.w && kings.b) {
      score -= kingDanger(board, kings.w[0], kings.w[1], 'w');
      score += kingDanger(board, kings.b[0], kings.b[1], 'b');
    }
    return score;
  }

  function sideEval(game) {
    return game.turn() === 'w' ? evaluate(game) : -evaluate(game);
  }

  const EXACT = 0, LOWER = 1, UPPER = 2;
  function sameMove(a, b) {
    return !!a && !!b && a.from === b.from && a.to === b.to && a.promotion === b.promotion;
  }

  // Move ordering: transposition-table move → capture (MVV-LVA) → promotion → killer move → history heuristic. / 手の並べ替え。
  // Searching good moves first improves pruning and makes the engine stronger at the same time limit. / 良い手を先に読むほど枝刈りが効き、同じ時間で深く読める。
  function orderMoves(moves, ttMove, killers, history) {
    for (const m of moves) {
      let s;
      if (sameMove(m, ttMove)) s = 2e7;
      else if (m.captured) s = 1e6 + 10 * VAL[m.captured] - VAL[m.piece] + (m.promotion ? VAL[m.promotion] : 0);
      else if (m.promotion) s = 9e5 + VAL[m.promotion];
      else if (killers && sameMove(m, killers[0])) s = 8e5 + 1;
      else if (killers && sameMove(m, killers[1])) s = 8e5;
      else s = history[m.from + m.to] || 0;
      m._score = s;
    }
    moves.sort((a, b) => b._score - a._score);
    return moves;
  }

  // Repetition is path-dependent, unlike an ordinary transposition score.
  // Keep the piece placement, turn, castling and en-passant fields, but not clocks.
  function repetitionKey(game) { return game.repetition_key(); }
  function halfmoveDraw(game) { return game.halfmove_clock() >= 100; }
  function pushRepetition(game, ctx) {
    const key = repetitionKey(game);
    ctx.rep.set(key, (ctx.rep.get(key) || 0) + 1);
    return key;
  }
  function popRepetition(key, ctx) {
    const n = ctx.rep.get(key);
    if (n <= 1) ctx.rep.delete(key); else ctx.rep.set(key, n - 1);
  }

  // Quiescence: standing pat is forbidden while the side to move is in check.
  // Search *all* legal evasions, including quiet king moves and interpositions.
  // At the extension limit still examine one legal evasion, never evaluate a
  // checkmated position as an ordinary static position.
  const QMAX = 4, QCHECKMAX = 8;
  // After a capture, a pawn can chase the capturing piece before
  // the next capture. Consider only pushes attacking that square and
  // allow a full reply (including quiet retreats) once per line.
  function pawnChases(game, square) {
    const step = game.turn() === 'w' ? 1 : -1;
    const targetRank = Number(square[1])-step;
    return game.fast_moves().filter(m => m.piece === 'p' && !m.captured && !m.promotion &&
      Number(m.to[1]) === targetRank && Math.abs(m.to.charCodeAt(0)-square.charCodeAt(0)) === 1);
  }

  function quiesce(game, alpha, beta, deadline, ctx, qply, last = null, escape = false) {
    if ((ctx.nodes++ & 127) === 0 && Date.now() > deadline) throw TIMEOUT;
    if ((ctx.rep.get(repetitionKey(game)) || 0) >= 3) return 0;
    const inCheck = game.in_check();
    const forced = inCheck || escape;
    const stand = forced ? -INF : sideEval(game);
    if (game.insufficient_material()) return 0;
    const clockDraw = halfmoveDraw(game);
    if (!inCheck && clockDraw) return 0;
    if (!game.has_moves()) return inCheck ? -MATE + ctx.ply + qply : 0;
    // Do not freeze the board halfway through a chain of recaptures.
    // Only continue on the exchange square, with a hard ceiling.
    const exchange = !forced && qply >= QMAX;
    if (exchange && (qply >= QCHECKMAX || !last || !last.captured)) return stand;
    if (!forced) {
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
    }
    if (clockDraw) return 0; // No mating move overrides the 50-move claim.
    let moves = game.fast_moves(!forced);
    if (exchange) moves = moves.filter(m => m.to === last.to && m.captured);
    // At the horizon a capture may invite a non-capturing check, including
    // a fork or a discovered check. Search one such layer with all replies.
    if (!forced && qply === 0 && last && last.captured && last.piece !== 'p')
      moves.push(...game.quiet_checks());
    if (inCheck && qply >= QCHECKMAX) {
      // Bound extraordinary checking sequences, but require a legal escape.
      let best = -INF;
      for (const m of moves) {
        const s = -sideEval(game.search_child(m));
        if (s > best) best = s;
      }
      return best;
    }
    orderMoves(moves, null, null, ctx.history);
    if (!forced && qply === 1 && last && last.captured && last.piece !== 'p' && last.piece !== 'k')
      moves.push(...pawnChases(game,last.to));
    let best = stand;
    for (const m of moves) {
      const chase = !forced && !m.captured && !m.promotion;
      if (!forced && !chase) {
        const gain = (m.captured ? VAL[m.captured] : 0) + (m.promotion ? VAL[m.promotion] : 0);
        if (stand + gain + 200 < alpha) continue;
      }
      const child = game.search_child(m);
      const key = pushRepetition(child, ctx);
      let score;
      try { score = -quiesce(child, -beta, -alpha, deadline, ctx, qply + 1, m, chase); }
      finally { popRepetition(key, ctx); }
      if (score > best) best = score;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }

  function search(game, depth, alpha, beta, ply, deadline, ctx, last = null) {
    if ((ctx.nodes++ & 127) === 0 && Date.now() > deadline) throw TIMEOUT;
    const repetition = pushRepetition(game, ctx);
    try {
      if (ctx.rep.get(repetition) >= 3) return 0;
      if (game.insufficient_material()) return 0;
      const alphaOrig = alpha, betaOrig = beta;
      const inCheck = game.in_check();
      const clockDraw = halfmoveDraw(game);
      // Move-generation precedes draw adjudication: checkmate wins even on move 100.
      if (clockDraw) {
        if (inCheck && game.fast_moves().length === 0) return -MATE + ply;
        return 0;
      }
      if (ply >= 60 || (depth <= 0 && ctx.useQuiesce)) {
        ctx.ply = ply;
        return ctx.useQuiesce ? quiesce(game, alpha, beta, deadline, ctx, 0, last) : sideEval(game);
      }
      // The same board can evaluate differently with a different repetition
      // history. Do not reuse transposition bounds on repeated paths.
      const key = repetition+' '+game.halfmove_clock();
      const entry = ctx.rep.get(repetition) === 1 ? ctx.tt.get(key) : null;
      let ttMove = null;
      if (entry) {
        ttMove = entry.move;
        if (entry.depth >= depth && Math.abs(entry.score) < MATE - 1000) {
          if (entry.flag === EXACT) return entry.score;
          if (entry.flag === LOWER && entry.score > alpha) alpha = entry.score;
          else if (entry.flag === UPPER && entry.score < beta) beta = entry.score;
          if (alpha >= beta) return entry.score;
        }
      }
      const moves = game.fast_moves();
      if (moves.length === 0) return inCheck ? -MATE + ply : 0;
      if (depth <= 0) {
        ctx.ply = ply;
        return ctx.useQuiesce ? quiesce(game, alpha, beta, deadline, ctx, 0, last) : sideEval(game);
      }
      const killers = ctx.killers[ply] || (ctx.killers[ply] = [null, null]);
      orderMoves(moves, ttMove, killers, ctx.history);
      let best = -INF, bestMv = null;
      for (let index=0; index<moves.length; index++) {
        const m = moves[index], child = game.search_child(m);
        const check = child.in_check();
        const next = depth - 1 + (check && depth > 1 && ply < 8 ? 1 : 0);
        let s;
        if (!index) s = -search(child, next, -beta, -alpha, ply+1, deadline, ctx, m);
        else {
          // Late quiet moves get a reduced probe only. A move improving
          // alpha must pass the original depth before it can cause a cutoff.
          const reduce = index >= ctx.reduceAfter && depth >= 3 && !inCheck && !check &&
            !m.captured && !m.promotion && m.flags === 'n' && !killers.some(k=>sameMove(k,m));
          s = -search(child, next-(reduce ? 1 : 0), -alpha-1, -alpha, ply+1, deadline, ctx, m);
          if (reduce && s > alpha)
            s = -search(child, next, -alpha-1, -alpha, ply+1, deadline, ctx, m);
          if (s > alpha && s < beta)
            s = -search(child, next, -beta, -alpha, ply+1, deadline, ctx, m);
        }
        if (s > best) { best = s; bestMv = m; }
        if (best > alpha) alpha = best;
        if (alpha >= beta) {
          if (!m.captured && !m.promotion) {
            if (!sameMove(m, killers[0])) {
              killers[1] = killers[0]; killers[0] = {from:m.from,to:m.to,promotion:m.promotion};
            }
            ctx.history[m.from + m.to] = (ctx.history[m.from + m.to] || 0) + depth * depth;
          }
          break;
        }
      }
      let flag = EXACT;
      if (best <= alphaOrig) flag = UPPER;
      else if (best >= betaOrig) flag = LOWER;
      const storeMv = bestMv ? {from:bestMv.from,to:bestMv.to,promotion:bestMv.promotion} : ttMove;
      if (ctx.rep.get(repetition) === 1 && ctx.tt.size < 250000)
        ctx.tt.set(key, {depth,score:best,flag,move:storeMv});
      return best;
    } finally { popRepetition(repetition, ctx); }
  }

  // Tactical wins must take precedence over strength-adjustment randomness.
  // In particular, do not rely on a completed iterative-deepening pass to
  // notice mate in one: under a tight clock, the root may use static fallback.
  function findImmediateMate(game, deadline = Infinity) {
    for (const move of game.fast_moves()) {
      if (Date.now() >= deadline) return null;
      game.move(move);
      let mate;
      try { mate = game.in_check() && game.fast_moves().length === 0; }
      finally { game.undo(); }
      if (mate) return move;
    }
    return null;
  }

  // A bounded extra check for *forced* mate in two in sparse, pawnless
  // endgames (e.g. K+R vs K). This includes quiet preparatory moves: only
  // considering checks would miss many fundamental mating patterns.
  // Check EVERY legal defence before accepting a candidate. On timeout,
  // abort without claiming a win; regular level-limited search still runs.
  function sparseMatingEndgame(game) {
    let others = 0;
    for (const row of game.board()) for (const piece of row) {
      if (!piece || piece.type === 'k') continue;
      if (piece.type === 'p' || ++others > 3) return false;
    }
    return others > 0;
  }
  function findForcedMateInTwo(game, deadline) {
    for (const first of game.fast_moves()) {
      if (Date.now() >= deadline) return null;
      game.move(first);
      let forced = true;
      try {
        if (game.game_over()) { forced = false; }
        else {
          const replies = game.fast_moves();
          if (replies.length === 0) forced = false;
          for (const reply of replies) {
            if (!forced || Date.now() >= deadline) { forced = false; break; }
            game.move(reply);
            try {
              if (game.game_over() || !findImmediateMate(game, deadline)) forced = false;
            } finally { game.undo(); }
          }
        }
      } finally { game.undo(); }
      if (forced) return first;
    }
    return null;
  }

  // A slider can tie a piece to a more valuable one behind it. Count
  // only legal captures, not attacks by pieces pinned to their own king.
  function pinPressure(game, captures) {
    let penalty = 0;
    for (const m of captures) {
      if (!'brq'.includes(m.piece) || !'nbr'.includes(m.captured)) continue;
      const file = m.to.charCodeAt(0), rank = Number(m.to[1]);
      const dx = Math.sign(file - m.from.charCodeAt(0));
      const dy = Math.sign(rank - Number(m.from[1]));
      for (let f=file+dx, r=rank+dy; f>=97 && f<=104 && r>=1 && r<=8; f+=dx,r+=dy) {
        const behind = game.get(String.fromCharCode(f)+r);
        if (!behind) continue;
        if (behind.color !== m.color && (behind.type === 'k' || VAL[behind.type] >= VAL[m.captured]+100)) {
          const second = captures.some(other => other.to === m.to && other.from !== m.from);
          penalty = Math.max(penalty, second ? 80 : 16);
        }
        break;
      }
    }
    return penalty;
  }

  // A doubled pawn under pawn attack cannot be defended by its file
  // partner. Account for this before a shallow search prefers a waiting move.
  function pawnPressure(game,captures) {
    for (const m of captures) {
      if (m.piece !== 'p' || m.captured !== 'p' || m.flags === 'e') continue;
      for (let rank=2; rank<=7; rank++) {
        const sq = m.to[0]+rank;
        if (sq === m.to) continue;
        const p = game.get(sq);
        if (p && p.type === 'p' && p.color !== m.color) return 36;
      }
    }
    return 0;
  }

  // A queen move threatening mate can force a reply even when the
  // current iteration cannot yet see the third ply. Hypothetically pass
  // the turn, clearing en passant, and verify the threat with legal moves.
  function queenThreat(game, move) {
    if (move.piece !== 'q' || move.captured || game.in_check() || game.in_draw()) return 0;
    const fields = game.fen().split(' ');
    fields[1] = move.color;
    fields[3] = '-';
    const probe = new Chess(fields.join(' '));
    const attacks = probe.fast_moves(true).filter(m => m.from === move.to);
    for (const take of attacks) {
      probe.move(take);
      const mate = probe.in_checkmate();
      probe.undo();
      if (!mate) continue;
      // A second target matters only when it cannot move away and
      // parry the mate at the same time (including a countercheck).
      for (const target of attacks) {
        if (target === take || VAL[target.captured] < VAL.n) continue;
        const escape = game.fast_moves().some(reply => {
          if (reply.from !== target.to) return false;
          game.move(reply);
          try {
            const played = game.move(take);
            if (!played) return true;
            try { return !game.in_checkmate(); }
            finally { game.undo(); }
          } finally { game.undo(); }
        });
        if (!escape) return game.is_attacked(target.to,game.turn()) ? 54 : 72;
      }
      return 24;
    }
    return 0;
  }

  // Discount a speculative pawn raid only if the opponent can gain
  // tempo against the undefended raider while another piece is under fire.
  function rootRisk(game, move) {
    if (game.in_check() || move.promotion || game.in_draw()) return 0;
    const captures = game.fast_moves(true);
    const pin = pinPressure(game,captures) + pawnPressure(game,captures);
    if (move.captured !== 'p' || !'nbrq'.includes(move.piece) ||
        !captures.some(m => m.to !== move.to && VAL[m.captured] >= VAL.n) ||
        game.is_attacked(move.to,move.color) || game.is_attacked(move.to,game.turn())) return pin;
    for (const reply of game.fast_moves()) {
      if (reply.captured || reply.promotion) continue;
      game.move(reply);
      try {
        if (game.is_attacked(move.to,reply.color) &&
            !game.fast_moves(true).some(m => m.to === reply.to && VAL[m.piece] <= VAL[reply.piece]))
          return pin + (pin >= 80 ? 150 : 65);
      } finally { game.undo(); }
    }
    return pin;
  }

  function adjustRisk(score,cost) {
    return Math.abs(score) >= MATE-1000 ? score : score-cost;
  }

  // Diagnostic callers get exact scores for every move. During play, a
  // reply refuting a candidate below the selection margin suffices. Never
  // return that bound as a score, and reconsider every move at each depth.
  function analyzeRoot(fen, maxDepth, timeMs, useQuiesce, margin, prune = false, prior = [], reduceAfter = Infinity, rootProbe = false) {
    const game = new Chess(fen);
    const rootMoves = game.fast_moves();
    if (!rootMoves.length || game.game_over()) return [];
    const deadline = Date.now() + timeMs;
    const rep = new Map();
    for (const key of prior) rep.set(key,(rep.get(key)||0)+1);
    const ctx = {tt:new Map(),killers:[],history:{},rep,nodes:0,useQuiesce,ply:0,reduceAfter};
    pushRepetition(game,ctx);
    const draws = new Set();
    // One-ply static fallback is always available. Never disable the deadline:
    // even a single quiescence tree can be extremely large in checking lines.
    const risk = new Map();
    let results = rootMoves.map(m=>{
      game.move(m);
      // A completed mate is a terminal win, not a positional evaluation.
      // This remains true even when no search iteration finishes in time.
      const score = game.in_checkmate() ? MATE - 1 :
        (sparseMatingEndgame(game) && game.in_stalemate()) ? 0 : -sideEval(game);
      const visits = rep.get(repetitionKey(game)) || 0;
      if (visits >= 2) draws.add(m);
      // Prefer a fresh continuation when comparable. A third occurrence
      // is an actual draw worth zero, even when the side is losing.
      const cost = visits >= 2 ? 0 : (visits ? 24 : 0) +
        (useQuiesce ? rootRisk(game,m) - queenThreat(game,m) : 0);
      risk.set(m,cost);
      game.undo();
      return {move:m,score:visits >= 2 ? 0 : adjustRisk(score,cost)};
    }).sort((a,b)=>b.score-a.score);
    // Preserve the order of earlier promising moves across iterations.
    // Filtered-out moves still get another chance at every depth.
    let previousOrder = rootMoves;
    let completedDepth = 0;
    for (let depth = 1; depth <= maxDepth; depth++) {
      const ordered = results.map(r=>r.move);
      const seen = new Set(ordered);
      for (const move of previousOrder) if (!seen.has(move)) ordered.push(move);
      if (rootProbe) previousOrder = ordered;
      let best = -INF;
      const current = [];
      let timedOut = false;
      for (let index = 0; index < ordered.length; index++) {
        const m = ordered[index];
        // A threat bonus can lift a raw fail-low into the selection band.
        const floor = prune && best > -INF ? best - margin - 1 : -INF;
        const rawFloor = floor === -INF ? floor : floor + Math.min(0,risk.get(m));
        let score;
        try {
          const child = game.search_child(m);
          if (rootProbe && prune && index && depth >= 3 && rawFloor > -INF) {
            // Probe against the selection threshold. Only late, quiet
            // moves outside check can receive a reduced first pass.
            const reduce = depth >= 4 && index >= reduceAfter && m.flags === 'n' && !m.captured &&
              !m.promotion && !game.in_check() && !child.in_check() && !draws.has(m);
            const probeDepth = depth - (reduce ? 2 : 1);
            const bound = -search(child,probeDepth,-rawFloor-1,-rawFloor,1,deadline,ctx,m);
            if (bound <= rawFloor) continue;
          }
          score = -search(child,depth-1,-INF,-rawFloor,1,deadline,ctx,m);
        } catch (e) {
          if (e !== TIMEOUT) throw e;
          timedOut = true;
          break;
        }
        score = adjustRisk(score,risk.get(m));
        if (score > floor) {
          current.push({move:m,score});
          if (score > best) best = score;
        }
      }
      if (!timedOut && current.length) {
        results = current.sort((a,b)=>b.score-a.score);
        completedDepth = depth;
      }
      if (timedOut || Date.now() > deadline) break;
      if (results[0].score >= MATE - 100) break;
    }
    if (!completedDepth && results[0].score < MATE-1000) {
      // With no completed search the static score already credits the
      // capture. Measure the reply from that post-move material balance
      // so that an exposed queen cannot be hidden by a smaller gain.
      const side = game.turn(), initial = materialBalance(game,side);
      for (const row of results) {
        const m = row.move;
        if (draws.has(m)) continue;
        const gain = (VAL[m.captured] || 0) + (m.promotion ? VAL[m.promotion]-VAL.p : 0);
        row.score -= hangingMaterialLoss(game,m,initial+gain,side);
      }
      results.sort((a,b)=>b.score-a.score);
    }
    // Never randomize away a saving draw or take one over a real edge.
    if (draws.size && results.length) {
      if (results[0].score > 0) return results.filter(r=>!draws.has(r.move));
      const save = results.find(r=>draws.has(r.move));
      if (save) return [save];
    }
    return results;
  }

  // All levels retain the same book and tactical checks. Beginners
  // consider a wider range of plausible moves at a shallower depth.
  const LEVELS = {
    // Progression uses both search budget and decreasing random variation.
    // Ratings are intentionally not given Elo labels without match evidence.
    // The middle levels reduce candidate-score variance without increasing CPU budgets;
    // calibrated on paired historical middlegame comparisons, not inferred Elo.
    1:  { depth: 1, timeMs: 200,  margin: 120, noise: 100, blunder: 0.48, quiesce: true, book: true },
    2:  { depth: 2, timeMs: 220, tacticalOnly: true,  margin: 94,  noise: 70,  blunder: 0.31, quiesce: true, book: true },
    3:  { depth: 2, timeMs: 320,  margin: 85,  noise: 63,  blunder: 0.27, quiesce: true, book: true },
    4:  { depth: 3, timeMs: 420, tacticalOnly: true, contactMargin: 20, margin: 60,  noise: 42,  blunder: 0.16, quiesce: true, book: true },
    5:  { depth: 3, timeMs: 520,  margin: 45,  noise: 25,  blunder: 0.055,quiesce: true, book: true },
    6:  { depth: 3, timeMs: 650,  margin: 38,  noise: 22,  blunder: 0.040,quiesce: true, book: true },
    7:  { depth: 4, timeMs: 980,  margin: 24,  noise: 11,  blunder: 0.010,quiesce: true, book: true },
    8:  { depth: 5, timeMs: 1160, reduceAfter: 10, margin: 20,  noise: 9,   blunder: 0.006,quiesce: true, book: true },
    9:  { depth: 6, timeMs: 1300, reduceAfter: 7, margin: 12,  noise: 5,   blunder: 0,    quiesce: true, book: true },
    10: { depth: 7, timeMs: 1650, reduceAfter: 5, rootProbe: true, margin: 0,   noise: 0,   blunder: 0,    quiesce: true, book: true },
  };

  // Shared tactical safety rule for ALL strengths. Restrict randomness to
  // reasonable inaccuracies, not unforced losses of a minor/major piece.
  // Unlike a blanket "never sacrifice" rule, measure the *net* material
  // after the opponent's legal capture and our best immediate recapture.
  // Capturing a defended queen to trade queens is therefore not a blunder.
  function materialBalance(game, side) {
    let total = 0;
    for (const row of game.board()) for (const piece of row) {
      if (piece && piece.type !== 'k')
        total += (piece.color === side ? 1 : -1) * VAL[piece.type];
    }
    return total;
  }

  function hangingMaterialLoss(game, candidate, baselineMaterial, side) {
    game.move(candidate);
    let greatestLoss = 0;
    try {
      // A king in check cannot simply ignore the check to take a piece:
      // fast_moves() already returns only legal responses.
      const enemyCaptures = game.fast_moves().filter(
        m => (m.captured && VAL[m.captured] >= 300) || m.promotion);
      for (const reply of enemyCaptures) {
        game.move(reply);
        try {
          let bestAfterReply = materialBalance(game, side);
          // One legal recapture is enough to recognize normal exchanges,
          // including promotion captures. Do not forbid genuine sacrifices
          // just because a valuable piece is temporarily en prise.
          // An intermezzo can trade on another square (e.g. both rooks
          // fall). For such trades also price the immediate reply.
          const recaptures = game.fast_moves(true).filter(m => m.captured &&
            (m.to === reply.to || VAL[m.captured] >= VAL[reply.captured]));
          for (const recapture of recaptures) {
            game.move(recapture);
            try {
              let balance = materialBalance(game,side);
              if (recapture.to !== reply.to) {
                const retaken = game.fast_moves(true).some(m => m.to === recapture.to && m.captured);
                if (retaken) balance -= VAL[recapture.promotion || recapture.piece];
              }
              bestAfterReply = Math.max(bestAfterReply,balance);
            } finally { game.undo(); }
          }
          greatestLoss = Math.max(greatestLoss, baselineMaterial - bestAfterReply);
        } finally { game.undo(); }
      }
    } finally { game.undo(); }
    return greatestLoss;
  }

  function basicMatingEndgame(game) {
    // All levels should finish a clearly won K+Q/K+R ending rather than
    // intentionally wandering. This is an *identifiable* chess endgame,
    // not a global upgrade to the search settings.
    const us = game.turn();
    let hasMatingHeavyPiece = false;
    for (const row of game.board()) for (const piece of row) {
      if (!piece || piece.type === 'k') continue;
      if (piece.color !== us) return false;
      if (piece.type === 'q' || piece.type === 'r') hasMatingHeavyPiece = true;
    }
    return hasMatingHeavyPiece;
  }

  function safeCandidatePool(game, results, margin) {
    // With one permitted choice, retain the engine's searched best move.
    // Depth-based tactical wins also take precedence over this material screen.
    const best = results[0].score;
    if (best >= MATE - 1000) return [results[0]];
    const eligible = results.filter(r => r.score >= best - margin);
    if (eligible.length < 2) return eligible;
    const baseline = materialBalance(game, game.turn());
    // At most 12 candidate moves and only the opponent's immediate legal
    // major/minor captures: bounded local verification on slower devices.
    const checked = eligible.slice(0, 12);
    const acceptable = checked.filter(r => {
      if (hangingMaterialLoss(game, r.move, baseline, game.turn()) >= 250) return false;
      game.move(r.move);
      try { return !findImmediateMate(game); }
      finally { game.undo(); }
    });
    return acceptable.length ? acceptable : [results[0]];
  }

  // At lower levels model an attractive, simple idea winning out over
  // calculation. A quiet move can still win, but a loose pawn grab gets
  // no automatic bonus over a developing move.
  function intuitiveBonus(move, opening) {
    if (move.promotion) return 18;
    if (move.flags === 'k' || move.flags === 'q') return 22;
    if (move.captured) return VAL[move.captured] >= VAL[move.piece] ? 10 : 0;
    if (!opening) return 0;
    const home = move.color === 'w' ? '1' : '8';
    if (move.piece === 'n' || move.piece === 'b')
      return move.from[1] === home ? 18 : -6;
    if (move.piece === 'p' && /^[de][45]$/.test(move.to)) return 12;
    return move.piece === 'q' ? -12 : 0;
  }

  // At intermediate levels a small evaluation gap can conceal a
  // tactical refutation. Keep the usual variety in quiet positions.
  function chooseFromPool(game,pool,cfg,opening) {
    if (cfg.depth >= 3 && pool.length > 1) {
      const contact = game.fast_moves(true).length || pool.some(({move}) => {
        game.move(move);
        try { return game.in_check() || game.is_attacked(move.to,game.turn()); }
        finally { game.undo(); }
      });
      if (contact) {
        const band = cfg.contactMargin ?? Math.floor(cfg.noise / 6);
        pool = pool.filter(row => row.score >= pool[0].score - band);
      }
    }
    return selectCandidate(pool,cfg,opening);
  }

  function selectCandidate(pool, cfg, opening) {
    if (pool.length === 1 || !cfg.noise) return pool[0];
    const intuitive = Math.random() < cfg.blunder;
    const variation = intuitive ? cfg.margin : cfg.noise;
    let best = -Infinity, pick = pool[0];
    for (const row of pool) {
      const bonus = intuitive ? intuitiveBonus(row.move, opening) : 0;
      const score = row.score + bonus + variation * Math.random();
      if (score > best) { best = score; pick = row; }
    }
    return pick;
  }

  // ===== Opening book / オープニングブック（定跡の知識） =====
  // Learn position → next-move patterns from lessons and common opening lines. / まなぶ教材と基本ラインから「局面→次の手」を覚える。
  // This makes the opening natural and slightly more human. / 序盤で自然な手を指せるようにし、少しだけ人間らしくする。
  const EXTRA_LINES = [
    'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O',
    'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O',
    'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 c3 d6 O-O O-O',
    'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5',
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3 Be7',
    'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 d6',
    'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7',
    'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6',
    'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6',
    'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6',
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5',
    'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O',
    'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6',
    'c4 e5 Nc3 Nf6 Nf3 Nc6',
    'Nf3 d5 d4 Nf6 c4 e6',
  ];

  let BOOK = null;
  // Identify positions by piece placement, side to move, and castling rights. / 駒配置・手番・キャスリング権で局面を識別する。
  function posKey(fen) { return fen.split(' ').slice(0, 3).join(' '); }
  function addLine(sans) {
    const g = new Chess();
    for (const san of sans) {
      const key = posKey(g.fen());
      const mv = g.move(san, { sloppy: true });
      if (!mv) break;
      if (!BOOK[key]) BOOK[key] = [];
      if (!BOOK[key].some((b) => b.from === mv.from && b.to === mv.to && b.promotion === mv.promotion)) {
        BOOK[key].push({ from: mv.from, to: mv.to, promotion: mv.promotion });
      }
    }
  }
  function buildBook() {
    if (BOOK) return;
    BOOK = {};
    for (const line of EXTRA_LINES) addLine(line.split(/\s+/));
    // Include opening lines from the lessons. / まなぶ教材のオープニングラインも取り込む。
    if (typeof LESSONS !== 'undefined') {
      for (const L of LESSONS) {
        if (L.cat === 'opening' && !L.fen) addLine(L.moves.map((m) => m.san));
      }
    }
  }
  function bookMove(fen) {
    buildBook();
    const list = BOOK[posKey(fen)];
    if (!list || list.length === 0) return null;
    return list[Math.floor(Math.random() * list.length)];
  }

  // Worker isolates the CPU-heavy search from board rendering and user input.
  // One Worker per request makes cancellation immediate even during synchronous search.
  const pending = new Set();
  function cancelPending() {
    for (const job of pending) job.cancel();
    pending.clear();
  }
  function dispatch(kind, fen, level, prior, cb, fallback) {
    if (typeof Worker === 'undefined' || typeof document === 'undefined') { // Node tests or inside the worker
      const job = { cancel: () => { job.cancelled = true; } };
      pending.add(job);
      fallback(value => { pending.delete(job); if (!job.cancelled) cb(value); });
      return;
    }
    let worker;
    try { worker = new Worker('js/engine_worker.js?v=12'); }
    catch (_) { fallback(cb); return; }
    let done = false;
    const job = {
      cancel() { if (done) return; done = true; worker.terminate(); pending.delete(job); }
    };
    pending.add(job);
    const finish = (value, error) => {
      if (done) return;
      job.cancel();
      if (error) fallback(cb);
      else cb(value);
    };
    worker.onmessage = event => {
      const data = event.data;
      if (!data || data.id !== 1) return;
      finish(data.move || null, !!data.error);
    };
    worker.onerror = event => { event.preventDefault(); finish(null, true); };
    worker.postMessage({ id: 1, kind, fen, level, prior });
  }
  function searchDepth(position, cfg) {
    // Lv2 and Lv4 use their last ply only for check evasions,
    // captures or promotions. Quiet positions keep the previous depth.
    return cfg.tacticalOnly && !position.in_check() && !position.fast_moves(true).length
      ? cfg.depth - 1 : cfg.depth;
  }

  // Choose a CPU move asynchronously after allowing the UI to render. / UI描画を待ってから非同期でCPUの手を選ぶ。
  function chooseMoveLocal(fen, level, cb, prior) {
    setTimeout(() => {
      const cfg = LEVELS[level] || LEVELS[5];
      const position = new Chess(fen);
      if (position.game_over()) { cb(null); return; }
      // A clearly available checkmate is not a 'blunder opportunity'.
      // Apply this before the opening book and regardless of search timeout.
      const mateNow = findImmediateMate(position);
      if (mateNow) { cb(mateNow); return; }
      if (sparseMatingEndgame(position)) {
        // Every level recognizes simple endgame patterns. The weaker levels
        // use the same knowledge, not deliberate failure to spot short mates.
        const mateSoon = findForcedMateInTwo(position,
          Date.now() + Math.min(180, Math.floor(cfg.timeMs * 0.4)));
        if (mateSoon) { cb(mateSoon); return; }
      }
      // Use the opening book early for natural play. / 序盤は定跡ブックから自然な手を指す。
      if (cfg.book && !prior.includes(repetitionKey(position))) {
        const bm = bookMove(fen);
        if (bm && !prior.includes(repetitionKey(position.search_child(bm)))) { cb(bm); return; }
      }
      const depth = searchDepth(position,cfg);
      const results = analyzeRoot(fen, depth, cfg.timeMs, cfg.quiesce, cfg.margin || 0, true, prior, cfg.reduceAfter, cfg.rootProbe);
      if (results.length === 0) { cb(null); return; }
      const best = results[0].score;
      // Known forced mates outrank all noise and random candidate selection.
      // A faster mate scores higher than a slower mate in the search.
      if (best >= MATE - 1000) { cb(results[0].move); return; }
      // Keep only moves within margin of the best; even weak levels avoid suicidal piece losses. / 最善手からmargin以内の手だけを候補にし、弱いレベルでも駒損の自滅手は避ける。
      // A player who knows how to mate with a queen or rook should keep
      // pursuing the finish, even at Lv1. Reserve deliberate inaccuracies
      // for strategic positions, not basic mate-conversion technique.
      const converting = basicMatingEndgame(position);
      const margin = converting ? 0 : (cfg.margin || 0);
      let pool = safeCandidatePool(position, results, margin);
      if (pool.length === 0) pool = [results[0]];
      const opening = Number(fen.split(' ')[5]) <= 12;
      const pick = converting ? pool[0] : chooseFromPool(position,pool,cfg,opening);
      cb(pick.move);
    }, 50);
  }

  // Hints always use a stronger search setting. / ヒントは常に強めの設定で読む。
  function bestMoveLocal(fen, cb, prior) {
    setTimeout(() => {
      const results = analyzeRoot(fen, 7, 3000, true, 0, true, prior, 5, true);
      cb(results.length > 0 ? results[0].move : null);
    }, 50);
  }

  function chooseMove(fen, level, cb, prior = []) {
    dispatch('choose', fen, level, prior, cb, done => chooseMoveLocal(fen, level, done, prior));
  }
  function bestMove(fen, cb, prior = []) {
    dispatch('hint', fen, null, prior, cb, done => bestMoveLocal(fen, done, prior));
  }

  // Return all moves that force mate within n moves for puzzle validation. / n手以内の強制メイトになる手をすべて返し、パズル判定に使う。
  function mateMoves(game, n) {
    const out = [];
    const moves = game.moves({ verbose: true });
    for (const m of moves) {
      game.move(m);
      if (game.in_checkmate()) {
        out.push(m);
      } else if (n > 1 && !game.game_over()) {
        let ok = true;
        const replies = game.moves({ verbose: true });
        for (const r of replies) {
          game.move(r);
          const sub = mateMoves(game, n - 1);
          game.undo();
          if (sub.length === 0) { ok = false; break; }
        }
        if (ok) out.push(m);
      }
      game.undo();
    }
    return out;
  }

  return { chooseMove, bestMove, cancelPending, mateMoves, LEVELS };
})();
