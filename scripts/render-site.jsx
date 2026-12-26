import React from 'react';
import { createHash } from 'node:crypto';
import { Input, Button } from '@headlessui/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const revisions = new Map();
function versioned(src, file) {
  if (!revisions.has(file)) revisions.set(file, createHash('sha256').update(readFileSync(join(ROOT, file))).digest('hex').slice(0, 12));
  return `${src}?v=${revisions.get(file)}`;
}
const BASE = 'https://3satsu.com/';
const NAME = 'その問いに、3冊。';
const AMAZON_ASSOCIATE_TAG = 'ytkg04-22';
const amazonUrl = book => `${book.amazon}?tag=${AMAZON_ASSOCIATE_TAG}`;
const AMAZON_DISCLOSURE = `Amazonのアソシエイトとして、「${NAME}」は適格販売により収入を得ています。`;
const HOME = 'ふと立ち止まった問いに、角度の違う本を3冊。暮らしや仕事、人との関係など、気になる問いから本を探す選書帖です。';
const read = path => JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
const groups = read('data/questions.json');
const { books, questions: selections } = read('data/selections.json');
const covers = read('data/covers.json');
const bibliography = read('data/book-metadata.json');
const tags = read('data/tags.json');
const thumb = key => covers[key].file?.replace(/\.[^.]+$/, '.jpg') ?? null;
const sampleCover = id => selections[id].map(({ book }) => thumb(book))
  .find(file => file && existsSync(join(ROOT, 'covers', 'editorial', file)));
const validGoogleCover = ({ image, url }) =>
  /^https:\/\/books\.google\.com\/books\/content\?id=[\w-]+&printsec=frontcover&img=1&zoom=5$/.test(image) &&
  /^https:\/\/books\.google\.com\/books\?id=[\w-]+&source=gbs_ViewAPI$/.test(url);
