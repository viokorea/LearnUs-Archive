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
const includeLabs = planner.querySelector('#include-labs');
const feedback = planner.querySelector('#feedback');
const saveImage = planner.querySelector('#save-image');
const days = planner.querySelector('.ee-days');
const list = planner.querySelector('#course-list');
const labs = planner.querySelector('#labs');
const stepButtons = planner.querySelectorAll('.steps button');
const setup = planner.querySelector('#setup');
const timetable = planner.querySelector('#timetable');
const expand = planner.querySelector('#expand-list');
const periods = Math.max(8, ...courses.flatMap(c => c.meetings.map(m => m[2])));
grid.style.setProperty('--periods', periods);
for (const topic of Object.keys(topics)) field.add(new Option(topic, topic));

const storageKey = 'learnus-archive:ee:2027-1';
const warning = planner.querySelector('#storage-warning');
let saved;
try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch { warning.hidden = false; }
// A single section per course, and a single lab across the fourth-year lab group.
function choiceKey(c) {
  return c.type === '4실' ? '4실' : c.code;
}

const chosen = new Map();
// Older schedules allowed several alternatives. Keep the most recent pick.
for (const id of Array.isArray(saved?.chosen) ? saved.chosen : []) {
  const c = courses.find(course => course.id === id);
  if (c) chosen.set(choiceKey(c), c);
}

function isChosen(c) {
  return chosen.get(choiceKey(c)) === c;
}
const completed = new Set(codes.filter(code => saved?.completed?.includes?.(code)));
let labsDone = saved?.labs === true;
let finished = saved?.finished === true;
includeLabs.checked = saved?.includeLabs === true;

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({
      chosen: [...chosen.values()].map(c => c.id), completed: [...completed], labs: labsDone, finished,
      includeLabs: includeLabs.checked,
    }));
  } catch { warning.hidden = false; }
}

function hidden(c) {
  return completed.has(c.code) || (labsDone && c.type === '4실');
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
  if (inspecting === course) {
    expandedDay = returnView.day;
    inspecting = null;
  }
  const key = choiceKey(course);
  if (isChosen(course)) chosen.delete(key);
  else chosen.set(key, course);
  save();
  render(true);
}

// One slide per course and meeting time.
function groupMeetings(slots) {
  const groups = new Map();
  for (const slot of slots) {
    const key = [slot.course.code, slot.start, slot.end].join(':');
    if (!groups.has(key)) groups.set(key, {start:slot.start, end:slot.end, sections:[]});
    groups.get(key).sections.push(slot);
  }
  return [...groups.values()];
}

function dayGroups(courses, day) {
  return groupMeetings(courses.flatMap(course => course.meetings
    .filter(m => m[0] === day).map(([,start,end,room]) => ({course,start,end,room}))));
}

function arrange(groups) {
  const lanes = [];
  for (const group of groups.sort((a,b) => a.start - b.start)) {
    let lane = lanes.findIndex(end => end < group.start);
    if (lane < 0) lane = lanes.length;
    lanes[lane] = group.end;
    group.lane = lane;
  }
  return Math.max(1,lanes.length);
}

// Place all meetings of a section together. Identical meetings of parallel
// sections share a card, even when their other meeting times differ.
function weekLayout(ordered) {
  const occupied = new Map();
  const front = new Set();
  for (const course of ordered) {
    const blocks = course.meetings.map(([day,start,end]) => ({
      key: [course.code, day, start, end].join(':'),
      slots: Array.from({length:end - start + 1}, (_,i) => day + (start + i)),
    }));
    if (blocks.some(b => b.slots.some(s => occupied.has(s) && occupied.get(s) !== b.key))) continue;
    front.add(course);
    for (const b of blocks) for (const s of b.slots) occupied.set(s,b.key);
  }
  return front;
}

