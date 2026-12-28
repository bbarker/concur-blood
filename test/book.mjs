// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Works every demo of the book on the built site with a real mouse and keyboard, and checks the
// page itself: its links, its width, and that it is silent on the console.
// If the site has the compiler, it also runs every piece of code that can be changed, and changes some.
//     node test/book.mjs [chromium|firefox] [part of a demo's name]
// With SHOTS=folder, it also leaves pictures there.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { open, serve } from "../tools/browser.mjs";

const browser = process.argv[2] ?? "chromium";
const only = process.argv[3] ?? "";
const site = new URL("../site", import.meta.url).pathname;
const server = await serve({ "/": site });
let page;
const until = async (what, code, seconds = 6) => {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await page.sleep(20)) if (await page.eval(code)) return;
  throw new Error(`waited for ${what}`);
};
const start = async (options) => {
  page = await open(browser, options);
  await page.goto(`${server.url}/`);
  await until("the page to start", `document.documentElement.dataset.ready === ""`);
};
await start({ width: 1200, height: 900 });

let id;
const text = () => page.eval(`document.querySelector("#${id}").innerText.replace(/\\s+/g, " ").trim()`);
const count = (what) => page.eval(`document.querySelectorAll("#${id} ${what}").length`);
/// Clicks the nth element of a kind with this text; an empty text fits all.
const click = async (what, { nth = 0, among = "button" } = {}) => {
  const found = await page.eval(`(() => {
    document.querySelectorAll("[data-target]").forEach((e) => delete e.dataset.target);
    const all = [...document.querySelectorAll("#${id} ${among}")].filter((e) => ["", e.textContent.trim()].includes(${JSON.stringify(what)}));
    if (all[${nth}]) all[${nth}].dataset.target = "";
    return all.length > ${nth};
  })()`);
  assert.ok(found, `no ${among} “${what}” in “${await text()}”`);
  await page.click("[data-target]");
};
const field = async (value, { nth = 0, enter = false, among = "input" } = {}) => {
  await click("", { among, nth });
  await page.eval("document.activeElement.select?.()");
  await page.type(value);
  if (enter) await page.press("Enter");
};
const shows = async (part) => {
  try { await until("", `document.querySelector("#${id}").innerText.replace(/\\s+/g, " ").includes(${JSON.stringify(part)})`); }
  catch { assert.fail(`expected “${part}” in “${await text()}”`); }
};
const is = async (all) => assert.equal(await text(), all);

