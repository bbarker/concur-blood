# Concur for Blood

[Concur](https://github.com/purescript-concur/purescript-concur-react) is a way to write user interfaces in which a part of the page is an ordinary function: it asks something, waits for the answer, and returns it. This is Concur for the [Blood](https://github.com/anomalyco/blood) language. The same code runs on a web page, as WebAssembly, and in a terminal.

## → [Read the book](https://concur.bloodpkgs.org/)

It explains everything on one page, and every demo in it runs right there. The same site has two more parts:

- **[The examples](https://concur.bloodpkgs.org/examples.html)** are those of all the Concurs and a few new ones, 45 in total, with their source.
- **[The benchmark](https://concur.bloodpkgs.org/benchmark.html)** compares Concur with Leptos and plain JavaScript.

## A first look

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

The first `div` is shown until a name is entered. Then the second one takes its place, and is shown until the button is clicked. Nothing has to keep track of which one is showing.

## A monad and a monoid

You don't need these words to use Concur. But if you know them from Haskell or PureScript, they say most of what there is to know. Widgets go together in two ways:

| | In time | In space |
| --- | --- | --- |
| What happens | one widget follows another, and can use its result | widgets are on the page together, and the first to finish decides |
| What that is | a **monad** | a **monoid** |
| Putting two together | Haskell's `>>=` is a `?` after the widget | Haskell's `<>`, or `<\|>`, is an element with both in it, or `ui.orr` for no element |
| What adds nothing | `pure a` is `.Some(a)` | `mempty` is `ui.never()`, which shows nothing and never finishes |

Both are in the example above. The `?` after the first `div` hands its result to the rest of the function, as `<-` does in a `do` block. Inside of each `div`, the parts are put together with `<>`: the text never finishes, so the field or the button decides.

Blood has no operators for this, and you can't add any. Its traits cannot describe a monad either. So these are functions and not instances, but they do keep to the laws, and [tests](book/tour.blood) check that on the page. That is of use every day:

- **Both ways are associative.** Any few steps in a row, or any few neighbours, can become a function of their own, and the page stays the same.
- **`never` adds nothing.** A list of widgets may be empty, without a special case.
- **One law does not hold.** A step after an element replaces everything in it. A step inside of it replaces only its own part, and the neighbours stay. In Haskell's notation, `(a <|> b) >>= f` is something else than `(a >>= f) <|> (b >>= f)`.

The book has more on [the monad](https://concur.bloodpkgs.org/#return-types) and on [the monoid](https://concur.bloodpkgs.org/#changing-the-page-on-events), with a demo of that last point.

## What is here

| Folder | What it is |
| --- | --- |
| `concur/` | the library, with `Page` and `Screen` for tests |
| `web/concur.js` | the part that runs in the browser |
| `terminal/` | the package `concur.terminal`, which runs an app in a terminal, alone or in front of something of your own |
| `examples/`, `demos/` | the examples, and the programs that show them on the page and in a terminal |
| `book/`, `web/site/` | the book and the rest of the site |
| `play/` | what lets a reader [change the book's code](play/README.md) and run it |
| `starter/` | a first web app and a first terminal app, to copy |
| `bench/` | the benchmark and its results |
| `CHANGES.md` | what is new in each version |

## Try it

You need Blood 0.0.26 with clang and lld, `wasm-opt` from Binaryen, and Node 24. On Linux, `tools/install.sh` fetches Blood and `wasm-opt`.

```sh
tools/build-site.sh                 # the site, into site/. PLAY=1: with code that readers can change
python3 -m http.server -d site      # then open http://localhost:8000

blood build terminal_demos.main -o build/demos
build/demos                         # a menu of examples in your terminal
```

To use Concur in a project of your own, see [“Getting started”](https://concur.bloodpkgs.org/#getting-started) in the book.

## Tests

```sh
blood test                          # the library, the examples and the book's code
node test/browser.mjs chromium      # the test browser itself
node test/examples.mjs chromium     # every example, with a real mouse and keyboard
node test/book.mjs chromium         # every demo in the book, its code, and the site's links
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
