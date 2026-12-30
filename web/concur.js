// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Puts a Concur app written in Blood on a page.
//
//     import { load } from "./concur.js";
//     const { mount } = await load("app.wasm");
//     mount(document.querySelector("#app"));
//
// The app is a wasm module without imports. After every event it hands back a list of
// instructions, and `patch` follows them. See concur/patch.blood for what each one means.

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const SVG = "http://www.w3.org/2000/svg";

/// These do not bubble, so the page has to catch them on their way down.
const CAPTURE = new Set(["focus", "blur", "load", "error", "scroll", "toggle", "mouseenter", "mouseleave"]);

/// Effects every app can use. Each gets the argument and `{ signal, state }`, and returns its
/// answer or a promise of it; throwing makes the effect fail. The signal aborts when the answer is
/// there, or the widget that asked is gone.
export const effects = {
  log: (line) => console.log(line),
  now: () => String(Date.now()),
  random: (below) => String(Math.floor(Math.random() * Number(below))),
  delay: (ms, { signal }) => new Promise((done) => {
    const timer = setTimeout(done, Number(ms), "");
    signal.addEventListener("abort", () => clearTimeout(timer));
  }),
  frame: (_, { signal }) => new Promise((done) => {
    const id = requestAnimationFrame((time) => done(String(Math.round(time))));
    signal.addEventListener("abort", () => cancelAnimationFrame(id));
  }),
  load: (key) => {
    const value = localStorage.getItem(key);
    if (value === null) throw new Error("nothing stored");
    return value;
  },
  store: (pair) => {
    const at = pair.indexOf("\n");
    localStorage.setItem(pair.slice(0, at), pair.slice(at + 1));
  },
  fetch: async (url, { signal }) => {
    const reply = await fetch(url, { signal });
    if (!reply.ok) throw new Error(`${reply.status} ${reply.statusText}`);
    return reply.text();
  },
  request: async (ask, { signal }) => {
    const { method, url, headers, body } = JSON.parse(ask);
    const sent = method === "GET" || method === "HEAD" ? undefined : body;
    const reply = await fetch(url, { method, headers: headers.map(({ name, value }) => [name, value]), body: sent, signal });
    return JSON.stringify({ status: reply.status, body: await reply.text() });
  },
  route: () => location.hash.slice(1),
  "set-route": (route) => { location.hash = route; },
  "route-change": (_, { signal }) => new Promise((done) =>
    addEventListener("hashchange", () => done(location.hash.slice(1)), { signal, once: true })),
  path: () => path(),
  visit: (to) => visit(to, "pushState"),
  "visit-instead": (to) => visit(to, "replaceState"),
  "path-change": (known, { signal }) => {
    // As long as an app asks for this, links to its own pages do not load the page anew.
    addEventListener("click", followLink, { signal });
    return settled(signal, ["popstate", VISITED], () => path() === known ? undefined : path());
  },
  shortcut: (list, { signal }) => new Promise((done) => {
    const wanted = list.split("\n");
    const hear = (event) => {
      const found = wanted.find((shortcut) => isPressed(shortcut, event));
      if (found === undefined) return false;
      event.preventDefault();
      done(found);
      return true;
    };
    if (!listening.length) addEventListener("keydown", tellLast);
    listening.push(hear);
    signal.addEventListener("abort", () => {
      listening.splice(listening.indexOf(hear), 1);
      if (!listening.length) removeEventListener("keydown", tellLast);
    });
  }),
  key: (take, { signal }) => new Promise((done) => {
    addEventListener("keydown", (event) => {
      if (!event.ctrlKey && !event.metaKey && take.split(" ").includes(event.key) && !inField(event)) event.preventDefault();
      done(event.key);
    }, { signal, once: true });
  }),
  held: (arg, { signal }) => {
    watchKeys();
    const [watch, known] = arg.split("\n");
    const wanted = new Set(watch.split(" "));
    return settled(signal, ["keydown", "keyup", "blur"], (event) => {
      if (event?.type === "keydown" && wanted.has(event.key) && !event.ctrlKey && !event.metaKey && !inField(event)) event.preventDefault();
      const now = [...held].filter((key) => wanted.has(key)).sort().join(" ");
      return now === known ? undefined : now;
    });
  },
  click: (_, { signal }) => new Promise((done) => addEventListener("click", () => done(""), { signal, once: true })),
  "window-size": (known, { signal }) => settled(signal, ["resize"], () => {
    const now = `${innerWidth} ${innerHeight}`;
    return now === known ? undefined : now;
  }),
  focus: (selector, { root, drawn }) => drawn(() => {
    const element = root.querySelector(selector);
    element?.focus();
    // What the app has put there already is the start of what somebody types.
    if (element && element === document.activeElement && element.matches("input") && element.value === "") entered = element;
  }),
};

