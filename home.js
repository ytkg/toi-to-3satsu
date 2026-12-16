// Preserve old home deep links and rotate the reading examples without rendering the archive here.
const home = JSON.parse(document.getElementById('home-samples').textContent);
function restoreArchiveLink() {
  const hash = location.hash.slice(1);
  if (/^q-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(hash) || home.categories.includes(hash)) {
    location.replace('./questions/#' + hash);
    return true;
  }
  return false;
}

function showDailyLead() {
  // Midnight UTC is 09:00 in Japan, when the new question is published.
  const jstDay = Math.floor(Date.now() / 86400000);
  const [id, question, teaser, coverBooks] = home.daily[jstDay % home.daily.length];
  const leadLink = document.querySelector('.lead-link');
  const url = `questions/${id}/`;
  if (leadLink.getAttribute('href') === url) return;
  document.getElementById('editor-lead-title').textContent = question;
  document.querySelector('.lead-teaser').textContent = teaser;
  document.querySelectorAll('.lead-art a').forEach((link, i) => {
    const [book, title, cover] = coverBooks[i];
    link.href = `books/${book}/`;
    const image = link.querySelector('img');
    image.src = `covers/editorial/${cover}`;
    image.alt = title;
  });
  leadLink.setAttribute('href', url);
}
function shuffleExamples() {
  const examples = [...document.querySelectorAll('.example-link')];
  const memoryKey = '3satsu:recent-examples';
  const seen = new Set(examples.map(link => link.getAttribute('href')));
  seen.add(document.querySelector('.lead-link').getAttribute('href'));
  document.querySelectorAll('.home-new a').forEach(link => seen.add(link.getAttribute('href')));
  try {
    const last = JSON.parse(sessionStorage.getItem(memoryKey) || '[]');
    if (Array.isArray(last)) last.forEach(url => seen.add(url));
  } catch { /* A fresh shuffle still works. */ }
  const questionPath = id => `questions/${id}/`;
  const choose = items => items[Math.floor(Math.random() * items.length)];
  const candidates = home.samples.map(([theme, questions]) => [
    theme, questions.filter(([id]) => !seen.has(questionPath(id))),
  ]).filter(([, questions]) => questions.length);
  if (candidates.length < examples.length) return;
  const chosen = examples.map(link => {
    const group = choose(candidates);
    candidates.splice(candidates.indexOf(group), 1);
    const [theme, questions] = group;
    const [id, title, cover] = choose(questions);
    link.setAttribute('href', questionPath(id));
    link.querySelector('.example-cover').src = `covers/thumbs/${cover}`;
    link.querySelector('.example-theme').textContent = theme;
    link.querySelector('.example-title').textContent = title;
    return questionPath(id);
  });
  try { sessionStorage.setItem(memoryKey, JSON.stringify(chosen)); } catch { /* Storage is optional. */ }
}
if (!restoreArchiveLink()) {
  showDailyLead();
  shuffleExamples();
}
window.addEventListener('hashchange', restoreArchiveLink);
window.addEventListener('pageshow', event => {
  if (event.persisted) {
    showDailyLead();
    shuffleExamples();
  }
});
document.querySelector('main').addEventListener('click', event => {
  if (!event.target.closest('.example-link, .lead-link, .home-new a')) return;
  try { sessionStorage.removeItem('3satsu:question-filter'); } catch { /* Storage is optional. */ }
});
