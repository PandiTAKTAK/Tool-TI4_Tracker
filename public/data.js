/* Game content for the tracker: factions, strategy cards, objectives, laws.
 *
 * Card names and conditions were checked against the AsyncTI4 bot's data
 * files (github.com/AsyncTI4/TI4_map_generator_bot, resources/data) in
 * December 2026. The text here is a short paraphrase written for a TV at
 * the far end of the table, not the printed card wording; the cards are
 * still the rules.
 *
 * Expansion keys: "base", "pok" (Prophecy of Kings), "codex".
 * Codex I reworded Diplomacy (already reflected below); Codex III adds
 * Council Keleres. The Codex changes nothing else the tracker shows.
 */

/* Slugs match the Trophy Hall's FACTIONS table, so a draft link can name
   factions by slug. `zero` marks the Naalu "0" initiative token. */
export const FACTIONS = [
  { slug: "ab", name: "Arborec", full: "Arborec", exp: "base" },
  { slug: "bl", name: "Letnev", full: "Barony of Letnev", exp: "base" },
  { slug: "cs", name: "Saar", full: "Clan of Saar", exp: "base" },
  { slug: "mu", name: "Muaat", full: "Embers of Muaat", exp: "base" },
  { slug: "eh", name: "Hacan", full: "Emirates of Hacan", exp: "base" },
  { slug: "fs", name: "Sol", full: "Federation of Sol", exp: "base" },
  { slug: "gc", name: "Creuss", full: "Ghosts of Creuss", exp: "base" },
  { slug: "lm", name: "L1Z1X", full: "L1Z1X Mindnet", exp: "base" },
  { slug: "mc", name: "Mentak", full: "Mentak Coalition", exp: "base" },
  { slug: "nc", name: "Naalu", full: "Naalu Collective", exp: "base", zero: true },
  { slug: "nv", name: "Nekro", full: "Nekro Virus", exp: "base" },
  { slug: "sn", name: "Sardakk", full: "Sardakk N'orr", exp: "base" },
  { slug: "jn", name: "Jol-Nar", full: "Universities of Jol-Nar", exp: "base" },
  { slug: "wn", name: "Winnu", full: "Winnu", exp: "base" },
  { slug: "xk", name: "Xxcha", full: "Xxcha Kingdom", exp: "base" },
  { slug: "yb", name: "Yin", full: "Yin Brotherhood", exp: "base" },
  { slug: "yt", name: "Yssaril", full: "Yssaril Tribes", exp: "base" },
  { slug: "af", name: "Argent", full: "Argent Flight", exp: "pok" },
  { slug: "em", name: "Empyrean", full: "Empyrean", exp: "pok" },
  { slug: "mg", name: "Mahact", full: "Mahact Gene-Sorcerers", exp: "pok" },
  { slug: "nr", name: "Naaz-Rokha", full: "Naaz-Rokha Alliance", exp: "pok" },
  { slug: "no", name: "Nomad", full: "Nomad", exp: "pok" },
  { slug: "tu", name: "Titans", full: "Titans of Ul", exp: "pok" },
  { slug: "vc", name: "Vuil'Raith", full: "Vuil'Raith Cabal", exp: "pok" },
  { slug: "ck", name: "Keleres", full: "Council Keleres", exp: "codex" },
];
export const factionBySlug = Object.fromEntries(FACTIONS.map(f => [f.slug, f]));
/* The Trophy Hall keys factions by full name; accept either. */
export const factionByAny = key => factionBySlug[key]
  || FACTIONS.find(f => f.full === key || f.name === key) || null;
export const factionIcon = slug => `/icons/factions/${slug}.png`;

