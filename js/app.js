const state = { query: '', routeQuery: null, page: 1, filters: { country: '', genre: '', period: '', theme: '' }, archiveFilter: 'all', lastHash: null, worldView: false, collectionIndex: 0 };

const exploreInput = document.getElementById('explore-search');
const resultList = document.getElementById('explore-results');
const resultCount = document.getElementById('result-count');
const emptyState = document.getElementById('explore-empty');
const filterSelects = document.querySelectorAll('[data-filter]');

const findWork = (id) => works.find((work) => work.id === id) ?? findLoadedWork(id);

// 만든 나라와 배경이 다르면 함께 적는다: '미국(배경 일본)'
function countryText(work) {
  const setting = work.settingText ?? work.settings?.map((code) => COUNTRY_LABELS[code]).join('·');
  return COUNTRY_LABELS[work.country] + (setting ? `(배경 ${setting})` : '');
}

// ---------- TMDB 포스터·줄거리 (API를 못 쓰면 null을 돌려주고 제목 플레이스홀더를 유지) ----------
const tmdbCache = new Map();

function getTmdb(work) {
  if (work.loaded) return Promise.resolve({ posterUrl: work.posterUrl }); // 불러올 때 이미 받아 둔 포스터
  if (!tmdbCache.has(work.id)) {
    const params = new URLSearchParams({ type: work.media, query: work.tmdbQuery ?? work.englishTitle ?? work.title, year: work.year });
    tmdbCache.set(work.id, fetch(`/api/tmdb?${params}`)
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => null));
  }
  return tmdbCache.get(work.id);
}

function fillPosters(container) {
  container.querySelectorAll('[data-poster]').forEach((poster) => {
    getTmdb(findWork(poster.dataset.poster)).then((info) => {
      if (!info?.posterUrl || poster.querySelector('img')) return;
      const img = document.createElement('img');
      img.src = info.posterUrl;
      img.alt = ''; // 제목이 글자로 함께 있어서 중복 낭독을 막는다
      img.loading = 'lazy';
      poster.append(img);
    });
  });
}

// ---------- 화면 그리기 ----------
// 포스터 위 찜(보관) 버튼: 링크 안에 버튼을 넣을 수 없어 li 안에서 포스터 위로 겹쳐 둔다
function saveToggle(work) {
  const saved = Boolean(library[work.id]);
  return `
    <button type="button" class="save-toggle" data-action="save" data-id="${work.id}"
      aria-pressed="${saved}" aria-label="${esc(work.title)} 보관하기">
      <i class="${saved ? 'fas' : 'far'} fa-bookmark" aria-hidden="true"></i>
    </button>`;
}

function posterCard(work) {
  return `
    <li class="poster-item">
      ${saveToggle(work)}
      <a class="poster-card" href="#/work/${work.id}">
        <div class="poster" data-poster="${work.id}"><span class="poster-fallback">${esc(work.title)}</span></div>
        <h3 class="poster-title">${esc(work.title)}</h3>
        <p class="poster-meta">${work.year ?? '연도 미상'} · ${countryText(work)} · ${TYPE_LABELS[work.type]}</p>
      </a>
    </li>`;
}

// 오늘의 작품: 날짜마다 카탈로그를 한 편씩 돌아가며 소개한다 (같은 날에는 누구에게나 같은 작품)
function todayPick() {
  const dayNumber = Math.floor(Date.parse(today()) / 86400000);
  return works[dayNumber % works.length];
}

function renderHome() {
  const work = todayPick();
  const pick = document.getElementById('today-pick');
  pick.innerHTML = `
    <div class="poster-item today-pick-poster">
      ${saveToggle(work)}
      <a href="#/work/${work.id}" tabindex="-1" aria-hidden="true">
        <div class="poster" data-poster="${work.id}"><span class="poster-fallback">${esc(work.title)}</span></div>
      </a>
    </div>
    <div>
      <h3 class="today-pick-title"><a href="#/work/${work.id}">${esc(work.title)}</a></h3>
      <p class="poster-meta">${work.year ?? '연도 미상'} · ${countryText(work)} · ${TYPE_LABELS[work.type]}</p>
      <p class="today-pick-text">${work.synopsis}</p>
    </div>`;
  fillPosters(pick);

  renderContinue();
  renderCollection();
}

// ---------- 회차: 마지막으로 본 화와 날짜 ----------
const STALE_DAYS = 30; // 이만큼 안 보면 '멈춤'으로 알려 준다

function formatMonthDay(dateText) {
  const [, month, day] = dateText.split('-').map(Number);
  return `${month}월 ${day}일`;
}

function relativeDay(dateText) {
  const days = daysBetween(dateText, today());
  if (days <= 0) return '오늘';
  if (days === 1) return '어제';
  return `${days}일 전`;
}

