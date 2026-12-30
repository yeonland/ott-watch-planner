// ---------- 세계 연표: 나라별 줄에 작품을 놓고, 고른 해에 세계와 한국에서 벌어지던 이야기를 함께 보여 준다 ----------
// 작품이 몰린 1500년 뒤는 넓게, 그 전은 좁게 그린다. [연도, 가로 위치(px)]
const WORLD_SCALE = [[-1400, 0], [-250, 90], [200, 180], [1000, 300], [1500, 390], [1600, 510], [1700, 640], [1800, 780], [1900, 1000], [2000, 1420], [2020, 1470]];
const WORLD_TICKS = [-1000, -200, 200, 1000, 1500, 1600, 1700, 1800, 1850, 1900, 1950, 2000];
const WORLD_WIDTH = WORLD_SCALE.at(-1)[1];
const WORLD_ROW = 34;
const world = { year: 1600, drawn: false };

// 꺾은선 눈금 위에서 값을 바꾼다 (from열 → to열)
function onScale(value, from, to) {
  const first = WORLD_SCALE[0];
  const last = WORLD_SCALE.at(-1);
  const v = Math.min(Math.max(value, first[from]), last[from]);
  const i = Math.max(1, WORLD_SCALE.findIndex((point) => v <= point[from]));
  const [a, b] = [WORLD_SCALE[i - 1], WORLD_SCALE[i]];
  return a[to] + ((v - a[from]) / (b[from] - a[from])) * (b[to] - a[to]);
}
const worldX = (year) => onScale(year, 0, 1);
const worldYear = (x) => Math.round(onScale(x, 1, 0));
const yearText = (year) => (year < 0 ? `기원전 ${-year}년` : `${Math.max(1, year)}년`);

// 화면에 적는 장소 이름: '그 밖' 줄의 작품은 실제 장소(로마, 이집트)
const placeName = (item) => item.where ?? WORLD_PLACES.find(([code]) => code === item.place)[1];

const worldItems = () => works.filter((work) => WORLD_TIMES[work.title])
  .map((work) => ({ work, ...WORLD_TIMES[work.title] }))
  .sort((a, b) => a.from - b.from || a.to - b.to);

// 배경 연도가 분명한 한국 연표 작품 (가상 왕실, 타임슬립, 시기 미확인은 뺀다)
const koreaItems = () => W.filter((w) => !['slip', 'alt', 'misc'].includes(w.tab));

// 옛날일수록 작품이 드물어서 '무렵'의 폭을 넓게 잡는다
const worldMargin = (year) => (year < 1400 ? 100 : 10);
const yearsAway = (item, year) => Math.max(item.from - year, year - item.to, 0);

function worldAt(year) {
  const items = worldItems().map((item) => ({ ...item, away: yearsAway(item, year) })).sort((a, b) => a.away - b.away);
  const near = items.filter((item) => item.away <= worldMargin(year));
  return { near, nearest: near.length ? null : items[0] };
}

function koreaAt(year, limit = 6) {
  return koreaItems().map((w) => ({ w, away: Math.abs(w.o - year) }))
    .filter(({ away }) => away <= worldMargin(year))
    .sort((a, b) => a.away - b.away).slice(0, limit).map(({ w }) => w);
}

// 한 나라 안에서 글자가 겹치지 않게 빈 줄에 차례로 놓는다
function packLane(items) {
  const ends = [];
  return items.map((item) => {
    const x = worldX(item.from);
    const length = Math.max(8, worldX(item.to) - x);
    const width = Math.max(length, 32, [...item.work.title].length * 12.5) + 14;
    const left = Math.min(x, WORLD_WIDTH - width + 14);
    let row = ends.findIndex((end) => end <= left);
    if (row === -1) row = ends.length;
    ends[row] = left + width;
    return { ...item, x, length, left, row };
  });
}

// 한국은 작품이 많아 하나씩 놓지 않고, 가로 20px 칸마다 몇 편인지 막대로 보여 준다
function koreaBars() {
  const step = 20;
  const counts = Array(Math.ceil(WORLD_WIDTH / step)).fill(0);
  koreaItems().forEach((w) => { counts[Math.min(counts.length - 1, Math.floor(worldX(w.o) / step))] += 1; });
  const max = Math.max(...counts);
  return counts.map((count, i) => (count
    ? `<i class="world-bar" style="left:${i * step}px;height:${Math.max(3, Math.round((count / max) * 44))}px" title="${yearText(worldYear(i * step))}~${yearText(worldYear((i + 1) * step))} · 한국 작품 ${count}편"></i>` : '')).join('');
}