/* Plastic colours in the box (PoK adds orange and pink). */
export const COLOURS = [
  { key: "red", name: "Red", hex: "#d8392b" },
  { key: "blue", name: "Blue", hex: "#2f6fd6" },
  { key: "green", name: "Green", hex: "#2f9e4f" },
  { key: "yellow", name: "Yellow", hex: "#e9c02f" },
  { key: "purple", name: "Purple", hex: "#8a4fc4" },
  { key: "black", name: "Black", hex: "#4a4f5a" },
  { key: "orange", name: "Orange", hex: "#ec7f24" },
  { key: "pink", name: "Pink", hex: "#e06aa8" },
];
export const colourHex = key => (COLOURS.find(c => c.key === key) || COLOURS[5]).hex;

export const STRATEGY = [
  { n: 1, name: "Leadership", hex: "#d8412f",
    short: ["+3 tokens, +1 per 3 influence", "+1 token per 3 influence"],
    primary: "Gain 3 command tokens. Spend influence: +1 token per 3.",
    secondary: "Spend influence: +1 command token per 3." },
  { n: 2, name: "Diplomacy", hex: "#ea8a2a",
    short: ["Lock a system, ready 2 planets", "Ready 2 planets"],
    primary: "Lock others out of a system with your planet (not Mecatol). Ready 2 planets.",
    secondary: "Strategy token: ready 2 planets." },
  { n: 3, name: "Politics", hex: "#e6c33a",
    short: ["New speaker, 2 action cards, see 2 agendas", "2 action cards"],
    primary: "Give the speaker token away. Draw 2 action cards. Look at the top 2 agendas.",
    secondary: "Strategy token: draw 2 action cards." },
  { n: 4, name: "Construction", hex: "#3da35a",
    short: ["PDS or dock, then a PDS", "PDS or dock"],
    primary: "Place a PDS or space dock, then a PDS.",
    secondary: "Strategy token in a system: place a PDS or space dock there." },
  { n: 5, name: "Trade", hex: "#2aa69a",
    short: ["+3 TG, replenish, waive costs", "Replenish commodities"],
    primary: "Gain 3 trade goods. Replenish commodities. Waive others' secondary cost.",
    secondary: "Strategy token: replenish commodities." },
  { n: 6, name: "Warfare", hex: "#3d7fd3",
    short: ["Lift 1 token, redistribute", "Produce at home"],
    primary: "Take 1 command token off the board and keep it. Redistribute tokens.",
    secondary: "Strategy token: produce at a home system space dock." },
  { n: 7, name: "Technology", hex: "#3150b3",
    short: ["1 tech, 2nd for 6 resources", "1 tech for 4 resources"],
    primary: "Research 1 tech. Spend 6 resources to research another.",
    secondary: "Strategy token + 4 resources: research 1 tech." },
  { n: 8, name: "Imperial", hex: "#7c4cb8",
    short: ["Score a public. Mecatol: +1 VP, else a secret", "Draw a secret"],
    primary: "Score 1 public objective. +1 VP if you hold Mecatol, otherwise draw a secret.",
    secondary: "Strategy token: draw 1 secret objective." },
];

