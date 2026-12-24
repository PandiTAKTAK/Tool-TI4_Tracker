/* TI4 Table -- a live status screen for the TV, driven from a phone.
 *
 *   /            list of games, start a new one
 *   /tv          the TV: follows whichever game changed most recently
 *   /tv/<id>     the TV pinned to one game
 *   /c/<id>      the phone controller (editors only)
 *   /s/<id>      post-game stats: VP timeline, turns, full history, downloads
 *   /new#<draft> start a game from a Trophy Hall draft link
 *
 * Every screen re-renders from the game document on each snapshot. The
 * controller sends named actions (logic.js) through store.update, which runs
 * them inside a transaction, so the TV and any other phone see the result
 * within a second.
 */
import { store, LOCAL } from "./store.js";
import { FACTIONS, factionBySlug, factionIcon, COLOURS, colourHex, STRATEGY, PUBLICS,
  SECRETS, LAWS, PUBLIC_BY_ID, SECRET_BY_ID, LAW_BY_ID, inPlay } from "./data.js";
import { newGame, apply, undo, uid, player, cardsOf, turnOrder, turnInfo, fromSpeaker,
  pickOrder, cardsPerPlayer, score, notesOf, notesHeld, decodeDraft,
  vpByRound, turnStats, describe, historyCsv, PHASES, PHASE_LABEL } from "./logic.js";

/* ---------------------------------------------------------------- helpers */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const attr = v => esc(JSON.stringify(v));
const app = $("#app");

function toast(msg, err = false) {
  const t = $("#toast");
  t.textContent = msg; t.className = err ? "err" : ""; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2600);
}
function go(path) { history.pushState(null, "", path); route(); }

/* Seat colour, falling back to a distinct colour per seat. */
const pColour = (g, p) => p.colour ? colourHex(p.colour) : COLOURS[g.players.indexOf(p) % COLOURS.length].hex;
const fac = p => factionBySlug[p.faction] || null;
const icon = (p, cls = "") => p && p.faction
  ? `<img class="${cls}" src="${factionIcon(p.faction)}" alt="">` : "";
const facName = p => fac(p) ? fac(p).full : "No faction yet";

/* Hooks for whichever screen is showing; route() clears them. */
const current = {};
let unsub = () => {};
let user = null;
store.onUser(u => { user = u; if (current.authRender) current.authRender(); });

/* ================================================================= router */
function route() {
  unsub(); unsub = () => {};
  Object.keys(current).forEach(k => delete current[k]);
  const [, a, b] = location.pathname.split("/");
  document.body.className = "";
  if (a === "tv") return tvView(b || null);
  if ((a === "c" || a === "control") && b) return controlView(b);
  if (a === "s" && b) return statsView(b);
  if (a === "new") return newFromDraft();
  return homeView();
}
window.addEventListener("popstate", route);
document.addEventListener("click", e => {
  const a = e.target.closest("a[data-nav]");
  if (a) { e.preventDefault(); go(a.getAttribute("href")); }
});

/* =================================================================== HOME */
function homeView() {
  document.title = "TI4 Table";
  let games = [];
  const render = () => {
    const signedIn = !!user, editor = user && user.editor;
    app.innerHTML = `<div class="home">
      <h1>TI4 Table</h1>
      <p class="lede">Put <a href="/tv" data-nav>/tv</a> on the television; it follows the game
        you last touched. Run the game from your phone with the controller.
        ${LOCAL ? "<br><b>Local mode</b> -- games are saved in this browser only." : ""}</p>
      <div class="row" style="margin-bottom:1.5rem">
        ${editor ? `<button class="btn gold" id="new">New game</button>` : ""}
        <a class="btn" href="/tv" data-nav>Open TV view</a>
        ${LOCAL ? "" : signedIn
          ? `<span class="muted grow">${esc(user.name)}${editor ? "" : " -- not an editor"}</span>
             <button class="btn ghost sm" id="out">Sign out</button>`
          : `<button class="btn" id="in">Sign in to run a game</button>`}
      </div>
      <div class="sec"><h2>Games</h2><div class="glist">
      ${games.length ? games.map(g => `<div class="grow-item">
          <div class="icons">${(g.players || []).map(p => icon(p)).join("")}</div>
          <div class="t"><b>${esc(g.name || "Untitled game")}</b>
            <span>Round ${g.round} · ${PHASE_LABEL[g.phase] || ""} · ${new Date(g.updatedAt).toLocaleString()}</span></div>
          <a class="btn sm" href="/s/${g.id}" data-nav>Stats</a>
          <a class="btn sm" href="/tv/${g.id}" data-nav>TV</a>
          ${editor ? `<a class="btn sm gold" href="/c/${g.id}" data-nav>Control</a>
            <button class="btn sm ghost warn" data-del="${g.id}" data-name="${esc(g.name || "Untitled game")}" aria-label="Delete game">✕</button>` : ""}
        </div>`).join("") : `<p class="empty">No games yet.</p>`}
      </div></div></div>`;
    $("#new") && ($("#new").onclick = () => createGame(newGame({
      name: defaultName(), players: [{}, {}, {}, {}] }), "setup"));
    $("#in") && ($("#in").onclick = () => store.signIn().catch(e => toast(e.message, true)));
    $("#out") && ($("#out").onclick = () => store.signOut());
    app.querySelectorAll("[data-del]").forEach(b => {
      b.onclick = () => deleteGame(b.dataset.del, b.dataset.name);
    });
  };
  current.authRender = render;
  unsub = store.watchRecent(list => { games = list; render(); }, e => toast(e.message, true));
  render();
}
const defaultName = () => "Game night " + new Date().toLocaleDateString("en-GB");

/* Permanent: the TV moves on to the next most recent game. */
async function deleteGame(id, name) {
  if (!confirm(`Delete "${name}"? This can't be undone.`)) return;
  if (location.pathname !== "/") go("/");
  try { await store.remove(id); toast(`Deleted ${name}`); }
  catch (e) { toast(e.message, true); }
}

async function createGame(game, tab) {
  const id = uid(6);
  try {
    await store.create(id, game);
    go(`/c/${id}${tab ? `?tab=${tab}` : ""}`);
  } catch (e) { toast(e.message, true); }
}

