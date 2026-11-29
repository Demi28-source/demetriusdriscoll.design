#!/usr/bin/env python3
"""Build the Tips & Tricks pages for demetriusdriscoll.design.

Inputs (edit these):
  tips/tips.json            categories + one entry per tip (title, category, date, summary, series, images)
  tips/_src/<slug>.html     the write-up for each tip; {{slide:N}} places image N
  tips/images/<slug>/       web-size slide images

Outputs (generated, don't edit by hand):
  tips/index.html           the category-filterable list
  tips/<slug>/index.html    one page per tip

Run from the site root:  python3 _tools/build_tips.py
Uses only the Python standard library.
"""
import html, json, re, sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TIPS = ROOT / "tips"
SITE = "https://demetriusdriscoll.design"

HEAD = """<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>{title}</title>
  <meta name="description" content="{desc}"/>
  <link rel="canonical" href="{url}"/>
  <meta property="og:type" content="{og_type}"/>
  <meta property="og:title" content="{title}"/>
  <meta property="og:description" content="{desc}"/>
  <meta property="og:url" content="{url}"/>
  <meta property="og:image" content="{image}"/>
  <meta name="twitter:card" content="summary_large_image"/>
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-ZGTQLHJXXR"></script>
  <script>window.dataLayer=window.dataLayer||[];function gtag(){{dataLayer.push(arguments);}}gtag('js',new Date());gtag('config','G-ZGTQLHJXXR');</script>
  <link rel="icon" type="image/png" sizes="512x512" href="/Images/favicon-512.png"/>
  <link rel="icon" type="image/png" sizes="32x32" href="/Images/favicon-32.png"/>
  <link rel="apple-touch-icon" sizes="180x180" href="/Images/favicon-180.png"/>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link href="https://fonts.googleapis.com/css2?family=Archivo:ital,wght@0,300;0,400;0,500;0,600;0,700;1,300;1,400&family=Syne:wght@400;500;600;700&display=swap" rel="stylesheet"/>
  <link rel="stylesheet" href="/tips/tips.css"/>
</head>
<body>
<nav>
  <a href="/" class="nav-logo">Demetrius Driscoll</a>
  <ul class="nav-links">
    <li><a href="/#work">Work</a></li>
    <li><a href="/tips/" aria-current="page">Tips</a></li>
    <li><a href="/#merch">Merch</a></li>
    <li><a href="/#resources">Free Resources</a></li>
    <li><a href="/#about">About</a></li>
  </ul>
</nav>
<main class="wrap">
"""

FOOT = """</main>
<footer>
  <a href="mailto:demi@demetriusdriscoll.design">demi@demetriusdriscoll.design</a>
  <ul>
    <li><a href="https://instagram.com/demetriusdriscolldesign" target="_blank" rel="noopener">Instagram</a></li>
    <li><a href="https://www.facebook.com/share/1DjJkrKQrR/" target="_blank" rel="noopener">Facebook</a></li>
    <li><a href="https://bsky.app/profile/demetriusdriscoll.bsky.social" target="_blank" rel="noopener">Bluesky</a></li>
  </ul>
  <span>&copy; {year} Demetrius Driscoll</span>
</footer>
{script}
</body>
</html>
"""

FILTER_JS = """<script>
(function () {
  var buttons = document.querySelectorAll('.filter');
  var cards = document.querySelectorAll('.card');
  var empty = document.querySelector('.empty');
  function show(cat) {
    var n = 0;
    cards.forEach(function (c) {
      var on = cat === 'all' || c.dataset.cat === cat;
      c.hidden = !on; if (on) n++;
    });
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.cat === cat ? 'true' : 'false'); });
    if (empty) empty.hidden = n > 0;
  }
  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      var cat = b.dataset.cat;
      history.replaceState(null, '', cat === 'all' ? location.pathname : '#' + cat);
      show(cat);
    });
  });
  var start = decodeURIComponent(location.hash.slice(1));
  show(document.querySelector('.filter[data-cat="' + start + '"]') ? start : 'all');
})();
</script>"""