/* Public objectives. stage 1 = 1 VP, stage 2 = 2 VP. */
const po = (id, name, stage, exp, text) => ({ id, name, stage, vp: stage, exp, text });
export const PUBLICS = [
  po("corner", "Corner the Market", 1, "base", "Control 4 planets with the same trait"),
  po("weaponry", "Develop Weaponry", 1, "base", "Own 2 unit upgrade techs"),
  po("diversify", "Diversify Research", 1, "base", "Own 2 techs in each of 2 colours"),
  po("monument", "Erect a Monument", 1, "base", "Spend 8 resources"),
  po("borders", "Expand Borders", 1, "base", "Control 6 non-home planets"),
  po("outposts", "Found Research Outposts", 1, "base", "Control 3 tech-specialty planets"),
  po("intimidate", "Intimidate Council", 1, "base", "Ships in 2 systems next to Mecatol"),
  po("front", "Lead From the Front", 1, "base", "Spend 3 tactic/strategy tokens"),
  po("routes", "Negotiate Trade Routes", 1, "base", "Spend 5 trade goods"),
  po("sway", "Sway the Council", 1, "base", "Spend 8 influence"),
  po("amass", "Amass Wealth", 1, "pok", "Spend 3 influence, 3 resources, 3 TG"),
  po("defenses", "Build Defenses", 1, "pok", "Have 4 structures"),
  po("lost", "Discover Lost Outposts", 1, "pok", "Control 2 planets with attachments"),
  po("marvel", "Engineer a Marvel", 1, "pok", "Flagship or war sun on the board"),
  po("deep", "Explore Deep Space", 1, "pok", "Units in 3 systems with no planets"),
  po("infra", "Improve Infrastructure", 1, "pok", "Structures on 3 non-home planets"),
  po("history", "Make History", 1, "pok", "Units in 2 legendary/Mecatol/anomaly systems"),
  po("rim", "Populate the Outer Rim", 1, "pok", "Units in 3 edge systems (not home)"),
  po("push", "Push Boundaries", 1, "pok", "More planets than 2 of your neighbours"),
  po("fleet", "Raise a Fleet", 1, "pok", "5 non-fighter ships in 1 system"),
  po("trade", "Centralize Galactic Trade", 2, "base", "Spend 10 trade goods"),
  po("conquer", "Conquer the Weak", 2, "base", "Control a planet in another home system"),
  po("brain", "Form Galactic Brain Trust", 2, "base", "Control 5 tech-specialty planets"),
  po("golden", "Found a Golden Age", 2, "base", "Spend 16 resources"),
  po("galvanize", "Galvanize the People", 2, "base", "Spend 6 tactic/strategy tokens"),
  po("law", "Manipulate Galactic Law", 2, "base", "Spend 16 influence"),
  po("sciences", "Master the Sciences", 2, "base", "Own 2 techs in each of 4 colours"),
  po("warfare", "Revolutionize Warfare", 2, "base", "Own 3 unit upgrade techs"),
  po("subdue", "Subdue the Galaxy", 2, "base", "Control 11 non-home planets"),
  po("unify", "Unify the Colonies", 2, "base", "Control 6 planets with the same trait"),
  po("supremacy", "Achieve Supremacy", 2, "pok", "Flagship/war sun in a home system or Mecatol"),
  po("legend", "Become a Legend", 2, "pok", "Units in 4 legendary/Mecatol/anomaly systems"),
  po("armada", "Command an Armada", 2, "pok", "8 non-fighter ships in 1 system"),
  po("cities", "Construct Massive Cities", 2, "pok", "Have 7 structures"),
  po("borderlands", "Control the Borderlands", 2, "pok", "Units in 5 edge systems (not home)"),
  po("reserves", "Hold Vast Reserves", 2, "pok", "Spend 6 influence, 6 resources, 6 TG"),
  po("patrol", "Patrol Vast Territories", 2, "pok", "Units in 5 systems with no planets"),
  po("protect", "Protect the Border", 2, "pok", "Structures on 5 non-home planets"),
  po("reclaim", "Reclaim Ancient Monuments", 2, "pok", "Control 3 planets with attachments"),
  po("distant", "Rule Distant Lands", 2, "pok", "Planets in/next to 2 other home systems"),
];