// '12화까지 · 12월 2일' (+ 오래 쉬었으면 '34일째 멈춤')
function progressText(entry) {
  const lastAt = entry.episodeAt || entry.savedAt;
  const days = daysBetween(lastAt, today());
  return [entry.episode ? `${entry.episode}화까지` : '시청 중', entry.episodeAt && formatMonthDay(entry.episodeAt),
    days >= STALE_DAYS && `${days}일째 멈춤`].filter(Boolean).join(' · ');
}

const isStale = (entry) => daysBetween(entry.episodeAt || entry.savedAt, today()) >= STALE_DAYS;

// 회차가 있는 작품(드라마·시리즈)만 회차를 적는다. 영화는 감상 완료 날짜만 둔다
const hasEpisodes = (work) => work.media === 'tv';

function renderContinue() {
  const items = continueWatching(allWorks());
  document.getElementById('continue-section').hidden = items.length === 0;
  const list = document.getElementById('continue-list');
  list.innerHTML = items.map(({ id, entry }) => {
    const work = findWork(id);
    return `
    <li class="poster-item">
      <a class="poster-card" href="#/work/${work.id}">
        <div class="poster" data-poster="${work.id}"><span class="poster-fallback">${esc(work.title)}</span></div>
        <h3 class="poster-title">${esc(work.title)}</h3>
        <p class="poster-meta progress-meta${isStale(entry) ? ' is-stale' : ''}">${progressText(entry)}</p>
      </a>
    </li>`;
  }).join('');
  fillPosters(list);
}

function episodeForm(work, entry) {
  if (!hasEpisodes(work) || entry?.status === 'watched') return '';
  const id = work.id;
  return `
        <form class="episode-form" data-episode-form="${id}" novalidate>
          <label class="episode-label" for="episode-${id}">몇 화까지 봤어요?</label>
          <div class="episode-row">
            <input id="episode-${id}" class="episode-input" type="number" inputmode="numeric" min="1" max="${MAX_EPISODE}" step="1"
              value="${entry?.episode ?? ''}" placeholder="예: 12">
            <span class="episode-unit">화</span>
            <button type="submit" class="button-secondary">저장</button>
            <button type="button" class="button-primary" data-action="episode-next" data-id="${id}">+1화</button>
          </div>
          <p class="stats-note" id="episode-note-${id}" role="status">${entry?.episodeAt
            ? `마지막으로 본 날 ${formatMonthDay(entry.episodeAt)} (${relativeDay(entry.episodeAt)})`
            : '숫자를 적으면 오늘 날짜로 기록되고 시청 중으로 보관돼요.'}</p>
        </form>`;
}

// 기획전: 화살표로 하나씩 넘긴다 (끝에서 넘기면 처음으로)
function renderCollection() {
  const collection = collections[state.collectionIndex];
  const position = `${state.collectionIndex + 1} / ${collections.length}`;
  document.getElementById('collection-title').textContent = collection.title;
  document.getElementById('collection-text').textContent = collection.description;
  document.getElementById('collection-index').textContent = position;
  const list = document.getElementById('collection-works');
  list.innerHTML = collection.workIds.map((id) => posterCard(findWork(id))).join('');
  list.scrollLeft = 0;
  fillPosters(list);
}

function moveCollection(step) {
  state.collectionIndex = (state.collectionIndex + step + collections.length) % collections.length;
  renderCollection();
  // 화면 읽기 프로그램에 바뀐 기획전을 알린다
  const collection = collections[state.collectionIndex];
  document.getElementById('collection-live').textContent = `기획전 ${state.collectionIndex + 1} / ${collections.length}: ${collection.title}`;
}

function renderExplore() {
  const results = filterWorks(works, state.query, state.filters);
  const country = state.filters.country;
  const active = [state.query && `'${state.query}'`, country && COUNTRY_LABELS[country], ...[...filterSelects]
    .filter((select) => select.value)
    .map((select) => `${select.dataset.label}: ${select.selectedOptions[0].textContent}`)]
    .filter(Boolean);

  const query = state.query.trim();
  const close = results.filter((work) => isCloseMatch(work, query));
  const loose = results.filter((work) => !close.includes(work));

  resultCount.textContent = `${active.length ? `${active.join(' · ')} — ` : ''}${close.length}편`;
  const { items, current, total } = pageOf(close, state.page);
  state.page = current;
  resultList.innerHTML = items.map((work) => posterCard(work)).join('');
  document.getElementById('pager').hidden = total === 1;
  document.getElementById('page-number').textContent = `${current} / ${total}`;
  document.getElementById('page-prev').setAttribute('aria-disabled', String(current === 1));
  document.getElementById('page-next').setAttribute('aria-disabled', String(current === total));
  emptyState.hidden = results.length > 0;
  fillPosters(resultList);

  // 단어 중간에 글자만 들어간 작품은 아래에 따로 보여준다
  document.getElementById('loose-section').hidden = loose.length === 0;
  document.getElementById('loose-none').hidden = close.length > 0;
  document.getElementById('loose-title').textContent = `'${query}' 글자가 들어간 작품 ${loose.length}편`;
  const looseList = document.getElementById('loose-results');
  fillStrip(looseList, loose);
  fillPosters(looseList);

  document.querySelectorAll('[data-country]').forEach((chip) => {
    chip.setAttribute('aria-pressed', String(chip.dataset.country === country));
  });
  renderMore();
}

