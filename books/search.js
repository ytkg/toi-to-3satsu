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

clear?.addEventListener('click', () => {
  search.value = '';
  search.dispatchEvent(new Event('input'));
  search.focus();
});
