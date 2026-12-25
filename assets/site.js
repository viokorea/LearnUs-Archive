'use strict';

// The GitHub Pages domain is shared by this user's projects.
const themeKey = 'learnus-archive:site-theme';
const themeButton = document.querySelector('#theme');
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
let choice;
try {
  const saved = localStorage.getItem(themeKey);
  if (saved === 'light' || saved === 'dark') choice = saved;
} catch { /* Storage may be disabled. */ }

function setTheme() {
  const theme = choice || (darkQuery.matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = theme;
  themeButton.setAttribute('aria-label', theme === 'dark' ? '라이트 모드로 변경' : '다크 모드로 변경');
  themeButton.hidden = false;
}
setTheme();
darkQuery.addEventListener('change', setTheme);
themeButton.addEventListener('click', () => {
  choice = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  try { localStorage.setItem(themeKey, choice); } catch { /* Keep it in this tab. */ }
  setTheme();
});

function openAnswer() {
  const detail = document.getElementById(location.hash.slice(1));
  if (detail?.tagName === 'DETAILS') detail.open = true;
}
window.addEventListener('hashchange', openAnswer);
openAnswer();

const get = id => document.getElementById(id);
const all = selector => Array.from(document.querySelectorAll(selector));
const zoom = get('zoom');
const viewport = zoom.querySelector('.modal-body');
const magnified = viewport.querySelector('img');
let pictures = [], selected = 0;

function resizePicture(large) {
  viewport.classList.toggle('enlarged', large);
  zoom.classList.toggle('with-overview', large && !!pictures[selected].closest('[data-shot]'));
  get('zoom-size').setAttribute('aria-pressed', String(large));
  get('zoom-size').setAttribute('aria-label', large ? '한눈에 보기' : '더 크게 보기');
  const target = viewport.querySelector('.spot:not([hidden])');
  requestAnimationFrame(() => {
    const style = target ? getComputedStyle(target.parentElement) : null;
    const point = (offset, size) => style && large ?
      (parseFloat(style.getPropertyValue(offset)) + parseFloat(style.getPropertyValue(size)) / 2) / 100 : 0;
    viewport.scrollLeft = magnified.clientWidth * point('--x', '--w') - viewport.clientWidth / 2;
    viewport.scrollTop = magnified.clientHeight * point('--y', '--h') - viewport.clientHeight / 2;
  });
}

function updateArrows(prev, next, index, total) {
  const focus = document.activeElement;
  prev.disabled = index === 0;
  next.disabled = index === total - 1;
  if (focus === prev && prev.disabled && !next.disabled) next.focus({ preventScroll: true });
  if (focus === next && next.disabled && !prev.disabled) prev.focus({ preventScroll: true });
}

function showPicture(i) {
  if (i < 0 || i >= pictures.length) return;
  selected = i;
  const picture = pictures[i];
  magnified.alt = picture.alt;
  magnified.width = Number(picture.getAttribute('width'));
  magnified.height = Number(picture.getAttribute('height'));
  magnified.src = picture.src;
  const source = picture.closest('[data-shot]');
  const wrapper = magnified.parentElement;
  if (source) {
    const overview = zoom.querySelector('.overview');
    wrapper.dataset.shot = overview.dataset.shot = source.dataset.shot;
    const mini = overview.querySelector('img');
    mini.width = magnified.width;
    mini.height = magnified.height;
    mini.src = picture.src;
    zoom.querySelector('.zoom-caption').textContent = picture.alt;
  } else delete wrapper.dataset.shot;
  wrapper.querySelector('.spot').hidden = !source?.querySelector('.spot');
  const single = pictures.length === 1;
  const gallery = all('[data-screen]');
  if (gallery.length) showScreen(source.dataset.shot);
  get('zoom-label').textContent = (gallery.length ? '예시 화면' : '사용 방법') + '  ' + (i + 1) + ' / ' + pictures.length;
  get('zoom-prev').hidden = get('zoom-next').hidden = single;
  updateArrows(get('zoom-prev'), get('zoom-next'), i, pictures.length);
  resizePicture(viewport.classList.contains('enlarged'));
}

for (const trigger of all('[data-zoom]')) {
  trigger.addEventListener('click', () => {
    pictures = all('.screenshot img');
    const image = trigger.querySelector('img:not([hidden])');
    viewport.classList.toggle('enlarged', window.innerWidth < 720);
    zoom.showModal();
    showPicture(pictures.indexOf(image));
    get('zoom-close').focus({ preventScroll: true });
  });
}
get('zoom-size').onclick = () => resizePicture(!viewport.classList.contains('enlarged'));
get('zoom-prev').onclick = () => showPicture(selected - 1);
get('zoom-next').onclick = () => showPicture(selected + 1);
get('zoom-close').onclick = () => zoom.close();
zoom.addEventListener('close', () => {
  // The opener can be hidden if a different screen was selected inside the dialog.
  document.querySelector('.snapshot [data-shot]:not([hidden])')?.focus({ preventScroll: true });
});
zoom.addEventListener('keydown', event => {
  if (event.target === viewport && viewport.classList.contains('enlarged')) return;
  if (event.key === 'ArrowRight') showPicture(selected + 1);
  if (event.key === 'ArrowLeft') showPicture(selected - 1);
});
zoom.addEventListener('click', event => {
  if (event.target !== zoom) return;
  const bounds = zoom.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) zoom.close();
});

