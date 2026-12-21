// CPU chess search in an isolated Worker. No network calls or UI access.
'use strict';
importScripts('chess.js?v=6', 'lessons.js?v=21', 'engine.js?v=29');
self.onmessage = event => {
  const { id, kind, fen, level, prior = [] } = event.data || {};
  if (!Number.isInteger(id) || typeof fen !== 'string' || !Array.isArray(prior)) return;
  try {
    const done = move => self.postMessage({id, move: move ? {from:move.from,to:move.to,promotion:move.promotion,piece:move.piece}:null});
    if (kind === 'choose') Engine.chooseMove(fen, level, done, prior);
    else if (kind === 'hint') Engine.bestMove(fen, done, prior);
    else self.postMessage({id, error:'unknown job'});
  } catch (e) { self.postMessage({id, error:String(e)}); }
};