/// Whether a key goes to a field, which needs it itself: to move the cursor, or a slider.
function inField({ target }) { return target.matches?.("input, textarea, select, [contenteditable]"); }

const VISITED = "concur-visited";

function path() { return location.pathname + location.search; }

function visit(to, how) {
  if (to === path()) return;
  history[how](null, "", to);
  dispatchEvent(new Event(VISITED));
}

/// Goes where a link leads without loading a page, if that is what the click is for and the link
/// is to a page of this app.
function followLink(event) {
  const link = event.target.closest?.("a[href]");
  if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  if (link.origin !== location.origin || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
  const to = link.pathname + link.search;
  if (link.hash && to === path()) return;
  event.preventDefault();
  if (to === path()) return;
  visit(to + link.hash, "pushState");
  scrollTo(0, 0);
}

/// What waits for shortcuts. The last one that asked hears of a key first, so a dialog comes
/// before the page that is behind it.
const listening = [];
function tellLast(event) {
  if (event.defaultPrevented || event.isComposing) return;
  for (let i = listening.length - 1; i >= 0; i--) if (listening[i](event)) return;
}

const ON_MAC = /Mac|iPhone|iPad/.test(navigator.platform);

/// Whether `event` is a shortcut such as `Mod+k`, `Alt+Shift+ArrowUp`, `Escape` or `?`. In a field,
/// a key without Ctrl, Alt or ⌘ belongs to the field, except for those that write nothing there.
function isPressed(shortcut, event) {
  const parts = shortcut.split("+");
  const key = parts.pop() || "+";
  const held = new Set(parts.map((part) => part === "Mod" ? (ON_MAC ? "Meta" : "Ctrl") : part));
  // Some keyboards write @ or { with Ctrl and Alt.
  const writes = event.key.length === 1 && event.getModifierState("AltGraph");
  const free = held.size - held.has("Shift") > 0 || /^(Escape|F\d+)$/.test(key);
  if (!free && inField(event)) return false;
  if (event.ctrlKey !== held.has("Ctrl") && !writes || event.metaKey !== held.has("Meta") || event.altKey !== held.has("Alt") && !writes) return false;
  // Shift is needed to write a sign such as `?` at all, on one keyboard and not on another.
  const isSign = key.length === 1 && key.toLowerCase() === key.toUpperCase();
  if (!isSign && event.shiftKey !== held.has("Shift")) return false;
  // On a Mac, Alt with a letter writes another sign.
  const pressed = ON_MAC && event.altKey && /^Key[A-Z]$/.test(event.code) ? event.code[3] : event.key;
  return (pressed === " " ? "space" : pressed.toLowerCase()) === key.toLowerCase();
}

/// Answers with what `look` returns as soon as that is not undefined. It looks now, and after each
/// of the events.
function settled(signal, events, look) {
  const now = look();
  if (now !== undefined) return now;
  return new Promise((done) => {
    for (const name of events) addEventListener(name, (event) => {
      const now = look(event);
      if (now !== undefined) done(now);
    }, { signal });
  });
}

/// The keys that are down, from the first time an app asks.
const held = new Set();
let watching = false;
function watchKeys() {
  if (watching) return;
  watching = true;
  addEventListener("keydown", (event) => held.add(event.key), true);
  addEventListener("keyup", (event) => held.delete(event.key), true);
  addEventListener("blur", () => held.clear(), true);
}

/// Loads an app. `source` is a URL, a `Response`, bytes, a `WebAssembly.Module`, or an object with what such
/// a module exports.
export async function load(source) {
  if (typeof source === "string" || source instanceof URL) source = fetch(source);
  source = await source;
  let instance;
  if (typeof source.concur === "function") {
    instance = { exports: source };
  } else if (source instanceof WebAssembly.Module) {
    instance = await WebAssembly.instantiate(source, {});
  } else if (source instanceof Response) {
    ({ instance } = source.headers.get("content-type")?.startsWith("application/wasm")
      ? await WebAssembly.instantiateStreaming(source, {})
      : await WebAssembly.instantiate(await source.arrayBuffer(), {}));
  } else {
    ({ instance } = await WebAssembly.instantiate(source, {}));
  }
  const app = new App(instance.exports);
  return { mount: (root, options) => new Mount(app, root, options) };
}

/// The wasm module, and one buffer in it for passing bytes back and forth.
class App {
  constructor(wasm) {
    this.wasm = wasm;
    wasm.__wasm_call_ctors?.();
    this.size = 0;
    this.crashed = false;
    this.reserve(65536);
    const length = this.call(8, 0n, 0n, 0, this.size);
    this.names = decoder.decode(this.bytes(length)).split(" ");
  }

  reserve(size) {
    if (size <= this.size) return;
    if (this.size) this.wasm.blood_free(this.at, this.size);
    this.size = Math.max(size, this.size * 2);
    this.at = this.wasm.blood_alloc(this.size, 16) >>> 0;
  }

  /// `input` bytes of the buffer go in, and up to `output` bytes of it come back.
  /// After a crash Blood lets nothing in the module run any more, the other apps in it included.
  call(op, handle, n, input, output) {
    try {
      return Number(this.wasm.concur(op, handle, n, this.at, input, this.at, output));
    } catch (error) { this.crashed = true; throw error; }
  }

  bytes(length) { return new Uint8Array(this.wasm.memory.buffer, this.at, length); }
}

class Mount {
  /// `app` picks one of the module's apps; `effects` adds to the ones above, or replaces them.
  /// With `autofocus: false`, the first view does not take the focus.
  constructor(app, root, options = {}) {
    this.app = app;
    this.root = root;
    this.effects = { ...effects, ...options.effects };
    this.names = app.names.slice();
    this.running = new Map();
    this.busy = false;
    this.drawing = false;
    this.queue = [];
    this.afterwards = [];
    this.stop = new AbortController();
    this.listening = new Map();
    root.textContent = "";
    watchEntering();
    this.handle = app.wasm.concur(0, 0n, BigInt(options.app ?? 0), app.at, 0, app.at, 0);
    this.busy = true;
    this.settle();
    this.busy = false;
    if (options.autofocus !== false) this.takeFocus();
    this.wantsFocus = null;
    if (this.queue.length) this.later(() => false);
  }

  /// Browsers only heed `autofocus` while a page loads, so it is done here for later views.
  takeFocus() {
    const field = this.wantsFocus;
    this.wantsFocus = null;
    if (field?.isConnected) field.focus();
  }

  /// Takes the app off the page and stops whatever it was waiting for.
  unmount() {
    if (this.stop.signal.aborted) return;
    this.stop.abort();
    for (const running of this.running.values()) running.abort();
    this.running.clear();
    if (!this.app.crashed) this.app.call(7, this.handle, 0n, 0, 0);
    this.root.textContent = "";
  }

  /// Does what the app asked for since the last time, and then brings the page up to date.
  settle() {
    this.draw();
    for (const work of this.afterwards.splice(0)) {
      try { work(); } catch (error) { console.error("concur: an effect failed", error); }
    }
  }

  draw() {
    const { app } = this;
    for (;;) {
      const size = app.call(5, this.handle, 0n, 0, 0);
      if (!size) break;
      app.reserve(size);
      app.call(6, this.handle, 0n, 0, size);
      const bytes = app.bytes(size).slice();
      const words = new DataView(bytes.buffer);
      let answered = false;
      for (let at = 0; at < size;) {
        const kind = words.getUint32(at, true);
        const id = words.getUint32(at + 4, true);
        const mid = at + 16 + words.getUint32(at + 8, true);
        const end = mid + words.getUint32(at + 12, true);
        const name = decoder.decode(bytes.subarray(at + 16, mid));
        const arg = decoder.decode(bytes.subarray(mid, end));
        at = end;
        if (kind === 0) answered = this.start(id, name, arg) || answered;
        else if (kind === 1) { this.running.get(id)?.abort(); this.running.delete(id); }
        else if (kind === 2) this.tell(name, arg);
        else this.listen(id, name);
      }
      if (!answered) break;
    }
    const size = app.call(3, this.handle, 0n, 0, 0);
    if (!size) return;
    app.reserve(size);
    const count = app.call(4, this.handle, 0n, 0, size);
    const memory = app.wasm.memory.buffer;
    this.drawing = true;
    try {
      // A copy: a custom element may start another app while this one is being drawn.
      this.patch(new Uint32Array(memory, app.at, count).slice(), decoder.decode(new Uint8Array(memory, app.at + count * 4, size - count * 4)));
    } finally {
      this.drawing = false;
    }
  }

  /// What an effect is given besides its argument. Work for `drawn` is done once the page is up to
  /// date.
  around(signal) { return { signal, root: this.root, drawn: (work) => { this.afterwards.push(work); } }; }

  tell(name, arg) {
    try {
      this.effects[name](arg, this.around(this.stop.signal));
    } catch (error) {
      console.error(`concur: ${name} failed`, error);
    }
  }

  /// Starts an effect. One that has its answer at once is answered before anything is drawn.
  start(id, name, arg) {
    const running = new AbortController();
    this.running.set(id, running);
    let answer;
    try {
      const effect = this.effects[name];
      if (!effect) throw new Error(`there is no effect called ${name}`);
      answer = effect(arg, this.around(running.signal));
    } catch (error) {
      this.answer(id, 1, String(error?.message ?? error));
      return true;
    }
    if (typeof answer?.then !== "function") {
      this.answer(id, 0, String(answer ?? ""));
      return true;
    }
    answer.then(
      (value) => this.later(() => this.running.has(id) && this.answer(id, 0, String(value ?? ""))),
      (error) => this.later(() => this.running.has(id) && this.answer(id, 1, String(error?.message ?? error))),
    );
    return false;
  }

  answer(id, failed, text) {
    this.running.get(id)?.abort();
    this.running.delete(id);
    const bytes = encoder.encode(text);
    this.app.reserve(bytes.length);
    this.app.bytes(bytes.length).set(bytes);
    this.app.call(2, this.handle, BigInt(id * 2 + failed), bytes.length, 0);
    return true;
  }

  /// Does `work` and shows what came of it, after whatever is going on now.
  later(work) {
    if (this.stop.signal.aborted) return;
    this.queue.push(work);
    if (this.busy) return;
    this.busy = true;
    try {
      while (this.queue.length) {
        if (this.queue.shift()()) this.settle();
        if (!this.queue.length && this.wantsFocus) this.takeFocus();
      }
    } finally {
      this.busy = false;
    }
  }

  listen(id, name) {
    this.root.addEventListener(name, (event) => this.event(id, event), {
      capture: CAPTURE.has(name), signal: this.stop.signal, passive: false,
    });
  }

  event(id, event) {
    // Changing the page can make the browser send events, such as when a field with the focus goes.
    if (this.drawing) return;
    // An effect can, too, such as one that puts the focus somewhere. The app is told of that next.
    if (this.busy) { this.queue.push(() => this.dispatch(id, event)); return; }
    if (!this.dispatch(id, event)) return;
    const { target } = event;
    this.busy = true;
    try {
      this.settle();
      // The browser has already changed the field. If the app did not go along, change it back.
      for (const name of ["value", "checked"]) {
        const want = target[KEPT]?.[name];
        if (want !== undefined && target[name] !== want) target[name] = want;
      }
      if (this.wantsFocus) this.takeFocus();
    } finally {
      this.busy = false;
      if (this.queue.length) this.later(() => false);
    }
  }

  /// Gives the app an event. Returns whether it wants to do something about it.
  dispatch(id, event) {
    const { root } = this;
    const target = event.target;
    const path = [];
    for (let node = target; node !== root; node = node.parentNode) {
      if (!node) return false;
      path.push(placeOf(node));
    }
    path.reverse();
    const value = encoder.encode(typeof event.detail === "string" ? event.detail
      : typeof target.value === "string" ? target.value : target.isContentEditable ? target.textContent : "");
    const key = encoder.encode(event.key ?? "");
    const words = path.length + 7;
    const size = words * 4 + key.length + value.length;
    const { app } = this;
    app.reserve(size);
    const memory = new DataView(app.wasm.memory.buffer, app.at, size);
    let at = 0;
    const put = (n) => { memory.setUint32(at, n, true); at += 4; };
    put(id);
    put(path.length);
    path.forEach(put);
    put((target.checked ? 1 : 0) | (event.ctrlKey ? 2 : 0) | (event.shiftKey ? 4 : 0) | (event.altKey ? 8 : 0) | (event.metaKey ? 16 : 0));
    put(event.button ?? 0);
    memory.setFloat32(at, event.offsetX ?? 0, true);
    memory.setFloat32(at + 4, event.offsetY ?? 0, true);
    at += 8;
    put(key.length);
    app.bytes(size).set(key, at);
    app.bytes(size).set(value, at + key.length);
    const result = app.call(1, this.handle, 0n, size, 0);
    if (result & 2) event.preventDefault();
    return result !== 0;
  }

  patch(ops, text) {
    const { names } = this;
    const outer = [];
    const ancestors = [];
    let depth = 0;
    const kept = [];
    let from = 0;
    let parent = this.root;
    let node = parent.firstChild;
    let mark = null;
    let last = null;
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i];
      let n = op >>> 5;
      switch (op & 31) {
        case 0: // skip
          while (n--) node = node.nextSibling;
          break;
        case 1: // enter
          ancestors[depth++] = parent;
          parent = node;
          node = node.firstChild;
          break;
        case 2: // leave
          depth -= n;
          node = (n === 1 ? parent : ancestors[depth + 1]).nextSibling;
          parent = ancestors[depth];
          break;
        case 3: // text
          node.data = text.slice(from, from += n);
          node = node.nextSibling;
          break;
        case 4: // attribute
          if (names[n] === "autofocus") this.wantsFocus = parent;
          else parent.setAttribute(names[n], text.slice(from, from + ops[i + 1]));
          from += ops[++i];
          break;
        case 5: // attribute gone
          parent.removeAttribute(names[n]);
          break;
        case 6: // property
          setProperty(parent, names[n], text.slice(from, from += ops[++i]));
          break;
        case 7: { // new
          const name = names[n];
          const made = name.startsWith("svg:") ? document.createElementNS(SVG, name.slice(4)) : document.createElement(name);
          outer.push(depth, parent, node, made);
          parent = made;
          node = null;
          break;
        }
        case 8: { // close
          last = outer.pop();
          node = outer.pop();
          parent = outer.pop();
          depth = outer.pop();
          parent.insertBefore(last, node);
          break;
        }
        case 9: // new text
          parent.insertBefore(document.createTextNode(text.slice(from, from += n)), node);
          break;
        case 10: // delete
          while (n--) {
            const next = node.nextSibling;
            node.remove();
            node = next;
          }
          break;
        case 11: // clear
          parent.textContent = "";
          node = null;
          break;
        case 12: // copy
          last = last.cloneNode(true);
          outer.push(depth, parent, node, last);
          parent = last;
          node = parent.firstChild;
          break;
        case 13: { // keep
          const next = node.nextSibling;
          kept.push(node);
          node.remove();
          node = next;
          break;
        }
        case 14: // put
          parent.insertBefore(kept[n], node);
          node = kept[n];
          break;
        case 15: // name
          names.push(text.slice(from, from += n));
          break;
        case 16: // mark
          mark = node ? node.previousSibling : parent.lastChild;
          break;
        case 17: // back
          node = mark ? mark.nextSibling : parent.firstChild;
          break;
        case 19: // left
          node = n ? parent.lastChild : null;
          while (--n > 0) node = node.previousSibling;
          break;
        case 18: // property gone
          setProperty(parent, names[n], "");
          delete parent[KEPT][names[n]];
          break;
      }
    }
  }
}

