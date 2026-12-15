"""Build the question archive, book index, and individual pages."""
import argparse
from html import escape
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
from site_seo import BASE, page_metadata, sitemap
from check_seo import check as check_seo
START = "<!-- questions:start -->\n"
END = "<!-- questions:end -->"


def header(root, on_books=False):
    books_current = ' aria-current="page"' if on_books else ''
    return (f'<header class="mast"><div class="wrap mast-inner">'
            f'<a class="brand" href="{root}">その問いに、<span>3</span>冊。</a>'
            f'<nav class="mast-nav" aria-label="サイト"><a href="{root}#archive">問い一覧</a>'
            f'<a href="{root}books/"{books_current}>本から探す</a></nav></div></header>')


def book_index(rows, books):
    entries = []
    for key in sorted(rows, key=lambda k: (books[k]["title"].casefold(), k)):
        book = books[key]
        entries.append(f'<li id="{book_anchor(key)}"><h2><a href="./{key}/">{escape(book["title"])}</a></h2>'
                       f'<p class="byline"><span class="book-author">{escape(book["author"])}</span> <span aria-hidden="true">／</span> {len(rows[key])}の問い</p></li>')
    metadata = page_metadata("books/", "本から問いを探す",
                             description="選書帖に登場した本の一覧。書名と著者から、その本を取り上げた問いを探せます。")
    return f'''<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
{metadata}
<link rel="stylesheet" href="../style.css">
</head>
<body>
<a class="skip" href="#main">本文へ</a>
{header("../", on_books=True)}
<main class="wrap" id="main">
<div class="hero">
<p class="issue"><span>選書帖</span></p>
<h1>本から問いを探す</h1>
<p class="intro">気になる本から、その本を選んだ問いへ。</p>
</div>
<div class="book-search" hidden>
<label for="book-search">書名・著者で探す</label>
<input type="search" id="book-search" autocomplete="off" placeholder="例：モモ、益田ミリ">
<p id="book-search-status" role="status">全{len(entries)}冊</p>
</div>
<ul class="book-index" role="list">{''.join(entries)}</ul>
</main>
<footer class="wrap footer"><a href="../">その問いに、3冊。</a></footer>
<script src="../books/search.js" defer></script>
</body>
</html>
'''


def book_anchor(key):
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", key):
        raise ValueError(f"Invalid book ID: {key}")
    return f"book-{key}"


def book_credit(book, cover):
    credit = cover.get("credit") or book["author"]
    if cover["publisher"] not in credit and not credit.endswith("新潮文庫刊）"):
        credit += " ／ " + cover["publisher"]
    return escape(credit)


def book_detail(key, book, cover, rows):
    title = escape(book["title"])
    details = f'''<div class="hero book-detail-hero">
<img class="book-detail-cover" src="../../covers/{cover["file"]}" alt="" decoding="async">
<div class="book-detail-meta">
<p class="issue"><span>本の詳細</span></p>
<h1>{title}</h1>
<p class="byline">{book_credit(book, cover)}</p>
<div class="book-links"><a class="book-link" href="{escape(book["amazon"])}">Amazonで見る</a>
<a class="book-link" href="{escape(book["url"])}">書誌・書影の出典</a></div>
</div>
</div>
<section aria-labelledby="related-questions">
<div class="section-heading"><h2 id="related-questions">この本を選んだ問い</h2></div>
<ul class="related-questions">{"".join(f'<li><a href="../../{href}">{label}</a></li>' for href, label in rows)}</ul>
</section>'''
    metadata = page_metadata(f"books/{key}/", book["title"],
                             description=f'{book["author"]}『{book["title"]}』の書影・書誌と、この本を選んだ{len(rows)}の問い。')
    nav = f'<a href="../#{book_anchor(key)}">本の一覧へ戻る</a>'
    return nested_page(metadata, details, nav, "book-detail")


def post(metadata, content, return_to="#archive"):
    return nested_page(metadata, content, f'<a href="../../{return_to}">問い一覧へ戻る</a>', "question-post")


