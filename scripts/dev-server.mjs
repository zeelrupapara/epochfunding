// Minimal local server mirroring Vercel's behaviour for this repo:
// static files from the repo root (clean URLs, directory index.html) and
// api/*.js as Node serverless functions. Usage: PORT=3200 node scripts/dev-server.mjs
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const PORT = Number(process.env.PORT || 3200);
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".xml": "application/xml", ".txt": "text/plain", ".json": "application/json" };

function sendFile(res, file) {
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    let p = decodeURIComponent(url.pathname);
    if (p.startsWith("/api/")) {
      const mod = await import(pathToFileURL(path.join(ROOT, p + ".js")).href);
      let body = "";
      for await (const chunk of req) body += chunk;
      req.body = body ? JSON.parse(body) : {};
      const shim = {
        status(c) { res.statusCode = c; return shim; },
        setHeader: (k, v) => res.setHeader(k, v),
        json(o) { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(o)); },
      };
      return mod.default(req, shim);
    }
    if (p !== "/" && p.endsWith("/")) { res.writeHead(308, { Location: p.slice(0, -1) }); return res.end(); }
    const candidates = [p, p + ".html", path.join(p, "index.html")].map((c) => path.join(ROOT, c));
    const file = candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
    if (file) return sendFile(res, file);
    res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
    fs.createReadStream(path.join(ROOT, "404.html")).pipe(res);
  })
  .listen(PORT, () => console.log(`http://127.0.0.1:${PORT}`));
