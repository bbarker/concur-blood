// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Tests the test browser itself: both browsers treat a page that asks something alike.
//     node test/browser.mjs [chromium|firefox]
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { open, serve } from "../tools/browser.mjs";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "concur-"));
fs.writeFileSync(path.join(folder, "asks.html"), `<!doctype html><title>asks</title><input id="name"><script>addEventListener("beforeunload", (e) => e.preventDefault());</script>`);
fs.writeFileSync(path.join(folder, "next.html"), `<!doctype html><title>next</title>`);
const site = await serve({ "/": folder });
const page = await open(process.argv[2] ?? "chromium");
const soon = (what, work) => Promise.race([work, page.sleep(10000).then(() => { throw new Error(`the test browser still waits: ${what}`); })]);
try {
  await page.goto(`${site.url}/asks.html`);
  // Only after somebody has done something does a browser let the page ask.
  await page.click("#name");
  await page.type("Ann");
  assert.equal(await page.eval(`document.getElementById("name").value`), "Ann");
  await soon("leaving a page that asks", page.goto(`${site.url}/next.html`));
  assert.equal(await page.eval("document.title"), "next");
  // Nobody is there to say yes.
  assert.equal(await soon("a question", page.eval(`confirm("Really?")`)), false);
  assert.deepEqual(page.errors, []);
  console.log("ok: the test browser");
} finally {
  await page.close();
  site.close();
  fs.rmSync(folder, { recursive: true, force: true });
}
