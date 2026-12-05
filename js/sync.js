// 클라우드 동기화의 순수 함수: 브라우저 기록과 클라우드 기록을 합친다 (DOM·네트워크를 쓰지 않아 테스트할 수 있다)
// 처음 로그인하거나, 로그인한 채로 저장이 클라우드에 올라가지 못했을 때만 합친다. 평소에는 클라우드가 기준이다

// 기록 하나가 마지막으로 바뀐 날: 보관·감상 완료·회차 날짜 중 가장 늦은 날
function entryUpdatedAt(entry) {
  return [entry.savedAt, entry.watchedAt, entry.episodeAt].filter((d) => typeof d === 'string').sort().pop() || '';
}

function isValidEntry(entry) {
  return Boolean(entry) && typeof entry === 'object' && !Array.isArray(entry)
    && ['want', 'watching', 'watched'].includes(entry.status) && typeof entry.savedAt === 'string';
}

// 같은 작품이 양쪽에 있으면 더 늦게 바뀐 쪽, 날짜가 같으면 클라우드 쪽을 남긴다
function mergeLibrary(local, cloud) {
  const merged = {};
  const sources = [cloud, local].map((side) => (side && typeof side === 'object' && !Array.isArray(side) ? side : {}));
  const ids = new Set([...Object.keys(sources[0]), ...Object.keys(sources[1])]);
  ids.forEach((id) => {
    const fromCloud = isValidEntry(sources[0][id]) ? sources[0][id] : null;
    const fromLocal = isValidEntry(sources[1][id]) ? sources[1][id] : null;
    if (fromCloud && fromLocal) merged[id] = entryUpdatedAt(fromLocal) > entryUpdatedAt(fromCloud) ? fromLocal : fromCloud;
    else if (fromCloud || fromLocal) merged[id] = fromCloud || fromLocal;
  });
  return merged;
}

// 구독은 id로 합친다 (같은 id면 클라우드 쪽). isValid는 subscriptions.js의 isValidSubscription
function mergeSubscriptions(local, cloud, isValid) {
  const byId = new Map();
  [local, cloud].forEach((side) => {
    (Array.isArray(side) ? side : []).filter(isValid).forEach((item) => byId.set(item.id, item));
  });
  return [...byId.values()];
}

// OST는 작품마다 곡 id로 합친다 (같은 id면 클라우드 쪽). clean은 ost.js의 cleanOst
function mergeOst(local, cloud, clean) {
  const sides = [clean(local), clean(cloud)];
  const merged = {};
  new Set([...Object.keys(sides[0]), ...Object.keys(sides[1])]).forEach((workId) => {
    const byId = new Map();
    sides.forEach((side) => (side[workId] ?? []).forEach((track) => byId.set(track.id, track)));
    merged[workId] = [...byId.values()];
  });
  return clean(merged);
}

// 저장 내용 비교용: 키 순서와 상관없이 같은지
function sameRecords(a, b) {
  const stable = (value) => JSON.stringify(value, (key, v) => (v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));
  return stable(a) === stable(b);
}
