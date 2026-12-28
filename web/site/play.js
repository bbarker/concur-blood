// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Lets the reader change the code of the book and run it. The Blood compiler works in play-worker.js. What it
// makes runs here, in the interpreter that comes with the compiler, behind the same functions as an app that
// was compiled to WebAssembly, so concur.js can't tell them apart.
import { load as loadApp } from "./concur.js";
import { highlight } from "./highlight.js";
import { connect, decoder, SAID } from "./play-module.js";
import { mistakes, program, stop, TESTS } from "./play-program.js";

// ---- Stages ------------------------------------------------------------------------------------

/// What is on each stage, how to start that once more, and how to start what was there first.
const running = new WeakMap();
const again = new WeakMap();
const first = new WeakMap();

function place(stage, mount, start) {
  running.get(stage)?.unmount();
  running.set(stage, mount());
  again.set(stage, start);
}

/// `load` of concur.js, but what it mounts can be replaced later.
export async function load(source) {
  const app = await loadApp(source);
  return { mount: (stage, options) => {
    const start = () => place(stage, () => app.mount(stage, options), start);
    first.set(stage, start);
    start();
  } };
}

// ---- The compiler ------------------------------------------------------------------------------

const json = async (file) => {
  const reply = await fetch(file);
  if (!reply.ok) throw new Error(`${file}: ${reply.status} ${reply.statusText}`);
  return reply.json();
};

const megabytes = ({ compiler, library }) => `${Math.round((compiler.size + library.size) / 1e6)} MB`;

/// The worker, and here the interpreter, from the first time that someone runs something.
let compiler;
let stopCompiler = () => {};
const start = (report) => compiler ??= begin(report);

async function begin(report) {
  let parts;
  const worker = new Worker(new URL("play-worker.js", import.meta.url), { type: "module" });
  const waiting = new Map();
  let last = 0;
  // After a crash nothing in the module can be relied on, so the next run starts it once more.
  let over = false;
  const fail = (error) => {
    if (over) return;
    over = true;
    worker.terminate();
    compiler = undefined;
    for (const { failed } of waiting.values()) failed(error);
  };
  stopCompiler = () => fail(new Error("the compiler was stopped"));
  worker.onerror = (event) => { event.preventDefault(); fail(new Error(event.message || "its worker did not start")); };
  worker.onmessage = ({ data }) => {
    if (data.total) {
      const part = Math.floor(data.loaded / data.total * 100);
      report(part < 100 ? `Downloading the Blood compiler: ${part}% of ${megabytes(parts)}` : "Starting the compiler…");
      return;
    }
    if (data.error !== undefined) { fail(new Error(data.error)); return; }
    waiting.get(data.id).done(data.answer);
    waiting.delete(data.id);
  };
  const ask = (what, arg) => new Promise((done, failed) => {
    if (over) { failed(new Error("the compiler was stopped")); return; }
    waiting.set(++last, { done, failed });
    worker.postMessage({ id: last, what, arg });
  });
  report("Downloading the Blood compiler…");
  try {
    parts = await json("play/play.json");
    const module = await ask("start", parts);
    return { build: (made) => ask("build", made), machine: { ...await connect(module, 8 << 20), fail } };
  } catch (error) { fail(error); throw error; }
}

/// A program that the compiler made, with what concur.js wants of an app. When it stops for good, `stopped`
/// hears why, and from then on it does nothing.
function interpreted({ wasm, ask, fail }, bytes, stopped) {
  const begun = ask((c) => c.play_start(), bytes);
  if (!begun.result) throw new Error(decoder.decode(begun.bytes));
  let over = false;
  return {
    memory: wasm.memory, blood_alloc: wasm.blood_alloc, blood_free: wasm.blood_free,
    concur(op, handle, n, at, length, out, size) {
      if (over) return 0n;
      let why;
      try {
        const { result, kind, bytes } = ask((c) => c.play_call(begun.result, op, handle, n, at, length, out, size));
        if (kind !== SAID.failure) return result;
        why = decoder.decode(bytes);
      } catch (error) { fail(error); why = `the interpreter crashed (${error.message})`; }
      over = true;
      stopped(why);
      return 0n;
    },
    end() { over = true; try { wasm.play_stop(begun.result); } catch (error) { fail(error); } },
  };
}

/// Runs the program's tests, and answers why one of them stopped, if one did.
function failure(machine, bytes) {
  let why;
  const app = interpreted(machine, bytes, (said) => { why = said; });
  app.concur(TESTS, 0n, 0n, 0, 0, 0, 0);
  app.end();
  return why;
}

// ---- The code on the page ----------------------------------------------------------------------

let code;
const theCode = () => code ??= json("play/code.json").catch((error) => { code = undefined; throw error; });

const make = (tag, props = {}, ...children) => { const made = Object.assign(document.createElement(tag), props); made.append(...children); return made; };

/// The browser keeps the switch as the reader left it. It may refuse to keep anything.
const KEPT = "concur-book-editing";
const wasOn = () => { try { return localStorage.getItem(KEPT) === "on"; } catch { return false; } };
const keep = (on) => { try { if (on) localStorage.setItem(KEPT, "on"); else localStorage.removeItem(KEPT); } catch { /* then not */ } };