function GoogleCover({ id, className }) {
  const { image, url } = covers[id].googleBooks;
  return <a className={className + ' google-cover'} href={url} target="_blank" rel="noopener">
    <img src={image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
    <span>Google Books<span className="sr">で『{books[id].title}』を見る（別タブで開く）</span></span>
  </a>;
}
function IndexCover({ cover, root }) {
  return cover ? <img className="book-index-cover" src={root + 'covers/thumbs/' + cover}
    alt="" width="36" height="52" loading="lazy" decoding="async" />
    : <span className="book-index-cover" aria-hidden="true" />;
}
const archive = groups.map(group => ({ ...group, live: group.questions.filter(q => Object.hasOwn(selections, q.id)) }));
const all = groups.flatMap(group => group.questions);
const rows = new Map();
const sitePaths = [];
const pages = new Map();
const ids = new Set(all.map(q => q.id));
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const safeAmazon = /^https:\/\/www\.amazon\.co\.jp\/dp\/[0-9X]{10}$/;
const fail = message => { throw new Error(message); };

if (!Object.keys(selections).length || ids.size !== all.length ||
    [...ids].some(id => !slug.test(id)) || Object.keys(selections).some(id => !ids.has(id))) {
  fail('Invalid, duplicate or missing question IDs');
}
if (new Set(groups.map(g => g.id)).size !== groups.length || groups.some(g => !slug.test(g.id))) {
  fail('Invalid or duplicate theme ID');
}
for (const question of all) {
  const selection = selections[question.id];
  if (!selection) continue;
  if (selection.length !== 3 || new Set(selection.map(entry => entry.book)).size !== 3) {
    fail(`Question ${question.id} must have three different books`);
  }
  for (const { book: key, reason } of selection) {
    const book = books[key], cover = covers[key];
    if (!slug.test(key) || !book?.title?.trim() || !book.author?.trim() ||
        !safeAmazon.test(book.amazon) || new URL(book.url).protocol !== 'https:' ||
        !cover?.publisher || (cover.googleBooks ? !validGoogleCover(cover.googleBooks) || Boolean(cover.file)
          : !/^\d{13}\.(jpg|png|webp)$/.test(cover.file) ||
            !existsSync(join(ROOT, 'covers', cover.file)) ||
            !existsSync(join(ROOT, 'covers', 'thumbs', thumb(key)))) || (reason?.trim().length ?? 0) < 50) {
      fail(`Incomplete selection or invalid book data: ${question.id} / ${key}`);
    }
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(question);
  }
}

for (const id of Object.keys(books)) {
  if ((rows.get(id)?.length ?? 0) < 3) fail(`Book ${id} must appear in at least three published questions`);
}

for (const [id, meta] of Object.entries(bibliography)) {
  const cover = covers[id];
  if (cover.rights_url === 'https://www.hanmoto.com/use_bibliographic_information') {
    if (cover.source !== 'https://www.hanmoto.com/bd/isbn/' + meta.isbn.replaceAll('-', '') || cover.source !== cover.evidence || !cover.conditions.includes('書影利用可') || !cover.conditions.includes('連絡不要') || !/^https:\/\/(img\.hanmoto\.com|cover\.openbd\.jp)\//.test(cover.image) || createHash('sha256').update(readFileSync(join(ROOT, 'covers', cover.file))).digest('hex') !== cover.sha256) fail(`Invalid Hanmoto cover evidence: ${id}`);
  }
  const isbn = meta.isbn?.replaceAll('-', '');
  const body = '978' + books[id]?.amazon.split('/').at(-1).slice(0, 9);
  const digit = (10 - [...body].reduce((sum, n, i) => sum + Number(n) * (i % 2 ? 3 : 1), 0) % 10) % 10;
  if (!books[id] || !/^978[0-9-]+$/.test(meta.isbn) || isbn !== body + digit ||
      (covers[id].file && covers[id].file.split('.')[0] !== isbn) ||
      (meta.format !== undefined && (typeof meta.format !== 'string' || !meta.format.trim())) ||
      (meta.published !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(meta.published) ||
        !Number.isFinite(Date.parse(meta.published)) ||
        new Date(meta.published).toISOString().slice(0, 10) !== meta.published)) ||
      (meta.pages !== undefined && (!Number.isInteger(meta.pages) || meta.pages < 1))) {
    fail(`Invalid edition metadata: ${id}`);
  }
}

// Split only known co-author credits; a middle dot is also part of many single names.
const coCredits = new Map([
  ['向坂くじら・柳原浩紀', ['向坂くじら', '柳原浩紀']],
  ['山下玲子・有馬明恵', ['山下玲子', '有馬明恵']],
  ['向田邦子・向田和子', ['向田邦子', '向田和子']],
  ['角田光代・芳川泰久', ['角田光代', '芳川泰久']],
  ['本田創・高山英男・吉村生・三土たつお', ['本田創', '高山英男', '吉村生', '三土たつお']],
  ['三浦篤、森村泰昌', ['三浦篤', '森村泰昌']],
  ['ジェス・ベイカー、ロッド・ヴィンセント', ['ジェス・ベイカー', 'ロッド・ヴィンセント']],
  ['角田光代・河野丈洋', ['角田光代', '河野丈洋']],
]);
const authorNames = credit => [...new Set(credit.split('／').flatMap(part => {
  const name = part.trim().replace(/\s+(著|訳|編|編著|編訳|監訳|絵|監修|構成|責任編集|解説|文・写真|写真)$/, '');
  return coCredits.get(name) || [name];
}))];
const authorId = name => createHash('sha256').update(name.normalize('NFC')).digest('hex').slice(0, 10);
const authors = new Map();
for (const id of rows.keys()) {
  for (const name of authorNames(books[id].author)) {
    if (!name) fail(`Missing contributor: ${id}`);
    const key = authorId(name);
    if (!authors.has(key)) authors.set(key, { name, books: [] });
    const author = authors.get(key);
    if (author.name !== name) fail(`Contributor ID collision: ${name}`);
    author.books.push(id);
  }
}

function checkTags(mapping, ids, type) {
  if (Object.keys(mapping).length !== ids.length) fail(`Unexpected ${type} tag records`);
  for (const id of ids) {
    const list = Object.hasOwn(mapping, id) ? mapping[id] : null;
    if (!Array.isArray(list) || !list.length || list.length > 3 || new Set(list).size !== list.length ||
        list.some(key => !Object.hasOwn(tags.labels, key))) fail(`Invalid ${type} tags for ${id}`);
  }
}
if (Object.entries(tags.labels).some(([id, label]) => !slug.test(id) || !label?.trim()) ||
    new Set(Object.values(tags.labels)).size !== Object.keys(tags.labels).length) fail('Invalid tag labels');
checkTags(tags.questions, Object.keys(selections), 'question');
checkTags(tags.books, [...rows.keys()], 'book');

function TagLinks({ list, mode }) {
  return <ul className="tag-links" aria-label="タグ" role="list">
    {list.map(id => <li key={id}><a href={`../../tags/${mode}/${id}/`}>
      <svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round">
        <path d="M2.25 2.25h5.3l6 6a1.1 1.1 0 0 1 0 1.55l-3.75 3.75a1.1 1.1 0 0 1-1.55 0l-6-6z" />
        <circle cx="5.4" cy="5.4" r=".85" />
      </svg>
      <span>{tags.labels[id]}</span>
    </a></li>)}
  </ul>;
}

const printByFeature = {'city-water':'river-walk','changing-eyes':'magnifier','so-far-so-near':'street-house'};
function Spot({ art, root = './', className = '', lazy = false }) {
  const file = `assets/${art}.png`;
  if (!existsSync(join(ROOT, file))) fail(`Missing editorial illustration: ${file}`);
  return <img className={`editorial-spot ${className}`} src={root + file}
    alt="" width={art === "river-walk" ? 540 : 360} height={art === "river-walk" ? 405 : 250} loading={lazy ? "lazy" : undefined} decoding="async" />;
}

function TagIndex({ mode }) {
  const isBooks = mode === 'books';
  const title = isBooks ? 'タグから本を探す' : 'タグから問いを探す';
  const alternate = isBooks ? 'タグから問いを探す' : 'タグから本を探す';
  const counts = new Map();
  for (const keys of Object.values(tags[mode])) {
    for (const key of keys) counts.set(key, (counts.get(key) || 0) + 1);
  }
  const labels = Object.entries(tags.labels).filter(([id]) => counts.has(id))
    .sort((a, b) => a[1].localeCompare(b[1], 'ja'));
  return <Site root="../../" style="../../style.css" activeBooks={isBooks}
    seo={{ path: `tags/${mode}/`, title, description: isBooks ? '選書帖の本を、内容に沿ったタグで探せます。' : '選書帖の問いを、カテゴリーを横断するタグで探せます。' }}>
    <div className="hero spotted-hero"><div><p className="issue"><span>タグ一覧</span></p><h1>{title}</h1></div><Spot art="paper-tags" root="../../" /></div>
    <nav className="tag-route" aria-label="タグの探し方"><a href={isBooks ? '../questions/' : '../books/'}>{alternate}</a></nav>
    <ul className="tag-directory" role="list">
      {labels.map(([id, label]) => <li key={id}>
        <a href={`./${id}/`}><span>{label}</span><span>{counts.get(id)}{isBooks ? '冊' : '問'}</span></a>
      </li>)}
    </ul>
  </Site>;
}

function TagPage({ id, mode, questions, relatedBooks }) {
  const name = tags.labels[id];
  const isBooks = mode === 'books';
  const label = isBooks ? '本' : '問い';
  const path = `tags/${mode}/${id}/`;
  const links = isBooks
    ? relatedBooks.map(k => ({ key: k, path: `books/${k}/`, title: books[k].title, author: books[k].author, cover: thumb(k) }))
    : questions.map(q => ({ key: q.id, path: `questions/${q.id}/`, title: q.text }));
  const alternate = isBooks ? 'questions' : 'books';
  const alternateCount = isBooks ? questions.length : relatedBooks.length;
  return <Site root="../../../" style="../../../style.css" activeBooks={isBooks} kind="tag-page"
    seo={{ path, title: `${name}の${label}`, description: `選書帖のタグ「${name}」にまつわる${label} ${links.length}件。` }}>
    <div className="hero spotted-hero"><div><p className="issue"><span>{label}のタグ</span></p><h1>{name}</h1></div><Spot art="paper-tags" root="../../../" /></div>
    <nav className="tag-jumps" aria-label="タグの探し方">
      <a href="../">タグ一覧へ戻る</a>
      {alternateCount > 0 && <a href={`../../${alternate}/${id}/`}>
        同じタグの{isBooks ? '問い' : '本'}を見る
      </a>}
    </nav>
    <section aria-labelledby="tag-results">
      <div className="section-heading"><h2 id="tag-results">{label} {links.length}{isBooks ? '冊' : '問'}</h2></div>
      <ul className={isBooks ? "book-index" : "tag-results"} role="list">{links.map(item => <li key={item.key}>
        {isBooks ? <a className="book-index-link" href={`../../../${item.path}`}>
          <IndexCover cover={item.cover} root="../../../" />
          <div><h3>{item.title}</h3><p className="byline">{item.author}</p></div>
        </a> : <a href={`../../../${item.path}`}>{item.title}</a>}
      </li>)}</ul>
    </section>
  </Site>;
}

function LegacyTag({ id, questions, relatedBooks }) {
  const name = tags.labels[id];
  return <Site root="../../" style="../../style.css" kind="tag-page"
    seo={{ title: `${name}の本と問い`, retired: true }}>
    <div className="hero"><p className="issue"><span>タグ</span></p><h1>{name}</h1></div>
    <nav className="tag-jumps" aria-label="タグの探し方">
      {questions.length > 0 && <a id="tag-questions" href={`../questions/${id}/`}>このタグの問いを探す</a>}
      {relatedBooks.length > 0 && <a id="tag-books" href={`../books/${id}/`}>このタグの本を探す</a>}
    </nav>
  </Site>;
}

function StructuredData({ data }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
    '@context': 'https://schema.org', ...data,
  }).replaceAll('<', '\\u003c') }} />;
}

function Seo({ path, title, description, retired = false, schema }) {
  return <>
    <title>{title ? `${title} | ${NAME}` : NAME}</title>
    {retired && <meta name="robots" content="noindex" />}
    {path !== undefined && <link rel="canonical" href={BASE + path} />}
    {!retired && <>
      <meta name="description" content={description} />
      <meta property="og:title" content={title ? `${title} | ${NAME}` : NAME} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={BASE + path} />
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content={NAME} />
      <meta property="og:image" content={versioned(BASE + 'assets/ogp.png', 'assets/ogp.png')} />
      <meta property="og:image:type" content="image/png" />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content="その問いに、3冊。 ふと立ち止まった問いに、角度の違う本を3冊。" />
      <meta name="twitter:card" content="summary_large_image" />
      {schema && <StructuredData data={schema} />}
    </>}
  </>;
}

function ArrowLabel({ children, external = false }) {
  return <span className="arrow-label">{children}<span aria-hidden="true">{external ? '\u00a0↗' : '\u00a0→'}</span></span>;
}

