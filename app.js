import { firebaseConfig } from './firebase-config.js?v=20261211b';
let initializeApp, getAuth, onAuthStateChanged, signInAnonymously, getDatabase, ref, set, get, update, onValue;

const appRoot = document.getElementById('app');
const LETTERS = ['A', 'B', 'C', 'D'];
const TEAM_COLORS = ['#d5ff62', '#9a7cff', '#67d9e7', '#ff7d89', '#ffc86b', '#8ee0ac', '#f19ed6', '#a9b7ff'];
const RULES = [
  ['🚫', 'Thou shall not Google.'],
  ['❤️', 'Search your heart, not your phone.'],
  ['🎉', 'Enjoy, and God bless you!'],
  ['🤫', 'Minimize talking.']
];

let auth = null;
let db = null;
let currentUser = null;
let timerHandle = null;
let timerRevealTriggered = false;
let revealInProgress = false;
let unsubscribers = [];
let questions = null;
const ICON_CHOICES = [
 ['✦','Sparkle'],['📖','Bible / Book'],['🧠','Brain'],['⏳','Hourglass'],['🧩','Puzzle'],
 ['🎤','Microphone'],['🎮','Game controller'],['🏆','Trophy'],['🎯','Target'],['⚡','Lightning'],
 ['🌟','Star'],['✨','Sparkles'],['🔥','Fire'],['❤️','Heart'],['🙏','Prayer'],
 ['✝️','Cross'],['🕊️','Dove'],['🎵','Music'],['🎸','Guitar'],['🎹','Piano'],
 ['📱','Phone'],['🔑','Key'],['🚪','Door'],['👥','People'],['🏠','Home'],
 ['⚙️','Settings'],['🛠️','Tools'],['🔧','Wrench'],['📋','Clipboard'],['📝','Memo'],
 ['⬅️','Back arrow'],['➡️','Next arrow'],['▶️','Play'],['⏸️','Pause'],['🔔','Bell'],
 ['💡','Idea'],['🌍','Globe'],['📚','Books'],['💬','Chat'],['🎉','Celebration']
];
const DEFAULT_ICON_SETTINGS = { logo:'✦', host:'🎤', join:'🔑', settings:'⚙️', back:'⬅️', orbit:'✦' };
const DEFAULT_BACKGROUND_SETTINGS = { imageData:'', scope:'all', overlay:58 };
function iconSelectOptions(selected) {
 return ICON_CHOICES.map(([value,label]) => '<option value="'+esc(value)+'" '+(selected===value?'selected':'')+'>'+esc(value)+' '+esc(label)+'</option>').join('');
}
const DEFAULT_SETTINGS = {
  siteTitle: 'LTPC WORSHIP TEAM TRIVIA',
  siteSubtitle: 'Developed by Hehe Haha (Joshua)',
  heroEyebrow: 'Howdy Mates! Welcome to our Year End Celebration Quiz',
  heroDescription: 'Lets Test your Minds.',
  accentColor: '#d5ff62',
  teamScoring: 'average',
  showFeatureCards: true
};
const DEFAULT_CATEGORY_PRESENTATION = {
  bible: { icon: '📖', description: 'Timed. Trust what you know.' },
  general: { icon: '🧠', description: 'No time for a conference. Use your cocote.' },
  jmpm: { icon: '⏳', description: "Must Know!." }
};
let settings = { ...DEFAULT_SETTINGS, icons: { ...DEFAULT_ICON_SETTINGS }, background: { ...DEFAULT_BACKGROUND_SETTINGS } };
let settingsReturnMode = 'home';
function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem('ltpcTriviaSettings') || '{}');
    settings = { ...DEFAULT_SETTINGS, ...(saved && typeof saved === 'object' ? saved : {}), icons: { ...DEFAULT_ICON_SETTINGS, ...(saved?.icons || {}) }, background: { ...DEFAULT_BACKGROUND_SETTINGS, ...(saved?.background || {}) } };
  } catch { settings = { ...DEFAULT_SETTINGS, icons: { ...DEFAULT_ICON_SETTINGS }, background: { ...DEFAULT_BACKGROUND_SETTINGS } }; }
  applyAppearanceSettings();
}
function buildGlobalSettings() {
  return {
    settings: { ...settings },
    categories: Object.fromEntries(categories().map(cat => [cat.id, {
      name: cat.name, icon: cat.icon || '🧩', description: cat.description || '',
      timeLimit: Number(cat.timeLimit || 10)
    }])),
    updatedAt: Date.now(),
    updatedBy: currentUser?.uid || ''
  };
}
function applyGlobalSettings(data) {
  if (!data || typeof data !== 'object') return;
  if (data.settings && typeof data.settings === 'object') {
    settings = { ...DEFAULT_SETTINGS, ...data.settings, icons: { ...DEFAULT_ICON_SETTINGS, ...(data.settings.icons || {}) }, background: { ...DEFAULT_BACKGROUND_SETTINGS, ...(data.settings.background || {}) } };
    saveLocalSettings();
  }
  if (data.categories && typeof data.categories === 'object') {
    for (const cat of categories()) {
      const saved = data.categories[cat.id];
      if (!saved || typeof saved !== 'object') continue;
      if (typeof saved.name === 'string' && saved.name.trim()) cat.name = saved.name;
      if (typeof saved.icon === 'string') cat.icon = saved.icon;
      if (typeof saved.description === 'string') cat.description = saved.description;
      const limit = Number(saved.timeLimit);
      if (Number.isFinite(limit) && limit >= 3 && limit <= 180) cat.timeLimit = limit;
    }
    if (questions) localStorage.setItem('ltpcTriviaQuestionBank', JSON.stringify(questions));
  }
}
async function loadGlobalSettings() {
  const snapshot = await get(ref(db, 'globalSettings'));
  if (snapshot.exists()) {
    applyGlobalSettings(snapshot.val());
  } else if (isGlobalAdmin()) {
    await set(ref(db, 'globalSettings'), buildGlobalSettings());
    toast('Your current website settings have been published for all devices.');
  }
}
async function saveGlobalSettings() {
  if (!isGlobalAdmin()) throw new Error('Only the authorized administrator can change global website settings.');
  await set(ref(db, 'globalSettings'), buildGlobalSettings());
}
function saveLocalSettings() {
  localStorage.setItem('ltpcTriviaSettings', JSON.stringify(settings));
  applyAppearanceSettings();
}
function applyAppearanceSettings() {
  document.documentElement.style.setProperty('--lime', settings.accentColor || DEFAULT_SETTINGS.accentColor);
  applyBackgroundAppearance();
}
function applyBackgroundAppearance() {
  if (!document.body) return;
  const background = settings.background || DEFAULT_BACKGROUND_SETTINGS;
  const scope = background.scope || 'all';
  const isGameMode = ['host', 'player', 'screen'].includes(state?.mode);
  const shouldShow = Boolean(background.imageData) && (scope === 'all' || (scope === 'home' && state?.mode === 'home') || (scope === 'game' && isGameMode));
  if (!shouldShow) {
    document.body.style.backgroundImage = '';
    document.body.style.backgroundSize = '';
    document.body.style.backgroundPosition = '';
    document.body.style.backgroundAttachment = '';
    return;
  }
  const darkness = Math.max(0, Math.min(85, Number(background.overlay ?? 58))) / 100;
  document.body.style.backgroundImage = 'linear-gradient(rgba(16,17,40,' + darkness + '), rgba(16,17,40,' + darkness + ')), url("' + background.imageData + '")';
  document.body.style.backgroundSize = 'cover';
  document.body.style.backgroundPosition = 'center';
  document.body.style.backgroundAttachment = 'fixed';
}
function effectiveCategoryTime(category) {
  const saved = currentMeta().settings?.categoryTimeLimits?.[category?.id];
  return Math.max(3, Math.min(180, Number(saved || category?.timeLimit || 10)));
}
let state = {
  mode: 'home',
  roomPin: '',
  room: { meta: null, teams: {}, players: {}, activeQuestion: null, scores: {}, answers: {} },
  isHost: false,
  myAnswer: null,
  submitting: false,
  editorCategory: 'bible',
  editorQuestionId: null,
  editorImage: '',
  editorImageRemoved: false,
  editorRevealImage: '',
  editorRevealImageRemoved: false,
  error: ''
};

const firebaseReady = Boolean(
  firebaseConfig.apiKey &&
  !firebaseConfig.apiKey.includes('PASTE_') &&
  firebaseConfig.projectId &&
  !firebaseConfig.projectId.includes('YOUR_') &&
  firebaseConfig.databaseURL &&
  !firebaseConfig.databaseURL.includes('YOUR_PROJECT_ID')
);

function esc(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}
function slug(value) {
  return String(value).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `team-${Math.random().toString(36).slice(2, 7)}`;
}
function fmtTime(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '—';
  return `${(ms / 1000).toFixed(2)}s`;
}
function toast(message) {
  const old = document.querySelector('.toast');
  if (old) old.remove();
  const node = document.createElement('div');
  node.className = 'toast';
  node.textContent = message;
  document.body.appendChild(node);
  setTimeout(() => node.remove(), 2800);
}
function setMode(mode) {
  state.mode = mode;
  render();
}
function currentMeta() { return state.room.meta || {}; }
function currentPhase() { return currentMeta().phase || 'lobby'; }
function categories() { return questions?.categories || []; }
function activeCategory() { return categories().find(c => c.id === currentMeta().categoryId) || categories()[currentMeta().categoryIndex] || categories()[0]; }
function activeQuestionDefinition() {
  const category = activeCategory();
  if (!category) return null;
  return category.questions.find(q => q.id === state.room.activeQuestion?.id) || category.questions[currentMeta().questionIndex || 0] || null;
}
function joinUrl(pin = state.roomPin) {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('join', pin);
  return url.toString();
}
function screenUrl(pin = state.roomPin) {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('screen', pin);
  return url.toString();
}
function hostUrl(pin = state.roomPin) {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('host', pin);
  return url.toString();
}
function renderTopbar(right = '') {
  return `<header class="topbar">
    <div class="brand"><div class="brand-mark">${esc(settings.icons?.logo || DEFAULT_ICON_SETTINGS.logo)}</div><div><div class="brand-title">${esc(settings.siteTitle || DEFAULT_SETTINGS.siteTitle)}</div><div class="brand-sub">${esc(settings.siteSubtitle || DEFAULT_SETTINGS.siteSubtitle)}</div></div></div>
    <div class="top-actions">${right}</div>
  </header>`;
}
function renderFooter() {
  return `<footer class="footer-note"><span>Made for fellowship, laughter, and a little healthy competition.</span><span>LTPC Worship Team Trivia</span></footer>`;
}
function render() {
  if (timerHandle && (!['host', 'player', 'screen'].includes(state.mode) || currentPhase() !== 'question')) stopTimer();
  switch (state.mode) {
    case 'home': renderHome(); break;
    case 'host-setup': renderHostSetup(); break;
    case 'join': renderJoin(); break;
    case 'host':
      if (!state.room.meta) {
        appRoot.className = 'app-shell';
        appRoot.innerHTML = `${renderTopbar('')}<div class="center-stage"><div class="loader"></div><p>Connecting to the host room…</p></div>`;
      } else renderHost();
      break;
    case 'player':
      if (!state.room.meta) {
        appRoot.className = 'app-shell';
        appRoot.innerHTML = `${renderTopbar('')}<div class="center-stage"><div class="loader"></div><p>Joining the game…</p></div>`;
      } else renderPlayer();
      break;
    case 'screen':
      if (!state.room.meta) {
        appRoot.className = 'app-shell screen-mode';
        appRoot.innerHTML = `${renderTopbar('')}<div class="center-stage"><div class="loader"></div><p>Connecting to the presentation screen…</p></div>`;
      } else renderScreen();
      break;
    case 'editor': renderEditor(); break;
    case 'settings': renderSettings(); break;
    case 'error': showError(state.error || 'The room could not be opened.'); break;
    default: renderHome();
  }
  applyBackgroundAppearance();
}