/* Draft handoff from the Trophy Hall: /new#<base64url JSON>. */
function newFromDraft() {
  let draft;
  try { draft = decodeDraft(location.hash); }
  catch { app.innerHTML = `<div class="home"><h1>TI4 Table</h1><p class="lede">That draft link
    couldn't be read. <a href="/" data-nav>Start a game by hand</a> instead.</p></div>`; return; }
  const render = () => {
    const editor = user && user.editor;
    app.innerHTML = `<div class="home"><h1>New game from draft</h1>
      <p class="lede">${draft.players.length} players, factions offered from the Trophy Hall draft.
        You'll pick each player's faction on the next screen.</p>
      <div class="stack" style="margin-bottom:1.5rem">${draft.players.map(p => `<div class="grow-item">
        <div class="t"><b>${esc(p.name)}${p.speaker ? " ★" : ""}</b>
        <span>${p.offers.map(s => factionBySlug[s].name).join(" · ") || "No offers"}</span></div></div>`).join("")}</div>
      ${editor ? `<button class="btn gold big" id="go">Create game</button>`
        : user ? `<p class="hint">${esc(user.name)} isn't an editor, so can't create games.</p>`
        : `<button class="btn gold big" id="in">Sign in to create the game</button>`}</div>`;
    $("#go") && ($("#go").onclick = () => {
      history.replaceState(null, "", "/");
      createGame(newGame({ name: defaultName(), ...draft }), "setup");
    });
    $("#in") && ($("#in").onclick = () => store.signIn().catch(e => toast(e.message, true)));
  };
  current.authRender = render;
  render();
}

/* ===================================================================== TV */
function tvView(pinned) {
  document.body.className = "tv";
  document.title = "TI4 Table -- TV";
  const show = (id, g) => {
    if (!g) {
      app.innerHTML = `<div class="tv-empty"><div><div class="k muted">TI4 Table</div>
        <p>${pinned ? "This game no longer exists." : "Waiting for a game to start…"}</p></div></div>`;
      return;
    }
    app.innerHTML = tvHtml(g, id);
    fitTv();
  };
  if (pinned) unsub = store.watchGame(pinned, g => show(pinned, g), e => toast(e.message, true));
  else unsub = store.watchRecent(list => show(list[0] && list[0].id, list[0] || null),
    e => toast(e.message, true));
}

/* Scale each column's type to the biggest size that still fits its height, so a
   quiet board reads large and a busy one never gets cut off. */
