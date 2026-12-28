// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Makes what a page downloads to compile the book's examples: the compiler, and a library that it has read
// and checked already. tools/build-play.sh calls this.
//     node tools/pack-play.mjs compiler.wasm std output
// `std` is Blood's library with play/std.patch in it. The output is a folder with two compressed files and
// play.json, which says how large they are.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { constants, gzipSync, zstdCompressSync } from "node:zlib";
import { files, start } from "./book-code.mjs";
import { asMessage, connect, decoder, encoder, SAID } from "../web/site/play-module.js";
import { program } from "../web/site/play-program.js";

const [source, std, output] = process.argv.slice(2);
if (!output) throw new Error("usage: node tools/pack-play.mjs compiler.wasm std output");

/// The Blood files in a folder but its tests, as `[path, text]`.
const sources = (folder, prefix = "") => fs.readdirSync(folder, { recursive: true })
  .filter((f) => f.endsWith(".blood") && !/_(tests|spec)\.blood$|(^|\/)package\.blood$/.test(f)).sort()
  .map((f) => [prefix + f, fs.readFileSync(path.join(folder, f), "utf8")]);

const log = (what) => console.log(`${(performance.now() / 1000).toFixed(1)} s: ${what}`);
const wasm = withStackPointer(fs.readFileSync(source));
const compiler = await connect(new WebAssembly.Module(wasm));
// Concur comes as a part of Blood's own library, which the compiler reads once and for all.
const library = [...sources(std), ...sources(path.join(import.meta.dirname, "../concur"), "concur/")];
const programs = [];
for (const file of files.values()) {
  const pieces = Object.values(file.pieces);
  const tested = (demo) => pieces.some((piece) => piece.tests && piece.demos.includes(demo));
  for (const demo of new Set(pieces.flatMap((piece) => piece.demos))) programs.push(program(file, start(demo), {}, tested(demo)));
  if (pieces.some((piece) => piece.tests && !piece.demos.length)) programs.push(program(file, start(), {}, true));
}
log(`${library.length} files of the library, ${programs.length} programs`);
const { result, kind, bytes } = compiler.ask((c) => c.play_pack(), encoder.encode([
  library.map(([name, text]) => `${name}\u0001${text}`).join("\u0002"), ...programs.map(asMessage),
].join("\u0002")));
if (result || kind !== SAID.answer) {
  console.error(`The compiler refused the ${kind === SAID.mistakes ? "book" : "library"}:\n${decoder.decode(bytes)}`);
  process.exit(1);
}
log(`packed, with ${(compiler.wasm.memory.buffer.byteLength / 1e6).toFixed(0)} MB of memory`);

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
const parts = {};
// Every browser can unzip gzip. The library comes to the compiler as zstd, which finds what is far apart.
const zstd = { params: { [constants.ZSTD_c_compressionLevel]: 19, [constants.ZSTD_c_windowLog]: 27, [constants.ZSTD_c_enableLongDistanceMatching]: 1 } };
for (const [name, raw, zipped] of [["compiler", wasm, gzipSync(wasm, { level: 9 })], ["library", bytes, zstdCompressSync(bytes, zstd)]]) {
  // The name changes with the content, so that a browser never puts an old one next to a new one.
  const file = `${name}-${createHash("sha256").update(zipped).digest("hex").slice(0, 10)}.bin`;
  fs.writeFileSync(path.join(output, file), zipped);
  parts[name] = { file, size: zipped.length };
  log(`${file}: ${(raw.length / 1e6).toFixed(1)} MB, and ${(zipped.length / 1e6).toFixed(1)} MB zipped`);
}
fs.writeFileSync(path.join(output, "play.json"), JSON.stringify(parts));

/// Exports the stack pointer, which is the first global. Blood fixes a stack of 1 MB, too little for its own
/// compiler, and has no setting for it, so play-module.js moves the stack to a larger place.
function withStackPointer(bytes) {
  const number = (n) => { const out = []; for (; n > 127; n >>>= 7) out.push((n & 127) | 128); return [...out, n]; };
  const read = (at) => { let n = 0; for (let shift = 0; ; shift += 7) { const byte = bytes[at++]; n |= (byte & 127) << shift; if (byte < 128) return [n >>> 0, at]; } };
  for (let at = 8; at < bytes.length;) {
    const [size, inside] = read(at + 1);
    const end = inside + size;
    if (bytes[at] === 7) { // the exports
      const [count, first] = read(inside);
      const name = encoder.encode("__stack_pointer");
      const section = Buffer.concat([Buffer.from(number(count + 1)), bytes.subarray(first, end), Buffer.from([name.length, ...name, 3, 0])]);
      return Buffer.concat([bytes.subarray(0, at + 1), Buffer.from(number(section.length)), section, bytes.subarray(end)]);
    }
    at = end;
  }
  throw new Error("this module exports nothing");
}
