import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const html = readFileSync(new URL("../public/games/checkers/1/checkers.html", import.meta.url), "utf8");
const rules = html.match(/<script id="rules">([\s\S]+?)<\/script>/)[1];
const { initialState, legalMoves, applyMove, chooseSide } = runInNewContext(rules + "\n;({initialState, legalMoves, applyMove, chooseSide})");
const move = (s,from,to) => applyMove(s,{from,to,tick:s.tick});
function seatedState() {
  return chooseSide(chooseSide(initialState(), -1, {id:"a"}), 1, {id:"b"});
}
test("play needs two different players and occupied sides cannot be claimed", () => {
  const lobby = initialState();
  assert.equal(move(lobby,40,33), undefined);
  const ivory = chooseSide(lobby,-1,{id:"a"});
  assert.equal(chooseSide(ivory,-1,{id:"b"}), undefined);
  assert.equal(chooseSide(ivory,1,{id:"a"}), undefined);
  assert.equal(move(ivory,40,33), undefined);
  const ready = chooseSide(ivory,1,{id:"b"});
  assert.equal(ready.seats[1].id,"b");
  assert.equal(move(ready,40,33).turn,-1);
});
function position(pieces) {
  const state = seatedState();
  state.board.fill(0);
  Object.assign(state.board,pieces);
  return state;
}

test("Red opens, players alternate, and stale or out-of-turn moves are ignored", () => {
  const start = seatedState();
  assert.equal(start.board.filter(Boolean).length, 24);
  assert.equal(legalMoves(start).length, 7);
  assert.equal(move(start,17,24), undefined);
  const next = move(start,40,33);
  assert.equal(next.turn,-1);
  assert.equal(applyMove(next,{from:17,to:24,tick:0}), undefined);
  assert.equal(move(next,17,24).turn,1);
});

test("a capture overrides simple moves and a double jump locks the moving piece", () => {
  const start = position({40:1,44:1,33:-1,19:-1});
  assert.equal(move(start,44,35),undefined);
  const mid = move(start,40,26);
  assert.equal(mid.chain,26);
  assert.equal(mid.turn,1);
  assert.equal(move(mid,44,35),undefined);
  const won = move(mid,26,12);
  assert.equal(won.board[19],0);
  assert.equal(won.winner,1);
});

test("crowning ends the turn and kings can move or jump backward", () => {
  const start = position({17:1,10:-1,12:-1});
  const crowned = move(start,17,3);
  assert.equal(crowned.board[3],2);
  assert.equal(crowned.turn,-1);
  assert.equal(crowned.chain,null);
  assert.equal(move(position({3:2,12:-1}),3,21).winner,1);
  assert.ok(move(position({3:2,40:-1}),3,10));
});

test("a blocked opponent loses even while pieces remain", () => {
  const next = move(position({42:1,56:-1}),42,35);
  assert.equal(next.winner,1);
});
