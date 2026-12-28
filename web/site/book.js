// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Starts the demos of the book, lets the reader change their code, and keeps the table of contents in step with
// the page.
import { editable, load } from "./play.js";

// region: digest
const effects = {
  digest: async (text) => {
    const data = new TextEncoder().encode(text);
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
    return [...hash].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  },
};
// end

Object.assign(effects, {
  // region: price
  price: (json) => {
    const { cents, currency } = JSON.parse(json);
    const format = new Intl.NumberFormat("en", { style: "currency", currency });
    return JSON.stringify(format.format(cents / 100));
  },
  // end
});

// region: stars
customElements.define("star-rating", class extends HTMLElement {
  static observedAttributes = ["value"];

  connectedCallback() {
    for (let n = 1; n <= 5; n++) {
      const star = document.createElement("button");
      star.setAttribute("aria-label", `${n} out of 5`);
      const event = () => new CustomEvent("rate", { detail: String(n), bubbles: true });
      star.onclick = () => this.dispatchEvent(event());
      this.append(star);
    }
    this.draw();
  }

  attributeChangedCallback() { this.draw(); }

  draw() {
    const given = Number(this.getAttribute("value"));
    [...this.children].forEach((star, i) => {
      star.textContent = i < given ? "★" : "☆";
    });
  }
});
// end

try {
  // region: mount
  const { mount } = await load("demos.wasm");
  for (const stage of document.querySelectorAll("[data-demo]")) {
    mount(stage, { app: Number(stage.dataset.demo), effects, autofocus: false });
  }
  // end
  editable(effects);
  document.documentElement.dataset.ready = "";
} catch (error) {
  const problem = document.querySelector(".problem");
  problem.hidden = false;
  problem.textContent = `The demos on this page could not start: ${error.message}`;
  throw error;
}

const contents = document.querySelector(".toc details");
const narrow = matchMedia("(max-width: 64rem)");
narrow.addEventListener("change", () => { contents.open = !narrow.matches; });
contents.addEventListener("click", (event) => { if (narrow.matches && event.target.closest("a")) contents.open = false; });

/// Marks the section that is being read: the last one whose heading is above the fold.
const links = new Map([...contents.querySelectorAll("a")].map((a) => [a.hash.slice(1), a]));
const headings = [...document.querySelectorAll("h2[id], h3[id]")];
let current;
function follow() {
  const at = headings.findLast((h) => h.getBoundingClientRect().top < 120) ?? headings[0];
  if (at === current) return;
  if (current) links.get(current.id).removeAttribute("aria-current");
  current = at;
  const link = links.get(at.id);
  link.setAttribute("aria-current", "true");
  if (narrow.matches) return;
  const list = contents.parentElement;
  const [box, line] = [list.getBoundingClientRect(), link.getBoundingClientRect()];
  if (line.top < box.top || line.bottom > box.bottom) list.scrollTop += line.top - box.top - box.height / 3;
}
addEventListener("scroll", follow, { passive: true });
follow();
