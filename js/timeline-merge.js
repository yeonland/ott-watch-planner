// 연표 작품을 SCENE SIDE 카탈로그(works)와 기획전(collections)에 합친다 — DOM을 쓰지 않아 테스트에서도 불러올 수 있다
// 같은 제목이 이미 카탈로그에 있으면 그 작품에 시청 정보만 붙이고, 없으면 새 작품으로 넣는다
// id는 제목에서 만들어서, 데이터 순서가 바뀌어도 보관함 기록이 같은 작품을 가리킨다
const TL_PLATFORM_TO_OTT = { netflix: '넷플릭스', tving: '티빙', wavve: '웨이브', watcha: '왓챠', coupang: '쿠팡플레이', disney: '디즈니+', apple: '애플TV+' };

// 연표 작품은 대부분 한국 제작이다. 다른 나라에서 만들었거나 배경이 다른 작품만 여기에 적는다
const TL_ORIGIN = {
  '파친코 시즌 1': { country: 'US', settings: ['KR', 'JP'], englishTitle: 'Pachinko' },
};

function tlHashId(name) {
  let h = 0;
  for (const ch of name) h = (Math.imul(h, 31) + ch.codePointAt(0)) | 0;
  return `tl-${(h >>> 0).toString(36)}`;
}

function tlPeriods(w) {
  if (w.tab === 'misc') return [];
  if (w.alt && w.y.includes('가상의 조선')) return ['조선시대'];
  if (w.alt && w.y.includes('가상의 세계')) return [];
  if (w.o < 918) return ['삼국·남북국'];
  if (w.o < 1392) return ['고려'];
  if (w.o < 1894) return ['조선시대'];
  if (w.o < 1910) return ['대한제국'];
  if (w.o < 1946) return ['일제강점기'];
  if (w.o >= 2000) return ['현대'];
  return [`${Math.floor(w.o / 10) * 10}년대`];
}

(function mergeTimeline() {
  const byTitle = new Map(works.map((work) => [work.title, work]));
  W.forEach((w) => {
    const existing = byTitle.get(w.n);
    if (existing) {
      existing.tl = w;
      w.wid = existing.id;
      return;
    }
    const yearMatch = /(\d{4})/.exec(w.air || '');
    const work = {
      id: tlHashId(w.n),
      title: w.n,
      year: yearMatch ? Number(yearMatch[1]) : null,
      type: w.k === '영화' ? 'movie' : 'drama',
      media: w.k === '영화' ? 'movie' : 'tv',
      country: 'KR',
      genres: [w.g],
      periods: tlPeriods(w),
      themes: [...(w.slip ? ['시간여행'] : []), ...(w.alt ? ['가상 왕실'] : [])],
      synopsis: w.misc ? `${w.air} 작품. 배경 시기는 아직 확인하지 못했어요.` : w.s,
      tl: w,
      ...TL_ORIGIN[w.n],
    };
    w.wid = work.id;
    works.push(work);
    byTitle.set(w.n, work);
  });

  const ids = (titles) => titles.map((title) => byTitle.get(title)?.id).filter(Boolean);
  collections.unshift(
    { id: 'independence', title: '독립을 향한 시간', description: '3·1운동부터 광복까지, 스크린 속 독립운동',
      workIds: ids(['항거: 유관순 이야기', '봉오동 전투', '밀정', '암살', '하얼빈', '말모이', '동주']) },
    { id: 'great-sageuk', title: '대하사극으로 걷는 한국사', description: '고구려에서 임진왜란까지, 긴 호흡의 역사극',
      workIds: ids(['주몽', '선덕여왕', '문무', '태조 왕건', '고려 거란 전쟁', '정도전', '불멸의 이순신']) },
  );
})();
