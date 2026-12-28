// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Holds the Blood compiler, so that the page doesn't freeze while it works. play.js is the other side.
import { asMessage, connect, decoder, encoder, SAID } from "./play-module.js";

let compiler;
let held;

/// Downloads a file as a stream. `count` hears of every piece that arrives.
async function download({ file }, count) {
  const reply = await fetch(new URL(`play/${file}`, import.meta.url));
  if (!reply.ok) throw new Error(`${file}: ${reply.status} ${reply.statusText}`);
  return reply.body.pipeThrough(new TransformStream({ transform(part, to) { count(part.length); to.enqueue(part); } }));
}

const work = {
  async start(parts) {
    const total = parts.compiler.size + parts.library.size;
    let loaded = 0;
    const count = (bytes) => { postMessage({ loaded: loaded += bytes, total }); };
    const [module, library] = await Promise.all([
      download(parts.compiler, count).then((body) =>
        WebAssembly.compileStreaming(new Response(body.pipeThrough(new DecompressionStream("gzip")), { headers: { "content-type": "application/wasm" } }))),
      download(parts.library, count).then((body) => new Response(body).arrayBuffer()), // the compiler unzips it
    ]);
    compiler = await connect(module);
    const opened = compiler.ask((c) => c.play_open(), new Uint8Array(library));
    if (!opened.result) throw new Error(decoder.decode(opened.bytes));
    held = opened.result;
    return module;
  },
  build(program) {
    const { kind, bytes } = compiler.ask((c) => c.play_build(held), encoder.encode(asMessage(program)));
    if (kind === SAID.failure) throw new Error(decoder.decode(bytes));
    return kind === SAID.mistakes ? { mistakes: decoder.decode(bytes) } : { bytes };
  },
};

addEventListener("message", async ({ data: { id, what, arg } }) => {
  try { postMessage({ id, answer: await work[what](arg) }); }
  catch (error) { postMessage({ id, error: error.message }); }
});
