// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Turns book/book.md into one page, site/index.html. Needs only node.
//
//     node tools/build-book.mjs [output]
//
// When tools/build-play.sh has put a compiler into play/, next to the page, the reader can change the code.
// Then this also writes play/code.json, which has all of it.
//
// Markdown, or as much of it as the book uses, and seven notes of its own, each on a line by itself:
//
//     <!-- code: tour.sailor -->       the region `sailor` of book/tour.blood
//     <!-- code: book.js mount -->     the region `mount` of web/site/book.js
//     <!-- file: starter/hello.blood --> a whole file
//     <!-- demo: tour.hello -->        a place where book.tour.hello_demo runs
//     <!-- aside: Title -->            a box for functional programmers, up to <!-- end aside -->
//     <!-- changeable -->              up to <!-- end changeable -->, a text about changing the code
//     <!-- editing -->                 the switch that lets the reader change it
//
// A region goes from `// region: name` to `// end`. {{REPO_URL}} in the text becomes the variable
// REPO_URL. Whatever cannot be found stops the build.
import fs from "node:fs";
import path from "node:path";
import { demos, files, pieces, start } from "./book-code.mjs";
import { escape, highlight } from "../web/site/highlight.js";

const root = path.join(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const REPO_URL = process.env.REPO_URL || "https://github.com/OWNER/concur-blood";
const output = process.argv[2] ?? path.join(root, "site/index.html");
const compiler = path.join(path.dirname(output), "play/play.json");
const changeable = fs.existsSync(compiler);
const problems = [];

// ---- Code and demos --------------------------------------------------------------------------

/// The pieces of code by the name that the notes use.
const regions = new Map();
for (const [book, { pieces }] of files) for (const [name, piece] of Object.entries(pieces)) regions.set(`${book}.${name}`, { ...piece, name: `${book}.${name}` });
/// Of the page's own JavaScript, what the reader can change too: which demo shows it, and what it makes.
const scripts = { digest: ["effects.fingerprint", "effects"], price: ["effects.price", "effect"], stars: ["interop.stars", "element"] };
for (const [name, piece] of Object.entries(pieces("web/site/book.js"))) {
  const [demo, script] = scripts[name] ?? [];
  regions.set(`book.js ${name}`, { ...piece, name: `js.${name}`, demos: demo ? [demo] : [], script });
}

function code(name) {
  const region = regions.get(name);
  if (!region) { problems.push(`no region is called “${name}”`); return ""; }
  region.used = true;
  const edge = Math.min(...region.code.split("\n").filter((line) => line).map((line) => line.match(/^ */)[0].length));
  const html = block(region.code.split("\n").map((line) => line.slice(edge)).join("\n"));
  if (!changeable || !region.demos.length && !region.tests) return html;
  return `<div class="code" data-piece="${region.name}" data-demos="${region.demos.join(" ")}"${region.tests ? " data-tests" : ""}${region.script ? ` data-script="${region.script}"` : ""}>${html}</div>`;
}

/// The stage of a demo is the one that follows the code under the same heading. Code without one gets a stage
/// when the reader runs it. The first program has the stage of the same program in the tour.
function pair(html) {
  let open = [];
  const found = [];
  for (const [, heading, names, stage] of html.matchAll(/(<h[1-4] )|<div class="code" data-piece="[^"]*" data-demos="([^"]*)"|<div class="stage" id="demo-([\w-]+)"/g)) {
    if (heading) open = [];
    else if (stage) open = open.filter((piece) => {
      const demo = piece.demos.find((name) => (name === "starter.hello" ? "tour.say_hello" : name).replace(/\W/g, "-") === stage);
      if (demo) Object.assign(piece, { demo, stage });
      return !demo;
    });
    else { const piece = { demos: names ? names.split(" ") : [] }; found.push(piece); open.push(piece); }
  }
  return html.replace(/<div class="code" data-piece="[^"]*"/g, (start) => {
    const { demos, demo = demos[0], stage } = found.shift();
    return `${start}${demo ? ` data-shows="${demo}"` : ""}${stage ? ` data-stage="demo-${stage}"` : ""}`;
  });
}

/// The switch, and what it costs to use what it turns on.
function editing() {
  if (!changeable) return "";
  const size = Object.values(JSON.parse(fs.readFileSync(compiler, "utf8"))).reduce((sum, part) => sum + part.size, 0);
  return `<div class="editing" id="editing"><label><input type="checkbox" role="switch" autocomplete="off" aria-describedby="editing-cost"> Edit the examples</label>
<p id="editing-cost">The first time you click Run, your browser downloads the Blood compiler (${Math.round(size / 1e6)} MB). The page then uses about 1 GB of memory, which can be too much for a phone.</p></div>`;
}