function HeartIcon() {
  return <svg className="heart-icon" aria-hidden="true" focusable="false" width="21" height="21" viewBox="0 0 24 24">
    <path d="M12 20.2S3 15 3 8.9a4.55 4.55 0 0 1 9-1 4.55 4.55 0 0 1 9 1c0 6.1-9 11.3-9 11.3Z" />
  </svg>;
}

function Site({ root, style, seo, scripts, activeBooks, kind, children }) {
  const active = seo.path === "books/reading-list/" ? "reading-list" :
    activeBooks || /^(?:books|tags\/books)\//.test(seo.path) ? "books" :
    /^(?:questions|tags\/questions)\//.test(seo.path) || kind === "question-post" ? "questions" :
    seo.path === "features/" ? "features" : "";
  return <html lang="ja">
    <head>
      <meta charSet="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <Seo {...seo} />
      <link rel="stylesheet" href={versioned(style, "style.css")} />
      <link rel="icon" type="image/png" sizes="64x64" href={versioned(root + 'assets/favicon.png', 'assets/favicon.png')} />
    </head>
    <body className={kind}>
      <a className="skip" href="#main">本文へ</a>
      <header className="mast"><div className="wrap mast-inner">
        <a className="brand" href={root}>その問いに、<span>3</span>冊。</a>
        <nav className="mast-nav" aria-label="サイト">
          <a href={root + 'questions/'} aria-current={active === 'questions' ? 'page' : undefined}>問いを探す</a>
          <a href={root + 'books/'} aria-current={active === 'books' ? 'page' : undefined}>本から探す</a>
          <a href={root + 'features/'} aria-current={active === 'features' ? 'page' : undefined}>特集</a>
          <a className="mast-reading" href={root + 'books/reading-list/'} aria-label="読みたい本"
            title="読みたい本" aria-current={active === 'reading-list' ? 'page' : undefined}><HeartIcon /></a>
        </nav>
      </div></header>
      <main className="wrap" id="main">{children}</main>
      <footer className="wrap footer">
        <div className="footer-grid">
          <div className="footer-site">
            <a className="footer-brand" href={root}>その問いに、<span>3</span>冊。</a>
            <p className="footer-tagline">ふと立ち止まった問いに、角度の違う本を3冊。</p>
            <a href={root + 'about/'}>このサイトについて</a>
          </div>
          <nav className="footer-sisters" aria-label="姉妹サイト">
            <p className="footer-label">姉妹サイト</p>
            <ul role="list">
              <li><a href="https://ehon.3satsu.com/">その子に、3冊。</a></li>
              <li><a href="https://nayami.3satsu.com/">その悩みに、3冊。</a></li>
            </ul>
          </nav>
        </div>
        <div className="footer-legal"><p className="affiliate-disclosure">{AMAZON_DISCLOSURE}</p></div>
      </footer>
      <script src={versioned(root + 'mast-scroll.js', 'mast-scroll.js')} defer />
      {scripts?.map(src => <script key={src} src={versioned(src, join(seo.path || "", src))} defer />)}
    </body>
  </html>;
}

function Breadcrumbs({ name, path, book = false, author = false }) {
  const parent = author ? ['著者から探す', 'authors/'] : book ? ['本から探す', 'books/'] : ['問いを探す', 'questions/'];
  const entries = [[NAME, ''], parent, [name, path]];
  const json = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: entries.map(([label, href], i) => ({
      '@type': 'ListItem', position: i + 1, name: label, item: BASE + href,
    })),
  };
  return <>
    <nav className="crumbs" aria-label="パンくずリスト">
      <a href="../../">ホーム</a>
      <span aria-hidden="true">›</span><a href="../">{parent[0]}</a>
      <span aria-hidden="true">›</span><span aria-current="page">{name}</span>
    </nav>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(json).replaceAll('<', '\\u003c') }} />
  </>;
}

function Search({ kind, label, placeholder, status, tagHref, tagLabel }) {
  const id = `${kind}-search`;
  return <><div className={id} hidden>
    {kind === 'book' ? <div className="book-search-heading">
      <label htmlFor={id}>{label}</label><a href={tagHref}>{tagLabel}</a>
    </div> : <label htmlFor={id}>{label}</label>}
    <div className="search-row">
      <Input type="search" id={id} autoComplete="off" placeholder={placeholder} />
      <Button type="button" className="search-clear" id={id + '-clear'} hidden aria-label="検索をクリア">クリア</Button>
    </div>
    <div className="search-tools">
      <p id={id + '-status'} role="status" tabIndex={kind === 'book' ? -1 : undefined}>{status}</p>
      {kind !== 'book' && <a href={tagHref}>{tagLabel}</a>}
    </div>
  </div><noscript><p className="tag-route"><a href={tagHref}>{tagLabel}</a></p></noscript></>;
}

const featureSets = [
  { id: 'city-water', title: '水のあとを歩く', text: '雨がやんだ道、地図から消えた川、橋の向こう。水そのものより、水が通ったあとの街を見に行く特集です。', ids: ['street-after-rain', 'buried-river', 'address-of-a-bridge'] },
  { id: 'changing-eyes', title: '目のつけどころ', text: '美術館の説明を読む順番と、道ばたの虫の名前。ものは同じでも、何を知っているかで風景がどこまで変わるのか考えます。', ids: ['picture-before-caption', '076', 'wild-seed-in-pot'] },
  { id: 'so-far-so-near', title: '遠くにある、近いもの', text: '車窓の町と、久しく会っていない友達。歩ける距離や会った回数だけでは測れない近さを、三つの問いから考えます。', ids: ['town-from-window', '023', 'river-without-bridge'] },
];
const questionById = new Map(archive.flatMap(group => group.live.map(q => [q.id, { ...q, theme: group.title }])));
function editorialQuestion(id) {
  const q = questionById.get(id);
  if (!q) fail(`Editorial pick must be a published question: ${id}`);
  return q;
}

const {updated: recentDate, ids: recentQuestionIds, dates: recentDates, featured} = read('data/recent-questions.json');
if (!/^\d{4}-\d{2}-\d{2}$/.test(recentDate) || !Array.isArray(recentQuestionIds) || !recentQuestionIds.length ||
    new Set(recentQuestionIds).size !== recentQuestionIds.length) fail('Invalid recent question list');
recentQuestionIds.forEach((id, index) => {
  editorialQuestion(id);
  const date = recentDates?.[id];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || (index === 0 ? date !== recentDate : date > recentDates[recentQuestionIds[index - 1]])) {
    fail(`Invalid publication date for recent question: ${id}`);
  }
});
const newQuestionIds = new Set(recentQuestionIds);
if (featured?.forQuestion !== recentQuestionIds[0] || !questionById.has(featured?.id) ||
    recentQuestionIds.slice(0, 4).includes(featured.id) || typeof featured.teaser !== 'string' || !featured.teaser.trim() ||
    selections[featured.id].some(({ book }) => !thumb(book) || !existsSync(join(ROOT, 'covers', 'editorial', thumb(book))))) {
  fail('Set a featured, fully illustrated previous question separately from the new questions on the home page');
}
const dateLabel = date => date.split('-').slice(1).map(Number).join('/');

function evenlySpaced(items, limit) {
  if (items.length <= limit) return items;
  return Array.from({length: limit}, (_, i) => items[Math.round(i * (items.length - 1) / (limit - 1))]);
}

