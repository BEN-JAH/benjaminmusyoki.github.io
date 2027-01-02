// Builds the version of the portfolio that is linked from Upwork.
//
// Upwork doesn't allow linked sites to show an email address, phone number or other
// contact details. This takes the main site as it is and swaps every way to get in
// touch for a link to the Upwork profile. Vercel runs it on every change to the main
// site, so there is only one portfolio to edit. If it finds contact details or a
// broken link in the result, it stops and the last good version stays online.
//
// To see the result on your computer: node upwork/make.mjs, then open upwork/site/index.html

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const HERE = import.meta.dirname ?? path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.dirname(HERE);
const OUT = path.join(HERE, 'site');
const MESSAGE = 'href="https://www.upwork.com/freelancers/~018b188acdb6fbc6d2" target="_blank" rel="noopener">Message me on Upwork</a>';

// Nothing in the result may contain these
const BANNED = /fiverr|benjaminmbithi|mailto:|tel:|718 ?404|linkedin|formspree|github\.com\/BEN-JAH|benjaminmusyoki-github-io|benmusyoki\.vercel|Musyoki-Resume|<form/i;

const SQL_PAGES = [
  { folder: 'covid-19-sql', file: 'covid-19-analysis.sql', title: 'COVID-19 analysis',
    lead: 'Cases, deaths and vaccinations compared with population, country by country.',
    tools: 'SQL Server, joins, window functions, CTEs, temp tables, views' },
  { folder: 'nashville-housing-sql', file: 'nashville-housing-cleaning.sql', title: 'Nashville housing cleaning',
    lead: 'Raw property sales records, cleaned step by step.',
    tools: 'SQL Server, data cleaning, self joins, string functions, duplicate checks' },
];

const read = (...parts) => fs.readFileSync(path.join(...parts), 'utf8');
const stop = message => { console.error(message); process.exit(1); };

// Replace the one match of a pattern, and stop if the main site no longer has it
function swap(text, pattern, replacement = '') {
  const found = [...text.matchAll(new RegExp(pattern.source, 'gs'))].length;
  if (found !== 1) stop(`Expected one match in the main site, found ${found}: ${pattern}`);
  return text.replace(new RegExp(pattern.source, 's'), () => replacement);
}

