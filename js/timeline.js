// ---------- 연표 화면: 배경 시대순으로 작품과 볼 수 있는 곳을 보여 준다 ----------
// '봤어요'와 보관 버튼은 보관함(library)에 그대로 기록되어 마이 통계에도 잡힌다
const tl = { tab: 'all', platform: 'all', kind: 'all', genre: 'all', q: '' };
const TL_TAB_NAMES = Object.fromEntries(TABS.map((t) => [t.id, t.t]));

function esc(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function tlSearching() { return Boolean(tl.q.replace(/\s+/g, '')); }

// 한 글자만 맞아도 결과에 넣고, 이름에 많이 맞을수록 위로 올린다
function tlScore(w) {
  const q = tl.q.replace(/\s+/g, '').toLowerCase();
  if (!q) return 1;
  const name = w.n.toLowerCase();
  const rest = `${w.s} ${w.y} ${w.g} ${w.air || ''}`.toLowerCase();
  let score = 0;
  new Set(q).forEach((c) => {
    if (name.includes(c)) score += 3;
    else if (rest.includes(c)) score += 1;
  });
  if (name.includes(q)) score += 20;
  return score;
}

function tlMine() {
  const names = new Set(subscriptions.map((item) => item.name));
  return Object.keys(TL_PLATFORM_TO_OTT).filter((key) => names.has(TL_PLATFORM_TO_OTT[key]));
}

function tlMatches(w, mine) {
  if (tlSearching() && tlScore(w) <= 0) return false;
  if (tl.kind !== 'all' && w.k !== tl.kind) return false;
  if (tl.genre !== 'all' && w.g !== tl.genre) return false;
  if (tl.platform === 'all') return true;
  if (tl.platform === 'free') return w.hasFree;
  if (tl.platform === 'mine') return w.sub.some((p) => mine.includes(p));
  return w.sub.includes(tl.platform);
}

function tlChips(el, items, current, onPick, extraClass) {
  el.innerHTML = '';
  items.forEach(([value, label, cls, count]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `tl-chip${extraClass ? ` ${extraClass}` : ''}${cls ? ` ${cls}` : ''}`;
    b.textContent = label;
    if (count != null) {
      const n = document.createElement('span');
      n.className = 'tl-n';
      n.textContent = count;
      b.append(n);
    }
    b.setAttribute('aria-pressed', String(current === value));
    b.addEventListener('click', () => { onPick(value); renderTimeline(); });
    el.append(b);
  });
}

function tlWhere(w) {
  let tags = w.unk ? '<span class="tl-tag unk">시청처 확인 전</span>' : '';
  w.sub.forEach((p) => { tags += `<span class="tl-tag">${esc((w.note && w.note[p]) || P[p])}</span>`; });
  (w.free || []).forEach((t) => { tags += `<span class="tl-tag free">${esc(t)} · 무료</span>`; });
  (w.paid || []).forEach((p) => { tags += `<span class="tl-tag paid">${esc(P[p] || p)} · 별도 결제</span>`; });
  return tags;
}

function renderTimeline() {
  const mine = tlMine();
  if (tl.platform === 'mine' && !mine.length) tl.platform = 'all';
  const searching = tlSearching();

  tlChips(document.getElementById('tl-tabs'), TABS.map((t) => [t.id, t.t, t.cls,
    W.filter((w) => (t.id === 'all' || w.tab === t.id) && tlMatches(w, mine)).length]),
  searching ? null : tl.tab, (v) => {
    tl.tab = v; tl.q = ''; document.getElementById('tl-find').value = '';
    document.getElementById('tl-top').scrollIntoView();
  }, 'tab');

  const platforms = [['all', '전체'], ...(mine.length ? [['mine', '내 구독', 'mine']] : []),
    ...Object.keys(P).map((k) => [k, P[k]]), ['free', '무료']];
  tlChips(document.getElementById('tl-platforms'), platforms, tl.platform, (v) => { tl.platform = v; });
  tlChips(document.getElementById('tl-genres'), [['all', '전체'], ...GENRES.map((g) => [g, g])], tl.genre, (v) => { tl.genre = v; });
  tlChips(document.getElementById('tl-kinds'), [['all', '영화·드라마 전체'], ['영화', '영화'], ['드라마', '드라마']], tl.kind, (v) => { tl.kind = v; });

  const tab = TABS.find((t) => t.id === tl.tab);
  const list = document.getElementById('tl-list');
  list.className = !searching && tab.cls === 'slip' ? 'slipmode' : '';
  document.getElementById('tl-end').hidden = searching || tl.tab !== 'modern';
  document.getElementById('tl-hint').textContent = searching ? '모든 시대에서 찾는 중 · 이름에 글자가 많이 맞는 순서예요' : '';

  const arr = searching ? W.slice().sort((a, b) => (tlScore(b) - tlScore(a)) || (a.o - b.o))
    : tl.tab === 'all' ? W.slice().sort((a, b) => (a.go - b.go) || (a.o - b.o)) : W;

  let out = '';
  let shown = 0;
  let lastGroup = -1;
  arr.forEach((w) => {
    if ((!searching && tl.tab !== 'all' && w.tab !== tl.tab) || !tlMatches(w, mine)) return;
    shown += 1;
    if (searching) {
      if (lastGroup === -1) { out += '<div class="tl-era"><b>검색</b><span>검색 결과</span></div><ol class="tl-rail">'; lastGroup = 0; }
    } else {
      const key = tl.tab === 'all' ? w.go : w.o;
      let gi = 0;
      while (gi < tab.groups.length - 1 && key >= tab.groups[gi].to) gi += 1;
      if (gi !== lastGroup) {
        if (lastGroup !== -1) out += '</ol>';
        out += `<div class="tl-era"><b>${esc(tab.groups[gi].y)}</b><span>${esc(tab.groups[gi].t)}</span></div><ol class="tl-rail">`;
        lastGroup = gi;
      }
    }
    const entry = library[w.wid];
    const done = entry?.status === 'watched';
    const saved = Boolean(entry);
    out += `<li class="tl-work${done ? ' done' : ''}">
      <div class="tl-top-row"><p class="tl-year">${esc(w.y)}${searching || tl.tab === 'all' ? ` · ${esc(TL_TAB_NAMES[w.tab])}` : ''}</p><span class="tl-kind">${w.k} · ${esc(w.g)}</span></div>
      <h3 class="tl-title"><a href="#/work/${w.wid}">${esc(w.n)}</a></h3>
      ${w.air ? `<p class="tl-air">${esc(w.air)}</p>` : ''}
      <p class="tl-sub">${esc(w.s)}</p>
      <div class="tl-where">${tlWhere(w)}</div>
      <div class="tl-actions">
        <button type="button" class="tl-act" data-action="seen" data-id="${w.wid}" aria-pressed="${done}" aria-label="${esc(w.n)} 봤어요">
          <i class="${done ? 'fas fa-circle-check' : 'far fa-circle'}" aria-hidden="true"></i> 봤어요</button>
        <button type="button" class="tl-act" data-action="save" data-id="${w.wid}" aria-pressed="${saved}" aria-label="${esc(w.n)} 보관하기">
          <i class="${saved ? 'fas' : 'far'} fa-bookmark" aria-hidden="true"></i> ${saved ? '보관됨' : '보관'}</button>
      </div>
    </li>`;
  });
  if (lastGroup !== -1) out += '</ol>';
  if (!shown) out = '<p class="empty-state">조건에 맞는 작품이 없어요. 다른 시대 탭이나 조건을 골라 보세요.</p>';
  list.innerHTML = out;

  document.getElementById('tl-count').textContent = `${shown}편`;
  const seenCount = W.filter((w) => library[w.wid]?.status === 'watched').length;
  document.getElementById('tl-prog').textContent = `본 작품 ${seenCount} / ${W.length}`;
}

// 봤어요: 감상 완료로 기록하고, 다시 누르면 보관함에서 뺀다
function toggleSeen(id) {
  if (library[id]?.status === 'watched') {
    delete library[id];
    saveLibrary();
  } else {
    setStatus(id, 'watched');
  }
}

// 작품 상세에 붙는 '볼 수 있는 곳' 영역 (연표 데이터가 있는 작품만)
function watchSection(work) {
  const w = work.tl;
  if (!w) return '';
  return `
    <section class="detail-section">
      <h2 class="section-title">볼 수 있는 곳</h2>
      <div class="tl-where">${tlWhere(w)}</div>
      <p class="stats-note tl-detail-note">배경 ${esc(w.y)}${w.air ? ` · ${esc(w.air)}` : ''} · <a href="#/timeline?tab=${w.tab}">연표에서 보기</a></p>
    </section>`;
}

document.getElementById('tl-find').addEventListener('input', (event) => {
  tl.q = event.target.value;
  renderTimeline();
});
document.getElementById('tl-total').textContent = W.length;
