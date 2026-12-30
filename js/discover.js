// 나라별로 불러온 작품(TMDB): 직접 고른 works와 섞지 않고 따로 둔다
// 보관하면 작품 정보를 보관 기록(library[id].work)에 함께 적어, 다음 방문이나 다른 기기에서도 보이게 한다
const LOADED_KEY = 'scene-side-loaded'; // 새로고침해도 상세 화면이 열리도록 이 탭에서만 기억한다
const loadedWorks = new Map();
const moreByCountry = {}; // { [country]: { ids, page, hasMore, status: 'idle' | 'loading' | 'error' } }

const isText = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max;

// 모양이 맞는 값만 남긴다. 쓸 수 없으면 null
function cleanLoadedWork(raw) {
  if (!raw || typeof raw !== 'object' || !/^tmdb-(movie|tv)-\d+$/.test(raw.id) || !isText(raw.title, 200)
    || !Object.hasOwn(COUNTRY_LABELS, raw.country) || !Object.hasOwn(TYPE_LABELS, raw.type)) return null;
  const work = {
    id: raw.id,
    title: raw.title,
    year: Number.isInteger(raw.year) ? raw.year : null,
    type: raw.type,
    media: raw.id.startsWith('tmdb-tv-') ? 'tv' : 'movie',
    country: raw.country,
    genres: (Array.isArray(raw.genres) ? raw.genres : []).filter((genre) => isText(genre, 20)).slice(0, 10),
    periods: [],
    themes: [],
    synopsis: isText(raw.synopsis, 200) ? raw.synopsis : '',
    loaded: true,
  };
  if (isText(raw.originalTitle, 200)) work.originalTitle = raw.originalTitle;
  if (isText(raw.englishTitle, 200)) work.englishTitle = raw.englishTitle;
  if (/^https:\/\/image\.tmdb\.org\/t\/p\/w342\/[\w.-]+$/.test(raw.posterUrl)) work.posterUrl = raw.posterUrl;
  return work;
}

// 보관함에 담긴 불러온 작품
function savedLoadedWork(id) {
  const work = cleanLoadedWork(library[id]?.work);
  return work?.id === id ? work : null;
}

const findLoadedWork = (id) => loadedWorks.get(id) ?? savedLoadedWork(id);

// library.js가 보관 기록을 만들 때 함께 적는 작품 정보. 직접 고른 작품은 id만으로 충분해서 비워 둔다
function loadedWorkInfo(id) {
  const work = findLoadedWork(id);
  return work ? { work } : {};
}

// 통계·보관함에 쓰는 전체 목록: 직접 고른 작품 + 보관한 불러온 작품
const allWorks = () => [...works, ...Object.keys(library).map(savedLoadedWork).filter(Boolean)];

// 이미 있는 작품인지: 제목·원제·영어 제목 중 하나가 같고 연도 차이가 1년 이내 (시즌 표시, 띄어쓰기, 문장부호는 무시)
const titleKey = (title) => title.toLowerCase().replace(/시즌\s*\d+$/, '').replace(/[^\p{L}\p{M}\p{N}]/gu, '');
const titleKeys = (work) => [work.title, work.originalTitle, work.englishTitle].filter(Boolean).map(titleKey).filter(Boolean);

let curatedByTitle = null;
function isCurated(work) {
  if (!curatedByTitle) {
    curatedByTitle = new Map();
    works.forEach((item) => titleKeys(item).forEach((key) => {
      curatedByTitle.set(key, [...(curatedByTitle.get(key) ?? []), item.year]);
    }));
  }
  return titleKeys(work).some((key) => (curatedByTitle.get(key) ?? [])
    .some((year) => !year || !work.year || Math.abs(year - work.year) <= 1));
}

function restoreLoaded() {
  try {
    JSON.parse(sessionStorage.getItem(LOADED_KEY)).map(cleanLoadedWork).filter(Boolean).forEach((work) => loadedWorks.set(work.id, work));
  } catch {
    // 기억해 둔 목록이 없거나 저장이 막힌 환경
  }
}

// 다음 쪽을 불러온다. 이미 있는 작품만 나온 쪽은 건너뛰고 새 작품이 나올 때까지 최대 3쪽을 본다
async function loadMore(country) {
  const more = moreByCountry[country] ??= { ids: [], page: 0, hasMore: true, status: 'idle' };
  if (more.status === 'loading' || !more.hasMore) return;
  more.status = 'loading';
  const before = more.ids.length;
  try {
    for (let tries = 0; tries < 3 && more.hasMore && more.ids.length === before; tries += 1) {
      const response = await fetch(`/api/discover?${new URLSearchParams({ country, page: more.page + 1 })}`);
      if (!response.ok) throw new Error(String(response.status));
      const data = await response.json();
      data.works.map(cleanLoadedWork).filter((work) => work && !isCurated(work) && !more.ids.includes(work.id)).forEach((work) => {
        loadedWorks.set(work.id, work);
        more.ids.push(work.id);
      });
      more.page += 1;
      more.hasMore = Boolean(data.hasMore);
    }
    more.status = 'idle';
  } catch {
    more.status = 'error';
  }
  try {
    sessionStorage.setItem(LOADED_KEY, JSON.stringify([...loadedWorks.values()]));
  } catch {
    // 저장이 막힌 환경: 새로고침하면 다시 불러오면 된다
  }
}

restoreLoaded();
