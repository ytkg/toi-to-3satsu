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
const BASE = 'https://ytkg.github.io/toi-to-3satsu/';
const NAME = 'その問いに、3冊。';
const HOME = 'ふと立ち止まった問いに、角度の違う本を3冊。暮らしや仕事、人との関係など、気になる問いから本を探す選書帖です。';
const read = path => JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
const groups = read('data/questions.json');
const { books, questions: selections } = read('data/selections.json');
const covers = read('data/covers.json');
const tags = read('data/tags.json');
const thumb = key => covers[key].file.replace(/\.[^.]+$/, '.jpg');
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
        !cover?.publisher || !/^\d{13}\.(jpg|png|webp)$/.test(cover.file) ||
        !existsSync(join(ROOT, 'covers', cover.file)) ||
        !existsSync(join(ROOT, 'covers', 'thumbs', thumb(key))) || reason?.length < 65 || !reason?.trim()) {
      fail(`Incomplete selection or invalid book data: ${question.id} / ${key}`);
    }
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(question);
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
    <div className="hero"><p className="issue"><span>タグ一覧</span></p><h1>{title}</h1></div>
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
    <div className="hero"><p className="issue"><span>{label}のタグ</span></p><h1>{name}</h1></div>
    <nav className="tag-jumps" aria-label="タグの探し方">
      <a href="../">タグ一覧へ</a>
      {alternateCount > 0 && <a href={`../../${alternate}/${id}/`}>
        同じタグの{isBooks ? '問い' : '本'}を見る
      </a>}
    </nav>
    <section aria-labelledby="tag-results">
      <div className="section-heading"><h2 id="tag-results">{label} {links.length}{isBooks ? '冊' : '問'}</h2></div>
      <ul className={isBooks ? "book-index" : "tag-results"} role="list">{links.map(item => <li key={item.key}>
        {isBooks ? <a className="book-index-link" href={`../../../${item.path}`}>
          <img className="book-index-cover" src={`../../../covers/thumbs/${item.cover}`}
            alt="" width="36" height="52" loading="lazy" decoding="async" />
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

function Seo({ path, title, description, retired = false }) {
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
    </>}
  </>;
}

function Site({ root, style, seo, scripts, activeBooks, kind, children }) {
  return <html lang="ja">
    <head>
      <meta charSet="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <Seo {...seo} />
      <link rel="stylesheet" href={versioned(style, "style.css")} />
    </head>
    <body className={kind}>
      <a className="skip" href="#main">本文へ</a>
      <header className="mast"><div className="wrap mast-inner">
        <a className="brand" href={root}>その問いに、<span>3</span>冊。</a>
        <nav className="mast-nav" aria-label="サイト">
          <a href={root + '#archive'}>問い一覧</a>
          <a href={root + 'books/'} aria-current={activeBooks ? 'page' : undefined}>本から探す</a>
        </nav>
      </div></header>
      <main className="wrap" id="main">{children}</main>
      <footer className="wrap footer">{root === './' ? <span>{NAME}</span> : <a href={root}>{NAME}</a>}</footer>
      {scripts?.map(src => <script key={src} src={versioned(src, (seo.path || "") + src)} defer />)}
    </body>
  </html>;
}

function Breadcrumbs({ name, path, book = false }) {
  const entries = [[NAME, ''], ...(book ? [['本から探す', 'books/']] : []), [name, path]];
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
      {book && <><span aria-hidden="true">›</span><a href="../">本から探す</a></>}
      <span aria-hidden="true">›</span><span aria-current="page">{name}</span>
    </nav>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(json).replaceAll('<', '\\u003c') }} />
  </>;
}

function Search({ kind, label, placeholder, status, tagHref, tagLabel }) {
  const id = `${kind}-search`;
  return <><div className={id} hidden>
    <label htmlFor={id}>{label}</label>
    <div className="search-row">
      <Input type="search" id={id} autoComplete="off" placeholder={placeholder} />
      <Button type="button" className="search-clear" id={id + '-clear'} hidden aria-label="検索をクリア">クリア</Button>
    </div>
    <div className="search-tools">
      <p id={id + '-status'} role="status">{status}</p>
      <a href={tagHref}>{tagLabel}</a>
    </div>
  </div><noscript><p className="tag-route"><a href={tagHref}>{tagLabel}</a></p></noscript></>;
}

function SampleQuestions() {
  const sampleIds = new Set(['006', '043', '076']);
  const examples = archive.flatMap(group => group.live.filter(q => sampleIds.has(q.id)).map(q => ({ ...q, theme: group.title })));
  return <section className="examples" aria-labelledby="examples-heading">
    <h2 id="examples-heading">たとえば、こんな問い</h2>
    <ul role="list">{examples.map(q => <li key={q.id}>
      <a className="example-link" href={`questions/${q.id}/`}>
        <img className="example-cover" src={`covers/thumbs/${thumb(selections[q.id][0].book)}`} width="38" height="54" alt="" decoding="async" />
        <span><span className="example-theme">{q.theme}</span><span className="example-title">{q.text}</span></span>
      </a>
    </li>)}</ul>
  </section>;
}