// Edits that every page with the tree menu needs
const SHARED = [
  [/  <link rel="canonical"[^\n]*\n/, '  <meta name="robots" content="noindex">\n'],
  [/  <meta property="og:url"[^\n]*\n/],
  [/  <meta property="og:image"[^\n]*\n/],
  [/<a class="resume" href="Benjamin.*?<\/a>/, `<a class="resume" ${MESSAGE.replace(/>.*/, '>Hire me</a>')}`],
  [/ *<li><a href="Benjamin[^\n]*\n/],
  [/<button type="button" aria-expanded="false">Contact<\/button>\s*<ul>.*?<\/ul>/,
    `<button type="button" aria-expanded="false">Hire me</button>\n        <ul>\n          <li><a ${MESSAGE}</li>\n        </ul>`],
  [/<p><a href="Benjamin[^\n]*<\/p>/, `<p><a ${MESSAGE}</p>`],
];
const PAGES = {
  'index.html': [
    [/Projects, experience and contact details\./, 'Projects, experience and certificates.'],
    [/<div class="wrap contact-grid">.*?<\/form>\s*<\/div>/, `<div class="wrap">
      <h2 class="big" id="contact-h">Let’s talk data</h2>
      <p class="lead">Tell me about your project, or send me a sample of your data. I’m open to opportunities worldwide.</p>
      <p><a class="btn hot" ${MESSAGE}</p>
    </div>`],
  ],
  'about.html': [],
  'all-projects.html': [
    [/ <a class="go" href="[^"]*customer-and-sales-report"[^>]*>.*?<\/a>/],
    [/ <a class="btn ghost" href="https:\/\/github\.com\/BEN-JAH">.*?<\/a>/],
  ],
};

function mainPage(name) {
  let page = [...SHARED, ...PAGES[name]].reduce((text, [pattern, replacement]) => swap(text, pattern, replacement), read(ROOT, name));
  // The SQL opens on this site instead of GitHub
  for (const { folder, file } of SQL_PAGES) page = page.replace(new RegExp(`href="https://github[^"]*${file}" target="_blank" rel="noopener"`, 'g'), `href="projects/${folder}/index.html"`);
  // Every "Get in touch" button leads to Upwork
  return page.replace(/href="#contact" data-service="[^"]*">.*?<\/a>/g, () => MESSAGE);
}

function projectPage(page) {
  page = page.replace(/  <(?:link rel="canonical"|meta property="og:(?:url|image)")[^\n]*\n/g, '');
  page = page.replace(/ <a class="btn ghost" href="https:\/\/github\.com\/BEN-JAH\/[^\n]*?<\/a>/g, '');
  page = swap(page, /  <link rel="icon"/, '  <meta name="robots" content="noindex">\n  <link rel="icon"');
  page = swap(page, /    <p><a href="\.\.\/\.\.\/index\.html#contact">.*?<\/p>\n/);
  return swap(page, /<p><a href="https:\/\/github\.com\/BEN-JAH">.*?<\/p>/, `<p><a ${MESSAGE}</p>`);
}

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function colourSql(code) {
  const words = 'ADD|ALTER|AND|AS|BY|CASE|COLUMN|CREATE|DELETE|DESC|DROP|ELSE|END|EXISTS|FROM|GO|GROUP|HAVING|IF|IN|INSERT|INTO|IS|JOIN|NOT|NULL|ON|OR|ORDER|OVER|PARTITION|SELECT|SET|TABLE|THEN|UPDATE|USE|VALUES|VIEW|WHEN|WHERE|WITH';
  const token = new RegExp(`(?<cm>/\\*[\\s\\S]*?\\*/|--[^\\n]*)|(?<s1>'[^']*')|(?<k>\\b(?:${words})\\b)|(?<mi>\\b\\d+\\b)|[^]`, 'g');
  return code.replace(token, (match, ...rest) => {
    const kind = Object.entries(rest.at(-1)).find(([, value]) => value !== undefined)?.[0];
    return kind ? `<span class="${kind}">${escape(match)}</span>` : escape(match);
  });
}

function sqlPage({ file, title, lead, tools }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} | Benjamin Musyoki</title>
  <meta name="description" content="${lead}">
  <meta name="theme-color" content="#0d0d0d">
  <meta name="robots" content="noindex">
  <link rel="icon" href="../../img/favicon.svg" type="image/svg+xml">
  <link rel="preload" href="../../fonts/archivo.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="../../style.css">
</head>
<body class="page">
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <a class="name" href="../../index.html">Benjamin Musyoki</a>
  <nav aria-label="Main"><a class="resume" href="../../all-projects.html">All projects</a></nav>
</header>
<main id="main" class="wrap">
  <h1>${title}</h1>
  <p class="lead">${lead}</p>
  <p class="tools">${tools}</p>
  <p class="files"><a class="btn hot" href="${file}" download>Download the SQL</a></p>
<h2>The full script</h2>
<pre tabindex="0"><code>${colourSql(read(HERE, file).trim())}</code></pre>
</main>
<footer>
  <div class="wrap">
    <p>© 2026 Benjamin Musyoki</p>
    <p><a ${MESSAGE}</p>
  </div>
</footer>
</body>
</html>
`;
}

// The files inside a zip, found through the list at its end
function unzip(data) {
  const files = [];
  const end = data.lastIndexOf('PK\x05\x06', undefined, 'latin1');
  let at = data.readUInt32LE(end + 16);
  for (let left = data.readUInt16LE(end + 10); left > 0; left--) {
    const start = data.readUInt32LE(at + 42);
    const from = start + 30 + data.readUInt16LE(start + 26) + data.readUInt16LE(start + 28);
    const body = data.subarray(from, from + data.readUInt32LE(at + 20));
    files.push(data.readUInt16LE(at + 10) === 8 ? zlib.inflateRawSync(body) : body);
    at += 46 + data.readUInt16LE(at + 28) + data.readUInt16LE(at + 30) + data.readUInt16LE(at + 32);
  }
  return files;
}

function check() {
  const problems = [];
  for (const entry of fs.readdirSync(OUT, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath ?? entry.path, entry.name);
    const name = path.relative(OUT, file);
    const data = fs.readFileSync(file);
    for (const part of name.endsWith('.zip') ? unzip(data) : [data]) {
      const found = part.toString('latin1').match(BANNED);
      if (found) problems.push(`${name}: contains "${found[0]}"`);
    }
    if (name.endsWith('.html')) {
      for (const [, link] of data.toString().matchAll(/(?:href|src)="([^"#:]+)(?:#[^"]*)?"/g)) {
        const target = path.resolve(path.dirname(file), link);
        if (!target.startsWith(OUT + path.sep) || !fs.existsSync(target)) problems.push(`${name}: broken link ${link}`);
      }
    }
  }
  if (problems.length) stop('Not safe to publish:\n' + problems.join('\n'));
}

fs.rmSync(OUT, { recursive: true, force: true });
for (const item of ['img', 'fonts', 'vendor', 'certificates', 'projects', 'live', 'style.css', 'motion.js']) {
  fs.cpSync(path.join(ROOT, item), path.join(OUT, item), { recursive: true });
}
fs.rmSync(path.join(OUT, 'projects', 'README.md'));
fs.rmSync(path.join(OUT, 'img', 'share.png'));
fs.rmSync(path.join(OUT, 'projects', 'data-checker', 'share.png'));
for (const item of ['share.png', 'README.md', 'images', 'data']) fs.rmSync(path.join(OUT, 'projects', 'stock-forecast', item), { recursive: true, force: true });
for (const name of Object.keys(PAGES)) fs.writeFileSync(path.join(OUT, name), mainPage(name));
for (const folder of fs.readdirSync(path.join(OUT, 'projects'))) {
  const file = path.join(OUT, 'projects', folder, 'index.html');
  fs.writeFileSync(file, projectPage(read(file)));
  const dashboard = path.join(OUT, 'projects', folder, 'dashboard.html');
  if (fs.existsSync(dashboard)) fs.writeFileSync(dashboard, swap(read(dashboard), /  <link rel="icon"/, '  <meta name="robots" content="noindex">\n  <link rel="icon"'));
}
for (const page of SQL_PAGES) {
  const folder = path.join(OUT, 'projects', page.folder);
  fs.mkdirSync(folder);
  fs.copyFileSync(path.join(HERE, page.file), path.join(folder, page.file));
  fs.writeFileSync(path.join(folder, 'index.html'), sqlPage(page));
}
check();
console.log('Built upwork/site. No contact details or broken links found.');
