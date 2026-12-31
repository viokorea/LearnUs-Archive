'use strict';

const topics = {
  '회로·반도체': ['2010','2050','2112','3210','3510','3511','4625'],
  '컴퓨터·디지털': ['2020','2040','3530','3551'],
  '통신·신호': ['2060','3410','3430','4420','4624'],
  '제어·AI': ['3314','4110','4320','4626'],
  '전자기·전력': ['2030','3543','4140','4340','4350'],
  '실험·설계': ['2111','3313','4423','4424','4473','4610','4621','4625'],
  '바이오': ['3548'],
};
const aliases = {
  2010:'기회 기회이', 2020:'데구 자료구조', 2030:'공전자', 2040:'디논', 2050:'전회1',
  2060:'신시', 2111:'아실', 3210:'물전', 3313:'디실', 3314:'기인지 기계학습및패턴인식',
  3410:'확랜', 3510:'전회2', 3511:'디전', 3530:'컴구', 4110:'자율시스템강화학습',
  4420:'디신처', 4473:'임실', 4610:'종설',
};

function category(code) {
  if (['2010','2020','2030','2040','2050','2060','2111','3313','4610'].includes(code)) return '필수';
  if (['4423','4424','4473','4621'].includes(code)) return '4실';
  return code === '4626' ? '미확인' : '전선';
}

const codes = [...new Set(eeSections.map(row => row[0]))];
const courses = eeSections.map(([code, section, title, instructor, video, meetings]) => ({
  code, section, title, name: title + '-' + section, instructor: instructor || '교수 미정',
  video, meetings, type: category(code), id: code + '-' + section,
  hue: (codes.indexOf(code) * 137 + 210) % 360,
  keywords: [title, aliases[code], instructor, 'EEE' + code + '-' + section].join(' '),
}));

const planner = document.querySelector('.ee');
const grid = planner.querySelector('.schedule');
const filters = planner.querySelectorAll('.filters button');
const field = planner.querySelector('select');
const search = planner.querySelector('input[type=search]');
const mine = planner.querySelector('#mine');
const feedback = planner.querySelector('#feedback');
const days = planner.querySelector('.ee-days');
const list = planner.querySelector('#course-list');
const labs = planner.querySelector('#labs');
const past = planner.querySelector('#past');
const expand = planner.querySelector('#expand-list');
const periods = Math.max(8, ...courses.flatMap(c => c.meetings.map(m => m[2])));
grid.style.setProperty('--periods', periods);
for (const topic of Object.keys(topics)) field.add(new Option(topic, topic));

const storageKey = 'learnus-archive:ee:2027-1';
const warning = planner.querySelector('#storage-warning');
let saved;
try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch { warning.hidden = false; }
const chosen = new Set(courses.filter(c => saved?.chosen?.includes?.(c.id)));
const completed = new Set(codes.filter(code => saved?.completed?.includes?.(code)));
labs.checked = saved?.labs === true;

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({
      chosen: [...chosen].map(c => c.id), completed: [...completed], labs: labs.checked,
    }));
  } catch { warning.hidden = false; }
}

