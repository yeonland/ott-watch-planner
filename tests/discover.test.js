// 실행: node tests/discover.test.js — 나라별 불러오기 API와 불러온 작품의 보관·중복 규칙을 확인한다
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const handler = require('../api/discover.js');

const item = (id, title, original, extra = {}) => ({ id, title, original_title: original, release_date: '2004-05-01', genre_ids: [18], poster_path: `/p${id}.jpg`, overview: '소개', ...extra });
const show = (id, name, extra = {}) => ({ id, name, original_name: name, first_air_date: '2020-01-01', genre_ids: [18], poster_path: null, overview: '', ...extra });

async function call(query) {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await handler({ query }, res);
  return res;
}

(async () => {
  // API: 잘못된 요청과 키 없음
  assert.strictEqual((await call({ country: 'XX' })).code, 400);
  assert.strictEqual((await call({ country: 'TH', page: '99' })).code, 400);
  delete process.env.TMDB_API_KEY;
  assert.strictEqual((await call({ country: 'TH' })).code, 503);

  process.env.TMDB_API_KEY = 'test';
  global.fetch = async (url) => {
    const { pathname, searchParams } = new URL(url);
    const english = searchParams.get('language') === 'en-US';
    assert.strictEqual(searchParams.get('with_origin_country'), 'TH');
    const results = pathname.endsWith('/movie')
      ? [item(1, english ? 'Shutter' : '셔터', 'ชัตเตอร์'), item(2, english ? 'Thai Film' : 'หนังไทย', 'หนังไทย'), item(3, english ? 'Pee Mak' : '피막', 'พี่มาก..พระโขนง', { release_date: '2013-03-28' })]
      : [show(4, '<b>드라마</b>'), show(5, '토크쇼', { genre_ids: [10767] })];
    return { ok: true, json: async () => ({ results, total_pages: 1 }) };
  };
  const { code, body } = await call({ country: 'TH' });
  assert.strictEqual(code, 200);
  assert.deepStrictEqual(body.works.map((w) => w.title), ['셔터', '<b>드라마</b>', 'Thai Film', '피막'], '영화·드라마를 섞고, 읽기 어려운 원제는 영어로, 토크쇼는 뺀다');
  assert.strictEqual(body.hasMore, false);

  // 브라우저: 이미 있는 작품(피막)은 빼고, 보관하면 작품 정보가 기록에 남는다
  const store = () => { const data = {}; return { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } }; };
  const context = vm.createContext({ localStorage: store(), sessionStorage: store(), URLSearchParams, fetch: async () => ({ ok: true, json: async () => body }) });
  for (const file of ['data', 'timeline-data', 'timeline-merge', 'search', 'library', 'discover']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', `js/${file}.js`), 'utf8'), context);
  }
  const run = (js) => JSON.parse(vm.runInContext(`JSON.stringify(${js})`, context) ?? 'null');
  await vm.runInContext("loadMore('TH')", context);
  assert.deepStrictEqual(run('moreByCountry.TH.ids'), ['tmdb-movie-1', 'tmdb-tv-4', 'tmdb-movie-2']);
  vm.runInContext("toggleSaved('tmdb-movie-1'); setEpisode('tmdb-tv-4', 3); toggleSaved('work-001'); loadedWorks.clear()", context);
  assert.strictEqual(run("findLoadedWork('tmdb-movie-1').title"), '셔터', '다음 방문에도 보관한 작품을 찾는다');
  assert.strictEqual(run("library['tmdb-tv-4'].episode"), 3);
  assert.strictEqual(run("library['work-001'].work ?? null"), null, '직접 고른 작품에는 정보를 겹쳐 적지 않는다');
  assert.strictEqual(run('allWorks().length - works.length'), 2);
  assert.ok(run("isCurated({ title: '파친코', year: 2022 })") && !run("isCurated({ title: 'Hero', year: 1997 })"));

  // 잘못된 정보는 받지 않는다
  assert.strictEqual(run("cleanLoadedWork({ id: 'tmdb-movie-1\" onclick', title: 'x', country: 'TH', type: 'movie' })"), null);
  assert.strictEqual(run("cleanLoadedWork({ id: 'tmdb-movie-1', title: 'x', country: 'TH', type: 'movie', posterUrl: 'https://evil.example/a.jpg' }).posterUrl ?? null"), null);

  // 실패하면 오류로 표시하고 다시 누를 수 있다
  context.fetch = async () => ({ ok: false, status: 502 });
  await vm.runInContext("loadMore('FR')", context);
  assert.deepStrictEqual(run('[moreByCountry.FR.status, moreByCountry.FR.hasMore]'), ['error', true]);
  console.log('discover tests passed');
})();
