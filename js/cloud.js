// 클라우드 저장 (Supabase): 로그인하면 보관함·감상·별점·회차·구독 기록을 계정에 저장하고 기기끼리 맞춘다
// 로그인하지 않았거나 서버 설정이 없으면 지금처럼 이 브라우저(localStorage)에만 저장한다
// 평소에는 클라우드가 기준이고, 처음 로그인하거나 저장이 클라우드에 못 올라갔을 때만 두 기록을 합친다 (js/sync.js)
const CLOUD_DIRTY_KEY = 'scene-side-cloud-dirty'; // 로그인한 채 저장했는데 아직 클라우드에 못 올린 기록이 있다
const CLOUD_USER_KEY = 'scene-side-cloud-user';   // 이 브라우저의 기록을 마지막으로 맞춘 계정
const cloud = { client: null, user: null, status: 'off', lastSyncedAt: null, pushTimer: null, pulling: false };

function readFlag(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function writeFlag(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // 저장이 막힌 환경: 이번 방문 동안만 기억한다
  }
}

// 클라우드에서 받은 기록을 브라우저에도 적는다 (saveLibrary를 부르면 다시 업로드가 예약되므로 직접 쓴다)
function writeLocalRecords() {
  try {
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(library));
    localStorage.setItem(SUBSCRIPTIONS_KEY, JSON.stringify(subscriptions));
    localStorage.setItem(OST_KEY, JSON.stringify(ostRecords));
  } catch {
    // 저장이 막힌 환경: 화면의 기록은 그대로 유지된다
  }
}

// library.js·subscriptions.js가 저장할 때마다 부른다. 연달아 바뀌면 마지막 것만 올린다
function onRecordsSaved() {
  if (!cloud.user) return;
  writeFlag(CLOUD_DIRTY_KEY, '1');
  clearTimeout(cloud.pushTimer);
  cloud.pushTimer = setTimeout(pushRecords, 800);
}

async function pushRecords() {
  if (!cloud.user) return;
  setCloudStatus('saving');
  const { error } = await cloud.client.from('user_records').upsert({
    user_id: cloud.user.id, library, subscriptions, ost: ostRecords, updated_at: new Date().toISOString(),
  });
  if (error) {
    setCloudStatus('error');
    return;
  }
  writeFlag(CLOUD_DIRTY_KEY, null);
  cloud.lastSyncedAt = new Date();
  setCloudStatus('synced');
}

async function pullRecords() {
  if (!cloud.user || cloud.pulling) return;
  cloud.pulling = true;
  setCloudStatus('saving');
  try {
    const { data, error } = await cloud.client.from('user_records')
      .select('library, subscriptions, ost').eq('user_id', cloud.user.id).maybeSingle();
    if (error) {
      setCloudStatus('error');
      return;
    }
    const remoteLibrary = data?.library ?? {};
    const remoteSubscriptions = data?.subscriptions ?? [];
    const remoteOst = data?.ost ?? {};
    // 이 브라우저에서 처음 맞추는 계정이거나 못 올린 기록이 있으면 합치고, 아니면 클라우드 기록을 그대로 쓴다
    const merge = !data || readFlag(CLOUD_USER_KEY) !== cloud.user.id || readFlag(CLOUD_DIRTY_KEY) === '1';
    library = mergeLibrary(merge ? library : {}, remoteLibrary);
    subscriptions = mergeSubscriptions(merge ? subscriptions : [], remoteSubscriptions, isValidSubscription);
    ostRecords = mergeOst(merge ? ostRecords : {}, remoteOst, cleanOst);
    writeLocalRecords();
    writeFlag(CLOUD_USER_KEY, cloud.user.id);
    if (!data || !sameRecords(library, remoteLibrary) || !sameRecords(subscriptions, remoteSubscriptions) || !sameRecords(ostRecords, remoteOst)) {
      await pushRecords();
    } else {
      writeFlag(CLOUD_DIRTY_KEY, null);
      cloud.lastSyncedAt = new Date();
      setCloudStatus('synced');
    }
    renderCurrent();
  } finally {
    cloud.pulling = false;
  }
}

// 로그아웃: 같은 기기를 쓰는 다른 사람에게 기록이 보이지 않도록 이 브라우저의 기록을 지운다 (계정의 기록은 남는다)
async function signOutCloud() {
  clearTimeout(cloud.pushTimer);
  if (readFlag(CLOUD_DIRTY_KEY) === '1') await pushRecords();
  await cloud.client.auth.signOut();
  cloud.user = null;
  library = {};
  subscriptions = [];
  ostRecords = {};
  writeLocalRecords();
  writeFlag(CLOUD_DIRTY_KEY, null);
  writeFlag(CLOUD_USER_KEY, null);
  setCloudStatus('off');
  renderCurrent();
}

// ---------- 화면 ----------
const cloudEl = (id) => document.getElementById(id);

function setCloudStatus(status) {
  cloud.status = status;
  renderCloud();
}

