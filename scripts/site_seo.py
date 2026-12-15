"""Canonical URLs and metadata for publicly listed reading lists."""
from html import escape
from xml.sax.saxutils import escape as xml_escape

BASE = "https://ytkg.github.io/toi-to-3satsu/"
SITE_NAME = "その問いに、3冊。"
HOME_DESCRIPTION = "ふと立ち止まった問いに、角度の違う本を3冊。暮らしや仕事、人との関係など、気になる問いから本を探す選書帖です。"


def page_metadata(path="", question="", books=(), *, description=None):
    """Accept plain text, not pre-escaped values. No cover is used for sharing."""
    url = BASE + path
    title = f"{question} | {SITE_NAME}" if question else SITE_NAME
    description = description or (
        f"「{question}」を違う角度から考える選書。　"
        + "、".join(f"『{name}』" for name in books)
        if question else HOME_DESCRIPTION
    )
    t, d, u = map(escape, (title, description, url))
    return "\n".join((
        f"<title>{t}</title>",
        f'<meta name="description" content="{d}">',
        f'<link rel="canonical" href="{u}">',
        f'<meta property="og:title" content="{t}">',
        f'<meta property="og:description" content="{d}">',
        f'<meta property="og:url" content="{u}">',
        '<meta property="og:type" content="website">',
    ))


def sitemap(question_ids, book_ids):
    urls = [BASE, f"{BASE}books/"] + [f"{BASE}questions/{n}/" for n in question_ids]
    urls += [f"{BASE}books/{key}/" for key in book_ids]
    entries = "\n".join(f"  <url><loc>{xml_escape(url)}</loc></url>" for url in urls)
    return ('<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
            f"{entries}\n</urlset>\n")