/// Makes the switch at the top of the page work. When it is on, every piece of code that can be changed has a
/// button for that. When it is turned off, the page is as it was, and the compiler's memory is free again.
/// `effects` are those of the page. A piece of JavaScript that is changed changes them, or defines a custom
/// element once more, under a name of its own.
export function editable(effects) {
  const box = document.querySelector("#editing input");
  if (!box) return; // this site has no compiler
  const original = { ...effects };
  let page;
  const follow = () => {
    if (box.checked) {
      page = { effects, renamed: new Map(), blocks: [] };
      for (const element of document.querySelectorAll(".code[data-piece]")) page.blocks.push(new Block(element, page));
    } else if (page) {
      Object.assign(effects, original);
      for (const block of page.blocks) block.close();
      page = undefined;
      stopCompiler();
    }
  };
  box.checked = wasOn();
  box.addEventListener("change", () => { keep(box.checked); follow(); });
  follow();
}

class Block {
  constructor(element, page) {
    this.element = element;
    this.page = page;
    [this.book, this.piece] = element.dataset.piece.split(".");
    this.demo = element.dataset.shows;
    this.demos = (element.dataset.demos ?? "").split(" ");
    this.script = element.dataset.script;
    this.pre = element.querySelector("pre");
    this.code = this.pre.querySelector("code");
    this.original = this.code.textContent;
    this.html = this.code.innerHTML;
    this.runs = 0;
    this.status = make("span", { className: "status", role: "status" });
    this.found = make("ol", { className: "mistakes", hidden: true });
    this.edit = make("button", { type: "button", textContent: "Edit", onclick: () => this.open() });
    this.run = make("button", { type: "button", textContent: "Run", title: "Ctrl+Enter", onclick: () => this.go(), hidden: !!element.dataset.stage });
    this.reset = make("button", { type: "button", textContent: "Reset", onclick: () => this.back(), hidden: true });
    this.tools = make("div", { className: "tools" }, this.edit, this.run, this.reset, this.status);
    element.append(this.tools, this.found);
  }

  get text() { return this.area ? this.area.value : this.original; }
  get changed() { return this.text !== this.original; }

  /// The stage under the code, or one that is made for it.
  get stage() {
    if (this.element.dataset.stage) return document.getElementById(this.element.dataset.stage);
    if (!this.own) {
      this.own = make("figure", { className: "live" }, make("figcaption", { textContent: "Try it" }), make("div", { className: "stage" }));
      this.element.after(this.own);
    }
    return this.own.lastChild;
  }

  /// Puts a field over the code, which stays behind it for its colours.
  open() {
    if (!this.area) {
      this.area = make("textarea", { value: this.original, spellcheck: false, autocapitalize: "off", autocomplete: "off", wrap: "off" });
      this.area.setAttribute("aria-label", "The code, for you to change");
      this.area.setAttribute("autocorrect", "off");
      this.area.addEventListener("input", () => this.typed());
      this.area.addEventListener("keydown", (event) => this.key(event));
      const sheet = make("div", { className: "sheet" }, this.code, this.area);
      this.pre.append(sheet);
      this.typed();
      this.pre.removeAttribute("tabindex");
      this.element.classList.add("open");
      this.edit.hidden = true;
      this.run.hidden = this.reset.hidden = false;
    }
    this.area.focus({ preventScroll: true });
    this.area.setSelectionRange(0, 0);
  }

  typed() {
    // The last line needs something on it to be as high as the others.
    this.code.innerHTML = `${highlight(this.area.value)}\n`;
    for (const line of this.found.querySelectorAll("li")) line.classList.add("old");
  }