function hidden(c) {
  return completed.has(c.code) || (labs.checked && c.type === '4실');
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function range(start, end) {
  return start === end ? String(start) : start + '–' + end;
}

function toggleCourse(course) {
  if (chosen.has(course)) chosen.delete(course);
  else chosen.add(course);
  save();
  render(true);
}

function makeStack(day, first, last, options) {
  const stack = element('div', '', 'stack');
  stack.style.gridRow = (first + 1) + ' / ' + (last + 2);
  const selected = options.filter(m => chosen.has(m.course)).length;
  stack.classList.toggle('clash', selected > 1);
  const header = element('div', '', 'stack-head');
  const tag = element('small');
  const card = element('button', '', 'course-card');
  const counter = element('span');
  const label = day + ' ' + range(first, last) + '교시';
  let index = Math.max(0, options.findIndex(m => chosen.has(m.course)));
  function show(delta) {
    index = (index + delta + options.length) % options.length;
    const {course:c, start, end, room} = options[index];
    stack.style.setProperty('--hue', c.hue);
    stack.classList.toggle('picked', chosen.has(c));
    tag.textContent = selected > 1 ? '시간 겹침' : c.type + (c.video ? ' +영상' : '');
    counter.textContent = (index + 1) + '/' + options.length;
    card.dataset.course = c.id;
    card.ariaPressed = String(chosen.has(c));
    card.setAttribute('aria-label', [day, range(start,end) + '교시', c.name, c.instructor, room, c.type].join(' '));
    card.replaceChildren(element('b', c.name), element('span', c.instructor),
      element('small', range(start,end) + '교시 · ' + room));
    if (delta && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      card.animate([{transform:'translateX(' + (delta * 12) + 'px)',opacity:0.5},{}],{duration:150});
    }
  }
  header.append(tag);
  if (options.length > 1) {
    const prev = element('button','‹');
    const next = element('button','›');
    prev.setAttribute('aria-label', label + ' 이전 분반');
    next.setAttribute('aria-label', label + ' 다음 분반');
    prev.onclick = () => show(-1);
    next.onclick = () => show(1);
    header.append(prev, counter, next);
    stack.classList.add('multiple');
    card.onkeydown = e => {
      if (['ArrowLeft','ArrowRight'].includes(e.key)) {
        e.preventDefault();
        show(e.key === 'ArrowLeft' ? -1 : 1);
      }
    };
    let startX;
    card.onpointerdown = e => {
      startX = e.clientX;
      card.setPointerCapture(e.pointerId);
    };
    card.onpointerup = e => {
      if (Math.abs(e.clientX - startX) > 32) {
        show(e.clientX < startX ? 1 : -1);
        suppressClick = true;
      }
    };
  }
  let suppressClick = false;
  card.addEventListener('pointerdown', () => { suppressClick = false; });
  card.onclick = e => {
    if (suppressClick && e.detail) return;
    toggleCourse(options[index].course);
    grid.querySelector('[data-course="' + card.dataset.course + '"]')?.focus({preventScroll:true});
  };
  card.setAttribute('aria-live','polite');
  stack.append(header, card);
  show(0);
  return stack;
}

function renderList(matches, conflicts) {
  const focused = list.contains(document.activeElement) && document.activeElement.id;
  const top = list.scrollTop;
  list.replaceChildren();
  const groups = new Map();
  for (const c of matches) {
    if (!groups.has(c.code)) groups.set(c.code, []);
    groups.get(c.code).push(c);
  }
  for (const type of ['필수','4실','전선','미확인']) {
    const groupsOfType = [...groups.values()].filter(group => group[0].type === type);
    if (!groupsOfType.length) continue;
    list.append(element('h3', type + ' · ' + groupsOfType.length + '과목'));
    for (const group of groupsOfType) {
      const {code,title,hue} = group[0];
      const row = element('div','','subject');
      row.style.setProperty('--hue', hue);
      const done = element('input');
      done.type = 'checkbox';
      done.id = 'done-' + code;
      done.checked = completed.has(code);
      done.setAttribute('aria-label', title + ' 이미 들음');
      done.onchange = () => {
        if (done.checked) completed.add(code);
        else completed.delete(code);
        save();
        render(true);
      };
      const label = element('label');
      label.append(done,'이미 들음');
      row.append(element('b',title),label);
      list.append(row);
      for (const c of group) {
        const item = element('label','','section-choice');
        const box = element('input');
        box.type = 'checkbox';
        box.id = 'pick-' + c.id;
        box.checked = chosen.has(c) && !hidden(c);
        box.disabled = hidden(c);
        box.setAttribute('aria-label', c.name + ' ' + c.instructor + ' 선택');
        box.onchange = () => toggleCourse(c);
        const info = element('span', c.section + '분반 · ' + c.instructor);
        info.append(element('small', c.meetings.map(([d,a,b]) => d + range(a,b)).join(' · ') + (c.video ? ' +영상' : '')));
        item.append(box,info);
        if (conflicts.has(c)) item.append(element('em','겹침'));
        list.append(item);
      }
    }
  }
  if (!matches.length) list.append(element('p','조건에 맞는 과목이 없어요.'));
  list.scrollTop = top;
  if (focused) (document.getElementById(focused) || past).focus({preventScroll:true});
}

function render(keepPosition = false) {
  const type = planner.querySelector('.filters [aria-pressed=true]').textContent;
  const normalize = s => s.toLowerCase().replace(/\s/g, '');
  const query = normalize(search.value);
  const matches = courses.filter(c =>
    (type === '전체' || c.type === type) && (!field.value || topics[field.value].includes(c.code))
    && normalize(c.keywords).includes(query) && (past.ariaPressed === 'true' || !hidden(c)));
  const active = [...chosen].filter(c => !hidden(c));
  const visible = mine.ariaPressed === 'true' ? active : courses.filter(c =>
    active.includes(c) || (matches.includes(c) && !hidden(c)));
  const occupied = new Map();
  const conflicts = new Set();
  const overlaps = new Set();
  for (const c of active) {
    for (const [day, start, end] of c.meetings) {
      for (let i = start; i <= end; i++) {
        const slot = day + i;
        if (occupied.has(slot)) {
          conflicts.add(c);
          conflicts.add(occupied.get(slot));
          overlaps.add(slot);
        }
        occupied.set(slot,c);
      }
    }
  }
  mine.querySelector('b').textContent = active.length;
  feedback.classList.toggle('warning', conflicts.size > 0);
  feedback.textContent = conflicts.size ? '시간 겹침 · ' + [...overlaps].join(', ')
    : active.length ? '선택한 분반끼리 겹치는 시간이 없어요.' : '화살표로 분반을 넘기고 원하는 수업을 체크하세요.';
  planner.querySelector('#count').textContent = new Set(matches.map(c => c.code)).size + '과목 · ' + matches.length + '분반';
  renderList(matches, conflicts);
  const {scrollTop, scrollLeft} = grid;
  grid.replaceChildren();
  days.replaceChildren();
  if (!visible.length) {
    grid.append(element('p', mine.ariaPressed === 'true' ? '목록에서 원하는 분반을 체크하세요.' : '표시할 수업이 없어요.'));
    return;
  }
  const times = document.createElement('div');
  times.append(element('strong', '교시'));
  for (let i = 1; i <= periods; i++) times.append(element('span', i + '교시\n' + (i + 8) + '시'));
  grid.append(times);
  for (const day of '월화수목금') {
    const column = document.createElement('div');
    column.append(element('strong', day));
    const slots = visible.flatMap(course => course.meetings
      .filter(m => m[0] === day).map(([,start,end,room]) => ({course,start,end,room})));
    // Merge adjacent periods only while the entire set of alternatives is unchanged.
    for (let i = 1; i <= periods; i++) {
      const options = slots.filter(m => m.start <= i && i <= m.end);
      if (!options.length) continue;
      const first = i;
      while (i < periods && !slots.some(m => m.end === i || m.start === i + 1)) i++;
      column.append(makeStack(day, first, i, options));
    }
    grid.append(column);
    const jump = element('button', day + ' ' + slots.length);
    jump.disabled = !slots.length;
    jump.onclick = () => { grid.scrollLeft = column.offsetLeft - times.offsetWidth; };
    days.append(jump);
  }
  const firstColumn = grid.querySelector('.stack').parentElement;
  grid.scrollTo(keepPosition ? scrollLeft : firstColumn.offsetLeft - times.offsetWidth, keepPosition ? scrollTop : 0);
}

for (const button of filters) button.onclick = () => {
  for (const option of filters) option.ariaPressed = String(option === button);
  render();
};
for (const button of [mine,past]) button.onclick = () => {
  button.ariaPressed = String(button.ariaPressed !== 'true');
  render();
};
labs.onchange = () => { save(); render(); };
function showCatalog(open) {
  expand.ariaExpanded = String(open);
  planner.querySelector('#catalog').hidden = !open;
}
expand.onclick = () => showCatalog(expand.ariaExpanded !== 'true');
showCatalog(!matchMedia('(max-width:960px)').matches);
field.onchange = search.oninput = () => { list.scrollTop = 0; render(); };
render();