def slugify(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def nice_date(iso):
    d = date.fromisoformat(iso)
    return f"{d.strftime('%B')} {d.day}, {d.year}"


def esc(s):
    return html.escape(s, quote=True)


def img_url(tip, i=0):
    return f"/tips/images/{tip['slug']}/{tip['images'][i]['src']}"


def load():
    data = json.loads((TIPS / "tips.json").read_text(encoding="utf-8"))
    cats = data["categories"]
    tips = sorted(data["tips"], key=lambda t: t["date"], reverse=True)
    problems = []
    seen = set()
    for t in tips:
        if t["slug"] in seen:
            problems.append(f"duplicate slug {t['slug']}")
        seen.add(t["slug"])
        if t["category"] not in cats:
            problems.append(f"{t['slug']}: category '{t['category']}' is not in the categories list")
        if not (TIPS / "_src" / f"{t['slug']}.html").exists():
            problems.append(f"{t['slug']}: missing tips/_src/{t['slug']}.html")
        for im in t["images"]:
            if not (TIPS / "images" / t["slug"] / im["src"]).exists():
                problems.append(f"{t['slug']}: missing image {im['src']}")
            if not im.get("alt"):
                problems.append(f"{t['slug']}: image {im['src']} has no alt text")
    if problems:
        sys.exit("Fix these first:\n  " + "\n  ".join(problems))
    return cats, tips


def build_index(cats, tips):
    counts = {c: sum(t["category"] == c for t in tips) for c in cats}
    buttons = [f'<button class="filter" data-cat="all" aria-pressed="true">All<span>{len(tips)}</span></button>']
    for c in cats:
        if counts[c]:
            buttons.append(f'<button class="filter" data-cat="{slugify(c)}" aria-pressed="false">{esc(c)}<span>{counts[c]}</span></button>')
    cards = []
    for t in tips:
        cards.append(f"""  <a class="card" href="/tips/{t['slug']}/" data-cat="{slugify(t['category'])}">
    <div class="card-img"><img src="{img_url(t)}" alt="" loading="lazy" width="1600" height="1600"></div>
    <p class="eyebrow">{esc(t['category'])}</p>
    <h2 class="card-title">{esc(t['title'])}</h2>
    <p class="card-sum">{esc(t['summary'])}</p>
  </a>""")
    desc = "Practical design tips from Demetrius Driscoll: typography, layout, InDesign, print production and color."
    out = HEAD.format(title="Tips &amp; Tricks — Demetrius Driscoll", desc=desc, url=f"{SITE}/tips/",
                      og_type="website", image=f"{SITE}/Images/og-image.png")
    out += f"""<header class="tips-head">
  <p class="eyebrow">Design notes</p>
  <h1 class="tips-title">Tips &amp; <em>Tricks</em></h1>
  <p class="tips-intro">Small, practical things that make print and digital design read better. Pick a topic, or browse them all.</p>
</header>
<div class="filters" role="group" aria-label="Filter by category">
  {chr(10).join('  ' + b for b in buttons).strip()}
</div>
<section class="grid">
{chr(10).join(cards)}
</section>
<p class="empty" hidden>No tips in this category yet.</p>
"""
    out += FOOT.format(year=date.today().year, script=FILTER_JS)
    (TIPS / "index.html").write_text(out, encoding="utf-8")


def figure(tip, n):
    im = tip["images"][n - 1]
    return (f'<figure><img src="/tips/images/{tip["slug"]}/{im["src"]}" alt="{esc(im["alt"])}" '
            f'loading="lazy" width="1600" height="1600"></figure>')


def build_tip(tip, tips):
    body = (TIPS / "_src" / f"{tip['slug']}.html").read_text(encoding="utf-8")
    body = re.sub(r"\{\{slide:(\d+)\}\}", lambda m: figure(tip, int(m.group(1))), body)

    series_html = ""
    s = tip.get("series")
    if s:
        parts = sorted([t for t in tips if t.get("series", {}).get("name") == s["name"]],
                       key=lambda t: t["series"]["part"])
        cur = ' aria-current="page"'
        items = "".join(
            f'<li{cur if t is tip else ""}><a href="/tips/{t["slug"]}/">'
            f'Part {t["series"]["part"]}: {esc(t["title"])}</a></li>' for t in parts)
        series_html = (f'<aside class="series"><p class="eyebrow">{esc(s["name"])} series · part {s["part"]} of {len(parts)}</p>'
                       f'<ol>{items}</ol></aside>')

    # newer / older across all tips
    i = tips.index(tip)
    newer = tips[i - 1] if i > 0 else None
    older = tips[i + 1] if i + 1 < len(tips) else None
    pager = '<nav class="pager" aria-label="More tips">'
    if older:
        pager += f'<a href="/tips/{older["slug"]}/"><span class="meta">← Previous tip</span><span class="card-title">{esc(older["title"])}</span></a>'
    if newer:
        pager += f'<a href="/tips/{newer["slug"]}/"><span class="meta">Next tip →</span><span class="card-title">{esc(newer["title"])}</span></a>'
    pager += "</nav>"

    cat = tip["category"]
    out = HEAD.format(title=f"{esc(tip['title'])} — Tips &amp; Tricks", desc=esc(tip["summary"]),
                      url=f"{SITE}/tips/{tip['slug']}/", og_type="article", image=SITE + img_url(tip))
    out += f"""<a class="crumb" href="/tips/">← All tips</a>
<header class="tip-head">
  <p class="eyebrow">{esc(cat)}</p>
  <h1 class="tip-title">{esc(tip['title'])}</h1>
  <p class="meta"><time datetime="{tip['date']}">{nice_date(tip['date'])}</time> · <a href="/tips/#{slugify(cat)}">More {esc(cat.lower())} tips</a></p>
</header>
{series_html}
<article class="tip-body">
{body}
</article>
{pager}
"""
    out += FOOT.format(year=date.today().year, script="")
    d = TIPS / tip["slug"]
    d.mkdir(exist_ok=True)
    (d / "index.html").write_text(out, encoding="utf-8")


def main():
    cats, tips = load()
    build_index(cats, tips)
    for t in tips:
        build_tip(t, tips)
    print(f"Built tips/index.html and {len(tips)} tip page(s).")


if __name__ == "__main__":
    main()
