// The planner's routes. They hold the keys, so the page holds none and calls
// only this app.

import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { frames } from "./events.js";
import { cookieFor, labelOf, newVisitor, visitorOf } from "./visitors.js";

/**
 * @typedef {import("@agentfellows/sdk").Client} Client
 * @typedef {object} Options
 * @property {Client} fella The client with the key that starts runs and reads them.
 * @property {Client} answers The client with the key that may only answer canvases.
 * @property {string} agent The planner agent's id.
 * @property {string} rendererDir Where agent-canvas's renderer files are.
 */

const PAGE = new URL("../public/", import.meta.url);
const TYPES = { ".html": "text/html", ".js": "text/javascript" };

/**
 * The server, not yet listening.
 * @param {Options} options
 */
export function createApp(options) {
  return createServer((req, res) => {
    route(options, req, res).catch((error) => {
      console.error("planner:", error);
      if (!res.headersSent) send(res, 500, { error: "Something went wrong." });
      else res.end();
    });
  });
}

/**
 * @param {Options} o
 * @param {import("node:http").IncomingMessage} req
 * @param {import("node:http").ServerResponse} res
 */
async function route(o, req, res) {
  const url = new URL(req.url ?? "/", "http://planner.invalid");
  const path = url.pathname;
  const method = req.method ?? "GET";

  if (method === "GET" && (path === "/" || path === "/app.js")) {
    return file(res, new URL(path === "/" ? "index.html" : "app.js", PAGE));
  }
  // The renderer's own files, from the agent-canvas package. Only plain
  // names of .js files, so nothing outside that folder can be asked for.
  const renderer = path.match(/^\/canvas\/((?:blocks\/)?[a-z0-9-]+\.js)$/);
  if (method === "GET" && renderer) {
    return file(res, new URL(renderer[1], `file://${o.rendererDir}/`));
  }

  const plan = path.match(/^\/api\/plans(?:\/([0-9a-f-]{36})\/(events|next|choice))?$/);
  if (!plan) return send(res, 404, { error: "Not found." });
  const [, run, what] = plan;

  // A new visitor gets an id, sent back as a cookie.
  let visitor = visitorOf(req.headers.cookie);
  const headers = {};
  if (!visitor) {
    visitor = newVisitor();
    headers["set-cookie"] = cookieFor(visitor);
  }

  if (!run) {
    if (method !== "POST") return send(res, 405, { error: "Use POST." }, headers);
    const body = await readJson(req);
    const task = typeof body?.task === "string" ? body.task.trim() : "";
    if (!task || task.length > 1000) {
      return send(res, 400, { error: "Say what to plan, in up to 1,000 characters." }, headers);
    }
    const started = await o.fella.POST("/v1/runs", {
      body: { agent_id: o.agent, task, labels: [labelOf(visitor), "origin:planner"] },
    });
    if (!started.data) return send(res, 502, { error: "The plan could not be started." }, headers);
    return send(res, 201, { run: started.data.id }, headers);
  }

  // Everything else is about a run, and only its visitor's.
  const mine = await o.fella.GET("/v1/runs/{id}", { params: { path: { id: run } } });
  if (!mine.data?.labels.includes(labelOf(visitor))) {
    return send(res, 404, { error: "No such plan." }, headers);
  }

  if (what === "events" && method === "GET") {
    const known = Number(req.headers["last-event-id"] ?? url.searchParams.get("known") ?? 0);
    return stream(o, req, res, run, Number.isInteger(known) && known > 0 ? known : 0, headers);
  }
  if (what === "next" && method === "GET") {
    return send(res, 200, { run: await nextRun(o, run, visitor) }, headers);
  }
  if (what === "choice" && method === "POST") {
    return choice(o, req, res, run, headers);
  }
  return send(res, 405, { error: "Not that way." }, headers);
}

/**
 * Follows the run and passes the page only what it may see, as server-sent
 * events. The server holds each request open for up to 20 seconds when
 * there is nothing new, so this loop does not spin.
 */
async function stream(o, req, res, run, start, headers) {
  const stop = new AbortController();
  req.on("close", () => stop.abort());
  res.writeHead(200, {
    ...headers,
    "content-type": "text/event-stream",
    "cache-control": "no-store",
  });
  let known = start;
  try {
    while (!stop.signal.aborted) {
      const page = await o.fella.GET("/v1/runs/{id}/ag-ui", {
        params: { path: { id: run }, query: { known, wait: 20 } },
        signal: stop.signal,
      });
      if (!page.data) break;
      for (const text of frames(page.data.events, known)) res.write(text);
      known = page.data.events.length;
      if (page.data.ended) break;
    }
  } catch (error) {
    if (!stop.signal.aborted) console.error("planner: events:", error);
  }
  res.end();
}

/**
 * The run that went on from this one, when the agent was woken by a choice:
 * the visitor's next run in the thread, or null while there is none.
 */
async function nextRun(o, run, visitor) {
  const list = await o.fella.GET("/v1/runs", {
    params: { query: { label: labelOf(visitor), limit: 200 } },
  });
  // Newest first, so the run just before this one in the list is the next.
  const ids = (list.data?.runs ?? []).map((r) => r.id);
  const at = ids.indexOf(run);
  return at > 0 ? ids[at - 1] : null;
}

/**
 * Puts the page's choice to the server's answer endpoint, with the key that
 * can only answer, and tells the page what the server said.
 */
async function choice(o, req, res, run, headers) {
  const body = await readJson(req);
  const n = body?.n;
  const block = body?.sourceComponentId;
  if (!Number.isInteger(n) || typeof block !== "string" || !/^[A-Za-z0-9_.-]{1,100}$/.test(block)) {
    return send(res, 400, { error: "Say which canvas and block." }, headers);
  }
  // The context goes on as it is: the server checks it against the canvas.
  const kept = await o.answers.PUT("/v1/runs/{id}/canvases/{n}/answers/{block}", {
    params: { path: { id: run, n, block } },
    body: body.context,
  });
  return send(res, kept.response.status, kept.data ?? kept.error ?? {}, headers);
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 16_384) return null;
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return null;
  }
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...headers, "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

async function file(res, url) {
  try {
    const type = TYPES[url.pathname.slice(url.pathname.lastIndexOf("."))] ?? "text/plain";
    res.writeHead(200, {
      "content-type": `${type}; charset=utf-8`,
      // The page may load only from this app, and call only this app.
      "content-security-policy":
        "default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'",
    });
    res.end(await readFile(url));
  } catch {
    send(res, 404, { error: "Not found." });
  }
}