function Home() {
  return <Site root="./" style="style.css" seo={{ path: '', description: HOME }} scripts={['question-search.js']}>
    <section className="hero blog-hero" aria-labelledby="blog-title">
      <p className="issue"><span>選書帖</span></p>
      <h1 id="blog-title">{NAME}</h1>
      <p className="intro">ふと立ち止まった問いに、角度の違う本を3冊。</p>
    </section>
    <SampleQuestions />
    <section className="blog-index" id="archive" aria-labelledby="archive-title">
      <div className="section-heading"><h2 id="archive-title">問い一覧</h2></div>
      <Search kind="question" label="問いを探す" placeholder="例：時間、暮らし"
        tagHref="tags/questions/" tagLabel="タグから問いを探す" />
      <div className="q-archive">
        {archive.filter(g => g.live.length).map(g => <details className="archive-theme" id={g.id} key={g.id}>
          <summary>{g.title}<span>{g.live.length}件</span></summary>
          <ul role="list">{g.live.map(q => <li id={'q-' + q.id} key={q.id}><a href={`questions/${q.id}/`} data-cover={`covers/thumbs/${thumb(selections[q.id][0].book)}`}>{q.text}</a></li>)}</ul>
        </details>)}
      </div>
    </section>
    <section id="about" className="about" aria-labelledby="about-heading">
      <h2 id="about-heading">この本棚について</h2>
      <p>ひとつの問いに、答えはひとつじゃない。違う角度から考えられる3冊を選んだ、小さな本棚です。順位はつけません。気になったところからどうぞ。</p>
      <p className="editor-note">選書は出版社などの公開情報をもとにしており、読了レビューではありません。</p>
    </section>
  </Site>;
}

function BookIndex() {
  const keys = [...rows.keys()].sort((a, b) => {
    const x = books[a].title.toLowerCase(), y = books[b].title.toLowerCase();
    return x < y ? -1 : x > y ? 1 : a.localeCompare(b);
  });
  return <Site root="../" style="../style.css" activeBooks scripts={['search.js']}
    seo={{ path: 'books/', title: '本から問いを探す', description: '選書帖に登場した本の一覧。書名と著者から、その本を取り上げた問いを探せます。' }}>
    <div className="hero">
      <p className="issue"><span>選書帖</span></p>
      <h1>本から問いを探す</h1>
    </div>
    <Search kind="book" label="書名・著者で探す" placeholder="例：モモ、益田ミリ" status={`全${keys.length}冊`}
      tagHref="../tags/books/" tagLabel="タグから本を探す" />
    <ul className="book-index" role="list">{keys.map(key => <li id={'book-' + key} key={key}>
      <a className="book-index-link" href={`./${key}/`}>
        <img className="book-index-cover" src={`../covers/thumbs/${thumb(key)}`} alt="" width="36" height="52" loading="lazy" decoding="async" />
        <div>
          <h2>{books[key].title}</h2>
          <p className="byline"><span className="book-author">{books[key].author}</span> <span aria-hidden="true">／</span> {rows.get(key).length}の問い</p>
        </div>
      </a>
    </li>)}</ul>
  </Site>;
}

function credit(key) {
  const { publisher, credit } = covers[key];
  const name = credit || books[key].author;
  return name.includes(publisher) || name.endsWith('新潮文庫刊）') ? name : name + ' ／ ' + publisher;
}

function BookLinks({ book, detail = false }) {
  return <div className="book-links">
    <a className="book-link" href={book.amazon}>Amazonで見る{!detail && <span className="sr">：{book.title}</span>}</a>
    <a className="book-link" href={book.url}>書誌・書影の出典{!detail && <span className="sr">：{book.title}</span>}</a>
  </div>;
}

function BookCard({ entry }) {
  const key = entry.book, book = books[key];
  return <article id={'selection-' + key} className="book post-book">
    <img className="cover" src={`../../covers/${covers[key].file}`} alt="" loading="lazy" decoding="async" />
    <div className="book-copy">
      <h3><a href={`../../books/${key}/`}>{book.title}</a></h3>
      <p className="byline">{credit(key)}</p>
      <p className="blurb">{entry.reason}</p><BookLinks book={book} />
    </div>
  </article>;
}

function MoreQuestions({ q, group }) {
  const currentTags = tags.questions[q.id];
  const ownBooks = new Set(selections[q.id].map(e => e.book));
  const matches = archive.flatMap(section => section.live.filter(other => other.id !== q.id).map(other => {
    const sharedTags = currentTags.filter(tag => tags.questions[other.id].includes(tag));
    const sharedBook = selections[other.id].find(e => ownBooks.has(e.book));
    const sameTheme = section.id === group.id;
    return { other, sharedTags, sharedBook, sameTheme, theme: section.title,
      score: sharedTags.length * 4 + Number(Boolean(sharedBook)) * 2 + Number(sameTheme) };
  })).filter(match => match.score > 0).sort((a, b) => b.score - a.score);
  const links = matches.slice(0, 3);
  if (!links.length) return null;
  const common = links[0].sharedTags.find(tag => links.every(link => link.sharedTags.includes(tag)));
  return <section className="more-questions" aria-labelledby="more-questions">
    <div className="section-heading"><h2 id="more-questions">次に読む問い</h2>
      {common && <p className="more-context">タグ「{tags.labels[common]}」から</p>}
    </div>
    <ul role="list">{links.map(({ other, sharedTags, sharedBook, theme }) => <li key={other.id}>
      <a href={`../${other.id}/`}>
        {!common && <small>{sharedTags.length ? `タグ：${tags.labels[sharedTags[0]]}` :
          sharedBook ? `共通の本：${books[sharedBook.book].title}` : theme}</small>}
        <span>{other.text}</span>
      </a>
    </li>)}</ul>
  </section>;
}