// The gallery only swaps static captures. All interactions with the course data are in the desktop app.
function showScreen(key) {
  for (const image of all('.snapshot [data-shot]')) image.hidden = key !== image.dataset.shot;
  for (const button of all('[data-screen]')) button.setAttribute('aria-pressed', String(key === button.dataset.screen));
}

function offerLink() {
  document.querySelector('.mobile-share').hidden = false;
  const url = get('site-url');
  const status = get('mobile-note');
  get('copy-link').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(url.value);
      status.textContent = '링크를 복사했어요. 나에게 보낸 후 컴퓨터에서 열어 주세요.';
      url.hidden = true;
    } catch {
      status.textContent = '아래 주소를 길게 눌러 복사한 후 컴퓨터에서 열어 주세요.';
      url.hidden = false;
      url.focus();
      url.select();
    }
  });
}

// Prefer the user's desktop OS locally. Never replace the other installer's URL.
const movie = get('walkthrough');
if (movie) {
  const platform = navigator.userAgentData?.platform || navigator.platform;
  const touchMac = /^Mac/i.test(platform) && navigator.maxTouchPoints > 1;
  const os = /^Mac/i.test(platform) && !touchMac ? 'macos' : /^Win/i.test(platform) ? 'windows' : '';
  if (touchMac || navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod/.test(navigator.userAgent)) {
    offerLink();
  } else if (os) {
    document.documentElement.dataset.os = os;
    const primary = document.querySelector('[data-platform="' + os + '"]');
    if (os === 'macos') get('release').prepend(get('macos'));
    const again = get('download-again');
    again.href = primary.href;
    again.querySelector('span').textContent = primary.textContent.trim();
    const top = document.querySelector('.top-download');
    top.href = primary.href;
    top.setAttribute('aria-label', primary.textContent.trim());
    top.title = primary.textContent.trim();
  }
  document.querySelector('.gallery-nav').hidden = false;
  for (const button of all('[data-screen]')) {
    button.addEventListener('click', () => showScreen(button.dataset.screen));
  }
  setupWalkthrough(movie);
}

