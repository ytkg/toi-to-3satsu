"""Render the static question index from the questions and selections JSON."""
import argparse
from html import escape
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
PAGE = ROOT / "questions/index.html"
START = "<!-- questions:start -->\n"
END = "<!-- questions:end -->"


def render(groups, catalog):
    books, picks = catalog["books"], catalog["questions"]
    ids = [q["id"] for g in groups for q in g["questions"]]
    if len(groups) != 10 or ids != [f"{i:03}" for i in range(2, 102)] or set(picks) != set(ids):
        raise ValueError("Expected all 100 question IDs, in order, with selections")
    nav, sections = [], []
    for group in groups:
        slug, title = group["id"], escape(group["title"])
        qs = group["questions"]
        if not re.fullmatch(r"[a-z]+", slug) or len(qs) != 10:
            raise ValueError(f"Invalid group: {slug}")
        nav.append(f'<li><a href="#{slug}">{title}<span>{len(qs)}</span></a></li>')
        entries = []
        for q in qs:
            n, label = q["id"], escape(q["text"])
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
                items.append(
                    f'<li><h3><a href="{escape(book["url"], quote=True)}">{escape(book["title"])}</a></h3>'
                    f'<p class="q-author">{escape(book["author"])}</p><p>{escape(entry["reason"])}</p></li>'
                )
            entries.append(
                f'<li id="q-{n}"><details><summary><span class="q-number" aria-hidden="true">{n}</span>'
                f'<span>{label}</span><span class="q-count">3冊</span></summary>'
                f'<ul class="q-picks" role="list">{"".join(items)}</ul></details></li>'
            )
        sections.append(
            f'<section class="q-group" id="{slug}" aria-labelledby="{slug}-title"><h2 id="{slug}-title">{title}</h2>'
            f'<ol class="q-list" role="list" start="{int(qs[0]["id"])}">\n'
            + "\n".join(entries)
            + '\n</ol><a class="q-back" href="#themes">テーマ一覧に戻る ↑</a></section>'
        )
    return (
        '<nav class="q-themes" id="themes" aria-label="問いのテーマ"><h2>テーマから読む</h2><ul role="list">\n'
        + "\n".join(nav)
        + '\n</ul></nav>\n<div class="q-groups">\n'
        + "\n".join(sections)
        + '\n</div>\n'
    )


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    groups = json.loads((ROOT / "data/questions.json").read_text())
    catalog = json.loads((ROOT / "data/selections.json").read_text())
    current = PAGE.read_text()
    prefix, rest = current.split(START)
    _, suffix = rest.split(END)
    result = prefix + START + render(groups, catalog) + END + suffix
    if args.check:
        if current != result:
            raise SystemExit("Run python3 scripts/render_questions.py")
    else:
        PAGE.write_text(result)


if __name__ == "__main__":
    main()
