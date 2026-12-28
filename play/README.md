# Changing the book's code on the page

In the book, a reader can turn on editing at the top of the page, and then change most of the code and run it. Nothing is sent to a server: the Blood compiler runs in the browser. This folder has what makes that possible.

```sh
PLAY=1 tools/build-site.sh
```

The first time, this fetches Blood's source, builds its compiler for WebAssembly, and has it read the library and the book. That takes about 15 minutes and 5.5 GB of memory. After that, `build/play/compiler.wasm` is used again until something here changes or Blood gets a new version, and only the library is made anew, in a minute and a half. Without `PLAY=1` you get the same site, but nobody can change the code.

## How it works

1. **One module, two jobs.** `site/play/` has the compiler and its interpreter in one WebAssembly module, and a library that is already read and checked: Blood's own, with `concur/` as a part of it. A worker downloads both when someone clicks *Run* for the first time.
2. **Compiling.** `web/site/play-program.js` puts the changed piece back into its file and adds a small program around it. The worker compiles that and answers bytes, or a list of mistakes.
3. **Running.** The page starts the same module once more, without the library, and gives those bytes to the interpreter. `play_call` looks like the `concur` function of an app that was compiled to WebAssembly, so `web/concur.js` works with it unchanged.

Every demo of the book is compiled once when the site is built. The library file keeps that work, so a reader only waits for what they changed.

## What it costs a reader

Nothing until the first *Run*, even with editing turned on. That one downloads 28 MB, of which the library is 19, and then takes about two seconds. Every later one takes about half a second. The page then uses about 1 GB of memory, which can be too much for a phone. Turning editing off frees it again. If the compiler crashes, the next *Run* starts a new one.

A program that never ends is stopped after 20 million steps: half a second for most, and up to five for one that fills its memory meanwhile.

## The files

| File | What it is |
| --- | --- |
| `blood/serve.blood` | what the page calls |
| `blood/compiler.blood` | the compiler as a library, from [blood-repl](https://github.com/sigmaSd/blood-repl) |
| `blood/kept.blood` | the interpreter with a heap that stays from one call to the next |
| `blood/blood.patch` | two functions in Blood's compiler that give its messages as text |
| `std.patch` | parts of Blood's library that use raw memory, which the interpreter doesn't have, written without it |
| `../tools/build-play.sh`, `../tools/pack-play.mjs` | build it all |
| `../web/site/play*.js` | the page's side |

## A new version of Blood

Change the version in `tools/install.sh`, and `COMMIT` in `tools/build-play.sh`. If a patch doesn't apply any more, or the compiler has changed under `blood/*.blood`, the build stops there.
