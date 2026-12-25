// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Turns book/book.md into one page, site/index.html. Needs only node.
//
//     node tools/build-book.mjs [output]
//
// Markdown, or as much of it as the book uses, and five notes of its own, each on a line by itself:
//
//     <!-- code: tour.sailor -->       the region `sailor` of book/tour.blood
//     <!-- code: book.js mount -->     the region `mount` of web/site/book.js
//     <!-- file: starter/hello.blood --> a whole file
//     <!-- demo: tour.hello -->        a place where book.tour.hello_demo runs
//     <!-- aside: Title -->            a box for functional programmers, up to <!-- end aside -->
//
// A region goes from `// region: name` to `// end`. {{REPO_URL}} in the text becomes the variable
// REPO_URL. Whatever cannot be found stops the build.
import fs from "node:fs";
import path from "node:path";
import { escape, highlight } from "../web/site/highlight.js";

const root = path.join(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const REPO_URL = process.env.REPO_URL || "https://github.com/OWNER/concur-blood";
const problems = [];

// ---- Code and demos --------------------------------------------------------------------------

const regions = new Map();
for (const file of fs.readdirSync(path.join(root, "book")).filter((f) => f.endsWith(".blood"))) takeRegions(`book/${file}`, file.replace(".blood", "."));
takeRegions("web/site/book.js", "book.js ");

function takeRegions(file, prefix) {
  let name;
  let lines;
  for (const line of read(file).split("\n")) {
    const start = line.match(/^\s*\/\/ region: (\S+)$/);
    if (start && name) throw new Error(`${file}: region ${name} has no end`);
    if (start) [name, lines] = [prefix + start[1], []];
    else if (name && /^\s*\/\/ end$/.test(line)) {
      if (regions.has(name)) throw new Error(`${file}: there are two regions called ${name}`);
      regions.set(name, { code: lines.join("\n"), used: false });
      name = undefined;
    } else if (name) lines.push(line);
  }
  if (name) throw new Error(`${file}: region ${name} has no end`);
}

const demos = new Map([...read("demos/demos.blood").matchAll(/^\s*(\d+) => book\.(\w+\.\w+)_demo\(/gm)].map(([, app, name]) => [name, { app, used: false }]));

function code(name) {
  const region = regions.get(name);
  if (!region) { problems.push(`no region is called “${name}”`); return ""; }
  region.used = true;
  return block(region.code);
}

const block = (text, lang = "blood") => `<pre tabindex="0"><code>${lang === "sh" || lang === "text" ? escape(text) : highlight(text)}</code></pre>`;

function demo(name) {
  const found = demos.get(name);
  if (!found) { problems.push(`no demo is called “${name}”`); return ""; }
  if (found.used) problems.push(`the demo “${name}” is shown twice`);
  found.used = true;
  return `<figure class="live"><figcaption>Try it</figcaption><div class="stage" id="demo-${name.replace(/\W/g, "-")}" data-demo="${found.app}"></div></figure>`;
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
    } else if (line.startsWith("<!--")) {
      if ((m = line.match(/^<!-- code: (.+?) -->$/))) out.push(code(m[1]));
      else if ((m = line.match(/^<!-- demo: (\S+) -->$/))) out.push(demo(m[1]));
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

const body = render(read("book/book.md").replaceAll("{{REPO_URL}}", REPO_URL));
const ids = new Set([...body.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
for (const [, id] of body.matchAll(/href="#([^"]+)"/g)) if (!ids.has(id)) problems.push(`a link goes to #${id}, which is not there`);
for (const [name, { used }] of regions) if (!used) problems.push(`the region “${name}” is not used`);
for (const [name, { used }] of demos) if (!used) problems.push(`the demo “${name}” is not used`);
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
const output = process.argv[2] ?? path.join(root, "site/index.html");
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, page);
console.log(`${path.relative(process.cwd(), output)}: ${headings.length} headings, ${regions.size} pieces of code, ${demos.size} demos`);
