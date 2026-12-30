// 실행: node tests/search.test.js — 브라우저 전역 스크립트를 같은 컨텍스트에 올려 검색 규칙을 확인한다
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({});
for (const file of ['js/data.js', 'js/search.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context);
}
// vm 안의 배열은 프로토타입이 달라 deepStrictEqual이 실패하므로 JSON으로 꺼낸다
const run = (code) => JSON.parse(vm.runInContext(`JSON.stringify(${code})`, context));
const titles = (query, filters = {}) =>
  run(`filterWorks(works, ${JSON.stringify(query)}, ${JSON.stringify({ country: "", genre: "", period: "", theme: "", ...filters })}).map((w) => w.title)`);

// 홈 주제 칩이 실제 결과로 이어지는지
for (const topic of ['조선시대', '시간여행', '신화·전설', '일본 여름', '성장']) {
  assert.ok(titles(topic).length > 0, `주제 '${topic}' 결과 없음`);
}
// 여러 단어는 모두 만족해야 한다: 일본 작품 중 여름 소재만
assert.deepStrictEqual(titles('일본 여름').sort(), ['기쿠지로의 여름', '시간을 달리는 소녀', '썸머 워즈', '이웃집 토토로', '추억은 방울방울', '마루 밑 아리에티', '추억의 마니', '날씨의 아이'].sort());
// 제목 일부, 대소문자 무시
assert.deepStrictEqual(titles('왕이 된'), ['광해, 왕이 된 남자']);
assert.ok(titles('sf').includes('인터스텔라'));
// 빈 검색어는 전체
assert.strictEqual(titles('').length, run("works.length"));
// 검색어 + 필터 조합
assert.deepStrictEqual(titles('시간여행', { country: 'US' }), ['백 투 더 퓨처']);
assert.deepStrictEqual(titles('조선시대', { genre: '호러' }), ['킹덤']);
assert.deepStrictEqual(titles('없는작품'), []);
// id 중복과 홈 큐레이션 id 오타 방지
const ids = run("works.map((w) => w.id)");
assert.strictEqual(new Set(ids).size, ids.length, 'id 중복');
for (const id of run("collections.flatMap((c) => c.workIds)")) assert.ok(ids.includes(id), `기획전에 없는 id: ${id}`);

// 딱 맞는 작품과 글자만 들어간 작품 (연표까지 합친 전체 목록)
const all = vm.createContext({});
for (const file of ['js/data.js', 'js/timeline-data.js', 'js/timeline-merge.js', 'js/search.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), all);
}
const split = (query, filters = {}) => JSON.parse(vm.runInContext(`JSON.stringify((() => {
  const found = filterWorks(works, ${JSON.stringify(query)}, ${JSON.stringify(filters)});
  const close = found.filter((w) => isCloseMatch(w, ${JSON.stringify(query)}));
  return { close: close.map((w) => w.title), loose: found.filter((w) => !close.includes(w)).map((w) => w.title) };
})())`, all));
const india = split('인도');
assert.ok(india.close.includes('라가안') && !india.close.includes('미인도'));
assert.deepStrictEqual(india.loose, ['미인도']);
assert.ok(split('길동').loose.includes('쾌도 홍길동'), '단어 중간만 맞아도 사라지지는 않는다');
assert.strictEqual(split('').loose.length, 0);
for (const query of ['난노', 'girl from nowhere', 'เด็กใหม่', '태국 학교']) assert.ok(split(query).close.includes('그녀의 이름은 난노'), query);

for (const query of ['닥터후', '닥터 후', 'doctor who', '영국 시간여행']) assert.ok(split(query).close.includes('닥터 후'), query);

for (const query of ['로마', '고대 로마', '이탈리아']) assert.ok(split(query).close.includes('글래디에이터'), query);
assert.ok(split('폴리네시아').loose.concat(split('폴리네시아').close).includes('모아나'));

for (const [query, title] of [['어벤저스', '어벤져스'], ['쥬라기공원', '쥬라기 공원'], ['주만지', '쥬만지'], ['미라', '미이라'], ['캡틴 아메리카', '퍼스트 어벤져'], ['이집트', '미이라'], ['공룡', '쥬라기 공원']]) {
  assert.ok(split(query).close.includes(title), query);
}

// 쪽 나누기: 12편씩, 범위를 벗어난 번호는 가까운 쪽
const page = (count, number) => { const p = run(`pageOf(Array.from({ length: ${count} }, (_, i) => i), ${number})`); return [p.items[0] ?? null, p.items.length, p.current, p.total]; };
assert.deepStrictEqual(page(25, 3), [24, 1, 3, 3]);
assert.deepStrictEqual(page(25, 9), [24, 1, 3, 3]);
assert.deepStrictEqual(page(12, 0), [0, 12, 1, 1]);
assert.deepStrictEqual(page(0, 1), [null, 0, 1, 1]);

// 국가: 만든 나라와 배경 나라 어느 쪽으로도 찾는다
for (const country of ['US', 'KR', 'JP']) assert.ok(split('', { country }).close.includes('파친코 시즌 1'), country);
assert.ok(split('', { country: 'JP' }).close.includes('쇼군'));
// 나라 코드에는 모두 이름이 있고, 제목이 겹쳐 연표 정보가 엉뚱한 작품에 붙지 않는다
assert.ok(vm.runInContext('works.every((w) => workCountries(w).every((code) => COUNTRY_LABELS[code]))', all));
assert.strictEqual(vm.runInContext("works.filter((w) => w.country !== 'KR' && w.tl).map((w) => w.title).join()", all), '파친코 시즌 1');
const allTitles = JSON.parse(vm.runInContext('JSON.stringify(works.map((w) => w.title))', all));
assert.strictEqual(new Set(allTitles).size, allTitles.length, '제목 중복');

console.log('search tests passed');