// 두 줄로 놓고 옆으로 넘기는 목록. 세 편까지는 한 줄로 둔다
function fillStrip(list, items) {
  const left = list.scrollLeft; // 보관 버튼을 눌러 다시 그려도 보던 자리를 지킨다
  list.innerHTML = items.map((work) => posterCard(work)).join('');
  list.classList.toggle('is-short', items.length <= 3);
  list.scrollLeft = left;
}

// 탐색 조건이 바뀌면 첫 쪽부터 다시 보여준다
function restartExplore() {
  state.page = 1;
  document.getElementById('loose-results').scrollLeft = 0;
  document.getElementById('more-results').scrollLeft = 0;
  renderExplore();
}

function movePage(step) {
  const before = state.page;
  state.page += step;
  renderExplore();
  if (state.page !== before) document.querySelector('.result-bar').scrollIntoView();
}

// 국가만 골랐을 때 TMDB에서 불러온 작품을 직접 고른 작품 아래에 붙인다 (시대·소재 태그가 없어 검색·필터에는 넣지 않는다)
function renderMore() {
  const country = state.filters.country;
  const plain = country && !state.query.trim() && [...filterSelects].every((select) => !select.value);
  document.getElementById('more-section').hidden = !plain;
  if (!plain) return;
  const more = moreByCountry[country] ?? { ids: [], hasMore: true, status: 'idle' };
  const loading = more.status === 'loading';
  document.getElementById('more-title').textContent = `더 많은 ${COUNTRY_LABELS[country]} 작품`;
  const list = document.getElementById('more-results');
  fillStrip(list, more.ids.map(findWork));
  fillPosters(list);
  document.getElementById('more-status').textContent = loading ? '불러오는 중이에요.'
    : more.status === 'error' ? '지금은 불러오지 못했어요. 잠시 뒤에 다시 눌러 주세요.'
      : more.ids.length ? `${more.ids.length}편 불러왔어요.${more.hasMore ? '' : ' 여기까지예요.'}` : '';
  const button = document.getElementById('more-button');
  button.hidden = !more.hasMore;
  button.setAttribute('aria-disabled', String(loading));
  button.textContent = more.ids.length ? '더 보기' : '불러오기';
}

const STATUS_LABELS = { want: '보고 싶어요', watching: '시청 중', watched: '감상 완료' };

function renderDetail(id) {
  const container = document.getElementById('detail-content');
  const work = findWork(id);
  if (!work) {
    container.innerHTML = '<p class="empty-state">작품을 찾을 수 없어요. <a href="#/explore">탐색으로 가기</a></p>';
    return;
  }
  const entry = library[id];
  const tags = [...work.genres, ...work.periods, ...work.themes];

  container.innerHTML = `
    <div class="detail-hero">
      <div class="poster" data-poster="${id}"><span class="poster-fallback">${esc(work.title)}</span></div>
      <div class="detail-info">
        ${entry ? `<span class="archive-badge status-${entry.status}">보관됨 · ${STATUS_LABELS[entry.status]}</span>` : ''}
        <h1 class="page-title" tabindex="-1">${esc(work.title)}</h1>
        ${work.originalTitle ? `<p class="original-title" lang="${foreignLang(work.originalTitle, work.country)}">${esc(work.originalTitle)}</p>` : ''}
        <p class="poster-meta">${work.year ?? '연도 미상'} · ${countryText(work)} · ${TYPE_LABELS[work.type]}</p>
        <div class="detail-actions">
          <!-- 토글 버튼: 읽어 주는 이름은 고정하고 눌림 여부는 aria-pressed로 알린다 -->
          <button type="button" class="${entry ? 'button-archive' : 'button-primary'}" data-action="save" data-id="${id}"
            aria-pressed="${Boolean(entry)}" aria-label="보관하기" title="${entry ? '다시 누르면 보관을 취소해요' : '보관함에 담아요'}">
            <i class="${entry ? 'fas' : 'far'} fa-bookmark" aria-hidden="true"></i> ${entry ? '보관됨' : '보관하기'}
          </button>
        </div>
        <div class="status-group" role="group" aria-label="감상 상태">
          ${STATUSES.map((status) => `
            <button type="button" class="status-button" data-action="status" data-status="${status}" data-id="${id}"
              aria-pressed="${entry?.status === status}">${STATUS_LABELS[status]}</button>`).join('')}
        </div>
        ${episodeForm(work, entry)}
        ${entry?.status === 'watched' ? `
          <div class="rating-group" role="group" aria-label="별점">
            ${[1, 2, 3, 4, 5].map((score) => `
              <button type="button" class="rating-star" data-action="rating" data-rating="${score}" data-id="${id}"
                aria-pressed="${entry.rating === score}" aria-label="${score}점">
                <i class="${score <= (entry.rating || 0) ? 'fas' : 'far'} fa-star" aria-hidden="true"></i>
              </button>`).join('')}
            <span class="poster-meta">${entry.rating ? `${entry.rating}점` : '별점을 남겨 보세요'}</span>
          </div>` : ''}
      </div>
    </div>
    <section class="detail-section">
      <h2 class="section-title">소개${work.loaded ? ' <span class="poster-meta">TMDB 제공</span>' : ''}</h2>
      <p class="detail-text">${esc(work.synopsis || '아직 한국어 소개가 없어요.')}</p>
      ${worldLink(work)}
    </section>
    <section class="detail-section" id="detail-overview" hidden>
      <h2 class="section-title">줄거리 <span class="poster-meta">TMDB 제공</span></h2>
      <p class="detail-text"></p>
    </section>
    ${watchSection(work)}
    ${work.loaded && !entry ? '' : ostSection(work)}
    <section class="detail-section"${tags.length ? '' : ' hidden'}>
      <h2 class="section-title">태그</h2>
      <ul class="topic-list">
        ${tags.map((tag) => `<li><a class="topic-chip" href="#/explore?q=${encodeURIComponent(tag)}">${esc(tag)}</a></li>`).join('')}
      </ul>
    </section>`;

  fillPosters(container);
  getTmdb(work).then((info) => {
    const overview = container.querySelector('#detail-overview');
    if (!info?.overview || !overview) return;
    overview.querySelector('p').textContent = info.overview; // 외부 데이터라 textContent로 넣는다
    overview.hidden = false;
  });
}

