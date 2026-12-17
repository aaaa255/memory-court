import { readFile, realpath } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { readOptions } from "./options.mjs";

const host = "127.0.0.1";
const usage = `Usage: node scripts/serve.mjs [--port <number>]

Serves the site at http://${host}:<number>/. The port is 8080 unless you name
another; 0 picks a free one.`;
const root = await realpath(fileURLToPath(new URL("../", import.meta.url)));
const types = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

function respond(response, status, message) {
  response.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" }).end(message);
}

async function handle(request, response) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(request.url.split("?", 1)[0]);
  } catch {
    respond(response, 400, "Invalid URL.");
    return;
  }
  const parts = pathname.split("/").filter(Boolean);
  const forbidden = parts.some(part => part.startsWith(".") || /[:\\\u0000]/u.test(part));
  if (!pathname.startsWith("/") || forbidden) {
    respond(response, 404, "File not found.");
    return;
  }

  try {
    let file;
    if (parts.length === 0) {
      try {
        file = await realpath(resolve(root, "index.html"));
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
        file = await realpath(resolve(root, "README.md"));
      }
    } else {
      file = await realpath(resolve(root, ...parts));
    }

    const location = relative(root, file);
    if (!location || isAbsolute(location) || location === ".." || location.startsWith(`..${sep}`)
      || location.split(sep).some(part => part.startsWith("."))) {
      respond(response, 404, "File not found.");
      return;
    }
    const body = await readFile(file);
    const headers = {
      "Content-Type": types[extname(file)] ?? "application/octet-stream",
      "Content-Length": body.length,
      "X-Content-Type-Options": "nosniff",
    };
    // Other agent sites read the manifest and network files across origins, as GitHub Pages allows.
    if (extname(file) === ".json") headers["Access-Control-Allow-Origin"] = "*";
    response.writeHead(200, headers).end(request.method === "HEAD" ? undefined : body);
  } catch (error) {
    if (["ENOENT", "EISDIR", "ENOTDIR", "EPERM", "EACCES"].includes(error.code)) {
      respond(response, 404, "File not found.");
    } else {
      respond(response, 500, "Could not read the file.");
    }
  }
}

function serve(port) {
  const server = createServer(handle);
  server.on("error", error => {
    console.error(`Could not serve Memory Court: ${error.message}`);
    process.exitCode = 1;
  });
  server.listen(port, host, () => {
    console.log(`Memory Court: http://${host}:${server.address().port}/`);
  });
}

try {
  const values = readOptions(process.argv.slice(2), { port: { type: "string" } }, usage);
  const port = values?.port ?? "8080";
  if (!/^\d+$/.test(port) || Number(port) > 65535) throw new Error("Use --port with a number from 0 to 65535.");
  if (values) serve(Number(port));
} catch (error) {
  console.error(`Could not serve Memory Court: ${error.message}`);
  process.exitCode = 1;
}
