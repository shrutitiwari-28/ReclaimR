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

http.createServer((req, res) => {
  const clean = (req.url || "/").split("?")[0];
  let fp = path.join("dist", clean === "/" ? "index.html" : clean);
  if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
    if (path.extname(clean)) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    fp = path.join("dist", "index.html");
  }
  res.writeHead(200, { "Content-Type": mime[path.extname(fp)] || "application/octet-stream" });
  fs.createReadStream(fp).pipe(res);
}).listen(5173, "127.0.0.1", () => {
  console.log("ReclaimR running at http://127.0.0.1:5173");
});
