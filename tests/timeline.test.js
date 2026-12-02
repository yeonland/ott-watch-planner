// 실행: node tests/timeline.test.js — 연표 작품이 카탈로그에 겹치지 않게 합쳐지는지 확인한다
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({});
for (const file of ['js/data.js', 'js/timeline-data.js', 'js/timeline-merge.js', 'js/search.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context);
}
const run = (code) => JSON.parse(vm.runInContext(`JSON.stringify(${code})`, context));

// 모든 연표 작품이 카탈로그 작품 하나를 가리키고, id가 겹치지 않는다
assert.strictEqual(run('W.filter((w) => !w.wid).length'), 0);
const ids = run('works.map((w) => w.id)');
assert.strictEqual(new Set(ids).size, ids.length, 'id 중복');
// 이미 있던 작품은 새로 만들지 않고 기존 id에 시청 정보를 붙인다
assert.strictEqual(run("works.filter((w) => w.title === '킹덤').length"), 1);
assert.strictEqual(run("works.find((w) => w.title === '킹덤').id"), 'work-005');
assert.ok(run("Boolean(works.find((w) => w.title === '킹덤').tl)"));
// 제목에서 만든 id라 데이터 순서가 바뀌어도 같다 (보관함 기록 유지)
assert.strictEqual(run("works.find((w) => w.title === '암살').id"), run("tlHashId('암살')"));
// 탐색의 시대 태그로 찾을 수 있다
const titles = (query) => run(`filterWorks(works, ${JSON.stringify(query)}, { country: '', genre: '', period: '', theme: '' }).map((w) => w.title)`);
assert.ok(titles('일제강점기').includes('암살'));
assert.ok(titles('고려').includes('고려 거란 전쟁'));
assert.ok(titles('시간여행').includes('신의'));
// 기획전의 작품 id가 모두 실제 작품이다
assert.ok(run('collections.every((c) => c.workIds.length > 0 && c.workIds.every((id) => works.some((w) => w.id === id)))'));

console.log('timeline tests passed');
