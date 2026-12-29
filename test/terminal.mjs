// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Works the examples in a real terminal: a tmux of its own, 70 columns wide.
//     blood build terminal_demos.main -o build/demos && node test/terminal.mjs [part of a name]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const program = new URL("../build/demos", import.meta.url).pathname;
const only = process.argv[2] ?? "";
const state = mkdtempSync(join(tmpdir(), "concur-"));
// Each start gets a server of its own name: one that is still ending would take the next session down with it.
let started = 0;
const server = () => `concur-test-${process.pid}-${started}`;
const tmux = (...args) => execFileSync("tmux", ["-L", server(), "-f", "/dev/null", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, TMUX_TMPDIR: state } });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const screen = (...options) => tmux("capture-pane", "-p", ...options).replace(/ +$/gm, "").trimEnd();
const shows = async (what) => {
  for (let i = 0; i < 150; i++) {
    const now = screen();
    if (typeof what === "string" ? now.includes(what) : what.test(now)) return now;
    await sleep(20);
  }
  assert.fail(`expected ${what} in:\n${screen()}`);
};
const start = async (command, size = [70, 30]) => {
  try { tmux("kill-server"); } catch { /* there was none */ }
  started++;
  tmux("new-session", "-d", "-x", String(size[0]), "-y", String(size[1]), "env", `XDG_STATE_HOME=${state}`, "COLORTERM=truecolor", "PS1=$ ", "sh");
  tmux("send-keys", "-l", `clear; ${command}`);
  tmux("send-keys", "Enter");
};
const press = async (...keys) => {
  for (const key of keys) {
    tmux("send-keys", key);
    await sleep(25);
  }
};
const type = async (text) => { tmux("send-keys", "-l", text); await sleep(40); };
const click = async (what, { nth = 0, count = 1 } = {}) => {
  await shows(what);
  const lines = screen().split("\n");
  const found = [];
  lines.forEach((line, y) => { for (let x = line.indexOf(what); x >= 0; x = line.indexOf(what, x + 1)) found.push([x + 1, y + 1]); });
  // Its second letter: a number that grows before it can push it on by a column at any time.
  const x = found[nth][0] + (what.length > 2 ? 1 : 0), y = found[nth][1];
  for (let i = 0; i < count; i++) await type(`\x1b[<0;${x};${y}M\x1b[<0;${x};${y}m`);
};

