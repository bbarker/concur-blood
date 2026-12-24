// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Makes site/benchmark.html from the results in bench/results. Needs only node.
//     node tools/build-benchmark.mjs [output]
import fs from "node:fs";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const REPO_URL = process.env.REPO_URL || "https://github.com/OWNER/concur-blood";
const runs = ["chromium", "firefox"].map((b) => JSON.parse(fs.readFileSync(path.join(root, "bench/results", `${b}.json`), "utf8")));

const SHOWN = [["concur", "Concur for Blood"], ["leptos-0.8", "Leptos 0.8"], ["leptos-0.7", "Leptos 0.7"]];
const ALL = [...SHOWN, ["vanilla", "Plain JavaScript"]];
const ratio = (test, f) => test[f].script.median / test.vanilla.script.median;
const most = Math.ceil(Math.max(...runs.flatMap((r) => Object.values(r.results).flatMap((t) => SHOWN.map(([f]) => ratio(t, f))))));
const ms = (x) => (x < 10 ? x.toFixed(2) : x < 100 ? x.toFixed(1) : x.toFixed(0));
const kb = (x) => `${Math.round(x / 1000)} KB`;
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

const ticks = Array.from({ length: most + 1 }, (_, i) => i);
const chart = (run) => `<figure class="chart" style="--most: ${most}">
<figcaption>Script time compared with plain JavaScript, ${run.about.browser} <small>shorter is better</small></figcaption>
<ul class="legend">${SHOWN.map(([f, name]) => `<li><i class="${slug(f)}"></i>${name}</li>`).join("")}<li><i class="line"></i>Plain JavaScript (1×)</li></ul>
<div class="rows">
${Object.entries(run.results).map(([name, test]) => `<div class="group" tabindex="0"><span class="name">${name}</span><div class="plot">${SHOWN.map(([f]) => `<i class="bar ${slug(f)}" style="--x: ${ratio(test, f).toFixed(3)}"></i>`).join("")}</div>
<div class="tip" role="note"><b>${name}</b>${ALL.map(([f, label]) => `<span><i class="${slug(f)}"></i><b>${ms(test[f].script.median)} ms</b> ${label}${f === "vanilla" ? "" : `, ${ratio(test, f).toFixed(1)}×`}</span>`).join("")}</div></div>`).join("\n")}
</div>
<div class="axis" aria-hidden="true">${ticks.map((t) => `<span style="--x: ${t}">${t}×</span>`).join("")}</div>
</figure>`;

const table = (run) => `<div class="wide" tabindex="0"><table class="numbers"><caption>Milliseconds in ${run.about.browser}: script, then layout after it</caption>
<thead><tr><th scope="col">Operation</th>${ALL.map(([, name]) => `<th scope="col">${name}</th>`).join("")}</tr></thead>
<tbody>
${Object.entries(run.results).map(([name, test]) => `<tr><th scope="row">${name}</th>${ALL.map(([f]) => `<td><b>${ms(test[f].script.median)}</b> <small>${ms(test[f].script.low)}–${ms(test[f].script.high)}</small><br><span>+ ${ms(test[f].layout.median)}</span></td>`).join("")}</tr>`).join("\n")}
</tbody></table></div>`;

const [{ about, sizes }] = runs;
const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Benchmark · Concur for Blood</title>
<meta name="description" content="Concur for Blood, Leptos and plain JavaScript at the table of js-framework-benchmark.">
<link rel="stylesheet" href="style.css">
<link rel="stylesheet" href="book.css">
<link rel="stylesheet" href="benchmark.css">
<link rel="icon" href="icon.svg">
</head>
<body>
<header class="top">
<a class="brand" href="./">Concur <span>for Blood</span></a>
<nav aria-label="Site"><a href="./">Book</a><a href="examples.html">Examples</a><a href="benchmark.html" aria-current="page">Benchmark</a><!--repo--></nav>
</header>
<main class="benchmark">
<h1>Benchmark</h1>
<p>This is the table app of <a href="https://github.com/krausest/js-framework-benchmark">js-framework-benchmark</a>, written with Concur for Blood and compared with <a href="https://leptos.dev">Leptos</a>, a fast Rust framework that also runs as WebAssembly, and with plain JavaScript that changes the page by hand.</p>
<ul>
<li><strong>Making rows</strong> takes Concur less than half of the script time that Leptos needs. Clearing and removing them is quicker too.</li>
<li><strong>Selecting a row and swapping two</strong> take about the same time in both.</li>
<li><strong>Updating every 10th row</strong> is quicker in Leptos, by up to 0.2 ms. Leptos goes straight to the text that changed. Concur looks at each of the 1,000 rows to see whether it did.</li>
</ul>
<p>Mind the size of these numbers. After the script, the browser still has to lay out the page, and for most operations that takes several times as long, whatever the framework. The tables below show both.</p>
<h2 id="time">Script time</h2>
${runs.map(chart).join("\n")}
<h2 id="numbers">All numbers</h2>
<p>Medians, with the middle half of the samples in small print.</p>
${runs.map(table).join("\n")}
<h2 id="size">Size of the download</h2>
<div class="wide" tabindex="0"><table class="numbers sizes"><thead><tr><th scope="col">WebAssembly and JavaScript</th><th scope="col">Size</th><th scope="col">With gzip</th></tr></thead>
<tbody>
${ALL.map(([f, name]) => `<tr><th scope="row">${name}</th><td>${kb(sizes[f].raw)}</td><td>${kb(sizes[f].gzip)}</td></tr>`).join("\n")}
</tbody></table></div>
<p>The WebAssembly went through <code>wasm-opt -O4</code> in all three. The JavaScript is as the tools leave it, not minified.</p>
<h2 id="method">How it was measured</h2>
<p>On ${about.date}, on a laptop with an ${about.cpu} and ${about.system}. Every framework has its own browser, and they take turns. For each batch the page is loaded anew and the operation is done five times before measuring starts. Script time goes from the click until the page has changed, layout time from there until the browser knows where everything is. Painting is not included.</p>
<p>These are not results of the official js-framework-benchmark, which has its own runner and slows the processor down for some operations. Leptos 0.7 is the build that is checked in there. Leptos 0.8 is the same app, built with the newer version. Memory and starting time were not measured.</p>
<p>Concur’s table uses <a href="./#only-what-changed"><code>memo2</code></a>, which copies rows that have not changed. The app is <a href="examples.html#performance">one of the examples</a>. To measure for yourself:</p>
<pre tabindex="0"><code>tools/build-bench.sh all
node bench/run.mjs chromium 24
node bench/run.mjs firefox 24</code></pre>
<p>The code is in <a href="${REPO_URL}/tree/main/bench"><code>bench</code></a>.</p>
<footer class="legal"><a href="licences.txt">Licences</a></footer>
</main>
</body>
</html>
`;
const output = process.argv[2] ?? path.join(root, "site/benchmark.html");
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, page);
console.log(path.relative(process.cwd(), output));