// Draw from meeting data so scrolling and the current viewport never crop the PNG.
async function downloadTimetable(rows, day, selected) {
  await document.fonts.ready;
  const columns = [...(day || '월화수목금')].map(name => {
    const groups = dayGroups(rows, name);
    return {name, groups, lanes:arrange(groups)};
  });
  const lanes = columns.reduce((sum,col) => sum + col.lanes, 0);
  const unit = Math.max(218, Math.ceil(760 / lanes));
  const last = Math.max(9,...columns.flatMap(col => col.groups.map(g => g.end)));
  const left = 104, top = 152, row = 110;
  const width = left + unit * lanes + 32, height = top + last * row + 72;
  const canvas = document.createElement('canvas');
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext('2d');
  ctx.scale(2,2);
  function rect(x,y,w,h,color,radius = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x,y,w,h,radius);
    ctx.fill();
  }
  function text(value,x,y,size,color,weight = 500,maxWidth = width) {
    ctx.font = weight + ' ' + size + 'px "Pretendard Variable", sans-serif';
    ctx.fillStyle = color;
    ctx.fillText(value,x,y,maxWidth);
  }
  const ink = '#182334', muted = '#56667b', line = '#dce3ed';
  rect(0,0,width,height,'#ffffff');
  text(planner.querySelector('.semester').textContent,32,39,17,'#2563eb',700);
  text(planner.querySelector('h1').textContent,32,79,30,ink,750);
  ctx.textAlign = 'right';
  text(selected ? '선택한 과목' : '미리보기',width-32,78,16,muted);
  ctx.textAlign = 'center';
  rect(32,top-48,width-64,48,'#f2f5fa',8);
  text('교시',68,top-18,15,muted);
  for (let i = 0; i <= last; i++) {
    const y = top + i * row;
    rect(32,y,width-64,1,line);
    if (i === last) break;
    text(i+1,68,y+48,18,ink,650);
    text((9+i)+':00',68,y+71,14,muted);
  }
  let x = left;
  for (const col of columns) {
    ctx.textAlign = 'center';
    text(col.name+'요일',x+col.lanes*unit/2,top-18,17,ink,650);
    ctx.textAlign = 'left';
    rect(x,top,1,last*row,line);
    for (const {sections,start,end,lane} of col.groups) {
      const c = sections[0].course;
      const bx = x + lane*unit + 5, by = top + (start-1)*row + 5;
      const color = 'hsl(' + c.hue + ' 58% 29%)';
      rect(bx,by,unit-10,(end-start+1)*row-10,'hsl(' + c.hue + ' 75% 93%)',9);
      text(c.title,bx+11,by+25,17,color,750,unit-32);
      text(c.type + ' · ' + range(start,end) + '교시',bx+11,by+46,13,color);
      sections.forEach(({course,room},i) => {
        const info = [course.section+'분반',course.instructor,room,course.video ? '+영상' : ''].join(' ');
        text(info,bx+11,by+68+i*20,14,color,550,unit-32);
      });
    }
    x += col.lanes*unit;
  }
  text(planner.querySelector('#timetable summary').textContent.trim(),32,height-30,15,muted);
  canvas.toBlob(blob => {
    if (!blob) {
      feedback.textContent = '이미지를 저장하지 못했어요. 다시 시도해 주세요.';
      return;
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = '전기전자_2027-1_' + (day ? day+'요일' : '주간') + '.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  },'image/png');
}

let expandedDay = '';
let preview = new Set();
let inspecting = null;
let returnView;
const endPreview = planner.querySelector('#end-preview');

function inspect(course) {
  if (inspecting === course) return closeInspection();
  if (!inspecting) returnView = {day:expandedDay, left:grid.scrollLeft, top:grid.scrollTop};
  inspecting = course;
  expandedDay = '';
  render(true);
  const first = grid.querySelector('.inspected');
  if (first) grid.scrollTo(Math.max(0,first.offsetLeft - 52), Math.max(0,first.offsetTop - 46));
  if (matchMedia('(max-width:960px)').matches) endPreview.scrollIntoView({block:'start'});
}

function closeInspection() {
  const id = inspecting.id;
  expandedDay = returnView.day;
  inspecting = null;
  render(true);
  grid.scrollTo(returnView.left,returnView.top);
  document.getElementById('view-' + id)?.focus({preventScroll:true});
}
endPreview.onclick = closeInspection;

function drawDay(column, day, groups, overlaps, front, bringForward) {
  column.replaceChildren(element('strong', expandedDay ? day + '요일 · 전체 수업' : day));
  const sideBySide = expandedDay || inspecting;
  if (sideBySide) column.style.setProperty('--lanes', arrange(groups));
  for (const current of groups) {
    const sections = current.sections.filter(s => sideBySide || front.has(s.course));
    if (!sections.length) continue;
    const {start:first, end:last} = current;
    const options = sideBySide ? [current] : groups.filter(g => g.start <= last && g.end >= first);
    const index = options.indexOf(current);
    const stack = element('div', '', 'stack');
    stack.style.gridRow = (first + 1) + ' / ' + (last + 2);
    if (sideBySide) stack.style.gridColumn = current.lane + 1;
    const course = sections[0].course;
    stack.classList.toggle('inspected', course === inspecting);
    stack.style.setProperty('--hue', course.hue);
    stack.classList.toggle('picked', sections.some(s => isChosen(s.course)));
    let clash = false;
    for (let i = first; i <= last; i++) {
      if (overlaps.has(day + i) && (course === inspecting || sections.some(s => isChosen(s.course)))) clash = true;
    }
    stack.classList.toggle('clash', clash);
    const header = element('div', '', 'stack-head');
    header.append(element('small', clash ? '시간 겹침' : course.type));
    stack.append(header);
    const label = day + ' ' + range(first,last) + '교시';

    function slide(delta) {
      const next = options[(index + delta + options.length) % options.length];
      bringForward(next.sections.map(s => s.course));
      const target = column.querySelector('[data-course="' + next.sections[0].course.id + '"]');
      const block = target.closest('.stack');
      (block.querySelector(delta > 0 ? '.forward' : '.previous') || target).focus({preventScroll:true});
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        block.animate([{transform:'translateX(' + (delta * 10) + 'px)',opacity:0.55},{}],{duration:150});
      }
    }

    if (options.length > 1) {
      const prev = element('button','‹','previous');
      const next = element('button','›','forward');
      prev.setAttribute('aria-label', label + ' 이전 과목');
      next.setAttribute('aria-label', label + ' 다음 과목');
      prev.onclick = () => slide(-1);
      next.onclick = () => slide(1);
      header.append(prev, element('span', (index + 1) + '/' + options.length), next);
      stack.classList.add('multiple');
      stack.onkeydown = e => {
        if (['ArrowLeft','ArrowRight'].includes(e.key)) {
          e.preventDefault();
          slide(e.key === 'ArrowLeft' ? -1 : 1);
        }
      };
      let startX;
      stack.onpointerdown = e => {
        if (header.contains(e.target)) return;
        startX = e.clientX;
        e.target.setPointerCapture(e.pointerId);
      };
      stack.onpointerup = e => {
        if (startX !== undefined && Math.abs(e.clientX - startX) > 32) slide(e.clientX < startX ? 1 : -1);
        startX = undefined;
      };
      stack.onpointercancel = () => { startX = undefined; };
    }
    const body = element('div','','course-card');
    body.append(element('b', course.title));
    const multi = sections.length > 1;
    body.classList.toggle('sections',multi);
    if (multi) body.append(element('small', range(first,last) + '교시'));
    for (const {course:c,room} of sections) {
      const button = element('button','','section-button');
      button.dataset.course = c.id;
      button.ariaPressed = String(isChosen(c));
      button.setAttribute('aria-label', [label, c.name, c.instructor, room, c.type].join(' '));
      button.append(element('span', c.section + ' ' + c.instructor),
        element('small', (multi ? '' : range(first,last) + '교시 · ') + room + (c.video ? ' +영상' : '')));
      button.onclick = () => {
        toggleCourse(c);
        const selector = '[data-course="' + c.id + '"]';
        (grid.querySelector('[data-day="' + day + '"] ' + selector) || document.getElementById('pick-' + c.id))?.focus({preventScroll:true});
      };
      body.append(button);
    }
    stack.append(body);
    column.append(stack);
  }
}

const folds = new Map();

function disclosure(key, heading, defaultOpen) {
  const panel = element('details');
  panel.open = folds.get(key) ?? defaultOpen;
  panel.append(heading);
  panel.ontoggle = () => {
    if (panel.isConnected) folds.set(key, panel.open);
  };
  return panel;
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
    const heading = element('summary', type + ' · ' + groupsOfType.length + '과목','group-title');
    const categoryPanel = disclosure(type, heading, true);
    list.append(categoryPanel);
    for (const group of groupsOfType) {
      const {code,title,hue} = group[0];
      const row = element('summary','','subject');
      row.style.setProperty('--hue', hue);
      const picked = group.find(isChosen);
      const status = picked ? '✓ ' + picked.section + '분반' : group.length + '개 분반';
      const caption = element('small', conflicts.has(picked) ? status + ' · 겹침' : status);
      caption.classList.toggle('warning', conflicts.has(picked));
      row.append(element('b',title),caption);
      const panel = disclosure(code, row, !!search.value.trim());
      categoryPanel.append(panel);
      for (const c of group) {
        const item = element('label','','section-choice');
        const box = element('input');
        box.type = 'checkbox';
        box.id = 'pick-' + c.id;
        box.checked = isChosen(c);
        box.setAttribute('aria-label', c.name + ' ' + c.instructor + ' 선택');
        box.onchange = () => toggleCourse(c);
        const info = element('span', c.section + '분반 · ' + c.instructor);
        info.append(element('small', c.meetings.map(([d,a,b]) => d + range(a,b)).join(' · ') + (c.video ? ' +영상' : '')));
        item.append(box,info);
        if (conflicts.has(c)) item.append(element('em','겹침'));
        const view = element('button', c === inspecting ? '닫기' : '보기','view-section');
        view.id = 'view-' + c.id;
        view.ariaPressed = String(c === inspecting);
        view.setAttribute('aria-label', c.name + ' 시간표 미리보기');
        view.onclick = () => inspect(c);
        const line = element('div','','section-line');
        line.append(item,view);
        panel.append(line);
      }
    }
  }
  if (!matches.length) list.append(element('p','조건에 맞는 과목이 없어요.'));
  list.scrollTop = top;
  if (focused) (document.getElementById(focused) || search).focus({preventScroll:true});
}

