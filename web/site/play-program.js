// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Makes a whole program out of a file of the book in which some pieces were changed, and finds the way back
// from the compiler's or the interpreter's words to a line of one of those pieces. tools/pack-play.mjs builds
// each program once when the site is made, from here too, so that the compiler has seen all of it but the
// reader's changes.

/// The number that asks a program to run its tests, instead of one of those that `concur.serve` knows.
export const TESTS = 99;

/// What the page calls: `concur.serve`, with bytes in and bytes out. The interpreter copies a buffer when a
/// part of it is lent out to be changed, so the answer is put together at the end.
const wrapper = (app, tests) => `namespace book.play

fn app(mut ui: concur.Ui, _: u64) -> Option<()> { ${app} }

fn tests() {
${tests.map((test) => `    ${test}()\n`).join("")}}

fn run(op: u64, handle: u64, n: u64, size: u64, data: buf<u8>) -> buf<u8> {
    let out = Vec.filled<u8>(size, 0)
    let number: u64 = 1
    if op == ${TESTS} { tests() } else { number = concur.serve(app, op.to_u32(), handle, n, data.view_of(), mut out) }
    let all: Vec<u8> = Vec.with_capacity(size + 8)
    for i in 0..8u64 { all.push((number >> (i * 8) & 255).to_u8()) }
    all.push_bytes(out.view_of())
    all.items
}
`;

/// `file` has its `path`, its `namespace`, its `text`, and its `pieces`: from which line to which, by name.
/// `app` is what to start, as a call in Blood. `changed` has the new text of some pieces, by name.
/// With `tested`, the program can also run the tests that are in the file.
/// The answer is what the compiler is asked, and `lines`, which has for each line of the file the piece that
/// it is from, if any, and its place there. `tests` is how many tests there are to run.
export function program(file, app, changed = {}, tested = false) {
  const lines = file.text.split("\n").map((text) => ({ text }));
  const pieces = Object.entries(file.pieces).sort(([, a], [, b]) => b.from - a.from);
  for (const [name, { from, to }] of pieces) {
    const text = changed[name] === undefined ? lines.slice(from, to).map((line) => line.text) : changed[name].split("\n");
    lines.splice(from, to - from, ...text.map((text, i) => ({ text, piece: name, line: i + 1 })));
  }
  // A program can't call a test, so each becomes a function. What the page is to find in a module is of no
  // use here. All of it stays on its line.
  let tests = 0;
  const text = lines.map((line) => line.text).join("\n")
    .replace(/^test "(?:\\.|[^"\\])*"/gm, () => `fn the_test_${tests++}()`)
    .replace(/^@export\(.*\)$/gm, "");
  if (!tested) tests = 0;
  const calls = Array.from({ length: tests }, (_, i) => `${file.namespace}.the_test_${i}`);
  return { entry: "book.play.run", files: [[file.path, text], ["book/play.blood", wrapper(app, calls)]], lines, tests };
}

/// A place that the compiler names, `line:column`, as `{ piece, line, column }`. Without a `piece` it is in
/// the code around them.
function place({ lines }, line, column) {
  const from = lines[line - 1];
  return from?.piece ? { piece: from.piece, line: from.line, column: Number(column) } : {};
}

/// Where the compiler's text is only a name, what it is about.
const ABOUT = { dot_call: (name) => `nothing here is called ${name}`, unbound_type: (name) => `there is no type ${name}` };

/// What the compiler printed, as a list of `{ piece, line, column, text }`.
export function mistakes(printed, made) {
  const found = [];
  const [[path]] = made.files;
  for (const all of printed.split("\n")) {
    const hint = all.match(/^\s+hint: (.*)$/);
    if (hint && found.length) found.at(-1).text += `. Hint: ${hint[1]}`;
    const said = all.match(/^\[\w+\] rejected (\w+): (.*?)(?: \([\w./]+\))?(?: at (\S+):(\d+):(\d+))?(?: \(expr \d+\))?$/);
    if (!said) continue;
    const [, kind, what, file, line, column] = said;
    const text = ABOUT[kind]?.(what) ?? (/\s/.test(what) ? what : `${kind.replaceAll("_", " ")}: ${what}`);
    found.push({ ...file === path ? place(made, line, column) : {}, text });
  }
  return found.length ? found : [{ text: printed.trim() }];
}

/// The interpreter's words for why a program stops, in ours.
const STOPS = {
  assertion_failed: "this is not so",
  bounds_check: "there is nothing at this place in the list",
  integer_overflow: "this number does not fit its type",
  division_by_zero: "this divides by zero",
  utf8_boundary: "this cuts a character in two",
  host_depth_limit: "this function calls itself too many times",
  step_budget_exceeded: "it ran for too long",
  heap_budget_exceeded: "it used too much memory",
  too_much_memory: "it used too much memory",
};

/// Why a program stopped, as `{ piece, line, column, text }`. A rule that was broken comes as `rule` too, by the
/// name of the function that has it.
export function stop(said, made) {
  const [why, at] = said.split("\n");
  const [, kind, rule] = why.match(/^(\w+)(?:: (.*))?$/) ?? [];
  const [, file, line, column] = at?.match(/^(.*):(\d+):(\d+)$/) ?? [];
  return {
    ...file === made.files[0][0] ? place(made, line, column) : {},
    ...kind === "requires_violation" && rule ? { rule: rule.split(/[.:]/).at(-1), text: "this breaks the rule " } : { text: STOPS[kind] ?? why.replaceAll("_", " ") },
  };
}