// 원제의 언어: 글자 종류와 만든 나라로 정한다 (읽어 주는 프로그램이 제대로 발음하도록)
function foreignLang(text, country) {
  if (/[\u0e00-\u0e7f]/.test(text)) return 'th';
  if (/[\u0900-\u097f]/.test(text)) return 'hi';
  if (/[\u0c00-\u0c7f]/.test(text)) return 'te';
  if (/[\u3040-\u30ff\u4e00-\u9fff]/.test(text)) return country === 'CN' ? 'zh' : 'ja';
  return country === 'FR' ? 'fr' : 'en';
}

// OST: 곡 정보만 남기고, 듣기는 유튜브 검색으로 연결한다 (사용자가 적은 글자라 esc로 넣는다)
function ostTrackItem(track, work, { showWork = false, official = null } = {}) {
  return `
    <li class="ost-item">
      <div class="ost-info">
        <p class="ost-title">${esc(track.title)}${track.original ? ` <span class="ost-original" lang="${foreignLang(track.original)}">${esc(track.original)}</span>` : ''}</p>
        <p class="poster-meta">${[track.artist && esc(track.artist), showWork && `<a class="ost-work" href="#/work/${work.id}">${esc(work.title)}</a>`].filter(Boolean).join(' · ') || '가수 미입력'}</p>
      </div>
      <div class="ost-actions">
        <a class="ost-play" href="${youtubeSearchUrl(track, work.title)}" target="_blank" rel="noopener noreferrer"
          aria-label="${esc(track.title)} 유튜브에서 찾기 (새 창)"><i class="fab fa-youtube" aria-hidden="true"></i> 유튜브</a>
        ${official === null
          ? `<button type="button" class="text-button" data-action="remove-ost-track" data-id="${work.id}" data-track="${track.id}"
          aria-label="${esc(track.title)} 지우기">지우기</button>`
          : `<button type="button" class="text-button" data-action="keep-official-ost" data-id="${work.id}" data-index="${official}"
          aria-label="${esc(track.title)} 내 OST에 담기"${hasTrack(work.id, track) ? ' disabled' : ''}>${hasTrack(work.id, track) ? '담음' : '내 OST에 담기'}</button>`}
      </div>
    </li>`;
}

function ostSection(work) {
  const tracks = ostRecords[work.id] ?? [];
  const official = officialOst(work);
  return `
    ${official.length ? `
    <section class="detail-section" aria-labelledby="official-ost-${work.id}">
      <h2 class="section-title" id="official-ost-${work.id}">공식 OST</h2>
      <ul class="ost-list">${official.map((track, index) => ostTrackItem(track, work, { official: index })).join('')}</ul>
      <p class="stats-note">대표곡만 SCENE SIDE가 직접 정리했어요. 듣기는 유튜브 검색으로 연결돼요.</p>
    </section>` : ''}
    <section class="detail-section" aria-labelledby="ost-title-${work.id}">
      <h2 class="section-title" id="ost-title-${work.id}">${official.length ? '내 OST' : '기억에 남는 OST'}</h2>
      ${tracks.length ? `<ul class="ost-list">${tracks.map((track) => ostTrackItem(track, work)).join('')}</ul>` : ''}
      <form class="ost-form" data-ost-form="${work.id}" novalidate>
        <label class="filter-field">곡 제목
          <input name="title" type="text" maxlength="${OST_MAX_LENGTH}" autocomplete="off" placeholder="예: 나 항상 그대를" required>
        </label>
        <label class="filter-field">가수 (선택)
          <input name="artist" type="text" maxlength="${OST_MAX_LENGTH}" autocomplete="off" placeholder="예: 이선희">
        </label>
        <button type="submit" class="button-secondary">곡 추가</button>
        <p class="stats-note" id="ost-note-${work.id}" role="status">곡 정보만 기록해요. 듣기는 유튜브 검색으로 연결돼요.</p>
      </form>
    </section>`;
}