const tests = {
  "tour-hello": () => is("Hello, sailor!"),
  "tour-numbers": async () => { await click("Seven, please"); await is("You picked 7."); },
  "tour-never": async () => { await shows("Hello, sailor!"); await click("Seven, please"); await is("7"); },
  "tour-drinks": async () => { await is("What will it be? Tea Coffee"); assert.equal(await count("li"), 2); },
  "tour-helm": async () => { await click("Starboard"); await is("Hard to starboard!"); },
  "tour-say_hello": async () => { await click("Say hello"); await is("Hello, sailor!"); },
  "tour-pad": async () => { await click("", { among: ".pad" }); assert.match(await text(), /^At \d+, \d+\.$/); },
  "tour-greeting": async () => { await click("Say namaste"); await is("Namaste, sailor!"); },
  "tour-distribute": async () => {
    await is("One drink: TeaCoffee Two drinks: TeaCoffee");
    await click("Tea");
    await is("One drink: One tea. Two drinks: TeaCoffee");
    await click("Tea");
    await is("One drink: One tea. Two drinks: One tea. Coffee");
    await click("Coffee");
    await is("One drink: One tea. Two drinks: One tea. One coffee.");
  },
  "tour-field": async () => {
    await field("Ada");
    await is("“Ada”. Times focused: 1");
    assert.equal(await page.eval(`document.querySelector("#${id} input").value`), "Ada");
  },
  "tour-ping_pong": async () => { for (const next of ["Pong", "Ping", "Pong"]) { await click(""); await is(next); } },
  "tour-counter": async () => { await click("+"); await click("+"); await click("-"); await is("- 1 +"); },
  "tour-sum": async () => {
    await click("+", { nth: 2 });
    await click("-");
    await shows("Together: 6");
    await click("+", { nth: 1 });
    await shows("Together: 7");
  },
  "tour-full_name": async () => {
    await field("Hopper", { nth: 1, enter: true });
    assert.equal(await count("input"), 1);
    await field("Grace", { enter: true });
    await is("Pleased to meet you, Grace Hopper.");
  },
  "effects-log": async () => { await click("Say hello"); await is("Hello, sailor!"); },
  "effects-egg_timer": async () => {
    await click("Boil an egg");
    await shows("Boiling…");
    await click("Cancel");
    await shows("No egg, then.");
    await click("Again");
    await click("Boil an egg");
    await shows("Your egg is ready.");
  },
  "effects-fetch": async () => { await click("Fetch a file"); await shows("namespace examples.hello"); },
  "effects-fingerprint": async () => {
    await field("tea");
    await click("Fingerprint");
    const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("tea")))].map((b) => b.toString(16).padStart(2, "0")).join("");
    await shows(`tea: ${hash}`);
  },
  "effects-price": () => shows("One pot of tea: €19.99"),
  "design-form": async () => {
    await field("Ada");
    await click("", { among: "[type=checkbox]" });
    await click("Submit");
    await is("Welcome, Ada, to be remembered.");
  },
  "design-forms": async () => {
    await field("Grace", { among: "input:not([type=checkbox])", nth: 1 });
    await click("Submit", { nth: 1 });
    await field("Ada");
    await click("Submit");
    await is("Welcome, Ada and Grace.");
  },
  "design-in_turn": async () => {
    for (const name of ["Ada", "Grace"]) { await field(name); await click("Submit"); }
    await is("Ada, Grace");
  },
  "design-tea": async () => { await click("+"); await click("+"); await click("-"); await is("- 1 +"); },
  "design-shop": async () => {
    await click("Order"); await click("Order"); await click("One more");
    await shows("Cups: 2 One moreOrder 2 on their way.");
    await shows("0 on their way. Order 1 came. Order 2 came.");
  },
  "design-one_piece": async () => { await click("Say hello"); await shows("Hello, sailor!"); await click("Start over"); assert.equal(await count("button"), 2); },
  "design-greeter": async () => {
    await click("Say hello");
    await shows("Hello, sailor!");
    await click("Start over");
    await shows("Greeted before: Hello");
  },
  "design-dashboard": async () => {
    await click("Start measuring");
    await click("Make a mark");
    await shows("Marks: 1");
    await shows("Marks: 0");
  },
  "design-steady_dashboard": async () => {
    await click("Start measuring");
    await click("Make a mark");
    const seen = new Set();
    for (let i = 0; i < 60 && seen.size < 2; i++) { seen.add((await text()).match(/It is (\d+)/)[1]); await page.sleep(100); }
    assert.ok(seen.size > 1, "a new reading comes in");
    await shows("Marks: 1");
  },
  "wires-wire": async () => { await shows("Who are you?"); await field("Ada"); await shows("Hello, Ada!"); },
  "wires-both_ways": async () => {
    await click("with, page 1: 0 clicks");
    await click("watch, page 1: 0 clicks");
    await click("Next page");
    await is("Next page with, page 2: 0 clicks watch, page 2: 1 clicks");
  },
  "wires-shy_counter": async () => {
    await click("Clicked 0 times");
    await click("Hide");
    await is("Show");
    await click("Show");
    await shows("Clicked 1 times");
  },
  "wires-trip": async () => { await click("+"); await click("−", { nth: 1 }); await shows("0 bags for 4 days"); },
  "wires-remote": async () => { await click("green"); await shows("You chose green."); await click("red"); await shows("You chose red."); },
  "wires-guests": async () => {
    await click("drinks: 0 clicks");
    await click("The other way round");
    assert.match(await text(), /Mary drinks: 0 clicks.*Grace drinks: 0 clicks.*Ada drinks: 1 clicks/);
    await click("Mary leaves");
    assert.equal(await count("li"), 2);
    await shows("drinks: 1 clicks");
  },
  "wires-memo": async () => {
    await click("Guest 7", { among: "li" });
    await until("the guest to be chosen", `document.querySelector("#${id} .chosen")?.textContent === "Guest 7"`);
    await click("Guest 2", { among: "li" });
    await until("the other guest to be chosen", `[...document.querySelectorAll("#${id} .chosen")].map((e) => e.textContent).join() === "Guest 2"`);
  },
  "signals-hello": async () => { await click("Say hello"); await shows("Hello, sailor!"); await click("Start over"); assert.equal(await count("button"), 2); },
  "signals-hellos": async () => {
    await click("Say namaste", { nth: 1 });
    await click("Start over");
    await shows("Greeted with: ?, Namaste");
    await click("Say hello");
    await click("Start over");
    await shows("Greeted with: Hello, ?");
  },
  "signals-title_on_top": async () => {
    await click("Say namaste", { nth: 1 });
    await click("Start over");
    await click("Say hello");
    await click("Start over");
    await shows("Greeted with: Hello, Namaste");
  },
  "signals-ticker": async () => {
    await click("Start the clock");
    await click("+");
    await click("+");
    await shows("2");
    await shows("3");
  },
  "signals-temperatures": async () => { await click("+"); await shows("21 °C is about 69 °F."); },
  "signals-order": async () => { await click("+"); await click("Order"); await is("2 cups of tea, coming up."); },
  "interop-stars": async () => {
    await click("", { nth: 3 });
    await shows("4 out of 5. Thank you!");
    assert.equal(await page.eval(`document.querySelector("#${id} [value='4']").textContent`), "★★★★☆");
    await click("Take it back");
    await shows("How was it?");
  },
  "questions-ask": async () => { await field("Ada", { enter: true }); await is("Hello, Ada"); },
  "questions-door": async () => {
    await click("Knock");
    await shows("Nobody answers.");
    await click("Handle");
    await field("Ada", { enter: true });
    await shows("Come in, Ada.");
  },
  "questions-guest_book": async () => {
    for (const name of ["Ada", "Grace", "Mary"]) { await field(name, { enter: true }); await shows(`Hello, ${name}.`); await click("Next"); }
    await is("That was Ada, Grace and Mary.");
  },
  "questions-folders": async () => { await click("opera"); await shows("Opened: opera"); },
  // Last: it loads the page again.
  "terminal-panel": async () => { await click("One more"); await shows("Cups today: 4"); await click("Forget it"); await shows("Cups today: 0"); },
  "questions-order": async () => {
    await click("Coffee");
    await shows("How much coffee?");
    await page.eval("location.reload()").catch(() => {});
    await page.sleep(300);
    await until("the page to start again", `document.documentElement.dataset.ready === ""`);
    await shows("How much coffee?");
    await click("Large");
    await shows("Large coffee, coming up.");
    await click("Order again");
    await shows("What would you like?");
  },
};

