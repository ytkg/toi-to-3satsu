import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const authorId = name => createHash('sha256').update(name).digest('hex').slice(0, 10);
const sitemap = read('sitemap.xml');
const directory = read('authors/index.html');
const paths = [...sitemap.matchAll(/<loc>https:\/\/toi\.3satsu\.com\/authors\/([a-f0-9]{10})\/<\/loc>/g)].map(match => match[1]);
assert(paths.length > 0 && paths.length === new Set(paths).size);
for (const id of paths) {
  assert(directory.includes(`href="./${id}/"`));
  const html = read(`authors/${id}/index.html`);
  const bookIds = [...html.matchAll(/href="\.\.\/\.\.\/books\/([a-z0-9-]+)\/"/g)].map(match => match[1]).filter(key => key !== 'reading-list');
  const questions = [...html.matchAll(/href="\.\.\/\.\.\/questions\/([a-z0-9-]+)\/"/g)].map(match => match[1]);
  assert(bookIds.length > 0 && questions.length > 0);
  assert.equal(new Set(questions).size, questions.length);
  for (const book of bookIds) assert(read(`books/${book}/index.html`).includes(`href="../../authors/${id}/"`));
  for (const question of questions) assert(read(`questions/${question}/index.html`).includes('<link rel="canonical"'));
}
for (const [name, book] of [['向田邦子','a-mukoda-home'], ['向田和子','a-mukoda-home'], ['角田光代','e-proust'], ['芳川泰久','e-proust'], ['マルセル・プルースト','e-proust'], ['栩木伸明','isbn-9784480441140'], ['佐藤徹郎','isbn-9784875025924'], ['田中克佳','isbn-9784875025924'], ['向坂くじら','isbn-9784750359144'], ['柳原浩紀','isbn-9784750359144'], ['山下玲子','isbn-9784842918815'], ['有馬明恵','isbn-9784842918815'], ['神谷美恵子','isbn-9784622088387'], ['外口玉子','isbn-9784622088387'], ['エリン・M・プッシュマン','isbn-9784845923151'], ['中田勝猛','isbn-9784845923151']]) {
  const id = authorId(name);
  assert(paths.includes(id));
  assert(read(`authors/${id}/index.html`).includes(`href="../../books/${book}/"`));
}
assert(read(`authors/${authorId('角田光代')}/index.html`).includes('href="../../books/ua-happy-price/"'));
for (const [name, book] of [['ジェス・ベイカー','isbn-9784491056029'], ['ロッド・ヴィンセント','isbn-9784491056029'], ['佐藤やえ','isbn-9784491056029'], ['鈴木純','isbn-9784844137764']]) {
  const id = authorId(name);
  assert(paths.includes(id));
  assert(read(`authors/${id}/index.html`).includes(`href="../../books/${book}/"`));
}
console.log(`${paths.length} contributor pages: directory, book and question links verified`);