// 보관함 전용 카드: 포스터를 필름 한 컷처럼 감싼다 (탐색 결과에는 쓰지 않는다)
function filmFrame(work, entry, frameNumber) {
  return `
    <li class="film-frame">
      <a class="poster-card" href="#/work/${work.id}">
        <div class="film-strip">
          <div class="poster" data-poster="${work.id}"><span class="poster-fallback">${esc(work.title)}</span></div>
          <span class="frame-number" aria-hidden="true">FRAME ${frameNumber}</span>
        </div>
        <h3 class="poster-title">${esc(work.title)}</h3>
        <p class="poster-meta">${work.year ?? '연도 미상'} · ${countryText(work)} · ${TYPE_LABELS[work.type]}</p>
      </a>
      <span class="archive-badge status-${entry.status}">${STATUS_LABELS[entry.status]}</span>
      ${entry.status === 'watching' ? `<p class="frame-progress${isStale(entry) ? ' is-stale' : ''}">${progressText(entry)}</p>` : ''}
      <div class="archive-actions">
        <label class="visually-hidden" for="status-${work.id}">${esc(work.title)} 감상 상태</label>
        <select id="status-${work.id}" class="status-select" data-status-for="${work.id}">
          ${STATUSES.map((status) => `<option value="${status}"${status === entry.status ? ' selected' : ''}>${STATUS_LABELS[status]}</option>`).join('')}
        </select>
        <button type="button" class="text-button" data-action="save" data-id="${work.id}">보관 취소</button>
      </div>
    </li>`;
}

function renderArchive() {
  // 데이터에서 빠진 작품의 기록은 건너뛴다
  // savedAt은 날짜까지만 있어서, 같은 날은 나중에 보관한 것(객체에 뒤에 추가된 키)이 앞에 오도록 뒤집은 뒤 안정 정렬한다
  const entries = Object.entries(library)
    .reverse()
    .filter(([id, entry]) => findWork(id) && STATUSES.includes(entry.status))
    .sort(([, a], [, b]) => b.savedAt.localeCompare(a.savedAt));
  const tracks = allTracks(allWorks());
  const counts = { all: entries.length, want: 0, watching: 0, watched: 0, ost: tracks.length };
  entries.forEach(([, entry]) => { counts[entry.status] += 1; });

  document.querySelectorAll('[data-archive-filter]').forEach((tab) => {
    const key = tab.dataset.archiveFilter;
    tab.setAttribute('aria-pressed', String(key === state.archiveFilter));
    tab.querySelector('.archive-count').textContent = counts[key];
  });

  // 프레임 번호는 보관한 순서(가장 먼저 보관한 작품이 001)라 분류 탭을 바꿔도 같은 번호가 유지된다
  const frameNumbers = new Map(entries.map(([id], index) => [id, String(entries.length - index).padStart(3, '0')]));
  const showOst = state.archiveFilter === 'ost';
  const visible = showOst ? [] : entries.filter(([, entry]) => state.archiveFilter === 'all' || entry.status === state.archiveFilter);
  const list = document.getElementById('archive-list');
  list.innerHTML = visible.map(([id, entry]) => filmFrame(findWork(id), entry, frameNumbers.get(id))).join('');
  fillPosters(list);

  const ostList = document.getElementById('archive-ost');
  ostList.hidden = !showOst || tracks.length === 0;
  ostList.innerHTML = showOst ? tracks.map(({ workId, track }) => ostTrackItem(track, findWork(workId), { showWork: true })).join('') : '';
  document.getElementById('archive-ost-empty').hidden = !showOst || tracks.length > 0;

  document.getElementById('archive-empty').hidden = showOst || entries.length > 0;
  document.getElementById('archive-filter-empty').hidden = showOst || entries.length === 0 || visible.length > 0;
}

const formatWon = (value) => `${value.toLocaleString('ko-KR')}원`;

function monthLabel(month) {
  const [year, monthNumber] = month.split('-');
  return `${year}년 ${Number(monthNumber)}월`;
}

function renderMy() {
  const month = today().slice(0, 7);
  const stats = monthlyStats(month, allWorks());
  document.getElementById('stats-month').textContent = monthLabel(month);
  document.getElementById('stats-watched').textContent = stats.watched;
  document.getElementById('stats-rating').textContent = stats.averageRating ?? '-';
  document.getElementById('stats-detail').textContent = [
    `새로 보관 ${stats.saved}편`,
    stats.topGenre && `많이 본 장르 ${stats.topGenre}`,
    stats.topCountry && `많이 본 국가 ${COUNTRY_LABELS[stats.topCountry]}`,
  ].filter(Boolean).join(' · ');
  document.getElementById('stats-empty').hidden = stats.watched > 0;
  document.getElementById('share-report').disabled = stats.watched === 0;
  document.getElementById('share-status').textContent = stats.watched === 0 ? '감상 완료 기록이 생기면 공유할 수 있어요.' : '';
  renderSubscriptions();
  document.getElementById('clear-confirm').hidden = true;
  document.getElementById('clear-library').hidden = false;
}

