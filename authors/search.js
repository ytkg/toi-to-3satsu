const input = document.getElementById('author-search');
const status = document.getElementById('author-search-status');
const normalize = value => value.normalize('NFKC').toLocaleLowerCase('ja').replace(/\s/g, '');
const entries = [...document.querySelectorAll('#author-directory > li')].map(row => ({ row, name: normalize(row.querySelector('a span').textContent) }));
input.closest('.book-search').hidden = false;
input.addEventListener('input', () => {
  const term = normalize(input.value);
  let count = 0;
  for (const { row, name } of entries) {
    row.hidden = !name.includes(term);
    if (!row.hidden) count++;
  }
  status.textContent = count ? `${term ? '' : '全'}${count}人` : '該当する著者はありません。';
});
