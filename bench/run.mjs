// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Measures the pages that tools/build-bench.sh made, each in a browser of its own:
//     node bench/run.mjs [chromium|firefox] [samples] [only tests with this in their name]
// A run of all tests is written to bench/results/<browser>.json, for tools/build-benchmark.mjs.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { open, serve } from "../tools/browser.mjs";

const [browser = "chromium", samples = "15", only = ""] = process.argv.slice(2);
const root = path.resolve(import.meta.dirname, "..", "build", "bench");
const frameworks = fs.readdirSync(root).filter((d) => fs.existsSync(path.join(root, d, "index.html")));
const server = await serve({ "/": root });
const pages = {};
const at = (sorted, part) => { const i = (sorted.length - 1) * part; const low = Math.floor(i); return sorted[low] + ((sorted[low + 1] ?? sorted[low]) - sorted[low]) * (i - low); };
const round = (x) => Math.round(x * 1000) / 1000;
const summary = (xs) => { const s = [...xs].sort((a, b) => a - b); return { median: round(at(s, 0.5)), low: round(at(s, 0.25)), high: round(at(s, 0.75)) }; };

/// What a visitor downloads: the wasm and the JavaScript, without the page and the stopwatch.
function sizes(framework) {
  const files = fs.readdirSync(path.join(root, framework)).filter((f) => /\.(js|wasm)$/.test(f) && f !== "measure.js").map((f) => fs.readFileSync(path.join(root, framework, f)));
  return { raw: files.reduce((n, f) => n + f.length, 0), gzip: files.reduce((n, f) => n + gzipSync(f, { level: 9 }).length, 0) };
}

try {
  // A new page for each batch: what an app keeps from earlier work must not count against it.
  const fresh = async (f) => {
    await pages[f].goto(`${server.url}/${f}/`);
    for (let i = 0; i < 100 && !(await pages[f].eval("!!document.querySelector('#run') && !!window.measure")); i++) await pages[f].sleep(50);
  };
  for (const f of frameworks) {
    pages[f] = await open(browser);
    await fresh(f);
  }
  const tests = (await pages[frameworks[0]].eval("window.tests")).filter((t) => t.includes(only));
  const results = {};
  for (const test of tests) {
    const taken = Object.fromEntries(frameworks.map((f) => [f, []]));
    // They take turns, and another one begins each time, so that a slow moment of the machine is
    // shared out.
    const rounds = 4;
    for (let r = 0; r < rounds; r++) {
      for (let i = 0; i < frameworks.length; i++) {
        const f = frameworks[(r + i) % frameworks.length];
        await fresh(f);
        taken[f].push(...await pages[f].eval(`measure(${JSON.stringify(test)}, ${Math.ceil(samples / rounds)}, 5)`));
      }
    }
    results[test] = Object.fromEntries(frameworks.map((f) => [f, { samples: taken[f].length, script: summary(taken[f].map((x) => x[0])), layout: summary(taken[f].map((x) => x[1])) }]));
    console.log(test.padEnd(24), frameworks.map((f) => `${f} ${results[test][f].script.median.toFixed(2)}+${results[test][f].layout.median.toFixed(2)}`).join("  | "));
  }
  const errors = frameworks.flatMap((f) => pages[f].errors.map((e) => `${f}: ${e}`));
  if (errors.length) throw new Error(errors.join("\n"));
  if (!only) {
    const agent = await pages[frameworks[0]].eval("navigator.userAgent");
    const [, name, version] = agent.match(/(Chrome|Firefox)\/(\d+)/);
    const about = { browser: `${name === "Chrome" ? "Chromium" : name} ${version}`, cpu: os.cpus()[0].model.replace(/\((R|TM)\)/g, "").replace(/ CPU.*/, ""), system: os.type(), date: new Date().toISOString().slice(0, 10) };
    const file = path.resolve(import.meta.dirname, "results", `${browser}.json`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify({ about, sizes: Object.fromEntries(frameworks.map((f) => [f, sizes(f)])), results }, null, 1)}\n`);
  }
} finally {
  for (const f of frameworks) await pages[f]?.close();
  server.close();
}
