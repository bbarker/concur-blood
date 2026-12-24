// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Runs in the page. Times what js-framework-benchmark times, the same way for every framework:
// from the click until the page is changed (script), and then until it is laid out (layout).
const $ = (s) => document.querySelector(s);
const rows = () => document.querySelectorAll("tbody tr").length;
const label = (n) => $(`tbody tr:nth-child(${n}) td:nth-child(2) a`);

/// Lets everything run that a framework put off until after the click.
async function drain() { for (let i = 0; i < 60; i++) await null; }

const rest = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0)));

async function timed(element, done) {
  const t0 = performance.now();
  element.click();
  await drain();
  const t1 = performance.now();
  document.body.offsetHeight;
  const t2 = performance.now();
  if (!done()) throw new Error("the page is not as it should be");
  await rest();
  return [t1 - t0, t2 - t1];
}

async function go(selector) { $(selector).click(); await drain(); await rest(); }

const TESTS = {
  "create 1,000 rows": { before: () => go("#clear"), run: () => timed($("#run"), () => rows() === 1000) },
  "replace 1,000 rows": { before: () => go("#run"), run: () => { const was = $("tbody tr td").textContent; return timed($("#run"), () => rows() === 1000 && $("tbody tr td").textContent !== was); } },
  "update every 10th row": { before: () => go("#run"), run: () => timed($("#update"), () => label(991).textContent.endsWith("!!!") && !label(992).textContent.endsWith("!!!")) },
  "select a row": { before: async () => { await go("#run"); label(5).click(); await drain(); await rest(); }, run: () => timed(label(2), () => document.querySelectorAll("tr.danger").length === 1 && $("tbody tr:nth-child(2)").className === "danger") },
  "swap two rows": { before: () => go("#run"), run: () => { const a = label(2).textContent; const b = label(999).textContent; return timed($("#swaprows"), () => label(2).textContent === b && label(999).textContent === a); } },
  "remove a row": { before: () => go("#run"), run: () => timed($("tbody tr:nth-child(4) td:nth-child(3) span"), () => rows() === 999) },
  "append 1,000 rows": { before: async () => { await go("#clear"); await go("#run"); }, run: () => timed($("#add"), () => rows() === 2000) },
  "clear 1,000 rows": { before: () => go("#run"), run: () => timed($("#clear"), () => rows() === 0) },
  "create 10,000 rows": { before: () => go("#clear"), run: () => timed($("#runlots"), () => rows() === 10000), few: true },
};

window.measure = async (name, times, warm) => {
  const test = TESTS[name];
  const out = [];
  if (test.few) { times = Math.ceil(times / 4); warm = Math.min(warm, 1); }
  for (let i = -warm; i < times; i++) {
    await test.before();
    const sample = await test.run();
    if (i >= 0) out.push(sample);
  }
  await go("#clear");
  return out;
};
window.tests = Object.keys(TESTS);
