# Work by others

Concur for Blood is a port, and is itself under the [Mozilla Public License 2.0](LICENSE). The design, the examples and parts of the code come from the projects below. Their notices still hold for what comes from them.

## Concur for PureScript

[purescript-concur-core](https://github.com/purescript-concur/purescript-concur-core), [purescript-concur-react](https://github.com/purescript-concur/purescript-concur-react), [purescript-concur-signals](https://github.com/purescript-concur/purescript-concur-signals): the library's design, and the examples in `examples/` whose upstream is named on the examples page. [concur-7guis](https://github.com/ajnsit/concur-7guis): `seven_guis`. [purescript-concur-vdom-starter](https://github.com/purescript-concur/purescript-concur-vdom-starter): `pocket_calc`. [cocoa](https://github.com/ajnsit/cocoa), which is Concur for Koka: a part of `elsewhere`.

```text
Copyright (c) 2017-2024 Anupam Jain
Copyright (c) 2018 Anupam Jain (cocoa)
Copyright (c) 2019 Anupam Jain (concur-7guis, purescript-concur-vdom-starter)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Concur for Haskell

[concur](https://github.com/ajnsit/concur): the examples `click_counter`, `todomvc`, `jumper`, `hilo`, `splits`, `menu`, `multi_entry`, `snake` (its first part), `squares` and a part of `elsewhere`. Upstream's pictures are not used. [concur-react-examples](https://github.com/concurhaskell/concur-react-examples): `pipes`. [concur-react-sortable-tree](https://github.com/concurhaskell/concur-react-sortable-tree): `sortable_tree`. [concur-replica](https://github.com/concurhaskell/concur-replica): `replica`.

```text
Copyright (C) 2017 Anupam Jain
Copyright (C) 2019 Philip Kamenarsky (concur-replica)

All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

    * Redistributions of source code must retain the above copyright
      notice, this list of conditions and the following disclaimer.

    * Redistributions in binary form must reproduce the above
      copyright notice, this list of conditions and the following
      disclaimer in the documentation and/or other materials provided
      with the distribution.

    * Neither the name of Anupam Jain nor the names of other
      contributors may be used to endorse or promote products derived
      from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

## Concur for JavaScript, Concur for Rust and Concur UI

[concur-js](https://github.com/ajnsit/concur-js), [concurse](https://github.com/ajnsit/concurse) and [purescript-concur-ui](https://github.com/purescript-concur/purescript-concur-ui) have no licence. `javascript`, a part of `elsewhere`, and `layout` do what their examples do, and were written anew.

## js-framework-benchmark

[js-framework-benchmark](https://github.com/krausest/js-framework-benchmark), under the [Apache License 2.0](bench/leptos/LICENSE). `examples/performance.blood` is a port of its table app and uses its words. `bench/leptos` is its app for Leptos by Greg Johnston, changed to build with Leptos 0.8: the version in `Cargo.toml`, and two expressions in `src/lib.rs`.

## The Concur documentation

The book follows the outline of the [Concur documentation](https://github.com/ajnsit/concur-documentation) by Anupam Jain. That repository has no licence, so the book's text and code were written anew.

## Blood and blood-repl

With `PLAY=1`, the site has the compiler and the library of [Blood](https://github.com/anomalyco/blood) in `play/`, with the changes in `play/` of this repository. Their licence and notices are then at the end of the site's [licences](https://concur.bloodpkgs.org/licences.txt). `play/std.patch` changes parts of that library.

`play/blood/compiler.blood` comes from [blood-repl](https://github.com/sigmaSd/blood-repl), and was changed.

```text
MIT License

Copyright (c) 2026 sigmaSd

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Open Mono

The site is set in [Open Mono](https://github.com/anomalyco/blood), the typeface of Blood's own site, by Anomaly after Iosevka by Renzhi Li. The files in `web/site/fonts` are unchanged and under the [SIL Open Font License 1.1](web/site/fonts/OpenMono-OFL.txt).