function SampleQuestions() {
  const sampleGroups = archive.map(g => [g, g.live.filter(q => q.id !== featured.id && !newQuestionIds.has(q.id) && sampleCover(q.id))])
    .filter(([, questions]) => questions.length);
  const examples = sampleGroups.slice(0, 3).map(([, [q]]) => q).map(q => editorialQuestion(q.id));
  const sampleData = sampleGroups.map(([g, questions]) => [
    g.title, evenlySpaced(questions, 10).map(q => [q.id, q.text, sampleCover(q.id)]),
  ]);
  return <section className="examples home-discover" aria-labelledby="examples-heading">
    <h2 id="examples-heading">たとえば、こんな問い</h2>
    <ul role="list">{examples.map(q => <li key={q.id}>
      <a className="example-link" href={`questions/${q.id}/`}>
        <img className="example-cover" src={`covers/editorial/${sampleCover(q.id)}`} width="44" height="62" alt="" loading="lazy" decoding="async" />
        <span><span className="example-theme">{q.theme}</span><span className="example-title">{q.text}</span></span>
      </a>
    </li>)}</ul>
    <script type="application/json" id="home-samples" dangerouslySetInnerHTML={{__html: JSON.stringify({
      samples: sampleData, categories: archive.map(g => g.id),
    }).replaceAll('<', '\\u003c')}} />
  </section>;
}

function Home() {
  const lead = editorialQuestion(featured.id);
  const routes = [
    ['questions/', '問いを探す', '言葉・カテゴリー'],
    ['books/', '本から探す', '書名や著者から'],
    ['authors/', '著者から探す', '著者・編訳者別の本'],
    ['tags/questions/', 'タグから問いを探す', 'テーマ別の問い'],
    ['tags/books/', 'タグから本を探す', 'テーマ別の本'],
  ];
  return <Site root="./" style="style.css" seo={{ path: '', description: HOME, schema: {
      '@type': 'WebSite', url: BASE, name: NAME, description: HOME, inLanguage: 'ja',
    } }} kind="editor-home" scripts={['home.js']}>
    <div className="editor-intro">
      <p className="intro">ふと立ち止まった問いに、角度の違う本を3冊。</p>
    </div>
    <section className="editor-lead" aria-labelledby="editor-lead-title">
      <div className="lead-copy">
        <p className="issue"><span>今日の問い</span></p>
        <h1 id="editor-lead-title">{lead.text}</h1>
        <p className="lead-teaser">{featured.teaser}</p>
        <a className="lead-link" href={`questions/${lead.id}/`}><ArrowLabel>問いと3冊を読む</ArrowLabel></a>
      </div>
      <div className="lead-art">
        {selections[lead.id].map(({book}) => <a key={book} href={`books/${book}/`}>
          <img src={`covers/editorial/${thumb(book)}`} alt={books[book].title} decoding="async" />
        </a>)}
        <p className="lead-art-caption">書影を押すと本の詳細へ</p>
      </div>
    </section>
    <section className="home-new" aria-labelledby="home-new-title">
      <h2 id="home-new-title">新着の問い</h2>
      <ul role="list">{recentQuestionIds.slice(0, 4).map(editorialQuestion).map(q => <li key={q.id}>
        <a href={`questions/${q.id}/`}>
          <span className="fresh-meta"><span className="example-theme">{q.theme}</span>
            <time dateTime={recentDates[q.id]}>{dateLabel(recentDates[q.id])} 追加</time></span>
          <span className="example-title">{q.text}</span>
        </a>
      </li>)}</ul>
    </section>
    <SampleQuestions />
    <section className="home-features" aria-labelledby="home-feature-title">
      <h2 id="home-feature-title">特集</h2>
      <ul className="feature-list" role="list">{featureSets.map(f => <li className="feature-entry" key={f.id}>
        <h3><a href={`features/#${f.id}`}>{f.title}</a></h3><p>{f.text}</p>
        <Spot art={printByFeature[f.id]} className="feature-print" lazy />
      </li>)}</ul>
      <a className="feature-all" href="features/"><ArrowLabel>特集をまとめて見る</ArrowLabel></a>
    </section>
    <section className="home-browse" id="archive" aria-labelledby="find-title">
      <h2 id="find-title">探す</h2>
      <div className="home-browse-columns">
        <section className="home-find" aria-labelledby="find-index-title">
          <h3 id="find-index-title">一覧</h3>
          <ul className="find-links" role="list">{routes.map(([href, label, hint]) => <li key={href}>
            <a href={href}><strong>{label}</strong><span>{hint}</span></a>
          </li>)}</ul>
        </section>
        <section className="home-moods" aria-labelledby="home-moods-title">
          <h3 id="home-moods-title">今の気分</h3>
          <ul role="list">{[
            ['rest', '少し休みたい', '何もしない時間を考える'],
            ['observe', 'いつもの景色を見直す', '街や身近な生きもの'],
            ['creativity', '何か作りたい', '書くこと、描くこと、作ること'],
            ['decision', 'うまく決められない', '迷う時間を考える'],
            ['travel', 'どこかへ出かけたい', '旅先と、近所の寄り道'],
            ['friendship', '人との距離を考えたい', '会う頻度や、話しやすい距離'],
            ['daily-records', '今日のことを残したい', '日記と小さな記録'],
            ['food-memories', 'あの味を思い出したい', '食べものに残る記憶'],
            ['reading-again', '本を読み返したい', '前とは違うところに引っかかる'],
            ['career-choices', '働き方を見直したい', '仕事を選ぶ、続ける、変える'],
          ].map(([tag, title, hint]) => <li key={tag}>
            <a href={`tags/questions/${tag}/`}><strong>{title}</strong><span>{hint}</span></a>
          </li>)}</ul>
        </section>
      </div>
    </section>
    <section id="about" className="about" aria-labelledby="about-heading">
      <h2 id="about-heading">この本棚について</h2>
      <p>ひとつの問いに、答えはひとつじゃない。違う角度から考えられる3冊を選んだ、小さな本棚です。順位はつけません。</p>
      <p className="editor-note">出版社などの公開情報をもとに、問いごとに異なる視点で考えられる3冊を選び、選んだ理由を添えています。紹介文は読了レビューではありません。書誌情報は掲載版のISBNを確認し、不明な項目は省略します。各本の詳細から書誌情報の出典をたどれます。</p>
    </section>
  </Site>;
}

const PAGE_SIZE = 24;
const categoryPath = (id, page = 1) => `questions/categories/${id}/${page > 1 ? `page/${page}/` : ''}`;

function QuestionIndex() {
  return <Site root="../" style="../style.css" kind="archive-page" scripts={['../question-search.js']}
    seo={{ path: 'questions/', title: '問いを探す', description: '選書帖の問いを検索したり、暮らしや仕事などのカテゴリーから見つけたりできます。' }}>
    <div className="hero spotted-hero"><div><p className="issue"><span>選書帖</span></p><h1>問いを探す</h1></div><Spot art="notebook" root="../" /></div>
    <section className="blog-index" id="archive" aria-labelledby="archive-title">
      <h2 className="sr" id="archive-title">問い一覧</h2>
      <Search kind="question" label="問いの言葉で検索" placeholder="例：時間、暮らし" status={`全${questionById.size}問`}
        tagHref="../tags/questions/" tagLabel="タグから問いを探す" />
      <section id="question-results" aria-label="検索結果" hidden />
      <nav id="category-list" className="category-list" aria-label="カテゴリー">
        <ul role="list">{archive.filter(g => g.live.length).map(g => <li key={g.id}>
          <a className="category-link" id={g.id} href={`../${categoryPath(g.id)}`}>
            <span>{g.title}</span><span>{g.live.length}問</span>
          </a>
        </li>)}</ul>
      </nav>
    </section>
  </Site>;
}