/* Secret objectives, 1 VP each. `when` is the phase they score in. */
const so = (id, name, when, exp, text) => ({ id, name, when, exp, text });
export const SECRETS = [
  so("adapt", "Adapt New Strategies", "status", "base", "Own 2 faction techs"),
  so("gatekeeper", "Become the Gatekeeper", "status", "base", "Ships at an alpha and a beta wormhole"),
  so("region", "Control the Region", "status", "base", "Ships in 6 systems"),
  so("supply", "Cut Supply Lines", "status", "base", "Ships with another player's space dock"),
  so("greatest", "Destroy Their Greatest Ship", "action", "base", "Destroy a war sun or flagship"),
  so("perimeter", "Establish a Perimeter", "status", "base", "4 PDS on the board"),
  so("alliance", "Forge an Alliance", "status", "base", "Control 4 cultural planets"),
  so("spy", "Form a Spy Network", "status", "base", "Discard 5 action cards"),
  so("machine", "Fuel the War Machine", "status", "base", "3 space docks on the board"),
  so("mighty", "Gather a Mighty Fleet", "status", "base", "5 dreadnoughts on the board"),
  so("cosmos", "Learn the Secrets of the Cosmos", "status", "base", "Ships in 3 systems next to anomalies"),
  so("example", "Make an Example of Their World", "action", "base", "Bombard away a planet's last ground force"),
  so("physics", "Master the Laws of Physics", "status", "base", "Own 4 techs of one colour"),
  so("metals", "Mine Rare Metals", "status", "base", "Control 4 hazardous planets"),
  so("production", "Monopolize Production", "status", "base", "Control 4 industrial planets"),
  so("seat", "Occupy the Seat of the Empire", "status", "base", "Hold Mecatol with 3 ships there"),
  so("rebellion", "Spark a Rebellion", "action", "base", "Win a combat against the VP leader"),
  so("threaten", "Threaten Enemies", "status", "base", "Ships next to another home system"),
  so("dust", "Turn Their Fleets to Dust", "action", "base", "Space cannon away a player's last ships"),
  so("flagship", "Unveil Flagship", "action", "base", "Win a space combat with your flagship"),
  so("martyr", "Become a Martyr", "action", "pok", "Lose a planet in a home system"),
  so("betray", "Betray a Friend", "action", "pok", "Win a combat against a promissory note's owner"),
  so("void", "Brave the Void", "action", "pok", "Win a combat in an anomaly"),
  so("darken", "Darken the Skies", "action", "pok", "Win a combat in another home system"),
  so("defy", "Defy Space and Time", "status", "pok", "Units in the wormhole nexus"),
  so("power", "Demonstrate Your Power", "action", "pok", "3 non-fighter ships left after space combat"),
  so("heretical", "Destroy Heretical Works", "status", "pok", "Purge 2 relic fragments"),
  so("dictate", "Dictate Policy", "agenda", "pok", "3 or more laws in play"),
  so("debate", "Drive the Debate", "agenda", "pok", "You or your planet is elected"),
  so("hegemony", "Establish Hegemony", "status", "pok", "Planets worth 12 influence"),
  so("precision", "Fight with Precision", "action", "pok", "Anti-fighter barrage away the last fighters"),
  so("cohesion", "Foster Cohesion", "status", "pok", "Neighbours with every player"),
  so("hoard", "Hoard Raw Materials", "status", "pok", "Planets worth 12 resources"),
  so("mechanize", "Mechanize the Military", "status", "pok", "A mech on each of 4 planets"),
  so("fringe", "Occupy the Fringe", "status", "pok", "9 ground forces on a planet without your dock"),
  so("masse", "Produce en Masse", "status", "pok", "8 PRODUCTION in one system"),
  so("endurance", "Prove Endurance", "action", "pok", "Be the last player to pass"),
  so("icon", "Seize an Icon", "status", "pok", "Control a legendary planet"),
  so("claim", "Stake Your Claim", "status", "pok", "Share a system with another player's planet"),
  so("bonds", "Strengthen Bonds", "status", "pok", "Another player's promissory note in play"),
];

/* Laws only -- directives resolve and leave, so they never sit on the TV.
   elect: who/what the law names ("player", "planet", "secret") or null for
   a For/Against law. vp: VP the law's holder or planet owner gains, which the
   app folds into that player's score while the law stays in play. */
