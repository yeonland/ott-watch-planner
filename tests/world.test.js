// 실행: node tests/world.test.js — 세계 연표의 데이터와 눈금, 같은 때 작품 찾기를 확인한다
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const element = { addEventListener() {} };
const context = vm.createContext({ document: { getElementById: () => element } });
for (const file of ['data', 'timeline-data', 'timeline-merge', 'world-data', 'world']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', `js/${file}.js`), 'utf8'), context);
}
const run = (code) => JSON.parse(vm.runInContext(`JSON.stringify(${code})`, context));

// 적어 둔 작품이 모두 카탈로그에 있고 값이 맞다
assert.deepStrictEqual(run('Object.keys(WORLD_TIMES).filter((title) => !works.some((work) => work.title === title))'), []);
assert.ok(run('Object.values(WORLD_TIMES).every((t) => t.from <= t.to && t.when && WORLD_PLACES.some(([code]) => code === t.place))'));
// 눈금: 해 → 위치 → 해가 되돌아온다
for (const year of [-1290, -230, 180, 1392, 1586, 1600, 1813, 1945, 2013]) {
  assert.ok(Math.abs(run(`worldYear(worldX(${year}))`) - year) <= 1, String(year));
}
assert.ok(run('worldX(-9999)') === 0 && run('worldX(9999) === WORLD_WIDTH'));
// 1600년 무렵: 쇼군이 가장 먼저, 한국 작품도 함께
assert.strictEqual(run('worldAt(1600).near[0].work.title'), '쇼군');
assert.ok(run('koreaAt(1592).length') > 0);
// 작품이 없는 해는 가장 가까운 작품을 알려 준다
assert.strictEqual(run('worldAt(-700).near.length'), 0);
assert.strictEqual(run('worldAt(-700).nearest.work.title'), '영웅: 천하의 시작');
// '그 밖' 줄의 작품은 실제 장소 이름이 있고, 현대가 배경인 모험물은 넣지 않는다
assert.ok(run("Object.values(WORLD_TIMES).every((t) => (t.place === 'ETC') === Boolean(t.where))"));
assert.ok(run("!WORLD_TIMES['쥬라기 공원'] && !WORLD_TIMES['어벤져스']"));
// 시간을 넘나드는 작품은 카탈로그에 있고 그래프와 겹치지 않는다
assert.deepStrictEqual(run('Object.keys(WORLD_DRIFT).filter((title) => WORLD_TIMES[title] || !works.some((work) => work.title === title))'), []);
// 같은 줄의 작품끼리 겹치지 않는다
for (const [place] of run('WORLD_PLACES').slice(1)) {
  const packed = run(`packLane(worldItems().filter((item) => item.place === '${place}')).map(({ left, length, row, work }) => [row, left, left + Math.max(length, [...work.title].length * 12.5)])`);
  packed.forEach((a, i) => packed.slice(i + 1).forEach((b) => assert.ok(a[0] !== b[0] || a[2] <= b[1] || b[2] <= a[1], place)));
}
console.log('world tests passed');
