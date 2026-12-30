// 검색어를 띄어쓰기로 나눠, 모든 단어가 제목이나 태그 중 하나에 들어 있어야 결과에 포함한다 ("일본 여름" = 일본 작품 중 여름 소재)
// 원제·영어 제목(君の名は。, Girl from Nowhere)과 공식 OST 곡·가수(前前前世, 태연 등)로도 찾을 수 있다

// 작품과 이어진 나라: 만든 나라 + 배경 나라
function workCountries(work) {
  return [...new Set([work.country, ...(work.settings ?? [])])];
}

function workKeywords(work) {
  const ost = typeof officialOstKeywords === 'function' ? officialOstKeywords(work) : [];
  const compactTitle = work.title.replace(/\s+/g, ''); // '닥터후'로 쳐도 '닥터 후'를 찾는다
  return [work.title, compactTitle, work.originalTitle, work.englishTitle, ...workCountries(work).map((code) => COUNTRY_LABELS[code]), TYPE_LABELS[work.type],
    work.settingText, ...(work.searchWords ?? []), ...work.genres, ...work.periods, ...work.themes, ...ost]
    .filter(Boolean)
    .map((keyword) => keyword.toLowerCase());
}

const queryWords = (query) => query.trim().toLowerCase().split(/\s+/).filter(Boolean);

function matchesQuery(work, query) {
  const keywords = workKeywords(work);
  return queryWords(query).every((word) => keywords.some((keyword) => keyword.includes(word)));
}

// 딱 맞음: 검색어가 단어의 첫 글자부터 맞는다. '인도'에 '미인도'는 글자만 들어간 것으로 본다
function isCloseMatch(work, query) {
  const keywords = workKeywords(work);
  const starts = keywords.flatMap((keyword) => keyword.split(/[^\p{L}\p{M}\p{N}]+/u));
  return queryWords(query).every((word) => [...keywords, ...starts].some((text) => text.startsWith(word)));
}

// 한 쪽에 보여줄 작품과 쪽 번호 (범위를 벗어난 번호는 가까운 쪽으로 맞춘다)
const PAGE_SIZE = 12;

function pageOf(list, page) {
  const total = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const current = Math.min(Math.max(1, page), total);
  return { items: list.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE), current, total };
}

function filterWorks(list, query, filters) {
  return list.filter((work) =>
    matchesQuery(work, query) &&
    (!filters.country || workCountries(work).includes(filters.country)) &&
    (!filters.genre || work.genres.includes(filters.genre)) &&
    (!filters.period || work.periods.includes(filters.period)) &&
    (!filters.theme || work.themes.includes(filters.theme)));
}