function renderHome() {
  appRoot.className = 'app-shell';
  appRoot.innerHTML = `${renderTopbar('<span class="pill">LIVE MULTIPLAYER</span><button class="btn ghost small-btn" data-action="settings">${esc(settings.icons?.settings || DEFAULT_ICON_SETTINGS.settings)} Settings</button>')}
    <section class="hero">
      <div class="hero-copy">
        <div class="eyebrow">${esc(settings.heroEyebrow || DEFAULT_SETTINGS.heroEyebrow)}</div>
        <h1>Think fast.<br><span class="accent">Play together.</span></h1>
        <p class="lead">${esc(settings.heroDescription || DEFAULT_SETTINGS.heroDescription)}</p>
        <div class="button-row">
          <button class="btn" data-action="host-setup">${esc(settings.icons?.host || DEFAULT_ICON_SETTINGS.host)} Host a game</button>
          <button class="btn secondary" data-action="show-join">${esc(settings.icons?.join || DEFAULT_ICON_SETTINGS.join)} Join with PIN</button>
        </div>
        ${settings.showFeatureCards ? `<div class="cards-3">${categories().map(cat => { const fallback = DEFAULT_CATEGORY_PRESENTATION[cat.id] || { icon: '🧩', description: '' }; return `<div class="feature-card"><div class="feature-icon">${esc(cat.icon ?? fallback.icon)}</div><div><b>${esc(cat.name)}</b><span>${esc(cat.description ?? fallback.description)}</span></div></div>`; }).join('')}</div>` : ''}
      </div>
      <div class="hero-visual"><div class="orbit"><div class="orbit-core">${esc(settings.icons?.orbit || DEFAULT_ICON_SETTINGS.orbit)}</div><div class="float-chip chip-a"><b>10s</b>Quick rounds</div><div class="float-chip chip-b"><b>ABCD</b>Choose wisely</div><div class="float-chip chip-c"><b>TEAM UP</b>Win together</div></div></div>
    </section>
    <section class="panel" id="join-panel" style="max-width:610px;margin-left:auto;margin-right:auto">
      <div class="panel-title"><div><div class="eyebrow">Already in the room?</div><h3>Enter your game PIN</h3><p>Join on your phone, choose your team, and get ready.</p></div><span class="pill">📱 PLAYER MODE</span></div>
      <form id="join-form" class="form-grid"><div class="field full"><label for="join-pin">6-digit PIN</label><input id="join-pin" name="pin" inputmode="numeric" maxlength="6" placeholder="e.g. 482615" required pattern="[0-9]{6}" /></div><div class="form-actions field full"><button class="btn" type="submit">Join the fun →</button></div></form>
    </section>${renderFooter()}`;
}
function renderConfigError() {
  appRoot.className = 'app-shell';
  appRoot.innerHTML = `${renderTopbar('<span class="pill">ONE-TIME SETUP</span>')}
    <div class="center-stage"><div class="big-emoji">⚙️</div><div class="eyebrow">Almost ready for game night</div><h2>Connect the live game database</h2><p class="stage-copy">This project uses Firebase Realtime Database so phones, the host, and the big screen can stay in sync. Add your Firebase web settings before hosting or joining a live room.</p></div>
    <div class="panel" style="max-width:800px;margin:auto"><h3>Setup checklist</h3><div class="rule-list">
      <div class="rule-item"><span>1️⃣</span>Create a Firebase project and register a Web App.</div>
      <div class="rule-item"><span>2️⃣</span>Enable Authentication → Sign-in method → Anonymous.</div>
      <div class="rule-item"><span>3️⃣</span>Create a Realtime Database. Paste the contents of <code>database.rules.json</code> into its Rules tab.</div>
      <div class="rule-item"><span>4️⃣</span>Copy the Firebase web config into <code>firebase-config.js</code>, replacing every placeholder.</div>
      <div class="rule-item"><span>5️⃣</span>Deploy the folder to GitHub Pages and open the website again.</div>
    </div><div class="button-row"><a class="btn" href="https://console.firebase.google.com/" target="_blank" rel="noreferrer">Open Firebase Console ↗</a><button class="btn secondary" data-action="retry-config">I've configured it — retry</button></div><p class="small" style="margin-top:15px">Your Firebase web config is designed to be public. The database rules are what protect room writes. Do not replace the rules with public read/write access.</p></div>${renderFooter()}`;
}
function renderHostSetup() {
  appRoot.className = 'app-shell';
  appRoot.innerHTML = `${renderTopbar('<button class="btn ghost small-btn" data-action="home">← Home</button>')}
    <div class="page-head"><div><div class="eyebrow">Host setup</div><h2>Build your game room</h2><p>Set up the teams first. Players will join with a PIN, a link, or the QR code on the big screen.</p></div><span class="pill">🎤 HOST CONSOLE</span></div>
    <div class="panel"><div class="panel-title"><div><h3>Room settings</h3><p>These settings can be changed before the game begins.</p></div></div>
      <form id="host-setup-form">
        <div class="form-grid">
          <div class="field full"><label for="team-names">Team names</label><input id="team-names" name="teams" value="Worship Team A, Worship Team B, Worship Team C, Worship Team D" required /><p class="form-help">Separate names with commas. Players will choose one when they join.</p></div>
          <div class="field"><label for="team-scoring">Team scoring</label><select id="team-scoring" name="teamScoring"><option value="average" ${settings.teamScoring === 'average' ? 'selected' : ''}>Average points per member (fair for different team sizes)</option><option value="total" ${settings.teamScoring === 'total' ? 'selected' : ''}>Total team points</option></select></div>
          <div class="field"><label for="room-title">Game night title</label><input id="room-title" name="title" value="LTPC Worship Team Trivia" maxlength="60" /></div>
        </div>
        <div class="setup-note" style="margin-top:18px">Heads-up: the default team names are just placeholders. Rename them to your actual group names before creating the room. Questions can be edited or added in the Question Bank.</div>
        <div class="form-actions"><button class="btn secondary" type="button" data-action="home">Cancel</button><button class="btn" type="submit">Create game room →</button></div>
      </form>
    </div>
    <div class="panel"><h3>Your three rounds</h3><div class="category-list">
      ${categories().map(cat => { const fallback = DEFAULT_CATEGORY_PRESENTATION[cat.id] || { icon: '🧩' }; return `<div class="category-tile"><div>${esc(cat.icon ?? fallback.icon)}</div><b>${esc(cat.name)}</b><small>${Number(cat.timeLimit || 10)} seconds per question</small></div>`; }).join('')}
    </div><p class="small" style="margin:13px 0 0">The third category includes sample history/general knowledge questions. Add your JMPM-specific questions in the editor so the quiz reflects your church accurately.</p></div>${renderFooter()}`;
}
function renderJoin() {
  appRoot.className = 'app-shell';
  const pinFromUrl = state.roomPin || new URLSearchParams(location.search).get('join') || '';
  appRoot.innerHTML = `${renderTopbar('<button class="btn ghost small-btn" data-action="home">← Home</button>')}
    <div class="center-stage"><div class="big-emoji">📱</div><div class="eyebrow">Player check-in</div><h2>Join the team battle</h2><p class="stage-copy">Pick your name and your group. Keep your phone ready — questions will appear here as the host starts each round.</p></div>
    <div class="panel" style="max-width:600px;margin:auto"><form id="player-join-form" class="form-grid">
      <div class="field full"><label for="player-pin">Game PIN</label><input id="player-pin" name="pin" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" value="${esc(pinFromUrl)}" required /></div>
      <div class="field full"><label for="player-name">Your name / nickname</label><input id="player-name" name="name" maxlength="24" placeholder="What should the big screen call you?" required /></div>
      <div class="field full"><label for="player-team">Choose your group</label><select id="player-team" name="teamId" required><option value="">Enter your PIN first, then load teams</option></select><p class="form-help">Your group competes together. Your own points also count on the individual leaderboard.</p></div>
      <div class="field full"><label for="team-selfie-file">Required team selfie</label><input id="team-selfie-file" type="file" accept="image/*" capture="user" required /><p class="form-help">Take one group selfie using this phone. You can retake it before joining. The photo will become your team's avatar.</p><input id="team-photo-data" name="teamPhotoData" type="hidden" value="" /><div id="team-selfie-preview" aria-live="polite"></div></div>
      <div class="form-actions field full"><button class="btn secondary" type="button" data-action="load-teams">Load teams</button><button class="btn" type="submit">Join game →</button></div>
    </form></div>${renderFooter()}`;
  if (pinFromUrl) loadTeamsForJoin(pinFromUrl).catch(() => {});
}
function renderRules() {
  return `<div class="panel"><div class="eyebrow">Before we begin</div><h3>The three sacred rules of trivia night</h3><div class="rule-list">${RULES.map(([icon, rule]) => `<div class="rule-item"><span>${icon}</span>${esc(rule)}</div>`).join('')}</div><p class="small">Play honestly, cheer for your team, and remember: the goal is fellowship. The leaderboard is temporary; the memories are forever.</p></div>`;
}
function renderPlayerChips(players = state.room.players) {
  const entries = Object.entries(players || {});
  if (!entries.length) return `<p class="small muted">No players yet. The room is waiting for its first brave contestants.</p>`;
  return `<div class="player-list">${entries.map(([uid, p]) => `<div class="player-chip"><span>🙂 ${esc(p.displayName || 'Player')}</span><small>${esc(state.room.teams?.[p.teamId]?.name || 'No team')}</small></div>`).join('')}</div>`;
}
function getTeamPhoto(teamId) {
  const player = Object.values(state.room.players || {}).find(p => p.teamId === teamId && typeof p.teamPhoto === 'string' && p.teamPhoto.startsWith('data:image/'));
  return player?.teamPhoto || '';
}
function renderTeamAvatar(teamId, teamName = 'Team') {
  const photo = getTeamPhoto(teamId);
  return photo
    ? `<img class="team-avatar" src="${esc(photo)}" alt="${esc(teamName)} team selfie">`
    : '<span class="team-avatar team-avatar-placeholder" aria-label="No team selfie yet">👥</span>';
}
function renderTeamCards() {
  const players = state.room.players || {};
  const teams = state.room.teams || {};
  return `<div class="team-list">${Object.entries(teams).map(([id, team], index) => {
    const members = Object.values(players).filter(p => p.teamId === id);
    return `<div class="team-row"><div class="team-row-identity">${renderTeamAvatar(id, team.name)}<div><b><span class="team-dot" style="background:${TEAM_COLORS[index % TEAM_COLORS.length]}"></span>${esc(team.name)}</b><div class="team-members">${members.map(p => esc(p.displayName)).join(' · ') || 'Waiting for members'}</div></div></div><span class="pill">${members.length} ${members.length === 1 ? 'player' : 'players'}</span></div>`;
  }).join('')}</div>`;
}
function renderHost() {
  appRoot.className = 'app-shell';
  const phase = currentPhase();
  const meta = currentMeta();
  const category = activeCategory();
  const q = state.room.activeQuestion;
  const title = meta.title || 'LTPC Worship Team Trivia';
  let body = '';
  if (phase === 'lobby') {
    body = `${renderRules()}<div class="lobby-grid" style="margin-top:14px"><section class="panel"><div class="panel-title"><div><h3>Who's in the room?</h3><p>Players join on their phones. Teams are listed on the right.</p></div><span class="pill live">${Object.keys(state.room.players || {}).length} JOINED</span></div>${renderPlayerChips()}</section><section class="panel"><div class="panel-title"><div><h3>Team line-up</h3><p>Team names are ready.</p></div></div>${renderTeamCards()}</section></div>
      <div class="panel" style="margin-top:14px"><div class="panel-title"><div><h3>Ready to launch?</h3><p>The rules will stay visible on the presentation screen until you start.</p></div></div><div class="button-row"><button class="btn" data-action="start-game">Start the game →</button><button class="btn secondary" data-action="editor">✏️ Edit Question Bank</button><button class="btn ghost" data-action="open-screen">Open big screen ↗</button><button class="btn ghost" data-action="copy-join">Copy join link</button></div></div>`;
  } else if (phase === 'category-intro') {
    body = `<div class="center-stage"><div class="big-emoji">${meta.categoryIndex === 0 ? '📖' : meta.categoryIndex === 1 ? '🧠' : '🏛️'}</div><div class="eyebrow">Round ${Number(meta.categoryIndex || 0) + 1} of 3</div><h1>${esc(category?.name || 'Next Category')}</h1><p class="stage-copy">${category ? effectiveCategoryTime(category) : 10} seconds per question. Get those brains warmed up — no phone-a-friend, and definitely no Google.</p><div class="button-row" style="justify-content:center"><button class="btn" data-action="begin-category">Begin this category →</button><button class="btn secondary" data-action="open-screen">Open big screen ↗</button></div></div>`;
  } else if (phase === 'question') {
    body = `<div class="quiz-layout">${renderQuestionCard(q, false)}${renderVotePanel()}</div><div class="form-actions"><button class="btn coral" data-action="reveal-now">Lock answers & reveal</button><button class="btn ghost" data-action="open-screen">Open big screen ↗</button></div>`;
  } else if (phase === 'reveal') {
    body = `<div class="quiz-layout">${renderQuestionCard(q, true)}<section class="panel"><div class="eyebrow">Answer reveal</div><h3>Here's how the room voted</h3>${renderVotePanelInner()}<div class="setup-note success-note" style="margin-top:14px">${esc(q?.explanation || 'Great effort! Keep going.')}</div></section></div><div class="form-actions"><button class="btn" data-action="advance-question">${isLastQuestion() ? 'Show round standings →' : 'Next question →'}</button><button class="btn secondary" data-action="editor">Edit Question Bank</button></div>`;
  } else if (phase === 'round-summary') {
    body = renderRoundSummary(category?.id, false) + `<div class="form-actions"><button class="btn" data-action="next-category">${Number(meta.categoryIndex || 0) >= 2 ? 'Reveal final results →' : 'Next category →'}</button></div>`;
  } else if (phase === 'finished') {
    body = renderFinalResults(false) + `<div class="form-actions"><button class="btn secondary" data-action="copy-join">Copy game link</button><button class="btn" data-action="home">Finish / Home</button></div>`;
  }
  appRoot.innerHTML = `${renderTopbar(`<span class="pill live">ROOM ${esc(state.roomPin)}</span><button class="btn ghost small-btn" data-action="settings">⚙ Settings</button><button class="btn ghost small-btn" data-action="open-screen">Big screen ↗</button>`)}
    <div class="page-head"><div><div class="eyebrow">Host console · ${esc(title)}</div><h2>${phaseLabel(phase)}</h2><p>${phaseDescription(phase, category)}</p></div><div class="pill">${Object.keys(state.room.players || {}).length} players connected</div></div>
    ${phase !== 'finished' ? `<div class="pin-box"><div><div class="eyebrow">Join PIN</div><div class="pin-number">${esc(state.roomPin)}</div><div class="small muted">Share the PIN, link, or QR code.</div></div><div class="button-row"><button class="btn secondary small-btn" data-action="copy-join">Copy link</button><button class="btn ghost small-btn" data-action="copy-pin">Copy PIN</button></div></div>` : ''}
    ${body}${renderFooter()}`;
  if (phase === 'question') startTimerDisplay();
}
function phaseLabel(phase) {
  return ({ lobby: 'The room is open', 'category-intro': 'Round briefing', question: 'Question is live!', reveal: 'Answer reveal', 'round-summary': 'Round results', finished: 'Final leaderboard' })[phase] || 'Game room';
}
function phaseDescription(phase, category) {
  return ({ lobby: 'Get everyone checked in and ready before the first question.', 'category-intro': `Round ${Number(currentMeta().categoryIndex || 0) + 1}: ${category?.name || ''}.`, question: 'Watch the answers appear in real time on the big screen.', reveal: 'Celebrate the correct answers and check your scores.', 'round-summary': 'The round standings are in. Every point matters.', finished: 'The final standings are official. Be gracious winners and legends of good sportsmanship.' })[phase] || '';
}
function renderQuestionCard(q, reveal) {
  if (!q) return `<section class="panel question-card"><p>Waiting for the host to load a question…</p></section>`;
  const answer = state.room.answers?.[q.id]?.[currentUser?.uid];
  const correct = Number.isInteger(q.correctIndex) ? q.correctIndex : null;
  return `<section class="panel question-card"><div class="rowline" style="display:flex;justify-content:space-between;align-items:center;gap:12px"><span class="pill">${esc(q.categoryName || activeCategory()?.name || 'Trivia')}</span><div class="timer" data-countdown>${q.timeLimit || 10}s</div></div>
    <div class="small muted" style="margin-top:10px">QUESTION ${Number(q.questionNumber || 1)} / ${Number(q.totalQuestions || 1)}</div><div class="question-text">${esc(q.question)}</div>
    ${q.image ? `<img class="question-image" src="${esc(q.image)}" alt="Silhouette clue image" />` : ''}
    <div class="option-grid">${q.options.map((option, index) => `<button class="option ${answer?.choice === index ? 'selected' : ''} ${reveal && correct === index ? 'correct' : ''} ${reveal && correct !== null && answer?.choice === index && correct !== index ? 'wrong' : ''}" ${!reveal ? 'disabled' : 'disabled'}><span class="letter">${LETTERS[index]}</span><span class="opt-text">${esc(option)}</span>${reveal && correct === index ? '<span>✓</span>' : ''}</button>`).join('')}</div>
    ${reveal && (q.explanation || q.revealImage) ? `<div class="setup-note success-note answer-explanation" style="margin-top:16px">${q.explanation ? `<div>${esc(q.explanation)}</div>` : ''}${q.revealImage ? `<img class="question-image answer-reveal-image" src="${esc(q.revealImage)}" alt="True identity photo" />` : ''}</div>` : ''}
    ${!reveal && answer ? `<div class="setup-note success-note" style="margin-top:14px">Answer locked! Your team is counting on you. 🫡</div>` : ''}
  </section>`;
}
function renderVotePanelInner() {
  const q = state.room.activeQuestion;
  if (!q) return '';
  const allAnswers = state.room.answers?.[q.id] || {};
  const totalPlayers = Object.keys(state.room.players || {}).length;
  const totalVotes = Object.keys(allAnswers).length;
  const optionsMarkup = q.options.map((option, index) => {
    const voters = Object.entries(allAnswers).filter(([, a]) => a.choice === index).map(([uid]) => state.room.players?.[uid]?.displayName || 'Player');
    const pct = totalVotes ? Math.round(voters.length / totalVotes * 100) : 0;
    const key = LETTERS[index];
    return `<div class="vote-choice"><div class="vote-choice-head"><span>${key} · ${esc(option)}</span><strong>${voters.length}</strong></div><div class="vote-track"><div class="vote-fill" style="width:${pct}%"></div></div><div class="vote-names">${voters.length ? voters.map(esc).join(' · ') : 'No votes yet'}</div></div>`;
  }).join('');
  const activity = Object.entries(allAnswers).sort((a, b) => (a[1].submittedAt || 0) - (b[1].submittedAt || 0)).map(([uid, a]) => `<div class="activity-item"><span><b>${esc(state.room.players?.[uid]?.displayName || 'Player')}</b> · ${esc(state.room.teams?.[state.room.players?.[uid]?.teamId]?.name || 'Team')}</span><span>${LETTERS[a.choice] || '?'} · ${fmtTime(a.elapsedMs)}</span></div>`).join('');
  return `<div class="small muted" style="margin-bottom:12px">${totalVotes} of ${totalPlayers} players have answered</div><div class="vote-group">${optionsMarkup}</div><div class="eyebrow" style="margin-top:16px">Live answer activity</div><div class="answer-activity">${activity || '<p class="small muted">The room is quiet… suspiciously quiet.</p>'}</div>`;
}
function renderVotePanel() {
  return `<section class="panel vote-panel"><div class="panel-title"><div><div class="eyebrow">Live crowd meter</div><h3>Who's choosing what?</h3><p>The big screen reveals each vote as it lands.</p></div><span class="pill live">LIVE</span></div>${renderVotePanelInner()}</section>`;
}
function isLastQuestion() {
  const cat = activeCategory();
  return !cat || Number(currentMeta().questionIndex || 0) >= cat.questions.length - 1;
}
function scoreFor(uid, categoryId = null) {
  const score = state.room.scores?.[uid] || {};
  if (categoryId) return score.categories?.[categoryId] || { points: 0, correctCount: 0, correctMsTotal: 0 };
  return score;
}
function individualStandings(categoryId = null) {
  return Object.entries(state.room.players || {}).map(([uid, player]) => {
    const s = scoreFor(uid, categoryId);
    const correctCount = s.correctCount || 0;
    return { uid, player, points: s.points || 0, correctCount, avgMs: correctCount ? (s.correctMsTotal || 0) / correctCount : Infinity };
  }).sort((a, b) => b.points - a.points || a.avgMs - b.avgMs || a.player.displayName.localeCompare(b.player.displayName));
}
function teamStandings(categoryId = null) {
  const teams = state.room.teams || {};
  const players = state.room.players || {};
  return Object.entries(teams).map(([teamId, team]) => {
    const members = Object.entries(players).filter(([, p]) => p.teamId === teamId);
    const memberScores = members.map(([uid]) => scoreFor(uid, categoryId));
    const pointsTotal = memberScores.reduce((sum, s) => sum + (s.points || 0), 0);
    const count = Math.max(1, members.length);
    const points = currentMeta().teamScoring === 'total' ? pointsTotal : pointsTotal / count;
    const correctCount = memberScores.reduce((sum, s) => sum + (s.correctCount || 0), 0);
    const msTotal = memberScores.reduce((sum, s) => sum + (s.correctMsTotal || 0), 0);
    return { teamId, team, members: members.length, points, pointsTotal, avgMs: correctCount ? msTotal / correctCount : Infinity, correctCount };
  }).filter(t => t.members > 0).sort((a, b) => b.points - a.points || a.avgMs - b.avgMs || a.team.name.localeCompare(b.team.name));
}
function renderStandings(teams, categoryId = null) {
  const teamRows = teamStandings(categoryId);
  const players = individualStandings(categoryId);
  return `<div class="leaderboard-grid"><section class="panel"><div class="eyebrow">Group leaderboard</div><h3>Team standings</h3><div class="standings">${teamRows.length ? teamRows.map((item, index) => `<div class="rank-row"><div class="rank-num">${index === 0 ? '🏆' : `#${index + 1}`}</div><div class="rank-name"><div class="team-rank-identity">${renderTeamAvatar(item.teamId, item.team.name)}<div><b>${esc(item.team.name)}</b><small>${item.members} members · ${item.correctCount} correct answers</small></div></div></div><div class="rank-score">${Math.round(item.points).toLocaleString()}</div><div class="rank-time">${Number.isFinite(item.avgMs) ? fmtTime(item.avgMs) : '—'} avg</div></div>`).join('') : '<p class="small muted">No teams have scored yet.</p>'}</div><p class="tiny muted" style="margin:12px 0 0">${currentMeta().teamScoring === 'total' ? 'Team total points' : 'Average points per member'} · Faster correct answers break ties.</p></section>
    <section class="panel"><div class="eyebrow">Player leaderboard</div><h3>Individual standings</h3><div class="standings">${players.length ? players.map((item, index) => `<div class="rank-row"><div class="rank-num">${index === 0 ? '🥇' : `#${index + 1}`}</div><div class="rank-name"><b>${esc(item.player.displayName)}</b><small>${esc(state.room.teams?.[item.player.teamId]?.name || 'No team')}</small></div><div class="rank-score">${Math.round(item.points).toLocaleString()}</div><div class="rank-time">${Number.isFinite(item.avgMs) ? fmtTime(item.avgMs) : '—'} avg</div></div>`).join('') : '<p class="small muted">No players yet.</p>'}</div><p class="tiny muted" style="margin:12px 0 0">Ranked by points, then average correct-answer time.</p></section></div>`;
}
function renderRoundSummary(categoryId, screen) {
  const teamRank = teamStandings(categoryId);
  const winner = teamRank[0];
  const category = categories().find(c => c.id === categoryId);
  return `<div class="page-head"><div><div class="eyebrow">Round ${Number(currentMeta().categoryIndex || 0) + 1} complete</div><h2>${esc(category?.name || 'Round results')}</h2><p>Every correct answer helped. Faster answers gave the team a little extra boost.</p></div><span class="pill">ROUND RESULTS</span></div>
    ${winner ? `<div class="winner-card"><div class="crown">🏆</div>${renderTeamAvatar(winner.teamId, winner.team.name)}<div class="eyebrow">Round winner</div><h3>${esc(winner.team.name)}</h3><p>${Math.round(winner.points).toLocaleString()} ${currentMeta().teamScoring === 'total' ? 'team points' : 'average points per member'} · ${winner.correctCount} correct answers</p></div>` : ''}
    ${renderStandings(true, categoryId)}`;
}
function renderFinalResults(screen) {
  const teamRank = teamStandings(null);
  const winner = teamRank[0];
  return `<div class="center-stage" style="margin-top:10px"><div class="big-emoji">🎉</div><div class="eyebrow">That's a wrap!</div><h1>Well played,<br><span class="accent">LTPC Worship Team.</span></h1><p class="stage-copy">The scores are in. Give every team a round of applause — especially the ones who trusted their instincts under pressure.</p></div>
    ${winner ? `<div class="winner-card"><div class="crown">👑</div>${renderTeamAvatar(winner.teamId, winner.team.name)}<div class="eyebrow">Overall champions</div><h3>${esc(winner.team.name)}</h3><p>${Math.round(winner.points).toLocaleString()} ${currentMeta().teamScoring === 'total' ? 'team points' : 'average points per member'}</p></div>` : ''}
    ${renderStandings(null, null)}`;
}
function renderHostScreen() {
  // The host gets a clean presentation-style view while retaining the host controls in the host tab.
  return renderHost();
}
function renderPlayer() {
  appRoot.className = 'app-shell';
  const phase = currentPhase();
  const q = state.room.activeQuestion;
  const category = activeCategory();
  let content = '';
  if (phase === 'lobby') {
    content = `<div class="center-stage"><div class="big-emoji">🫡</div><div class="eyebrow">You're checked in</div><h2>Waiting for the host…</h2><p class="stage-copy">Stay ready. Your team is <b class="accent">${esc(state.room.teams?.[state.room.players?.[currentUser.uid]?.teamId]?.name || 'your group')}</b>. The big screen will announce the start.</p></div>${renderRules()}`;
  } else if (phase === 'category-intro') {
    content = `<div class="center-stage"><div class="big-emoji">${currentMeta().categoryIndex === 0 ? '📖' : currentMeta().categoryIndex === 1 ? '🧠' : '🏛️'}</div><div class="eyebrow">Round ${Number(currentMeta().categoryIndex || 0) + 1} of 3</div><h2>${esc(category?.name || 'Next round')}</h2><p class="stage-copy">${category ? effectiveCategoryTime(category) : 10} seconds per question. Get ready — your team needs you!</p><span class="pill">Waiting for host to start</span></div>`;
  } else if (phase === 'question') {
    const answer = q ? state.room.answers?.[q.id]?.[currentUser.uid] : null;
    content = `<div class="page-head"><div><div class="eyebrow">${esc(category?.name || 'Trivia')}</div><h2>Make your choice.</h2><p>Your answer is final once submitted. No changing your mind after seeing the room's reaction!</p></div><span class="pill live">QUESTION LIVE</span></div>
      <section class="panel question-card"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><span class="pill">${esc(category?.name || 'Trivia')}</span><div class="timer" data-countdown>${q?.timeLimit || 10}s</div></div><div class="small muted" style="margin-top:10px">QUESTION ${Number(q?.questionNumber || 1)} / ${Number(q?.totalQuestions || 1)}</div><div class="question-text">${esc(q?.question || 'Question loading…')}</div>${q?.image ? `<img class="question-image" src="${esc(q.image)}" alt="Question image" />` : ''}
      <div class="option-grid">${(q?.options || []).map((option, index) => `<button class="option ${answer?.choice === index ? 'selected' : ''}" data-action="answer" data-choice="${index}" ${answer || state.submitting ? 'disabled' : ''}><span class="letter">${LETTERS[index]}</span><span class="opt-text">${esc(option)}</span></button>`).join('')}</div>
      ${answer ? `<div class="setup-note success-note" style="margin-top:15px">Locked in: <b>${LETTERS[answer.choice]}</b>. Stay cool. Your vote is on the board. ✨</div>` : `<p class="small muted" style="margin:14px 0 0">Tap A, B, C, or D. Your phone will confirm when your answer is received.</p>`}</section>`;
    startTimerDisplay();
  } else if (phase === 'reveal') {
    const answer = q ? state.room.answers?.[q.id]?.[currentUser.uid] : null;
    const correct = Number.isInteger(q?.correctIndex) ? q.correctIndex : -1;
    content = `<div class="page-head"><div><div class="eyebrow">Answer revealed</div><h2>${answer && answer.choice === correct ? 'You got it! 🎉' : answer ? 'Not this time — keep going!' : 'Question closed'}</h2><p>${answer && answer.choice === correct ? 'Your quick thinking earned points for your team.' : 'There are more chances to help your team climb.'}</p></div><span class="pill">ANSWER REVEAL</span></div>${renderQuestionCard(q, true)}<div class="panel" style="margin-top:14px"><div class="eyebrow">Your current score</div><h2 class="accent">${Math.round(scoreFor(currentUser.uid).points || 0).toLocaleString()} pts</h2><p>Check the big screen for the full team standings.</p></div>`;
  } else if (phase === 'round-summary') {
    const team = state.room.teams?.[state.room.players?.[currentUser.uid]?.teamId]?.name || 'Your team';
    const teamRank = teamStandings(category?.id);
    const currentPlace = teamRank.findIndex(t => t.teamId === state.room.players?.[currentUser.uid]?.teamId) + 1;
    content = `<div class="center-stage"><div class="big-emoji">${currentPlace === 1 ? '🏆' : '👏'}</div><div class="eyebrow">Round complete</div><h2>${esc(team)}</h2><p class="stage-copy">Your group is currently ${currentPlace ? `in <b class="accent">${ordinal(currentPlace)} place</b>` : 'on the board'}. Take a breath. The next round is coming.</p></div>${renderStandings(true, category?.id)}`;
  } else if (phase === 'finished') {
    content = renderFinalResults(true);
  }
  appRoot.innerHTML = `${renderTopbar(`<span class="pill">PIN ${esc(state.roomPin)}</span>`)}${content}${renderFooter()}`;
}
function ordinal(n) { return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`; }
function renderScreen() {
  appRoot.className = 'app-shell screen-mode';
  const phase = currentPhase();
  const meta = currentMeta();
  const q = state.room.activeQuestion;
  const category = activeCategory();
  let body = '';
  if (phase === 'lobby') {
    body = `<div class="center-stage" style="margin:10px auto 24px"><div class="eyebrow">Welcome to</div><h1>LTPC Worship<br><span class="accent">Team Trivia</span></h1><p class="stage-copy">Grab your phone. Scan the QR code or enter the PIN. Join your group and get ready!</p></div>
      <div class="lobby-grid"><section>${renderRules()}<div class="panel" style="margin-top:14px"><div class="eyebrow">Players checked in</div><h3>${Object.keys(state.room.players || {}).length} competitors</h3>${renderPlayerChips()}</div></section><section class="panel" style="text-align:center"><div class="eyebrow">Scan to join</div><div class="qr-wrap" id="qr-code"></div><div class="eyebrow">OR ENTER THE PIN</div><div class="pin-number" style="font-size:clamp(42px,6vw,72px);margin:8px 0">${esc(state.roomPin)}</div><div class="small muted">${esc(location.host)}</div></section></div>`;
  } else if (phase === 'category-intro') {
    body = `<div class="center-stage"><div class="big-emoji">${meta.categoryIndex === 0 ? '📖' : meta.categoryIndex === 1 ? '🧠' : '🏛️'}</div><div class="eyebrow">ROUND ${Number(meta.categoryIndex || 0) + 1} OF 3</div><h1>${esc(category?.name || 'Next Category')}</h1><p class="stage-copy">${category ? effectiveCategoryTime(category) : 10} SECONDS PER QUESTION. Think quickly. Choose wisely. And please, leave Google out of this.</p><div class="pill">${Object.keys(state.room.players || {}).length} PLAYERS · ${Object.keys(state.room.teams || {}).length} TEAMS</div></div>`;
  } else if (phase === 'question') {
    body = `<div class="page-head"><div><div class="eyebrow">ROUND ${Number(meta.categoryIndex || 0) + 1} · ${esc(category?.name || '')}</div><h2>LOCK IN YOUR ANSWER</h2><p>Watch the crowd meter. Trust your brain. Or don't. We're not your conscience.</p></div><span class="pill live">LIVE VOTING</span></div><div class="quiz-layout">${renderQuestionCard(q, false)}${renderVotePanel()}</div>`;
    startTimerDisplay();
  } else if (phase === 'reveal') {
    body = `<div class="page-head"><div><div class="eyebrow">THE CORRECT ANSWER IS…</div><h2>${LETTERS[q?.correctIndex] || '?'} · ${esc(q?.options?.[q?.correctIndex] || '')}</h2><p>${esc(q?.explanation || 'Well played!')}</p></div><span class="pill">REVEALED</span></div><div class="quiz-layout">${renderQuestionCard(q, true)}<section class="panel vote-panel"><div class="eyebrow">Final vote breakdown</div><h3>What the room chose</h3>${renderVotePanelInner()}</section></div>`;
  } else if (phase === 'round-summary') {
    body = renderRoundSummary(category?.id, true);
  } else if (phase === 'finished') {
    body = renderFinalResults(true);
  }
  appRoot.innerHTML = `${renderTopbar(`<span class="pill live">ROOM ${esc(state.roomPin)} · ${Object.keys(state.room.players || {}).length} PLAYERS</span>`)}${body}<div class="footer-note"><span>LTPC Worship Team Trivia</span><span>Play fair. Cheer loud. God bless.</span></div>`;
  if (phase === 'lobby') drawQr('qr-code', joinUrl());
}
function renderSettings() {
  appRoot.className = 'app-shell';
  const isAdmin = isGlobalAdmin();
  const isHost = settingsReturnMode === 'host' && state.room?.meta?.hostUid === currentUser?.uid;
  const roomSettings = currentMeta().settings || {};
  const limits = roomSettings.categoryTimeLimits || {};
  const selectedScoring = isHost ? (currentMeta().teamScoring || settings.teamScoring) : settings.teamScoring;
  const categoryFields = categories().map(cat => { const fallback = DEFAULT_CATEGORY_PRESENTATION[cat.id] || { icon: '🧩', description: '' }; return `<section class="panel" style="padding:14px"><h3 style="margin:0 0 12px">${esc(cat.name)}</h3><div class="form-grid"><div class="field"><label for="category-icon-${esc(cat.id)}">Category icon</label><select id="category-icon-${esc(cat.id)}" name="category-icon-${esc(cat.id)}">${iconSelectOptions(cat.icon ?? fallback.icon)}</select></div><div class="field"><label for="category-name-${esc(cat.id)}">Category name</label><input id="category-name-${esc(cat.id)}" name="category-name-${esc(cat.id)}" maxlength="70" value="${esc(cat.name)}" required /></div><div class="field full"><label for="category-description-${esc(cat.id)}">Home card description</label><textarea id="category-description-${esc(cat.id)}" name="category-description-${esc(cat.id)}" rows="2" maxlength="180">${esc(cat.description ?? fallback.description)}</textarea></div><div class="field"><label for="time-${esc(cat.id)}">Timer (seconds)</label><input id="time-${esc(cat.id)}" name="time-${esc(cat.id)}" type="number" min="3" max="180" step="1" value="${Number(limits[cat.id] || cat.timeLimit || 10)}" required /></div></div></section>`; }).join('');
  appRoot.innerHTML = `${renderTopbar('<button class="btn ghost small-btn" data-action="settings-back">${esc(settings.icons?.back || DEFAULT_ICON_SETTINGS.back)} Back</button>')}
    <div class="page-head"><div><div class="eyebrow">Admin controls</div><h2>Website & game settings</h2><p>Customize the home screen, category cards, and round timers. Global changes are saved to Firebase and synced to every device.</p></div><span class="pill">${isAdmin ? '🌐 GLOBAL ADMIN' : '⚙ SETTINGS'}</span></div>
    <form id="settings-form">
      <section class="panel"><div class="panel-title"><div><h3>Home screen</h3><p>Website appearance and text shared across all devices.</p></div></div>
        <div class="form-grid">
          <div class="field full"><label for="settings-title">Website title</label><input id="settings-title" name="siteTitle" maxlength="60" value="${esc(settings.siteTitle)}" required /></div>
          <div class="field full"><label for="settings-subtitle">Brand subtitle</label><input id="settings-subtitle" name="siteSubtitle" maxlength="100" value="${esc(settings.siteSubtitle)}" /></div>
          <div class="field full"><label for="settings-eyebrow">Home introduction label</label><input id="settings-eyebrow" name="heroEyebrow" maxlength="100" value="${esc(settings.heroEyebrow)}" /></div>
          <div class="field full"><label for="settings-description">Home introduction text</label><textarea id="settings-description" name="heroDescription" rows="3" maxlength="400">${esc(settings.heroDescription)}</textarea></div>
          <div class="field"><label for="settings-accent">Accent color</label><input id="settings-accent" name="accentColor" type="color" value="${esc(settings.accentColor)}" /></div>
          <div class="field"><label for="settings-scoring">Default team scoring</label><select id="settings-scoring" name="teamScoring"><option value="average" ${selectedScoring === 'average' ? 'selected' : ''}>Average points per member</option><option value="total" ${selectedScoring === 'total' ? 'selected' : ''}>Total team points</option></select></div>
          <div class="field full"><label><input type="checkbox" name="showFeatureCards" ${settings.showFeatureCards ? 'checked' : ''} /> Show category feature cards on the home screen</label></div>
        </div>
        <div class="panel-title" style="margin:18px 0 10px"><div><h3>Icon appearance</h3><p>Choose icons for the logo, home actions, and navigation from the built-in collection.</p></div></div>
        <div class="form-grid">
          <div class="field"><label for="icon-logo">Website logo</label><select id="icon-logo" name="iconLogo">${iconSelectOptions(settings.icons?.logo || DEFAULT_ICON_SETTINGS.logo)}</select></div>
          <div class="field"><label for="icon-orbit">Hero center icon</label><select id="icon-orbit" name="iconOrbit">${iconSelectOptions(settings.icons?.orbit || DEFAULT_ICON_SETTINGS.orbit)}</select></div>
          <div class="field"><label for="icon-host">Host a Game</label><select id="icon-host" name="iconHost">${iconSelectOptions(settings.icons?.host || DEFAULT_ICON_SETTINGS.host)}</select></div>
          <div class="field"><label for="icon-join">Join with PIN</label><select id="icon-join" name="iconJoin">${iconSelectOptions(settings.icons?.join || DEFAULT_ICON_SETTINGS.join)}</select></div>
          <div class="field"><label for="icon-settings">Settings button</label><select id="icon-settings" name="iconSettings">${iconSelectOptions(settings.icons?.settings || DEFAULT_ICON_SETTINGS.settings)}</select></div>
          <div class="field"><label for="icon-back">Back navigation</label><select id="icon-back" name="iconBack">${iconSelectOptions(settings.icons?.back || DEFAULT_ICON_SETTINGS.back)}</select></div>
        </div>
      </section>
      <section class="panel">
        <div class="panel-title"><div><h3>Custom photo background</h3><p>Upload one compressed photo and choose where it appears. The photo is synchronized through Firebase with your global settings.</p></div></div>
        <div class="form-grid">
          <div class="field full"><label for="background-photo">Choose background photo (JPG, PNG, or WebP)</label><input id="background-photo" type="file" accept="image/jpeg,image/png,image/webp" ${isAdmin ? '' : 'disabled'} /><input type="hidden" name="backgroundImageData" value="${esc(settings.background?.imageData || '')}" /></div>
          <div class="field"><label for="background-scope">Display background on</label><select id="background-scope" name="backgroundScope" ${isAdmin ? '' : 'disabled'}>
            <option value="all" ${(settings.background?.scope || 'all') === 'all' ? 'selected' : ''}>All pages</option>
            <option value="home" ${settings.background?.scope === 'home' ? 'selected' : ''}>Home screen only</option>
            <option value="game" ${settings.background?.scope === 'game' ? 'selected' : ''}>Game and projector screens</option>
          </select></div>
          <div class="field"><label for="background-overlay">Dark overlay: <span id="background-overlay-value">${Number(settings.background?.overlay ?? 58)}%</span></label><input id="background-overlay" name="backgroundOverlay" type="range" min="0" max="85" step="5" value="${Number(settings.background?.overlay ?? 58)}" ${isAdmin ? '' : 'disabled'} /></div>
          <div class="field full"><div id="background-preview" style="min-height:130px;border:1px solid var(--line);border-radius:14px;background:#17182d center/cover no-repeat;display:grid;place-items:center;color:white;text-shadow:0 1px 5px #000;padding:18px;background-image:${settings.background?.imageData ? 'url(&quot;' + esc(settings.background.imageData) + '&quot;)' : 'none'}">${settings.background?.imageData ? '<span>Current background preview</span>' : '<span>No custom background selected — the original design is active.</span>'}</div></div>
          <div class="field full"><label><input type="checkbox" name="removeBackground" ${isAdmin ? '' : 'disabled'} /> Remove custom background and restore the original design</label></div>
        </div>
        <p class="small muted" style="margin-top:10px">Free-tier friendly: images are resized and compressed in your browser. Keep the final image below 450 KB for reliable syncing. The background remains optional.</p>
      </section>
      <section class="panel"><div class="panel-title"><div><h3>Category cards & rounds</h3><p>Customize each category's name, icon, home-screen description, and default timer for every device.</p></div></div><div style="display:grid;gap:12px">${categoryFields || '<p class="small muted">Load the question bank to configure categories.</p>'}</div></section>
      <div class="form-actions">${isAdmin ? '<button class="btn secondary" type="button" data-action="reset-settings">Restore original defaults</button><button class="btn" type="submit">Save global settings</button>' : '<span class="small muted">Global settings are read-only on this device. Contact the website administrator to request changes.</span>'}</div>
      ${isAdmin ? '<p class="small muted" style="margin-top:12px">Administrator access confirmed. Saving publishes website settings and category configuration to Firebase for every visitor.</p>' : '<p class="small muted" style="margin-top:12px">You can view current settings, but only the authorized administrator can change shared website settings.</p>'}
      ${isHost ? '<p class="small muted">Host mode detected: the current game will also receive the updated scoring and timer settings.</p>' : ''}
    </form>${renderFooter()}`;
}

function renderEditor() {
  appRoot.className = 'app-shell';
  const cat = categories().find(c => c.id === state.editorCategory) || categories()[0];
  const editing = cat?.questions.find(q => q.id === state.editorQuestionId);
  const q = editing || { question: '', options: ['', '', '', ''], answerIndex: 0, explanation: '', image: '' };
  const questionImage = state.editorImage || (!state.editorImageRemoved ? (q.image || '') : '');
  const imageDataValue = state.editorImage || (!state.editorImageRemoved && q.image?.startsWith('data:') ? q.image : '');
  const revealImage = state.editorRevealImage || (!state.editorRevealImageRemoved ? (q.revealImage || '') : '');
  const revealImageDataValue = state.editorRevealImage || (!state.editorRevealImageRemoved && q.revealImage?.startsWith('data:') ? q.revealImage : '');
  const list = cat?.questions || [];
  appRoot.innerHTML = `${renderTopbar('<button class="btn ghost small-btn" data-action="host">← Host console</button>')}
    <div class="page-head"><div><div class="eyebrow">Host tools</div><h2>Question Bank</h2><p>Write your own questions, add a picture for Guess Who, and keep the correct answer private until reveal.</p></div><span class="pill">✏️ EDITOR</span></div>
    <div class="button-row" style="margin-bottom:14px"><button class="btn secondary small-btn" data-action="export-questions">⬇ Export question bank</button><button class="btn secondary small-btn" data-action="import-questions">⬆ Import JSON</button><button class="btn ghost small-btn" data-action="reset-questions">Restore sample questions</button><input id="import-file" type="file" accept="application/json,.json" class="hidden" /></div>
    <div class="editor-layout"><aside class="panel"><div class="eyebrow">Choose category</div><div class="category-select" style="margin-top:12px">${categories().map(c => `<button class="${c.id === cat?.id ? 'active' : ''}" data-action="editor-category" data-category="${esc(c.id)}">${esc(c.name)}<br><small>${c.timeLimit}s · ${c.questions.length} questions</small></button>`).join('')}</div><div class="setup-note" style="margin-top:15px">The third category is where you can add History, General Knowledge, and your own JMPM-specific questions. Add facts only your church can confirm.</div></aside>
      <section class="panel"><div class="panel-title"><div><div class="eyebrow">${esc(cat?.name || '')}</div><h3>${list.length} questions in this round</h3><p>Each question has four options and one correct answer.</p></div><button class="btn small-btn" data-action="new-question">＋ New question</button></div>
        <div>${list.map((item, index) => `<div class="question-row"><span class="pill">${index + 1}</span><div class="q-label">${esc(item.question)}<small>${item.image ? '🖼 Image attached' : 'Text question'} · Correct: ${LETTERS[item.answerIndex] || '?'}</small></div><button class="icon-btn" data-action="edit-question" data-qid="${esc(item.id)}">Edit</button><button class="icon-btn" data-action="delete-question" data-qid="${esc(item.id)}">✕</button></div>`).join('') || '<p class="small muted">No questions in this category yet. Add the first one.</p>'}</div>
      </section></div>
      <section class="panel" style="margin-top:14px" id="question-editor-form-wrap"><div class="panel-title"><div><div class="eyebrow">${editing ? 'Edit question' : 'New question'}</div><h3>${editing ? 'Update this question' : 'Create a question'}</h3><p>Images are compressed in your browser before being shared with players.</p></div><span class="pill">ABCD FORMAT</span></div>
        <form id="question-form" novalidate><input type="hidden" name="id" value="${esc(editing?.id || '')}" /><input type="hidden" name="imageData" value="${esc(imageDataValue)}" />
          <div class="form-grid"><div class="field full"><label for="q-text">Question</label><textarea id="q-text" name="question" rows="2" placeholder="Type your question here…" required>${esc(q.question)}</textarea></div>
            ${q.options.map((option, index) => `<div class="field"><label for="q-opt-${index}">Option ${LETTERS[index]}</label><input id="q-opt-${index}" name="option${index}" value="${esc(option)}" required /></div>`).join('')}
            <div class="field"><label for="q-answer">Correct answer</label><select id="q-answer" name="answerIndex">${LETTERS.map((letter, index) => `<option value="${index}" ${q.answerIndex === index ? 'selected' : ''}>${letter}</option>`).join('')}</select></div>
            <div class="field"><label for="q-image-url">Silhouette / clue image URL (optional)</label><input id="q-image-url" name="imageUrl" value="${esc(questionImage && !questionImage.startsWith('data:') ? questionImage : '')}" placeholder="https://…" /></div>
            <div class="field"><label for="q-image-file">Upload silhouette / clue photo</label><input id="q-image-file" name="imageFile" type="file" accept="image/*" /><p class="form-help">Shown to everyone while teams are guessing. Use a silhouette or obscured clue image.</p></div>
            <div class="field full"><label for="q-explanation">Explanation / fun fact (optional)</label><textarea id="q-explanation" name="explanation" rows="2" placeholder="Add the person's name, background, or fun fact.">${esc(q.explanation)}</textarea></div>
            <input type="hidden" name="revealImageData" value="${esc(revealImageDataValue)}" />
            <div class="field full"><label for="q-reveal-image-file">True photo (shown only after the answer is revealed)</label><input id="q-reveal-image-file" name="revealImageFile" type="file" accept="image/*" /><p class="form-help">Upload the actual photo here. It will appear to everyone together with the explanation / fun fact after guessing ends.</p></div>
          </div>
          ${questionImage ? `<div class="editor-image-preview"><img class="image-preview question-image-preview" src="${esc(questionImage)}" alt="Silhouette preview" /><button class="icon-btn" type="button" data-action="remove-editor-image">Remove silhouette</button></div>` : ''}
          ${revealImage ? `<div class="editor-image-preview"><img class="image-preview reveal-image-preview" src="${esc(revealImage)}" alt="True photo preview" /><button class="icon-btn" type="button" data-action="remove-editor-reveal-image">Remove true photo</button></div>` : ''}
          <div class="form-actions"><button class="btn secondary" type="button" data-action="clear-editor">Clear</button><button class="btn" type="button" data-action="save-question">Save question</button></div>
        </form>
      </section>${renderFooter()}`;
}

function drawQr(elementId, text) {
  const node = document.getElementById(elementId);
  if (!node) return;
  if (!window.QRCode) {
    if (!window.__ltpcQrLoading) {
      window.__ltpcQrLoading = true;
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
      script.onload = () => { window.__ltpcQrLoading = false; drawQr(elementId, text); };
      script.onerror = () => { window.__ltpcQrLoading = false; node.innerHTML = '<span class="small muted">QR unavailable — use the PIN or join link.</span>'; };
      document.head.appendChild(script);
    }
    return;
  }
  node.innerHTML = '';
  new window.QRCode(node, { text, width: 140, height: 140, colorDark: '#111327', colorLight: '#ffffff', correctLevel: window.QRCode.CorrectLevel.M });
}
function startTimerDisplay() {
  if (timerHandle) clearInterval(timerHandle);
  timerHandle = setInterval(() => {
    const q = state.room.activeQuestion;
    const meta = currentMeta();
    if (!q || meta.phase !== 'question' || !meta.deadlineAt) return;
    const remain = Math.max(0, (meta.deadlineAt - Date.now()) / 1000);
    const display = document.querySelector('[data-countdown]');
    if (display) {
      display.textContent = `${remain.toFixed(1)}s`;
      display.classList.toggle('danger', remain <= 3);
    }
    if (state.mode === 'host' && remain <= 0 && !timerRevealTriggered) {
      timerRevealTriggered = true;
      revealQuestion().catch(err => toast(`Could not reveal answers: ${err.message}`));
    }
  }, 100);
}
function stopTimer() { if (timerHandle) clearInterval(timerHandle); timerHandle = null; timerRevealTriggered = false; }

function subscribeRoom(pin) {
  unsubscribers.forEach(fn => fn());
  unsubscribers = [];
  state.roomPin = pin;
  revealInProgress = false;
  timerRevealTriggered = false;
  state.room = { meta: null, teams: {}, players: {}, activeQuestion: null, scores: {}, answers: {} };
  const base = `rooms/${pin}`;
  let ownAnswerStop = null;
  let ownAnswerQuestionId = '';
  let hostAnswerStops = [];
  let hostAnswerListenerKey = '';
  let canSeeAllAnswers = state.mode === 'host';

  const attachOwnAnswerListener = () => {
    const questionId = state.room.activeQuestion?.id;
    if (state.mode !== 'player' || !questionId || questionId === ownAnswerQuestionId) return;
    if (ownAnswerStop) ownAnswerStop();
    ownAnswerQuestionId = questionId;
    const ownAnswerRef = ref(db, `${base}/answers/${questionId}/${currentUser.uid}`);
    ownAnswerStop = onValue(ownAnswerRef, snapshot => {
      state.room.answers[questionId] = state.room.answers[questionId] || {};
      if (snapshot.exists()) {
        state.room.answers[questionId][currentUser.uid] = snapshot.val();
        state.submitting = false;
      } else {
        delete state.room.answers[questionId][currentUser.uid];
      }
      render();
    }, error => toast(`Could not load your answer: ${error.message}`));
    unsubscribers.push(ownAnswerStop);
  };

  const attachHostAnswerListeners = () => {
    if (!canSeeAllAnswers || !['host', 'screen'].includes(state.mode)) return;
    const questionId = state.room.activeQuestion?.id;
    if (!questionId) return;
    const playerIds = Object.keys(state.room.players || {}).sort();
    const nextKey = `${questionId}|${playerIds.join('|')}`;
    if (nextKey === hostAnswerListenerKey) return;
    hostAnswerStops.forEach(stop => stop());
    hostAnswerStops = [];
    hostAnswerListenerKey = nextKey;
    state.room.answers[questionId] = state.room.answers[questionId] || {};
    for (const uid of playerIds) {
      const answerRef = ref(db, `${base}/answers/${questionId}/${uid}`);
      const stop = onValue(answerRef, snapshot => {
        if (snapshot.exists()) state.room.answers[questionId][uid] = snapshot.val();
        else delete state.room.answers[questionId][uid];
        render();
      }, error => toast(`Live vote feed unavailable: ${error.message}`));
      hostAnswerStops.push(stop);
      unsubscribers.push(stop);
    }
  };

  const listen = (path, key) => {
    const stop = onValue(ref(db, `${base}/${path}`), snapshot => {
      state.room[key] = snapshot.val() || (key === 'meta' || key === 'activeQuestion' ? null : {});
      if (key === 'meta' && state.mode === 'host' && state.room.meta?.hostUid !== currentUser?.uid) {
        state.mode = 'error'; state.error = 'This account is not the host of this room. Open the original host session or create a new room.';
      }
      if (key === 'meta' && state.mode === 'screen') {
        canSeeAllAnswers = state.room.meta?.hostUid === currentUser?.uid;
        attachHostAnswerListeners();
      }
      if (key === 'activeQuestion') {
        timerRevealTriggered = false;
        attachOwnAnswerListener();
        attachHostAnswerListeners();
      }
      if (key === 'players') attachHostAnswerListeners();
      render();
    }, error => {
      state.mode = 'error'; state.error = error.message; render();
    });
    unsubscribers.push(stop);
  };
  listen('meta', 'meta');
  listen('teams', 'teams');
  listen('players', 'players');
  listen('activeQuestion', 'activeQuestion');
  listen('scores', 'scores');
}

async function saveSettings(form) {
  if (!isGlobalAdmin()) throw new Error('Only the authorized administrator can change global website settings.');
  const data = new FormData(form);
  settings = {
    ...settings,
    siteTitle: String(data.get('siteTitle') || DEFAULT_SETTINGS.siteTitle).trim(),
    siteSubtitle: String(data.get('siteSubtitle') || '').trim(),
    heroEyebrow: String(data.get('heroEyebrow') || '').trim(),
    heroDescription: String(data.get('heroDescription') || '').trim(),
    accentColor: String(data.get('accentColor') || DEFAULT_SETTINGS.accentColor),
    teamScoring: String(data.get('teamScoring') || 'average'),
    showFeatureCards: data.get('showFeatureCards') === 'on',
    icons: {
      logo: String(data.get('iconLogo') || DEFAULT_ICON_SETTINGS.logo),
      orbit: String(data.get('iconOrbit') || DEFAULT_ICON_SETTINGS.orbit),
      host: String(data.get('iconHost') || DEFAULT_ICON_SETTINGS.host),
      join: String(data.get('iconJoin') || DEFAULT_ICON_SETTINGS.join),
      settings: String(data.get('iconSettings') || DEFAULT_ICON_SETTINGS.settings),
      back: String(data.get('iconBack') || DEFAULT_ICON_SETTINGS.back)
    },
    background: {
      imageData: data.get('removeBackground') === 'on' ? '' : String(data.get('backgroundImageData') || ''),
      scope: String(data.get('backgroundScope') || 'all'),
      overlay: Math.max(0, Math.min(85, Number(data.get('backgroundOverlay') ?? 58)))
    }
  };
  const categoryTimeLimits = {};
  for (const cat of categories()) {
    const value = Number(data.get(`time-${cat.id}`));
    if (!Number.isFinite(value) || value < 3 || value > 180) throw new Error(`Set ${cat.name} timer between 3 and 180 seconds.`);
    const name = String(data.get(`category-name-${cat.id}`) || '').trim();
    if (!name) throw new Error(`Enter a name for ${cat.name}.`);
    cat.name = name;
    cat.icon = String(data.get(`category-icon-${cat.id}`) || '').trim() || '🧩';
    cat.description = String(data.get(`category-description-${cat.id}`) || '').trim();
    cat.timeLimit = value;
    categoryTimeLimits[cat.id] = value;
  }
  saveLocalSettings();
  localStorage.setItem('ltpcTriviaQuestionBank', JSON.stringify(questions));
  await Promise.all([
    set(ref(db, 'questionBank'), questions),
    saveGlobalSettings()
  ]);
  const isCurrentHost = settingsReturnMode === 'host' && state.room?.meta?.hostUid === currentUser?.uid && state.roomPin;
  if (isCurrentHost) {
    await update(ref(db, `rooms/${state.roomPin}/meta`), {
      teamScoring: settings.teamScoring,
      settings: { categoryTimeLimits, updatedAt: Date.now(), updatedBy: currentUser.uid }
    });
  }
  renderSettings();
  toast(isCurrentHost ? 'Global settings saved to Firebase and applied to the current game.' : 'Global settings saved to Firebase for all devices.');
}

async function loadQuestions() {
  const cloudSnapshot = await get(ref(db, 'questionBank'));
  if (cloudSnapshot.exists()) {
    const cloudBank = cloudSnapshot.val();
    if (!validateQuestionBank(cloudBank)) throw new Error('The shared Firebase question bank has an invalid format. Restore it from a valid JSON backup.');
    localStorage.setItem('ltpcTriviaQuestionBank', JSON.stringify(cloudBank));
    return cloudBank;
  }
  let initialBank = null;
  try {
    const saved = localStorage.getItem('ltpcTriviaQuestionBank');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (validateQuestionBank(parsed)) initialBank = parsed;
    }
  } catch (e) { console.warn('Saved question bank could not be read.', e); }
  if (!initialBank) {
    const response = await fetch('./questions.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error('Could not load questions.json');
    initialBank = await response.json();
    if (!validateQuestionBank(initialBank)) throw new Error('questions.json does not have the expected format.');
  }
  localStorage.setItem('ltpcTriviaQuestionBank', JSON.stringify(initialBank));
  if (isGlobalAdmin()) {
    await set(ref(db, 'questionBank'), initialBank);
    toast('Original question bank published to Firebase for all devices.');
  }
  return initialBank;
}
function validateQuestionBank(bank) {
  return Boolean(bank && Array.isArray(bank.categories) && bank.categories.length >= 1 && bank.categories.every(c => c.id && c.name && Number(c.timeLimit) > 0 && Array.isArray(c.questions) && c.questions.every(q => q.question && Array.isArray(q.options) && q.options.length === 4 && Number.isInteger(Number(q.answerIndex)) && Number(q.answerIndex) >= 0 && Number(q.answerIndex) <= 3)));
}
function isGlobalAdmin() { return currentUser?.uid === 'OEiLJO5HSCaEyqgLiBU4yPcNnhK2'; }
function persistQuestions() {
  localStorage.setItem('ltpcTriviaQuestionBank', JSON.stringify(questions));
  if (!isGlobalAdmin() || !db || !questions) return;
  set(ref(db, 'questionBank'), questions)
    .then(() => toast('Question bank saved to Firebase for all devices.'))
    .catch(error => toast(`Cloud save failed: ${error.message}. Your browser backup is still saved.`));
}
function makePin() { return String(Math.floor(100000 + Math.random() * 900000)); }
async function createRoom(form) {
  const data = new FormData(form);
  const names = String(data.get('teams') || '').split(',').map(s => s.trim()).filter(Boolean);
  if (names.length < 2) throw new Error('Add at least two teams.');
  const teams = {};
  names.forEach(name => {
    let id = slug(name);
    while (teams[id]) id += `-${Math.random().toString(36).slice(2, 5)}`;
    teams[id] = { name };
  });
  let pin = makePin();
  for (let attempt = 0; attempt < 8; attempt++) {
    const existingRoom = await get(ref(db, `rooms/${pin}/meta`));
    if (!existingRoom.exists()) break;
    pin = makePin();
  }
  const collisionCheck = await get(ref(db, `rooms/${pin}/meta`));
  if (collisionCheck.exists()) throw new Error('Could not reserve a unique room PIN. Please create the room again.');
  const title = String(data.get('title') || 'LTPC Worship Team Trivia').trim();
  const teamScoring = String(data.get('teamScoring') || 'average');
  const meta = {
    hostUid: currentUser.uid,
    title,
    phase: 'lobby',
    categoryIndex: 0,
    categoryId: questions.categories[0].id,
    questionIndex: 0,
    teamScoring,
    settings: { categoryTimeLimits: Object.fromEntries(categories().map(c => [c.id, Number(c.timeLimit || 10)])) },
    createdAt: Date.now()
  };
  await set(ref(db, `rooms/${pin}/meta`), meta);
  await set(ref(db, `rooms/${pin}/teams`), teams);
  state.isHost = true;
  state.mode = 'host';
  subscribeRoom(pin);
  history.replaceState({}, '', hostUrl(pin));
  toast('Room created! Share the PIN or QR code.');
}
async function loadTeamsForJoin(pin) {
  if (!/^\d{6}$/.test(pin)) throw new Error('Enter a valid 6-digit PIN.');
  const [teamsSnap, metaSnap] = await Promise.all([
    get(ref(db, `rooms/${pin}/teams`)), get(ref(db, `rooms/${pin}/meta`))
  ]);
  const select = document.getElementById('player-team');
  if (!teamsSnap.exists() || !metaSnap.exists()) throw new Error('Room not found. Check the PIN with your host.');
  if (metaSnap.val().phase === 'finished') throw new Error('This game has already finished.');
  if (select) select.innerHTML = '<option value="">Choose your team…</option>' + Object.entries(teamsSnap.val()).map(([id, t]) => `<option value="${esc(id)}">${esc(t.name)}</option>`).join('');
  state.roomPin = pin;
  return teamsSnap.val();
}
async function joinRoom(form) {
  const data = new FormData(form);
  const pin = String(data.get('pin') || '').trim();
  const displayName = String(data.get('name') || '').trim();
  const teamId = String(data.get('teamId') || '');
  const teamPhoto = String(data.get('teamPhotoData') || '');
  if (!displayName) throw new Error('Enter your name.');
  if (!teamPhoto.startsWith('data:image/jpeg;base64,')) throw new Error('Take and confirm your team selfie before joining.');
  const [metaSnap, teamSnap] = await Promise.all([get(ref(db, `rooms/${pin}/meta`)), get(ref(db, `rooms/${pin}/teams/${teamId}`))]);
  if (!metaSnap.exists() || !teamSnap.exists()) throw new Error('That room or team could not be found.');
  if (metaSnap.val().phase === 'finished') throw new Error('This game has already finished.');
  await set(ref(db, `rooms/${pin}/players/${currentUser.uid}`), { displayName, teamId, teamPhoto, joinedAt: Date.now() });
  state.mode = 'player'; state.myAnswer = null; state.submitting = false;
  subscribeRoom(pin);
  history.replaceState({}, '', `${window.location.pathname}?join=${pin}`);
  toast(`You're in, ${displayName}!`);
}
async function startGame() {
  if (!Object.keys(state.room.players || {}).length) {
    const okay = confirm('No players have joined yet. Start anyway?');
    if (!okay) return;
  }
  await update(ref(db, `rooms/${state.roomPin}/meta`), { phase: 'category-intro', categoryIndex: 0, categoryId: categories()[0].id, questionIndex: 0 });
}
async function beginCategory() {
  await launchQuestion(0);
}
async function launchQuestion(questionIndex) {
  const category = activeCategory();
  if (!category || !category.questions[questionIndex]) throw new Error('There are no questions in this category. Add some in the Question Bank first.');
  const source = category.questions[questionIndex];
  const q = {
    id: source.id,
    categoryId: category.id,
    categoryName: category.name,
    question: source.question,
    options: source.options,
    explanation: source.explanation || '',
    timeLimit: effectiveCategoryTime(category),
    questionNumber: questionIndex + 1,
    totalQuestions: category.questions.length
  };
  const now = Date.now();
  q.image = source.image || '';
  await set(ref(db, `rooms/${state.roomPin}/activeQuestion`), q);
  await update(ref(db, `rooms/${state.roomPin}/meta`), { phase: 'question', questionIndex, questionStartedAt: now, deadlineAt: now + q.timeLimit * 1000 });
  timerRevealTriggered = false;
  revealInProgress = false;
}
async function revealQuestion() {
  if (currentPhase() !== 'question' || revealInProgress) return;
  revealInProgress = true;
  try {
  const q = state.room.activeQuestion;
  if (!q) { revealInProgress = false; return; }
  const cat = categories().find(c => c.id === q.categoryId);
  const definition = cat?.questions.find(item => item.id === q.id);
  if (!definition) throw new Error('The answer key for this question is missing on the host device.');
  const [answersSnap, scoresSnap] = await Promise.all([
    get(ref(db, `rooms/${state.roomPin}/answers/${q.id}`)),
    get(ref(db, `rooms/${state.roomPin}/scores`))
  ]);
  const answers = answersSnap.val() || {};
  const scores = scoresSnap.val() || {};
  const nextScores = { ...scores };
  const correctIndex = Number(definition.answerIndex);
  for (const [uid, player] of Object.entries(state.room.players || {})) {
    const answer = answers[uid];
    const old = nextScores[uid] || { points: 0, correctCount: 0, correctMsTotal: 0, categories: {} };
    const oldCat = old.categories?.[q.categoryId] || { points: 0, correctCount: 0, correctMsTotal: 0 };
    if (answer && Number(answer.choice) === correctIndex) {
      const timeLimitMs = Number(q.timeLimit) * 1000;
      const elapsed = Math.max(0, Math.min(timeLimitMs, Number(answer.elapsedMs ?? timeLimitMs)));
      const speedBonus = Math.round(500 * Math.max(0, (timeLimitMs - elapsed) / timeLimitMs));
      const gained = 1000 + speedBonus;
      nextScores[uid] = {
        points: (old.points || 0) + gained,
        correctCount: (old.correctCount || 0) + 1,
        correctMsTotal: (old.correctMsTotal || 0) + elapsed,
        categories: {
          ...(old.categories || {}),
          [q.categoryId]: {
            points: (oldCat.points || 0) + gained,
            correctCount: (oldCat.correctCount || 0) + 1,
            correctMsTotal: (oldCat.correctMsTotal || 0) + elapsed
          }
        }
      };
    } else {
      nextScores[uid] = {
        ...old,
        points: old.points || 0,
        correctCount: old.correctCount || 0,
        correctMsTotal: old.correctMsTotal || 0,
        categories: old.categories || {}
      };
    }
  }
  await set(ref(db, `rooms/${state.roomPin}/scores`), nextScores);
  await update(ref(db, `rooms/${state.roomPin}/activeQuestion`), { correctIndex, explanation: definition.explanation || '', revealImage: definition.revealImage || '' });
  await update(ref(db, `rooms/${state.roomPin}/meta`), { phase: 'reveal' });
  stopTimer();
  revealInProgress = false;
  celebrate();
  } catch (error) {
    revealInProgress = false;
    throw error;
  }
}
async function advanceQuestion() {
  const category = activeCategory();
  const next = Number(currentMeta().questionIndex || 0) + 1;
  if (category && next < category.questions.length) await launchQuestion(next);
  else await update(ref(db, `rooms/${state.roomPin}/meta`), { phase: 'round-summary' });
}
async function nextCategory() {
  const nextIndex = Number(currentMeta().categoryIndex || 0) + 1;
  if (nextIndex >= categories().length) {
    await update(ref(db, `rooms/${state.roomPin}/meta`), { phase: 'finished' });
  } else {
    await update(ref(db, `rooms/${state.roomPin}/meta`), { phase: 'category-intro', categoryIndex: nextIndex, categoryId: categories()[nextIndex].id, questionIndex: 0 });
  }
  stopTimer();
  celebrate();
}
async function submitAnswer(choice) {
  if (currentPhase() !== 'question' || !state.room.activeQuestion || state.submitting) return;
  const q = state.room.activeQuestion;
  if (Date.now() >= Number(currentMeta().deadlineAt || 0)) return toast('Time is up! Wait for the reveal.');
  const existing = state.room.answers?.[q.id]?.[currentUser.uid];
  if (existing) return toast('Your answer is already locked.');
  state.submitting = true;
  render();
  const elapsedMs = Math.max(0, Date.now() - Number(currentMeta().questionStartedAt || Date.now()));
  try {
    await set(ref(db, `rooms/${state.roomPin}/answers/${q.id}/${currentUser.uid}`), { choice, elapsedMs, submittedAt: Date.now() });
    state.submitting = false;
    toast(`Answer ${LETTERS[choice]} locked in!`);
  } catch (error) {
    state.submitting = false; render();
    toast(`Answer not sent: ${error.message}`);
  }
}

