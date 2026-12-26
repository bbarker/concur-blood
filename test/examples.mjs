// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Works every example on the built site with a real mouse and keyboard.
//     node test/examples.mjs [chromium|firefox] [part of a name]
import assert from "node:assert/strict";
import { open, serve } from "../tools/browser.mjs";

const browser = process.argv[2] ?? "chromium";
const only = process.argv[3] ?? "";
const server = await serve({ "/": new URL("../site", import.meta.url).pathname });
const page = await open(browser, { width: 1000, height: 900 });
await page.goto(`${server.url}/examples.html`);
const until = async (what, code) => {
  for (let i = 0; i < 250; i++) {
    if (await page.eval(code)) return;
    await page.sleep(20);
  }
  throw new Error(`waited for ${what}`);
};
await until("the page to start", `document.documentElement.dataset.ready === ""`);

let id;
/// What the example shows, with the space between its parts made even.
const text = () => page.eval(`document.querySelector("#${id} .stage").innerText.replace(/\\s+/g, " ").trim()`);
const count = (what) => page.eval(`document.querySelectorAll("#${id} .stage ${what}").length`);
const get = (what, code) => page.eval(`(($) => ${code})(document.querySelector("#${id} .stage ${what}"))`);
/// Clicks the nth button (or other element) with this text, or that fits a selector.
const click = async (what, options = {}) => {
  const { nth = 0, among = "button" } = options;
  await page.eval(`(() => {
    document.querySelectorAll("[data-target]").forEach((e) => delete e.dataset.target);
    const all = [...document.querySelectorAll("#${id} .stage ${among}")].filter((e) => ${JSON.stringify(what)} === "" || e.textContent.trim() === ${JSON.stringify(what)});
    if (all[${nth}]) all[${nth}].dataset.target = "";
  })()`);
  await page.click("[data-target]", { count: options.count });
};
const field = async (what, value, { enter = false, nth = 0 } = {}) => {
  await click("", { among: what, nth });
  await page.eval(`document.activeElement.select?.()`);
  await page.type(value);
  if (enter) await page.press("Enter");
};
/// Picks an option of a select. How its list opens differs between browsers.
const choose = (what, value) => get(what, `(($.value = ${JSON.stringify(value)}), $.dispatchEvent(new Event("input", { bubbles: true })), $.dispatchEvent(new Event("change", { bubbles: true })), null)`);
const shows = async (part) => { try { await until("", `document.querySelector("#${id} .stage").innerText.replace(/\\s+/g, " ").includes(${JSON.stringify(part)})`); } catch { assert.fail(`expected “${part}” in “${await text()}”`); } };

