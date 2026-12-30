// 나라별 작품 목록: TMDB에서 많이 평가된 순서로 영화·드라마를 섞어 돌려준다 (키는 서버에만 둔다)
const COUNTRIES = ['KR', 'JP', 'US', 'GB', 'CN', 'IN', 'TH', 'FR'];
const MAX_PAGE = 25;
const GENRES = {
  12: '모험', 14: '판타지', 16: '애니메이션', 18: '드라마', 27: '호러', 28: '액션', 35: '코미디', 36: '역사', 37: '서부극',
  53: '스릴러', 80: '범죄', 99: '다큐멘터리', 878: 'SF', 9648: '미스터리', 10402: '음악', 10749: '로맨스', 10751: '가족',
  10752: '전쟁', 10759: '액션', 10765: 'SF', 10766: '연속극', 10768: '전쟁',
};
const SKIP_TV = [10763, 10764, 10767]; // 뉴스·예능·토크쇼는 뺀다

// 한국어 제목이 없으면 TMDB가 원제를 돌려준다. 태국어처럼 읽기 어려운 원제면 영어 제목을 보여준다
function displayTitle(title, original, english) {
  const untranslated = title === original && !/[가-힣a-z]/i.test(title);
  return untranslated && english ? english : title;
}

function toWork(item, english, media, country) {
  const original = item.original_title ?? item.original_name ?? '';
  const title = displayTitle(item.title ?? item.name ?? '', original, english);
  const genreIds = item.genre_ids ?? [];
  const type = genreIds.includes(16) ? 'animation' : media === 'movie' ? 'movie' : genreIds.includes(99) ? 'series' : 'drama';
  return {
    id: `tmdb-${media}-${item.id}`,
    title,
    originalTitle: original && original !== title ? original : null,
    englishTitle: english || null,
    year: Number((item.release_date ?? item.first_air_date ?? '').slice(0, 4)) || null,
    type,
    media,
    country,
    genres: [...new Set(genreIds.map((id) => GENRES[id]).filter(Boolean))],
    posterUrl: item.poster_path ? `https://image.tmdb.org/t/p/w342${item.poster_path}` : null,
    synopsis: (item.overview ?? '').slice(0, 200),
  };
}

module.exports = async (req, res) => {
  const { country, page = '1' } = req.query;
  if (!COUNTRIES.includes(country) || !/^\d{1,2}$/.test(page) || Number(page) < 1 || Number(page) > MAX_PAGE) {
    return res.status(400).json({ error: 'invalid params' });
  }
  const token = process.env.TMDB_API_KEY;
  if (!token) return res.status(503).json({ error: 'TMDB_API_KEY not set' });

  const load = async (media, language) => {
    const params = new URLSearchParams({ with_origin_country: country, language, page, include_adult: 'false', sort_by: 'vote_count.desc' });
    const response = await fetch(`https://api.themoviedb.org/3/discover/${media}?${params}`, {
      headers: { Authorization: `Bearer ${token}`, accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`TMDB ${response.status}`);
    return response.json();
  };

  try {
    const [movies, moviesEn, shows, showsEn] = await Promise.all([
      load('movie', 'ko-KR'), load('movie', 'en-US'), load('tv', 'ko-KR'), load('tv', 'en-US'),
    ]);
    const convert = (list, listEn, media) => {
      const english = new Map(listEn.results.map((item) => [item.id, item.title ?? item.name]));
      return list.results
        .filter((item) => !(item.genre_ids ?? []).some((id) => SKIP_TV.includes(id)))
        .map((item) => toWork(item, english.get(item.id), media, country))
        .filter((work) => work.year && /[가-힣a-z0-9]/i.test(work.title)); // 연도가 없거나 읽을 수 없는 제목은 대부분 작품이 아니다
    };
    const lists = [convert(movies, moviesEn, 'movie'), convert(shows, showsEn, 'tv')];
    const works = [];
    for (let i = 0; i < Math.max(lists[0].length, lists[1].length); i += 1) {
      lists.forEach((list) => { if (list[i]) works.push(list[i]); });
    }
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).json({ works, hasMore: Number(page) < Math.min(MAX_PAGE, Math.max(movies.total_pages, shows.total_pages)) });
  } catch {
    return res.status(502).json({ error: 'TMDB request failed' });
  }
};
