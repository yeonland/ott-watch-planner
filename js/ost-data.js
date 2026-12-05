// 공식 OST: SCENE SIDE가 직접 정리한 대표곡 (2026-12 기준, 작품 제목으로 연결한다)
// 곡 정보만 두고 음원은 다루지 않는다. 듣기는 유튜브 검색으로 연결한다
// 원제가 외국어인 곡은 title에 한국어 제목, original에 원제를 적는다 (원제로도 검색된다)
const OFFICIAL_OST = {
  '쾌도 홍길동': [
    { title: '만약에', artist: '태연' },
  ],
  '왕의 남자': [
    { title: '인연', artist: '이선희' },
  ],
  '도깨비': [
    { title: 'Stay With Me', artist: '찬열, 펀치' },
    { title: '첫눈처럼 너에게 가겠다', artist: '에일리' },
    { title: 'Beautiful', artist: '크러쉬' },
    { title: 'I Miss You', artist: '소유' },
  ],
  '응답하라 1988': [
    { title: '걱정말아요 그대', artist: '이적' },
    { title: '소녀', artist: '오혁' },
    { title: '청춘', artist: '김필 (Feat. 김창완)' },
    { title: '혜화동', artist: '박보람' },
  ],
  '시그널': [
    { title: '회상', artist: '장범준' },
  ],
  '너의 이름은.': [
    { title: '전전전세', original: '前前前世', artist: 'RADWIMPS' },
    { title: '스파클', original: 'スパークル', artist: 'RADWIMPS' },
  ],
  '센과 치히로의 행방불명': [
    { title: '언제나 몇 번이라도', original: 'いつも何度でも', artist: '기무라 유미' },
  ],
};

function officialOst(work) {
  return OFFICIAL_OST[work.title] ?? [];
}

// 탐색 검색에 쓰는 OST 낱말: 곡 제목·원제·가수
function officialOstKeywords(work) {
  return officialOst(work).flatMap((track) => [track.title, track.original, track.artist]).filter(Boolean);
}