const tests = {
  hello: async () => {
    await click("For the 0 time, hello sailor!");
    await click("For the 1 time, hello sailor!");
    assert.equal(await text(), "For the 2 time, hello sailor!");
  },
  counter: async () => {
    await click("Increment", { nth: 1 });
    await click("Decrement");
    assert.equal(await text(), "State: -1 IncrementDecrement State: 101 IncrementDecrement");
  },
  "focus-count": async () => {
    await field("input", "hi");
    await page.press("Tab");
    await click("", { among: "input" });
    assert.match(await text(), /input is "hi", and you have focused it 2 times/);
    assert.equal(await get("input", "$.value"), "hi");
  },
  "feet-to-inches": async () => {
    await click("Increment");
    await click("Increment", { nth: 1 });
    assert.match(await text(), /feet: 1 .*inches: 13/);
  },
  login: async () => {
    await field("input", "eve", { enter: true });
    assert.match(await text(), /Login Failed for user 'eve'/);
    await field("input", "demo");
    await click("Login");
    assert.match(await text(), /^Task Logged in as demo Logout HELLO Demo!$/);
    await click("Logout");
    assert.match(await text(), /^Login/);
  },
  routing: async () => {
    await click("Page 2", { among: "a" });
    await shows("You are on Page 2");
    assert.equal(await page.eval("location.hash"), "#/2");
    await page.eval("history.back()");
    await shows("You are on the Homepage");
    await click("Page 1", { among: "a" });
    await click("Go Home", { among: "a" });
    await shows("You are on the Homepage");
  },
  tabs: async () => {
    await click("4");
    await click("Increment");
    await click("Increment");
    await click("0");
    await click("Child 1");
    assert.match(await text(), /You have selected 1/);
    await click("4");
    assert.match(await text(), /State: 2/);
  },
  wire: async () => {
    await click("0", { nth: 2 });
    assert.equal(await count("button"), 3);
    assert.match(await text(), /other two 0 These two counters have the same state 1 ?1$/);
  },
  interop: async () => {
    await click("For the 0 time, hello sailor!");
    await click("JavaScript button: count is 0");
    await click("JavaScript button: count is 1");
    assert.match(await text(), /For the 1 time, hello sailor!.*count is 2.*clicked 2 times/);
  },
  keyboard: async () => {
    const focus = () => page.eval(`[...document.querySelectorAll("#keyboard td")].find((e) => e.style.background === "lightblue").textContent`);
    await page.press("ArrowUp");
    assert.equal(await focus(), "Enter");
    await click("start listening");
    await page.press("ArrowUp");
    assert.equal(await focus(), "Up");
    await page.press("Enter");
    assert.match(await text(), /You clicked: Up stop listening/);
    await page.press("ArrowDown");
    await page.press("ArrowRight");
    assert.equal(await focus(), "Right");
    await click("stop listening");
    await page.press("ArrowLeft");
    assert.equal(await focus(), "Right");
  },
  signals: async () => {
    await click("Increment this count -> 0");
    await click("Increment this count -> 1");
    await click("Decrement this count -> 2");
    assert.match(await text(), /^1 /);
  },
  "edit-headings": async () => {
    await click("", { among: "h5", count: 2 });
    await field("input", "Fruit", { enter: true });
    assert.match(await text(), /^Fruit/);
    await click("New", { nth: 1 });
    assert.equal(await count("li"), 4);
    await click("Delete");
    assert.equal(await text(), "Tree Deleted");
  },
  "edit-headings-signals": async () => {
    await click("", { among: "h5", count: 2, nth: 1 });
    await field("input", "Apple", { enter: true });
    assert.match(await text(), /Apple/);
    await click("New", { nth: 1 });
    assert.equal(await count("li"), 4);
    await click("Delete");
    assert.equal(await count("li"), 0);
  },
  todos: async () => {
    await field("input", "Milk", { enter: true });
    await field("input", "Bread", { enter: true });
    assert.equal(await get("input", "$.value"), "");
    await click("", { among: "[type=checkbox]", nth: 1 });
    await click("Active");
    assert.equal(await count("[type=checkbox]"), 1);
    await click("Bread", { among: "span", count: 2 });
    await field("span input", "Rye", { enter: true });
    assert.equal(await page.eval(`localStorage.getItem("todos")`), "Rye\tF\nMilk\tT");
    await click("All");
    await click("Delete", { nth: 1 });
    assert.equal(await page.eval(`localStorage.getItem("todos")`), "Rye\tF");
  },
  calc: async () => {
    for (const key of ["1", "2", "⏎", "3", "-"]) await click(key);
    assert.match(await text(), /^9 /);
    await click("C");
    assert.match(await text(), /^0 /);
  },
  ajax: async () => {
    // Reddit is not asked in a test.
    await page.eval(`(() => { const real = fetch; window.answers = []; window.fetch = (url, options) => String(url).startsWith("https://www.reddit.com/")
      ? new Promise((done) => answers.push(() => done(new Response(JSON.stringify({ data: { children: [{ data: { title: "From " + url } }] } })))))
      : real(url, options); })()`);
    await click("Fetch posts", { nth: 1 });
    await click("Fetch posts", { nth: 1 });
    await shows("Loading...");
    await page.eval("answers.forEach((f) => f())");
    await shows("From https://www.reddit.com/r/purescript.json");
    await shows("From https://www.reddit.com/r/haskell.json");
    assert.equal(await count("button"), 4);
  },
  color: async () => {
    await click("get an example");
    assert.equal(await count("span"), 16);
    await field("textarea", "ab #123456");
    assert.equal(await count("span"), 1);
    assert.equal(await get("span", "getComputedStyle($).backgroundColor"), "rgb(18, 52, 86)");
  },
  timers: async () => {
    await click("Start timer", { nth: 1 });
    await click("Start timer", { nth: 2 });
    await click("Cancel", { nth: 1 });
    assert.equal(await count("button"), 5);
    assert.match(await text(), /Timer 4 Previous time - \d+ ms/);
    await shows("Timer 2 Previous time - 30");
  },
  elm: async () => {
    await field("[type=text]", "Ada");
    await click("", { among: "[type=checkbox]" });
    await click("Submit");
    assert.match(await text(), /Your name was set to "Ada"\. You also requested that we remember you/);
  },
  "button-list": async () => {
    for (const list of ["FAST list", "SLOW list (a widget for each button)"]) {
      await click(list);
      assert.equal(await count("button"), 50000);
      await click("49999");
      assert.match(await text(), /You clicked button#49999/);
      await click("Restart?");
    }
  },
  "tail-rec": async () => {
    await click("Start Tail Recursion Demo");
    await until("forty rounds", `+document.querySelector("#tail-rec .stage").innerText.match(/call # (\\d+)/)?.[1] >= 40`);
    await click("Stop it!");
    assert.match(await text(), /Ran \d+ recursive calls\. Restart \(iteration # 2\)\?/);
  },
  bug: async () => {
    await click("Button");
    assert.equal(await text(), "false");
  },
  performance: async () => {
    await click("Create 1,000 rows");
    assert.equal(await count("tbody tr"), 1000);
    await click("Swap Rows");
    assert.equal(await get("tbody tr:nth-child(2) td", "$.textContent"), "999");
    await click("", { among: "tbody tr:nth-child(3) td:nth-child(2) a" });
    assert.equal(await get("tr.danger td", "$.textContent"), "3");
    // A click finds its row wherever it is: near either end, or far from both.
    for (const n of [1, 64, 65, 66, 500, 935, 936, 937, 1000]) {
      await click("", { among: `tbody tr:nth-child(${n}) td:nth-child(2) a` });
      assert.equal(await get(`tbody tr:nth-child(${n})`, "$.className"), "danger");
      assert.equal(await count("tr.danger"), 1);
    }
    await click("", { among: "tbody tr:nth-child(1) td:nth-child(3) a" });
    assert.equal(await count("tbody tr"), 999);
    await click("Clear");
    assert.equal(await count("tbody tr"), 0);
  },
  "click-counter": async () => {
    const now = async () => Number((await text()).match(/(\d+) clicks/)[1]);
    // Earlier clicks and seconds have been counted. The button and the page make eleven.
    const before = await now();
    await click("Increment by 10");
    const after = await now();
    assert.ok(after >= before + 11 && after <= before + 12, `${before} to ${after}`);
    await page.sleep(1100);
    assert.ok(await now() > after);
  },
  todomvc: async () => {
    await field(".new-todo", "Buy milk", { enter: true });
    await field(".new-todo", "Bake bread", { enter: true });
    assert.equal(await get(".new-todo", "$ === document.activeElement"), true);
    await click("", { among: ".toggle" });
    assert.match(await text(), /1 item left/);
    await click("Bake bread", { among: "label", count: 2 });
    // The field takes the focus when it appears.
    assert.equal(await get(".edit", "$ === document.activeElement"), true);
    await page.press("Backspace");
    await page.type("s");
    await click("todos", { among: "h1" });
    assert.match(await text(), /Buy milk Bake breas/);
    await click("Completed", { among: "a" });
    assert.equal(await count(".todo-list li"), 1);
    await click("Clear completed (1)");
    await click("All", { among: "a" });
    assert.equal(await count(".todo-list li"), 1);
  },
  jumper: async () => {
    await click("Start");
    const label = () => get("svg", `$.getAttribute("aria-label")`);
    assert.equal(await label(), "A figure that stands");
    const scroll = await page.eval("scrollY");
    await page.press("ArrowUp", 80);
    await until("a jump", `document.querySelector("#jumper svg").getAttribute("aria-label") === "A figure that jumps"`);
    await until("a landing", `document.querySelector("#jumper svg").getAttribute("aria-label") === "A figure that stands"`);
    assert.equal(await page.eval("scrollY"), scroll);
    await click("Stop");
    assert.equal(await text(), "Start");
  },
  hilo: async () => {
    let low = 1, high = 100;
    for (;;) {
      const guess = (low + high) >> 1;
      await field("input", String(guess), { enter: true });
      const now = await text();
      if (now.includes("You guessed it!")) break;
      if (now.includes(`${guess} - Go High!`)) low = guess + 1; else high = guess - 1;
      assert.ok(low <= high, now);
    }
    await click("Play again");
    assert.equal(await count("input"), 1);
  },
  splits: async () => {
    await click("Start Run");
    await click("Enter Time");
    await click("Boss 2");
    await field("input", "1:02:03", { enter: true });
    assert.match(await text(), /Boss 2 \(none\) \+1:2:3/);
    await click("Cancel Run (& save new bests)");
    assert.match(await text(), /Boss 2 1:2:3/);
  },
  menu: async () => {
    await click("Colors");
    await click("Orange");
    assert.equal(await text(), "You picked - Orange Restart");
  },
  "multi-entry": async () => {
    await click("Banana");
    await click("Yellow");
    await click("Banana", { nth: 1 });
    assert.match(await text(), /Current entries Banana/);
  },
  "lucky-number": async () => {
    await page.press("Enter");
    await shows("Here's a random number");
    assert.match(await text(), /number \d+$/);
  },
  snake: async () => {
    await click("Play");
    await page.press("ArrowUp");
    await until("the snake to run into the wall", `document.querySelector("#snake .stage").innerText.includes("Your best snake was")`);
  },
  drop: async () => {
    const label = () => get("svg", `$.getAttribute("aria-label")`);
    const start = await label();
    await click("Start");
    const scroll = await page.eval("scrollY");
    await page.press("ArrowRight", 300);
    assert.notEqual(await label(), start);
    await page.press("ArrowDown", 80);
    assert.equal(await page.eval("scrollY"), scroll);
    await page.press("p");
    await shows("Time stands still.");
    const now = await label();
    await page.sleep(60);
    assert.equal(await label(), now);
    await click("Go on");
    await shows("Walk with the arrow keys.");
    // Two bugs, the drop, and the letters that it has not come to yet.
    assert.ok([7, 8].includes(await count("use")));
    assert.ok(await get("use:last-of-type", "$.getBoundingClientRect().width > 20"));
  },
  "seven-guis": async () => {
    await click("Count");
    await click("Count");
    await shows("Counter 2 Count");
    await field("input", "100");
    assert.equal(await get("section:nth-of-type(2) label:last-of-type input", "$.value"), "212");
    await choose("select", "return");
    await field("[aria-label='Flight back']", "26.03.2014");
    assert.ok(await get("section:nth-of-type(3) button", "$.disabled"), "back before it left");
    await field("[aria-label='Flight back']", "28.03.2014");
    await click("Book");
    await shows("You have booked a flight on 27.03.2014, and back on 28.03.2014.");
    const time = () => get("progress", "$.value");
    await until("time to pass", `document.querySelector("#seven-guis progress").value > 0`);
    await click("Reset");
    assert.ok(await time() <= 300, "the timer started again");
  },
  crud: async () => {
    await field("input", "m");
    assert.equal(await count("option"), 1);
    await choose("select", await get("option", "$.value"));
    assert.equal(await get("p:nth-of-type(2) input", "$.value"), "Max");
    await field("input", "Meier", { nth: 2 });
    await click("Update");
    await field("input", "Mia", { nth: 1 });
    await click("Create");
    assert.equal(await get("select", "$.innerText.trim().replace(/\\s*\\n\\s*/g, '; ')"), "Meier, Max; Meier, Mia");
    await click("Delete");
    assert.equal(await count("option"), 1);
    assert.equal(await count("button:disabled"), 2);
  },
  circles: async () => {
    const at = async (x, y) => { const [left, top] = await get("svg", "($.scrollIntoView({ block: 'center', behavior: 'instant' }), [$.getBoundingClientRect().x, $.getBoundingClientRect().y])"); return [left + 1 + x, top + 1 + y]; };
    for (const spot of [[100, 100], [200, 120]]) await page.mouse(...await at(...spot));
    await until("two circles", `document.querySelectorAll("#circles circle").length === 2`);
    assert.ok(Math.abs(await get("circle", "$.getAttribute('cx')") - 100) <= 2, "the circle is where the mouse was");
    // The pointer is over the second one, and measured from the corner of the picture.
    assert.equal(await get("circle:nth-of-type(2)", "$.getAttribute('fill')"), "gray");
    await page.mouse(...await at(105, 95));
    await shows("Diameter of the circle at (");
    await get("input", "$.focus()");
    for (let i = 0; i < 5; i++) await page.press("ArrowRight");
    await click("Done");
    assert.equal(await get("circle", "$.getAttribute('r')"), "22.5");
    await click("Undo");
    assert.equal(await get("circle", "$.getAttribute('r')"), "20.0");
    await click("Undo");
    assert.equal(await count("circle"), 1);
    await click("Redo");
    await click("Redo");
    assert.equal(await get("circle", "$.getAttribute('r')"), "22.5");
  },
  cells: async () => {
    const cell = (row, column) => `tbody tr:nth-of-type(${row + 1}) td:nth-of-type(${column + 1})`;
    const here = () => page.eval(`document.activeElement.innerText || document.activeElement.value`);
    assert.equal(await count("td"), 2600);
    await page.click(`#cells .stage ${cell(1, 1)}`, { count: 2 });
    assert.equal(await here(), "0.5");
    await page.eval("document.activeElement.select()");
    await page.type("2");
    await page.press("Enter");
    assert.equal(await here(), "0.8", "the focus is on the cell below");
    assert.equal(await get(cell(3, 3), "$.innerText"), "28");
    await page.press("ArrowLeft");
    await page.press("ArrowDown");
    assert.equal(await here(), "Together");
    // Typing replaces what is there, starting with the first key.
    for (const _ of [0, 1]) await page.press("ArrowDown");
    await page.type("=avg(b1:b2) * 10");
    await page.press("Enter");
    assert.equal(await get(cell(5, 0), "$.innerText"), "14");
    await page.press("ArrowUp");
    await page.type("x");
    await page.press("Escape");
    assert.equal(await here(), "14");
    // The sheet scrolls along.
    for (let i = 0; i < 25; i++) await page.press("ArrowRight");
    assert.ok(await get("table", "$.parentElement.scrollLeft") > 500);
  },
  pipes: async () => {
    await field("input", "5", { enter: true, nth: 1 });
    await shows("Factorial 120");
    for (let i = 0; i < 4; i++) await click("Up", { nth: 1 });
    await shows("Clicks and factorial Up 24");
    await click("Quit");
    await shows("Application exited");
    await click("Restart");
    await shows("Hello, world!");
  },
  "sortable-tree": async () => {
    const middle = (what) => get(what, "($.scrollIntoView({ block: 'nearest', behavior: 'instant' }), [$.getBoundingClientRect().x + $.getBoundingClientRect().width / 2, $.getBoundingClientRect().y + $.getBoundingClientRect().height / 2])");
    await get(".sortable", "$.scrollIntoView({ block: 'center', behavior: 'instant' })");
    const [x, y] = await middle("[aria-label='Move Tomato']");
    const [, top] = await middle("#item-1");
    // Tomato goes up, one row at a time, to the place of Apple.
    const path = [[x, y]];
    for (let now = y; now > top; now -= 9) path.push([x, now]);
    await page.drag([...path, [x, top]]);
    await shows("Fruits (Tomato, Apple, Banana), Veggies (Potato), Colors (Red");
    assert.equal(await count(".dragging"), 0);
    await click("", { among: "[aria-label='Close Fruits']" });
    assert.equal(await count("#item-1"), 0);
    await get("[aria-label='Move Colors']", "$.focus()");
    // Past Potato, past Veggies, and past the closed Fruits.
    for (let i = 0; i < 3; i++) await page.press("ArrowUp");
    await shows("Colors (Red, Green, Blue, White, Orange), Fruits (Tomato, Apple, Banana), Veggies (Potato)");
    assert.equal(await page.eval("document.activeElement.ariaLabel"), "Move Colors");
  },
  squares: async () => {
    await click("Start");
    for (const key of ["a", "b", "c"]) await page.press(key);
    const three = await count("rect");
    await page.press("d");
    assert.equal(await count("rect"), three + 1);
    await page.press("q");
    await shows(`That was ${three + 1}.`);
  },
  elsewhere: async () => {
    await click("Press me");
    await click("You have clicked 1 times");
    await shows("You have clicked 2 times");
    await click("-");
    await shows("Koka -1");
    await click("Count: 0", { nth: 99 });
    assert.equal(await get("section:last-of-type button", "$.innerText"), "Count: 1");
  },
  javascript: async () => {
    // No dog is fetched in a test.
    await page.eval(`(() => { const real = fetch; window.dogs = 0; window.fetch = (url, options) => String(url).startsWith("https://dog.ceo/")
      ? Promise.resolve(new Response(JSON.stringify({ status: "success", message: "https://localhost:1/" + ++dogs + ".jpg" })))
      : real(url, options); })()`);
    await click("Hello World");
    await click("Click me");
    await shows("Hello Concur! Restart?");
    await click("BACK TO MAIN MENU");
    await click("Good Boy");
    await until("a dog", `document.querySelector("#javascript img")?.src.endsWith("/1.jpg")`);
    assert.ok(await get("button", "$.disabled"), "the button has to rest");
    await until("the button to be ready", `!document.querySelector("#javascript .stage button").disabled`);
    await click("Show me another dog");
    await until("another dog", `document.querySelector("#javascript img")?.src.endsWith("/2.jpg")`);
    await click("BACK TO MAIN MENU");
    await click("Huge Button List");
    await click("Show a list of 10000 buttons");
    await until("the buttons", `document.querySelectorAll("#javascript button").length === 10001`);
    await click("4321");
    await shows("You clicked button #4321");
    await click("BACK TO MAIN MENU");
  },
  replica: async () => {
    for (const todo of ["milk", "bread"]) await field("input", todo, { enter: true });
    await field("[placeholder='Filter todos']", "br");
    assert.equal(await count("[type=checkbox]"), 1);
    await click("", { among: "[type=checkbox]" });
    assert.ok(await get("[type=checkbox]", "$.checked"));
    await field("[aria-label='Type something']", "abc");
    await shows("abc abc abc abc");
    await page.type("x");
    await field("[aria-label='Type something']", "delete");
    assert.equal(await get("[aria-label='Type something']", "$.value"), "");
    await get("section:nth-of-type(3) div", "$.dataset.target = ''");
    const [x, y] = await get("section:nth-of-type(3) div", "($.scrollIntoView({ block: 'center', behavior: 'instant' }), [$.getBoundingClientRect().x, $.getBoundingClientRect().y])");
    await page.mouse(x + 5, y + 5);
    await shows("inside");
    await page.mouse(x + 300, y + 5);
    await shows("outside");
    await click("Go next");
    await click("b");
    await shows("You chose b");
  },
  "pocket-calc": async () => {
    for (const key of ["1", ".", "5", "*", "4", "="]) await click(key);
    assert.equal(await get("[role=status]", "$.innerText"), "6");
  },
  layout: async () => {
    const dot = () => get("[role=switch] span", "$.getBoundingClientRect().x");
    const off = await dot();
    await click("", { among: "[role=switch]" });
    await until("the switch to move", `document.querySelector("#layout [role=switch] span").getBoundingClientRect().x > ${off} + 31`);
    assert.equal(await get("[role=switch]", "$.ariaChecked"), "true");
  },
};

const known = await page.eval(`[...document.querySelectorAll(".demo")].map((e) => e.id)`);
assert.deepEqual(known.filter((name) => !tests[name]), [], "every example has a test");
let failed = 0;
for (id of known.filter((name) => name.includes(only))) {
  const start = Date.now();
  try {
    await tests[id]();
    assert.deepEqual(page.errors.splice(0), []);
    console.log(`ok    ${id} (${Date.now() - start} ms)`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${id}: ${error.message}`);
  }
}
await page.close();
server.close();
console.log(`${browser}: ${failed ? `${failed} failed` : "all passed"}`);
process.exitCode = failed ? 1 : 0;