function render(keepPosition = false) {
  const type = planner.querySelector('.filters [aria-pressed=true]').textContent;
  const normalize = s => s.toLowerCase().replace(/\s/g, '');
  const query = normalize(search.value);
  const active = [...chosen.values()].filter(c => !hidden(c));
  const locked = new Set(active.map(choiceKey));
  const matches = courses.filter(c =>
    (!locked.has(choiceKey(c)) || isChosen(c)) &&
    (type === '전체' || c.type === type) && (!field.value || topics[field.value].includes(c.code))
    && normalize(c.keywords).includes(query) && !hidden(c));
  // Keep labs discoverable in the catalog without filling the week with long blocks.
  const onlySelected = mine.ariaPressed === 'true';
  if (inspecting && !matches.includes(inspecting)) {
    expandedDay = returnView.day;
    inspecting = null;
  }
  endPreview.hidden = !inspecting;
  mine.hidden = !!inspecting;
  days.hidden = !!inspecting;
  const previewLabs = includeLabs.checked || type === '4실';
  includeLabs.parentElement.hidden = !!inspecting || onlySelected || type === '4실' || locked.has('4실')
    || !matches.some(c => c.type === '4실');
  const visible = inspecting ? [...new Set([inspecting,...active])] : onlySelected ? active : courses.filter(c =>
    active.includes(c) || (matches.includes(c) && (c.type !== '4실' || previewLabs)));
  saveImage.title = active.length ? '선택한 과목의 주간 시간표 저장' : '현재 시간표 저장';
  saveImage.disabled = !active.length && !visible.some(c => !expandedDay || c.meetings.some(m => m[0] === expandedDay));
  saveImage.onclick = () => {
    const rows = active.length ? active : expandedDay || inspecting ? visible : [...preview];
    downloadTimetable(rows, active.length ? '' : expandedDay, active.length > 0);
  };
  const occupied = new Map();
  const conflicts = new Set();
  const overlaps = new Set();
  for (const c of inspecting ? visible : active) {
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
  planner.querySelector('#pick-guide').hidden = !!inspecting || active.length > 0;
  feedback.classList.toggle('warning', conflicts.size > 0);
  feedback.textContent = conflicts.size ? '시간 겹침 · ' + [...overlaps].join(', ')
    : inspecting ? inspecting.name + ' · ' + inspecting.instructor : active.length > 1 ? '시간 겹침 없음' : '';
  planner.querySelector('#count').textContent = new Set(matches.map(c => c.code)).size + '과목 · ' + matches.length + '분반';
  renderList(matches, conflicts);
  const {scrollTop, scrollLeft} = grid;
  grid.replaceChildren();
  days.replaceChildren();
  if (!visible.length) {
    grid.append(element('p', onlySelected ? '목록에서 원하는 분반을 체크하세요.'
      : matches.length ? '‘4실 포함’을 켜거나 목록에서 원하는 실험을 선택하세요.' : '표시할 수업이 없어요.'));
    return;
  }
  const times = document.createElement('div');
  times.append(element('strong', '교시'));
  for (let i = 1; i <= periods; i++) times.append(element('span', i + '교시\n' + (i + 8) + '시'));
  grid.append(times);
  grid.classList.toggle('expanded', !!expandedDay);
  grid.classList.toggle('inspecting', !!inspecting);
  const columns = [];
  function drawWeek(priority = []) {
    const order = new Set([...priority, ...active, ...visible.filter(c => preview.has(c)), ...visible]);
    if (!expandedDay && !inspecting) preview = weekLayout(order);
    for (const {column,day,groups} of columns) {
      drawDay(column, day, groups, overlaps, preview, drawWeek);
    }
  }
  function addView(day, text) {
    const button = element('button', text);
    button.ariaPressed = String(day === expandedDay);
    button.onclick = () => {
      expandedDay = day;
      render(true);
      grid.scrollLeft = 0;
      days.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    };
    days.append(button);
  }
  addView('', '주간');
  for (const day of '월화수목금') {
    const column = document.createElement('div');
    column.dataset.day = day;
    const groups = dayGroups(visible,day);
    addView(day, day + ' ' + groups.reduce((sum,g) => sum + g.sections.length,0));
    if (expandedDay && expandedDay !== day) continue;
    columns.push({column,day,groups});
    grid.append(column);
  }
  drawWeek();
  if (expandedDay && !columns[0].groups.length) {
    grid.replaceChildren(element('p',expandedDay + '요일에 해당하는 수업이 없어요.'));
  }
  const firstColumn = grid.querySelector('.stack')?.parentElement || times;
  grid.scrollTo(keepPosition ? scrollLeft : firstColumn.offsetLeft - times.offsetWidth, keepPosition ? scrollTop : 0);
}

for (const button of filters) button.onclick = () => {
  for (const option of filters) option.ariaPressed = String(option === button);
  render();
};
mine.onclick = () => {
  mine.ariaPressed = String(mine.ariaPressed !== 'true');
  render();
};
includeLabs.onchange = () => { save(); render(true); };
function showCatalog(open) {
  expand.ariaExpanded = String(open);
  planner.querySelector('#catalog').hidden = !open;
}
expand.onclick = () => showCatalog(expand.ariaExpanded !== 'true');
planner.querySelector('#find-first').onclick = () => {
  showCatalog(true);
  search.focus({preventScroll:true});
  search.scrollIntoView({block:'center'});
};
showCatalog(!matchMedia('(max-width:960px)').matches);
field.onchange = search.oninput = () => { folds.clear(); list.scrollTop = 0; render(); };

const question = setup.querySelector('#question');
const back = setup.querySelector('#back');
const next = setup.querySelector('#next');
const cancelSetup = setup.querySelector('#cancel-setup');
const checks = new Map();
let step;

// Keep edits in the form until the user finishes all steps.
for (const code of codes) {
  const {title,type} = courses.find(c => c.code === code);
  if (type === '미확인') continue;
  const group = {'필수':'required-list','전선':'elective-list','4실':'lab-list'}[type];
  const label = element('label');
  const input = element('input');
  input.type = 'checkbox';
  input.setAttribute('aria-label', title + ' 이수');
  checks.set(code,input);
  const name = element('span', title);
  name.append(element('small', 'EEE' + code));
  label.append(input,name);
  setup.querySelector('#' + group).append(label);
}

function updateProgress() {
  const count = codes.filter(code => checks.get(code)?.checked ||
    (labs.checked && category(code) === '4실')).length;
  setup.querySelector('#progress').textContent = '총 ' + count + '과목 제외';
}

const steps = [
  ['required-step', '이미 들은 전공필수와 4실을 체크해 주세요',
    '체크한 과목은 시간표에서 숨겨요. 들은 과목이 없으면 그대로 넘어가세요. 전공기초인 데이터구조도 이 단계에 포함돼요.', '전공선택으로'],
  ['elective-list', '이미 들은 전공선택을 체크해 주세요',
    '이번 학기 예상 시간표에 있는 전선만 모았어요.', '시간표 보기'],
];

function markStep(number) {
  step = number;
  stepButtons.forEach((button, i) => {
    button.disabled = i + 1 >= step;
    if (i + 1 === step) button.setAttribute('aria-current','step');
    else button.removeAttribute('aria-current');
  });
}

function showStep(number, focus = true) {
  markStep(number);
  const first = step === 1;
  setup.hidden = false;
  timetable.hidden = true;
  const [panel, title, hint, action] = steps[step - 1];
  question.textContent = title;
  setup.querySelector('#hint').textContent = hint;
  for (const [id] of steps) setup.querySelector('#' + id).hidden = id !== panel;
  back.hidden = first;
  cancelSetup.hidden = !finished || !first;
  next.textContent = action;
  updateProgress();
  if (focus) {
    question.focus({preventScroll:true});
    planner.scrollIntoView({block:'start'});
  }
}

function openSetup(focus, number = 1) {
  for (const [code,input] of checks) input.checked = completed.has(code);
  labs.checked = labsDone;
  showStep(number,focus);
}

function showTimetable(focus = true) {
  setup.hidden = true;
  timetable.hidden = false;
  markStep(steps.length + 1);
  render();
  if (focus) {
    mine.focus({preventScroll:true});
    planner.scrollIntoView({block:'start'});
  }
}

setup.onchange = updateProgress;
stepButtons.forEach((button, i) => {
  button.onclick = () => {
    if (setup.hidden) openSetup(true, i + 1);
    else showStep(i + 1);
  };
});
back.onclick = () => showStep(step - 1);
cancelSetup.onclick = () => showTimetable();
next.onclick = () => {
  if (step < steps.length) return showStep(step + 1);
  for (const [code,input] of checks) {
    if (input.checked) completed.add(code);
    else completed.delete(code);
  }
  labsDone = labs.checked;
  finished = true;
  save();
  showTimetable();
};
if (finished) showTimetable(false);
else openSetup(false);
