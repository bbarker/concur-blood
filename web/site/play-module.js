// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// The WebAssembly module that holds the Blood compiler and its interpreter, for the parts that use it:
// play-worker.js, play.js and tools/pack-play.mjs. The other side is play/blood/serve.blood.

export const encoder = new TextEncoder();
export const decoder = new TextDecoder();

/// What the module says: what it was asked for, a failure that no reader caused, or what is wrong with a program.
export const SAID = { answer: 0, failure: 1, mistakes: 2 };

/// Starts the module. The answer has its exports as `wasm`, and `ask(call, message)`, which does `call(wasm)`
/// with those bytes as the message and returns `{ result, kind, bytes }`, with a copy of what was said.
/// `stack` is in bytes: Blood gives every module 1 MB, which is too little for its own compiler.
export async function connect(module, stack = 64 << 20) {
  let message = new Uint8Array();
  let said = null;
  // Addresses arrive signed: `>>> 0` makes them positive past 2 GB.
  const view = (at, length) => new Uint8Array(wasm.memory.buffer, at >>> 0, length >>> 0);
  const calls = {
    play_wait: () => message.length,
    play_take: (at) => {
      view(at, message.length).set(message);
      message = new Uint8Array(); // the library is large: don't keep a second copy
    },
    play_give: (kind, at, length) => { said = { kind, bytes: view(at, length).slice() }; },
  };
  const imports = {};
  for (const { module: from, name } of WebAssembly.Module.imports(module)) {
    (imports[from] ??= {})[name] = calls[name] ?? (() => { throw new Error(`the compiler called ${name}, which a page does not have`); });
  }
  const { exports: wasm } = await WebAssembly.instantiate(module, imports);
  const room = wasm.blood_alloc(stack, 16) >>> 0;
  if (!room) throw new Error("not enough memory");
  wasm.__stack_pointer.value = (room + stack) & ~15;
  return {
    wasm,
    ask(call, bytes = new Uint8Array()) {
      message = bytes;
      said = null;
      const result = call(wasm);
      return { result, kind: said?.kind ?? SAID.answer, bytes: said?.bytes ?? new Uint8Array() };
    },
  };
}

/// A program as a message: the function that it starts at, and its files, as `[path, text]`.
export const asMessage = ({ entry, files }) => [entry, ...files.map(([path, text]) => `${path}\u0001${text}`)].join("\u0002");