function QuestionCategory({ group, page }) {
  const pageCount = Math.ceil(group.live.length / PAGE_SIZE);
  const offset = (page - 1) * PAGE_SIZE;
  const entries = group.live.slice(offset, offset + PAGE_SIZE);
  const root = page === 1 ? '../../../' : '../../../../../';
  const pageTitle = `${group.title}${page > 1 ? `（${page}ページ目）` : ''}`;
  const href = n => root + categoryPath(group.id, n);
  // Keep the pager bounded without hiding links to adjacent pages or either end.
  const numbers = [...new Set([1, page - 1, page, page + 1, pageCount])].filter(n => n > 0 && n <= pageCount).sort((a,b) => a-b);
  return <Site root={root} style={root + 'style.css'} kind="category-page"
    seo={{ path: categoryPath(group.id, page), title: pageTitle,
      description: `カテゴリー「${group.title}」の問い。全${group.live.length}問中、${offset + 1}〜${offset + entries.length}問を掲載。` }}>
    <div className="hero spotted-hero">
      <div><p className="issue"><span>カテゴリー</span></p>
      <h1>{group.title}</h1>
      <p className="intro">全{group.live.length}問のうち {offset + 1}〜{offset + entries.length}問</p></div>
      <Spot art="notebook" root={root} />
    </div>
    <ul className="category-results" role="list">{entries.map(q => <li id={'q-' + q.id} key={q.id}>
      <a href={`${root}questions/${q.id}/`}>{q.text}</a>
    </li>)}</ul>
    {pageCount > 1 && <nav className="pagination" aria-label="ページ">
      {page > 1 && <a rel="prev" href={href(page - 1)}>前へ</a>}
      {numbers.map((n, i) => <React.Fragment key={n}>
        {i > 0 && numbers[i-1] < n - 1 && <span aria-hidden="true">…</span>}
        <a href={href(n)} aria-label={`${n}ページ目`} aria-current={n === page ? 'page' : undefined}>{n}</a>
      </React.Fragment>)}
      {page < pageCount && <a rel="next" href={href(page + 1)}>次へ</a>}
    </nav>}
    <nav className="post-links" aria-label="一覧へ戻る"><a href={root + 'questions/'}>カテゴリー一覧へ戻る</a></nav>
  </Site>;
}

function Features() {
  return <Site root="../" style="../style.css" kind="feature-page" seo={{ path: 'features/', title: '特集', description: '街や自然、人との距離。選書帖の問いを、カテゴリーの枠を越えて読みつなぐ特集です。' }}>
    <div className="hero feature-intro"><p className="issue"><span>選書帖</span></p>
      <h1>特集</h1><p className="intro">テーマごとに問いを3つ。番号順に読むと、視点の違いを楽しめます。</p></div>
    <div className="feature-list">{featureSets.map((f, i) => <section className="feature-entry" key={f.id} id={f.id} aria-labelledby={`feature-${f.id}`}>
      <p className="issue"><span>特集 {String(i+1).padStart(2, '0')}</span></p>
      <h2 id={`feature-${f.id}`}>{f.title}</h2><p>{f.text}</p>
      <Spot art={printByFeature[f.id]} root="../" className="feature-print" />
      <ol className="feature-order">{f.ids.map(editorialQuestion).map(q => <li key={q.id}><a href={`../questions/${q.id}/`}>{q.text}</a></li>)}</ol>
    </section>)}</div>
  </Site>;
}

function BookIndex() {
  const keys = [...rows.keys()].sort((a, b) => {
    const x = books[a].title.toLowerCase(), y = books[b].title.toLowerCase();
    return x < y ? -1 : x > y ? 1 : a.localeCompare(b);
  });
  return <Site root="../" style="../style.css" activeBooks scripts={['search.js']}
    seo={{ path: 'books/', title: '本から探す', description: '選書帖に登場した本の一覧。書名と著者から、その本を取り上げた問いを探せます。' }}>
    <div className="hero spotted-hero">
      <div><p className="issue"><span>選書帖</span></p><h1>本から探す</h1><p className="intro">本を選ぶと、その本を取り上げた問いが読めます。</p></div>
      <Spot art="book-stack" root="../" />
    </div>
    <nav className="tag-route" aria-label="著者から探す"><a href="../authors/">著者から探す</a></nav>
    <Search kind="book" label="書名・著者で探す" placeholder="例：モモ、益田ミリ" status={`全${keys.length}冊`}
      tagHref="../tags/books/" tagLabel="タグから本を探す" />
    <ul className="book-index" role="list">{keys.map(key => {
      const google = covers[key].googleBooks;
      return <li id={'book-' + key} key={key}>
        <a className="book-index-link" href={`./${key}/`}>
          {google
            ? <img className="book-index-cover" src={google.image} alt="" width="36" height="52"
                loading="lazy" decoding="async" referrerPolicy="no-referrer" />
            : <IndexCover cover={thumb(key)} root="../" />}
          <div>
            <h2>{books[key].title}</h2>
            <p className="byline"><span className="book-author">{books[key].author}</span> <span aria-hidden="true">／</span> {rows.get(key).length}の問い</p>
          </div>
        </a>
        {google && <p className="byline" style={{marginInlineStart: 'calc(36px + .7rem)'}}>
          <a href={google.url} target="_blank" rel="noopener">
            Google Books<span className="sr">で『{books[key].title}』を見る（別タブで開く）</span>
          </a>
        </p>}
      </li>;
    })}</ul>
    <nav className="pagination book-pagination" aria-label="本一覧のページ" hidden>
      <button id="books-prev" type="button">前へ</button>
      <span id="books-page"></span>
      <button id="books-next" type="button">次へ</button>
    </nav>
  </Site>;
}

function AuthorIndex() {
  const entries = [...authors.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name, 'ja'));
  return <Site root="../" style="../style.css" activeBooks kind="tag-page" scripts={['search.js']}
    seo={{ path: 'authors/', title: '著者から探す', description: '選書帖に登場する著者・共著者・編訳者から、本と問いを探せます。' }}>
    <div className="hero spotted-hero"><div><h1>著者から探す</h1>
      <p className="intro">著者・編訳者ごとに、選んだ本と問いをまとめました。</p></div><Spot art="book-stack" root="../" /></div>
    <div className="book-search" hidden><label htmlFor="author-search">著者名で検索</label>
      <Input type="search" id="author-search" autoComplete="off" placeholder="例：桑木野幸司、貞包英之" />
      <p id="author-search-status" role="status">全{entries.length}人</p></div>
    <ul className="tag-directory" id="author-directory" role="list">{entries.map(([id, author]) => <li key={id}>
      <a href={`./${id}/`}><span>{author.name}</span><span>{author.books.length}冊</span></a>
    </li>)}</ul>
    <nav className="post-links" aria-label="本一覧へ戻る"><a href="../books/">本から探す</a></nav>
  </Site>;
}

