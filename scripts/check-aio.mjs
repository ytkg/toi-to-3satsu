import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const base = 'https://toi.3satsu.com/';
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const { books, questions } = JSON.parse(read('data/selections.json'));
const metadata = JSON.parse(read('data/book-metadata.json'));
const covers = JSON.parse(read('data/covers.json'));
const schema = (path, type) => {
  const html = read(path);
  const nodes = [...html.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)]
    .map(match => JSON.parse(match[1]));
  const matches = nodes.filter(value => value['@type'] === type);
  assert.equal(matches.length, 1, path);
  assert.equal(matches[0]['@context'], 'https://schema.org');
  return matches[0];
};

assert.equal(read('robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${base}sitemap.xml\n`);
assert.equal(schema('index.html', 'WebSite').url, base);
assert(read('index.html').includes('id="about"'));
const sitemap = read('sitemap.xml');
const about = read('about/index.html');
assert.equal(schema('about/index.html', 'AboutPage').url, base + 'about/');
assert(sitemap.includes(`<loc>${base}about/</loc>`));
assert.match(about, /<h1>このサイトについて<\/h1>/);
assert.deepEqual([...about.matchAll(/<h2>([^<]+)<\/h2>/g)].map(match => match[1]),
  ['選書について', '書誌・書影について', 'アフィリエイトについて', '姉妹サイト']);

for (const [id, book] of Object.entries(books)) {
  const path = `books/${id}/index.html`;
  const html = read(path);
  const item = schema(path, 'Book');
  assert.equal(item.url, base + `books/${id}/`);
  assert.equal(item['@id'], item.url + '#book');
  assert.equal(item.name, book.title);
  assert.equal(item.publisher.name, covers[id].publisher);
  if (metadata[id]) {
    assert.equal(item.isbn, metadata[id].isbn);
    assert.equal(item.numberOfPages, metadata[id].pages);
    assert.equal(item.datePublished, metadata[id].published);
    const source = metadata[id].source || book.url;
    assert(html.includes(`href="${source.replaceAll('&', '&amp;')}"`));
    assert(html.includes('書誌情報の出典'));
  }
  assert(sitemap.includes(`<loc>${item.url}</loc>`));
  for (const property of ['author', 'translator', 'editor', 'illustrator', 'contributor']) {
    for (const person of item[property] || []) {
      assert(person.url.startsWith(base + 'authors/'));
      assert(sitemap.includes(`<loc>${person.url}</loc>`));
      assert(html.includes(`href="../../${person.url.slice(base.length)}"`));
    }
  }
}
const proust = schema('books/e-proust/index.html', 'Book');
assert.deepEqual(proust.author.map(person => person.name), ['マルセル・プルースト']);
assert.deepEqual(proust.translator.map(person => person.name), ['角田光代', '芳川泰久']);
assert.deepEqual(schema('books/train/index.html', 'Book').editor.map(person => person.name), ['岸政彦']);
const choice = schema('books/isbn-9784788516182/index.html', 'Book');
assert.deepEqual(choice.contributor.map(person => person.name), ['内村直之', '植田一博']);
for (const [id, selected] of Object.entries(questions)) {
  const path = `questions/${id}/index.html`;
  const page = schema(path, 'CollectionPage');
  assert.equal(page.url, base + `questions/${id}/`);
  assert(sitemap.includes(`<loc>${page.url}</loc>`));
  assert.equal(page.mainEntity.numberOfItems, 3);
  assert.equal(page.mainEntity.itemListOrder, 'https://schema.org/ItemListUnordered');
  assert.deepEqual(page.mainEntity.itemListElement.map(({ item, description }) => [item['@id'], item.name, description]),
    selected.map(({ book, reason }) => [base + `books/${book}/#book`, books[book].title, reason]));
  assert(read(path).includes('href="../../#about"'));
}
console.log(`${Object.keys(books).length} Book entities and ${Object.keys(questions).length} question collections: source links, ISBN, author roles, reasons and URLs verified`);