function celebrate() {
  for (let i = 0; i < 34; i++) {
    const bit = document.createElement('i');
    bit.className = 'confetti';
    bit.style.left = `${Math.random() * 100}%`;
    bit.style.background = TEAM_COLORS[i % TEAM_COLORS.length];
    bit.style.animationDelay = `${Math.random() * .45}s`;
    bit.style.transform = `rotate(${Math.random() * 360}deg)`;
    document.body.appendChild(bit);
    setTimeout(() => bit.remove(), 3000);
  }
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied!'); }
  catch { window.prompt('Copy this:', text); }
}
function exportQuestions() {
  const blob = new Blob([JSON.stringify(questions, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = 'ltpc-worship-team-trivia-questions.json'; link.click();
  URL.revokeObjectURL(url);
}
function clearEditor() {
  state.editorQuestionId = null; state.editorImage = ''; state.editorImageRemoved = false; state.editorRevealImage = ''; state.editorRevealImageRemoved = false; renderEditor();
  document.getElementById('question-editor-form-wrap')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
async function compressImage(file, maxWidth = 1100, quality = 0.68) {
  if (!file || !file.type.startsWith('image/')) throw new Error('Choose an image file.');
  let source;
  let width;
  let height;
  let cleanup = () => {};
  if ('createImageBitmap' in window) {
    const bitmap = await createImageBitmap(file);
    source = bitmap; width = bitmap.width; height = bitmap.height;
    cleanup = () => bitmap.close?.();
  } else {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Could not read that image.'));
      reader.readAsDataURL(file);
    });
    const imageElement = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not decode that image.'));
      img.src = dataUrl;
    });
    source = imageElement; width = imageElement.naturalWidth; height = imageElement.naturalHeight;
  }
  const scale = Math.min(1, maxWidth / width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  if (!context) { cleanup(); throw new Error('Your browser could not prepare the image.'); }
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  cleanup();
  return canvas.toDataURL('image/jpeg', quality);
}
function saveQuestion(form) {
  if (!isGlobalAdmin()) throw new Error('Only the authorized administrator can edit the shared question bank.');
  if (!form) throw new Error('Question editor was not found. Reopen the editor and try again.');
  const data = new FormData(form);
  const category = categories().find(c => c.id === state.editorCategory);
  if (!category) throw new Error('Choose a category first.');
  const questionText = String(data.get('question') || '').trim();
  if (!questionText) throw new Error('Enter the question first.');
  const options = [0, 1, 2, 3].map(i => String(data.get(`option${i}`) || '').trim());
  if (options.some(o => !o)) throw new Error('Fill in all four options.');
  const answerIndex = Number(data.get('answerIndex'));
  if (!Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex > 3) throw new Error('Choose the correct answer.');
  const id = String(data.get('id') || `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const imageUrl = String(data.get('imageUrl') || '').trim();
  const image = state.editorImage || (state.editorImageRemoved ? '' : String(data.get('imageData') || '')) || imageUrl;
  const revealImage = state.editorRevealImage || (state.editorRevealImageRemoved ? '' : String(data.get('revealImageData') || ''));
  if (image.startsWith('data:') && image.length > 1400000) throw new Error('The silhouette image is too large. Choose a smaller photo.');
  if (revealImage.startsWith('data:') && revealImage.length > 1400000) throw new Error('The true photo is too large. Choose a smaller photo.');
  const newQuestion = { id, question: questionText, options, answerIndex, explanation: String(data.get('explanation') || '').trim(), ...(image ? { image } : {}), ...(revealImage ? { revealImage } : {}) };
  const idx = category.questions.findIndex(q => q.id === id);
  const previous = idx >= 0 ? category.questions[idx] : null;
  if (idx >= 0) category.questions[idx] = newQuestion; else category.questions.push(newQuestion);
  try { persistQuestions(); }
  catch (error) {
    if (idx >= 0) category.questions[idx] = previous; else category.questions = category.questions.filter(q => q.id !== id);
    throw new Error('Could not save the question in this browser. Storage may be full; remove a large image or export a backup.');
  }
  state.editorQuestionId = null; state.editorImage = ''; state.editorImageRemoved = false; state.editorRevealImage = ''; state.editorRevealImageRemoved = false;
  renderEditor(); toast('Question saved. Export a backup when you finish editing.');
}
async function importQuestionFile(file) {
  if (!isGlobalAdmin()) throw new Error('Only the authorized administrator can import the shared question bank.');
  const parsed = JSON.parse(await file.text());
  if (!validateQuestionBank(parsed)) throw new Error('That JSON does not match the category and four-option question-bank format.');
  questions = parsed;
  persistQuestions();
  state.editorCategory = parsed.categories[0].id; state.editorQuestionId = null; state.editorImage = ''; state.editorImageRemoved = false; state.editorRevealImage = ''; state.editorRevealImageRemoved = false;
  renderEditor(); toast('Question bank imported successfully.');
}
function resetQuestionBank() {
  if (!isGlobalAdmin()) return toast('Only the authorized administrator can restore the shared question bank.');
  if (!confirm('Restore the original sample questions? Your current browser copy will be replaced.')) return;
  localStorage.removeItem('ltpcTriviaQuestionBank');
  fetch('./questions.json', { cache: 'no-cache' }).then(r => r.json()).then(bank => {
    if (!validateQuestionBank(bank)) throw new Error('Sample question file is invalid.');
    questions = bank; persistQuestions(); state.editorCategory = bank.categories[0].id; state.editorQuestionId = null; state.editorImage = ''; state.editorImageRemoved = false; state.editorRevealImage = ''; state.editorRevealImageRemoved = false; renderEditor(); toast('Sample questions restored.');
  }).catch(err => toast(err.message));
}
function showError(message) {
  appRoot.className = 'app-shell';
  appRoot.innerHTML = `${renderTopbar('<button class="btn ghost small-btn" data-action="home">Home</button>')}<div class="center-stage"><div class="big-emoji">⚠️</div><div class="eyebrow">Something went wrong</div><h2>We couldn't continue</h2><p class="stage-copy">${esc(message)}</p><button class="btn" data-action="home">Back to home</button></div>${renderFooter()}`;
}

appRoot.addEventListener('submit', async event => {
  const form = event.target;
  event.preventDefault();
  try {
    if (form.id === 'host-setup-form') await createRoom(form);
    else if (form.id === 'player-join-form') await joinRoom(form);
    else if (form.id === 'join-form') {
      const pin = String(new FormData(form).get('pin') || '').trim();
      state.roomPin = pin; setMode('join'); await loadTeamsForJoin(pin);
    } else if (form.getAttribute('id') === 'question-form') saveQuestion(form);
    else if (form.id === 'settings-form') await saveSettings(form);
  } catch (error) { toast(error.message || 'Something went wrong.'); }
});
appRoot.addEventListener('click', async event => {
  const actionNode = event.target.closest('[data-action]');
  if (!actionNode) return;
  const action = actionNode.dataset.action;
  try {
    if (action === 'save-question') { saveQuestion(document.getElementById('question-form')); }
    else if (action === 'home') { stopTimer(); unsubscribers.forEach(fn => fn()); unsubscribers = []; history.replaceState({}, '', location.pathname); state.roomPin = ''; state.mode = 'home'; render(); }
    else if (action === 'host-setup') setMode('host-setup');
    else if (action === 'settings') { settingsReturnMode = state.mode; state.mode = 'settings'; renderSettings(); }
    else if (action === 'settings-back') { state.mode = settingsReturnMode || 'home'; render(); }
    else if (action === 'reset-settings') {
      if (!isGlobalAdmin()) throw new Error('Only the authorized administrator can restore global defaults.');
      if (confirm('Restore the original website and game defaults for every device?')) {
        settings = { ...DEFAULT_SETTINGS, icons: { ...DEFAULT_ICON_SETTINGS }, background: { ...DEFAULT_BACKGROUND_SETTINGS } };
        categories().forEach(cat => { const fallback = DEFAULT_CATEGORY_PRESENTATION[cat.id] || { icon: '🧩', description: '' }; cat.name = ({ bible: 'Bible', general: 'General Knowledge', jmpm: 'History, General Knowledge & JMPM' }[cat.id] || cat.name); cat.icon = fallback.icon; cat.description = fallback.description; cat.timeLimit = ({ bible: 10, general: 10, jmpm: 15 }[cat.id] || 10); });
        saveLocalSettings();
        localStorage.setItem('ltpcTriviaQuestionBank', JSON.stringify(questions));
        await Promise.all([set(ref(db, 'questionBank'), questions), saveGlobalSettings()]);
        if (state.room?.meta) state.room.meta.settings = { categoryTimeLimits: {} };
        renderSettings();
        toast('Original defaults restored and published to Firebase for all devices.');
      }
    }
    else if (action === 'show-join') { state.roomPin = ''; setMode('join'); }
    else if (action === 'retry-config') location.reload();
    else if (action === 'host') setMode('host');
    else if (action === 'editor') { state.mode = 'editor'; state.editorCategory = categories()[0]?.id || 'bible'; state.editorQuestionId = null; state.editorImage = ''; state.editorImageRemoved = false; state.editorRevealImage = ''; state.editorRevealImageRemoved = false; renderEditor(); }
    else if (action === 'start-game') await startGame();
    else if (action === 'begin-category') await beginCategory();
    else if (action === 'reveal-now') await revealQuestion();
    else if (action === 'advance-question') await advanceQuestion();
    else if (action === 'next-category') await nextCategory();
    else if (action === 'open-screen') window.open(screenUrl(), '_blank', 'noopener');
    else if (action === 'copy-join') await copyText(joinUrl());
    else if (action === 'copy-pin') await copyText(state.roomPin);
    else if (action === 'load-teams') {
      const pin = document.getElementById('player-pin')?.value.trim() || state.roomPin;
      await loadTeamsForJoin(pin); toast('Teams loaded. Pick your group.');
    }
    else if (action === 'answer') await submitAnswer(Number(actionNode.dataset.choice));
    else if (action === 'editor-category') { state.editorCategory = actionNode.dataset.category; state.editorQuestionId = null; state.editorImage = ''; state.editorImageRemoved = false; state.editorRevealImage = ''; state.editorRevealImageRemoved = false; renderEditor(); }
    else if (action === 'new-question') { state.editorQuestionId = null; state.editorImage = ''; state.editorImageRemoved = false; state.editorRevealImage = ''; state.editorRevealImageRemoved = false; renderEditor(); document.getElementById('question-editor-form-wrap')?.scrollIntoView({ behavior: 'smooth' }); }
    else if (action === 'edit-question') { state.editorQuestionId = actionNode.dataset.qid; const cat = categories().find(c => c.id === state.editorCategory); const original = cat?.questions.find(q => q.id === state.editorQuestionId) || {}; const originalImage = original.image || ''; const originalRevealImage = original.revealImage || ''; state.editorImage = originalImage.startsWith('data:') ? originalImage : ''; state.editorImageRemoved = false; state.editorRevealImage = originalRevealImage.startsWith('data:') ? originalRevealImage : ''; state.editorRevealImageRemoved = false; renderEditor(); document.getElementById('question-editor-form-wrap')?.scrollIntoView({ behavior: 'smooth' }); }
    else if (action === 'delete-question') {
      if (!isGlobalAdmin()) throw new Error('Only the authorized administrator can delete questions.');
      if (confirm('Delete this question?')) { const cat = categories().find(c => c.id === state.editorCategory); cat.questions = cat.questions.filter(q => q.id !== actionNode.dataset.qid); persistQuestions(); renderEditor(); toast('Question deleted.'); }
    }
    else if (action === 'export-questions') exportQuestions();
    else if (action === 'import-questions') document.getElementById('import-file')?.click();
    else if (action === 'reset-questions') resetQuestionBank();
    else if (action === 'clear-editor') clearEditor();
    else if (action === 'remove-editor-image') { state.editorImage = ''; state.editorImageRemoved = true; const hidden = document.querySelector('[name="imageData"]'); if (hidden) hidden.value = ''; const url = document.getElementById('q-image-url'); if (url) url.value = ''; actionNode.closest('.editor-image-preview')?.remove(); toast('Silhouette removed from this question draft.'); }
    else if (action === 'remove-editor-reveal-image') { state.editorRevealImage = ''; state.editorRevealImageRemoved = true; const hidden = document.querySelector('[name="revealImageData"]'); if (hidden) hidden.value = ''; actionNode.closest('.editor-image-preview')?.remove(); toast('True photo removed from this question draft.'); }
  } catch (error) { toast(error.message || 'Action failed.'); }
});
appRoot.addEventListener('input', event => {
  if (event.target.id === 'background-overlay') {
    const value = document.getElementById('background-overlay-value');
    if (value) value.textContent = event.target.value + '%';
  }
});
appRoot.addEventListener('change', async event => {
  if (event.target.id === 'background-photo' && event.target.files?.[0]) {
    try {
      const photo = await compressImage(event.target.files[0], 1200, 0.56);
      if (photo.length > 450000) throw new Error('That photo is still too large after compression. Please choose a smaller image.');
      const hidden = document.querySelector('[name="backgroundImageData"]');
      const preview = document.getElementById('background-preview');
      if (!hidden || !preview) throw new Error('The background preview could not be prepared. Reopen Settings and try again.');
      hidden.value = photo;
      preview.style.backgroundImage = 'linear-gradient(rgba(16,17,40,.35), rgba(16,17,40,.35)), url("' + photo + '")';
      preview.textContent = 'New background preview — save global settings to publish it.';
      const remove = document.querySelector('[name="removeBackground"]');
      if (remove) remove.checked = false;
      toast('Background photo compressed and ready. Save global settings to publish it.');
    } catch (error) {
      event.target.value = '';
      toast(error.message || 'Could not prepare the background photo.');
    }
  }
  if (event.target.id === 'team-selfie-file' && event.target.files?.[0]) {
    try {
      const photo = await compressImage(event.target.files[0], 520, 0.68);
      const hidden = document.getElementById('team-photo-data');
      const preview = document.getElementById('team-selfie-preview');
      if (!hidden || !preview) throw new Error('The selfie preview could not be prepared. Please try again.');
      hidden.value = photo;
      preview.innerHTML = `<div class="team-selfie-preview"><img src="${esc(photo)}" alt="Team selfie preview"><span>Selfie ready — retake it anytime before joining.</span></div>`;
      toast('Team selfie ready.');
    } catch (error) {
      event.target.value = '';
      const hidden = document.getElementById('team-photo-data');
      if (hidden) hidden.value = '';
      toast(error.message || 'Could not prepare the team selfie.');
    }
  }
  if (event.target.id === 'player-pin') {
    try { await loadTeamsForJoin(event.target.value.trim()); toast('Teams loaded.'); }
    catch (error) { const select = document.getElementById('player-team'); if (select) select.innerHTML = '<option value="">Could not load teams</option>'; toast(error.message); }
  }
  if ((event.target.id === 'q-image-file' || event.target.id === 'q-reveal-image-file') && event.target.files?.[0]) {
    const isReveal = event.target.id === 'q-reveal-image-file';
    try {
      const photo = await compressImage(event.target.files[0], 1000, 0.65);
      if (isReveal) {
        state.editorRevealImage = photo; state.editorRevealImageRemoved = false;
      } else {
        state.editorImage = photo; state.editorImageRemoved = false;
      }
      const form = document.getElementById('question-form');
      const hidden = form?.querySelector(isReveal ? '[name="revealImageData"]' : '[name="imageData"]');
      if (hidden) hidden.value = photo;
      const previewClass = isReveal ? '.reveal-image-preview' : '.question-image-preview';
      let preview = form?.querySelector(previewClass);
      if (!preview && form) {
        const wrap = document.createElement('div');
        wrap.className = 'editor-image-preview';
        wrap.innerHTML = isReveal
          ? '<img class="image-preview reveal-image-preview" alt="True photo preview"><button class="icon-btn" type="button" data-action="remove-editor-reveal-image">Remove true photo</button>'
          : '<img class="image-preview question-image-preview" alt="Silhouette preview"><button class="icon-btn" type="button" data-action="remove-editor-image">Remove silhouette</button>';
        form.querySelector('.form-grid')?.after(wrap);
        preview = wrap.querySelector('img');
      }
      if (preview) { preview.src = photo; preview.classList.add(isReveal ? 'reveal-image-preview' : 'question-image-preview'); }
      toast(isReveal ? 'True photo compressed and ready for the reveal.' : 'Silhouette compressed and ready for the guessing round.');
    } catch (error) { event.target.value = ''; toast(error.message || 'Could not prepare that photo.'); }
  }
  if (event.target.id === 'import-file' && event.target.files?.[0]) {
    try { await importQuestionFile(event.target.files[0]); }
    catch (error) { toast(error.message); }
    event.target.value = '';
  }
});

async function init() {
  loadSettings();
  if (!firebaseReady) { renderConfigError(); return; }
  try {
    const appModule = await import('https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js');
    const authModule = await import('https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js');
    const databaseModule = await import('https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js');
    ({ initializeApp } = appModule);
    ({ getAuth, onAuthStateChanged, signInAnonymously } = authModule);
    ({ getDatabase, ref, set, get, update, onValue } = databaseModule);
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getDatabase(app);
    const restoredUser = await new Promise(resolve => {
      let unsubscribe = null;
      unsubscribe = onAuthStateChanged(auth, user => {
        unsubscribe?.();
        resolve(user);
      });
    });
    currentUser = restoredUser || (await signInAnonymously(auth)).user;
    questions = await loadQuestions();
    await loadGlobalSettings();
    onValue(ref(db, 'globalSettings'), snapshot => {
      if (!snapshot.exists()) return;
      applyGlobalSettings(snapshot.val());
      if (!['settings', 'editor'].includes(state.mode)) render();
    }, error => console.error('Could not listen for global settings updates:', error));
    onValue(ref(db, 'questionBank'), snapshot => {
      if (!snapshot.exists()) return;
      const sharedBank = snapshot.val();
      if (!validateQuestionBank(sharedBank)) { console.error('Shared Firebase question bank has an invalid format.'); return; }
      questions = sharedBank;
      localStorage.setItem('ltpcTriviaQuestionBank', JSON.stringify(sharedBank));
      if (state.mode !== 'editor') render();
    }, error => console.error('Could not listen for shared question bank updates:', error));
    const params = new URLSearchParams(location.search);
    const screenPin = params.get('screen');
    const hostPin = params.get('host');
    const joinPin = params.get('join');
    if (screenPin && /^\d{6}$/.test(screenPin)) { state.mode = 'screen'; subscribeRoom(screenPin); }
    else if (hostPin && /^\d{6}$/.test(hostPin)) { state.mode = 'host'; state.isHost = true; subscribeRoom(hostPin); }
    else if (joinPin && /^\d{6}$/.test(joinPin)) { state.mode = 'join'; state.roomPin = joinPin; renderJoin(); }
    else { state.mode = 'home'; render(); }
  } catch (error) {
    showError(`Firebase connection failed: ${error.message}. Check your Firebase web config, Anonymous Authentication, Realtime Database URL, and database rules.`);
  }
}

// Render once after module setup so the page never stays on the loading placeholder.
if (firebaseReady) render();
else renderConfigError();
init();
