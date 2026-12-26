// The planner's page. It holds no key and calls no AgentFellows address:
// every request goes to this app's own /api routes. Open it with ?text to
// see the same plan from each canvas's text form alone, with no renderer.

const textOnly = new URLSearchParams(location.search).has("text");
// The catalog this page knows how to draw; a canvas of another one is shown as text.
const KNOWN_CATALOG = "/results/v2/catalog.json";
const SAVED = "planner.run";

const status = document.getElementById("status");
const plan = document.getElementById("plan");
const ask = document.getElementById("ask");
const go = document.getElementById("go");

/** The canvas elements by "run/n", so an answer finds its canvas. */
const shown = new Map();
let following = 0; // each start or return gets its own number, so an old stream stops

// The renderer defines <agent-canvas> as it loads. If it cannot load, the
// page falls back to the text form, so the person can still read and answer.
let drawn = false;
if (!textOnly) {
  try {
    await import("/canvas/canvas.js");
    drawn = true;
  } catch (error) {
    console.warn("The canvas could not load; showing the text form.", error);
  }
}

ask.addEventListener("submit", async (event) => {
  event.preventDefault();
  go.disabled = true;
  const reply = await post("/api/plans", { task: document.getElementById("task").value });
  go.disabled = false;
  if (!reply.ok) return say(reply.body.error ?? "That did not start.");
  localStorage.setItem(SAVED, reply.body.run);
  plan.replaceChildren();
  shown.clear();
  follow(reply.body.run);
});

// A visitor who comes back, the next day or later, finds the plan where
// they left it, with any question still open.
const saved = localStorage.getItem(SAVED);
if (saved) follow(saved);

function say(words) {
  status.textContent = words;
}

async function post(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { ok: res.ok, status: res.status, body: await res.json().catch(() => ({})) };
}

/** Follows a run to its end, then the run the agent was woken into, and so on. */
async function follow(run) {
  const me = ++following;
  let current = run;
  while (current && me === following) {
    const answered = await watch(current, me);
    if (me !== following) return;
    // A run that took an answer may be followed by the agent's next one, a
    // moment after it ends; a run with none has a next only if one exists now.
    current = await nextAfter(current, answered ? 20 : 1, me);
  }
  if (me === following) say("");
}

/** Reads one run's events until it ends. Answers whether any question in it was answered. */
function watch(run, me) {
  say("The planner is working.");
  return new Promise((resolve) => {
    let answered = false;
    const source = new EventSource(`/api/plans/${run}/events`);
    source.onmessage = (message) => {
      if (me !== following) return source.close();
      const event = JSON.parse(message.data);
      if (event.type === "RUN_FINISHED") {
        source.close();
        return resolve(answered);
      }
      if (event.name === "canvas") draw(run, event.value);
      if (event.name === "canvas_answer") {
        answered = true;
        settle(run, event.value.n, event.value.block, event.value.answer);
      }
    };
    // EventSource tries again by itself; give up only when the server says no.
    source.onerror = () => {
      if (source.readyState === EventSource.CLOSED) resolve(answered);
    };
  });
}

