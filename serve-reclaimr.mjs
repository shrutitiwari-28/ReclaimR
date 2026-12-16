import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png"
};

const distRoot = path.resolve("dist");

http.createServer((req, res) => {
  const cleanUrl = (req.url || "/").split("?")[0];

  if (cleanUrl === "/health" || cleanUrl === "/api/health") {
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer"
    });
    res.end(
      JSON.stringify({
        status: "ok",
        service: "reclaimr",
        runtime: "local-preview",
        timestamp: new Date().toISOString()
      })
    );
    return;
  }

  const relativePath = cleanUrl === "/" ? "index.html" : cleanUrl.replace(/^\/+/, "");
  let fp = path.resolve(distRoot, relativePath);

  if (!fp.startsWith(distRoot + path.sep) && fp !== distRoot) {
    res.writeHead(400, { "X-Content-Type-Options": "nosniff" });
    res.end("Bad request");
    return;
  }

  if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
    if (path.extname(relativePath)) {
      res.writeHead(404, { "X-Content-Type-Options": "nosniff" });
      res.end("Not found");
      return;
    }
    fp = path.join(distRoot, "index.html");
  }

  res.writeHead(200, {
    "Content-Type": mime[path.extname(fp)] || "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer"
  });
  fs.createReadStream(fp).pipe(res);
}).listen(5173, "127.0.0.1", () => {
  console.log("ReclaimR running at http://127.0.0.1:5173");
});
