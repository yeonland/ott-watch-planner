// OST 기록: 작품마다 기억에 남는 곡의 제목·가수만 남긴다 (음원은 다루지 않고, 듣기는 유튜브 검색으로 연결한다)
// 모양: { [workId]: [{ id, title, artist, original?, addedAt }] } — original은 외국 곡의 원제 — 작품 데이터와 분리해 id로 연결한다
const OST_KEY = 'scene-side-ost';
const OST_MAX_PER_WORK = 30;
const OST_MAX_LENGTH = 80;
let ostRecords = loadOst();

function isValidTrack(track) {
  return Boolean(track) && typeof track === 'object'
    && typeof track.id === 'string' && track.id.length > 0 && track.id.length <= 40
    && typeof track.title === 'string' && track.title.trim().length > 0 && track.title.length <= OST_MAX_LENGTH
    && typeof track.artist === 'string' && track.artist.length <= OST_MAX_LENGTH
    && (track.original === undefined || (typeof track.original === 'string' && track.original.length <= OST_MAX_LENGTH))
    && typeof track.addedAt === 'string';
}

// 잘못된 곡은 버리고, 곡이 하나도 없는 작품은 뺀다
function cleanOst(value) {
  const cleaned = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return cleaned;
  Object.entries(value).forEach(([workId, tracks]) => {
    const valid = (Array.isArray(tracks) ? tracks : []).filter(isValidTrack).slice(0, OST_MAX_PER_WORK);
    if (valid.length) cleaned[workId] = valid;
  });
  return cleaned;
}

function loadOst() {
  try {
    return cleanOst(JSON.parse(localStorage.getItem(OST_KEY)));
  } catch {
    return {};
  }
}

function saveOst() {
  try {
    localStorage.setItem(OST_KEY, JSON.stringify(ostRecords));
  } catch {
    // 저장이 막힌 환경: 이번 방문 동안만 유지된다
  }
  if (typeof onRecordsSaved === 'function') onRecordsSaved();
}

// 이미 내 OST에 있는 곡인지 (제목·가수, 대소문자·공백 무시)
function hasTrack(workId, { title, artist = '' }) {
  const norm = (text) => String(text ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  return (ostRecords[workId] ?? []).some((t) => norm(t.title) === norm(title) && norm(t.artist) === norm(artist));
}

// 곡 추가: 성공하면 null, 아니면 화면에 보여줄 이유
function addTrack(workId, title, artist = '', original = '') {
  const cleanTitle = String(title ?? '').trim().replace(/\s+/g, ' ');
  const cleanArtist = String(artist ?? '').trim().replace(/\s+/g, ' ');
  const cleanOriginal = String(original ?? '').trim().replace(/\s+/g, ' ').slice(0, OST_MAX_LENGTH);
  if (!cleanTitle) return '곡 제목을 적어 주세요.';
  if (cleanTitle.length > OST_MAX_LENGTH || cleanArtist.length > OST_MAX_LENGTH) return `제목과 가수는 ${OST_MAX_LENGTH}자까지 적을 수 있어요.`;
  const tracks = ostRecords[workId] ?? [];
  if (tracks.length >= OST_MAX_PER_WORK) return `한 작품에 ${OST_MAX_PER_WORK}곡까지 남길 수 있어요.`;
  if (hasTrack(workId, { title: cleanTitle, artist: cleanArtist })) return '이미 남긴 곡이에요.';
  const id = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const track = { id, title: cleanTitle, artist: cleanArtist, addedAt: today() };
  if (cleanOriginal) track.original = cleanOriginal;
  ostRecords[workId] = [...tracks, track];
  saveOst();
  return null;
}

function removeTrack(workId, trackId) {
  const tracks = (ostRecords[workId] ?? []).filter((t) => t.id !== trackId);
  if (tracks.length) ostRecords[workId] = tracks;
  else delete ostRecords[workId];
  saveOst();
}

function clearOst() {
  ostRecords = {};
  saveOst();
}

// 보관함 OST 탭: 데이터에 있는 작품의 곡만, 최근에 남긴 순서로
function allTracks(catalog) {
  return Object.entries(ostRecords)
    .filter(([workId]) => catalog.some((work) => work.id === workId))
    .flatMap(([workId, tracks]) => tracks.map((track) => ({ workId, track })))
    .sort((a, b) => b.track.addedAt.localeCompare(a.track.addedAt) || b.track.id.localeCompare(a.track.id));
}

// 유튜브 검색: 작품명까지 넣어 커버곡보다 원곡이 먼저 나오게 한다
// 외국 곡은 원제와 가수로 찾는 게 가장 정확해서 원제를 쓴다 (前前前世 RADWIMPS)
function youtubeSearchUrl(track, workTitle) {
  const query = (track.original ? [track.original, track.artist] : [track.title, track.artist, workTitle, 'OST']).filter(Boolean).join(' ');
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}