function Question({ q, group }) {
  const selection = selections[q.id];
  const path = `questions/${q.id}/`;
  const seo = selection ? {
    path, title: q.text,
    description: `「${q.text}」を違う角度から考える選書。　` + selection.map(e => `『${books[e.book].title}』`).join('、'),
  } : { title: '選書を見直し中', retired: true };
  return <Site root="../../" style="../../style.css" seo={seo} kind="question-post">
    {selection ? <>
      <Breadcrumbs name={q.text} path={path} />
      <article aria-labelledby="question">
        <div className="hero"><div className="hero-copy"><p className="issue"><span>{group.title}</span></p><h1 id="question">{q.text}</h1></div></div>
        <section className="shelf" aria-labelledby="shelf-heading">
          <div className="section-heading"><h2 id="shelf-heading">選んだ3冊</h2></div>
          <div className="books">{selection.map(e => <BookCard key={e.book} entry={e} />)}</div>
        </section>
        <p className="q-note">出版社などの公開情報をもとにした選書メモです。価格・在庫はリンク先でご確認ください。</p>
        <TagLinks list={tags.questions[q.id]} mode="questions" />
      </article>
      <MoreQuestions q={q} group={group} />
    </> : <div className="hero"><h1>この問いの選書を見直し中です。</h1><p>現在とり上げている問いは、問い一覧からご覧ください。</p></div>}
    <nav className="post-links" aria-label="一覧へ戻る"><a href={selection ? `../../#q-${q.id}` : '../../#archive'}>問い一覧へ戻る</a></nav>
  </Site>;
}

function BookDetail({ id }) {
  const book = books[id], related = rows.get(id), path = `books/${id}/`;
  const seo = { path, title: book.title, description: `${book.author}『${book.title}』の書影・書誌と、この本を選んだ${related.length}の問い。` };
  return <Site root="../../" style="../../style.css" seo={seo} kind="book-detail">
    <Breadcrumbs name={book.title} path={path} book />
    <div className="hero book-detail-hero">
      <img className="book-detail-cover" src={`../../covers/${covers[id].file}`} alt="" decoding="async" />
      <div className="book-detail-meta">
        <p className="issue"><span>本の詳細</span></p><h1>{book.title}</h1>
        <p className="byline">{credit(id)}</p><BookLinks book={book} detail />
        <TagLinks list={tags.books[id]} mode="books" />
      </div>
    </div>
    <section aria-labelledby="related-questions">
      <div className="section-heading"><h2 id="related-questions">この本を選んだ問い</h2></div>
      <ul className="related-questions">{related.map(q => <li key={q.id}><a href={`../../questions/${q.id}/`}>{q.text}</a></li>)}</ul>
    </section>
    <nav className="post-links" aria-label="一覧へ戻る"><a href={`../#book-${id}`}>本の一覧へ戻る</a></nav>
  </Site>;
}

function Legacy() {
  return <html lang="ja">
    <head><meta charSet="utf-8" /><Seo title="問い一覧を移動しました" path="" retired />
      <script src="legacy.js" defer />
      <noscript><meta httpEquiv="refresh" content="0;url=../#archive" /></noscript>
    </head>
    <body><p><a href="../#archive">トップページの問い一覧へ</a></p></body>
  </html>;
}

function add(path, element, indexable = true) {
  const markup = renderToStaticMarkup(element);
  const html = /^<!doctype html>/i.test(markup) ? markup : '<!doctype html>' + markup;
  const expected = BASE + path;
  if (indexable && (!html.includes(`<link rel="canonical" href="${expected}"`) ||
      !html.includes('<meta name="description"') || html.includes('name="robots" content="noindex"'))) {
    fail(`Bad search metadata: ${path || 'home'}`);
  }
  if (!indexable && !html.includes('name="robots" content="noindex"')) fail(`Non-public page lacks noindex: ${path}`);
  pages.set(path + 'index.html', html + '\n');
  if (indexable) sitePaths.push(path);
}

add('', <Home />);
add('books/', <BookIndex />);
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
add('questions/', <Legacy />, false);
pages.set('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  sitePaths.map(path => `  <url><loc>${BASE + path}</loc></url>`).join('\n') + '\n</urlset>\n');

const check = process.argv.includes('--check');
for (const dir of ['questions', 'books', 'tags', 'tags/questions', 'tags/books']) {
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
console.log(`${Object.keys(selections).length} questions, ${rows.size} books, ${sitePaths.length} indexed URLs`);
