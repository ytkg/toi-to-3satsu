const key = '3satsu:reading-list';
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const list = document.getElementById('reading-list');
const status = document.getElementById('reading-list-status');
const catalog = list ? new Map(JSON.parse(document.getElementById('reading-catalog').textContent).map(([id, ...book]) => [id, book])) : null;
function readList() {
  const value = JSON.parse(localStorage.getItem(key) ?? '[]');
  return new Set(Array.isArray(value) ? value.filter(id => typeof id === 'string' && slug.test(id)) : []);
}
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
function paint() {
  const saved = readList();
  document.querySelectorAll('[data-save-book]').forEach(button => {
    const has = saved.has(button.dataset.saveBook);
    button.hidden = false;
    button.setAttribute('aria-pressed', String(has));
    button.title = has ? '読みたい本から外す' : '読みたい本に追加';
  });
  if (!list) return;
  list.replaceChildren();
  for (const id of saved) {
    if (!catalog.has(id)) continue;
    const [title, author, cover] = catalog.get(id);
    const li = el('li');
    const link = el('a', 'book-index-link');
    link.href = `../${id}/`;
    const image = el(cover ? 'img' : 'span', 'book-index-cover');
    if (cover) {
      image.src = `../../covers/thumbs/${cover}`;
      image.alt = '';
      image.width = 36;
      image.height = 52;
      image.loading = 'lazy';
    } else image.setAttribute('aria-hidden', 'true');
    const copy = el('div');
    copy.append(el('h2', '', title), el('p', 'byline', author));
    link.append(image, copy);
    const remove = el('button', 'save-book', '外す');
    remove.type = 'button';
    remove.dataset.removeBook = id;
    remove.setAttribute('aria-label', `読みたい本から外す：${title}`);
    li.append(link, remove);
    list.append(li);
  }
  status.textContent = list.childElementCount ? `${list.childElementCount}冊を保存しています。` : '読みたい本はまだありません。';
}
function unavailable(button) {
  if (status) { status.textContent = 'このブラウザでは保存した本を読み込めません。'; return; }
  if (!button) return;
  let note = button.parentElement.querySelector('.reading-toast');
  if (!note) {
    note = el('span', 'reading-toast');
    note.setAttribute('role', 'status');
    button.after(note);
  }
  note.textContent = 'このブラウザでは保存できません。';
}
try { paint(); } catch { unavailable(); }
document.addEventListener('click', event => {
  const button = event.target.closest('[data-save-book],[data-remove-book]');
  if (!button) return;
  const id = button.dataset.saveBook ?? button.dataset.removeBook;
  if (!slug.test(id)) return;
  try {
    const saved = readList();
    const index = list ? [...list.querySelectorAll('[data-remove-book]')].indexOf(button) : -1;
    if (button.dataset.removeBook || saved.has(id)) saved.delete(id);
    else saved.add(id);
    localStorage.setItem(key, JSON.stringify([...saved]));
    paint();
    if (index >= 0) {
      const remaining = list.querySelectorAll('[data-remove-book]');
      const next = remaining[Math.min(index, remaining.length - 1)] ?? document.querySelector('.post-links a');
      next?.focus();
    }
  } catch { unavailable(button); }
});
window.addEventListener('storage', event => {
  if (event.key === key || event.key === null) { try { paint(); } catch { unavailable(); } }
});
window.addEventListener('pageshow', event => {
  if (event.persisted) { try { paint(); } catch { unavailable(); } }
});