function renderSubscriptions() {
  const hasAny = subscriptions.length > 0;
  const next = nextPayment(subscriptions, today());
  document.getElementById('ott-total').textContent = hasAny ? formatWon(monthlyTotal(subscriptions)) : '직접 등록 후 표시';
  if (next) {
    const [, month, day] = next.date.split('-').map(Number);
    const daysLeft = Math.round((Date.parse(next.date) - Date.parse(today())) / 86400000);
    document.getElementById('ott-next').textContent = `${month}월 ${day}일 ${next.name} (${daysLeft === 0 ? '오늘' : `D-${daysLeft}`})`;
  } else {
    document.getElementById('ott-next').textContent = '-';
  }
  document.getElementById('ott-empty').hidden = hasAny;
  document.getElementById('ott-list').innerHTML = subscriptions.map((item) => `
    <li class="ott-item">
      <span class="ott-name">${item.name}</span>
      <span class="poster-meta">매달 ${item.billingDay}일 · ${formatWon(item.price)}</span>
      <button type="button" class="text-button" data-action="remove-ott" data-id="${item.id}" aria-label="${item.name} 구독 삭제">삭제</button>
    </li>`).join('');
}

function fillFilterOptions() {
  const unique = (pick) => [...new Set(works.flatMap(pick))].sort((a, b) => a.localeCompare(b, 'ko'));
  const options = {
    genre: unique((work) => work.genres).map((value) => [value, value]),
    period: unique((work) => work.periods).map((value) => [value, value]),
    theme: unique((work) => work.themes).map((value) => [value, value]),
  };
  filterSelects.forEach((select) => {
    select.insertAdjacentHTML('beforeend', options[select.dataset.filter]
      .map(([value, label]) => `<option value="${value}">${label}</option>`).join(''));
  });
}

// 국가 버튼: 작품이 있는 나라만, 많은 순서로. 배경이 그 나라인 작품도 센다
function renderCountryChips() {
  const counts = {};
  works.forEach((work) => workCountries(work).forEach((code) => { counts[code] = (counts[code] || 0) + 1; }));
  const chips = [['', '전체', works.length], ...Object.keys(counts)
    .sort((a, b) => counts[b] - counts[a] || COUNTRY_LABELS[a].localeCompare(COUNTRY_LABELS[b], 'ko'))
    .map((code) => [code, COUNTRY_LABELS[code], counts[code]])];
  document.getElementById('country-chips').innerHTML = chips.map(([code, label, count]) => `
    <button type="button" class="country-chip" data-country="${code}" aria-pressed="false">${label} <span class="country-count">${count}</span></button>`).join('');
}

function resetExplore(query = '') {
  state.filters.country = '';
  state.page = 1;
  state.query = query;
  exploreInput.value = query;
  filterSelects.forEach((select) => {
    select.value = '';
    state.filters[select.dataset.filter] = '';
  });
}

// ---------- 해시 라우팅: #/ · #/explore?q=검색어 · #/work/작품id · #/timeline?tab=시대 · #/archive ----------
function parseRoute() {
  const [path, queryString = ''] = location.hash.slice(1).split('?');
  if (path === '/explore') return { view: 'explore', queryString };
  if (path === '/archive') return { view: 'archive' };
  if (path === '/my') return { view: 'my' };
  if (path === '/timeline') return { view: 'timeline', queryString };
  if (path.startsWith('/work/')) return { view: 'detail', id: path.slice('/work/'.length) };
  return { view: 'home' };
}

function renderCurrent() {
  const { view, id } = parseRoute();
  if (view === 'home') renderHome();
  if (view === 'explore') renderExplore();
  if (view === 'archive') renderArchive();
  if (view === 'detail') renderDetail(id);
  if (view === 'my') renderMy();
  if (view === 'timeline' && state.worldView) renderWorld();
  else if (view === 'timeline') renderTimeline();
}