function AuthorDetail({ id, author }) {
  const path = `authors/${id}/`;
  const related = [...new Map(author.books.flatMap(key => rows.get(key)).map(q => [q.id, q])).values()];
  const titles = author.books.map(key => books[key].title);
  return <Site root="../../" style="../../style.css" activeBooks kind="tag-page"
    seo={{ path, title: `${author.name}の本と問い`, description: `${author.name}が関わった${author.books.length}冊（${titles.slice(0, 3).join('、')}）と、その本を選んだ${related.length}の問い。` }}>
    <Breadcrumbs name={author.name} path={path} author />
    <div className="hero"><h1>{author.name}</h1><p className="intro">{author.books.length}冊・{related.length}の問い</p></div>
    <section aria-labelledby="author-books"><div className="section-heading"><h2 id="author-books">掲載している本</h2></div>
      <ul className="book-index" role="list">{author.books.map(key => <li key={key}>
        <a className="book-index-link" href={`../../books/${key}/`}>
          {covers[key].googleBooks ? <img className="book-index-cover" src={covers[key].googleBooks.image} alt="" width="36" height="52" loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : <IndexCover cover={thumb(key)} root="../../" />}
          <div><h3>{books[key].title}</h3><p className="byline">{books[key].author} ／ {rows.get(key).length}の問い</p></div>
        </a>
      </li>)}</ul>
    </section>
    <section aria-labelledby="author-questions"><div className="section-heading"><h2 id="author-questions">{author.books.length === 1 ? "この本を選んだ問い" : "これらの本を選んだ問い"}</h2></div>
      <ul className="related-questions related-selections" role="list">{related.map(q => <li key={q.id}>
        <a href={`../../questions/${q.id}/`}><span className="related-selection-title">{q.text}</span>
          {author.books.length > 1 && <span className="related-selection-reason">{selections[q.id].filter(entry => author.books.includes(entry.book)).map(entry => books[entry.book].title).join('、')}</span>}</a>
      </li>)}</ul>
    </section>
    <nav className="post-links" aria-label="著者一覧へ戻る"><a href="../">著者一覧へ戻る</a></nav>
  </Site>;
}

// Preserve publisher-specified cover credits verbatim; only wrap the existing names.
function LinkedCredit({ id }) {
  const text = credit(id);
  const names = authorNames(books[id].author).map(name => ({ name, start: text.indexOf(name) })).sort((a, b) => a.start - b.start);
  let offset = 0;
  const parts = [];
  for (const { name, start } of names) {
    if (start < offset) fail(`Cannot link contributor in cover credit: ${id} / ${name}`);
    parts.push(text.slice(offset, start), <a key={name} href={`../../authors/${authorId(name)}/`}>{name}</a>);
    offset = start + name.length;
  }
  return <>{parts}{text.slice(offset)}</>;
}

function credit(key) {
  const { publisher, credit } = covers[key];
  const name = credit || books[key].author;
  return name.includes(publisher) || name.endsWith('新潮文庫刊）') ? name : name + ' ／ ' + publisher;
}

function SaveBook({ id }) {
  return <button type="button" className="save-book" data-save-book={id} hidden
    aria-label={`読みたい本：${books[id].title}`} aria-pressed="false" title="読みたい本に追加"><HeartIcon /></button>;
}

function ReadingList() {
  const catalog = [...rows.keys()].map(id => [id, books[id].title, books[id].author, thumb(id)]);
  return <Site root="../../" style="../../style.css" kind="reading-page" activeBooks scripts={['../../reading-list.js']}
    seo={{ path: 'books/reading-list/', title: '読みたい本', retired: true }}>
    <div className="hero spotted-hero"><div><p className="issue"><span>自分の本棚</span></p><h1>読みたい本</h1>
      <p className="intro">保存した本はこのブラウザにだけ残ります。</p></div><Spot art="book-stack" root="../../" /></div>
    <div className="reading-list-head">
      <p id="reading-list-status" role="status">保存した本を表示するには JavaScript が必要です。</p>
      <nav className="post-links" aria-label="本一覧へ戻る"><a href="../"><ArrowLabel>本を探す</ArrowLabel></a></nav>
    </div>
    <ul id="reading-list" className="book-index" role="list"></ul>
    <script type="application/json" id="reading-catalog" dangerouslySetInnerHTML={{__html: JSON.stringify(catalog).replaceAll('<', '\\u003c')}} />
  </Site>;
}

function AffiliateNote({ detail = false }) {
  return <p className="affiliate-note">{detail ? '書名と購入ボタンはAmazonへの紹介リンクです。購入により当サイトに紹介料が入ることがあります。' : 'Amazonの紹介リンクから購入されると、当サイトに紹介料が入ることがあります。'}</p>;
}

function BookLinks({ book, detail = false }) {
  return <div className="book-links">
    <a className="book-link" href={amazonUrl(book)} target="_blank" rel="noopener sponsored">
      <span className="amazon-button-label">Amazonで見る</span><span aria-hidden="true">↗</span><span className="sr">{!detail && `：${book.title}`}（別タブで開く）</span>
    </a>
  </div>;
}

function BookCard({ entry }) {
  const key = entry.book, book = books[key];
  const href = `../../books/${key}/`;
  const titleId = 'selection-title-' + key;
  const google = Boolean(covers[key].googleBooks);
  const copy = <div className="book-copy">
    <h3 id={titleId}>{google ? <a href={href}>{book.title}</a> : book.title}</h3>
    <p className="byline">{credit(key)}</p>
    <p className="blurb">{entry.reason}</p>
  </div>;
  return <article id={'selection-' + key} className="book post-book">
    {google ? <div className="post-book-main"><GoogleCover id={key} className="cover" />{copy}</div>
      : <a className="post-book-main" href={href} aria-labelledby={titleId}>
        <img className="cover" src={`../../covers/${covers[key].file}`} alt="" loading="lazy" decoding="async" />{copy}
      </a>}
    <div className="book-actions post-book-actions"><SaveBook id={key} /><BookLinks book={book} /></div>
  </article>;
}

const questionRefs = new Map();
const relatedBuckets = new Map();
function relatedKey(prefix, value) {
  return `${prefix}:${value}`;
}
for (const group of archive) {
  for (const q of group.live) {
    questionRefs.set(q.id, {q, group, order: questionRefs.size});
    for (const key of [
      ...tags.questions[q.id].map(tag => relatedKey('tag', tag)),
      ...selections[q.id].map(({book}) => relatedKey('book', book)),
    ]) {
      if (!relatedBuckets.has(key)) relatedBuckets.set(key, []);
      relatedBuckets.get(key).push(q.id);
    }
  }
}

function MoreQuestions({ q, group }) {
  const currentTags = tags.questions[q.id];
  const ownBooks = new Set(selections[q.id].map(e => e.book));
  const relatedIds = new Set([
    ...currentTags.flatMap(tag => relatedBuckets.get(relatedKey('tag', tag))),
    ...[...ownBooks].flatMap(book => relatedBuckets.get(relatedKey('book', book))),
  ]);
  // Category-only matches are a fallback, never grounds for recommending another category.
  if (relatedIds.size < 4) {
    for (const other of group.live.slice(0, 4)) relatedIds.add(other.id);
  }
  relatedIds.delete(q.id);
  const matches = [...relatedIds].map(id => {
    const {q: other, group: section, order} = questionRefs.get(id);
    const sharedTags = currentTags.filter(tag => tags.questions[id].includes(tag));
    const sharedBook = selections[id].find(e => ownBooks.has(e.book));
    const sameTheme = section.id === group.id;
    return {other, sharedTags, sharedBook, sameTheme, order,
      score: sharedTags.length * 4 + Number(Boolean(sharedBook)) * 2 + Number(sameTheme)};
  }).sort((a, b) => b.score - a.score || a.order - b.order);
  const links = matches.slice(0, 3);
  if (links.length === 3 && links.every(link => link.sameTheme)) {
    const bridge = matches.find(match => !match.sameTheme && (match.sharedTags.length || match.sharedBook));
    if (bridge) links[2] = bridge;
  }
  if (!links.length) return null;
  return <section className="more-questions" aria-labelledby="more-questions">
    <div className="section-heading spotted-heading"><Spot art="tea-book" root="../../" className="small-spot" lazy /><h2 id="more-questions">次に読む問い</h2></div>
    <ul role="list">{links.map(({ other }) => <li key={other.id}>
      <a href={`../${other.id}/`}>{other.text}</a>
    </li>)}</ul>
  </section>;
}

