"""Builds the "upwork" folder: a copy of the portfolio that is safe to link from Upwork.

Upwork doesn't allow linked sites to show an email address, phone number or other
contact details. The copy keeps the design, projects, experience and certificates,
and swaps every way to get in touch for a link to the Upwork profile.

Run it again after changing the main site:

    pip install pygments
    python3 upwork-files/make.py
"""
import html
import re
import shutil
import sys
import zipfile
from pathlib import Path

from pygments import highlight
from pygments.formatters import HtmlFormatter
from pygments.lexers import TransactSqlLexer

ROOT = Path(__file__).resolve().parent.parent
FILES = ROOT / "upwork-files"
OUT = ROOT / "upwork"
PROFILE = "https://www.upwork.com/freelancers/~018b188acdb6fbc6d2"
MESSAGE = f'href="{PROFILE}" target="_blank" rel="noopener">Message me on Upwork</a>'

# Nothing in the copy may contain these
BANNED = re.compile(
    rb"benjaminmbithi|mailto:|tel:|718 ?404|linkedin|formspree|github\.com/BEN-JAH"
    rb"|benjaminmusyoki-github-io|Musyoki-Resume|<form",
    re.I,
)

SQL_PAGES = [
    ("covid-19-sql", "covid-19-analysis.sql", "COVID-19 analysis",
     "Cases, deaths and vaccinations compared with population, country by country.",
     "SQL Server, joins, window functions, CTEs, temp tables, views"),
    ("nashville-housing-sql", "nashville-housing-cleaning.sql", "Nashville housing cleaning",
     "Raw property sales records, cleaned step by step.",
     "SQL Server, data cleaning, self joins, string functions, duplicate checks"),
]


def swap(text, old, new, count=1):
    """Replace old with new, and stop if the main site no longer has it."""
    if text.count(old) != count:
        sys.exit(f"Expected {count} of this in the main site, found {text.count(old)}:\n{old}")
    return text.replace(old, new)


def cut(text, pattern, new=""):
    text, found = re.subn(pattern, lambda _: new, text, flags=re.S)
    if found != 1:
        sys.exit(f"Expected one match in the main site, found {found}:\n{pattern}")
    return text


def home():
    page = (ROOT / "index.html").read_text(encoding="utf-8")
    page = cut(page, r'  <link rel="canonical"[^\n]*\n', '  <meta name="robots" content="noindex">\n')
    page = cut(page, r'  <meta property="og:url"[^\n]*\n')
    page = cut(page, r'  <meta property="og:image"[^\n]*\n')
    page = swap(page, "Projects, experience and contact details. Based", "Projects, experience and certificates. Based")
    page = swap(page, '<a href="#contact">Contact</a>', '<a href="#contact">Hire me</a>')
    page = cut(page, r'<a class="resume" href="Benjamin.*?</a>', f'<a class="resume" {MESSAGE}')
    page = cut(page, r'<a class="btn ghost" href="Benjamin.*?</a>', f'<a class="btn ghost" {MESSAGE}')
    page = cut(page, r'<a class="btn" href="[^"]*covid-19-analysis\.sql">',
               '<a class="btn" href="projects/covid-19-sql/index.html">')
    page = cut(page, r'<a class="btn" href="[^"]*nashville-housing-cleaning\.sql">',
               '<a class="btn" href="projects/nashville-housing-sql/index.html">')
    page = cut(page, r'<a class="btn" href="[^"]*customer-and-sales-report">.*?</a>',
               '<a class="btn" href="img/customer-and-sales-report.webp" target="_blank" rel="noopener">See the full-size report</a>')
    page = cut(page, r'      <p class="more">.*?</p>\n')
    page = cut(page, r'<div class="wrap contact-grid">.*?</form>\s*</div>', f'''<div class="wrap">
      <h2 class="big" id="contact-h">Let’s talk data</h2>
      <p class="lead">Tell me about your project, or send me a sample of your data. I’m based in Nairobi and fully open to remote work.</p>
      <p><a class="btn hot" {MESSAGE}</p>
    </div>''')
    page = cut(page, r'<p><a href="Benjamin[^\n]*</p>', f"<p><a {MESSAGE}</p>")
    return page


def project_page(page):
    page = swap(page, '  <link rel="icon"', '  <meta name="robots" content="noindex">\n  <link rel="icon"')
    page = cut(page, r'    <p><a href="\.\./\.\./index\.html#contact">.*?</p>\n')
    return cut(page, r'<p><a href="https://github\.com/BEN-JAH">.*?</p>', f"<p><a {MESSAGE}</p>")


def sql_page(name, title, lead, tools):
    code = highlight((FILES / name).read_text(encoding="utf-8"), TransactSqlLexer(), HtmlFormatter(nowrap=True))
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{html.escape(title)} | Benjamin Musyoki</title>
  <meta name="description" content="{html.escape(lead)}">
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
  <nav aria-label="Main"><a class="resume" href="../../index.html#sql">All projects</a></nav>
</header>
<main id="main" class="wrap">
  <h1>{html.escape(title)}</h1>
  <p class="lead">{html.escape(lead)}</p>
  <p class="tools">{html.escape(tools)}</p>
  <p class="files"><a class="btn hot" href="{name}" download>Download the SQL</a></p>
<h2>The full script</h2>
<pre tabindex="0"><code>{code.strip()}</code></pre>
</main>
<footer>
  <div class="wrap">
    <p>© 2026 Benjamin Musyoki</p>
    <p><a {MESSAGE}</p>
  </div>
</footer>
</body>
</html>
'''


def check():
    """Look for contact details and broken links in everything that was written."""
    problems = []
    for path in sorted(p for p in OUT.rglob("*") if p.is_file()):
        parts = [(path.name, path.read_bytes())]
        if path.suffix == ".zip":
            with zipfile.ZipFile(path) as z:
                parts = [(n, z.read(n)) for n in z.namelist()]
        for name, data in parts:
            if found := BANNED.search(data):
                problems.append(f"{path.relative_to(ROOT)} ({name}): {found[0].decode()}")
        if path.suffix == ".html":
            for link in re.findall(r'(?:href|src)="([^"#:]+)(?:#[^"]*)?"', path.read_text(encoding="utf-8")):
                target = (path.parent / link).resolve()
                if not target.is_file() or OUT not in target.parents:
                    problems.append(f"{path.relative_to(ROOT)}: broken link {link}")
    if problems:
        sys.exit("Not safe to publish:\n" + "\n".join(problems))


def main():
    shutil.rmtree(OUT, ignore_errors=True)
    OUT.mkdir()
    for folder in ("img", "fonts", "vendor", "certificates", "projects"):
        shutil.copytree(ROOT / folder, OUT / folder, ignore=shutil.ignore_patterns("__pycache__", "share.png"))
    (OUT / "projects" / "README.md").unlink()
    for name in ("style.css", "motion.js"):
        shutil.copy(ROOT / name, OUT / name)
    shutil.copy(FILES / "customer-and-sales-report.webp", OUT / "img")
    (OUT / "index.html").write_text(home(), encoding="utf-8")
    for path in OUT.glob("projects/*/index.html"):
        path.write_text(project_page(path.read_text(encoding="utf-8")), encoding="utf-8")
    for folder, name, title, lead, tools in SQL_PAGES:
        target = OUT / "projects" / folder
        target.mkdir()
        shutil.copy(FILES / name, target)
        (target / "index.html").write_text(sql_page(name, title, lead, tools), encoding="utf-8")
    check()
    print("Built the upwork folder. No contact details or broken links found.")


if __name__ == "__main__":
    main()
