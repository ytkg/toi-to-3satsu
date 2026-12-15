const search = document.querySelector('#question-search');
const status = document.querySelector('#question-search-status');
const clear = document.querySelector('#question-search-clear');
const categoryList = document.querySelector('#category-list');
const results = document.querySelector('#question-results');
const memory = '3satsu:question-filter';
const pageSize = 24;
let catalog, renderSequence = 0;

const normalize = value => value.normalize('NFKC').toLocaleLowerCase('ja')
  .replace(/[ぁ-ゖ]/g, letter => String.fromCharCode(letter.charCodeAt(0) + 0x60)).replace(/\s/g, '');
const pathFor = id => `./${id}/`;
const categoryFor = (id, page = 1) => `./categories/${id}/${page > 1 ? `page/${page}/` : ''}`;
const node = (type, value) => {
  const element = document.createElement(type);
  if (value !== undefined) element.textContent = value;
  return element;
};
function getCatalog() {
  catalog ??= fetch('./catalog.json').then(async response => {
    if (!response.ok) throw new Error('Catalog unavailable');
    const { groups } = await response.json();
    return groups.flatMap(group => group.questions.map(([id, title, labels], index) => ({
      id, title, category: group.title, path: categoryFor(group.id, Math.floor(index / pageSize) + 1),
      tokens: [title, group.title, ...labels].map(normalize),
    })));
  }).catch(error => {
    catalog = undefined;
    throw error;
  });
  return catalog;
}
function remember(value) {
  try {
    if (value) sessionStorage.setItem(memory, value);
    else sessionStorage.removeItem(memory);
  } catch { /* Search still works without storage. */ }
}
function matching(items, query) {
  const terms = query.trim().split(/\s+/).map(normalize);
  return items.filter(item => terms.every(term => item.tokens.some(token => token.includes(term))));
}

function paint(items, page = 1, focusId) {
  const last = Math.max(1, Math.ceil(items.length / pageSize));
  const list = node('ul');
  list.className = 'search-results';
  for (const item of items.slice((page-1)*pageSize, page*pageSize)) {
    const li = node('li'), link = node('a'), category = node('small', item.category);
    li.id = `q-${item.id}`;
    link.href = pathFor(item.id);
    link.append(category, node('span', item.title));
    li.append(link);
    list.append(li);
  }
  status.textContent = items.length ? `${items.length}問（${(page-1)*pageSize+1}〜${Math.min(page*pageSize,items.length)}件目）` : '該当する問いはありません。';
  results.replaceChildren(items.length ? list : node('p','カテゴリーや別の言葉で探してみてください。'));
  if (last > 1) {
    const controls = node('nav');
    controls.className = 'pagination';
    controls.setAttribute('aria-label','検索結果のページ');
    const button = (title, dest) => {
      const b = node('button', title); b.type = 'button';
      b.addEventListener('click', () => {
        paint(items,dest);
        results.focus({ preventScroll: true });
        results.scrollIntoView({block:'start'});
      });
      return b;
    };
    if (page > 1) controls.append(button('前へ',page-1));
    controls.append(node('span',`${page} / ${last}ページ`));
    if (page < last) controls.append(button('次へ',page+1));
    results.append(controls);
  }
  if (focusId) requestAnimationFrame(() => document.getElementById(`q-${focusId}`)?.scrollIntoView({block:'center'}));
}

async function runSearch() {
  const seq = ++renderSequence;
  const term = normalize(search.value);
  clear.hidden = !term;
  if (!term) {
    categoryList.hidden = false;
    results.hidden = true;
    status.textContent = status.dataset.total;
    return;
  }
  status.textContent = '検索中…';
  try {
    const items = await getCatalog();
    if (seq !== renderSequence) return;
    categoryList.hidden = true;
    results.hidden = false;
    paint(matching(items, search.value));
  } catch {
    if (seq !== renderSequence) return;
    categoryList.hidden = false;
    results.hidden = true;
    status.textContent = '検索を読み込めませんでした。カテゴリーから探せます。';
  }
}

async function showArchiveTarget() {
  const hash = location.hash.slice(1);
  if (/^q-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(hash)) {
    const id = hash.slice(2);
    try {
      const items = await getCatalog(), target = items.find(item => item.id === id);
      if (!target) return;
      let previous;
      try { previous = sessionStorage.getItem(memory); } catch { /* Category fallback. */ }
      const found = previous ? matching(items, previous) : [];
      const index = found.findIndex(item => item.id === id);
      if (index < 0) { location.replace(`${target.path}#${hash}`); return; }
      search.value = previous;
      clear.hidden = false;
      categoryList.hidden = true;
      results.hidden = false;
      paint(found,Math.floor(index/pageSize)+1,id);
    } catch { status.textContent = 'リンク先を読み込めませんでした。カテゴリーから探せます。'; }
  } else {
    const category = [...categoryList.querySelectorAll('a.category-link')].find(a => a.id === hash);
    if (category) location.replace(category.href);
  }
}

status.dataset.total = status.textContent;
results.tabIndex = -1;
search.closest('.question-search').hidden = false;
search.addEventListener('input',runSearch);
results.addEventListener('click', event => { if (event.target.closest('a')) remember(search.value); });
categoryList.addEventListener('click', event => { if (event.target.closest('a')) remember(''); });
clear.addEventListener('click',() => { remember('');search.value='';runSearch();search.focus(); });
window.addEventListener('hashchange',showArchiveTarget);
showArchiveTarget();
if (search.value && !location.hash) runSearch();
