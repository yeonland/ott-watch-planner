// 실행: node tests/ost.test.js — OST 기록 추가·삭제·검증, 유튜브 링크, 클라우드 합치기를 확인한다
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const store = {};
const context = vm.createContext({
  localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
});
for (const file of ['js/library.js', 'js/ost.js', 'js/sync.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context);
}
const run = (code) => vm.runInContext(code, context);
const json = (code) => JSON.parse(run(`JSON.stringify(${code})`));

// 추가: 앞뒤 공백 정리, 제목 필수, 같은 곡은 한 번만
assert.strictEqual(run(`addTrack('kingdom', '  나 항상   그대를 ', ' 이선희 ')`), null);
assert.deepStrictEqual(json(`ostRecords.kingdom.map((t) => [t.title, t.artist])`), [['나 항상 그대를', '이선희']]);
assert.strictEqual(run(`addTrack('kingdom', '   ')`), '곡 제목을 적어 주세요.');
assert.strictEqual(run(`addTrack('kingdom', '나 항상 그대를', '이선희')`), '이미 남긴 곡이에요.');
assert.ok(run(`addTrack('kingdom', 'a'.repeat(81))`).includes('80자'));
assert.strictEqual(run(`addTrack('kingdom', '가시리')`), null, '가수는 비워도 된다');
assert.strictEqual(JSON.parse(store['scene-side-ost']).kingdom.length, 2, '브라우저에 저장된다');

// 유튜브 검색 주소: 곡·가수·작품명·OST, 한글은 인코딩
const url = json(`youtubeSearchUrl({ title: '나 항상 그대를', artist: '이선희' }, '주몽')`);
assert.ok(url.startsWith('https://www.youtube.com/results?search_query='));
assert.strictEqual(decodeURIComponent(url.split('=')[1]), '나 항상 그대를 이선희 주몽 OST');
assert.strictEqual(decodeURIComponent(json(`youtubeSearchUrl({ title: 'A&B', artist: '' }, '킹덤')`).split('=')[1]), 'A&B 킹덤 OST');

// 보관함 OST 탭: 데이터에 없는 작품은 빼고 최근 순
run(`ostRecords.gone = [{ id: 'x', title: '사라진 작품 곡', artist: '', addedAt: '2026-12-05' }]`);
assert.deepStrictEqual(json(`allTracks([{ id: 'kingdom' }]).map((t) => t.workId)`), ['kingdom', 'kingdom']);

// 삭제: 마지막 곡을 지우면 작품 칸도 없어진다
const ids = json(`ostRecords.kingdom.map((t) => t.id)`);
ids.forEach((id) => run(`removeTrack('kingdom', '${id}')`));
assert.strictEqual(json(`ostRecords.kingdom ?? null`), null);

// 잘못된 저장값은 버린다
assert.deepStrictEqual(json(`cleanOst({ a: [{ id: 'ok', title: '곡', artist: '', addedAt: '2026-12-01' }, { id: 1 }], b: 'x', c: [] })`),
  { a: [{ id: 'ok', title: '곡', artist: '', addedAt: '2026-12-01' }] });
assert.deepStrictEqual(json(`cleanOst(null)`), {});

// 클라우드와 합치기: 작품마다 곡 id로 합침
const merged = json(`mergeOst(
  { a: [{ id: '1', title: '로컬', artist: '', addedAt: '2026-12-01' }, { id: '2', title: '둘', artist: '', addedAt: '2026-12-02' }] },
  { a: [{ id: '1', title: '클라우드', artist: '', addedAt: '2026-12-01' }], b: [{ id: '3', title: '셋', artist: '', addedAt: '2026-12-03' }] },
  cleanOst)`);
assert.deepStrictEqual(merged.a.map((t) => t.title), ['클라우드', '둘']);
assert.deepStrictEqual(Object.keys(merged).sort(), ['a', 'b']);

console.log('ost tests passed');
