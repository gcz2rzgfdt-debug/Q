'use strict';
const KEY = 'myVocabulary.v1';   // 단어 데이터만 저장 (시험 상태는 저장하지 않음)
const $ = id => document.getElementById(id);
let words = [];
let canSave = true;
let currentId = null;            // 상세 창에 열린 단어
const picked = new Set();        // 시험 범위
let quiz = null;

/* ---------- 저장 ---------- */
function load() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(data) || !data.every(w => w && w.id && typeof w.en === 'string' && typeof w.ko === 'string')) throw new Error('형식 오류');
    words = data;
    canSave = true;
  } catch (e) {
    canSave = false;             // 읽지 못한 데이터를 덮어쓰지 않음
    warn('저장된 데이터를 불러올 수 없습니다. 기존 데이터 보호를 위해 저장을 중단했습니다.');
  }
}
function commit(next) {
  if (!canSave) return false;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    words = next;
    return true;
  } catch (e) {
    warn('저장에 실패했습니다. 브라우저의 저장 공간과 설정을 확인해 주세요.');
    return false;
  }
}
function warn(text) { $('warning').textContent = text; $('warning').hidden = false; }

/* ---------- 공통 ---------- */
const norm = s => s.trim().replace(/\s+/g, ' ').toLowerCase();
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function show(view) {
  document.querySelectorAll('section').forEach(s => s.hidden = s.id !== view);
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('active', b.dataset.view === view));
}

/* ---------- 목록과 검색 ---------- */
function render() {
  const q = norm($('search').value);
  const found = words.filter(w => norm(w.en).includes(q) || norm(w.ko).includes(q));
  $('count').textContent = q ? `검색 결과 ${found.length}개` : `전체 ${words.length}개`;
  $('words').replaceChildren(...found.map(w => {
    const li = el('li');
    const open = el('button', undefined, 'pair');
    open.append(el('b', w.en), el('span', w.ko));
    open.onclick = () => openDetail(w.id);
    const star = el('button', w.fav ? '★' : '☆', 'star');
    star.setAttribute('aria-label', `${w.en} 즐겨찾기`);
    star.setAttribute('aria-pressed', String(!!w.fav));
    star.onclick = () => toggleFav(w.id);
    const row = el('div', undefined, 'row');
    row.append(open, star);
    li.className = 'swipe';
    li.append(row);
    addSwipe(li, row, w.id);
    return li;
  }));
  if (!found.length) $('words').append(el('li', words.length ? '검색 결과가 없습니다.' : '단어 추가 메뉴에서 첫 단어를 등록해 보세요.', 'empty'));
  renderPicker();
}

/* ---------- 즐겨찾기와 밀기 ---------- */
function toggleFav(id) {
  if (commit(words.map(w => w.id === id ? { ...w, fav: !w.fav } : w))) render();
}
// 오른쪽으로 밀면 즐겨찾기, 왼쪽으로 밀면 삭제 (세로 스크롤은 그대로)
function addSwipe(li, row, id) {
  let start = null, dx = 0, dragged = false;
  const reset = () => { start = null; dx = 0; row.style.transform = ''; delete li.dataset.dir; };
  li.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    start = { x: e.clientX, y: e.clientY };
    dragged = false;
  };
  li.onpointermove = e => {
    if (!start) return;
    const x = e.clientX - start.x, y = e.clientY - start.y;
    if (!dragged) {
      if (Math.abs(x) < 10 || Math.abs(x) < Math.abs(y)) return;
      dragged = true;
      li.setPointerCapture(e.pointerId);
    }
    dx = Math.max(-120, Math.min(120, x));
    row.style.transform = `translateX(${dx}px)`;
    li.dataset.dir = dx > 0 ? 'fav' : 'del';
  };
  li.onpointerup = () => {
    const moved = dx;
    reset();
    if (moved >= 80) toggleFav(id);
    else if (moved <= -80) setTimeout(() => removeWord(id), 50);
  };
  li.onpointercancel = reset;
  // 밀기 직후에 상세 창이 열리지 않도록 클릭 차단
  li.addEventListener('click', e => { if (dragged) { e.stopPropagation(); e.preventDefault(); dragged = false; } }, true);
}

/* ---------- 추가, 삭제, 메모 ---------- */
$('addForm').onsubmit = e => {
  e.preventDefault();
  const en = $('en').value.trim(), ko = $('ko').value.trim();
  const say = text => $('addMsg').textContent = text;
  if (!en || !ko) return say('영어 단어와 한글 뜻을 모두 입력해 주세요.');
  if (words.some(w => norm(w.en) === norm(en))) return say(`'${en}'은(는) 이미 등록된 단어입니다.`);
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2);
  if (!commit([...words, { id, en, ko, memo: '' }])) return say('저장하지 못했습니다.');
  e.target.reset();
  $('en').focus();
  say(`'${en}'을(를) 추가했습니다.`);
  render();
};
function removeWord(id) {
  const w = words.find(x => x.id === id);
  if (!w || !confirm(`'${w.en}' 단어와 메모를 삭제할까요?`)) return;
  if (!commit(words.filter(x => x.id !== id))) return;
  picked.delete(id);
  if (currentId === id) $('detail').close();
  render();
}
function openDetail(id) {
  const w = words.find(x => x.id === id);
  currentId = id;
  $('dWord').textContent = w.en;
  $('dMeaning').textContent = w.ko;
  $('dMemo').value = w.memo || '';
  $('dMsg').textContent = '';
  $('detail').showModal();
}
const unsaved = () => $('dMemo').value !== (words.find(w => w.id === currentId)?.memo || '');
const mayClose = () => !unsaved() || confirm('저장하지 않은 메모가 있습니다. 닫을까요?');
$('save').onclick = () => {
  const memo = $('dMemo').value;
  const exists = words.some(w => w.id === currentId);
  const ok = exists && commit(words.map(w => w.id === currentId ? { ...w, memo } : w));
  $('dMsg').textContent = ok ? '메모를 저장했습니다.' : '저장하지 못했습니다. 메모를 복사해 두세요.';
};
$('dMemo').oninput = () => $('dMsg').textContent = '';
$('close').onclick = () => { if (mayClose()) $('detail').close(); };
$('detail').oncancel = e => { if (!mayClose()) e.preventDefault(); };
$('remove').onclick = () => removeWord(currentId);

