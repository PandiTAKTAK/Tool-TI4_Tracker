// Run with: node --test test/
import test from "node:test";
import assert from "node:assert/strict";
import { newGame, apply, undo, turnOrder, turnInfo, pickOrder, score, decodeDraft } from "../public/logic.js";

const four = () => newGame({ players: [
  { name: "A", faction: "fs" }, { name: "B", faction: "eh", speaker: true },
  { name: "C", faction: "nc" }, { name: "D", faction: "xk" } ] });
const ids = g => g.players.map(p => p.id);

test("strategy picks run from the speaker, two rounds at 4 players", () => {
  let g = apply(four(), "startStrategy");
  const [a, b, c, d] = ids(g);
  assert.equal(pickOrder(g).now.id, b);
  assert.equal(pickOrder(g).next.id, c);
  g = apply(g, "takeCard", 5, b);
  assert.equal(pickOrder(g).now.id, c);
  for (const [n, p] of [[1, c], [2, d], [3, a]]) g = apply(g, "takeCard", n, p);
  assert.equal(pickOrder(g).now.id, b, "second lap starts at speaker again");
});

test("4 players: all 8 cards in play, two each, none left to gain TG", () => {
  let g = apply(four(), "startStrategy");
  const [a, b, c, d] = ids(g);
  [[1, b], [2, c], [3, d], [4, a], [5, b], [6, c], [7, d], [8, a]]
    .forEach(([n, p]) => { g = apply(g, "takeCard", n, p); });
  assert.equal(pickOrder(g).now, null, "picking is over after 8 cards");
  for (const p of g.players) assert.equal(g.cards.filter(x => x.holder === p.id).length, 2);
  g = apply(g, "startAction");
  assert.deepEqual(g.cards.map(x => x.tg), [0, 0, 0, 0, 0, 0, 0, 0]);
});

test("3 players: two each, the 2 unpicked cards gain a TG for next round", () => {
  let g = apply(newGame({ players: [{ name: "A" }, { name: "B" }, { name: "C" }] }), "startStrategy");
  const [a, b, c] = ids(g);
  [[1, a], [2, b], [3, c], [4, a], [5, b], [6, c]].forEach(([n, p]) => { g = apply(g, "takeCard", n, p); });
  assert.equal(pickOrder(g).now, null);
  g = apply(g, "startAction");
  assert.deepEqual(g.cards.map(x => x.tg), [0, 0, 0, 0, 0, 0, 1, 1]);
  g = apply(g, "nextRound");
  g = apply(g, "takeCard", 8, a);
  assert.equal(g.cards[7].tg, 0);
  assert.match(g.log[0].msg, /\+1 TG/);
});

test("5+ players take one card each", () => {
  let g = apply(newGame({ players: [{}, {}, {}, {}, {}] }), "startStrategy");
  ids(g).forEach((p, i) => { g = apply(g, "takeCard", i + 1, p); });
  assert.equal(pickOrder(g).now, null);
});

test("action order follows initiative; Naalu goes first; passing skips", () => {
  let g = apply(four(), "startStrategy");
  const [a, b, c, d] = ids(g);
  for (const [n, p] of [[1, b], [8, c], [3, d], [4, a], [5, b], [6, c], [7, d], [2, a]])
    g = apply(g, "takeCard", n, p);
  g = apply(g, "startAction");
  assert.deepEqual(turnOrder(g).map(p => p.name), ["C", "B", "A", "D"]);
  assert.equal(turnInfo(g).now.name, "C");
  assert.equal(turnInfo(g).next.name, "B");
  g = apply(g, "pass", b);
  assert.equal(turnInfo(g).next.name, "A");
  g = apply(g, "endTurn"); assert.equal(turnInfo(g).now.name, "A");
  g = apply(g, "endTurn"); assert.equal(turnInfo(g).now.name, "D");
  g = apply(g, "endTurn"); assert.equal(turnInfo(g).now.name, "C", "wraps past passed B");
  for (const p of [a, c, d]) g = apply(g, "pass", p);
  assert.equal(g.active, null);
});

test("score adds publics, secrets, custodians, VP laws and manual", () => {
  let g = four();
  const [a] = ids(g);
  g = apply(g, "revealPublic", "sway");
  g = apply(g, "revealPublic", "golden");
  g = apply(g, "togglePublic", "sway", a);
  g = apply(g, "togglePublic", "golden", a);
  g = apply(g, "scoreSecret", a, "seat");
  g = apply(g, "custodians", a);
  g = apply(g, "passLaw", "shard", a);
  g = apply(g, "passLaw", "fleetregs");
  g = apply(g, "adjust", a, 1);
  assert.deepEqual(score(g, a), { public: 3, secret: 1, custodians: 1, laws: 1, other: 1, total: 7 });
});

test("undo steps back and keeps history bounded", () => {
  let g = four();
  const [a] = ids(g);
  g = apply(g, "adjust", a, 1);
  g = apply(g, "adjust", a, 1);
  g = undo(g);
  assert.equal(score(g, a).total, 1);
  for (let i = 0; i < 40; i++) g = apply(g, "adjust", a, 1);
  assert.equal(g.undo.length, 20);
  assert.equal(g.undo[0].undo, undefined, "undo snapshots don't nest");
});

test("draft links decode to players with faction offers", () => {
  const payload = { v: 1, pok: 1, codex: 1, players: [
    { name: "TAKTAK", picks: ["Council Keleres", "Nomad", "sol"], speaker: false },
    { name: "FUSS", picks: ["ab"], speaker: true } ] };
  const hash = "#" + btoa(JSON.stringify(payload)).replace(/\+/g, "-").replace(/\//g, "_");
  const d = decodeDraft(hash);
  assert.deepEqual(d.exp, { pok: true, codex: true });
  assert.deepEqual(d.players[0].offers, ["ck", "no"]);
  assert.equal(d.players[1].faction, "ab");
  const g = newGame(d);
  assert.equal(g.speaker, g.players[1].id);
});
