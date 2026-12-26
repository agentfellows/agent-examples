// Who started a run. The server cannot know it, because the visitors are
// this application's own people, so the app marks each run with a label
// that holds the visitor's id, and a visitor may only touch runs with theirs.

import { randomBytes } from "node:crypto";

const COOKIE = "visitor";

/**
 * The visitor's id from the request's cookies, or null for a new visitor.
 * It must look like one this app made, so a made-up cookie cannot put
 * anything else into a label.
 * @param {string | undefined} header
 * @returns {string | null}
 */
export function visitorOf(header) {
  for (const part of (header ?? "").split(";")) {
    const [name, value] = part.trim().split("=");
    if (name === COOKIE && /^[0-9a-f]{32}$/.test(value ?? "")) return value;
  }
  return null;
}

/** A new visitor's id. */
export function newVisitor() {
  return randomBytes(16).toString("hex");
}

/**
 * The header that gives a browser its id for a year. It is HttpOnly, so the
 * page's own scripts never read it.
 * @param {string} id
 */
export function cookieFor(id) {
  return `${COOKIE}=${id}; HttpOnly; SameSite=Lax; Path=/; Max-Age=31536000`;
}

/**
 * The label that marks a visitor's runs. The server's `thread:` labels also
 * give the agent the earlier exchanges when it is woken.
 * @param {string} id
 */
export function labelOf(id) {
  return `thread:visitor-${id}`;
}
