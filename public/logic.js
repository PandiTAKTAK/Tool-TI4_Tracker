/* Game state and the rules for moving it along. Pure functions over a plain
 * object, so the same code runs in the browser and under `node test/`.
 *
 * One game is one Firestore document shaped like newGame() below. Every
 * change goes through apply(game, action, ...args): it clones the game, pushes
 * the previous state onto `undo`, runs the action and stamps a log line. The
 * phone sends actions; the TV only ever reads.
 */
import { STRATEGY, PUBLIC_BY_ID, SECRET_BY_ID, LAW_BY_ID, factionByAny } from "./data.js";

export const PHASES = ["setup", "strategy", "action", "status", "agenda"];
export const PHASE_LABEL = { setup: "Setup", strategy: "Strategy phase",
  action: "Action phase", status: "Status phase", agenda: "Agenda phase" };
const UNDO_DEPTH = 20;
const LOG_DEPTH = 30;

export const uid = (n = 6) => Array.from(crypto.getRandomValues(new Uint8Array(n)),
  b => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");

export function newGame({ name = "", exp = { pok: true, codex: true }, vpTarget = 10,
  players = [] } = {}) {
  const ps = players.map((p, i) => ({ id: uid(4), name: p.name || `Player ${i + 1}`,
    faction: p.faction || null, colour: p.colour || null, offers: p.offers || [],
    passed: false, adjust: 0 }));
  const speaker = ps[Math.max(0, players.findIndex(p => p.speaker))];
  return {
    v: 1, name, exp, vpTarget, round: 1, phase: "setup",
    players: ps, speaker: speaker ? speaker.id : null, custodians: null,
    cards: STRATEGY.map(() => ({ holder: null, played: false, tg: 0 })),
    active: null, publics: [], secrets: [], laws: [],
    log: [], undo: [], createdAt: Date.now(), updatedAt: Date.now(),
  };
}

/* ------------------------------------------------------------ derived data */
export const player = (g, id) => g.players.find(p => p.id === id) || null;
export const cardsOf = (g, id) => g.cards.map((c, i) => ({ ...c, n: i + 1 }))
  .filter(c => c.holder === id);
const hasZero = p => !!(factionByAny(p.faction) || {}).zero;

/* Initiative is the lowest strategy card held, or 0 with the Naalu token. */
export function initiative(g, p) {
  if (hasZero(p)) return 0;
  const held = cardsOf(g, p.id);
  return held.length ? Math.min(...held.map(c => c.n)) : 99;
}

/* Seat order starting from the speaker -- strategy phase and agenda voting. */
export function fromSpeaker(g) {
  const i = Math.max(0, g.players.findIndex(p => p.id === g.speaker));
  return [...g.players.slice(i), ...g.players.slice(0, i)];
}

/* Order the players act in during the action phase. */
export const turnOrder = g => [...g.players].sort((a, b) => initiative(g, a) - initiative(g, b)
  || g.players.indexOf(a) - g.players.indexOf(b));

/* Cards each player takes: 2 each at 3-4 players, otherwise 1. */
export const cardsPerPlayer = g => (g.players.length <= 4 ? 2 : 1);

/* Who picks next in the strategy phase, and who after them. */
export function pickOrder(g) {
  const seq = [];
  for (let r = 0; r < cardsPerPlayer(g); r++) seq.push(...fromSpeaker(g));
  const taken = g.cards.filter(c => c.holder).length;
  return { now: seq[taken] || null, next: seq[taken + 1] || null };
}

/* The next player still in the round after `fromId`, in initiative order. */
export function nextActive(g, fromId) {
  const order = turnOrder(g);
  const start = order.findIndex(p => p.id === fromId);
  for (let k = 1; k <= order.length; k++) {
    const p = order[(start + k) % order.length];
    if (!p.passed) return p;
  }
  return null;
}

/* Whose turn it is and who is up after them. */
export function turnInfo(g) {
  if (g.phase === "strategy") return pickOrder(g);
  if (g.phase !== "action") return { now: null, next: null };
  const now = player(g, g.active);
  const nxt = now ? nextActive(g, now.id) : null;
  return { now, next: nxt && now && nxt.id !== now.id ? nxt : null };
}

/* VP broken down by source; total is what the TV shows. */
export function score(g, id) {
  const pub = g.publics.filter(o => o.scored.includes(id))
    .reduce((s, o) => s + (PUBLIC_BY_ID[o.id] ? PUBLIC_BY_ID[o.id].vp : 1), 0);
  const sec = g.secrets.filter(s => s.pid === id).length;
  const cus = g.custodians === id ? 1 : 0;
  const law = g.laws.filter(l => l.holder === id)
    .reduce((s, l) => s + ((LAW_BY_ID[l.id] || {}).vp || 0), 0);
  const p = player(g, id);
  const other = p ? p.adjust || 0 : 0;
  return { public: pub, secret: sec, custodians: cus, laws: law, other,
    total: pub + sec + cus + law + other };
}

/* ----------------------------------------------------------------- actions */
/* Each action mutates `g` (already a clone) and returns a log line, or null
   to stay out of the log. Throwing aborts the change. */
const A = {
  rename(g, name) { g.name = name; return null; },
  setTarget(g, vp) { g.vpTarget = vp; return null; },
  setExp(g, key, on) { g.exp = { ...g.exp, [key]: on }; return null; },

  addPlayer(g) {
    if (g.players.length >= 8) throw new Error("Eight players is the limit");
    g.players.push({ id: uid(4), name: `Player ${g.players.length + 1}`, faction: null,
      colour: null, offers: [], passed: false, adjust: 0 });
    if (!g.speaker) g.speaker = g.players[0].id;
    return null;
  },
  removePlayer(g, id) {
    g.players = g.players.filter(p => p.id !== id);
    g.cards.forEach(c => { if (c.holder === id) c.holder = null; });
    g.publics.forEach(o => { o.scored = o.scored.filter(x => x !== id); });
    g.secrets = g.secrets.filter(s => s.pid !== id);
    g.laws.forEach(l => { if (l.holder === id) l.holder = null; });
    if (g.speaker === id) g.speaker = g.players[0] ? g.players[0].id : null;
    if (g.custodians === id) g.custodians = null;
    if (g.active === id) g.active = null;
    return null;
  },
  editPlayer(g, id, patch) {
    const p = player(g, id);
    const allowed = ["name", "faction", "colour"];
    for (const k of allowed) if (k in patch) p[k] = patch[k];
    return null;
  },
  movePlayer(g, id, dir) {
    const i = g.players.findIndex(p => p.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= g.players.length) return null;
    [g.players[i], g.players[j]] = [g.players[j], g.players[i]];
    return null;
  },
  setSpeaker(g, id) { g.speaker = id; return `${player(g, id).name} is now speaker`; },

  /* --- round flow */
  startStrategy(g) {
    g.phase = "strategy"; g.active = null;
    return `Round ${g.round}: strategy phase`;
  },
  takeCard(g, n, id) {
    const c = g.cards[n - 1], p = player(g, id);
    if (c.holder) throw new Error(`${STRATEGY[n - 1].name} is already taken`);
    c.holder = id;
    const tg = c.tg; c.tg = 0;
    return `${p.name} takes ${STRATEGY[n - 1].name}` + (tg ? ` (+${tg} TG)` : "");
  },
  releaseCard(g, n) { g.cards[n - 1].holder = null; g.cards[n - 1].played = false; return null; },
  /* Unpicked cards gain a trade good once picking is over. */
  startAction(g) {
    g.cards.forEach(c => { if (!c.holder) c.tg += 1; });
    g.players.forEach(p => { p.passed = false; });
    g.phase = "action";
    const first = turnOrder(g)[0];
    g.active = first ? first.id : null;
    return `Action phase` + (first ? ` -- ${first.name} starts` : "");
  },
  setActive(g, id) { g.active = id; return null; },
  endTurn(g) {
    const now = player(g, g.active);
    const nxt = now ? nextActive(g, now.id) : turnOrder(g).find(p => !p.passed);
    g.active = nxt ? nxt.id : null;
    return null;
  },
  playCard(g, n) {
    const c = g.cards[n - 1];
    c.played = !c.played;
    if (!c.played) return null;
    const p = player(g, c.holder);
    return `${p ? p.name : "Someone"} plays ${STRATEGY[n - 1].name}`;
  },
  pass(g, id) {
    const p = player(g, id);
    p.passed = !p.passed;
    if (!p.passed) return `${p.name} un-passes`;
    if (g.active === id) {
      const nxt = nextActive(g, id);
      g.active = nxt ? nxt.id : null;
    }
    if (g.players.every(x => x.passed)) g.active = null;
    return `${p.name} passes`;
  },
  startStatus(g) { g.phase = "status"; g.active = null; return `Status phase`; },
  startAgenda(g) { g.phase = "agenda"; g.active = null; return `Agenda phase`; },
  nextRound(g) {
    g.round += 1;
    g.cards.forEach(c => { c.holder = null; c.played = false; });
    g.players.forEach(p => { p.passed = false; });
    g.phase = "strategy"; g.active = null;
    return `Round ${g.round}: strategy phase`;
  },
  setRound(g, r) { g.round = Math.max(1, r); return null; },
  setPhase(g, phase) { g.phase = phase; return null; },

  /* --- scoring */
  adjust(g, id, delta) {
    const p = player(g, id);
    p.adjust = (p.adjust || 0) + delta;
    return `${p.name} ${delta > 0 ? "+" : ""}${delta} VP`;
  },
  custodians(g, id) {
    g.custodians = g.custodians === id ? null : id;
    return g.custodians ? `${player(g, id).name} takes the custodians token` : null;
  },
  revealPublic(g, oid) {
    if (g.publics.some(o => o.id === oid)) return null;
    g.publics.push({ id: oid, scored: [] });
    return `Revealed: ${PUBLIC_BY_ID[oid].name}`;
  },
  hidePublic(g, oid) { g.publics = g.publics.filter(o => o.id !== oid); return null; },
  togglePublic(g, oid, id) {
    const o = g.publics.find(x => x.id === oid);
    const had = o.scored.includes(id);
    o.scored = had ? o.scored.filter(x => x !== id) : [...o.scored, id];
    return had ? null : `${player(g, id).name} scores ${PUBLIC_BY_ID[oid].name}`;
  },
  scoreSecret(g, id, sid) {
    if (g.secrets.some(s => s.id === sid)) throw new Error("That secret is already scored");
    g.secrets.push({ id: sid, pid: id, round: g.round });
    return `${player(g, id).name} scores secret: ${SECRET_BY_ID[sid].name}`;
  },
  unscoreSecret(g, sid) { g.secrets = g.secrets.filter(s => s.id !== sid); return null; },

  /* --- laws */
  passLaw(g, lid, holder = null, planet = "") {
    if (g.laws.some(l => l.id === lid)) throw new Error("That law is already in play");
    g.laws.push({ id: lid, holder, planet });
    const who = holder ? ` -- ${player(g, holder).name}` : "";
    return `Law passed: ${LAW_BY_ID[lid].name}${planet ? ` (${planet})` : ""}${who}`;
  },
  editLaw(g, lid, patch) {
    const l = g.laws.find(x => x.id === lid);
    if ("holder" in patch) l.holder = patch.holder;
    if ("planet" in patch) l.planet = patch.planet;
    return null;
  },
  repealLaw(g, lid) {
    g.laws = g.laws.filter(l => l.id !== lid);
    return `Law discarded: ${LAW_BY_ID[lid].name}`;
  },
};
export const ACTIONS = Object.keys(A);

/* Run one action on a copy of `game`; returns the new game. */
export function apply(game, action, ...args) {
  if (!A[action]) throw new Error(`Unknown action ${action}`);
  const { undo = [], ...rest } = game;
  const g = structuredClone(rest);
  const line = A[action](g, ...args);
  if (line) g.log = [{ t: Date.now(), msg: line }, ...(g.log || [])].slice(0, LOG_DEPTH);
  g.undo = [rest, ...undo].slice(0, UNDO_DEPTH);
  g.updatedAt = Date.now();
  return g;
}

/* Step back one change. */
export function undo(game) {
  const [prev, ...older] = game.undo || [];
  if (!prev) return game;
  return { ...prev, undo: older, updatedAt: Date.now() };
}

/* ----------------------------------------------------------- draft handoff */
/* The Trophy Hall's "Start game" link carries base64url JSON:
   { v:1, pok, codex, players:[{ name, picks:[slug|full name], speaker }] } */
export function decodeDraft(hash) {
  const raw = hash.replace(/^#/, "").replace(/-/g, "+").replace(/_/g, "/");
  const json = decodeURIComponent(escape(atob(raw)));
  const d = JSON.parse(json);
  if (!d || !Array.isArray(d.players)) throw new Error("Not a draft link");
  return {
    exp: { pok: d.pok !== 0 && d.pok !== false, codex: !!d.codex },
    players: d.players.slice(0, 8).map(p => {
      const offers = (p.picks || []).map(k => factionByAny(k)).filter(Boolean).map(f => f.slug);
      return { name: String(p.name || "").slice(0, 24), offers,
        faction: offers.length === 1 ? offers[0] : null, speaker: !!p.speaker };
    }),
  };
}