function fitTv() {
  document.querySelectorAll(".tv .fit").forEach(el => {
    const fits = k => {
      el.style.setProperty("--k", k);
      return el.scrollHeight <= el.clientHeight + 1
        && (k <= 1 || [...el.querySelectorAll(".nm,.secret b")].every(n => n.scrollWidth <= n.clientWidth + 1));
    };
    let lo = 0.5, hi = 1.6;
    if (fits(hi)) return;
    for (let i = 0; i < 7; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
    fits(lo);
  });
}
addEventListener("resize", fitTv);
if (document.fonts) document.fonts.addEventListener("loadingdone", fitTv);

/* Notes a player holds: named, or just a count with face-up ones still named. */
function tvNotes(g, p) {
  const held = notesHeld(g, p.id);
  const hidden = g.notesMode === "count" ? held.filter(n => !n.up) : [];
  const pills = held.filter(n => !hidden.includes(n)).map(n => { const o = player(g, n.owner);
    return `<span class="note" style="--c:${pColour(g, o)}">${icon(o) || esc(o.name)} ${esc(n.short)}</span>`; }).join("");
  const count = hidden.length ? `<span class="note count"><img src="/icons/general/promissory.png" alt="">${hidden.length}</span>` : "";
  return pills || count ? `<div class="notes">${pills}${count}</div>` : "";
}

function tvHtml(g) {
  const { now, next } = turnInfo(g);
  const ordered = g.phase === "action" ? turnOrder(g) : fromSpeaker(g);
  const scores = Object.fromEntries(g.players.map(p => [p.id, score(g, p.id).total]));
  const lead = Math.max(0, ...Object.values(scores));
  const winner = g.players.find(p => scores[p.id] >= g.vpTarget);
  const speaker = player(g, g.speaker);
  const turnLabel = g.phase === "strategy" ? "Picking" : "Now";

  const turn = now ? `<div class="tv-now">${icon(now)}<div><div class="k" style="font-size:.62em;color:var(--muted)">${turnLabel}</div>
      <div class="who" style="color:${pColour(g, now)}">${esc(now.name)}</div></div></div>
      ${next ? `<div class="tv-next">Next ${icon(next)}<b>${esc(next.name)}</b></div>` : ""}`
    : `<div class="tv-now"><div class="who">${g.phase === "action" ? "All passed" : esc(PHASE_LABEL[g.phase])}</div></div>`;

  const players = ordered.map(p => {
    const s = scores[p.id];
    const held = cardsOf(g, p.id);
    const secrets = g.secrets.filter(x => x.pid === p.id).length;
    const cls = ["pl", now && now.id === p.id && "is-now", g.phase === "action" && p.passed && "is-passed",
      s === lead && s > 0 && "is-lead"].filter(Boolean).join(" ");
    return `<div class="${cls}" style="--c:${pColour(g, p)}">
      ${icon(p, "ic") || `<span class="noic"></span>`}
      <div class="who" style="min-width:0"><div class="nm">${esc(p.name)}</div>
        <div class="chips">${held.map(c => `<span class="chip${c.played ? " done" : ""}" style="--sc:${STRATEGY[c.n - 1].hex}">${c.n}</span>`).join("")}
          ${fac(p) && fac(p).zero ? `<span class="chip" style="--sc:#cfd6e0">0</span>` : ""}
          ${g.speaker === p.id ? `<span class="badge spk">Speaker</span>` : ""}
          ${now && now.id === p.id ? `<span class="badge now">${turnLabel}</span>` : ""}
          ${next && next.id === p.id ? `<span class="badge next">Next</span>` : ""}
          ${g.phase === "action" && p.passed ? `<span class="badge pass">Passed</span>` : ""}
          ${secrets ? `<span class="sec-count"><img src="/icons/general/secret.png" alt="">${secrets}</span>` : ""}
        </div></div>
      <div class="vp"><b>${s}</b></div>
      ${tvNotes(g, p)}
      <div class="bar"><i style="width:${Math.min(100, s / g.vpTarget * 100)}%"></i></div></div>`;
  }).join("");

  const cards = STRATEGY.map((sc, i) => {
    const c = g.cards[i], h = player(g, c.holder);
    const cls = ["sc", c.played && "played", !h && g.phase === "action" && "free"].filter(Boolean).join(" ");
    return `<div class="${cls}" style="--sc:${sc.hex}">
      <div class="sc-head"><b>${sc.n}</b><span>${sc.name}</span></div>
      <div class="sc-holder" ${h ? `style="--pc:${pColour(g, h)}"` : ""}>${h ? `${icon(h)}<b>${esc(h.name)}</b>` : `<span class="none">Unclaimed</span>`}
        ${c.tg ? `<span class="sc-tg"><img src="/icons/general/tg.png" alt="">${c.tg}</span>` : ""}</div>
      <div class="sc-txt"><div><b>1st</b> ${esc(sc.short[0])}</div><div><b>2nd</b> ${esc(sc.short[1])}</div></div></div>`;
  }).join("");

  const dots = ids => ids.map(id => player(g, id)).filter(Boolean)
    .map(p => `<span class="dot" style="--c:${pColour(g, p)}" title="${esc(p.name)}">${icon(p)}</span>`).join("");
  const objs = stage => {
    const list = g.publics.filter(o => (PUBLIC_BY_ID[o.id] || {}).stage === stage);
    return list.length ? list.map(o => { const d = PUBLIC_BY_ID[o.id];
      return `<div class="obj s${stage}"><div class="t">${esc(d.text)}<b>${esc(d.name)}</b></div><div class="dots">${dots(o.scored)}</div></div>`; }).join("")
      : `<div class="empty">None revealed yet</div>`;
  };
  const secrets = g.secrets.length ? g.secrets.map(s => { const p = player(g, s.pid), d = SECRET_BY_ID[s.id];
    return p && d ? `<div class="secret" style="--c:${pColour(g, p)}">${icon(p)}<b>${esc(d.name)}</b></div>` : ""; }).join("")
    : `<div class="empty">No secrets scored yet</div>`;
  const laws = g.laws.length ? g.laws.map(l => { const d = LAW_BY_ID[l.id], h = player(g, l.holder);
    const el = [l.planet && esc(l.planet), h && `${icon(h)}${esc(h.name)}`].filter(Boolean).join(" · ");
    return `<div class="law"><b>${esc(d.name)}</b><span class="el" ${h ? `style="--pc:${pColour(g, h)}"` : ""}>${el}${d.vp ? ` (+${d.vp} VP)` : ""}</span>
      <span class="t">${esc(d.text)}</span></div>`; }).join("") : "";

  return `<div class="tv">
    <header class="tv-top">
      <div class="tv-box tv-round"><span class="k">Round</span><b>${g.round}</b></div>
      <div class="tv-box tv-phase"><span class="k">${esc(g.name || "")}</span><b>${esc(PHASE_LABEL[g.phase])}</b></div>
      <div class="tv-box tv-turn" style="--turn:${now ? pColour(g, now) : "var(--gold)"}">${turn}</div>
      <div class="tv-box tv-speaker"><span class="k">Speaker</span><b>${speaker ? esc(speaker.name) : "--"}</b></div>
      <div class="tv-box tv-target"><span class="k">Playing to</span><b>${g.vpTarget} VP</b></div>
    </header>
    <main class="tv-grid">
      <section class="tv-col fit"><div class="tv-players${g.players.length > 4 ? " two" : ""}" style="--rows:${Math.ceil(g.players.length / 2)}">${players}</div>
        ${g.laws.length ? `<div class="tv-h"><img src="/icons/general/agenda.png" alt="">Laws in play</div>
        <div class="tv-laws${g.laws.length > 2 ? " dense" : ""}">${laws}</div>` : ""}</section>
      <section class="tv-col fit">
        <div class="tv-h"><img src="/icons/general/public1.png" alt="">Stage I · 1 VP</div>${objs(1)}
        <div class="tv-h"><img src="/icons/general/public2.png" alt="">Stage II · 2 VP</div>${objs(2)}
        <div class="tv-h"><img src="/icons/general/secret.png" alt="">Secrets scored</div><div class="secrets${g.secrets.length > 4 ? " many" : ""}">${secrets}</div>
      </section>
    </main>
    <section class="tv-cards">${cards}</section>
    <footer class="tv-log">${(g.log || []).slice(0, 3).map((l, i) => i ? `<span>${esc(l.msg)}</span>` : `<b>${esc(l.msg)}</b>`).join("")}
      <span class="url">${esc(location.host)}/tv</span></footer>
    ${winner ? `<div class="tv-win"><div>${icon(winner)}<h1>${esc(winner.name)}</h1><p>${esc(facName(winner))} · ${scores[winner.id]} VP</p></div></div>` : ""}
  </div>`;
}

/* ================================================================== STATS */
function statsView(id) {
  document.title = "TI4 Table -- Stats";
  app.innerHTML = `<div class="loading k">Loading…</div>`;
  unsub = store.watchGame(id, g => {
    if (!g) { app.innerHTML = `<div class="home"><p class="lede">Game not found. <a href="/" data-nav>All games</a></p></div>`; return; }
    app.innerHTML = statsHtml(g, id);
    const file = (g.name || "game").replace(/[^\w-]+/g, "-").toLowerCase();
    if ($("#csv")) $("#csv").onclick = () => download(`ti4-${file}.csv`, "\ufeff" + historyCsv(g), "text/csv");
    $("#json").onclick = () => { const { undo: _, ...rest } = g;
      download(`ti4-${file}.json`, JSON.stringify({ id, ...rest }, null, 1), "application/json"); };
    hoverChart(g);
  }, e => toast(e.message, true));
}
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const mins = ms => ms >= 36e5 ? `${Math.floor(ms / 36e5)}h ${Math.round(ms % 36e5 / 6e4)}m` : `${Math.round(ms / 6e4)}m`;

/* Rounds get equal width and actions are evenly spaced within them, so a
   dinner break doesn't stretch the chart. */
const CH = { w: 1000, h: 420, l: 34, r: 120, t: 14, b: 34 };
function chartPoints(g) {
  const ev = (g.history || []).filter(e => e.ph !== "setup");
  const rounds = [...new Set(ev.map(e => e.r))].sort((a, b) => a - b);
  const bw = (CH.w - CH.l - CH.r) / Math.max(1, rounds.length);
  const seen = {}, size = {};
  ev.forEach(e => { size[e.r] = (size[e.r] || 0) + 1; });
  let vp = ((g.history || []).find(e => e.vp) || {}).vp || {};
  const pts = ev.map(e => {
    if (e.vp) vp = e.vp;
    seen[e.r] = (seen[e.r] || 0) + 1;
    return { e, vp, x: CH.l + bw * (rounds.indexOf(e.r) + seen[e.r] / size[e.r]) };
  }).sort((a, b) => a.x - b.x);
  return { rounds, bw, pts };
}
function chartSvg(g) {
  const { rounds, bw, pts } = chartPoints(g);
  const all = pts.flatMap(p => Object.values(p.vp));
  const top = Math.max(g.vpTarget, ...all), low = Math.min(0, ...all);
  const y = v => CH.h - CH.b - (v - low) / (top - low) * (CH.h - CH.t - CH.b);
  const n = g.players.length, end = pts[pts.length - 1];
  const grid = Array.from({ length: Math.floor((top - low) / 2) + 1 }, (_, i) => low + i * 2).map(v =>
    `<line x1="${CH.l}" x2="${CH.w - CH.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${CH.l - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join("");
  const bands = rounds.map((r, i) => `${i ? `<line x1="${CH.l + i * bw}" x2="${CH.l + i * bw}" y1="${CH.t}" y2="${CH.h - CH.b}" stroke="var(--line)"/>` : ""}
    <text x="${CH.l + (i + .5) * bw}" y="${CH.h - 10}" text-anchor="middle">Round ${r}</text>`).join("");
  /* Tied players would hide each other: nudge each line by a couple of pixels. */
  const off = i => (i - (n - 1) / 2) * 2.5;
  const lines = g.players.map((p, i) => {
    let last = 0, d = `M${CH.l} ${y(0) + off(i)}`;
    pts.forEach(q => { const v = q.vp[p.id] ?? 0; if (v !== last) { d += `H${q.x.toFixed(1)}V${(y(v) + off(i)).toFixed(1)}`; last = v; } });
    return `<path d="${d}H${CH.w - CH.r}" fill="none" stroke="${pColour(g, p)}" stroke-width="2" stroke-linejoin="round"/>`;
  }).join("");
  const ends = g.players.map((p, i) => ({ p, v: end.vp[p.id] ?? 0, at: y(end.vp[p.id] ?? 0) + off(i) })).sort((a, b) => a.at - b.at);
  ends.forEach((e, i) => { if (i) e.ly = Math.max(e.at, ends[i - 1].ly + 17); else e.ly = e.at; });
  for (let i = ends.length - 1, max = CH.h - CH.b; i >= 0; i--, max -= 17) ends[i].ly = Math.min(ends[i].ly, max);
  const labels = ends.map(e => `<circle cx="${CH.w - CH.r}" cy="${e.at}" r="4" fill="${pColour(g, e.p)}"/>
    <text class="end" x="${CH.w - CH.r + 12}" y="${e.ly + 5}">${e.v} ${esc(e.p.name.slice(0, 12))}</text>`).join("");
  return `<svg viewBox="0 0 ${CH.w} ${CH.h}" role="img" aria-label="Victory points by round for each player">${grid}${bands}
    <line x1="${CH.l}" x2="${CH.w - CH.r}" y1="${y(g.vpTarget)}" y2="${y(g.vpTarget)}" stroke="var(--gold)" stroke-dasharray="5 5"/>
    ${lines}${labels}<line id="cross" y1="${CH.t}" y2="${CH.h - CH.b}" stroke="var(--text)" hidden/></svg><div class="tip" hidden></div>`;
}
function hoverChart(g) {
  const svg = $(".chart svg"), tip = $(".tip"), cross = $("#cross");
  if (!svg) return;
  const { pts } = chartPoints(g);
  const hide = () => { tip.hidden = true; cross.setAttribute("hidden", ""); };
  svg.onpointerleave = hide;
  svg.onpointermove = svg.onpointerdown = ev => {
    const box = svg.getBoundingClientRect(), x = (ev.clientX - box.left) / box.width * CH.w;
    if (x < CH.l || x > CH.w - CH.r + 8) return hide();
    const q = pts.reduce((a, b) => Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a);
    cross.setAttribute("x1", q.x); cross.setAttribute("x2", q.x); cross.removeAttribute("hidden");
    tip.innerHTML = `<b>Round ${q.e.r}</b><p class="hint">${esc(describe(g, q.e))}</p>${[...g.players]
      .sort((a, b) => (q.vp[b.id] ?? 0) - (q.vp[a.id] ?? 0)).map(p =>
        `<div><span><i style="--c:${pColour(g, p)}"></i>${esc(p.name)}</span><b>${q.vp[p.id] ?? 0}</b></div>`).join("")}`;
    tip.hidden = false;
    const px = q.x / CH.w * box.width;
    tip.style.left = `${px > box.width / 2 ? Math.max(0, px - 225) : px + 25}px`;
  };
}

function statsHtml(g, id) {
  const hist = g.history || [], rounds = vpByRound(g), turns = turnStats(g);
  const ranked = [...g.players].sort((a, b) => score(g, b.id).total - score(g, a.id).total);
  const sec = (t, h) => `<div class="sec"><h2>${t}</h2>${h}</div>`;
  const name = p => `<span style="display:inline-flex;align-items:center;gap:.4rem"><i style="width:10px;height:10px;background:${pColour(g, p)}"></i>${esc(p.name)}</span>`;
  const table = (head, rows, cls = "") => `<div class="scrollx"><table class="tbl ${cls}"><thead><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
  const standings = table(["Player", "VP", "Public", "Secret", "Custodians", "Laws", "Support", "Other", "Turns", "Turn time", "Average turn"], ranked.map(p => {
    const s = score(g, p.id), t = turns[p.id];
    return `<tr>${[name(p), `<b>${s.total}</b>`, s.public, s.secret, s.custodians, s.laws, s.notes, s.other,
      t.turns || "–", t.turns ? mins(t.ms) : "–", t.turns ? `${(t.ms / t.turns / 6e4).toFixed(1)}m` : "–"].map(c => `<td>${c}</td>`).join("")}</tr>`; }));
  const byRound = () => table(["Player", ...rounds.map(r => `Round ${r.round}`)], ranked.map(p =>
    `<tr><td>${name(p)}</td>${rounds.map(r => `<td>${r.vp[p.id] ?? 0}</td>`).join("")}</tr>`));
  const late = hist.length && !(hist[0].a === "startStrategy" && hist[0].ph === "setup");
  return `<div class="stats"><div class="row" style="margin-bottom:.8rem"><a class="btn sm ghost" href="/" data-nav>‹</a>
      <h1 class="grow">${esc(g.name || "Untitled game")}</h1>
      ${hist.length ? `<button class="btn sm" id="csv">Download CSV</button>` : ""}<button class="btn sm" id="json">Download JSON</button></div>
    ${rounds.length ? `${late ? `<p class="hint">History starts part-way through this game, in round ${hist[0].r}.</p>` : ""}
      ${sec("Victory points", `<div class="legend">${g.players.map(p => `<span style="--c:${pColour(g, p)}"><i></i>${icon(p)}${esc(p.name)}</span>`).join("")}</div>
        <div class="chart">${chartSvg(g)}</div>`)}
      ${sec("VP at the end of each round", byRound())}`
      : `<p class="hint">${hist.length || g.phase === "setup" ? "The timeline appears once round 1 starts." : "No history was recorded for this game, so there's no timeline."}</p>`}
    ${sec("Final score", standings + (hist.length ? `<p class="hint" style="margin-top:.5rem">Turn time runs from one End turn to the next, so it includes breaks.</p>` : ""))}
    ${hist.length ? sec(`History · ${hist.length} actions`, `<details><summary class="btn">Show every action</summary>${table(["Time", "Round", "Action"],
      hist.map(e => `<tr><td>${new Date(e.t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</td><td>${e.r}</td><td class="wrap">${esc(describe(g, e))}</td></tr>`), "left")}</details>`) : ""}</div>`;
}

/* ============================================================= CONTROLLER */
function controlView(id) {
  document.title = "TI4 Table -- Control";
  const ui = { tab: new URLSearchParams(location.search).get("tab") || "turn",
    secretPlayer: "", noteOwner: "", lawPick: "" };
  let game;

  /* Run an action against the latest stored game. */
  const act = (name, ...args) => store.update(id, g => apply(g, name, ...args))
    .catch(e => toast(e.message, true));
  current.act = act;

  const render = () => {
    if (!user || !user.editor) {
      app.innerHTML = `<div class="home"><h1>Controller</h1><p class="lede">${user
        ? `${esc(user.name)} isn't on the editors list.` : "Sign in with an editor account to run the game."}</p>
        ${user ? "" : `<button class="btn gold big" id="in">Sign in</button>`}</div>`;
      $("#in") && ($("#in").onclick = () => store.signIn().catch(e => toast(e.message, true)));
      return;
    }
    if (game === undefined) { app.innerHTML = `<div class="loading k">Loading…</div>`; return; }
    if (game === null) { app.innerHTML = `<div class="home"><p class="lede">Game not found. <a href="/" data-nav>All games</a></p></div>`; return; }
    /* Don't yank a text box out from under someone mid-typing. */
    const f = document.activeElement;
    if (f && f.matches("input[type=text],input[type=number]") && app.contains(f)) { ui.pending = true; return; }
    const y = scrollY;
    app.innerHTML = ctlHtml(game, ui, id);
    scrollTo(0, y);
  };
  current.authRender = render;
  current.ui = ui;
  current.rerender = render;
  current.undo = () => store.update(id, undo).catch(e => toast(e.message, true));
  current.remove = () => deleteGame(id, game ? game.name || "Untitled game" : id);
  unsub = store.watchGame(id, g => { game = g; current.game = g; render(); }, e => toast(e.message, true));
  render();
}

/* One delegated handler for the controller: data-act="name" data-args='[...]'.
   "$v" in args is replaced with the element's value (number if data-num). */
function argsFor(el) {
  const raw = JSON.parse(el.dataset.args || "[]");
  const v = el.type === "checkbox" ? el.checked : el.dataset.num !== undefined ? Number(el.value) : el.value;
  const sub = x => x === "$v" ? (v === "" ? null : v)
    : Array.isArray(x) ? x.map(sub)
    : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, sub(y)])) : x;
  return sub(raw);
}
app.addEventListener("click", e => {
  const el = e.target.closest("[data-act],[data-ui],[data-tab],[data-undo],[data-remove]");
  if (!el || !current.act || el.matches("select,input")) return;
  if (el.dataset.tab) { current.ui.tab = el.dataset.tab; current.rerender(); scrollTo(0, 0); return; }
  if (el.dataset.undo !== undefined) return current.undo();
  if (el.dataset.remove !== undefined) return current.remove();
  if (el.dataset.ui !== undefined) { Object.assign(current.ui, argsFor(el)[0]); current.rerender(); return; }
  if (el.dataset.confirm && !confirm(el.dataset.confirm)) return;
  current.act(el.dataset.act, ...argsFor(el));
});
app.addEventListener("change", e => {
  const el = e.target;
  if (!current.act || !el.matches("select,input")) return;
  if (el.dataset.ui !== undefined) { Object.assign(current.ui, argsFor(el)[0]); current.rerender(); return; }
  if (el.dataset.act) current.act(el.dataset.act, ...argsFor(el));
});
app.addEventListener("focusout", () => {
  if (current.ui && current.ui.pending) { current.ui.pending = false; setTimeout(() => current.rerender(), 0); }
});

const btn = (label, action, args = [], cls = "", extra = "") =>
  `<button class="btn ${cls}" data-act="${action}" data-args="${attr(args)}" ${extra}>${label}</button>`;
const pRow = (g, p, inner, cls = "") => `<div class="prow ${cls}" style="--c:${pColour(g, p)}">${icon(p)}
  <div class="nm"><b>${esc(p.name)}</b><span>${esc(facName(p))}</span></div>${inner}</div>`;
const playerOptions = (g, sel, blank = "") => (blank ? `<option value="">${blank}</option>` : "")
  + g.players.map(p => `<option value="${p.id}" ${p.id === sel ? "selected" : ""}>${esc(p.name)}</option>`).join("");

function ctlHtml(g, ui, id) {
  const tabs = [["turn", "Turn"], ["score", "Score"], ["obj", "Objectives"], ["notes", "Notes"], ["laws", "Laws"], ["setup", "Setup"]];
  const body = { turn: turnTab, score: scoreTab, obj: objTab, notes: notesTab, laws: lawsTab, setup: setupTab }[ui.tab] || turnTab;
  return `<div class="ctl">
    <div class="ctl-top"><a class="btn sm ghost" href="/" data-nav>‹</a>
      <div class="t"><b>${esc(g.name || "Untitled game")}</b><span>Round ${g.round} · ${PHASE_LABEL[g.phase]}</span></div>
      <button class="btn sm" data-undo ${(g.undo || []).length ? "" : "disabled"}>Undo</button>
      <a class="btn sm" href="/tv/${id}" target="_blank">TV</a></div>
    ${ui.tab === "setup" ? setupTab(g, id) : body(g, ui)}
    <nav class="tabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${ui.tab === k ? "on" : ""}">${l}</button>`).join("")}</nav>
  </div>`;
}

/* ----------------------------------------------------------------- turn */
function turnTab(g) {
  const sec = (title, html) => `<div class="sec"><h2>${title}</h2>${html}</div>`;
  const log = (g.log || []).length ? sec("Recent", `<div class="logl">${g.log.slice(0, 6).map(l => `<span>${esc(l.msg)}</span>`).join("")}</div>`) : "";
  const phaseFix = sec("Fix phase or round", `<div class="row">
    <select class="grow" data-act="setPhase" data-args='["$v"]'>${PHASES.map(p => `<option value="${p}" ${p === g.phase ? "selected" : ""}>${PHASE_LABEL[p]}</option>`).join("")}</select>
    <input type="number" min="1" style="width:5.5rem" value="${g.round}" data-num data-act="setRound" data-args='["$v"]' aria-label="Round"></div>`);

  if (g.phase === "setup") {
    const ready = g.players.length >= 3 && g.players.every(p => p.faction);
    return sec("Ready?", `<p class="hint">${ready ? "Everyone has a faction." : "Add players and pick factions on the <b>Setup</b> tab first."}
      Then start round 1 with the speaker picking first.</p>`)
      + btn("Start round 1 -- strategy phase", "startStrategy", [], "gold big") + phaseFix;
  }

  if (g.phase === "strategy") {
    const { now, next } = pickOrder(g);
    const picker = now ? now.id : null;
    const done = g.cards.filter(c => c.holder).length >= g.players.length * cardsPerPlayer(g);
    return sec("Picking", now ? `<div class="card now-card" style="--c:${pColour(g, now)}"><div class="who">${icon(now)}<div>
        <b>${esc(now.name)}</b><div class="hint">${next ? `Next: ${esc(next.name)}` : "Last pick"} · tap a card to give it to them</div></div></div></div>`
      : `<p class="hint">Everyone has picked.</p>`)
      + sec("Strategy cards", `<div class="pgrid">${STRATEGY.map((sc, i) => {
        const c = g.cards[i], h = player(g, c.holder);
        return h ? `<button class="scbtn taken" style="--sc:${sc.hex}" data-act="releaseCard" data-args="${attr([sc.n])}" data-confirm="Take ${esc(sc.name)} back from ${esc(h.name)}?">
            <b>${sc.n} ${sc.name}</b><span>${esc(h.name)}</span></button>`
          : `<button class="scbtn" style="--sc:${sc.hex}" data-act="takeCard" data-args="${attr([sc.n, picker])}" ${picker ? "" : "disabled"}>
            <b>${sc.n} ${sc.name}</b><span>${c.tg ? `${c.tg} TG on it` : "Free"}</span></button>`;
      }).join("")}</div>`)
      + btn("Start action phase", "startAction", [], `${done ? "gold" : ""} big`) + log + phaseFix;
  }

  if (g.phase === "action") {
    const { now, next } = turnInfo(g);
    const allPassed = g.players.every(p => p.passed);
    const mine = now ? cardsOf(g, now.id) : [];
    const unplayed = mine.filter(c => !c.played);
    const nowCard = now ? `<div class="card now-card stack" style="--c:${pColour(g, now)}">
        <div class="who">${icon(now)}<div><b>${esc(now.name)}</b><div class="hint">${next ? `Next: ${esc(next.name)}` : "Only player left"}</div></div></div>
        ${mine.map(c => btn(`${c.played ? "✓ Played" : "Play"} ${STRATEGY[c.n - 1].name}`, "playCard", [c.n], c.played ? "ghost" : "")).join("")}
        ${btn("End turn", "endTurn", [], "gold big")}
        ${btn(unplayed.length ? `Pass (${unplayed.length} card${unplayed.length > 1 ? "s" : ""} unplayed!)` : "Pass", "pass", [now.id],
          unplayed.length ? "warn" : "", unplayed.length ? `data-confirm="${esc(now.name)} hasn't played every strategy card. Pass anyway?"` : "")}
      </div>` : `<p class="hint">${allPassed ? "Everyone has passed." : "Nobody is active -- tap a player below."}</p>`;
    const order = turnOrder(g).map(p => pRow(g, p, `
        ${cardsOf(g, p.id).map(c => `<span class="chip${c.played ? " done" : ""}" style="--sc:${STRATEGY[c.n - 1].hex}" data-act="playCard" data-args="${attr([c.n])}">${c.n}</span>`).join("")}
        ${p.id !== g.active && !p.passed ? btn("Go", "setActive", [p.id], "sm") : ""}
        ${btn(p.passed ? "Passed" : "Pass", "pass", [p.id], `sm ${p.passed ? "" : "ghost"}`)}`,
      `${p.id === g.active ? "on" : ""} ${p.passed ? "dim" : ""}`)).join("");
    return sec("Now", nowCard) + sec("Turn order", `<div class="stack">${order}</div>`)
      + btn("Start status phase", "startStatus", [], `${allPassed ? "gold" : ""} big`) + log + phaseFix;
  }

  if (g.phase === "status") {
    return sec("Status phase", `<p class="hint">In initiative order, each player may score 1 public and 1 secret objective.
        Use the <b>Objectives</b> tab, and <b>Score</b> for anything else (Imperial, custodians).</p>`)
      + `<div class="stack">${btn("Agenda phase", "startAgenda", [], g.custodians ? "gold big" : "big")}
         ${btn(`Next round (${g.round + 1})`, "nextRound", [], g.custodians ? "big" : "gold big")}</div>`
      + (g.custodians ? "" : `<p class="hint" style="margin-top:.6rem">No custodians token taken yet, so there's no agenda phase.</p>`)
      + log + phaseFix;
  }

  /* agenda */
  return sec("Agenda phase", `<p class="hint">Vote in order from the speaker's left. Record any law that passes on the <b>Laws</b> tab.</p>`)
    + btn(`Next round (${g.round + 1})`, "nextRound", [], "gold big") + log + phaseFix;
}

/* ---------------------------------------------------------------- score */
function scoreTab(g) {
  const rows = [...g.players].sort((a, b) => score(g, b.id).total - score(g, a.id).total).map(p => {
    const s = score(g, p.id);
    const parts = [s.public && `${s.public} public`, s.secret && `${s.secret} secret`, s.custodians && "custodians",
      s.laws && `${s.laws} law`, s.notes && `${s.notes} support`, s.other && `${s.other > 0 ? "+" : ""}${s.other} other`].filter(Boolean).join(" · ") || "No points yet";
    return `<div class="card stack" style="border-left:4px solid ${pColour(g, p)}">
      <div class="row">${icon(p).replace("<img", '<img style="width:38px;height:38px;object-fit:contain"')}
        <div class="grow"><b class="k" style="letter-spacing:.06em">${esc(p.name)}</b><div class="hint">${parts}</div></div>
        <span class="vpbig">${s.total}</span></div>
      <div class="row">${btn("−1", "adjust", [p.id, -1], "sm")}${btn("+1 other", "adjust", [p.id, 1], "sm")}
        <label class="check grow" style="justify-content:flex-end"><input type="radio" name="cust" ${g.custodians === p.id ? "checked" : ""}
          data-act="custodians" data-args="${attr([p.id])}">Custodians</label></div></div>`;
  }).join("");
  return `<div class="sec"><h2>Victory points · to ${g.vpTarget}</h2>
    <p class="hint" style="margin-bottom:.6rem">Objectives, custodians, VP laws and Support for the Throne (Notes tab) count automatically. Use +1 other for
    Imperial on Mecatol, relics, Mutiny, Seed of an Empire and the like.</p><div class="stack">${rows}</div></div>
    ${g.custodians ? `<div class="row">${btn("Clear custodians", "custodians", [g.custodians], "sm ghost")}</div>` : ""}`;
}

/* ----------------------------------------------------------- objectives */
function objTab(g, ui) {
  const revealed = new Set(g.publics.map(o => o.id));
  const reveal = stage => `<select data-act="revealPublic" data-args='["$v"]'><option value="">Reveal stage ${stage === 1 ? "I" : "II"} objective…</option>
    ${PUBLICS.filter(o => o.stage === stage && inPlay(o, g.exp) && !revealed.has(o.id))
      .map(o => `<option value="${o.id}">${esc(o.name)} -- ${esc(o.text)}</option>`).join("")}</select>`;
  const list = stage => g.publics.filter(o => (PUBLIC_BY_ID[o.id] || {}).stage === stage).map(o => {
    const d = PUBLIC_BY_ID[o.id];
    return `<div class="card"><div class="row"><div class="grow"><b class="k" style="letter-spacing:.05em">${esc(d.name)}</b>
        <div class="hint">${esc(d.text)} · ${d.vp} VP</div></div>
        ${btn("✕", "hidePublic", [o.id], "sm ghost", `data-confirm="Remove ${esc(d.name)}${o.scored.length ? " and its scores" : ""}?" aria-label="Remove"`)}</div>
      <div class="pchips">${g.players.map(p => `<button class="pchip ${o.scored.includes(p.id) ? "on" : ""}" style="--c:${pColour(g, p)}"
        data-act="togglePublic" data-args="${attr([o.id, p.id])}">${icon(p)}${esc(p.name)}</button>`).join("")}</div></div>`;
  }).join("");
  const taken = new Set(g.secrets.map(s => s.id));
  const sp = ui.secretPlayer || "";
  const secretForm = `<div class="card stack"><label class="f">Who scored a secret?</label>
      <select data-ui data-args='[{"secretPlayer":"$v"}]'>${playerOptions(g, sp, "Choose player…")}</select>
      ${sp ? `<select data-act="scoreSecret" data-args="${attr([sp, "$v"])}"><option value="">Which secret…</option>
        ${["status", "action", "agenda"].map(w => `<optgroup label="Scored in ${w} phase">${SECRETS
          .filter(s => s.when === w && inPlay(s, g.exp) && !taken.has(s.id))
          .map(s => `<option value="${s.id}">${esc(s.name)} -- ${esc(s.text)}</option>`).join("")}</optgroup>`).join("")}</select>` : ""}</div>`;
  const secrets = g.secrets.map(s => { const p = player(g, s.pid), d = SECRET_BY_ID[s.id];
    return p && d ? pRow(g, p, `<span class="hint" style="flex:1.4">${esc(d.name)}</span>${btn("✕", "unscoreSecret", [s.id], "sm ghost",
      `data-confirm="Remove ${esc(p.name)}'s ${esc(d.name)}?" aria-label="Remove"`)}`) : ""; }).join("");
  return `<div class="sec"><h2><img src="/icons/general/public1.png" alt="">Stage I</h2><div class="stack">${list(1)}${reveal(1)}</div></div>
    <div class="sec"><h2><img src="/icons/general/public2.png" alt="">Stage II</h2><div class="stack">${list(2)}${reveal(2)}</div></div>
    <div class="sec"><h2><img src="/icons/general/secret.png" alt="">Secrets</h2><div class="stack">${secrets}${secretForm}</div></div>`;
}

/* ----------------------------------------------------- promissory notes */
function notesTab(g, ui) {
  const count = g.notesMode === "count";
  const mode = `<div class="sec"><h2>On the TV</h2><div class="seg">
      <button class="${count ? "" : "on"}" data-act="setNotesMode" data-args='["open"]'>Show names</button>
      <button class="${count ? "on" : ""}" data-act="setNotesMode" data-args='["count"]'>Count only</button></div>
    <p class="hint" style="margin-top:.5rem">${count ? "Shows how many notes each player holds. Support and Alliance are played face up, so they're still named."
      : "Shows every note a player holds from someone else."}</p></div>`;
  if (!g.players.length) return mode + `<p class="empty">Add players on the Setup tab first.</p>`;
  const out = g.players.flatMap(p => notesHeld(g, p.id));
  const outRows = out.map(n => { const o = player(g, n.owner), h = player(g, n.holder);
    return `<div class="prow" style="--c:${pColour(g, h)}">${icon(h)}<div class="nm"><b>${esc(h.name)}</b>
      <div class="from">${esc(n.name)}, from ${esc(o.name)}</div></div>${btn("Return", "giveNote", [n.owner, n.type, n.owner], "sm")}</div>`; }).join("");
  const owner = player(g, ui.noteOwner) || player(g, g.active) || g.players[0];
  const chip = (p, on, data) => `<button class="pchip ${on ? "on" : ""}" style="--c:${pColour(g, p)}" ${data}>${icon(p)}${esc(p.name)}</button>`;
  const owners = g.players.map(p => chip(p, p === owner, `data-ui data-args="${attr([{ noteOwner: p.id }])}"`)).join("");
  const rows = notesOf(g, owner.id).map(n => `<div class="nrow"><b>${esc(n.name)}</b><div class="hint">${esc(n.text)}</div>
    <div class="pchips">${g.players.filter(p => p !== owner).map(p => chip(p, n.holder === p.id,
      `data-act="giveNote" data-args="${attr([owner.id, n.type, n.holder === p.id ? owner.id : p.id])}"`)).join("")}</div></div>`).join("");
  return `<div class="sec"><h2><img src="/icons/general/promissory.png" alt="">Hand over a note</h2><label class="f">Whose note?</label><div class="pchips" style="margin:0 0 .8rem">${owners}</div>
      <p class="hint" style="margin-bottom:.6rem">Tap who gets it. Tap them again to give it back.</p>${rows}</div>
    <div class="sec"><h2>Handed over</h2>
      <div class="stack">${outRows || `<p class="hint">Everyone still has their own notes.</p>`}</div></div>${mode}`;
}

/* ----------------------------------------------------------------- laws */
function lawsTab(g, ui) {
  const inGame = new Set(g.laws.map(l => l.id));
  const pick = LAW_BY_ID[ui.lawPick];
  const form = `<div class="card stack"><label class="f">A law passed</label>
    <select data-ui data-args='[{"lawPick":"$v"}]'><option value="">Choose law…</option>
      ${LAWS.filter(l => inPlay(l, g.exp) && !inGame.has(l.id)).map(l => `<option value="${l.id}" ${l.id === ui.lawPick ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select>
    ${pick ? `<p class="hint">${esc(pick.text)}</p>
      ${pick.elect === "player" ? `<label class="f">Elected player</label><select id="law-holder">${playerOptions(g, "", "Choose…")}</select>` : ""}
      ${pick.elect === "planet" ? `<label class="f">Elected planet</label><input type="text" id="law-planet" placeholder="Planet name">
        <label class="f">Planet owner${pick.vp ? " (gets the VP)" : ""}</label><select id="law-holder">${playerOptions(g, "", "Nobody")}</select>` : ""}
      ${pick.elect === "secret" ? `<label class="f">Elected secret objective</label><input type="text" id="law-planet" placeholder="Secret name">` : ""}
      <button class="btn gold" id="law-pass">Pass ${esc(pick.name)}</button>` : ""}</div>`;
  const list = g.laws.map(l => { const d = LAW_BY_ID[l.id];
    return `<div class="card stack"><div class="row"><div class="grow"><b class="k" style="letter-spacing:.05em">${esc(d.name)}</b>
      <div class="hint">${esc(d.text)}${l.planet ? ` · <b>${esc(l.planet)}</b>` : ""}</div></div>
      ${btn("Discard", "repealLaw", [l.id], "sm ghost", `data-confirm="Discard ${esc(d.name)}?"`)}</div>
      ${d.elect === "player" || d.elect === "planet" ? `<select data-act="editLaw" data-args="${attr([l.id, { holder: "$v" }])}">
        ${playerOptions(g, l.holder, d.elect === "planet" ? "Planet owner: nobody" : "Held by: nobody")}</select>` : ""}</div>`; }).join("");
  setTimeout(() => {
    const b = $("#law-pass");
    if (b) b.onclick = () => {
      const h = $("#law-holder"), pl = $("#law-planet");
      current.ui.lawPick = "";
      current.act("passLaw", pick.id, h && h.value ? h.value : null, pl ? pl.value.trim() : "");
    };
  });
  return `<div class="sec"><h2><img src="/icons/general/agenda.png" alt="">Laws in play</h2>
    <div class="stack">${list || `<p class="empty">No laws yet.</p>`}${form}</div></div>`;
}

/* ---------------------------------------------------------------- setup */
function setupTab(g, id) {
  const factions = FACTIONS.filter(f => inPlay(f, g.exp));
  const usedF = new Set(g.players.map(p => p.faction).filter(Boolean));
  const usedC = new Set(g.players.map(p => p.colour).filter(Boolean));
  const rows = g.players.map((p, i) => `<div class="card stack" style="border-left:4px solid ${pColour(g, p)}">
    <div class="row">${icon(p).replace("<img", '<img style="width:40px;height:40px;object-fit:contain"')}
      <input type="text" class="grow" value="${esc(p.name)}" maxlength="24" data-act="editPlayer" data-args="${attr([p.id, { name: "$v" }])}" aria-label="Player name">
      ${btn("↑", "movePlayer", [p.id, -1], "sm", i ? "" : "disabled")}${btn("↓", "movePlayer", [p.id, 1], "sm", i < g.players.length - 1 ? "" : "disabled")}</div>
    ${p.offers && p.offers.length ? `<div class="pchips">${p.offers.map(s => `<button class="offer ${p.faction === s ? "on" : ""}"
      data-act="editPlayer" data-args="${attr([p.id, { faction: s }])}"><img src="${factionIcon(s)}" alt="">${esc(factionBySlug[s].name)}</button>`).join("")}</div>` : ""}
    <div class="row"><select class="grow" data-act="editPlayer" data-args="${attr([p.id, { faction: "$v" }])}" aria-label="Faction">
        <option value="">Faction…</option>${factions.map(f => `<option value="${f.slug}" ${p.faction === f.slug ? "selected" : ""}>${esc(f.full)}${usedF.has(f.slug) && p.faction !== f.slug ? " (taken)" : ""}</option>`).join("")}</select>
      <select style="width:8.5rem" data-act="editPlayer" data-args="${attr([p.id, { colour: "$v" }])}" aria-label="Colour">
        <option value="">Colour…</option>${COLOURS.map(c => `<option value="${c.key}" ${p.colour === c.key ? "selected" : ""}>${c.name}${usedC.has(c.key) && p.colour !== c.key ? " (taken)" : ""}</option>`).join("")}</select></div>
    <div class="row"><label class="check grow"><input type="radio" name="spk" ${g.speaker === p.id ? "checked" : ""} data-act="setSpeaker" data-args="${attr([p.id])}">Speaker</label>
      ${btn("Remove", "removePlayer", [p.id], "sm warn", `data-confirm="Remove ${esc(p.name)} and everything they've scored?"`)}</div></div>`).join("");
  return `<div class="sec"><h2>Game</h2><div class="stack">
      <input type="text" value="${esc(g.name)}" data-act="rename" data-args='["$v"]' aria-label="Game name" placeholder="Game name">
      <div class="seg">${[10, 14].map(v => `<button class="${g.vpTarget === v ? "on" : ""}" data-act="setTarget" data-args="${attr([v])}">${v} VP</button>`).join("")}</div>
      <div class="row"><label class="check"><input type="checkbox" ${g.exp.pok ? "checked" : ""} data-act="setExp" data-args='["pok","$v"]'>Prophecy of Kings</label>
        <label class="check"><input type="checkbox" ${g.exp.codex ? "checked" : ""} data-act="setExp" data-args='["codex","$v"]'>Codex</label></div></div></div>
    <div class="sec"><h2>Players · seat order clockwise</h2><div class="stack">${rows}
      ${g.players.length < 8 ? btn("Add player", "addPlayer", [], "") : ""}</div></div>
    <div class="sec"><h2>Stats</h2><p class="hint" style="margin-bottom:.6rem">VP timeline, turns and the
      full history of this game, with downloads.</p><a class="btn" href="/s/${id}" data-nav>Open stats</a></div>
    <div class="sec"><h2>Delete</h2><p class="hint" style="margin-bottom:.6rem">Removes this game for good,
      for clearing out test games. The TV moves on to the next most recent game.</p>
      <button class="btn warn" data-remove>Delete game</button></div>`;
}

route();