const examples = {
  hello: async () => {
    await press("Enter", "Enter");
    await shows("[For the 2 time, hello sailor!]");
  },
  counter: async () => {
    await press("Enter", "Tab", "Tab", "Tab", "Space");
    await shows("State: 1\n[Increment] [Decrement]\nState: 99");
    await click("[Decrement]");
    await shows("State: 0\n");
  },
  feet: async () => {
    await press("Enter", "Tab", "Tab", "Enter");
    await shows(/feet: 1[^]*inches: 13/);
  },
  login: async () => {
    await type("eve");
    await press("Enter");
    await shows("Login Failed for user 'eve'");
    await press("C-u");
    await type("demo");
    await press("Enter");
    await shows("HELLO Demo!");
    await press("Enter");
    await shows("Login");
  },
  routing: async () => {
    await click("Page 2");
    await shows("You are on Page 2");
    await press("M-Left");
    await shows("You are on the Homepage");
  },
  keyboard: async () => {
    await press("Enter", "Up", "Enter");
    await shows("You clicked: Up");
  },
  headings: async () => {
    const heading = "Double click to edit me";
    await click(heading, { count: 2 });
    await click("click to edit");
    await press("End", "C-u");
    await type("Früchte 🍎");
    await press("Enter");
    await shows("Früchte 🍎");
  },
  todos: async () => {
    await type("Milk");
    await press("Enter");
    await type("Bread");
    await press("Enter");
    await click("[ ]");
    await shows(/\[x\] Bread[^]*\[ \] Milk/);
    await click("[Active]");
    await shows(/^(?![^]*Bread)[^]*Milk/);
    assert.equal(readFileSync(join(state, "concur-demos/todos"), "utf8"), "Bread\tT\nMilk\tF");
    await press("C-c");
    await start(`${program} todos`);
    await shows("Milk");
  },
  calc: async () => {
    for (const key of ["1", "2", "⏎", "3", "-"]) await click(`[${key}]`);
    await shows(/^9\b/);
  },
  color: async () => {
    await press("Tab");
    await type("ab #123456");
    await sleep(50);
    assert.match(screen("-e"), /48;2;18;52;86/);
  },
  timers: async () => {
    await press("Enter", "Enter");
    await shows(/Previous time - \d+ ms/);
    await press("Enter");
    await shows(/Previous time - 30\d\d ms/);
  },
  elm: async () => {
    await press("C-u");
    await type("Ada");
    await press("Tab", "Space");
    await shows("[x]");
    await click("[Submit]");
    await shows(/Your name was set to "Ada"\.\s+You also\s+requested that we\s+remember you/);
  },
  clicks: async () => {
    await press("Enter");
    await shows(/1[0-9] clicks/);
  },
  todomvc: async () => {
    await type("Buy milk");
    await press("Enter");
    await type("Bake bread");
    await press("Enter");
    await shows("2 items left");
    await click("Bake bread", { count: 2 });
    await press("BSpace");
    await type("s");
    await press("Enter");
    await shows("Bake breas");
    await click("[ ]", { nth: 1 });
    await shows("1 item left");
    await click("Active");
    await shows(/^(?![^]*Buy milk)[^]*Bake breas/);
  },
  hilo: async () => {
    let [low, high] = [1, 100];
    for (;;) {
      const guess = (low + high) >> 1;
      await press("C-u");
      await type(String(guess));
      await press("Enter");
      const now = await shows(new RegExp(`${guess} - Go|You guessed it!`));
      if (now.includes("You guessed it!")) break;
      if (now.includes(`${guess} - Go High!`)) low = guess + 1; else high = guess - 1;
      assert.ok(low <= high, now);
    }
  },
  splits: async () => {
    await click("[Start Run]");
    await click("[Enter Time]");
    await click("[Boss 2]");
    await type("1:02:03");
    await press("Enter");
    await shows("+1:2:3");
  },
  menu: async () => {
    await click("[Colors]");
    await click("[Orange]");
    await shows("You picked - Orange [Restart]");
  },
  lucky: async () => {
    await press("x", "Enter");
    await shows(/Here's a random number\n\d+/);
  },
  snake: async () => {
    await press("Enter", "Down");
    await sleep(100);
    // Yellow is the head and green the rest.
    assert.match(screen("-e"), /\x1b\[[\d;]*43m/);
    await shows("Your best snake was");
  },
  drop: async () => {
    tmux("resize-window", "-x", "84", "-y", "30");
    await click("[Start]");
    await shows("[Pause]");
    // The first letter is a stamp in the crimson of the walls, with black in it.
    assert.match(screen("-e"), /38;2;220;31;58/);
    const room = () => screen("-e").split("\n").slice(3, 6).join("\n");
    const before = room();
    await press("Right", "Right", "Right");
    assert.notEqual(room(), before);
    await press("p");
    await shows("Time stands still.");
  },
  "7guis": async () => {
    tmux("resize-window", "-x", "70", "-y", "40");
    await shows("[Reset]");
    await click("[Count]");
    await shows("1 [Count]");
    await click("5 ");
    await press("End", "C-u");
    await type("100");
    await shows("212");
    await shows(/[1-9]\.\d s/);
  },
  pocket: async () => {
    for (const key of ["7", "*", "6", "="]) await click(`[${key}]`);
    await shows(/^42\b/);
  },
  names: async () => {
    await press("Tab");
    await shows("[ ▾]");
    await press("Down", "Down");
    await shows("[Mustermann, Max ▾]");
    await press("Tab", "Tab", "C-u");
    await type("Meier");
    await click("[Update]");
    await shows("[Meier, Max ▾]");
    await click("[Delete]");
    await shows("[ ▾]");
  },
  cells: async () => {
    tmux("resize-window", "-x", "80", "-y", "30");
    await shows("Together");
    await click("0.5", { count: 2 });
    await press("C-u");
    await type("2");
    await press("Enter");
    await shows("B2: 0.8");
    await shows(/Together +17 +28/);
    await press("Down", "Down", "Down");
    await type("=max(d1:d3)");
    await press("Enter");
    await shows(/^5 +28/m);
    // The screen follows the cell.
    await press(...Array(30).fill("Down"));
    await shows(/^36\b/m);
  },
  pipes: async () => {
    await press("Tab", "Tab", "Tab");
    await type("5");
    await press("Enter");
    await shows("120");
    await click("[Quit]");
    await shows("Application exited");
  },
  tree: async () => {
    await shows("[⠿] [▾] Fruits\n   [⠿] Apple");
    await press("Tab", "Tab", "Down");
    await shows("Fruits (Banana, Apple)");
    await press("Right");
    await shows("Fruits (Banana (Apple))");
  },
  elsewhere: async () => {
    await press("Enter");
    await shows("[You have clicked 1 times]");
    await click("[Count: 0]");
    await shows("[Count: 1] [Count: 1]");
  },
  replica: async () => {
    await type("milk");
    await press("Enter");
    await click("[ ] milk");
    await shows("[x] milk");
    await click("[Go next]");
    await click("[b]");
    await shows("You chose b");
  },
};

const others = {
  "the menu opens an example and comes back": async () => {
    await start(program, [70, 36]);
    await shows("[replica]");
    await press("BTab", "Enter");
    await shows("Todos with a filter");
    await press("Escape");
    await shows("[replica]");
  },
  "a small window scrolls to the focus, and may change its size": async () => {
    await start(program, [40, 8]);
    await shows("[hello]");
    await press("BTab");
    await shows("[replica]");
    assert.ok(!screen().includes("[hello]"));
    tmux("resize-window", "-x", "60", "-y", "34");
    await shows("[hello]");
  },
  "something goes on behind the page": async () => {
    await start(`${program} rain`);
    await shows(/[1-9]\d* drops have fallen/);
    await shows("|");
    await click("[Stop the rain]");
    await shows("[Let it rain]");
    const before = screen();
    await sleep(300);
    assert.equal(screen(), before);
    // A click beside the page moves a drop there.
    await type("\x1b[<0;40;20M\x1b[<0;40;20m");
    await sleep(120);
    assert.equal(screen().split("\n")[19][39], "|");
    await press("Escape");
    await sleep(120);
    assert.ok(!screen().includes("|"));
  },
  "leaving gives the terminal back": async () => {
    for (const leave of [() => press("C-c"), () => tmux("run-shell", `pkill -TERM -f '^${program} hello'`)]) {
      await start(`${program} hello; stty -a | tr ' ' '\\n' | grep -x -e echo -e icanon | tr '\\n' ' '`);
      await shows("hello sailor");
      await leave();
      const now = await shows("icanon echo");
      assert.ok(!now.includes("hello sailor"), "the screen from before is back");
      assert.equal(tmux("display", "-p", "#{cursor_flag} #{mouse_any_flag} #{alternate_on}").trim(), "1 0 0");
    }
  },
  "without a terminal it says so": async () => {
    await start(`${program} hello < /dev/null`);
    await shows(/needs a\s+terminal/);
  },
};

let failed = 0;
const check = async (name, test) => {
  if (!name.includes(only)) return;
  try {
    await test();
    console.log(`ok    ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}: ${error.message}`);
  }
};
for (const [name, test] of Object.entries(examples)) await check(name, async () => {
  await start(`${program} ${name}`);
  while (tmux("display", "-p", "#{alternate_on}").trim() !== "1") await sleep(20);
  await test();
});
for (const [name, test] of Object.entries(others)) await check(name, test);
try { tmux("kill-server"); } catch { /* it has ended */ }
rmSync(state, { recursive: true });
console.log(`terminal: ${failed ? `${failed} failed` : "all passed"}`);
process.exitCode = failed ? 1 : 0;
