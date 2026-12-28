// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Reads the code of the book: its pieces, its demos, and which demo runs which piece.
// tools/build-book.mjs puts them on the page, and tools/pack-play.mjs has the compiler see them.
import fs from "node:fs";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

/// A line without its comment and its strings, but with what is put into a string.
function names(line) {
  return line.replace(/"(?:\\.|[^"\\])*"/g, (text) => [...text.matchAll(/\$\{([^}]*)\}|\$(\w+)/g)].map(([, a, b]) => a ?? b).join(" ")).replace(/\/\/.*/, "");
}

/// The pieces of a file by name, each with its `code` and its lines, `from` (counted from 0) up to `to`. A
/// piece goes from `// region: name` to `// end`.
export function pieces(file) {
  const found = {};
  let name;
  let from;
  const lines = read(file).split("\n");
  lines.forEach((line, i) => {
    const start = line.match(/^\s*\/\/ region: (\S+)$/);
    if (start && name) throw new Error(`${file}: region ${name} has no end`);
    if (start) [name, from] = [start[1], i + 1];
    else if (name && /^\s*\/\/ end$/.test(line)) {
      if (found[name]) throw new Error(`${file}: there are two regions called ${name}`);
      found[name] = { from, to: i, code: lines.slice(from, i).join("\n") };
      name = undefined;
    }
  });
  if (name) throw new Error(`${file}: region ${name} has no end`);
  return found;
}

/// The demos that are in demos.wasm: their numbers, by name.
export const demos = new Map([...read("demos/demos.blood").matchAll(/^\s*(\d+) => book\.(\w+\.\w+)_demo\(/gm)].map(([, app, name]) => [name, app]));

/// The Blood files of the book, by the name that the book's notes use. A file has its `path`, its
/// `namespace`, its `text` without the tests that the book does not show, and its `pieces`. A piece says
/// which `demos` run it, and whether it has `tests` in it.
export const files = new Map(fs.readdirSync(path.join(root, "book")).filter((f) => f.endsWith(".blood") && f !== "package.blood").sort()
  .map((f) => [f.replace(".blood", ""), file(`book/${f}`)]));

function file(source) {
  const found = pieces(source);
  const namespace = read(source).match(/^namespace (\S+)/m)[1];
  const lines = read(source).split("\n");
  const shown = (i) => Object.values(found).some(({ from, to }) => i >= from && i < to);
  // An item goes on until the next one starts, and items start at the edge.
  const items = [];
  lines.forEach((line, i) => {
    const start = line.match(/^(?:(?:pub|priv|extern) )*(?:fn|struct|enum|const|trait|type|layer|service) (\w+)|^(test) "/);
    if (start) items.push({ name: start[1], test: !!start[2], from: i, words: new Set() });
    for (const [word] of names(line).matchAll(/[A-Za-z_]\w*/g)) items.at(-1)?.words.add(word);
  });
  items.forEach((item, i) => { item.to = items[i + 1]?.from ?? lines.length; });
  for (const { test, from, to } of items) if (test && !shown(from)) {
    // A line that says nothing, so that all others keep their number.
    let end = from;
    if (lines[from].endsWith("{")) while (lines[end] !== "}" && end < to) end++;
    lines.fill("", from, end + 1);
  }
  const reached = (name, seen = new Set()) => {
    const item = items.find((other) => other.name === name);
    if (!item || seen.has(name)) return seen;
    seen.add(name);
    for (const word of item.words) reached(word, seen);
    return seen;
  };
  const book = path.basename(source, ".blood");
  const own = items.filter(({ name }) => name?.endsWith("_demo")).map(({ name }) => [`${book}.${name.replace("_demo", "")}`, reached(name)]);
  for (const piece of Object.values(found)) {
    const inside = items.filter(({ from }) => from >= piece.from && from < piece.to);
    piece.tests = inside.some(({ test }) => test);
    piece.demos = own.filter(([, names]) => inside.some(({ name }) => names.has(name))).map(([name]) => name);
  }
  return { path: source, namespace, text: lines.join("\n"), pieces: found };
}

/// The reader's first program is a file of its own, and all of it is one piece.
const first = read("starter/hello.blood").trimEnd();
files.set("starter", { path: "book/hello.blood", namespace: "hello", text: first, pieces: { hello: { from: 0, to: first.split("\n").length, code: first, tests: true, demos: ["starter.hello"] } } });

/// What starts a demo, as `program` in web/site/play-program.js takes it. Without a demo, it is a widget that
/// does nothing.
export const start = (demo) => !demo ? "ui.never()" : demo === "starter.hello" ? "hello.app(mut ui, 0)" : `book.${demo}_demo(mut ui)`;
