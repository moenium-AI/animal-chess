// Animal Chess standard chess rules. © 2026 moenium.
var Chess = (() => {
  'use strict';
  // Signed pieces, white positive. Each rank has eight extra cells so a
  // single mask detects a step across either edge, even for knights.
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const TYPES = ' pnbrqk', FILES = 'abcdefgh';
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  const diagonal = [15,17,-15,-17], straight = [16,1,-16,-1];
  const rays = [15,16,17,1,-15,-16,-17,-1];
  const jumps = [14,31,33,18,-14,-31,-33,-18];
  const directions = [[],[],jumps,diagonal,straight,rays,rays];
  const squares = [], name = [], index = Object.create(null);
  const rightsMask = new Uint8Array(128).fill(15);
  for (let rank = 7; rank >= 0; rank--) {
    for (let file = 0; file < 8; file++) {
      const i = rank * 16 + file;
      squares.push(i);
      name[i] = FILES[file] + (rank + 1);
      index[name[i]] = i;
    }
  }
  // Rights are lost on moving the king/rook or capturing a corner rook.
  rightsMask[0] = 13; rightsMask[4] = 12; rightsMask[7] = 14;
  rightsMask[112] = 7; rightsMask[116] = 3; rightsMask[119] = 11;
  const color = side => side > 0 ? 'w' : 'b';
  const type = code => TYPES[code < 0 ? -code : code];

  function parse(fen) {
    if (typeof fen !== 'string' || fen.length > 256) return null;
    const fields = fen.trim().split(/\s+/);
    const [layout, turn, rights, target, half, full] = fields;
    if (fields.length !== 6 || !/^[wb]$/.test(turn) ||
        !/^(?:-|K?Q?k?q?)$/.test(rights) ||
        (target !== '-' && (!/^[a-h][36]$/.test(target) || target[1] !== (turn === 'w' ? '6' : '3'))) ||
        !/^\d+$/.test(half) || !/^[1-9]\d*$/.test(full) ||
        !Number.isSafeInteger(+half) || !Number.isSafeInteger(+full)) return null;
    const rows = layout.split('/');
    if (rows.length !== 8) return null;
    const cells = new Int8Array(128);
    let white = -1, black = -1, mask = 0;
    for (let r = 0; r < 8; r++) {
      let f = 0;
      if (/\d\d/.test(rows[r])) return null;
      for (const ch of rows[r]) {
        if (ch >= '1' && ch <= '8') { f += +ch; continue; }
        const code = TYPES.indexOf(ch.toLowerCase());
        if (code < 1 || f >= 8) return null;
        const i = (7-r)*16 + f++;
        cells[i] = ch === ch.toUpperCase() ? code : -code;
        if (ch === 'K') { if (white !== -1) return null; white = i; }
        if (ch === 'k') { if (black !== -1) return null; black = i; }
      }
      if (f !== 8) return null;
    }
    for (let i = 0; i < 4; i++) if (rights.includes('KQkq'[i])) mask |= 1 << i;
    if (white < 0 || black < 0) return null;
    return {cells,white,black,side:turn === 'w' ? 1 : -1,mask,ep:index[target] ?? -1,
      half:+half,full:+full,legal:null,text:null,key:null};
  }

  function encode(s) {
    if (s.text) return s.text;
    let layout = '', rights = '';
    for (let base = 112; base >= 0; base -= 16) {
      let empty = 0;
      for (let f = 0; f < 8; f++) {
        const v = s.cells[base+f];
        if (!v) { empty++; continue; }
        if (empty) { layout += empty; empty = 0; }
        layout += v > 0 ? TYPES[v].toUpperCase() : TYPES[-v];
      }
      if (empty) layout += empty;
      if (base) layout += '/';
    }
    for (let i = 0; i < 4; i++) if (s.mask & (1 << i)) rights += 'KQkq'[i];
    const prefix = layout+' '+color(s.side)+' '+(rights || '-')+' ';
    s.text = prefix+(name[s.ep] || '-')+' '+s.half+' '+s.full;
    return s.text;
  }

  function attacked(cells, square, enemy) {
    const behind = square - enemy*16;
    if (cells[behind-1] === enemy || cells[behind+1] === enemy) return true;
    for (const d of jumps) if (cells[square+d] === enemy*N) return true;
    for (let n = 0; n < 8; n++) {
      const d = rays[n];
      let i = square+d;
      if (cells[i] === enemy*K) return true;
      while (!(i & 0x88) && !cells[i]) i += d;
      const v = cells[i]*enemy;
      if (v === Q || v === (n & 1 ? R : B)) return true;
    }
    return false;
  }
  const king = s => s.side > 0 ? s.white : s.black;
  const checked = s => attacked(s.cells, king(s), -s.side);

  // A move records both the destination and the captured square (different
  // for en passant). Probe king safety in place, without allocating a child.
  function generate(s) {
    if (s.legal) return s.legal;
    const a = s.cells, side = s.side, step = side*16, home = king(s);
    const result = [];
    function offer(from, to, flag, victim = to, rook = -1) {
      const moving = a[from], taken = a[victim];
      if (taken*side === -K) return;
      a[from] = 0;
      a[victim] = 0;
      a[to] = moving;
      const safe = !attacked(a, from === home ? to : home, -side);
      a[to] = 0;
      a[victim] = taken;
      a[from] = moving;
      if (!safe) return;
      if (moving === side && (to < 8 || to >= 112)) {
        for (let promo = Q; promo >= N; promo--)
          result.push({from,to,flag:flag+'p',victim,rook,promo});
      } else result.push({from,to,flag,victim,rook,promo:0});
    }
    for (const from of squares) {
      const piece = a[from]*side;
      if (piece <= 0) continue;
      if (piece === P) {
        const next = from + step;
        if (next & 0x88) continue;
        if (!a[next]) {
          offer(from,next,'n');
          if ((from >> 4) === (side > 0 ? 1 : 6) && !a[next+step]) offer(from,next+step,'b');
        }
        for (let to = next-side; to !== next+3*side; to += 2*side) {
          if (to & 0x88) continue;
          if (a[to]*side < 0) offer(from,to,'c');
          else if (to === s.ep && !a[to] && a[to-step] === -side) offer(from,to,'e',to-step);
        }
        continue;
      }
      for (const d of directions[piece]) {
        for (let to = from+d; !(to & 0x88); to += d) {
          if (a[to]*side >= 1) break;
          offer(from,to,a[to] ? 'c' : 'n');
          if (a[to] || piece === K || piece === N) break;
        }
      }
    }
    const rights = side > 0 ? s.mask & 3 : s.mask >> 2;
    if (rights && home === (side > 0 ? 4 : 116) && !checked(s)) {
      for (const d of [1,-1]) {
        const rook = home + (d > 0 ? 3 : -4);
        if (!(rights & (d > 0 ? 1 : 2)) || a[rook] !== side*R ||
            a[home+d] || a[home+2*d] || (d < 0 && a[home-3]) ||
            attacked(a,home+d,-side)) continue;
        offer(home,home+2*d,d > 0 ? 'k' : 'q',home+2*d,rook);
      }
    }
    s.legal = result;
    return result;
  }

  // Keep the parent (including cached legal moves) for constant-time undo.
  function advance(s,m) {
    const {from,to,victim,rook,promo} = m;
    const cells = s.cells.slice(), moving = cells[from];
    const reset = moving === s.side || cells[victim] !== 0;
    cells[from] = cells[victim] = 0;
    cells[to] = promo ? promo*s.side : moving;
    if (rook >= 0) {
      cells[(from+to)/2] = cells[rook];
      cells[rook] = 0;
    }
    return {cells,white:moving === K ? to : s.white,black:moving === -K ? to : s.black,
      side:-s.side,mask:s.mask & rightsMask[from] & rightsMask[to],
      ep:m.flag === 'b' ? (from+to)/2 : -1,half:reset ? 0 : s.half+1,
      full:s.full + (s.side < 0 ? 1 : 0),legal:null,text:null,key:null};
  }

  function notation(s,m) {
    if (m.flag === 'k') return 'O-O';
    if (m.flag === 'q') return 'O-O-O';
    const code = s.cells[m.from], take = s.cells[m.victim] !== 0;
    const src = name[m.from];
    let prefix = '';
    if (code === s.side) {
      if (take) prefix = src[0];
    } else {
      prefix = type(code).toUpperCase();
      let conflict = false, file = false, rank = false;
      for (const other of generate(s)) {
        if (other.from === m.from || other.to !== m.to || s.cells[other.from] !== code) continue;
        conflict = true;
        if (name[other.from][0] === src[0]) file = true;
        if (name[other.from][1] === src[1]) rank = true;
      }
      if (conflict) prefix += !file ? src[0] : !rank ? src[1] : src;
    }
    return prefix + (take ? 'x' : '') + name[m.to] + (m.promo ? '=' + TYPES[m.promo].toUpperCase() : '');
  }

  function describe(s,m,child) {
    const move = {color:color(s.side),from:name[m.from],to:name[m.to],
      flags:m.flag,piece:type(s.cells[m.from])};
    if (s.cells[m.victim]) move.captured = type(s.cells[m.victim]);
    if (m.promo) move.promotion = TYPES[m.promo];
    if (child) move.san = notation(s,m) + (checked(child) ? (generate(child).length ? '+' : '#') : '');
    return move;
  }

  function resolve(s,input,sloppy) {
    const legal = generate(s);
    if (typeof input === 'string') {
      if (input.length > 32) return null;
      const token = input.trim().replace(/[+#!?]+$/, '').replace(/0/g,'O').replace('=','');
      if (sloppy) {
        const match = /^([KQRBNP]?)([a-h][1-8])[-x]?([a-h][1-8])([QRBNqrbn]?)$/.exec(token);
        if (match && (!match[1] || match[1].toLowerCase() === type(s.cells[index[match[2]]])))
          return resolve(s,{from:match[2],to:match[3],promotion:match[4].toLowerCase()});
      }
      return legal.find(m => notation(s,m).replace('=','') === token);
    }
    if (!input || typeof input !== 'object') return null;
    const from = index[input.from], to = index[input.to];
    return legal.find(m => m.from === from && m.to === to && (!m.promo || TYPES[m.promo] === input.promotion));
  }

  // FEN includes the passed square after any double step. Repetition only
  // distinguishes positions when a legal en passant capture actually exists.
  function identity(s) {
    if (!s.key) {
      const fen = encode(s);
      const end = fen.lastIndexOf(' ',fen.lastIndexOf(' ')-1);
      s.key = s.ep >= 0 && !generate(s).some(m => m.flag === 'e')
        ? fen.slice(0,end-2)+'-' : fen.slice(0,end);
    }
    return s.key;
  }

  function materialDraw(s) {
    let knights = 0, bishops = 0;
    for (const i of squares) {
      const v = s.cells[i];
      if (!v || v === K || v === -K) continue;
      if (v === N || v === -N) knights++;
      else if (v === B || v === -B) bishops |= 1 << ((i ^ (i >> 4)) & 1);
      else return false;
    }
    return knights ? knights === 1 && !bishops : bishops !== 3;
  }

  // Only the main line is replayed. Scan comments and nested variations
  // once, without recursion or interpreting any user text as a pattern.
  function readGame(text,options) {
    if (typeof text !== 'string' || !text.trim() || text.length > 1048576) return null;
    const tags = Object.create(null);
    const tag = /\s*\[([A-Za-z0-9_]+)\s+"((?:[^"\\\r\n]|\\["\\])*)"\s*\]/y;
    let start = 0, match;
    while ((match = tag.exec(text))) {
      tags[match[1]] = match[2].replace(/\\(["\\])/g,'$1');
      start = tag.lastIndex;
    }
    if (tags.SetUp === '1' && !tags.FEN) return null;
    const game = new Rules();
    if (tags.FEN !== undefined && !game.load(tags.FEN)) return null;
    Object.assign(game.tags,tags);
    if (tags.FEN) game.tags.SetUp = '1';
    let line = '', depth = 0, comment = false, skip = false;
    for (let i = start; i < text.length; i++) {
      const c = text[i];
      if (skip) { skip = c !== '\n' && c !== '\r'; continue; }
      if (comment) { comment = c !== '}'; continue; }
      if (c === ';') skip = true;
      else if (c === '{') comment = true;
      else if (c === '(') depth++;
      else if (c === ')') { if (--depth < 0) return null; }
      else if (!depth) { line += c; continue; }
      if (!depth) line += ' ';
    }
    if (depth || comment) return null;
    let ended = false;
    for (const word of line.replace(/\$\d+/g,' ').trim().split(/\s+/)) {
      const token = word.replace(/^(?:\d+\.{1,3}|\.{3})/,'');
      if (!token || token === 'e.p.') continue;
      if (ended) return null;
      if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(token)) {
        game.tags.Result = token;
        ended = true;
      } else if (game.stack.length >= 8192 || !game.move(token,options)) return null;
    }
    return game;
  }

  class Rules {
    constructor(fen = START) {
      if (!this.load(fen)) throw new Error('Invalid chess position');
    }
    validate_fen(fen) { return {valid:!!parse(fen)}; }
    load(fen) {
      const state = parse(fen);
      if (!state) return false;
      this.state = state;
      this.stack = [];
      this.tags = Object.create(null);
      if (encode(state) !== START) { this.tags.SetUp = '1'; this.tags.FEN = state.text; }
      return true;
    }
    reset() { this.load(START); }
    fen() { return encode(this.state); }
    halfmove_clock() { return this.state.half; }
    repetition_key() { return identity(this.state); }
    // The search counts the root separately. Earlier positions cannot
    // recur after a pawn move or capture, including after undo or PGN load.
    prior_positions() {
      const n = this.stack.length;
      return this.stack.slice(Math.max(0,n-this.state.half)).map(h=>identity(h.state));
    }
    // Search children have no game history. The engine tracks the path
    // separately and does not need SAN or a stack for speculative moves.
    search_child(move) {
      const m = resolve(this.state,move,false);
      if (!m) throw new Error('Illegal search move');
      const child = Object.create(Rules.prototype);
      child.state = advance(this.state,m);
      child.stack = [];
      child.tags = Object.create(null);
      return child;
    }
    turn() { return color(this.state.side); }
    get(square) {
      const v = this.state.cells[index[square]];
      return v ? {color:color(v),type:type(v)} : null;
    }
    remove(square) {
      const piece = this.get(square);
      if (!piece || piece.type === 'k') return null;
      const s = this.state;
      s.cells[index[square]] = 0;
      s.mask &= rightsMask[index[square]];
      s.key = s.text = s.legal = null;
      this.load(encode(s));
      return piece;
    }
    board() {
      const rows = [], a = this.state.cells;
      for (let base = 112; base >= 0; base -= 16) {
        const row = [];
        for (let i = base; i < base+8; i++) {
          const v = a[i];
          row.push(v ? {square:name[i],type:type(v),color:color(v)} : null);
        }
        rows.push(row);
      }
      return rows;
    }
    is_attacked(square, by) {
      return index[square] !== undefined && (by === 'w' || by === 'b') &&
        attacked(this.state.cells,index[square],by === 'w' ? 1 : -1);
    }
    quiet_checks() {
      const s = this.state, moves = [];
      for (const m of generate(s)) {
        if (!m.promo && !s.cells[m.victim] && checked(advance(s,m))) moves.push(describe(s,m));
      }
      return moves;
    }
    has_moves() { return generate(this.state).length !== 0; }
    fast_moves(tacticalOnly = false) {
      const s = this.state, moves = [];
      for (const m of generate(s)) {
        if (!tacticalOnly || m.promo || s.cells[m.victim]) moves.push(describe(s,m));
      }
      return moves;
    }
    moves(options = {}) {
      const s = this.state, result = [];
      for (const m of generate(s)) {
        if (options.square !== undefined && name[m.from] !== options.square) continue;
        const move = describe(s,m,advance(s,m));
        result.push(options.verbose ? move : move.san);
      }
      return result;
    }
    move(input,options = {}) {
      const s = this.state, m = resolve(s,input,options.sloppy);
      if (!m) return null;
      const next = advance(s,m), move = describe(s,m,next);
      this.stack.push({state:s,move});
      this.state = next;
      return {...move};
    }
    undo() {
      const last = this.stack.pop();
      if (!last) return null;
      this.state = last.state;
      return last.move;
    }
    history(options = {}) { return this.stack.map(h => options.verbose ? {...h.move} : h.move.san); }
    in_check() { return checked(this.state); }
    in_checkmate() { return this.in_check() && !generate(this.state).length; }
    in_stalemate() { return !this.in_check() && !generate(this.state).length; }
    insufficient_material() { return materialDraw(this.state); }
    in_threefold_repetition() {
      const n = this.stack.length, limit = n-this.state.half;
      if (n < 8 || limit > n-8) return false;
      const key = identity(this.state);
      let count = 1;
      for (let i = n-4; i >= 0 && i >= limit; i -= 2)
        if (identity(this.stack[i].state) === key && ++count === 3) return true;
      return false;
    }
    in_draw() {
      return this.in_stalemate() || this.insufficient_material() || this.in_threefold_repetition() ||
        (this.state.half >= 100 && !this.in_checkmate());
    }
    game_over() { return !generate(this.state).length || this.in_draw(); }
    header() { return {...this.tags}; }
    load_pgn(text,options = {}) {
      const game = readGame(text,options);
      if (!game) return false;
      this.state = game.state;
      this.tags = game.tags;
      this.stack = game.stack;
      return true;
    }
    pgn() {
      const tags = Object.entries(this.tags).map(([key,value]) =>
        '[' + key + ' "' + value.replace(/["\\]/g,'\\$&') + '"]');
      const tokens = [];
      for (const {state,move} of this.stack) {
        if (state.side > 0) tokens.push(state.full + '.');
        else if (!tokens.length) tokens.push(state.full + '...');
        tokens.push(move.san);
      }
      if (this.tags.Result) tokens.push(this.tags.Result);
      return (tags.length ? tags.join('\n') + '\n\n' : '') + tokens.join(' ');
    }
  }
  return Rules;
})();