async function nextAfter(run, tries, me) {
  for (let i = 0; i < tries && me === following; i++) {
    const res = await fetch(`/api/plans/${run}/next`);
    const { run: next } = await res.json().catch(() => ({}));
    if (next) return next;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return null;
}

/** Shows one canvas the agent made. */
function draw(run, canvas) {
  const key = `${run}/${canvas.n}`;
  if (shown.has(key)) return;
  const box = document.createElement("section");
  box.className = "canvas";
  const head = document.createElement("header");
  head.append(`Plan, step ${canvas.n}`);
  if (canvas.outside) head.append(mark("outside", "Written after reading content from outside"));
  if (canvas.fallback) head.append(mark("text", "The agent's words, kept as text"));
  box.append(head);

  const body = drawn && !canvas.fallback && canvas.catalogId?.endsWith(KNOWN_CATALOG)
    ? canvasElement(run, canvas)
    : textForm(run, canvas);
  box.append(body.element);
  plan.append(box);
  shown.set(key, body);
  for (const [block, answer] of Object.entries(canvas.answers ?? {})) settle(run, canvas.n, block, answer);
  box.scrollIntoView({ block: "nearest" });
}

function mark(label, title) {
  const span = document.createElement("span");
  span.className = "mark";
  span.textContent = label;
  span.title = title;
  return span;
}

/** The renderer draws the canvas, and raises canvas-action when a person chooses. */
function canvasElement(run, canvas) {
  const element = document.createElement("agent-canvas");
  element.setAttribute("theme", "follow-page");
  for (const message of canvas.messages) element.receive(message);
  element.addEventListener("canvas-action", (event) => {
    choose(run, canvas.n, event.detail.sourceComponentId, event.detail.context);
  });
  return { element, settle: (block, answer) => element.settle(block, answer) };
}

/** The text form: the canvas as Markdown text, and a plain form for its question. */
function textForm(run, canvas) {
  const element = document.createElement("div");
  const text = document.createElement("pre");
  text.className = "text";
  text.textContent = canvas.text; // text, never markup
  element.append(text);
  const question = (canvas.messages ?? [])
    .flatMap((m) => m.updateComponents?.components ?? [])
    .find((c) => c.component === "Decision" || c.component === "Confirm");
  let form = null;
  if (question && !canvas.fallback) {
    form = replyForm(question, (context) => choose(run, canvas.n, question.id, context));
    element.append(form);
  }
  return {
    element,
    settle(block, answer) {
      if (!form || block !== question.id) return;
      const words = answer.declined ? "none of these" : answer.choice;
      form.replaceWith(Object.assign(document.createElement("p"), {
        textContent: `You chose ${words}.${answer.note ? ` Your note: ${answer.note}` : ""}`,
      }));
      form = null;
    },
  };
}

/** Radio buttons for the options, "None of these" for a decision, and a note. */
function replyForm(question, send) {
  const form = document.createElement("form");
  form.className = "reply";
  const set = document.createElement("fieldset");
  const legend = document.createElement("legend");
  legend.textContent = question.question;
  set.append(legend);
  const options = question.component === "Confirm"
    ? [{ id: "proceed", title: "Proceed" }, { id: "stop", title: "Stop" }]
    : [...question.options, { id: "", title: "None of these" }];
  options.forEach((option, i) => {
    const label = document.createElement("label");
    const radio = Object.assign(document.createElement("input"), {
      type: "radio", name: "choice", value: option.id, required: true, checked: option.id === question.recommended,
    });
    label.append(radio, ` ${option.title}`);
    if (option.id === question.recommended) label.append(" (recommended)");
    set.append(label, document.createElement("br"));
  });
  const note = Object.assign(document.createElement("textarea"), { name: "note", rows: 2, maxLength: 1000, placeholder: "Add a note (optional)" });
  const button = Object.assign(document.createElement("button"), { type: "submit", textContent: "Choose" });
  form.append(set, note, button);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = new FormData(form).get("choice");
    const context = value === "" ? { choice: null, declined: true } : { choice: value };
    if (note.value.trim()) context.note = note.value.trim();
    send(context);
  });
  return form;
}

/** Sends the person's choice to this app, which checks it is their run and passes it on. */
async function choose(run, n, block, context) {
  say("Sending your choice.");
  const reply = await post(`/api/plans/${run}/choice`, { n, sourceComponentId: block, context });
  if (reply.ok) {
    // Answered now, or answered before: either way the choice stands.
    say("Thank you. The planner is working on the next step.");
    settle(run, n, block, reply.body.answer ?? context);
    // The agent is woken into a new run; follow it. A run still going is
    // already being followed, and the wake comes when it ends.
    if (reply.body.woken !== false) follow(run);
  } else if (reply.status === 409 && reply.body.error?.answer) {
    settle(run, n, block, reply.body.error.answer);
    say("That question was answered already, and the first answer stands.");
  } else {
    say(reply.body.error?.message ?? reply.body.error ?? "The choice was not accepted.");
  }
}

function settle(run, n, block, answer) {
  shown.get(`${run}/${n}`)?.settle(block, answer);
}
