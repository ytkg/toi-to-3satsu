const search = document.querySelector('#question-search');
const clear = document.getElementById(search.id + '-clear');
const status = document.querySelector('#question-search-status');
const normalize = value => value.normalize('NFKC').toLocaleLowerCase('ja')
  .replace(/[ぁ-ゖ]/g, letter => String.fromCharCode(letter.charCodeAt(0) + 0x60)).replace(/\s/g, '');
const themes = Array.from(document.querySelectorAll('.archive-theme'), theme => ({
  theme,
  term: normalize(theme.querySelector('summary').firstChild.textContent),
  questions: Array.from(theme.querySelectorAll('li'), row => ({ row, term: normalize(row.textContent) })),
}));
let previous;
const total = themes.reduce((sum, group) => sum + group.questions.length, 0);
status.textContent = `全${total}問`;
search.closest('.question-search').hidden = false;
search.addEventListener('input', () => {
  if (clear) clear.hidden = !search.value;
  const term = normalize(search.value);
  if (term && !previous) previous = themes.map(({ theme }) => theme.open);
  let visible = 0;
  themes.forEach(({ theme, questions, term: name }, index) => {
    let count = 0;
    for (const { row, term: question } of questions) {
      const match = !term || name.includes(term) || question.includes(term);
      row.hidden = !match;
      if (match) count++;
    }
    theme.hidden = !count;
    if (term && count) theme.open = true;
    if (!term && previous) theme.open = previous[index];
    visible += count;
  });
  if (!term) previous = undefined;
  status.textContent = visible ? `${term ? '' : '全'}${visible}問` : '該当する問いはありません。';
});
const memory = '3satsu:question-filter';
function rememberQuery(value) {
  try {
    if (value) sessionStorage.setItem(memory, value);
    else sessionStorage.removeItem(memory);
  } catch { /* Browsing without storage can still use search. */ }
}
function restoreQuery() {
  if (search.value) return;
  try { search.value = sessionStorage.getItem(memory) || ''; } catch { return; }
  if (search.value) search.dispatchEvent(new Event('input'));
}

document.querySelector('.q-archive').addEventListener('click', event => {
  if (event.target.closest('a')) rememberQuery(search.value);
});
function showQuestion() {
  const section = themes.find(({ theme }) => '#' + theme.id === location.hash)?.theme;
  if (section) {
    section.open = true;
    requestAnimationFrame(() => section.scrollIntoView({ block: 'start' }));
    return;
  }
  if (!/^#q-[a-z0-9-]+$/.test(location.hash)) return;
  const row = document.getElementById(location.hash.slice(1));
  if (!row) return;
  restoreQuery();
  if (row.hidden) {
    requestAnimationFrame(() => search.scrollIntoView({ block: 'center' }));
    return;
  }
  row.closest('details').open = true;
  requestAnimationFrame(() => row.scrollIntoView({ block: 'center' }));
}
window.addEventListener('hashchange', showQuestion);
showQuestion();

clear?.addEventListener('click', () => {
  rememberQuery('');
  search.value = '';
  search.dispatchEvent(new Event('input'));
  search.focus();
});