function route() {
  const { view, queryString } = parseRoute();

  document.querySelectorAll('[data-view]').forEach((section) => {
    section.hidden = section.dataset.view !== view;
  });
  // 상세는 하단 탭이 아니므로 어떤 메뉴도 선택하지 않는다
  document.querySelectorAll('.bottom-nav-item').forEach((item) => {
    const isCurrent = item.dataset.nav === view;
    item.classList.toggle('is-active', isCurrent);
    if (isCurrent) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });

  if (view === 'explore') {
    const query = new URLSearchParams(queryString).get('q');
    // 주제·홈 검색으로 들어오면 새 탐색으로 시작하고, 메뉴로 들어오면 이전 조건을 유지한다
    // 작품을 보고 뒤로 왔을 때도 고른 국가와 보던 쪽을 그대로 둔다
    const returned = state.lastHash?.startsWith('#/work/') && query === state.routeQuery;
    if (query !== null && !returned) resetExplore(query);
    state.routeQuery = query;
  }
  // 상세의 '연표에서 보기'는 그 작품의 시대 탭을 열어 준다
  if (view === 'timeline') {
    const params = new URLSearchParams(queryString);
    state.worldView = params.get('view') === 'world';
    if (state.worldView && /^-?\d{1,4}$/.test(params.get('year') ?? '')) world.year = Number(params.get('year'));
    document.getElementById('world-view').hidden = !state.worldView;
    document.getElementById('korea-view').hidden = state.worldView;
    [['tl-to-korea', !state.worldView], ['tl-to-world', state.worldView]].forEach(([id, current]) => {
      if (current) document.getElementById(id).setAttribute('aria-current', 'page');
      else document.getElementById(id).removeAttribute('aria-current');
    });
    const tab = params.get('tab');
    if (tab && TABS.some((t) => t.id === tab)) {
      tl.tab = tab;
      tl.q = '';
      document.getElementById('tl-find').value = '';
    }
  }
  renderCurrent();
  if (view === 'timeline' && state.worldView) centerWorld();
  window.scrollTo(0, 0);
}

// ---------- 이벤트 ----------
document.getElementById('home-search-form').addEventListener('submit', (event) => {
  event.preventDefault();
  location.hash = `#/explore?q=${encodeURIComponent(document.getElementById('home-search').value.trim())}`;
});

document.getElementById('explore-search-form').addEventListener('submit', (event) => event.preventDefault());

exploreInput.addEventListener('input', () => {
  state.query = exploreInput.value;
  restartExplore();
});

document.getElementById('country-chips').addEventListener('click', (event) => {
  const chip = event.target.closest('[data-country]');
  if (!chip) return;
  state.filters.country = chip.dataset.country;
  restartExplore();
});

document.getElementById('page-prev').addEventListener('click', () => movePage(-1));
document.getElementById('page-next').addEventListener('click', () => movePage(1));

document.getElementById('more-button').addEventListener('click', async () => {
  const country = state.filters.country;
  const before = moreByCountry[country]?.ids.length ?? 0;
  const loading = loadMore(country);
  renderMore();
  await loading;
  if (parseRoute().view !== 'explore' || state.filters.country !== country) return;
  renderMore();
  // 새로 불러온 첫 작품이 보이도록 옆으로 넘긴다
  const list = document.getElementById('more-results');
  const first = list.children[before];
  if (before && first) list.scrollLeft = first.offsetLeft - list.children[0].offsetLeft;
});

filterSelects.forEach((select) => {
  select.addEventListener('change', () => {
    state.filters[select.dataset.filter] = select.value;
    restartExplore();
  });
});

document.getElementById('reset-filters').addEventListener('click', () => {
  resetExplore();
  restartExplore();
});

document.querySelectorAll('[data-archive-filter]').forEach((tab) => {
  tab.addEventListener('click', () => {
    state.archiveFilter = tab.dataset.archiveFilter;
    renderArchive();
  });
});

// 보관하기·봤어요 버튼 (상세·보관함 공통)
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { action, id, status, rating } = button.dataset;
  if (action === 'save') toggleSaved(id);
  if (action === 'status') setStatus(id, status);
  if (action === 'rating') setRating(id, Number(rating));
  if (action === 'remove-ott') removeSubscription(id);
  if (action === 'seen') toggleSeen(id);
  if (action === 'episode-next') setEpisode(id, (library[id]?.episode || 0) + 1);
  if (action === 'keep-official-ost') {
    const track = officialOst(findWork(id))[Number(button.dataset.index)];
    if (track) addTrack(id, track.title, track.artist, track.original);
    renderCurrent();
    document.querySelector(`[data-action="keep-official-ost"][data-id="${id}"][data-index="${button.dataset.index}"]`)?.focus();
    return;
  }
  if (action === 'remove-ost-track') {
    removeTrack(id, button.dataset.track);
    renderCurrent();
    // 지운 곡의 버튼은 없어졌으니 같은 작품의 OST 입력칸(보관함이면 화면 제목)으로 포커스를 옮긴다
    (document.querySelector(`[data-ost-form="${id}"] input`) || document.querySelector('[data-view]:not([hidden]) h1'))?.focus();
    return;
  }
  renderCurrent();
  // 다시 그리면 포커스가 사라지므로 같은 버튼(없으면 화면 제목)으로 되돌린다
  const sameButton = `[data-action="${action}"][data-id="${id}"]${status ? `[data-status="${status}"]` : ''}${rating ? `[data-rating="${rating}"]` : ''}`;
  (document.querySelector(sameButton) || document.querySelector('[data-view]:not([hidden]) h1'))?.focus();
});

