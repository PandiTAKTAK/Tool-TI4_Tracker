# TI4 Table

A live status screen for Twilight Imperium 4. Put it on the TV and run it
from your phone. Every tap shows on the TV within a second.

- **TV** (`/tv`): scores, strategy cards (primary, secondary, who holds each,
  played or not, trade goods on unpicked cards), whose turn it is and who is
  next, public objectives with who scored them, scored secrets, laws in play, and who holds whose promissory notes.
- **Controller** (`/c/<id>`): phone screen for picking strategy cards, ending
  turns, passing, scoring, revealing objectives and passing laws. Undo works on
  everything.
- **Stats** (`/s/<id>`): VP timeline, VP by round, turns and turn time, and every
  action of the game. Downloads as CSV (a row per action with running VP) or JSON.
- **Draft handoff**: the Trophy Hall's *Start game in tracker* button opens
  `/new#…` with each player's name, offered factions and the speaker already
  filled in.

Base game, Prophecy of Kings and Codex are supported. Scores add themselves up
from objectives, the custodians token, Support for the Throne and VP-giving laws (Shard of the Throne,
Crown of Emphidia, Holy Planet of Ixth, Political Censure). Use *+1 other* for
anything else, such as Imperial on Mecatol, relics or Mutiny.

## Layout

```
public/
  index.html          styles + shell
  app.js              router and the three screens (home, TV, controller)
  logic.js            game state and actions (pure, unit tested)
  data.js             factions, strategy cards, objectives, laws
  store.js            Firestore backend + local (this-browser) backend
  firebase-config.js  public web config, same project as Zeta Brew / table
  icons/, fonts/      copied from Tool-TI4_Trophy/_media
firestore.rules       the SHARED ruleset -- see below
scripts/dev-server.mjs  local server with the same rewrites as Hosting
test/                 node --test
```

## Running locally

```bash
npm run dev
```

Open <http://localhost:5173>. The dev server runs in **local mode**: games are
kept in this browser's storage, and a TV tab and a controller tab stay in sync
through BroadcastChannel. Nothing touches Firestore. Add `?local` to any URL to
force local mode elsewhere.

```bash
npm test
```

## Hosting (Firebase)

This uses the same `taktak-co-uk` project, Firestore and `editors` list as
Tool-Cellar and Tool-Boardgames. One-time setup:

```bash
firebase hosting:sites:create taktak-ti4
```

```bash
firebase deploy --only hosting
```

The rules need a `ti4Games` block before anyone can save a game. **The rules
are shared**: a deploy from any of the three repos replaces the whole ruleset.
`firestore.rules` here is the Boardgames ruleset plus the `ti4Games` block.
Copy it into the other two repos, then deploy it once:

```bash
firebase deploy --only firestore:rules
```

### Domain: ti4.taktak.co.uk

The live address is <https://ti4.taktak.co.uk>, set up the same way as `beer.` and
`table.`:

- **Hosting → `taktak-ti4` → Add custom domain** → `ti4.taktak.co.uk`.
- At GoDaddy (DNS for taktak.co.uk), add a **CNAME** record from `ti4` to
  `taktak-ti4.web.app`, plus any TXT records Firebase asks for. The explicit
  CNAME overrides the `*.taktak.co.uk` wildcard.
- **Authentication → Settings → Authorized domains**: add `ti4.taktak.co.uk`
  and `taktak-ti4.web.app`. Without this, sign-in fails with
  `auth/unauthorized-domain`. Only the project's default site is authorised
  automatically.

The Trophy Hall's draft button links here (`TRACKER_URL` in
Tool-TI4_Trophy's `index.html`). Update it if the domain changes.

Reading is public, so the TV needs no sign-in. Running a game needs a Google
account listed in `editors`, the same one that edits the cellar.

## Card text

Names and conditions were checked against the AsyncTI4 bot's data files in
December 2026. The text on screen is a short paraphrase sized for a TV. The
printed cards are still the rules.
