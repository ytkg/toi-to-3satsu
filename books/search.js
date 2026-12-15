const search = document.querySelector('#book-search');
const clear = document.getElementById(search.id + '-clear');
const status = document.querySelector('#book-search-status');
const normalize = value => value.normalize('NFKC').toLocaleLowerCase('ja')
  .replace(/[ぁ-ゖ]/g, letter => String.fromCharCode(letter.charCodeAt(0) + 0x60)).replace(/\s/g, '');
const rows = Array.from(document.querySelectorAll('.book-index > li'), row => ({
  row,
  term: normalize(row.querySelector('h2').textContent + row.querySelector('.book-author').textContent),
}));

search.closest('.book-search').hidden = false;
search.addEventListener('input', () => {
  if (clear) clear.hidden = !search.value;
  const term = normalize(search.value);
  let visible = 0;
  for (const { row, term: title } of rows) {
    row.hidden = !title.includes(term);
    if (!row.hidden) visible++;
  }
  status.textContent = visible ? `${visible}冊` : '該当する本はありません。';
});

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
  requestAnimationFrame(() => (row.hidden ? search : row).scrollIntoView({ block: 'center' }));
}
window.addEventListener('hashchange', showBook);
showBook();

clear?.addEventListener('click', () => {
  rememberQuery('');
  search.value = '';
  search.dispatchEvent(new Event('input'));
  search.focus();
});
