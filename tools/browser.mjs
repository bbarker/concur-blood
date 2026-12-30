// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Drives headless Chromium (over CDP) or Firefox (over WebDriver BiDi), without dependencies.
// Set CHROMIUM and FIREFOX to the programs to use; by default they are looked up on the PATH.
import { spawn } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TYPES = { html: "text/html", js: "text/javascript", mjs: "text/javascript", wasm: "application/wasm", css: "text/css", json: "application/json", svg: "image/svg+xml" };

/// Serves folders: `{ "/": "site", "/bench/": "bench/out" }`. Pages are isolated, so that
/// `performance.now()` is precise.
export async function serve(roots) {
  const server = http.createServer((request, reply) => {
    const url = decodeURIComponent(request.url.split("?")[0]);
    const prefix = Object.keys(roots).filter((p) => url.startsWith(p)).sort((a, b) => b.length - a.length)[0];
    let file = prefix && path.join(roots[prefix], path.normalize("/" + url.slice(prefix.length)));
    if (file && fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!file || !fs.existsSync(file)) { reply.writeHead(404); reply.end(); return; }
    reply.writeHead(200, {
      "content-type": TYPES[file.split(".").pop()] ?? "text/plain",
      "cross-origin-opener-policy": "same-origin", "cross-origin-embedder-policy": "require-corp", "cache-control": "no-store",
    });
    fs.createReadStream(file).pipe(reply);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
  const waiting = new Map();
  const listeners = new Set();
  let last = 0;
  socket.onmessage = (message) => {
    const data = JSON.parse(message.data);
    if (data.id !== undefined && waiting.has(data.id)) {
      const [done, fail] = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error) fail(new Error(data.message ?? data.error.message ?? data.error)); else done(data.result);
    } else for (const listener of listeners) listener(data);
  };
  const send = (method, params = {}, extra = {}) => new Promise((done, fail) => {
    waiting.set(++last, [done, fail]);
    socket.send(JSON.stringify({ id: last, method, params, ...extra }));
  });
  return { send, on: (f) => listeners.add(f), close: () => socket.close() };
}

function launch(program, args, pattern) {
  const child = spawn(program, args, { stdio: ["ignore", "ignore", "pipe"] });
  const ready = new Promise((done, fail) => {
    let text = "";
    child.stderr.on("data", (data) => { text += data; const match = text.match(pattern); if (match) done(match[1]); });
    child.on("error", fail);
    child.on("exit", () => fail(new Error(`${program} stopped: ${text.slice(-500)}`)));
  });
  return { child, ready };
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/// Opens a browser with one page. The page has `goto`, `eval`, `click`, `type`, `press` (for so
/// many milliseconds), `mouse` (a click at a place), `drag` (from the first of some places to the last),
/// `screenshot`, `errors` (console errors and uncaught exceptions) and `close`.
export async function open(name, { width = 1000, height = 800, touch = false } = {}) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "concur-"));
  const errors = [];
  let page;
  let child;
  if (name === "chromium") {
    const { child: c, ready } = launch(process.env.CHROMIUM ?? "chromium", ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`,
      "--no-first-run", "--disable-extensions", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", `--window-size=${width},${height}`, "about:blank"], /DevTools listening on (ws:\S+)/);
    child = c;
    const browser = await connect(await ready);
    const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await browser.send("Target.attachToTarget", { targetId, flatten: true });
    const send = (method, params) => browser.send(method, params, { sessionId });
    const events = new Set();
    browser.on((m) => { if (m.sessionId === sessionId) for (const f of events) f(m); });
    events.add((m) => {
      if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
    });
    // A page that asks before it is left waits for an answer. Leave it, as Firefox does here.
    events.add((m) => { if (m.method === "Page.javascriptDialogOpening") send("Page.handleJavaScriptDialog", { accept: m.params.type === "beforeunload" }).catch(() => {}); });
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: touch });
    const evaluate = async (code) => {
      const r = await send("Runtime.evaluate", { expression: code, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    const KEYS = { Enter: ["\r", 13], Tab: ["", 9], Backspace: ["", 8], Escape: ["", 27], ArrowLeft: ["", 37], ArrowUp: ["", 38], ArrowRight: ["", 39], ArrowDown: ["", 40], " ": [" ", 32] };
    const key = async (k, ms = 0) => {
      const [text, code] = KEYS[k] ?? [k, /\w/.test(k) ? k.toUpperCase().charCodeAt(0) : 0];
      await send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", key: k, text, windowsVirtualKeyCode: code });
      if (ms) await sleep(ms);
      await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, windowsVirtualKeyCode: code });
    };
    page = {
      send, on: (f) => events.add(f), eval: evaluate,
      goto: async (url) => { const loaded = new Promise((done) => { const f = (m) => { if (m.method === "Page.loadEventFired") { events.delete(f); done(); } }; events.add(f); }); await send("Page.navigate", { url }); await loaded; },
      mouse: async (x, y, count = 1) => {
        await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
        for (let i = 1; i <= count; i++) for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: i });
      },
      drag: async (points) => {
        for (const [i, [x, y]] of points.entries()) {
          await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: i ? "left" : "none", buttons: i ? 1 : 0 });
          if (i === 0) await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
        }
        const [x, y] = points.at(-1);
        await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
      },
      press: key,
      screenshot: async (file) => fs.writeFileSync(file, Buffer.from((await send("Page.captureScreenshot", {})).data, "base64")),
      quit: () => browser.send("Browser.close").catch(() => {}),
    };
  } else {
    fs.writeFileSync(path.join(profile, "user.js"), 'user_pref("datareporting.policy.dataSubmissionEnabled", false);\nuser_pref("browser.shell.checkDefaultBrowser", false);\n');
    const { child: c, ready } = launch(process.env.FIREFOX ?? "firefox", ["--headless", "--no-remote", "--profile", profile, "--remote-debugging-port", "0"], /WebDriver BiDi listening on (ws:\S+)/);
    child = c;
    const browser = await connect(`${await ready}/session`);
    await browser.send("session.new", { capabilities: {} });
    await browser.send("session.subscribe", { events: ["log.entryAdded"] });
    browser.on((m) => { if (m.method === "log.entryAdded" && m.params.level === "error") errors.push(m.params.text); });
    const { context } = await browser.send("browsingContext.create", { type: "tab" });
    await browser.send("browsingContext.setViewport", { context, viewport: { width, height } });
    const evaluate = async (code) => {
      const r = await browser.send("script.evaluate", { expression: `(async () => JSON.stringify(await (${code})))()`, target: { context }, awaitPromise: true });
      if (r.type !== "success") throw new Error(r.exceptionDetails.text);
      return r.result.value === undefined ? undefined : JSON.parse(r.result.value);
    };
    const KEYS = { Enter: "\uE007", Tab: "\uE004", Backspace: "\uE003", Escape: "\uE00C", ArrowLeft: "\uE012", ArrowUp: "\uE013", ArrowRight: "\uE014", ArrowDown: "\uE015" };
    page = {
      eval: evaluate,
      goto: (url) => browser.send("browsingContext.navigate", { context, url, wait: "complete" }),
      mouse: (x, y, count = 1) => browser.send("input.performActions", { context, actions: [{ type: "pointer", id: "mouse", actions: [{ type: "pointerMove", x: Math.round(x), y: Math.round(y) },
        ...Array.from({ length: count }, () => [{ type: "pointerDown", button: 0 }, { type: "pointerUp", button: 0 }]).flat()] }] }),
      drag: (points) => browser.send("input.performActions", { context, actions: [{ type: "pointer", id: "mouse", actions: [
        ...points.flatMap(([x, y], i) => [{ type: "pointerMove", x: Math.round(x), y: Math.round(y) }, ...i ? [] : [{ type: "pointerDown", button: 0 }]]), { type: "pointerUp", button: 0 }] }] }),
      press: (k, ms = 0) => browser.send("input.performActions", { context, actions: [{ type: "key", id: "keys", actions: [{ type: "keyDown", value: KEYS[k] ?? k }, { type: "pause", duration: ms }, { type: "keyUp", value: KEYS[k] ?? k }] }] }),
      screenshot: async (file) => fs.writeFileSync(file, Buffer.from((await browser.send("browsingContext.captureScreenshot", { context })).data, "base64")),
      quit: () => browser.send("browser.close").catch(() => {}),
    };
  }
  /// Finds an element by selector, or by `text=...` for the innermost element with that text.
  const locate = (what, nth) => `(async () => {
    const what = ${JSON.stringify(what)};
    const all = what.startsWith("text=")
      ? [...document.querySelectorAll("body *")].filter((e) => e.textContent.trim() === what.slice(5) && ![...e.children].some((c) => c.textContent.trim() === what.slice(5)))
      : [...document.querySelectorAll(what)];
    const e = all[${nth}];
    if (!e) return null;
    e.scrollIntoView({ block: "center", behavior: "instant" });
    // An arrow key may still be scrolling the page: wait until the element stands still.
    let was;
    for (let still = 0, i = 0; still < 5 && i < 200; i++) {
      const r = e.getBoundingClientRect();
      const now = [r.x + r.width / 2, r.y + r.height / 2];
      still = was && was[0] === now[0] && was[1] === now[1] ? still + 1 : 0;
      was = now;
      await new Promise(requestAnimationFrame);
    }
    return was;
  })()`;
  const click = async (what, { nth = 0, count = 1 } = {}) => {
    const at = await page.eval(locate(what, nth));
    if (!at) throw new Error(`nothing fits ${what}`);
    await page.mouse(at[0], at[1], count);
    await sleep(30);
  };
  return {
    name, errors, sleep, ...page, click,
    type: async (text) => { for (const c of text) await page.press(c); await sleep(30); },
    press: async (k, ms) => { await page.press(k, ms); await sleep(30); },
    close: async () => {
      const gone = new Promise((done) => child.on("exit", done));
      await page.quit();
      await Promise.race([gone, sleep(3000).then(() => child.kill("SIGKILL"))]);
      await sleep(200);
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
}