let failed = 0;
let ran = 0;
const attempt = async (name, body) => {
  if (!name.includes(only)) return;
  ran++;
  try { await body(); } catch (error) { failed++; console.log(`${browser}: ${name}: ${error.message}`); }
};
const shot = async (name) => { if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); await page.screenshot(path.join(process.env.SHOTS, `${browser}-${name}.png`)); } };

const shown = await page.eval(`[...document.querySelectorAll("[data-demo]")].map((e) => e.id.replace("demo-", ""))`);
assert.deepEqual(shown.filter((name) => !tests[name]), [], "every demo has a test");
for (const name of Object.keys(tests)) {
  id = `demo-${name}`;
  await attempt(name, tests[name]);
}

// ---- Changing the code -------------------------------------------------------------------------

/// The nth piece of code with this name.
const piece = (name, nth = 0) => {
  const element = `[...document.querySelectorAll('.code[data-piece="${name}"]')][${nth}]`;
  const press = async (label) => {
    await page.eval(`(() => {
      document.querySelectorAll("[data-target]").forEach((e) => delete e.dataset.target);
      [...${element}.querySelectorAll("button")].find((e) => e.textContent === "${label}" && !e.hidden).dataset.target = "";
    })()`);
    await page.click("[data-target]");
  };
  const said = () => page.eval(`${element}.querySelector(".status").textContent`);
  return {
    press, said,
    edit: async () => {
      const open = await page.eval(`(() => {
        const area = ${element}.querySelector("textarea");
        ${element}.scrollIntoView({ block: "center", behavior: "instant" });
        area?.focus({ preventScroll: true });
        return !!area;
      })()`);
      if (!open) await press("Edit");
    },
    /// Changes a part of the code at once, as if it was pasted over.
    change: (from, to) => page.eval(`(() => {
      const area = ${element}.querySelector("textarea");
      const at = area.value.indexOf(${JSON.stringify(from)});
      if (at < 0) throw new Error("the code has no " + ${JSON.stringify(from)});
      area.setSelectionRange(at, at + ${from.length});
      area.setRangeText(${JSON.stringify(to)}, at, at + ${from.length}, "end");
      area.dispatchEvent(new Event("input"));
    })()`),
    run: async () => {
      await press("Run");
      await until(`the program to be compiled, after “${await said()}”`, `!${element}.hasAttribute("aria-busy")`, 120);
      return said();
    },
    mistakes: () => page.eval(`[...${element}.querySelectorAll(".mistakes li")].map((e) => e.textContent)`),
    /// What the piece shows gets the name that the tests look for.
    stage: () => page.eval(`(() => {
      const stage = document.getElementById(${element}.dataset.stage) ?? ${element}.nextElementSibling?.querySelector(".stage");
      if (stage) stage.id ||= "demo-own";
      return stage?.id;
    })()`),
    reset: async () => { await press("Reset"); await page.eval(`document.getElementById("demo-own")?.remove()`); },
  };
};

