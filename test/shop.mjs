// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Works test/shop, an app with a server, with a real mouse and keyboard.
//     blood build shop --emit cdylib --target wasm32-unknown-unknown --opt 3 -o build/shop.wasm
//     node test/shop.mjs [chromium|firefox]
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { open } from "../tools/browser.mjs";

const file = (name) => fs.readFileSync(new URL(name, import.meta.url));
const PAGE = `<!doctype html><title>Shop</title><div id="app"></div><script type="module">
  import { load } from "/concur.js";
  const module = await load("/shop.wasm");
  window.mount = (root, app) => module.mount(root, { app });
  window.shop = mount(document.querySelector("#app"), 0);
  document.documentElement.dataset.ready = "";
</script>`;
const asked = [];
let loads = 0;
const server = http.createServer(async (request, reply) => {
  const say = (status, type, body) => { reply.writeHead(status, { "content-type": type }); reply.end(body); };
  if (request.url === "/concur.js") return say(200, "text/javascript", file("../web/concur.js"));
  if (request.url === "/shop.wasm") return say(200, "application/wasm", file("../build/shop.wasm"));
  if (request.url === "/files/list.txt") return say(200, "text/plain", "a list");
  if (request.url === "/favicon.ico") return say(404, "text/plain", "");
  if (request.url === "/orders") {
    let body = "";
    for await (const part of request) body += part;
    asked.push(`${request.method} ${request.headers["x-shop"]} ${body}`);
    return say(422, "text/plain", "Too many");
  }
  loads++;
  say(200, "text/html", PAGE);
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}`;
const page = await open(process.argv[2] ?? "chromium");
const text = () => page.eval(`document.querySelector("#app").innerText.replace(/\\s+/g, " ").trim()`);
const shows = async (part) => {
  for (let i = 0; i < 250; i++) { if ((await text()).includes(part)) return; await page.sleep(20); }
  assert.fail(`expected “${part}” in “${await text()}”`);
};
const start = async (path) => {
  await page.goto(url + path);
  for (let i = 0; i < 250 && !(await page.eval(`document.documentElement.dataset.ready === ""`)); i++) await page.sleep(20);
};
/// A key with others held, as an event: the browser keeps some of these for itself.
const key = (init) => page.eval(`(() => {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...${JSON.stringify(init)} });
  document.activeElement.dispatchEvent(event);
  return event.defaultPrevented;
})()`);

try {
  await start("/apples?x=1");
  await shows("At /apples?x=1");
  assert.equal(loads, 1);
  await page.click(`a[href^="/pears"]`);
  await shows("At /pears?ripe=1");
  assert.equal(await page.eval("location.pathname + location.search"), "/pears?ripe=1");
  await page.click(`a[href="/apples"]`);
  await shows("At /apples");
  await page.eval("history.back()");
  await shows("At /pears?ripe=1");
  assert.equal(loads, 1, "links and Back must not load the page again");
  // Whoever wants a new tab gets one.
  assert.equal(await page.eval(`(() => {
    const event = new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true });
    addEventListener("click", (e) => { window.kept = !e.defaultPrevented; e.preventDefault(); }, { once: true });
    document.querySelector("a").dispatchEvent(event);
    return window.kept;
  })()`), true);

  await page.click("button");
  await shows("Said: 422 Too many");
  assert.deepEqual(asked, ["POST yes 3 pears"]);

  assert.equal(await key({ key: "k" }), false);
  assert.equal(await key({ key: "k", ctrlKey: true }), true);
  await shows("Search");
  // The one that asked last gets it, and the page behind it doesn't.
  assert.equal(await key({ key: "?", shiftKey: true }), true);
  await page.sleep(50);
  assert.ok(!(await text()).includes("Search") && !(await text()).includes("Help"), await text());
  assert.equal(await key({ key: "Escape" }), false, "nothing waits for Escape any more");
  assert.equal(await key({ key: "?", shiftKey: true }), true);
  await shows("Said: Help");
  await page.click("input");
  assert.equal(await key({ key: "?", shiftKey: true }), false, "in a field it is a letter");
  assert.equal(await key({ key: "n", altKey: true }), false);
  assert.equal(await key({ key: "N", altKey: true, shiftKey: true }), true);
  await shows("At /new");

  // Whoever comes into a field with Tab replaces what is in it, even if the app has just changed it.
  const count = () => page.eval(`document.querySelector("[placeholder=Count]").value`);
  const becomes = async (what) => { for (let i = 0; i < 100; i++) { if (await count() === what) return; await page.sleep(20); } assert.fail(`expected ${what}, not ${await count()}`); };
  await start("/count");
  await page.click("[placeholder=Name]");
  await page.press("Tab");
  await becomes("1");
  await page.type("3");
  await becomes("3");
  // Whoever has clicked into it or typed goes on where they are.
  await page.click("[placeholder=Name]");
  await page.click("[placeholder=Count]");
  await becomes("31");
  await page.type("4");
  await becomes("314");
  // The app only puts them there: what is in the field may be the start of what they type.
  await page.click("button:last-of-type");
  await page.sleep(100);
  await page.type("5");
  await becomes("3145");
  // It was empty, and the app fills it while they are there.
  await start("/count");
  await page.click("button:last-of-type");
  await becomes("1");
  await page.type("7");
  await becomes("7");

  await start("/held");
  assert.equal(await key({ key: "ArrowUp" }), true);
  await shows("At /apples");
  assert.equal(await key({ key: "ArrowUp" }), false, "an effect that has answered must be over");

  await start("/going");
  await shows("At /gone");
  await page.click(`a[href="/files/list.txt"]`);
  await shows("At /files/list.txt");
  assert.deepEqual(page.errors, []);

  // After a crash the whole module stands still, but what it left on the page can be taken away.
  assert.deepEqual(await page.eval(`(() => {
    const crashes = [];
    addEventListener("error", (e) => { crashes.push(e.error instanceof WebAssembly.RuntimeError); e.preventDefault(); e.stopImmediatePropagation(); }, { capture: true });
    const root = document.body.appendChild(document.createElement("div"));
    const broken = mount(root, 1);
    root.querySelector("button").click();
    const there = root.innerText;
    broken.unmount();
    shop.unmount();
    return [crashes, there, root.innerText, document.querySelector("#app").innerText];
  })()`), [[true], "Crash", "", ""]);
  console.log("ok");
} finally {
  await page.close();
  server.close();
}
