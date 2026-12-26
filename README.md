# Concur for Blood

[Concur](https://github.com/purescript-concur/purescript-concur-react) is a way to write user interfaces in which a part of the page is an ordinary function: it asks something, waits for the answer, and returns it. This is Concur for the [Blood](https://github.com/anomalyco/blood) language. The same code runs on a web page, as WebAssembly, and in a terminal.

```blood
fn hello(mut ui: concur.Ui) -> Option<()> {
    let name = ui.div { d =>
        d.text("What is your name?")
        d.add { ui => ui.text_field("", "") }
    }?
    ui.div { d =>
        d.p { d => d.text("Hello, $name!") }
        d.button("Bye") { () }
    }
}
```

The site has three parts, and you can build it yourself with `tools/build-site.sh`:

- **The book** explains everything on one page, with demos that run in it.
- **The examples** are those of all the Concurs and a few new ones, 45 in total, with their source.
- **The benchmark** compares Concur with Leptos and plain JavaScript.

## What is here

| Folder | What it is |
| --- | --- |
| `concur/` | the library, with `Page` and `Screen` for tests |
| `web/concur.js` | the part that runs in the browser |
| `terminal/` | the package `concur.terminal`, which runs an app in a terminal, alone or in front of something of your own |
| `examples/`, `demos/` | the examples, and the programs that show them on the page and in a terminal |
| `book/`, `web/site/` | the book and the rest of the site |
| `starter/` | a first web app and a first terminal app, to copy |
| `bench/` | the benchmark and its results |
| `CHANGES.md` | what is new in each version |

## Try it

You need Blood 0.0.23 with clang and lld, `wasm-opt` from Binaryen, and Node 24. On Linux, `tools/install.sh` fetches Blood and `wasm-opt`.

```sh
tools/build-site.sh                 # the site, into site/
python3 -m http.server -d site      # then open http://localhost:8000

blood build terminal_demos.main -o build/demos
build/demos                         # a menu of examples in your terminal
```

To use Concur in a project of your own, see “Getting started” in the book.

## Tests

```sh
blood test                          # the library, the examples and the book's code
node test/examples.mjs chromium     # every example, with a real mouse and keyboard
node test/book.mjs chromium         # every demo in the book, and the site's links
node test/terminal.mjs              # the examples in a real terminal; needs tmux
```

The two browser tests also take `firefox`. `CHROMIUM` and `FIREFOX` say where the browsers are, if they are not on the path.

## Publishing the site

`.github/workflows/site.yml` runs all the tests on each push and then puts the site on GitHub Pages. Before the first run, choose “GitHub Actions” as the source under Settings → Pages. The links to the repository, and the install commands in the book, are filled in with its address.

## What was not ported

- The bindings to other people's components, such as Semantic UI and Material UI. Where an example was about one, it was written without it: the sortable tree is a widget here.
- Backends for SDL and React Native. Their examples run on the page.
- `poll`, and `update` for signals. The book shows what to use instead.

Two examples behave differently on purpose. Upstream's postfix calculator takes the operands of `-` and `/` in the wrong order. Its pocket calculator takes 0 for a number that was not typed, so that `5 * - 3 =` is -3; here the second operator counts, and it is 2. The last three of the 7GUIs are new, because upstream has only placeholders for them.

## Licence

[Mozilla Public License 2.0](LICENSE) (MPL-2.0). The source files carry its notice. Two things are different:

- `starter/` is there to be copied, and is under the [BSD Zero Clause License](starter/LICENSE): do with it what you like.
- `bench/leptos` and `examples/performance.blood` come from js-framework-benchmark and stay under the [Apache License 2.0](bench/leptos/LICENSE).

An app that uses Concur can have any licence, also a closed one. If you pass the app on, say where the source of Concur can be found, and share the changes that you made to Concur's own files.

Concur was created by Anupam Jain. [THIRD-PARTY.md](THIRD-PARTY.md) lists what comes from others, with the notices of their licences.