def nested_page(metadata, content, nav, kind):
    return f'''<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
{metadata}
<link rel="stylesheet" href="../../style.css">
</head>
<body class="{kind}">
<a class="skip" href="#main">本文へ</a>
{header("../../")}
<main class="wrap" id="main">
{content}
<nav class="post-links" aria-label="一覧へ戻る">{nav}</nav>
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
    if len(ids) != len(set(ids)) or not all(re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", n) for n in ids):
        raise ValueError("Invalid or repeated question IDs")
    if not picks or not set(picks) <= set(ids):
        raise ValueError("Missing selections or unknown question IDs")
    if len({g["id"] for g in groups}) != len(groups):
        raise ValueError("Duplicate theme ID")
    archives, pages, rows = [], {}, {}
    kept = [n for n in ids if n in picks]
    for group in groups:
        slug, title = group["id"], escape(group["title"])
        qs = group["questions"]
        if not re.fullmatch(r"[a-z]+", slug) or not qs:
            raise ValueError(f"Invalid group: {slug}")
        links = []
        for q in qs:
            n = q["id"]
            href = f"questions/{n}/"
            if n not in picks:
                pages[f"{href}index.html"] = post(
                    '<title>選書を見直し中 | その問いに、3冊。</title>\n<meta name="robots" content="noindex">',
                    '<div class="hero"><h1>この問いの選書を見直し中です。</h1><p>現在とり上げている問いは、問い一覧からご覧ください。</p></div>',
                )
                continue
            label = escape(q["text"])
            selection = picks[n]
            if len(selection) != 3 or len({b["book"] for b in selection}) != 3:
                raise ValueError(f"Question {n}: expected three different books")
            items = []
            for entry in selection:
                key = entry["book"]
                book = books[key]
                rows.setdefault(key, []).append((href, label))
                url = urlsplit(book["url"])
                if url.scheme != "https" or not url.hostname:
                    raise ValueError(f"Question {n}: invalid book reference")
                if not all(v.strip() for v in (book["title"], book["author"], entry["reason"])):
                    raise ValueError(f"Question {n}: incomplete selection")
                cover = covers[entry["book"]]
                amazon = book["amazon"]
                if not re.fullmatch(r"https://www\.amazon\.co\.jp/dp/[0-9X]{10}", amazon):
                    raise ValueError(f"Question {n}: invalid non-affiliate Amazon book link")
                if len(entry["reason"]) < 65:
                    raise ValueError(f"Question {n}: explain why this book fits")
                image = f'<img class="cover" src="../../covers/{cover["file"]}" alt="" loading="lazy" decoding="async">'
                items.append(
                    '<article class="book post-book">'
                    f'{image}<div class="book-copy">'
                    f'<h3><a href="../../books/{key}/">{escape(book["title"])}</a></h3><p class="byline">{book_credit(book, cover)}</p>'
                    f'<p class="blurb">{escape(entry["reason"])}</p>'
                    f'<div class="book-links"><a class="book-link" href="{escape(amazon)}">Amazonで見る'
                    f'<span class="sr">：{escape(book["title"])}</span></a>'
                    f'<a class="book-link" href="{escape(book["url"])}">書誌・書影の出典'
                    f'<span class="sr">：{escape(book["title"])}</span></a></div></div></article>'
                )
            links.append(f'<li id="q-{n}"><a href="{href}">{label}</a></li>')
            content = f'''<article aria-labelledby="question">
<div class="hero"><div class="hero-copy">
<p class="issue"><span>{title}</span></p>
<h1 id="question">{label}</h1>
</div></div>
<section class="shelf" aria-labelledby="shelf-heading">
<div class="section-heading"><h2 id="shelf-heading">選んだ3冊</h2></div>
<div class="books">{"".join(items)}</div>
</section>
<p class="q-note">出版社などの公開情報をもとにした選書メモです。価格・在庫はリンク先でご確認ください。</p>
</article>'''
            pages[f"{href}index.html"] = post(page_metadata(href, q["text"], [books[e["book"]]["title"] for e in selection]), content, f"#q-{n}")
        if not links:
            continue
        archives.append(
            f'<details class="archive-theme" id="{slug}">'
            f'<summary>{title}<span>{len(links)}件</span></summary><ul role="list">\n'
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
    pages["books/index.html"] = book_index(rows, books)
    for key, questions in rows.items():
        pages[f"books/{key}/index.html"] = book_detail(key, books[key], covers[key], questions)
    pages["sitemap.xml"] = sitemap(kept, sorted(rows))
    return '<div class="q-archive">\n' + "\n".join(archives) + '\n</div>\n', pages, kept, sorted(rows)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    groups = json.loads((ROOT / "data/questions.json").read_text())
    catalog = json.loads((ROOT / "data/selections.json").read_text())
    covers = json.loads((ROOT / "data/covers.json").read_text())
    archive, pages, kept, book_ids = render(groups, catalog, covers)
    home = (ROOT / "index.html").read_text()
    head_start, head_end = "<!-- seo:start -->\n", "<!-- seo:end -->"
    head, rest = home.split(head_start)
    _, tail = rest.split(head_end)
    home = head + head_start + page_metadata() + "\n" + head_end + tail
    home, count = re.subn(r'<header class="mast">.*?</header>', lambda _: header("./"), home, count=1)
    if not count:
        raise ValueError("Missing site header on the homepage")
    prefix, rest = home.split(START)
    _, suffix = rest.split(END)
    pages["index.html"] = prefix + START + archive + END + suffix
    out = set((ROOT / "questions").glob("*/index.html")) | set((ROOT / "books").glob("*/index.html"))
    expected = {ROOT / path for path in pages if path.count("/") == 2}
    if out - expected:
        raise SystemExit("Unexpected content files: " + ", ".join(str(p.parent) for p in sorted(out - expected)))
    for path, html in pages.items():
        output = ROOT / path
        if args.check:
            if not output.is_file() or output.read_text() != html:
                raise SystemExit(f"Regenerate {path} with python3 scripts/render_questions.py")
        else:
            output.parent.mkdir(parents=True, exist_ok=True)
            output.write_text(html)

    check_seo(ROOT, kept, book_ids)


if __name__ == "__main__":
    main()