/* ---------- 시험 범위 ---------- */
function renderPicker() {
  $('pickList').replaceChildren(...words.map(w => {
    const li = el('li'), label = el('label'), box = el('input'), pair = el('span', undefined, 'pair');
    box.type = 'checkbox';
    box.checked = picked.has(w.id);
    box.onchange = () => { box.checked ? picked.add(w.id) : picked.delete(w.id); updatePicked(); };
    pair.append(el('b', w.fav ? `★ ${w.en}` : w.en), el('span', w.ko));
    label.append(box, pair);
    li.append(label);
    return li;
  }));
  if (!words.length) $('pickList').append(el('li', '시험을 보려면 먼저 단어를 추가해 주세요.', 'empty'));
  updatePicked();
}
function updatePicked() {
  $('picked').textContent = `${picked.size}개 선택`;
  $('start').disabled = !picked.size;
  const favs = words.filter(w => w.fav).length;
  $('favStart').textContent = `★ 즐겨찾기만 시험 보기 (${favs}개)`;
  $('favStart').disabled = !favs;
}
$('all').onclick = () => { words.forEach(w => picked.add(w.id)); renderPicker(); };
$('none').onclick = () => { picked.clear(); renderPicker(); };

/* ---------- 시험 ---------- */
function panel(name) { ['setup', 'quiz', 'result'].forEach(id => $(id).hidden = id !== name); }
function startQuiz() {
  const range = words.filter(w => picked.has(w.id));
  if (!range.length) return panel('setup');
  // 시작 시점의 복사본을 사용해 원본 단어 데이터와 분리
  quiz = { range: range.map(w => ({ ...w })), queue: shuffle(range.map(w => ({ ...w }))), all: words.map(w => w.ko), index: 0, score: 0 };
  panel('quiz');
  ask();
}
// 보기: 시험 범위의 뜻을 먼저 쓰고, 부족할 때만 전체 단어에서 보충
function makeChoices(answer) {
  const used = new Set([norm(answer.ko)]);
  const choices = [answer.ko];
  for (const ko of [...shuffle(quiz.range.map(w => w.ko)), ...shuffle(quiz.all)]) {
    if (choices.length === 4) break;
    if (!used.has(norm(ko))) { used.add(norm(ko)); choices.push(ko); }
  }
  return shuffle(choices);
}
function ask() {
  const word = quiz.queue[quiz.index];
  quiz.selected = null;
  $('progress').textContent = `${quiz.index + 1} / ${quiz.queue.length} 문제`;
  $('question').textContent = word.en;
  const choices = makeChoices(word);
  $('notice').textContent = choices.length < 4 ? '서로 다른 뜻이 4개 미만이라 선지가 적게 표시됩니다.' : '';
  $('choices').replaceChildren(...choices.map(ko => {
    const b = el('button', ko);
    b.setAttribute('aria-pressed', 'false');
    b.onclick = () => {
      quiz.selected = b;
      [...$('choices').children].forEach(c => {
        c.classList.toggle('selected', c === b);
        c.setAttribute('aria-pressed', String(c === b));
      });
      $('check').disabled = false;
    };
    return b;
  }));
  $('feedback').hidden = $('next').hidden = true;
  $('check').hidden = false;
  $('check').disabled = true;
}
$('check').onclick = () => {
  const word = quiz.queue[quiz.index];
  const right = quiz.selected.textContent === word.ko;
  if (right) quiz.score++;
  [...$('choices').children].forEach(b => {
    b.disabled = true;
    if (b.textContent === word.ko) { b.classList.add('correct'); b.textContent = word.ko; }
    else if (b === quiz.selected) b.classList.add('wrong');
  });
  $('verdict').textContent = right ? '정답입니다!' : `틀렸습니다. 정답: ${word.ko}`;
  const latest = words.find(w => w.id === word.id) || word;
  $('quizMemo').textContent = latest.memo?.trim() ? latest.memo : '저장된 메모가 없습니다.';
  $('feedback').hidden = $('next').hidden = false;
  $('check').hidden = true;
  $('next').textContent = quiz.index + 1 < quiz.queue.length ? '다음 문제' : '결과 보기';
};
$('next').onclick = () => {
  if (++quiz.index < quiz.queue.length) return ask();
  const total = quiz.queue.length;
  $('score').textContent = `총 ${total}문제, 정답 ${quiz.score}개, 오답 ${total - quiz.score}개`;
  panel('result');
};
$('start').onclick = $('retry').onclick = startQuiz;
$('favStart').onclick = () => {
  picked.clear();
  words.filter(w => w.fav).forEach(w => picked.add(w.id));
  renderPicker();
  startQuiz();
};
$('reselect').onclick = () => panel('setup');
$('quit').onclick = () => { if (confirm('진행 중인 시험을 그만둘까요?')) panel('setup'); };

/* ---------- 시작 ---------- */
document.querySelectorAll('nav button').forEach(b => b.onclick = () => show(b.dataset.view));
$('search').oninput = render;
addEventListener('storage', e => { if (e.key === KEY) { load(); render(); } });   // 다른 탭의 변경 반영
load();
render();
show('list');
