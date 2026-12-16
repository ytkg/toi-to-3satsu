const search = document.querySelector('#book-search');
const clear = document.getElementById(search.id + '-clear');
const status = document.querySelector('#book-search-status');
const normalize = value => value.normalize('NFKC').toLocaleLowerCase('ja')
  .replace(/[ぁ-ゖ]/g, letter => String.fromCharCode(letter.charCodeAt(0) + 0x60)).replace(/\s/g, '');
const rows = Array.from(document.querySelectorAll('.book-index > li'), row => ({
  row,
  term: normalize(row.querySelector('h2').textContent + row.querySelector('.book-author').textContent),
}));

const pagination = document.querySelector('.book-pagination');
const previous = document.getElementById('books-prev');
const next = document.getElementById('books-next');
const pageLabel = document.getElementById('books-page');
const pageSize = 30;
let matching = rows;
let page = 1;

function paint(requested = 1) {
  const pages = Math.max(1, Math.ceil(matching.length / pageSize));
  page = Math.min(pages, Math.max(1, requested));
  const start = (page - 1) * pageSize;
  const shown = new Set(matching.slice(start, start + pageSize));
  for (const item of rows) item.row.hidden = !shown.has(item);
  status.textContent = matching.length
    ? `${normalize(search.value) ? '' : '全'}${matching.length}冊${pages > 1 ? `（${start + 1}〜${Math.min(start + pageSize, matching.length)}冊目）` : ''}`
    : '該当する本はありません。';
  pagination.hidden = pages <= 1;
  previous.disabled = page === 1;
  next.disabled = page === pages;
  pageLabel.textContent = `${page} / ${pages}ページ`;
}

function refresh() {
  if (clear) clear.hidden = !search.value;
  const term = normalize(search.value);
  matching = rows.filter(item => item.term.includes(term));
  paint();
}

function step(offset) {
  paint(page + offset);
  status.focus({preventScroll: true});
  status.scrollIntoView({block: 'center'});
}

search.closest('.book-search').hidden = false;
search.addEventListener('input', refresh);
previous.addEventListener('click', () => step(-1));
next.addEventListener('click', () => step(1));

const memory = '3satsu:book-filter';
function rememberQuery(value) {
  try {
    if (value) sessionStorage.setItem(memory, value);
    else sessionStorage.removeItem(memory);
  } catch { /* Browsing without storage can still use search. */ }
}
document.querySelector('.book-index').addEventListener('click', event => {
  if (event.target.closest('a')) rememberQuery(search.value);
});
function showBook() {
  if (!/^#book-[a-z0-9-]+$/.test(location.hash)) return;
  const row = document.getElementById(location.hash.slice(1));
  if (!row) return;
  if (!search.value) {
    try { search.value = sessionStorage.getItem(memory) || ''; } catch { /* Leave the list unfiltered. */ }
    if (search.value) search.dispatchEvent(new Event('input'));
  }
  let offset = matching.findIndex(item => item.row === row);
  if (offset === -1) {
    search.value = '';
    rememberQuery('');
    refresh();
    offset = matching.findIndex(item => item.row === row);
  }
  paint(Math.floor(offset / pageSize) + 1);
  requestAnimationFrame(() => row.scrollIntoView({block: 'center'}));
}
window.addEventListener('hashchange', showBook);
refresh();
showBook();

clear?.addEventListener('click', () => {
  rememberQuery('');
  search.value = '';
  search.dispatchEvent(new Event('input'));
  search.focus();
});
