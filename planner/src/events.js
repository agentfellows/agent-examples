// What the page may see of a run: only the canvases, the answers given to
// them, and the end of the run. Everything else the server says about a run
// (its tool calls, its costs, its approvals) stays in the backend.

/** The custom events the page is given. */
const CUSTOM_EVENTS = new Set(["canvas", "canvas_answer"]);

/**
 * Whether an AG-UI event is one the page may see.
 * @param {{ type?: string, name?: string }} event
 * @returns {boolean}
 */
export function passes(event) {
  if (event.type === "RUN_FINISHED") return true;
  return event.type === "CUSTOM" && CUSTOM_EVENTS.has(event.name ?? "");
}

/**
 * One server-sent event. Its `id` is how many of the run's events have been
 * read up to and including this one, so a browser that reconnects sends it
 * back as `Last-Event-ID` and the stream goes on from there.
 * @param {number} id
 * @param {unknown} event
 * @returns {string}
 */
export function frame(id, event) {
  return `id: ${id}\ndata: ${JSON.stringify(event)}\n\n`;
}

/**
 * The frames for a page of the run's events, starting after the first
 * `known`, and whether the run ended with this page.
 * @param {{ key: string, event: { type?: string, name?: string } }[]} events
 * @param {number} known
 * @returns {string[]}
 */
export function frames(events, known) {
  const out = [];
  events.forEach((item, i) => {
    if (i >= known && passes(item.event)) out.push(frame(i + 1, item.event));
  });
  return out;
}