const all = await page.eval(`[...document.querySelectorAll(".code[data-piece]")].map((e) => ({ ...e.dataset }))`);
if (!all.length) console.log(`${browser}: note: this site was built without PLAY=1, so its code can't be changed`);
const tools = () => page.eval(`document.querySelectorAll(".tools").length`);
/// Turns editing on, whatever part of the tests runs.
const editing = async () => { if (all.length && !await tools()) await page.click("#editing label"); };
if (all.length) await attempt("the switch for editing", async () => {
  assert.equal(await tools(), 0);
  await page.click("#editing label");
  assert.equal(await tools(), all.length);
  // It stays as it was left.
  await page.goto(`${server.url}/`);
  await until("the page to start again", `document.documentElement.dataset.ready === ""`);
  assert.equal(await page.eval(`document.querySelector("#editing input").checked`), true);
  assert.equal(await tools(), all.length);
});
await editing();
// The compiled program, the interpreted one and the compiled one again must all pass the demo's test.
const counted = {};
for (const { piece: name, shows: demo, tests: tested } of all) {
  const nth = counted[name] = (counted[name] ?? -1) + 1;
  await attempt(`running ${name}`, async () => {
    const it = piece(name, nth);
    await it.edit();
    const said = await it.run();
    assert.deepEqual(await it.mistakes(), []);
    assert.equal(said, tested === undefined ? "" : said.startsWith("The tests") ? "The tests pass." : "The test passes.");
    id = await it.stage();
    if (!demo) return assert.equal(id, undefined);
    // This one is there to fail.
    if (demo === "questions.wrong_door") {
      await click("Knock");
      await shows("Nobody answers.");
      await click("Handle");
      await shows(": a_widget_must_take_the_same_steps_every_time");
      await click("Start again");
      await click("Knock");
      await shows("Nobody answers.");
    } else if (demo === "questions.order") {
      await click("Coffee");
      await click("Large");
      await click("Order again");
      await shows("What would you like?");
    } else await tests[demo === "starter.hello" ? "tour-say_hello" : demo.replace(/\W/g, "-")]();
    await it.reset();
    assert.equal(await it.said(), "");
  });
}
if (all.length) {
  await attempt("changing a text", async () => {
    const it = piece("tour.sailor");
    id = "demo-tour-hello";
    await it.edit();
    // The mouse puts the caret behind the code's last line.
    await page.eval(`(() => { const area = document.activeElement; const at = area.value.indexOf("sailor!") + 6; area.setSelectionRange(at, at); })()`);
    for (let i = 0; i < 6; i++) await page.press("Backspace");
    await page.type("captain");
    assert.equal(await page.eval(`document.activeElement.previousElementSibling.textContent.trimEnd() === document.activeElement.value.trimEnd()`), true);
    assert.equal(await it.run(), "This is your version.");
    await is("Hello, captain!");
    await it.reset();
    await is("Hello, sailor!");
  });
  await attempt("changing two pieces of one demo", async () => {
    const [counter, sum] = [piece("tour.counter"), piece("tour.sum")];
    id = "demo-tour-sum";
    await counter.edit();
    await counter.change(`"+"`, `"more"`);
    await sum.edit();
    await sum.change("Together", "In all");
    assert.equal(await sum.run(), "This is your version.");
    await click("more", { nth: 2 });
    await shows("In all: ");
    await sum.reset();
    await until("the first change to stay", `document.querySelector("#${id}").innerText.includes("Together") && document.querySelector("#${id}").innerText.includes("more")`, 60);
    await counter.reset();
  });
  await attempt("a mistake", async () => {
    const it = piece("tour.counter");
    await it.edit();
    await it.change("d.button", "d.buton");
    assert.equal(await it.run(), "Blood found a mistake.");
    const [mistake] = await it.mistakes();
    assert.match(mistake, /^line \d+: .*buton/);
    await it.press(mistake.match(/^line \d+/)[0]);
    assert.equal(await page.eval(`(() => { const area = document.activeElement; return area.value.slice(0, area.selectionStart).split("\\n").length; })()`), Number(mistake.match(/\d+/)[0]));
    await shot("mistake");
    await it.change("d.buton", "d.button");
    assert.equal(await it.run(), "");
    assert.deepEqual(await it.mistakes(), []);
    await it.reset();
  });
  await attempt("a compiler that crashes", async () => {
    const it = piece("tour.sailor");
    id = "demo-tour-hello";
    await it.edit();
    await it.change("sailor", "captain");
    // The next message to the worker comes without a program in it.
    await page.eval(`(() => {
      const send = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (message) {
        Worker.prototype.postMessage = send;
        send.call(this, { ...message, arg: null });
      };
    })()`);
    assert.match(await it.run(), /^That did not work: /);
    assert.equal(await it.run(), "This is your version.");
    await is("Hello, captain!");
    await it.reset();
  });
  await attempt("going back after a mistake, without a demo in the page", async () => {
    const it = piece("questions.wrong-steps");
    await it.edit();
    await it.change("ui.text", "ui.txt");
    assert.match(await it.run(), /^Blood found /);
    await it.reset();
    assert.equal(await it.said(), "");
    assert.deepEqual(await it.mistakes(), []);
    assert.equal(await it.stage(), undefined);
  });
  await attempt("a test that fails", async () => {
    const it = piece("effects.timer-test");
    await it.edit();
    await it.change("ready", "cold");
    assert.equal(await it.run(), "The test fails.");
    assert.deepEqual(await it.mistakes(), ["line 12: this is not so"]);
    await it.reset();
  });
  await attempt("changing JavaScript", async () => {
    const it = piece("js.price");
    id = "demo-effects-price";
    await it.edit();
    await it.change(`"en"`, `"de"`);
    await it.run();
    await shows("19,99 €");
    await it.reset();
    await shows("€19.99");
    const stars = piece("js.stars");
    id = "demo-interop-stars";
    await stars.edit();
    await stars.change("★", "♥");
    await stars.run();
    await click("", { nth: 1 });
    await shows("♥♥☆☆☆ 2 out of 5.");
    await stars.reset();
    await click("", { nth: 1 });
    await shows("★★☆☆☆ 2 out of 5.");
  });
}
if (all.length) await attempt("turning editing off, and on again", async () => {
  const code = () => page.eval(`[...document.querySelectorAll("main pre")].map((e) => e.outerHTML).join("")`);
  const before = await page.eval(`fetch("./").then((r) => r.text()).then((html) => [...new DOMParser().parseFromString(html, "text/html").querySelectorAll("main pre")].map((e) => e.outerHTML).join(""))`);
  const [sailor, door, price] = [piece("tour.sailor"), piece("questions.wrong-steps"), piece("js.price")];
  await door.edit();
  await door.run();
  await price.edit();
  await price.change(`"en"`, `"de"`);
  await price.run();
  await sailor.edit();
  await sailor.change("sailor", "captain");
  await sailor.run();
  id = "demo-tour-hello";
  await is("Hello, captain!");
  await page.click("#editing label");
  assert.equal(await tools(), 0);
  assert.equal(await page.eval(`document.querySelectorAll(".sheet, .mistakes, .code.open, .code .live, .code + .live .stage:not([id])").length`), 0);
  assert.equal(await code(), before);
  await is("Hello, sailor!");
  id = "demo-effects-price";
  await shows("€19.99");
  // While the compiler is still on its way.
  await page.click("#editing label");
  await sailor.edit();
  await sailor.press("Run");
  await page.click("#editing label");
  await page.sleep(300);
  assert.equal(await tools(), 0);
  await page.click("#editing label");
  await sailor.edit();
  await sailor.change("sailor", "captain");
  assert.equal(await sailor.run(), "This is your version.");
  id = "demo-tour-hello";
  await is("Hello, captain!");
  await sailor.reset();
});
await attempt("links", async () => {
  const links = await page.eval(`[...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"))`);
  const missing = [];
  for (const link of new Set(links)) {
    if (/^https:/.test(link)) continue;
    const [file, hash] = link.split("#");
    if (hash && !file) { if (!await page.eval(`!!document.getElementById(${JSON.stringify(hash)})`)) missing.push(link); continue; }
    const target = path.join(site, file === "./" ? "index.html" : file);
    if (!fs.existsSync(target)) missing.push(link);
    // The sections of the examples page are made from its list.
    else if (hash && file === "examples.html" && !fs.readFileSync(path.join(site, "demos.js"), "utf8").includes(`["${hash}"`)) missing.push(link);
  }
  // The benchmark page is made separately.
  const known = missing.filter((link) => link === "benchmark.html");
  if (known.length) console.log(`${browser}: note: site/benchmark.html is not there yet`);
  assert.deepEqual(missing.filter((link) => link !== "benchmark.html"), []);
});
await attempt("contents", async () => {
  await page.click(`.toc a[href="#signals"]`);
  await until("the chapter to scroll into view", `Math.abs(document.querySelector("#signals").getBoundingClientRect().top - 64) < 60`);
  await until("the contents to follow", `document.querySelector(".toc [aria-current]")?.hash === "#signals"`);
});
await attempt("silent console", () => assert.deepEqual(page.errors, []));
const WIDTH = `document.documentElement.scrollWidth - document.documentElement.clientWidth`;
await attempt("width on a desktop", async () => assert.equal(await page.eval(WIDTH), 0));
const views = async (name) => {
  if (all.length) {
    await page.eval(`(() => { const e = document.querySelector('.code[data-piece="tour.counter"] .tools button:not([hidden])'); if (e.textContent === "Edit") e.click(); })()`);
    assert.equal(await page.eval(WIDTH), 0);
  }
  for (const [part, what] of [["top", "h1"], ["aside", "#aside-1"], ["bind", "#aside-2"], ["tour", "#event-handling"], ["editor", "#demo-tour-counter"], ["monoid", "#aside-3"], ["applicative", "#aside-4"], ["wires", "#keys"], ["interop", "#components-made-elsewhere"], ["table", "#what-things-are-called"], ["demos", "#a-part-of-a-wire"], ["guests", "#demo-wires-guests"], ["stars", "#demo-interop-stars"], ["fetch", "#demo-effects-fetch"]]) {
    await page.eval(`document.querySelector("${what}").scrollIntoView({ behavior: "instant" })`);
    if (part === "top") await page.eval(`scrollTo({ top: 0, behavior: "instant" })`);
    await page.sleep(150);
    await shot(`${name}-${part}`);
  }
};
await views("desktop");
const dark = () => page.send?.("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
if (browser === "chromium") { await dark(); await views("desktop-dark"); }
await page.close();

await start({ width: 390, height: 844, touch: true });
await editing();
await attempt("width on a phone", async () => assert.equal(await page.eval(WIDTH), 0));
await attempt("contents on a phone", async () => {
  assert.equal(await page.eval(`document.querySelector(".toc details").open`), false);
  await views("phone");
  await page.eval(`scrollTo({ top: 0, behavior: "instant" })`);
  await page.click(".toc summary");
  await page.sleep(100);
  await shot("phone-contents");
  await page.click(`.toc a[href="#testing"]`);
  assert.equal(await page.eval(`document.querySelector(".toc details").open`), false);
  await until("the chapter to scroll into view", `Math.abs(document.querySelector("#testing").getBoundingClientRect().top - 64) < 80`);
});
if (browser === "chromium") { await dark(); await views("phone-dark"); }
await attempt("silent console on a phone", () => assert.deepEqual(page.errors, []));
await page.close();
server.close();
console.log(`${browser}: ${ran - failed} of ${ran} passed`);
process.exit(failed ? 1 : 0);
