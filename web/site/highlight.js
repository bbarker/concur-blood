// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Colours Blood source. `highlight(code)` returns HTML.
const KEYWORDS = new Set("as borrow break catch const continue else enum fail fails false fn for from if impl in is let loop match move mut namespace needs priv pub requires return self struct test trait true try type view where while".split(" "));
const TOKEN = /(\/\/.*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])')|(@\w+)|(\b\d[\w.]*\b)|([A-Za-z_]\w*)|([^])/g;

export const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function highlight(code) {
  let out = "";
  for (const [all, comment, string, mark, number, word] of code.matchAll(TOKEN)) {
    const kind = comment ? "comment" : string ? "string" : mark ? "keyword" : number ? "number"
      : word ? (KEYWORDS.has(word) ? "keyword" : /^[A-Z]/.test(word) ? "type" : "") : "";
    out += kind ? `<span class="${kind}">${escape(all)}</span>` : escape(all);
  }
  return out;
}
