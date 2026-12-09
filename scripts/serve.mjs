import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const files = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/reader.js": ["reader.js", "text/javascript; charset=utf-8"],
  "/poems.json": ["poems.json", "application/json; charset=utf-8"],
  "/sources.json": ["sources.json", "application/json; charset=utf-8"],
};
const port = Number(process.env.PORT || 4173);

createServer(async (request, response) => {
  const path = request.url.split("?")[0];
  if (!Object.hasOwn(files, path)) { response.writeHead(404).end(); return; }
  const [file, type] = files[path];
  try {
    const data = await readFile(new URL(`../public/${file}`, import.meta.url));
    response.writeHead(200, { "Content-Type": type }).end(data);
  } catch {
    response.writeHead(500).end();
  }
}).listen(port, "127.0.0.1", () => console.log(`http://127.0.0.1:${port}`));
