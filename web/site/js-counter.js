// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// A custom element with a Concur app inside. It stands for any JavaScript component.
export function defineCounter(mount) {
  customElements.define("js-counter", class extends HTMLElement {
    connectedCallback() {
      this.innerHTML = `<div class="component">
        <h4>This button is defined in a Concur widget</h4><div></div>
        <h4>Which is used inside a JavaScript component</h4><button></button></div>`;
      this.inside = mount(this.querySelector(".component > div"), { app: 0, autofocus: false });
      this.count = 0;
      this.button = this.querySelector(".component > button");
      this.button.onclick = () => {
        this.count++;
        this.draw();
        this.dispatchEvent(new CustomEvent("count", { detail: String(this.count), bubbles: true }));
      };
      this.draw();
    }

    draw() { this.button.textContent = `JavaScript button: count is ${this.count}`; }

    disconnectedCallback() { this.inside.unmount(); }
  });
}