const lw = (id, name, exp, elect, text, vp = 0) => ({ id, name, exp, elect, text, vp });
export const LAWS = [
  lw("antiintel", "Anti-Intellectual Revolution", "base", null, "Researching a tech destroys 1 of your non-fighter ships"),
  lw("leaks", "Classified Document Leaks", "base", "secret", "A scored secret becomes a public objective"),
  lw("committee", "Committee Formation", "base", "player", "Holder may discard it to choose who is elected"),
  lw("conventions", "Conventions of War", "base", null, "No bombardment of cultural planets"),
  lw("travelban", "Enforced Travel Ban", "base", null, "Alpha and beta wormholes do nothing during movement"),
  lw("sanctions", "Executive Sanctions", "base", null, "Hand limit of 3 action cards"),
  lw("fleetregs", "Fleet Regulations", "base", null, "Fleet pool capped at 4 tokens"),
  lw("homeland", "Homeland Defense Act", "base", null, "No limit on PDS per planet"),
  lw("arbiter", "Imperial Arbiter", "base", "player", "Holder may swap a strategy card after the strategy phase"),
  lw("commerce", "Minister of Commerce", "base", "player", "Holder gains TG per neighbour after replenishing"),
  lw("exploration", "Minister of Exploration", "base", "player", "Holder gains 1 TG per planet gained"),
  lw("industry", "Minister of Industry", "base", "player", "Holder can produce when placing a space dock"),
  lw("peace", "Minister of Peace", "base", "player", "Holder may discard it to end a turn that activates others' units"),
  lw("policy", "Minister of Policy", "base", "player", "Holder draws an action card each status phase"),
  lw("sciences", "Minister of Sciences", "base", "player", "Holder's Technology card needs no resources"),
  lw("war", "Minister of War", "base", "player", "Holder may take back a command token once"),
  lw("ixthprophecy", "Prophecy of Ixth", "base", "player", "Holder's fighters roll +1"),
  lw("schematics", "Publicize Weapon Schematics", "base", null, "War sun prerequisites waived; war suns lose sustain"),
  lw("conscription", "Regulated Conscription", "base", null, "Fighters and infantry produce 1 per cost, not 2"),
  lw("sharedresearch", "Shared Research", "base", null, "Everyone can move through nebulae"),
  lw("wormholerecon", "Wormhole Reconstruction", "base", null, "All alpha and beta wormholes are adjacent"),
  lw("coremining", "Core Mining", "base", "planet", "Planet +2 resources"),
  lw("dmz", "Demilitarized Zone", "base", "planet", "No units may land or be placed on the planet"),
  lw("holyixth", "Holy Planet of Ixth", "base", "planet", "Owner +1 VP; no production there", 1),
  lw("repgovbase", "Representative Government", "base-only", null, "One vote each instead of exhausting planets"),
  lw("rtbiotic", "Research Team: Biotic", "base", "planet", "Owner may ignore a green prerequisite"),
  lw("rtcyber", "Research Team: Cybernetic", "base", "planet", "Owner may ignore a yellow prerequisite"),
  lw("rtprop", "Research Team: Propulsion", "base", "planet", "Owner may ignore a blue prerequisite"),
  lw("rtwar", "Research Team: Warfare", "base", "planet", "Owner may ignore a red prerequisite"),
  lw("sanctuary", "Senate Sanctuary", "base", "planet", "Planet +2 influence"),
  lw("shard", "Shard of the Throne", "base", "player", "Holder +1 VP; taken by beating them in combat", 1),
  lw("terraform", "Terraforming Initiative", "base", "planet", "Planet +1 resource and +1 influence"),
  lw("emphidia", "The Crown of Emphidia", "base", "player", "Holder +1 VP; taken by capturing their home planet", 1),
  lw("thalnos", "The Crown of Thalnos", "base", "player", "Holder may reroll combat dice (misses die)"),
  lw("articles", "Articles of War", "pok", null, "Mechs lose their abilities except sustain damage"),
  lw("checks", "Checks and Balances", "pok", null, "Chosen strategy cards go to another player"),
  lw("nexus", "Nexus Sovereignty", "pok", null, "Nexus alpha and beta wormholes do nothing"),
  lw("censure", "Political Censure", "pok", "player", "Holder +1 VP but cannot play action cards", 1),
  lw("repgov", "Representative Government", "pok", null, "One vote each; no extra votes from abilities"),
  lw("warrant", "Search Warrant", "pok", "player", "Holder draws 2 secrets and plays them face up"),
];