  key(event) {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); this.go(); }
    else if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      const { value, selectionStart: at } = this.area;
      const before = value.slice(value.lastIndexOf("\n", at - 1) + 1, at);
      this.insert(`\n${before.match(/^ */)[0]}${/[{([]$|\w+ =>$/.test(before.trimEnd()) ? "    " : ""}`);
    }
  }

  /// Types a text, so that the browser can undo it.
  insert(text) {
    if (!document.execCommand?.("insertText", false, text)) { this.area.setRangeText(text, this.area.selectionStart, this.area.selectionEnd, "end"); this.typed(); }
  }

  say(text, kind = "") { this.status.textContent = text; this.status.dataset.kind = kind; }

  /// The other pieces that the reader changed and that run together with this one.
  get along() { return this.page.blocks.filter((other) => other !== this && !other.script && other.changed && other.demos.includes(this.demo)); }

  async go() {
    const mine = ++this.runs;
    const late = () => mine !== this.runs;
    this.element.setAttribute("aria-busy", "true");
    try {
      if (this.script) this.define();
      if (this.script && this.script !== "element") {
        await again.get(this.stage)();
        this.show([]);
        this.say(this.changed ? "This is your version." : "");
        return;
      }
      const { machine, build } = await start((text) => { if (!late()) this.say(text); });
      const { files, starts } = await theCode();
      if (late()) return;
      this.say("Compiling…");
      const changed = Object.fromEntries([...this.along, ...this.script ? [] : [this]].map((block) => [block.piece, block.text]));
      const made = program(files[this.script ? this.demo.split(".")[0] : this.book], starts[this.demo ?? ""], changed, this.element.dataset.tests !== undefined);
      for (const [name, now] of this.page.renamed) made.files[0][1] = made.files[0][1].replaceAll(`"${name}"`, `"${now}"`);
      const { bytes, mistakes: printed } = await build(made);
      if (late()) return;
      if (printed) {
        const all = mistakes(printed, made);
        this.show(all, all.length === 1 ? "Blood found a mistake." : `Blood found ${all.length} mistakes.`);
        return;
      }
      this.show([]);
      if (this.demo) await this.put(machine, bytes, made);
      const why = made.tests ? failure(machine, bytes) : undefined;
      if (why !== undefined) this.show([stop(why, made)], "The test fails.");
      else if (made.tests) this.say(made.tests === 1 ? "The test passes." : "The tests pass.", "good");
      else this.say(this.changed ? "This is your version." : "");
    } catch (error) {
      if (!late()) this.say(`That did not work: ${error.message}`, "bad");
    } finally {
      if (!late()) this.element.removeAttribute("aria-busy");
    }
  }

  /// Puts a program on the stage.
  async put(machine, bytes, made) {
    const { stage } = this;
    const start = () => this.put(machine, bytes, made);
    const app = interpreted(machine, bytes, (why) => queueMicrotask(() => {
      if (running.get(stage)?.app.wasm !== app) return;
      running.get(stage).unmount();
      const { rule, text, ...at } = stop(why, made);
      stage.replaceChildren(make("p", {}, "The program stopped", ...at.piece ? [" at ", this.link(at)] : [], ": ", rule ? make("code", { textContent: rule }) : text),
        make("button", { type: "button", textContent: "Start again", onclick: start }));
    }));
    const { mount } = await loadApp(app);
    place(stage, () => {
      const mounted = mount(stage, { effects: this.page.effects, autofocus: false });
      const { unmount } = mounted;
      mounted.unmount = () => { mounted.unmount = () => {}; unmount.call(mounted); app.end(); };
      return mounted;
    }, start);
  }

  /// Does a piece of JavaScript. A custom element can't be defined twice, so a new one gets a new name.
  define() {
    const { effects, renamed } = this.page;
    if (this.script !== "element") {
      Object.assign(effects, new Function(this.script === "effects" ? `${this.text}\nreturn effects;` : `return { ${this.text} };`)());
      return;
    }
    let known = false;
    new Function("customElements", this.text)({ define: (name, element, ...more) => {
      known = true;
      renamed.set(name, `${name}-${this.runs}`);
      customElements.define(renamed.get(name), element, ...more);
    } });
    if (!known) throw new Error("this defines no element");
  }

  /// Lists what is wrong, and says it in short.
  show(all, short) {
    this.found.replaceChildren(...all.map((at) => make("li", {}, ...at.piece ? [this.link(at), ": "] : [], at.text, ...at.rule ? [make("code", { textContent: at.rule })] : [])));
    this.found.hidden = !all.length;
    if (all.length) this.say(short, "bad");
  }

  /// A button that goes to a line of this piece, or of another one of the same file.
  link({ piece, line, column }) {
    const block = [this, ...this.along, ...this.page.blocks].find((other) => other.book === this.book && other.piece === piece);
    return block ? make("button", { type: "button", className: "line", textContent: block === this ? `line ${line}` : `line ${line} of another piece`, onclick: () => block.goTo(line, column) }) : `line ${line}`;
  }

  goTo(line, column) {
    this.open();
    const at = this.text.split("\n").slice(0, line - 1).reduce((sum, text) => sum + text.length + 1, 0) + column - 1;
    this.area.setSelectionRange(at, at);
    this.element.scrollIntoView({ block: "nearest" });
  }

  /// Goes back to the book's version.
  back() {
    this.runs++;
    this.element.removeAttribute("aria-busy");
    this.area.value = this.original;
    this.typed();
    this.show([]);
    this.say("");
    if (this.script === "element") this.page.renamed.clear();
    else if (this.script) this.define();
    if (this.element.dataset.stage && this.along.length) this.go(); else this.restore();
  }

  /// Puts the book's own demo back on the stage, or takes away the stage that was made for this piece.
  restore() {
    if (this.element.dataset.stage) { first.get(this.stage)(); return; }
    if (this.own) running.get(this.stage)?.unmount();
    this.own?.remove();
    this.own = undefined;
  }

  /// Leaves the element as it was before there was a block for it. What is still being compiled comes too late.
  close() {
    if (this.runs++) this.restore();
    this.element.removeAttribute("aria-busy");
    this.element.classList.remove("open");
    this.tools.remove();
    this.found.remove();
    if (!this.area) return;
    this.code.innerHTML = this.html;
    this.pre.replaceChildren(this.code);
    this.pre.tabIndex = 0;
  }
}
