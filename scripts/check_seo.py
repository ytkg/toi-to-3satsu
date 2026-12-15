"""Pass the kept IDs to check(root, question_ids, book_ids); raise on indexability drift."""
from html.parser import HTMLParser
from xml.etree import ElementTree as ET

from site_seo import BASE


class Head(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.canonical = []
        self.descriptions = []
        self.noindex = False
        self.feed(path.read_text(encoding="utf-8").split("</head>", 1)[0])

    def handle_starttag(self, tag, attrs):
        attr = dict(attrs)
        if tag == "link" and attr.get("rel") == "canonical":
            self.canonical.append(attr.get("href"))
        if tag == "meta" and attr.get("name") == "description":
            self.descriptions.append(attr.get("content"))
        if tag == "meta" and attr.get("name") == "robots":
            self.noindex |= "noindex" in attr.get("content", "").lower().replace(" ", "").split(",")


def check(root, question_ids, book_ids):
    expected = {BASE: root / "index.html", f"{BASE}books/": root / "books/index.html"}
    expected.update((f"{BASE}questions/{n}/", root / "questions" / n / "index.html")
                    for n in question_ids)
    expected.update((f"{BASE}books/{key}/", root / "books" / key / "index.html")
                    for key in book_ids)
    tree = ET.parse(root / "sitemap.xml")
    locs = [element.text for element in tree.findall("{*}url/{*}loc")]
    if len(locs) != len(expected) or set(locs) != set(expected):
        raise ValueError("Sitemap contains missing, duplicate, or non-public URLs")
    descriptions = set()
    for url, path in expected.items():
        meta = Head(path)
        if meta.noindex or meta.canonical != [url] or len(meta.descriptions) != 1:
            raise ValueError(f"Bad public metadata: {path}")
        desc = meta.descriptions[0]
        if not desc or desc in descriptions:
            raise ValueError(f"Missing or duplicate description: {path}")
        descriptions.add(desc)
    all_question_pages = set((root / "questions").glob("*/index.html"))
    all_question_pages.add(root / "questions/index.html")
    for path in all_question_pages - set(expected.values()):
        if path.is_file() and not Head(path).noindex:
            raise ValueError(f"Non-public page lacks noindex: {path}")
