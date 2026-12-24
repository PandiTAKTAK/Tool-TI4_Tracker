/* Where games live. Two backends with the same shape:
 *
 *   Firestore  -- the real thing: ti4Games/{id}, live snapshots, Google sign-in,
 *                 writes allowed for editors only (see firestore.rules).
 *   Local      -- localStorage + BroadcastChannel, for trying the app on this
 *                 machine without touching the shared database. Two tabs (TV
 *                 and controller) stay in sync just like two devices would.
 *
 * Local mode is on for the dev server (localhost on any port but 5000, which
 * is `firebase serve`) or with ?local in the URL.
 *
 * Firebase SDK version is pinned in the import URLs; bump all three together.
 */
import { firebaseConfig } from "./firebase-config.js";

const params = new URLSearchParams(location.search);
export const LOCAL = params.has("local")
  || (["localhost", "127.0.0.1"].includes(location.hostname) && location.port !== "5000");

const COLL = "ti4Games";

/* ------------------------------------------------------------------ local */
function localStore() {
  const KEY = "ti4tracker:games";
  const chan = "BroadcastChannel" in window ? new BroadcastChannel("ti4tracker") : null;
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const write = all => {
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* full or blocked */ }
    if (chan) chan.postMessage("changed");
  };
  const subs = new Set();
  const notify = () => subs.forEach(f => f());
  if (chan) chan.onmessage = notify;
  window.addEventListener("storage", e => { if (e.key === KEY) notify(); });
  return {
    mode: "local",
    onUser(cb) { cb({ name: "Local", editor: true }); return () => {}; },
    signIn: async () => {}, signOut: async () => {},
    watchGame(id, cb) {
      const f = () => cb(read()[id] || null);
      subs.add(f); f();
      return () => subs.delete(f);
    },
    watchRecent(cb) {
      const f = () => cb(Object.entries(read()).map(([id, g]) => ({ id, ...g }))
        .sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 20));
      subs.add(f); f();
      return () => subs.delete(f);
    },
    async create(id, game) { const all = read(); all[id] = game; write(all); notify(); },
    async update(id, fn) {
      const all = read();
      if (!all[id]) throw new Error("Game not found");
      all[id] = fn(all[id]); write(all); notify();
    },
    async remove(id) { const all = read(); delete all[id]; write(all); notify(); },
  };
}

/* -------------------------------------------------------------- firestore */
async function firestoreStore() {
  const V = "10.12.2";
  const [{ initializeApp }, au, fs] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`),
  ]);
  const app = initializeApp(firebaseConfig);
  const auth = au.getAuth(app);
  const db = fs.getFirestore(app);
  const ref = id => fs.doc(db, COLL, id);
  return {
    mode: "firestore",
    /* cb(null) signed out, else { name, email, editor } */
    onUser(cb) {
      return au.onAuthStateChanged(auth, async u => {
        if (!u) return cb(null);
        let editor = false;
        try { editor = (await fs.getDoc(fs.doc(db, "editors", u.email))).exists(); }
        catch { editor = false; }
        cb({ name: u.displayName || u.email, email: u.email, editor });
      });
    },
    signIn: () => au.signInWithPopup(auth, new au.GoogleAuthProvider()),
    signOut: () => au.signOut(auth),
    watchGame(id, cb, onErr) {
      return fs.onSnapshot(ref(id), s => cb(s.exists() ? s.data() : null), onErr);
    },
    watchRecent(cb, onErr) {
      const q = fs.query(fs.collection(db, COLL), fs.orderBy("updatedAt", "desc"), fs.limit(20));
      return fs.onSnapshot(q, s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), onErr);
    },
    create: (id, game) => fs.setDoc(ref(id), game),
    /* A transaction, so two phones tapping at once both land. */
    update: (id, fn) => fs.runTransaction(db, async tx => {
      const s = await tx.get(ref(id));
      if (!s.exists()) throw new Error("Game not found");
      tx.set(ref(id), fn(s.data()));
    }),
    remove: id => fs.deleteDoc(ref(id)),
  };
}

export const store = LOCAL ? localStore() : await firestoreStore();