function drawWorldChart() {
  const items = worldItems();
  const lanes = WORLD_PLACES.map(([place, label]) => {
    if (place === 'KR') return `<div class="world-lane" style="height:56px"><span class="world-place">${label}</span><div class="world-plot">${koreaBars()}</div></div>`;
    const packed = packLane(items.filter((item) => item.place === place));
    const rows = Math.max(...packed.map((item) => item.row)) + 1;
    return `<div class="world-lane" style="height:${rows * WORLD_ROW + 10}px"><span class="world-place">${label}</span><div class="world-plot">${packed.map((item) => `
      <a class="world-item" href="#/work/${item.work.id}" data-title="${esc(item.work.title)}" style="left:${item.left}px;top:${item.row * WORLD_ROW + 5}px" title="${placeName(item)} · ${esc(item.when)}"
        aria-label="${esc(item.work.title)}, ${placeName(item)}, ${esc(item.when)}">${esc(item.work.title)}<i style="width:${item.length}px;margin-left:${item.x - item.left}px"></i></a>`).join('')}</div></div>`;
  }).join('');
  document.getElementById('world-chart').style.setProperty('--plot', `${WORLD_WIDTH}px`);
  document.getElementById('world-chart').innerHTML = `
    <div class="world-lane world-axis"><span class="world-place"></span><div class="world-plot">${WORLD_TICKS.map((year) => `<span style="left:${worldX(year)}px">${year < 0 ? `기원전 ${-year}` : year}</span>`).join('')}</div></div>
    ${lanes}<div class="world-cursor" id="world-cursor" aria-hidden="true"></div>`;
  document.getElementById('world-all').innerHTML = items.map((item) => `
    <li><span>${esc(item.when)}</span><a href="#/work/${item.work.id}">${esc(item.work.title)}</a><span>${placeName(item)}</span></li>`).join('');
  const drift = document.getElementById('world-drift');
  drift.innerHTML = Object.entries(WORLD_DRIFT).map(([title, when]) => worldCard(works.find((work) => work.title === title), when)).join('');
  fillPosters(drift);
  world.drawn = true;
}

function worldCard(work, meta) {
  return `
    <li class="poster-item"><a class="poster-card" href="#/work/${work.id}">
      <div class="poster" data-poster="${work.id}"><span class="poster-fallback">${esc(work.title)}</span></div>
      <h4 class="poster-title">${esc(work.title)}</h4><p class="poster-meta">${esc(meta)}</p>
    </a></li>`;
}

function renderWorld() {
  if (!world.drawn) drawWorldChart();
  const { year } = world;
  const x = worldX(year);
  document.getElementById('world-year').textContent = yearText(year);
  const range = document.getElementById('world-range');
  range.max = WORLD_WIDTH;
  range.value = Math.round(x);
  range.setAttribute('aria-valuetext', yearText(year));
  document.getElementById('world-cursor').style.setProperty('--x', `${x}px`);

  const { near, nearest } = worldAt(year);
  document.getElementById('world-near-title').textContent = `${yearText(year)} 무렵, 세계는`;
  document.getElementById('world-near-note').textContent = nearest ? `이 무렵 작품은 아직 없어서 가장 가까운 작품을 보여 드려요.` : '';
  const nearList = document.getElementById('world-near');
  nearList.innerHTML = (nearest ? [nearest] : near).map((item) => worldCard(item.work, `${placeName(item)} · ${item.when}`)).join('');
  nearList.scrollLeft = 0;
  fillPosters(nearList);

  const korea = koreaAt(year);
  const koreaList = document.getElementById('world-korea');
  koreaList.innerHTML = korea.map((w) => worldCard(findWork(w.wid), w.y)).join('');
  koreaList.scrollLeft = 0;
  fillPosters(koreaList);
  document.getElementById('world-korea-note').textContent = korea.length ? '' : '이 무렵을 다룬 한국 작품은 아직 없어요.';

  document.querySelectorAll('.world-item').forEach((link) => {
    link.classList.toggle('is-near', near.some((item) => item.work.title === link.dataset.title));
  });
}

// 고른 해가 가운데 오도록 그래프를 옆으로 넘긴다
function centerWorld() {
  const chart = document.getElementById('world-scroll');
  chart.scrollLeft = worldX(world.year) - (chart.clientWidth - 56) / 2;
}

function setWorldYear(year, center = true) {
  world.year = Math.min(Math.max(year, WORLD_SCALE[0][0]), WORLD_SCALE.at(-1)[0]) || 1;
  // 주소에 남겨서, 작품을 보고 뒤로 와도 보던 해가 열린다
  history.replaceState(null, '', `#/timeline?view=world&year=${world.year}`);
  renderWorld();
  if (center) centerWorld();
}

// 이전·다음 작품이 시작하는 해로 건너뛴다
function stepWorld(direction) {
  const years = [...new Set(worldItems().map((item) => item.from))];
  const next = direction > 0 ? years.find((year) => year > world.year) : years.findLast((year) => year < world.year);
  if (next !== undefined) setWorldYear(next);
}

// 작품 상세에 붙는 링크
function worldLink(work) {
  if (work.loaded) return '';
  if (WORLD_DRIFT[work.title]) {
    return `<p class="stats-note tl-detail-note">배경 ${esc(WORLD_DRIFT[work.title])} · <a href="#/timeline?view=world">세계 연표에서 보기</a></p>`;
  }
  const time = WORLD_TIMES[work.title];
  return time
    ? `<p class="stats-note tl-detail-note">배경 ${esc(time.when)} · <a href="#/timeline?view=world&year=${time.from}">세계 연표에서 보기</a></p>` : '';
}

document.getElementById('world-range').addEventListener('input', (event) => setWorldYear(worldYear(Number(event.target.value))));
document.getElementById('world-prev').addEventListener('click', () => stepWorld(-1));
document.getElementById('world-next').addEventListener('click', () => stepWorld(1));
document.getElementById('world-chart').addEventListener('click', (event) => {
  const plot = event.target.closest('.world-plot');
  if (!plot || event.target.closest('a')) return;
  setWorldYear(worldYear(event.clientX - plot.getBoundingClientRect().left), false);
});
