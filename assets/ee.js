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
  if (['2020','2113'].includes(code)) return '전공기초';
  if (['2010','2030','2040','2050','2060','2111','3313','4610'].includes(code)) return '전공필수';
  if (['4423','4424','4473','4621'].includes(code)) return '전공선택(필수)';
  return code === '4626' ? '미확인' : '전공선택';
}

const codes = [...new Set(eeSections.map(row => row[0]))];
const courses = eeSections.map(([code, section, title, instructor, video, meetings]) => ({
  code, name: title + '-' + section, instructor, video, meetings, type: category(code),
  hue: (codes.indexOf(code) * 137 + 210) % 360,
  keywords: [title, aliases[code], instructor, 'EEE' + code + '-' + section].join(' '),
}));

const planner = document.querySelector('.ee');
const grid = planner.querySelector('.schedule');
const filters = planner.querySelectorAll('.filters button');
const field = planner.querySelector('select');
const search = planner.querySelector('input');
const mine = planner.querySelector('#mine');
const feedback = planner.querySelector('#feedback');
const chosen = new Set();
const days = planner.querySelector('.ee-days');
const periods = Math.max(8, ...courses.flatMap(c => c.meetings.map(m => m[2])));
grid.style.setProperty('--periods', periods);
for (const topic of Object.keys(topics)) field.add(new Option(topic, topic));

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function updateSelection() {
  const occupied = new Set();
  const conflicts = new Set();
  for (const course of chosen) {
    for (const [day, start, end] of course.meetings) {
      for (let i = start; i <= end; i++) {
        const slot = day + ' ' + i + '교시';
        if (occupied.has(slot)) conflicts.add(slot);
        occupied.add(slot);
      }
    }
  }
  mine.querySelector('b').textContent = chosen.size;
  feedback.classList.toggle('warning', conflicts.size > 0);
  feedback.textContent = conflicts.size ? '선택한 과목이 겹쳐요 · ' + [...conflicts].join(', ')
    : chosen.size ? '선택한 과목끼리 겹치는 시간이 없어요.' : '과목을 누르면 해당 수업의 모든 요일이 함께 선택돼요.';
}

function render() {
  const type = planner.querySelector('.filters [aria-pressed=true]').textContent;
  const normalize = s => s.toLowerCase().replace(/\s/g, '');
  const query = normalize(search.value);
  const visible = courses.filter(c =>
    (type === '전체' || c.type.startsWith(type)) && (!field.value || topics[field.value].includes(c.code))
    && normalize(c.keywords).includes(query)
    && (mine.ariaPressed !== 'true' || chosen.has(c)));
  updateSelection();
  planner.querySelector('#count').textContent = new Set(visible.map(c => c.code)).size + '과목 · ' + visible.length + '분반';
  planner.querySelector('#unscheduled').textContent = visible.filter(c => !c.meetings.length)
    .map(c => '시간 미정 · ' + c.name + ' ' + c.instructor).join(', ');
  grid.replaceChildren();
  days.replaceChildren();
  grid.scrollTo(0, 0);
  if (!visible.length) {
    grid.append(element('p', mine.ariaPressed === 'true' && !chosen.size
      ? '아직 선택한 과목이 없어요. ‘선택한 과목만’을 해제하고 과목을 골라 보세요.'
      : '조건에 맞는 과목이 없어요. 검색어나 필터를 바꿔 보세요.'));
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
    const ends = [];
    for (const {course,start,end,room} of slots.sort((a,b) => a.start - b.start)) {
      const free = ends.findIndex(last => last < start);
      const lane = free < 0 ? ends.length : free;
      ends[lane] = end;
      const card = document.createElement('button');
      card.style.gridColumn = lane + 1;
      card.dataset.section = course.name;
      card.style.gridRow = (start + 1) + ' / ' + (end + 2);
      card.style.setProperty('--hue', course.hue);
      card.ariaPressed = String(chosen.has(course));
      card.setAttribute('aria-label', [course.name, course.instructor, course.type, day, start === end ? start : start + '~' + end, '교시', room].join(' '));
      const extra = course.video ? ' +영상' : '';
      card.title = 'EEE' + course.code + ' · ' + course.name + ' · ' + course.type + extra;
      card.append(element('small', course.type + extra), element('b', course.name),
        element('span', [course.instructor, room].filter(Boolean).join(' ')));
      card.onclick = () => {
        if (chosen.has(course)) chosen.delete(course);
        else chosen.add(course);
        if (mine.ariaPressed === 'true') {
          render();
          mine.focus({preventScroll:true});
        } else {
          for (const item of grid.querySelectorAll('button')) {
            if (item.dataset.section === course.name) item.ariaPressed = String(chosen.has(course));
          }
          updateSelection();
        }
      };
      column.append(card);
    }
    column.style.setProperty('--lanes', Math.max(1, ends.length));
    grid.append(column);
    const jump = element('button', day + ' ' + slots.length);
    jump.disabled = !slots.length;
    jump.onclick = () => { grid.scrollLeft = column.offsetLeft - times.offsetWidth; };
    days.append(jump);
  }
  const first = grid.querySelector('button')?.parentElement;
  if (first) grid.scrollLeft = first.offsetLeft - times.offsetWidth;
}

for (const button of filters) button.onclick = () => {
  for (const option of filters) option.ariaPressed = String(option === button);
  render();
};
mine.onclick = () => {
  mine.ariaPressed = String(mine.ariaPressed !== 'true');
  if (mine.ariaPressed === 'true') {
    search.value = field.value = '';
    for (const option of filters) option.ariaPressed = String(option === filters[0]);
  }
  render();
};
field.onchange = search.oninput = render;
render();