const block = (text, lang = "blood") => `<pre tabindex="0"><code>${lang === "sh" || lang === "text" ? escape(text) : highlight(text)}</code></pre>`;

const shown = new Set();

function demo(name) {
  const app = demos.get(name);
  if (!app) { problems.push(`no demo is called “${name}”`); return ""; }
  if (shown.has(name)) problems.push(`the demo “${name}” is shown twice`);
  shown.add(name);
  return `<figure class="live"><figcaption>Try it</figcaption><div class="stage" id="demo-${name.replace(/\W/g, "-")}" data-demo="${app}"></div></figure>`;
}

// ---- Markdown --------------------------------------------------------------------------------

const headings = [];
let asides = 0;

function heading(depth, text) {
  const given = text.match(/^(.*?)\s*\{#([\w-]+)\}$/);
  const title = given ? given[1] : text;
  const id = given ? given[2] : title.toLowerCase().replace(/`|’|'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (headings.some((h) => h.id === id)) problems.push(`two headings are called “${id}”`);
  headings.push({ depth, id, html: inline(title) });
  if (depth === 1) return `<h1 id="${id}">${inline(title)}</h1>`;
  return `<h${depth} id="${id}">${inline(title)} <a class="anchor" href="#${id}" aria-label="Link to this section">#</a></h${depth}>`;
}

/// Code, links, bold and italics. Code goes first, and nothing in it is looked at again.
function inline(text) {
  const kept = [];
  const keep = (html) => `\u0000${kept.push(html) - 1}\u0000`;
  return text
    .replace(/`` (.+?) ``|`([^`]+)`/g, (_, a, b) => keep(`<code>${escape(a ?? b)}</code>`))
    .replace(/[&<>"]/g, escape)
    .replaceAll("'", "’")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => `<a href="${url}">${label}</a>`)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/\u0000(\d+)\u0000/g, (_, n) => kept[n]);
}

function aside(title, text) {
  const id = `aside-${++asides}`;
  return `<aside class="aside" aria-labelledby="${id}"><p class="aside-title" id="${id}"><span>For functional programmers</span> <strong>${inline(title)}</strong></p>\n${render(text)}</aside>`;
}

const cells = (line) => line.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => inline(c.trim().replace(/\\\|/g, "|")));

function render(text) {
  const lines = text.split("\n");
  const out = [];
  let i = 0;
  const starts = /^(#{1,4} |```|<!--|- |\d+\. |> |\|)/;
  while (i < lines.length) {
    const line = lines[i];
    let m;
    if (line.trim() === "") i++;
    else if ((m = line.match(/^(#{1,4}) (.+)$/))) { out.push(heading(m[1].length, m[2])); i++; }
    else if ((m = line.match(/^```(\w*)$/))) {
      const from = ++i;
      while (i < lines.length && lines[i] !== "```") i++;
      if (i === lines.length) throw new Error(`the code block at line ${from} has no end`);
      out.push(block(lines.slice(from, i++).join("\n"), m[1] || "text"));
    } else if ((m = line.match(/^<!-- aside: (.+?) -->$/))) {
      const from = ++i;
      while (i < lines.length && lines[i] !== "<!-- end aside -->") i++;
      if (i === lines.length) throw new Error(`the aside at line ${from} has no end`);
      out.push(aside(m[1], lines.slice(from, i++).join("\n")));
    } else if (line === "<!-- changeable -->") {
      const from = ++i;
      while (i < lines.length && lines[i] !== "<!-- end changeable -->") i++;
      if (i === lines.length) throw new Error(`the changeable text at line ${from} has no end`);
      const about = render(lines.slice(from, i++).join("\n"));
      if (changeable) out.push(about);
    } else if (line.startsWith("<!--")) {
      if ((m = line.match(/^<!-- code: (.+?) -->$/))) out.push(code(m[1]));
      else if ((m = line.match(/^<!-- demo: (\S+) -->$/))) out.push(demo(m[1]));
      else if (line === "<!-- editing -->") out.push(editing());
      else if (line === "<!-- file: starter/hello.blood -->") out.push(code("starter.hello"));
      else if ((m = line.match(/^<!-- file: (\S+) -->$/))) out.push(block(read(m[1]).trimEnd()));
      else if (/^<!-- \w+ -->$/.test(line)) out.push(line);
      else problems.push(`line ${i + 1} is not a note this book knows: ${line}`);
      i++;
    } else if ((m = line.match(/^(- |\d+\. )/))) {
      const ordered = m[1] !== "- ";
      const items = [];
      while (i < lines.length && (m = lines[i].match(ordered ? /^\d+\. (.*)$/ : /^- (.*)$/))) {
        const item = [m[1]];
        while (++i < lines.length && /^\s+\S/.test(lines[i])) item.push(lines[i].trim());
        items.push(`<li>${inline(item.join(" "))}</li>`);
      }
      out.push(ordered ? `<ol>${items.join("\n")}</ol>` : `<ul>${items.join("\n")}</ul>`);
    } else if (line.startsWith("> ")) {
      const note = [];
      while (i < lines.length && lines[i].startsWith("> ")) note.push(lines[i++].slice(2));
      out.push(`<p class="note">${inline(note.join(" "))}</p>`);
    } else if (line.startsWith("|")) {
      const rows = [];
      while (i < lines.length && lines[i].startsWith("|")) rows.push(lines[i++]);
      const row = (r, tag) => `<tr>${cells(r).map((c) => `<${tag}>${c}</${tag}>`).join("")}</tr>`;
      out.push(`<div class="wide" tabindex="0"><table><thead>${row(rows[0], "th")}</thead><tbody>${rows.slice(2).map((r) => row(r, "td")).join("\n")}</tbody></table></div>`);
    } else {
      const paragraph = [];
      while (i < lines.length && lines[i].trim() !== "" && !starts.test(lines[i])) paragraph.push(lines[i++]);
      out.push(`<p>${inline(paragraph.join(" "))}</p>`);
    }
  }
  return out.join("\n");
}

// ---- The page --------------------------------------------------------------------------------

/// Chapters (##) with their sections (###).
function contents() {
  let html = "";
  let open = false;
  for (const { depth, id, html: title } of headings) {
    if (depth === 2) { html += `${open ? "</ul></li>\n" : ""}<li><a href="#${id}">${title}</a><ul>`; open = true; }
    if (depth === 3) html += `<li><a href="#${id}">${title}</a></li>`;
  }
  return `<ul>${html}${open ? "</ul></li>" : ""}</ul>`.replaceAll("<ul></ul>", "");
}

const body = pair(render(read("book/book.md").replaceAll("{{REPO_URL}}", REPO_URL)));
const ids = new Set([...body.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
for (const [, id] of body.matchAll(/href="#([^"]+)"/g)) if (!ids.has(id)) problems.push(`a link goes to #${id}, which is not there`);
for (const [name, { used }] of regions) if (!used) problems.push(`the region “${name}” is not used`);
for (const name of demos.keys()) if (!shown.has(name)) problems.push(`the demo “${name}” is not used`);
if (problems.length) {
  console.error(`The book cannot be built:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}

const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The book · Concur for Blood</title>
<meta name="description" content="How to write user interfaces with Concur in Blood, with every example running in the page.">
<link rel="stylesheet" href="style.css">
<link rel="stylesheet" href="book.css">
<link rel="icon" href="icon.svg">
</head>
<body>
<header class="top">
<a class="brand" href="./">Concur <span>for Blood</span></a>
<nav aria-label="Site"><a href="./" aria-current="page">Book</a><a href="examples.html">Examples</a><a href="benchmark.html">Benchmark</a><!--repo--></nav>
</header>
<div class="book">
<nav class="toc" aria-label="Contents"><details open><summary>Contents</summary>
${contents()}
</details></nav>
<script>if (matchMedia("(max-width: 64rem)").matches) document.querySelector(".toc details").open = false;</script>
<main>
<p class="problem" role="alert" hidden></p>
${body}
<footer class="legal"><a href="licences.txt">Licences</a></footer>
</main>
</div>
<script type="module" src="book.js"></script>
</body>
</html>
`;
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, page);
if (changeable) writeCode();

/// What play.js needs to make a program out of a changed piece: the files, and how to start each demo.
function writeCode() {
  const starts = Object.fromEntries(["", ...[...files.values()].flatMap(({ pieces }) => Object.values(pieces).flatMap(({ demos }) => demos))].map((name) => [name, start(name)]));
  const forThePage = Object.fromEntries([...files].map(([book, { pieces, ...file }]) =>
    [book, { ...file, pieces: Object.fromEntries(Object.entries(pieces).map(([name, { from, to }]) => [name, { from, to }])) }]));
  fs.writeFileSync(path.join(path.dirname(output), "play/code.json"), JSON.stringify({ files: forThePage, starts }));
}
console.log(`${path.relative(process.cwd(), output)}: ${headings.length} headings, ${demos.size} demos, ${body.match(/<pre/g).length} pieces of code, ${body.match(/<div class="code"/g)?.length ?? 0} of them to change`);