function FeatureReadingOrder({ id }) {
  const features = featureSets.filter(feature => feature.ids.includes(id));
  if (!features.length) return null;
  return <nav className="feature-reading" aria-label="特集の読み順">{features.map(feature => {
    const step = feature.ids.indexOf(id);
    const nextId = feature.ids[step + 1], next = nextId && editorialQuestion(nextId);
    return <div className="feature-step" key={feature.id}>
      <p><span>特集</span> <a href={`../../features/#${feature.id}`}>{feature.title}</a>
        <span className="feature-position">{step + 1} / {feature.ids.length}</span></p>
      {next && <a className="feature-next" href={`../${next.id}/`}><ArrowLabel>次の問い：{next.text}</ArrowLabel></a>}
    </div>;
  })}</nav>;
}

function Question({ q, group }) {
  const selection = selections[q.id];
  const path = `questions/${q.id}/`;
  const seo = selection ? {
    path, title: q.text,
    description: `「${q.text}」を違う角度から考える選書。　` + selection.map(e => `『${books[e.book].title}』`).join('、'),
    schema: {
      '@type': 'CollectionPage', url: BASE + path, name: q.text, inLanguage: 'ja',
      mainEntity: {
        '@type': 'ItemList', itemListOrder: 'https://schema.org/ItemListUnordered',
        numberOfItems: selection.length,
        itemListElement: selection.map(({ book, reason }, i) => ({
          '@type': 'ListItem', position: i + 1, description: reason,
          item: { '@type': 'Book', '@id': BASE + `books/${book}/#book`, name: books[book].title, url: BASE + `books/${book}/` },
        })),
      },
    },
  } : { title: '選書を見直し中', retired: true };
  return <Site root="../../" style="../../style.css" seo={seo} kind="question-post" scripts={selection ? ['../../reading-list.js'] : []}>
    {selection ? <>
      <Breadcrumbs name={q.text} path={path} />
      <article aria-labelledby="question">
        <div className="hero"><div className="hero-copy"><p className="issue"><a className="same-category-link" href={`../../${categoryPath(group.id)}`}>{group.title}</a></p><h1 id="question">{q.text}</h1></div></div>
        <section className="shelf" aria-labelledby="shelf-heading">
          <div className="section-heading"><h2 id="shelf-heading">選んだ3冊</h2></div>
          <AffiliateNote />
          <div className="books">{selection.map(e => <BookCard key={e.book} entry={e} />)}</div>
        </section>
        <p className="q-note">出版社などの公開情報をもとにした選書メモです。<a href="../../#about">選書について</a>。価格・在庫はリンク先でご確認ください。</p>
        <TagLinks list={tags.questions[q.id]} mode="questions" />
      </article>
      <FeatureReadingOrder id={q.id} />
      <MoreQuestions q={q} group={group} />
    </> : <div className="hero"><h1>この問いの選書を見直し中です。</h1><p>現在とり上げている問いは、問い一覧からご覧ください。</p></div>}
    <nav className="post-links" aria-label="一覧へ戻る"><a href={selection ? `../#q-${q.id}` : '../'}>問い一覧へ戻る</a></nav>
  </Site>;
}

const publicationDate = new Intl.DateTimeFormat('ja-JP', {
  year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC',
});

function BookMetadata({ id }) {
  const meta = bibliography[id];
  if (!meta) return null;
  const facts = [
    meta.format,
    meta.published && <time dateTime={meta.published} style={{ whiteSpace: 'nowrap' }}>{publicationDate.format(new Date(meta.published))}</time>,
    meta.pages && <span style={{ whiteSpace: 'nowrap', padding: 0 }}>{meta.pages}ページ</span>,
  ].filter(Boolean);
  return <p className="byline book-bibliography">
    {facts.length > 0 && <>{facts.map((fact, i) =>
      <React.Fragment key={i}>{i > 0 && ' · '}{fact}</React.Fragment>)}<br /></>}
    ISBN {meta.isbn}<br />
    <a href={meta.source || books[id].url} target="_blank" rel="noopener noreferrer">書誌情報の出典<span className="sr">（別タブで開く）</span></a>
  </p>;
}

function BookSchema(id) {
  const book = books[id], meta = bibliography[id], cover = covers[id];
  const path = `books/${id}/`;
  const credits = {};
  for (const part of book.author.split('／')) {
    const role = part.trim().match(/\s+(著|訳|編|編著|編訳|監訳|絵|監修|構成|責任編集|解説|文・写真|写真)$/)?.[1];
    const properties = ({
      '訳': ['translator'], '編': ['editor'], '編訳': ['editor', 'translator'],
      '監訳': ['contributor'], '絵': ['illustrator'], '写真': ['contributor'], '文・写真': ['author', 'contributor'],
    })[role] || ['author'];
    for (const name of authorNames(part)) {
      const person = { '@type': 'Person', name, url: BASE + `authors/${authorId(name)}/` };
      for (const property of properties) (credits[property] ??= []).push(person);
    }
  }
  return {
    '@type': 'Book', '@id': BASE + path + '#book', url: BASE + path, name: book.title,
    ...credits, publisher: { '@type': 'Organization', name: cover.publisher },
    ...(meta && { isbn: meta.isbn, datePublished: meta.published, numberOfPages: meta.pages }),
    image: cover.googleBooks ? cover.googleBooks.image : BASE + 'covers/' + cover.file,
  };
}

function BookDetail({ id }) {
  const book = books[id], related = rows.get(id), path = `books/${id}/`;
  const seo = { path, title: book.title, description: `${book.author}『${book.title}』の書影・書誌と、この本を選んだ${related.length}の問い。`, schema: BookSchema(id) };
  return <Site root="../../" style="../../style.css" seo={seo} kind="book-detail" scripts={['../../reading-list.js']}>
    <Breadcrumbs name={book.title} path={path} book />
    <AffiliateNote detail />
    <div className="hero book-detail-hero">
      {covers[id].googleBooks ? <GoogleCover id={id} className="book-detail-cover" />
        : <img className="book-detail-cover" src={`../../covers/${covers[id].file}`} alt="" decoding="async" />}
      <div className="book-detail-meta">
        <h1><a className="book-title-amazon" href={amazonUrl(book)} target="_blank" rel="noopener sponsored"><span className="book-title-text">{book.title}</span><span className="sr">（Amazonで見る・別タブで開く）</span></a></h1>
        <p className="byline"><LinkedCredit id={id} /></p>
        <BookMetadata id={id} />
        <div className="book-actions"><SaveBook id={id} /><BookLinks book={book} detail /></div>
        <TagLinks list={tags.books[id]} mode="books" />
      </div>
    </div>
    <section aria-labelledby="related-questions">
      <div className="section-heading"><h2 id="related-questions">この本を選んだ問い</h2></div>
      <ul className="related-questions related-selections" role="list">{related.map(q => {
        const reason = selections[q.id].find(entry => entry.book === id).reason;
        const lead = [...reason].slice(0, 100).join('');
        const sentenceEnd = lead.lastIndexOf('。') + 1;
        const excerpt = lead.length < reason.length && sentenceEnd >= 36 ? lead.slice(0, sentenceEnd) : lead;
        return <li key={q.id}><a href={`../../questions/${q.id}/#selection-${id}`}>
          <span className="related-selection-title">{q.text}</span>
          <span className="related-selection-reason">{excerpt}{excerpt.length < reason.length ? '…' : ''}</span>
        </a></li>;
      })}</ul>
    </section>
    <nav className="post-links" aria-label="一覧へ戻る"><a href={`../#book-${id}`}>本一覧へ戻る</a></nav>
  </Site>;
}