// 보관함 카드의 상태 선택
document.addEventListener('change', (event) => {
  const id = event.target.dataset.statusFor;
  if (!id) return;
  setStatus(id, event.target.value);
  renderArchive();
  document.getElementById(`status-${id}`)?.focus();
});

// OST 곡 추가
document.addEventListener('submit', (event) => {
  const id = event.target.dataset?.ostForm;
  if (!id) return;
  event.preventDefault();
  const form = event.target;
  const problem = addTrack(id, form.elements.title.value, form.elements.artist.value);
  if (problem) {
    document.getElementById(`ost-note-${id}`).textContent = problem;
    form.elements.title.focus();
    return;
  }
  renderDetail(id);
  document.getElementById(`ost-note-${id}`).textContent = '곡을 남겼어요. 보관함의 OST 탭에서도 모아 볼 수 있어요.';
  document.querySelector(`[data-ost-form="${id}"] input[name="title"]`)?.focus();
});

// 회차 저장: 빈 값이면 회차 기록만 지우고, 잘못된 숫자면 저장하지 않고 알려 준다
document.addEventListener('submit', (event) => {
  const id = event.target.dataset?.episodeForm;
  if (!id) return;
  event.preventDefault();
  const raw = document.getElementById(`episode-${id}`).value.trim();
  if (!setEpisode(id, raw === '' ? null : Number(raw))) {
    document.getElementById(`episode-note-${id}`).textContent = `1~${MAX_EPISODE.toLocaleString('ko-KR')} 사이의 정수로 적어 주세요.`;
    return;
  }
  renderDetail(id);
  document.getElementById(`episode-${id}`)?.focus();
});

document.getElementById('collection-prev').addEventListener('click', () => moveCollection(-1));
document.getElementById('collection-next').addEventListener('click', () => moveCollection(1));

// OTT 등록: 입력값을 검사해 잘못되면 저장하지 않고 이유를 알린다
const ottForm = document.getElementById('ott-form');
ottForm.service.innerHTML = OTT_SERVICES.map((name) => `<option value="${name}">${name}</option>`).join('');
ottForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const error = document.getElementById('ott-error');
  const price = Number(ottForm.price.value);
  const day = Number(ottForm.day.value);
  const message = ottForm.price.value === '' || !Number.isInteger(price) || price < 0 || price > 1000000
    ? '월 결제액을 0~1,000,000원 사이의 정수로 입력해 주세요.'
    : ottForm.day.value === '' || !Number.isInteger(day) || day < 1 || day > 31
      ? '결제일을 1~31 사이로 입력해 주세요.'
      : '';
  error.textContent = message;
  error.hidden = !message;
  if (message || !addSubscription(ottForm.service.value, price, day)) return;
  ottForm.reset();
  renderSubscriptions();
  ottForm.service.focus();
});

// 월간 리포트 공유: 숫자 요약만 공유하고 작품 제목·구독 정보는 넣지 않는다
document.getElementById('share-report').addEventListener('click', async () => {
  const month = today().slice(0, 7);
  const stats = monthlyStats(month, allWorks());
  const text = [`SCENE SIDE ${monthLabel(month)} 리포트`, `감상 완료 ${stats.watched}편`,
    stats.averageRating && `평균 별점 ${stats.averageRating}`, stats.topGenre && `많이 본 장르 ${stats.topGenre}`]
    .filter(Boolean).join(' · ');
  const status = document.getElementById('share-status');
  try {
    if (navigator.share) {
      await navigator.share({ title: 'SCENE SIDE 월간 리포트', text });
      status.textContent = '공유했어요.';
    } else {
      await navigator.clipboard.writeText(text);
      status.textContent = '리포트 문구를 복사했어요. 원하는 곳에 붙여 넣으세요.';
    }
  } catch (error) {
    if (error.name !== 'AbortError') status.textContent = `공유할 수 없는 환경이에요. 이 문구를 직접 복사해 주세요: ${text}`;
  }
});

// 보관함 비우기: 되돌릴 수 없어서 한 번 더 확인한다
document.getElementById('clear-library').addEventListener('click', () => {
  document.getElementById('clear-library').hidden = true;
  document.getElementById('clear-confirm').hidden = false;
  document.getElementById('clear-done').hidden = true;
  document.getElementById('clear-cancel').focus();
});
document.getElementById('clear-cancel').addEventListener('click', () => {
  renderMy();
  document.getElementById('clear-library').focus();
});
document.getElementById('clear-yes').addEventListener('click', () => {
  clearLibrary();
  clearOst();
  renderMy();
  document.getElementById('clear-done').hidden = false;
  document.getElementById('clear-library').focus();
});

// 상세에서 뒤로: 앱 안에서 왔으면 이전 화면, 주소로 바로 들어왔으면 탐색으로
document.getElementById('detail-back').addEventListener('click', () => {
  if (state.lastHash !== null) history.back();
  else location.hash = '#/explore';
});

window.addEventListener('hashchange', (event) => {
  state.lastHash = new URL(event.oldURL).hash;
  route();
});

fillFilterOptions();
renderCountryChips();
renderHome();
route();