/// How many siblings are before a node. Near either end of the list they are counted here. Further
/// in the browser does it, by way of a range: that is quicker than visiting each one.
function placeOf(node) {
  let before = node.previousSibling;
  let after = node.nextSibling;
  for (let steps = 0; steps < 64; steps++) {
    if (!before) return steps;
    if (!after) return node.parentNode.childNodes.length - 1 - steps;
    before = before.previousSibling;
    after = after.nextSibling;
  }
  return countBefore(node);
}

let range;
let elsewhere;
function countBefore(node) {
  range ??= new Range();
  elsewhere ??= new Document();
  range.setStartBefore(node);
  const place = range.startOffset;
  // A browser keeps ranges up to date when the page changes. In a document of its own it costs
  // nothing.
  range.setStart(elsewhere, 0);
  return place;
}

const KEPT = Symbol("concur");

/// The field that somebody came into with Tab, or an empty one that the app put them in, and that
/// they haven't touched yet. When the app fills it now, the text is selected, so that typing
/// replaces it.
let entered = null;
let tabbed = false;
let entering = false;
function watchEntering() {
  if (entering) return;
  entering = true;
  addEventListener("keydown", (event) => { tabbed = event.key === "Tab"; entered = null; }, true);
  addEventListener("pointerdown", () => { tabbed = false; entered = null; }, true);
  addEventListener("input", () => { entered = null; }, true);
  addEventListener("focus", ({ target }) => { entered = tabbed && target.matches?.("input") ? target : null; }, true);
}

function setProperty(element, name, text) {
  const value = typeof element[name] === "boolean" ? text !== "" : text;
  (element[KEPT] ??= {})[name] = value;
  if (element[name] === value) return;
  element[name] = value;
  if (element === entered && name === "value") element.select();
}