/* Promissory notes every player starts with. `up` notes go face up in front of
   whoever receives them, so they are never secret. vp: what the holder gains. */
export const NOTES = [
  { type: "support", name: "Support for the Throne", short: "Support", exp: "base", up: true, vp: 1,
    text: "Holder +1 VP. Goes back if they activate a system with the owner's units" },
  { type: "alliance", name: "Alliance", short: "Alliance", exp: "pok", up: true,
    text: "Use the owner's commander. Goes back if you activate a system with their units" },
  { type: "trade", name: "Trade Agreement", short: "Trade", exp: "base",
    text: "Take the owner's commodities when they replenish" },
  { type: "ceasefire", name: "Ceasefire", short: "Ceasefire", exp: "base",
    text: "Stop the owner moving into a system with your units after they activate it" },
  { type: "secret", name: "Political Secret", short: "Political", exp: "base",
    text: "Owner can't vote, play action cards or use faction abilities on one agenda" },
];
/* Each faction's own notes, by slug. Empyrean has two. */
export const FACTION_NOTES = {
  ab: [["Stymie", "After a rival moves into your system, put their token in a non-home system"]],
  bl: [["War Funding", "Reroll dice in a space combat, theirs and yours"]],
  cs: [["Ragh's Call", "Send Saar ground forces away from a planet you are landing on"]],
  mu: [["Fires of the Gashlai", "Action: gain your war sun tech, at a cost to Muaat's fleet pool"]],
  eh: [["Trade Convoys", "Trade with players who aren't your neighbours"]],
  fs: [["Military Support", "At the start of Sol's turn, place 2 infantry"]],
  gc: [["Creuss Iff", "Place or move a Creuss wormhole token"]],
  lm: [["Cybernetic Enhancements", "Gain 1 extra command token in the status phase"]],
  mc: [["Promise of Protection", "Mentak can't Pillage you"]],
  nc: [["Gift of Prescience", "Take the 0 initiative token for a round"]],
  nv: [["Antivirus", "Nekro can't copy your technology in combat"]],
  sn: [["Tekklar Legion", "+1 to your rolls in one invasion combat"]],
  jn: [["Research Agreement", "Gain a tech Jol-Nar has just researched"]],
  wn: [["Acquiescence", "Free secondary when Winnu plays a strategy card"]],
  xk: [["Political Favor", "Swap a revealed agenda for the next one"]],
  yb: [["Greyfire Mutagen", "Turn 1 enemy infantry into yours in a ground combat"]],
  yt: [["Spy Net", "Take 1 of Yssaril's action cards"]],
  af: [["Strike Wing Ambuscade", "1 extra die on a unit ability roll"]],
  em: [["Blood Pact", "4 extra votes when you vote with Empyrean"],
    ["Dark Pact", "1 TG each when you give Empyrean your full commodities"]],
  mg: [["Scepter of Dominion", "Lock Mahact's captured players out of a system"]],
  nr: [["Black Market Forgery", "Action: 2 matching relic fragments for a relic"]],
  no: [["The Cavalry", "1 ship fights as the Nomad flagship for a combat"]],
  tu: [["Terraform", "Attach: planet +1 resource, +1 influence, all traits"]],
  vc: [["Crucible", "Ignore gravity rift rolls for a movement, +1 more move"]],
  ck: [["Keleres Rider", "Predict an agenda: 1 action card and 2 TG if right"]],
};

/* Which cards exist for a game's expansion settings. PoK replaces the base
   Representative Government with its own version. */
export const inPlay = (item, exp) =>
  item.exp === "base" || (item.exp === "base-only" && !exp.pok)
  || (item.exp === "pok" && exp.pok) || (item.exp === "codex" && exp.codex);

export const byId = list => Object.fromEntries(list.map(x => [x.id, x]));
export const PUBLIC_BY_ID = byId(PUBLICS);
export const SECRET_BY_ID = byId(SECRETS);
export const LAW_BY_ID = byId(LAWS);