function setupWalkthrough(video) {
  const player = video.closest('.player');
  const controls = player.querySelector('.controls');
  const play = get('play');
  const full = get('full');
  const slider = get('timeline');
  const chapters = all('[data-time]');
  const chapterList = document.querySelector('.chapters');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const stamp = time => Math.floor(time / 60) + ':' + String(Math.floor(time % 60)).padStart(2, '0');
  let started = false;
  let pendingTime;

  function sync() {
    const now = pendingTime ?? video.currentTime;
    const length = Number.isFinite(video.duration) ? video.duration : Number(slider.max);
    slider.max = String(length);
    slider.value = String(now);
    slider.setAttribute('aria-valuetext', stamp(now) + ' / ' + stamp(length));
    get('elapsed').textContent = stamp(now) + ' / ' + stamp(length);
    player.classList.toggle('playing', !video.paused && !video.ended);
    player.classList.toggle('ended', video.ended);
    play.setAttribute('aria-label', video.ended ? '사용 영상 다시 보기' : video.paused ? '사용 영상 재생' : '사용 영상 일시 정지');
    const active = chapters.filter(button => Number(button.dataset.time) <= now).pop();
    for (const button of chapters) button.setAttribute('aria-pressed', String(active === button));
  }

  function seek(seconds) {
    started = true;
    if (video.readyState >= 1) video.currentTime = seconds;
    else {
      pendingTime = seconds;
      if (video.networkState !== video.NETWORK_LOADING) video.load();
    }
    sync();
  }

  function start() {
    started = true;
    video.play().catch(sync); // Autoplay policies may require a deliberate press.
  }

  function toggle() {
    if (video.paused || video.ended) start();
    else video.pause();
    sync();
  }

  function fallback() {
    video.controls = true;
    player.classList.remove('interactive');
    chapterList.hidden = controls.hidden = true;
    get('movie-error').hidden = false;
  }

  if (video.error || !video.canPlayType('video/mp4')) {
    fallback();
    return;
  }
  video.controls = false;
  video.muted = true;
  player.classList.add('interactive');
  controls.hidden = chapterList.hidden = false;
  play.addEventListener('click', toggle);
  video.addEventListener('click', () => { if (!video.controls) toggle(); });
  video.addEventListener('error', fallback);
  video.addEventListener('loadedmetadata', () => {
    if (pendingTime !== undefined) {
      video.currentTime = Math.min(pendingTime, video.duration);
      pendingTime = undefined;
    }
    sync();
  });
  for (const event of ['play', 'pause', 'ended', 'timeupdate', 'seeked']) video.addEventListener(event, sync);
  slider.addEventListener('input', () => seek(slider.valueAsNumber));
  for (const button of chapters) {
    button.addEventListener('click', () => {
      seek(Number(button.dataset.time));
      start();
    });
  }
  // Use the page viewport so embedded browsers can enlarge the recording too.
  const outside = all('body > .skip, header, footer, main > :not(#demo), .show-copy, .recording > :not(.player)');
  const expanded = () => player.classList.contains('expanded');
  function enlarge(open) {
    player.classList.toggle('expanded', open);
    for (const section of outside) section.inert = open;
    full.setAttribute('aria-label', open ? '원래 크기로 보기' : '영상 크게 보기');
    full.setAttribute('aria-pressed', String(open));
    full.focus({ preventScroll: true });
  }
  full.hidden = false;
  full.addEventListener('click', () => enlarge(!expanded()));
  document.addEventListener('keydown', event => {
    if (!expanded()) return;
    if (event.key === 'Escape') enlarge(false);
    if (event.key === ' ' && event.target === slider) {
      event.preventDefault();
      toggle();
    }
  });
  window.addEventListener('hashchange', () => { if (expanded()) enlarge(false); });
  video.addEventListener('error', () => { if (expanded()) enlarge(false); });
  sync();

  // A single muted pass, only while the actual recording is visible.
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting && !expanded()) video.pause();
      if (entry.intersectionRatio >= 0.55 && !document.hidden && !started && !video.error &&
          !motion.matches && !navigator.connection?.saveData && !zoom.open) start();
    }, { threshold: [0, 0.55] }).observe(video);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) video.pause(); });
  motion.addEventListener('change', () => { if (motion.matches) video.pause(); });
}
