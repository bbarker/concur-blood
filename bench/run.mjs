// node bench/run.mjs [chromium|firefox] [samples] [only these tests, by substring]
import fs from "node:fs";
import path from "node:path";
import { open, serve } from "../tools/browser.mjs";

const [browser = "chromium", samples = "12", only = ""] = process.argv.slice(2);
const root = path.resolve(import.meta.dirname, "..", "build", "bench");
const frameworks = fs.readdirSync(root).filter((d) => fs.existsSync(path.join(root, d, "index.html")));
const server = await serve({ "/": root });
const pages = {};
const results = {};
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
try {
  for (const f of frameworks) {
    pages[f] = await open(browser);
    await pages[f].goto(`${server.url}/${f}/`);
    for (let i = 0; i < 50 && !(await pages[f].eval("!!document.querySelector('#run') && !!window.measure")); i++) await pages[f].sleep(50);
  }
  const tests = (await pages[frameworks[0]].eval("window.tests")).filter((t) => t.includes(only));
  for (const test of tests) {
    results[test] = Object.fromEntries(frameworks.map((f) => [f, []]));
    // Take turns, so that a slow moment of the machine is shared out.
    const rounds = 3;
    for (let r = 0; r < rounds; r++) {
      for (const f of frameworks) results[test][f].push(...await pages[f].eval(`measure(${JSON.stringify(test)}, ${Math.ceil(samples / rounds)}, ${r ? 1 : 4})`));
    }
    console.log(test.padEnd(24), frameworks.map((f) => {
      const s = results[test][f];
      return `${f} ${median(s.map((x) => x[0])).toFixed(2)}+${median(s.map((x) => x[1])).toFixed(2)}`;
    }).join("  | "));
  }
  for (const f of frameworks) if (pages[f].errors.length) console.log(f, "errors:", pages[f].errors.slice(0, 3));
  fs.writeFileSync(path.join(root, `results-${browser}.json`), JSON.stringify(results));
} finally {
  for (const f of frameworks) await pages[f]?.close();
  server.close();
}
