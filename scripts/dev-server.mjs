// Tiny static server for public/ with the same "everything else -> index.html"
// rewrite Firebase Hosting uses. Pages served from here run in local mode
// (see public/store.js), so nothing touches the shared Firestore.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../public/", import.meta.url));
const PORT = Number(process.env.PORT) || 5173;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".png": "image/png", ".otf": "font/otf", ".json": "application/json", ".svg": "image/svg+xml" };

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = normalize(join(ROOT, path));
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  try { if (!(await stat(file)).isFile()) throw 0; } catch { file = join(ROOT, "index.html"); }
  res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream",
    "Cache-Control": "no-cache" });
  res.end(await readFile(file));
}).listen(PORT, () => console.log(`TI4 tracker (local mode) on http://localhost:${PORT}`));