function renderCloud() {
  const available = Boolean(cloud.client);
  const signedIn = Boolean(cloud.user);
  cloudEl('cloud-signed-out').hidden = !available || signedIn;
  cloudEl('cloud-signed-in').hidden = !signedIn;
  cloudEl('cloud-message').textContent = !available
    ? '클라우드 저장을 준비하고 있어요. 지금은 기록이 이 브라우저에만 저장돼요.'
    : signedIn
      ? '보관함·감상 기록·회차·OST·구독 정보가 계정에 저장되고, 로그인한 기기 어디서나 같은 기록을 볼 수 있어요.'
      : '로그인하면 기록이 계정에 저장돼서 휴대폰과 컴퓨터에서 같은 기록을 볼 수 있어요. 지금까지 이 브라우저에 남긴 기록도 함께 옮겨요.';

  if (signedIn) {
    cloudEl('cloud-account').textContent = cloud.user.email || '로그인됨';
    const time = cloud.lastSyncedAt?.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
    cloudEl('cloud-sync').textContent = {
      saving: '클라우드에 저장하는 중…',
      synced: `클라우드에 저장됨${time ? ` · ${time}` : ''}`,
      error: '클라우드에 저장하지 못했어요. 기록은 이 브라우저에 남아 있고, 인터넷이 다시 연결되면 올라가요.',
    }[cloud.status] || '';
    cloudEl('cloud-retry').hidden = cloud.status !== 'error';
  }

  const where = signedIn ? '계정(클라우드)과 이 브라우저에 함께 저장돼요.' : '지금 쓰는 브라우저에만 저장돼요. 다른 기기와 맞추려면 마이에서 로그인하세요.';
  cloudEl('archive-note').textContent = `보관함은 ${where}`;
  cloudEl('storage-note').textContent = signedIn
    ? '기록은 계정에 저장돼요. 보관함을 비우면 계정에 저장된 기록도 함께 지워져요.'
    : '기록은 이 브라우저에만 저장돼요. 브라우저 데이터를 지우면 함께 사라져요.';
}

// 로그인 뒤 돌아올 주소: 해시(#/...)가 있으면 로그인 코드(?code=)가 엉뚱한 곳에 붙어서 경로만 쓴다
const cloudRedirect = () => `${location.origin}${location.pathname}`;

cloudEl('cloud-google').addEventListener('click', async () => {
  const { error } = await cloud.client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: cloudRedirect() } });
  if (error) cloudEl('cloud-login-status').textContent = '구글 로그인을 시작하지 못했어요. 잠시 뒤 다시 시도해 주세요.';
});

cloudEl('cloud-email-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const input = cloudEl('cloud-email');
  const status = cloudEl('cloud-login-status');
  const email = input.value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    status.textContent = '이메일 주소를 확인해 주세요. 예: name@example.com';
    input.focus();
    return;
  }
  const button = event.target.querySelector('button[type="submit"]');
  button.disabled = true;
  const { error } = await cloud.client.auth.signInWithOtp({ email, options: { emailRedirectTo: cloudRedirect() } });
  button.disabled = false;
  status.textContent = error
    ? (error.status === 429 ? '메일을 너무 자주 요청했어요. 몇 분 뒤 다시 시도해 주세요.' : '로그인 메일을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요.')
    : `${email}로 로그인 링크를 보냈어요. 메일의 링크를 지금 쓰는 이 브라우저에서 열어 주세요.`;
});

cloudEl('cloud-signout').addEventListener('click', () => signOutCloud());
cloudEl('cloud-retry').addEventListener('click', () => pushRecords());

// 다시 연결되면 못 올린 기록을 올리고, 다른 기기에서 바꾼 기록은 화면으로 돌아올 때 받아 온다
window.addEventListener('online', () => {
  if (cloud.user && readFlag(CLOUD_DIRTY_KEY) === '1') pushRecords();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && cloud.user) pullRecords();
});

async function initCloud() {
  renderCloud();
  if (!window.supabase?.createClient) return;
  let config;
  try {
    const response = await fetch('/api/config');
    if (!response.ok) return;
    config = await response.json();
  } catch {
    return; // 서버 없이 파일로 열었거나 설정이 없음: 브라우저 저장만 쓴다
  }
  if (!config?.supabaseUrl || !config?.supabaseKey) return;

  cloud.client = window.supabase.createClient(config.supabaseUrl, config.supabaseKey, {
    auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true },
  });
  // 로그인 상태가 바뀌면 기록을 맞춘다 (이 콜백 안에서 바로 Supabase를 부르면 멈출 수 있어 다음 차례로 미룬다)
  cloud.client.auth.onAuthStateChange((event, session) => {
    const user = session?.user ?? null;
    if (user && user.id !== cloud.user?.id) {
      cloud.user = user;
      setTimeout(pullRecords, 0);
    } else if (!user && cloud.user) {
      cloud.user = null;
    }
    renderCloud();
  });

  // 로그인 링크로 돌아온 경우: 주소의 코드로 로그인을 마친 뒤 주소를 정리하고 마이 화면을 연다
  const params = new URLSearchParams(location.search);
  if (params.has('code') || params.has('error')) {
    await cloud.client.auth.getSession();
    if (params.has('error')) cloudEl('cloud-login-status').textContent = '로그인하지 못했어요. 링크가 만료됐다면 다시 받아 주세요.';
    history.replaceState(null, '', `${location.pathname}#/my`);
    route();
  }
  renderCloud();
}

initCloud();
