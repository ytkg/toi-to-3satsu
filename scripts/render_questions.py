"""Build the blog's home archive, question posts, and old index redirect."""
import argparse
from html import escape
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
BASE = "https://ytkg.github.io/toi-to-3satsu/"
START = "<!-- questions:start -->\n"
END = "<!-- questions:end -->"


def post(title, url, content):
    return f'''<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} | その問いに、3冊。</title>
<meta name="description" content="{title} という問いから考える3冊。">
<link rel="canonical" href="{BASE}{url}">
<link rel="stylesheet" href="../../style.css">
</head>
<body class="question-post">
<a class="skip" href="#main">本文へ</a>
<header class="mast"><div class="wrap mast-inner"><a class="brand" href="../../">その問いに、<span>3</span>冊。</a><a href="../../#archive">問い一覧</a></div></header>
<main class="wrap" id="main">
{content}
<nav class="post-links" aria-label="問いの移動"><a href="../../#archive">問い一覧へ戻る</a></nav>
</main>
<footer class="wrap footer"><a href="../../">その問いに、3冊。</a></footer>
</body>
</html>
'''


def render(groups, catalog, covers):
    books, picks = catalog["books"], catalog["questions"]
    for key, cover in covers.items():
        filename = cover["file"]
        if key not in books or not re.fullmatch(r"\d{13}\.(?:jpg|png|webp)", filename) or not (ROOT / "covers" / filename).is_file():
            raise ValueError(f"Missing or invalid cover for book {key}")
    ids = [q["id"] for g in groups for q in g["questions"]]
    if len(groups) != 10 or ids != [f"{i:03}" for i in range(1, 102)] or set(picks) != set(ids):
        raise ValueError("Expected all 101 question IDs with selections")
    if len({g["id"] for g in groups}) != len(groups):
        raise ValueError("Duplicate theme ID")
    archives, pages = [], {}
    for group in groups:
        slug, title = group["id"], escape(group["title"])
        qs = group["questions"]
        if not re.fullmatch(r"[a-z]+", slug) or not qs:
            raise ValueError(f"Invalid group: {slug}")
        links = []
        for q in qs:
            n, label = q["id"], escape(q["text"], quote=True)
            selection = picks[n]
            if len(selection) != 3 or len({b["book"] for b in selection}) != 3:
                raise ValueError(f"Question {n}: expected three different books")
            items = []
            for entry in selection:
                book = books[entry["book"]]
                url = urlsplit(book["url"])
                if url.scheme != "https" or not url.hostname:
                    raise ValueError(f"Question {n}: invalid book reference")
                if not all(v.strip() for v in (book["title"], book["author"], entry["reason"])):
                    raise ValueError(f"Question {n}: incomplete selection")
                cover = covers.get(entry["book"])
                if cover:
                    image = f'<img class="cover" src="../../covers/{cover["file"]}" alt="" loading="lazy" decoding="async">'
                    credit = cover.get("credit") or book["author"]
                    if cover["publisher"] not in credit and not credit.endswith("新潮文庫刊）"):
                        credit += " ／ " + cover["publisher"]
                    credit = escape(credit)
                else:
                    image = '<span class="cover cover-missing" aria-hidden="true">書影未掲載</span>'
                    credit = escape(book["author"])
                items.append(
                    '<article class="book post-book">'
                    f'{image}<div class="book-copy">'
                    f'<h3>{escape(book["title"])}</h3><p class="byline">{credit}</p>'
                    f'<p class="blurb">{escape(entry["reason"])}</p>'
                    f'<a class="book-link" href="{escape(book["url"], quote=True)}">書誌情報を見る'
                    f'<span class="sr">：{escape(book["title"])}</span></a></div></article>'
                )
            href = f"questions/{n}/"
            links.append(f'<li><a href="{href}"><span class="q-number" aria-hidden="true">{n}</span><span>{label}</span></a></li>')
            content = f'''<article aria-labelledby="question">
<div class="hero"><div class="hero-copy">
<p class="issue"><span>問い {n}</span><span>{title}</span></p>
<h1 id="question">{label}</h1>
</div></div>
<section class="shelf" aria-labelledby="shelf-heading">
<div class="section-heading"><h2 id="shelf-heading">選んだ3冊</h2></div>
<div class="books">{"".join(items)}</div>
</section>
<p class="q-note">出版社などの公開情報をもとにした選書メモです。読了レビューやランキングではありません。</p>
</article>'''
            pages[f"{href}index.html"] = post(label, href, content)
        archives.append(
            f'<details class="archive-theme" id="{slug}">'
            f'<summary>{title}<span>{len(qs)}件</span></summary><ul role="list">\n'
            + "\n".join(links)
            + '\n</ul></details>'
        )
    pages["questions/index.html"] = f'''<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>問い一覧を移動しました | その問いに、3冊。</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="{BASE}">
<script>
const oldQuestion = location.hash.match(/^#q-(00[1-9]|0[1-9][0-9]|10[01])$/);
location.replace(oldQuestion ? './' + oldQuestion[1] + '/' : '../#archive');
</script>
<noscript><meta http-equiv="refresh" content="0;url=../#archive"></noscript>
</head>
<body><p><a href="../#archive">トップページの問い一覧へ</a></p></body>
</html>
'''
    return '<div class="q-archive">\n' + "\n".join(archives) + '\n</div>\n', pages


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    groups = json.loads((ROOT / "data/questions.json").read_text())
    catalog = json.loads((ROOT / "data/selections.json").read_text())
    covers = json.loads((ROOT / "data/covers.json").read_text())
    archive, pages = render(groups, catalog, covers)
    home = (ROOT / "index.html").read_text()
    prefix, rest = home.split(START)
    _, suffix = rest.split(END)
    pages["index.html"] = prefix + START + archive + END + suffix
    out = set((ROOT / "questions").glob("*/index.html"))
    expected = {ROOT / path for path in pages if path.count("/") == 2}
    if out - expected:
        raise SystemExit("Unexpected article files: " + ", ".join(str(p.parent) for p in sorted(out - expected)))
    for path, html in pages.items():
        output = ROOT / path
        if args.check:
            if not output.is_file() or output.read_text() != html:
                raise SystemExit(f"Regenerate {path} with python3 scripts/render_questions.py")
        else:
            output.parent.mkdir(parents=True, exist_ok=True)
            output.write_text(html)


if __name__ == "__main__":
    main()
