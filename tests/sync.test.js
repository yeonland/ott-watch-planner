// 실행: node tests/sync.test.js — 브라우저 기록과 클라우드 기록을 합치는 규칙을 확인한다
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({});
for (const file of ['js/sync.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context);
}
const run = (code) => JSON.parse(vm.runInContext(`JSON.stringify(${code})`, context));

// 더 늦게 바뀐 쪽이 남고, 한쪽에만 있는 작품은 그대로 들어온다
const local = {
  both: { status: 'watching', savedAt: '2026-11-01', episode: 20, episodeAt: '2026-12-02' },
  tie: { status: 'want', savedAt: '2026-11-05' },
  onlyLocal: { status: 'want', savedAt: '2026-12-01' },
  broken: { status: 'deleted', savedAt: '2026-12-01' },
};
const cloud = {
  both: { status: 'watching', savedAt: '2026-11-01', episode: 12, episodeAt: '2026-11-20' },
  tie: { status: 'watched', savedAt: '2026-11-05', watchedAt: '2026-11-05' },
  onlyCloud: { status: 'watched', savedAt: '2026-10-01', watchedAt: '2026-10-03', rating: 5 },
};
context.local = local;
context.cloud = cloud;
const merged = run('mergeLibrary(local, cloud)');
assert.strictEqual(merged.both.episode, 20, '회차를 더 최근에 바꾼 브라우저 쪽');
assert.strictEqual(merged.tie.status, 'watched', '날짜가 같으면 클라우드 쪽');
assert.ok(merged.onlyLocal && merged.onlyCloud, '한쪽에만 있는 작품도 남는다');
assert.strictEqual(merged.broken, undefined, '잘못된 기록은 버린다');
assert.strictEqual(run('entryUpdatedAt(cloud.onlyCloud)'), '2026-10-03');

// 비어 있거나 잘못된 값이 와도 오류 없이 합친다
assert.deepStrictEqual(run('mergeLibrary(null, [1, 2])'), {});
assert.deepStrictEqual(Object.keys(run('mergeLibrary({}, cloud)')).sort(), ['both', 'onlyCloud', 'tie']);

// 구독은 id로 합치고, 같은 id면 클라우드 쪽
context.valid = (item) => Boolean(item) && typeof item.id === 'string' && Number.isInteger(item.price);
const subs = run(`mergeSubscriptions(
  [{ id: 'a', name: '넷플릭스', price: 13500 }, { id: 'b', name: '티빙', price: 9500 }, { id: 'x' }],
  [{ id: 'a', name: '넷플릭스', price: 17000 }, { id: 'c', name: '왓챠', price: 7900 }],
  valid)`);
assert.deepStrictEqual(subs.map((s) => `${s.id}:${s.price}`), ['a:17000', 'b:9500', 'c:7900']);

// 키 순서가 달라도 같은 기록으로 본다
assert.strictEqual(run('sameRecords({ a: { x: 1, y: 2 } }, { a: { y: 2, x: 1 } })'), true);
assert.strictEqual(run('sameRecords({ a: 1 }, { a: 2 })'), false);

console.log('sync tests passed');