function About() {
  const path = 'about/', title = 'このサイトについて';
  return <Site root="../" style="../style.css" kind="about-page" seo={{
    path, title, description: 'その問いに、3冊。の選書方針、書誌・書影の出典、アフィリエイト、姉妹サイトについて。',
    schema: { '@type': 'AboutPage', url: BASE + path, name: title, inLanguage: 'ja' },
  }}>
    <div className="about-content">
      <h1>{title}</h1>
      <p className="about-intro">「{NAME}」は、暮らしや仕事、人との関係など、気になる問いから本を探す選書帖です。ひとつの問いに、違う角度から考えられる3冊を選んでいます。</p>
      <section>
        <h2>選書について</h2>
        <p>出版社などの公開情報をもとに、問いごとに異なる視点で考えられる3冊を選び、その理由を添えています。紹介文は読了レビューではありません。本に順位はつけません。</p>
      </section>
      <section>
        <h2>書誌・書影について</h2>
        <p>書誌情報は掲載版のISBNを確認し、判型・刊行日・ページ数など、不明な項目は省略します。各本の詳細ページから、書誌情報の出典をたどることができます。</p>
        <p>書影は、版元ドットコムの各書籍詳細で利用条件を確認した画像、利用条件を確認した出版社などの書影、またはGoogle Booksから提供される画像を使っています。書籍名・著者名・発行元などを併記しています。価格・在庫は購入先でご確認ください。</p>
      </section>
      <section>
        <h2>アフィリエイトについて</h2>
        <p>{AMAZON_DISCLOSURE}</p>
        <p>Amazonの購入リンクを経由して購入されると、紹介料が発生する場合があります。</p>
      </section>
      <section>
        <h2>姉妹サイト</h2>
        <ul className="about-sisters" role="list">
          <li><a href="https://ehon.3satsu.com/">その子に、3冊。</a><p>子どもの年齢や場面に合わせて絵本を3冊ずつ選ぶサイト。</p></li>
          <li><a href="https://nayami.3satsu.com/">その悩みに、3冊。</a><p>気になる悩みと、どうしたいかに合わせて本を3冊ずつ選ぶサイト。</p></li>
        </ul>
      </section>
    </div>
  </Site>;
}

function add(path, element, indexable = true) {
  const markup = renderToStaticMarkup(element);
  const html = /^<!doctype html>/i.test(markup) ? markup : '<!doctype html>' + markup;
  const expected = BASE + path;
  const footer = html.match(/<footer class="wrap footer">[\s\S]*?<\/footer>/)?.[0];
  const root = path ? '../'.repeat(path.split('/').filter(Boolean).length) : './';
  if (!footer || !footer.includes(`href="${root}about/"`) ||
      !footer.includes('href="https://ehon.3satsu.com/"') ||
      !footer.includes('href="https://nayami.3satsu.com/"') ||
      !footer.includes(AMAZON_DISCLOSURE)) fail(`Missing footer links or disclosure: ${path || 'home'}`);
  if (indexable && (!html.includes(`<link rel="canonical" href="${expected}"`) ||
      !html.includes('<meta name="description"') || html.includes('name="robots" content="noindex"'))) {
    fail(`Bad search metadata: ${path || 'home'}`);
  }
  if (!indexable && !html.includes('name="robots" content="noindex"')) fail(`Non-public page lacks noindex: ${path}`);
  pages.set(path + 'index.html', html + '\n');
  if (indexable) sitePaths.push(path);
}

add('', <Home />);
add('about/', <About />);
add('books/', <BookIndex />);
add('authors/', <AuthorIndex />);
for (const [id, author] of authors) add(`authors/${id}/`, <AuthorDetail id={id} author={author} />);
// Keep immediately superseded contributor routes accessible without indexing duplicate authors.
for (const [oldName, target] of [
  ['ジェス・ベイカー、ロッド・ヴィンセント', 'books/isbn-9784491056029/'],
  ['鈴木純 文・写真', `authors/${authorId('鈴木純')}/`],
]) {
  pages.set(`authors/${authorId(oldName)}/index.html`, `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="robots" content="noindex"><link rel="canonical" href="${BASE + target}"><meta http-equiv="refresh" content="0;url=../../${target}"><title>著者ページを移動しました</title></head><body><a href="../../${target}">新しいページへ</a></body></html>\n`);
}

add('books/reading-list/', <ReadingList />, false);
for (const group of groups) {
  for (const q of group.questions) add(`questions/${q.id}/`, <Question q={q} group={group} />, Boolean(selections[q.id]));
}
for (const id of [...rows.keys()].sort()) add(`books/${id}/`, <BookDetail id={id} />);
add('tags/questions/', <TagIndex mode="questions" />);
add('tags/books/', <TagIndex mode="books" />);
for (const id of Object.keys(tags.labels)) {
  const questions = all.filter(q => tags.questions[q.id]?.includes(id));
  const relatedBooks = [...rows.keys()].filter(k => tags.books[k].includes(id));
  if (!questions.length && !relatedBooks.length) fail(`Unused tag: ${id}`);
  add(`tags/${id}/`, <LegacyTag id={id} questions={questions} relatedBooks={relatedBooks} />, false);
  if (questions.length) add(`tags/questions/${id}/`, <TagPage id={id} mode="questions" questions={questions} relatedBooks={relatedBooks} />);
  if (relatedBooks.length) add(`tags/books/${id}/`, <TagPage id={id} mode="books" questions={questions} relatedBooks={relatedBooks} />);
}
add('questions/', <QuestionIndex />);
for (const group of archive) {
  const pageCount = Math.ceil(group.live.length / PAGE_SIZE);
  for (let page = 1; page <= pageCount; page++) add(categoryPath(group.id, page), <QuestionCategory group={group} page={page} />);
}
pages.set('questions/catalog.json', JSON.stringify({
  groups: archive.filter(g => g.live.length).map(g => ({
    id: g.id, title: g.title,
    questions: g.live.map(q => [q.id, q.text, tags.questions[q.id].map(tag => tags.labels[tag])]),
  })),
}) + '\n');
add('features/', <Features />);
pages.set('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${BASE}sitemap.xml\n`);
pages.set('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  sitePaths.map(path => `  <url><loc>${BASE + path}</loc></url>`).join('\n') + '\n</urlset>\n');

const check = process.argv.includes('--check');
const categoryDirs = existsSync(join(ROOT, 'questions/categories'))
  ? readdirSync(join(ROOT, 'questions/categories'), { withFileTypes: true }).filter(dir => dir.isDirectory()).map(dir => `questions/categories/${dir.name}/page`)
  : [];
for (const dir of ['questions', 'questions/categories', ...categoryDirs, 'books', 'authors', 'tags', 'tags/questions', 'tags/books']) {
  if (!existsSync(join(ROOT, dir))) continue;
  for (const child of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    const path = `${dir}/${child.name}/index.html`;
    if (child.isDirectory() && existsSync(join(ROOT, path)) && !pages.has(path)) fail(`Stale generated file: ${path}`);
  }
}
for (const [relative, contents] of pages) {
  const path = join(ROOT, relative);
  if (check) {
    if (!existsSync(path) || readFileSync(path, 'utf8') !== contents) fail(`Outdated generated file: ${relative}; run npm run build`);
  } else {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents);
  }
}
console.log(`${Object.keys(selections).length} questions, ${rows.size} books, ${authors.size} contributors, ${sitePaths.length} indexed URLs`);
