// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { load } from "./concur.js";
import { defineCounter } from "./js-counter.js";
import { demos } from "./demos.js";
import { escape, highlight } from "./highlight.js";

const list = document.querySelector(".list");
const index = document.querySelector(".index");
for (const { id, title, about, file, upstream } of demos) {
  index.insertAdjacentHTML("beforeend", `<a href="#${id}">${escape(title)}</a>`);
  list.insertAdjacentHTML("beforeend", `<section id="${id}" class="demo">
    <h2>${escape(title)}</h2>
    <p>${escape(about)}</p>
    <div class="stage"></div>
    <details><summary>Source</summary><pre><code></code></pre>
    ${upstream ? `<p class="upstream">After <a href="${upstream}">the original</a>.</p>` : ""}</details>
  </section>`);
  const details = list.lastElementChild.querySelector("details");
  details.addEventListener("toggle", async () => {
    const reply = await fetch(file);
    const code = reply.ok ? await reply.text() : `Could not load ${file}.`;
    // The licence notice and the tests at the end are left out here; they are in the repository.
    details.querySelector("code").innerHTML = highlight(code.replace(/^\/\/ This Source Code Form[^]*?\n\n/, "").replace(/\n(?:fn type_\w+|fn add|test |fn enter)[^]*$/, "\n").trim());
  }, { once: true });
}
// The page was empty while the browser looked for the part in the address.
document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();

try {
  const { mount } = await load("demos.wasm");
  defineCounter(mount);
  for (const { id, app } of demos) mount(document.getElementById(id).querySelector(".stage"), { app, autofocus: false });
  document.documentElement.dataset.ready = "";
} catch (error) {
  const problem = document.querySelector(".problem");
  problem.hidden = false;
  problem.textContent = `The examples could not start: ${error.message}`;
  throw error;
}
