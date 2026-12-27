if (!document.querySelector('meta[name="viewport"]')) {
  const m = document.createElement('meta');
  m.name = 'viewport';
  m.content = 'width=device-width, initial-scale=1';
  document.head.appendChild(m);
}
document.title = 'HWloader';

const SUPABASE_URL = 'https://bzgtaxethjuobnmyrods.supabase.co';
const SUPABASE_KEY = 'sb_publishable_WIp9unUZLP1kIOgxFSdBig_gsbFtV3V';
const BUCKET = 'homework_files';
const PUBLIC_PREFIX = SUPABASE_URL + '/storage/v1/object/public/' + BUCKET + '/';
const MAX_FILE = 10 * 1024 * 1024;
const MAX_TEXT = 5000;
const EXT_MIME = { jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', webp:'image/webp', pdf:'application/pdf', txt:'text/plain' };
const CLASSES = ['8Б','9В','9Д','9Е'];
const CLASS_CODE = { '8Б':'8B', '9В':'9V', '9Д':'9D', '9Е':'9E' };
const DAYS = ['Понедельник','Вторник','Среда','Четверг','Пятница'];
const GROUP_SUBJECTS = ['Английский','Информатика'];

const SCHEDULE = {
  '8Б': {
    1: ['Биология','Алгебра','История','Физика','Английский','Алгебра'],
    2: ['Геометрия','География','Русский','Химия'],
    3: ['Биология','Литература','Английский','Русский','История','Химия'],
    4: ['Русский','Литература','География','Английский','Алгебра'],
    5: ['Информатика','ОБЖ','История','Физика','Вероятность']
  },
  '9В': {
    1: ['Алгебра','Английский','Информатика','Биология','История'],
    2: ['Геометрия','Русский','Химия','Физика'],
    3: ['Русский','Алгебра','Физика','Английский','История','География','ОБЖ'],
    4: ['Физика','Литература','Алгебра','Химия','Обществознание'],
    5: ['Английский','Вероятность и статистика','Русский','География','Биология']
  },
  '9Д': {
    1: ['Информатика','Русский','История','Алгебра','Английский','Физика'],
    2: ['Биология','Английский','Химия','История','Литература','Алгебра'],
    3: ['Физика','Русский','Геометрия','География','ОБЖ'],
    4: ['Химия','Обществознание','Английский','Физика','Алгебра','Русский'],
    5: ['Вероятность и статистика','Биология','География','Литература']
  },
  '9Е': {
    1: ['Обществознание','Русский язык','Геометрия','Биология','Английский'],
    2: ['Алгебра','Химия','Информатика','Биология','Литература'],
    3: ['Русский язык','География','Физика','Литература','Алгебра','Английский'],
    4: ['Физика','Химия','История','Русский язык','Английский','Вероятность и статистика'],
    5: ['Русский язык','Физика','Алгебра','География','История','ОБЖ']
  }
};

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
});

const S = {
  cls: '9Д', monday: null, rows: {}, att: {}, user: null, q: '', onlyTodo: false,
  loading: false, fetchedAt: 0, dataAt: 0,  theme: 'dark', scheduleExceptions: {}
};

const $ = function (id) { return document.getElementById(id); };
function on(id, ev, fn) { const el = $(id); if (el) el.addEventListener(ev, fn); }
function setText(id, t) { const el = $(id); if (el) el.textContent = t; }
const pad = function (n) { return String(n).padStart(2, '0'); };
const ymd = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const dmy = function (d) { return pad(d.getDate()) + '.' + pad(d.getMonth() + 1); };
const dmyFull = function (d) { return dmy(d) + '.' + d.getFullYear(); };
function addDays(d, n) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
function mondayOf(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return addDays(x, -((x.getDay() + 6) % 7)); }
function parseYmd(s) { const p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function stamp(iso) { if (!iso) return ''; const d = new Date(iso); return dmyFull(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }

const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ESC_MAP[c]; });
}
function safeUrl(u) {
  if (typeof u !== 'string' || u.indexOf(PUBLIC_PREFIX) !== 0) return null;
  if (/["'<>\\\s]/.test(u)) return null;
  return u;
}
function pathFromUrl(u) { const s = safeUrl(u); return s ? decodeURIComponent(s.slice(PUBLIC_PREFIX.length)) : null; }
function slotKey(date, subject, idx) { return date + '|' + subject + '|' + (idx || 0); }
function keyParts(k) { const p = k.split('|'); return { date: p[0], subject: p[1], idx: parseInt(p[2], 10) || 0 }; }
function weekId() { return S.cls + '|' + ymd(S.monday); }
function draftKey(k) { return 'hw_draft|' + S.cls + '|' + k; }
function doneKey(k) { return 'hw_done|' + S.cls + '|' + k; }
function canEdit() { return !!S.user && (S.user.role === 'admin' || (S.user.role === 'editor' && S.user.class_name === S.cls)); }
function isAdmin() { return !!(S.user && S.user.role === 'admin'); }
function parseSubj(s) {
  const m = /^([^(]+)\((1|2)\)$/.exec(String(s).trim());
  if (m) return { subject: m[1].trim(), grp: +m[2] };
  return { subject: String(s).trim(), grp: 0 };
}
function baseList(dayNum) {
  if (RC && RC.base[dayNum]) return RC.base[dayNum];
  const list = (SCHEDULE[S.cls] && SCHEDULE[S.cls][dayNum]) || [];
  const seen = {}, totals = {};
  list.map(function (s) { return parseSubj(s).subject; })
    .forEach(function (s) { totals[s] = (totals[s] || 0) + 1; });
  const out = list.map(function (raw, pos) {
    const p = parseSubj(raw);
    const k = seen[p.subject] || 0;
    seen[p.subject] = k + 1;
    const isGroup = GROUP_SUBJECTS.indexOf(p.subject) >= 0;
    let idxs;
    if (!isGroup) idxs = [k];
    else if (p.grp === 1) idxs = [0];
    else if (p.grp === 2) idxs = [1];
    else idxs = [0, 1];
    return { subject: p.subject, pos: pos, idx: k, total: totals[p.subject], grp: p.grp, idxs: idxs };
  });
  if (RC) RC.base[dayNum] = out;
  return out;
}
function excFor(dayNum) { return S.scheduleExceptions[dayNum] || []; }
function isCancelledDB(dayNum, it) {
  return excFor(dayNum).some(function (e) {
    return e.action === 'cancel' && e.original_position === it.pos && e.original_subject === it.subject;
  });
}
function orderedList(dayNum) {
  const items = baseList(dayNum).filter(function (it) { return !isCancelledDB(dayNum, it); });
  const moves = {};
  excFor(dayNum).forEach(function (e) {
    if (e.action === 'move') moves[e.original_subject + '|' + e.original_position] = e.new_position;
  });
  if (!Object.keys(moves).length) return items;
  return items.slice().sort(function (a, b) {
    const ka = moves[a.subject + '|' + a.pos], kb = moves[b.subject + '|' + b.pos];
    const va = ka == null ? a.pos : ka, vb = kb == null ? b.pos : kb;
    return (va - vb) || (a.pos - b.pos);
  });
}
function buildSlots(items, cancelled) {
  const out = [];
  items.forEach(function (it) {
    if (cancelled(it)) return;
    if (GROUP_SUBJECTS.indexOf(it.subject) >= 0) {
      it.idxs.forEach(function (gi) {
        out.push({ subject: it.subject, pos: it.pos, idx: gi, total: 2, grp: it.grp });
      });
    } else {
      out.push({ subject: it.subject, pos: it.pos, idx: it.idx, total: it.total, grp: 0 });
    }
  });
  return out;
}
function editorList(dayNum) {
  const items = baseList(dayNum);
  const moves = {};
  excFor(dayNum).forEach(function (e) {
    if (e.action === 'move') moves[e.original_subject + '|' + e.original_position] = e.new_position;
  });
  if (!Object.keys(moves).length) return items;
  return items.slice().sort(function (a, b) {
    const ka = moves[a.subject + '|' + a.pos], kb = moves[b.subject + '|' + b.pos];
    const va = ka == null ? a.pos : ka, vb = kb == null ? b.pos : kb;
    return (va - vb) || (a.pos - b.pos);
  });
}
function daySlots(dayNum) {
  if (RC && RC.slots[dayNum]) return RC.slots[dayNum];
  const out = buildSlots(orderedList(dayNum), function () { return false; });
  if (RC) RC.slots[dayNum] = out;
  return out;
}
function filterSlotsByGroup(slots) {
  return slots.filter(function (s) {
    if (GROUP_SUBJECTS.indexOf(s.subject) < 0) return true;
    if (s.subject === 'Английский' && S.englishGroup) return s.idx === (parseInt(S.englishGroup, 10) - 1);
    if (s.subject === 'Информатика' && S.informaticsGroup) return s.idx === (parseInt(S.informaticsGroup, 10) - 1);
    return true;
  });
}
function attOf(k) { return (S.att && S.att[k]) || []; }
function legacyAtt(k) {
  const r = S.rows[k];
  const u = safeUrl(r && r.media_url);
  return u ? [{ id: null, url: u, file_name: 'файл', legacy: true }] : [];
}
function allAtt(k) {
  if (RC && RC.att[k]) return RC.att[k];
  const out = legacyAtt(k).concat(attOf(k).filter(function (a) { return !!(a && safeUrl(a.url)); }));
  if (RC) RC.att[k] = out;
  return out;
}
function hasHw(k) {
  const r = S.rows[k];
  return !!((r && r.content && r.content.trim()) || allAtt(k).length);
}
function attName(a) {
  if (a.file_name) return a.file_name;
  const p = pathFromUrl(a.url) || '';
  return p.split('/').pop() || 'файл';
}
function isImg(u) { return /\.(jpg|jpeg|png|webp)$/i.test(u || ''); }
function humanError(e) {
  const m = (e && (e.message || e.error_description)) || String(e);
  if (/row-level security|42501|permission denied/i.test(m)) return 'Нет прав. Войди как редактор этого класса или админ.';
  if (/duplicate key|23505/i.test(m)) return 'Такая запись уже есть — обнови страницу.';
  if (/check constraint|23514/i.test(m)) return 'Данные не прошли проверку сервера.';
  if (/Payload too large|413|exceeded the maximum/i.test(m)) return 'Файл больше 10 МБ.';
  if (/mime|content type/i.test(m)) return 'Разрешены только jpg, png, webp, pdf, txt.';
  if (/JWT|expired|refresh/i.test(m)) return 'Сессия истекла — войди заново.';
  if (/Failed to fetch|NetworkError|load failed/i.test(m)) return 'Нет связи с базой.';
  return 'Ошибка: ' + m;
}
async function sha256(file) {
  if (!(window.crypto && window.crypto.subtle)) return null;
  const buf = await file.arrayBuffer();
  const h = await window.crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(h)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
}
function toast(msg, kind) {
  const box = $('toasts');
  if (!box) { console.log(msg); return; }
  const t = document.createElement('div');
  t.className = 'toast ' + (kind || 'info');
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 320); }, 3600);
}
function showBanner(text, kind) { const b = $('banner'); if (b) { b.textContent = text; b.className = 'banner ' + kind; } }
function hideBanner() { const b = $('banner'); if (b) b.className = 'banner hidden'; }
let confirmResolve = null;
function openModal(id) {
  const m = $(id);
  if (!m) return;
  if (id === 'confirmModal') document.body.appendChild(m);
  m.classList.remove('hidden');
  const f = m.querySelector('input,select,button');
  if (f) f.focus();
}
function closeModal(id) {
  const m = $(id); if (m) m.classList.add('hidden');
  if (id === 'confirmModal' && confirmResolve) { const r = confirmResolve; confirmResolve = null; r(false); }
}
function askConfirm(text) {
  if (!$('confirmModal')) return Promise.resolve(window.confirm(text));
  setText('confirmText', text);
  openModal('confirmModal');
  return new Promise(function (res) { confirmResolve = res; });
}
on('confirmYes', 'click', function () {
  const r = confirmResolve; confirmResolve = null;
  const m = $('confirmModal'); if (m) m.classList.add('hidden');
  if (r) r(true);
});
on('confirmNo', 'click', function () { closeModal('confirmModal'); });
document.addEventListener('click', function (e) {
  const c = e.target.closest('[data-close]');
  if (c) closeModal(c.dataset.close);
  if (e.target.classList.contains('modal')) closeModal(e.target.id);
  const dd = $('settingsDropdown');
  if (dd && !e.target.closest('#settingsDropdown') && !e.target.closest('#settingsBtn')) dd.classList.add('hidden');
});
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return;
  const c = $('confirmModal');
  if (c && !c.classList.contains('hidden')) { closeModal('confirmModal'); return; }
  const ids = ['scheduleEditModal','changesLogModal','exportModal','loginModal'];
  for (let i = 0; i < ids.length; i++) {
    const m = $(ids[i]);
    if (m && !m.classList.contains('hidden')) { closeModal(ids[i]); return; }
  }
});
function loadSettings() {
  const saved = localStorage.getItem('hw_settings');
  if (saved) {
    try {
      const s = JSON.parse(saved);
      S.englishGroup = s.englishGroup || null;
      S.informaticsGroup = s.informaticsGroup || null;
      S.theme = s.theme || 'dark';
      S.hideAuthors = !!s.hideAuthors;
      S.editMode = !!s.editMode;
    } catch (e) {}
  }
  applyTheme();
}
function saveSettingsToStorage() {
  localStorage.setItem('hw_settings', JSON.stringify({
    englishGroup: S.englishGroup, informaticsGroup: S.informaticsGroup,
    theme: S.theme, hideAuthors: !!S.hideAuthors, editMode: !!S.editMode
  }));
}
async function saveSettingsToDB() {
  if (!S.user) return;
  await db.from('profiles').update({
    english_group: S.englishGroup ? parseInt(S.englishGroup, 10) : null,
    informatics_group: S.informaticsGroup ? parseInt(S.informaticsGroup, 10) : null
  }).eq('id', S.user.id);
}
function applyTheme() {
  document.body.setAttribute('data-theme', S.theme);
  const t = $('themeSelect'); if (t) t.value = S.theme;
}
function updateSettingsUI() {
  const e = $('englishGroupSelect'); if (e) e.value = S.englishGroup || '';
  const i = $('informaticsGroupSelect'); if (i) i.value = S.informaticsGroup || '';
}
function placeSettings() {
  const dd = $('settingsDropdown'), btn = $('settingsBtn');
  if (!dd || !btn) return;
  if (dd.parentNode !== document.body) document.body.appendChild(dd);
  if (dd.classList.contains('hidden')) return;
  const r = btn.getBoundingClientRect();
  const w = dd.offsetWidth, h = dd.offsetHeight;
  const left = Math.min(Math.max(8, r.right - w), window.innerWidth - w - 8);
  let top = r.bottom + 8;
  if (top + h > window.innerHeight - 8) top = Math.max(8, window.innerHeight - h - 8);
  dd.style.left = left + 'px';
  dd.style.top = top + 'px';
}
let settingsRaf = 0;
function trackSettings() {
  const dd = $('settingsDropdown');
  if (!dd || dd.classList.contains('hidden') || settingsRaf) return;
  settingsRaf = requestAnimationFrame(function () { settingsRaf = 0; placeSettings(); });
}
on('settingsBtn', 'click', function (e) {
  e.stopPropagation();
  const dd = $('settingsDropdown');
  if (!dd) return;
  dd.classList.toggle('hidden');
  placeSettings();
});
window.addEventListener('scroll', trackSettings, true);
window.addEventListener('resize', trackSettings);
on('themeSelect', 'change', function (e) { S.theme = e.target.value; applyTheme(); saveSettingsToStorage(); });
on('englishGroupSelect', 'change', function (e) {
  S.englishGroup = e.target.value || null;
  saveSettingsToStorage(); saveSettingsToDB(); render();
});
on('informaticsGroupSelect', 'change', function (e) {
  S.informaticsGroup = e.target.value || null;
  saveSettingsToStorage(); saveSettingsToDB(); render();
});

function paintAuth() {
  const chip = $('userChip'), btn = $('authBtn');
  if (S.user) {
    if (chip) {
      chip.textContent = S.user.display_name + ' · ' + (S.user.role === 'admin' ? 'админ' : S.user.role === 'editor' ? 'редактор ' + (S.user.class_name || '') : 'читатель');
      chip.className = 'chip ' + S.user.role;
    }
    if (btn) { btn.textContent = 'Выйти'; btn.className = 'btn btn-ghost'; }
  } else {
if (chip) chip.className = 'chip hidden';
if (btn) { btn.textContent = 'Войти'; btn.className = 'btn btn-primary'; }
}
injectAdminTools();
}
function autogrowBatch(list) {
  const els = Array.prototype.slice.call(list || []);
  if (!els.length) return;
  for (let i = 0; i < els.length; i++) els[i].style.height = 'auto';
  const h = [];
  for (let i = 0; i < els.length; i++) h.push(Math.min(320, Math.max(44, els[i].scrollHeight + 2)));
  for (let i = 0; i < els.length; i++) els[i].style.height = h[i] + 'px';
}
function autogrow(t) {
  if (!t) return;
  if (t._ag) cancelAnimationFrame(t._ag);
  t._ag = requestAnimationFrame(function () {
    t._ag = 0;
    t.style.height = 'auto';
    t.style.height = Math.min(320, Math.max(44, t.scrollHeight + 2)) + 'px';
  });
                          }
let weekReq = 0;
let lastHtml = '', lastStamp = '';

function readCache(wid) { try { return JSON.parse(localStorage.getItem('hw_cache|' + wid) || 'null'); } catch (e) { return null; } }

function applyCache(c) {
  S.rows = c.rows || {};
  S.att = c.att || {};
  S.scheduleExceptions = c.exc || {};
  }

async function fetchWeek(monday) {
  const from = ymd(monday), to = ymd(addDays(monday, 4));
  const r = await Promise.all([
    db.from('homework').select('date,subject,lesson_index,content,media_url,media_hash,author_name,updated_at')
      .eq('class_name', S.cls).gte('date', from).lte('date', to).limit(500),
    db.from('schedule_exceptions').select('day_of_week,original_subject,original_position,action,new_position')
      .eq('class_name', S.cls).eq('week_start', from),
    db.from('homework_attachments').select('id,date,subject,lesson_index,url,thumb_url,hash,file_name')
      .eq('class_name', S.cls).gte('date', from).lte('date', to)
      .order('created_at', { ascending: true }).limit(1000)
  ]);
  if (r[0].error) throw r[0].error;
  const rows = {}, exc = {}, att = {};
  (r[0].data || []).forEach(function (x) { rows[slotKey(x.date, x.subject, x.lesson_index)] = x; });
  if (!r[1].error && r[1].data) r[1].data.forEach(function (x) { (exc[x.day_of_week] = exc[x.day_of_week] || []).push(x); });
  if (!r[2].error && r[2].data) r[2].data.forEach(function (a) { const k = slotKey(a.date, a.subject, a.lesson_index); (att[k] = att[k] || []).push(a); });
  return { rows: rows, exc: exc, att: att };
}
function packWeek(w) { return { t: Date.now(), rows: w.rows, att: w.att, exc: w.exc }; }
let prefetchTimer = 0;
function schedulePrefetch() {
  clearTimeout(prefetchTimer);
  prefetchTimer = setTimeout(function () {
    const idle = window.requestIdleCallback || function (f) { return setTimeout(f, 1200); };
    idle(function () {
      const weeks = [addDays(S.monday, 7), addDays(S.monday, -7)];
      let i = 0;
      (function next() {
        if (i >= weeks.length) return;
        const m = weeks[i++];
        const wid = S.cls + '|' + ymd(m);
        if (readCache(wid)) { next(); return; }
        fetchWeek(m).then(function (w) {
          try { localStorage.setItem('hw_cache|' + wid, JSON.stringify(packWeek(w))); } catch (e) {}
        }).catch(function () {}).then(next);
      })();
    }, { timeout: 5000 });
  }, 700);
}
async function loadWeek() {
  const req = ++weekReq;
  const wid = weekId();
  const cached = readCache(wid);
  if (cached) { applyCache(cached); S.dataAt = cached.t; hideBanner(); render(); paintFresh(); }
  else { S.loading = true; hideBanner(); render(); }
  let w = null, err = null;
  paintFresh('loading');
  try { w = await fetchWeek(S.monday); } catch (e) { err = e; }
  if (req !== weekReq) return;
  if (!w) {
    paintFresh();
    if (cached) { applyCache(cached); S.dataAt = cached.t; showBanner('Нет связи с базой. Показана копия от ' + stamp(new Date(cached.t).toISOString()), 'warn'); }
    else { S.rows = {}; S.att = {}; S.scheduleExceptions = {}; showBanner(humanError(err), 'err'); }
    S.loading = false; render(); return;
  }
  S.rows = w.rows; S.att = w.att; S.scheduleExceptions = w.exc;
  S.fetchedAt = Date.now(); S.dataAt = Date.now();
  hideBanner();
  try { localStorage.setItem('hw_cache|' + wid, JSON.stringify(packWeek(w))); } catch (e) {}
  S.loading = false; render(); paintFresh();
  schedulePrefetch();
}
function paintFresh(state) {
  const s = $('freshStamp');
  if (!s) return;
  if (state === 'loading') { s.textContent = 'обновляю…'; s.className = 'fresh busy'; return; }
  if (!S.dataAt) { s.textContent = ''; s.className = 'fresh'; return; }
  const d = new Date(S.dataAt);
  s.textContent = 'обновлено ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  s.className = 'fresh';
}
(function injectFresh() {
  const wr = $('weekRange');
  if (!wr || $('freshStamp')) return;
  const s = document.createElement('span');
  s.id = 'freshStamp';
  s.className = 'fresh';
  s.title = 'Нажми, чтобы обновить';
  s.addEventListener('click', function () { loadWeek(); });
  wr.appendChild(s);
})();
function render() {
  const box = $('schedule');
  if (!box) return;
  const editable = editMode();
  const q = S.q.trim().toLowerCase();
  const todayStr = ymd(new Date());
  const tomorrowStr = nextSchoolDay();
  setText('weekRange', dmy(S.monday) + ' — ' + dmy(addDays(S.monday, 4)) + '.' + addDays(S.monday, 4).getFullYear());
  if (S.loading) { lastHtml = ''; box.innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>'; return; }
  let html = '', shownDays = 0, totalAssigned = 0, totalDone = 0;
  for (let i = 0; i < 5; i++) {
    const date = addDays(S.monday, i), ds = ymd(date);
    const visible = filterSlotsByGroup(daySlots(i + 1));
    const assigned = dayKeys(i);
    const dayDone = doneCount(assigned);
    totalAssigned += assigned.length; totalDone += dayDone;    let slots = visible;
    const dayMatch = q && (DAYS[i].toLowerCase().indexOf(q) >= 0 || ds.indexOf(q) >= 0 || dmy(date).indexOf(q) >= 0);
    if (q && !dayMatch) slots = slots.filter(function (s) {
if (s.subject.toLowerCase().indexOf(q) >= 0) return true;
const kk = slotKey(ds, s.subject, s.idx);
const rr = S.rows[kk];
if (rr && rr.content && String(rr.content).toLowerCase().indexOf(q) >= 0) return true;
return allAtt(kk).some(function (a) { return attName(a).toLowerCase().indexOf(q) >= 0; });
});    if (S.onlyTodo) slots = slots.filter(function (s) {
      const k = slotKey(ds, s.subject, s.idx);
      return hasHw(k) && !hwDone(k);
    });
    if (q && !slots.length && !dayMatch) continue;
    shownDays++;
    const isToday = ds === todayStr;
    let head = '<div class="day-head"><span class="day-name">' + DAYS[i] + '</span><span class="day-date">' + dmy(date) + '</span>';
    if (isToday) head += '<span class="badge today">сегодня</span>';
    else if (ds === tomorrowStr) head += '<span class="badge soon" title="' + esc(nextDayHint()) + '">' + esc(nextDayLabel()) + '</span>';    head += '<span class="spacer"></span><span class="badge" data-daycount="' + i + '">' + (assigned.length ? dayDone + '/' + assigned.length : '—') + '</span>';
    head += '<button class="day-menu-btn" data-act="daymenu" data-day="' + i + '" type="button" title="Действия с днём" aria-label="Действия с днём">' + svgIcon('<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>', 16) + '</button></div>';
    let body = '';
    if (!visible.length) body = '<p class="empty">Уроков нет.</p>';
    else if (!slots.length) body = '<p class="empty">Всё выполнено или ничего не найдено.</p>';
    else {
      body = '<ul class="rows">';
      slots.forEach(function (s) {
        const k = slotKey(ds, s.subject, s.idx);
        const r = S.rows[k] || null;
        const content = r && r.content != null ? String(r.content) : '';
        const files = allAtt(k);
        const badge = s.total > 1 ? '<span class="badge lesson">' + (s.idx + 1) + (GROUP_SUBJECTS.indexOf(s.subject) >= 0 ? '-я группа' : '-й урок') + '</span>' : '';
        body += '<li class="row"><div class="row-head"><span class="subj">' + esc(s.subject) + '</span>' + badge;
        if (files.length) body += '<span class="badge">' + files.length + ' файл.</span>';
        if (editable) {
          const draft = localStorage.getItem(draftKey(k));
          const val = draft != null ? draft : content;
          if (draft != null && draft !== content) body += '<span class="badge draft">черновик</span>';
          body += '</div><textarea class="ta" rows="2" maxlength="' + MAX_TEXT + '" placeholder="ДЗ…" data-key="' + esc(k) + '">' + esc(val) + '</textarea>';
          body += '<div class="row-actions"><span class="btn btn-ghost btn-sm file-label">Файлы<input type="file" multiple accept=".jpg,.jpeg,.png,.webp,.pdf,.txt"></span>' +
'<button class="btn btn-ghost btn-sm" data-act="tpl" data-key="' + esc(k) + '" type="button">Шаблоны</button>' +
'<button class="btn btn-primary btn-sm" data-act="save" data-key="' + esc(k) + '" type="button">Сохранить текст</button>' +
(draft != null && draft !== content ? '<button class="btn btn-ghost btn-sm" data-act="revert" data-key="' + esc(k) + '" type="button">Из базы</button>' : '') + '</div>';          files.forEach(function (a) {
            body += '<div class="file-chip"><a href="' + esc(a.url) + '" target="_blank" rel="noopener noreferrer">' + esc(attName(a)) + '</a>' +
              '<button class="del-btn" data-act="delatt" data-key="' + esc(k) + '" data-att="' + esc(a.id || '') + '" data-legacy="' + (a.legacy ? '1' : '0') + '" type="button">×</button></div>';
          });
        } else {
          body += '</div>';
          const isDone = hwDone(k);
          if (content.trim()) body += '<button class="hw-text' + (isDone ? ' done' : '') + '" data-act="done" data-key="' + esc(k) + '" type="button">' + esc(content) + '</button>';
          else if (files.length) body += '<button class="hw-text' + (isDone ? ' done' : '') + '" data-act="done" data-key="' + esc(k) + '" type="button">Отметить выполненным</button>';
          else body += '<span class="empty">' + (r && content === '' ? 'Ничего не задано' : 'Пока неизвестно') + '</span>';
          files.forEach(function (a) {
            if (isImg(a.url)) body += '<img class="thumb" src="' + esc(a.thumb_url || a.url) + '" data-full="' + esc(a.url) + '" alt="ДЗ" loading="lazy"><a class="file-btn" href="' + esc(a.url) + '" target="_blank" rel="noopener noreferrer">Открыть ' + esc(attName(a)) + '</a>';
            else body += '<a class="file-btn" href="' + esc(a.url) + '" target="_blank" rel="noopener noreferrer">Скачать ' + esc(attName(a)) + '</a>';
          });
          if (r && r.author_name && !S.hideAuthors) body += '<div class="meta">Добавил(а): ' + esc(r.author_name) + (r.updated_at ? ' · ' + stamp(r.updated_at) : '') + '</div>';        }
        body += '</li>';
      });
      body += '</ul>';
    }
    const pct = assigned.length ? Math.round(dayDone / assigned.length * 100) : 0;
    html += '<section class="day' + (isToday ? ' today' : (ds === tomorrowStr ? ' soon' : '')) + '">' + head +
(assigned.length && !editable ? '<div class="progress"><i style="width:' + pct + '%"></i></div>' : '') + body + '</section>';
  }
  const out = html || '<p class="empty">Ничего не найдено.</p>';
const stampKey = S.cls + '|' + ymd(S.monday);
if (out !== lastHtml) {
  const fresh = stampKey !== lastStamp;
  box.classList.toggle('noanim', !fresh);
  box.innerHTML = out;
  lastHtml = out; lastStamp = stampKey;
  const days = box.querySelectorAll('.day');
  for (let n = 0; n < days.length; n++) days[n].style.setProperty('--d', (fresh ? n * 60 : 0) + 'ms');
  autogrowBatch(box.querySelectorAll('.ta'));
}  
  setText('stats', S.cls + ' · ' + shownDays + ' дн. · задано ' + totalAssigned + ' · отмечено ' + totalDone + '/' + totalAssigned + (editable ? ' · редактирование' : ' · чтение'));
  }
async function removeStorage(url) {
  const p = pathFromUrl(url);
  if (!p) return;
  try { await db.storage.from(BUCKET).remove([p]); } catch (e) {}
}

async function saveRow(key, rowEl) {
  if (!canEdit()) { toast('Нет прав', 'danger'); return; }
  const p = keyParts(key);
  const ta = rowEl.querySelector('textarea');
  const btn = rowEl.querySelector('[data-act="save"]');
  const content = ta.value.replace(/\s+$/, '');
  if (content.length > MAX_TEXT) { toast('Текст длиннее ' + MAX_TEXT, 'danger'); return; }
  const prev = S.rows[key];
  btn.disabled = true; btn.textContent = '…';
  try {
    const payload = { class_name: S.cls, date: p.date, subject: p.subject, lesson_index: p.idx, content: content };
    if (prev && prev.media_url) { payload.media_url = prev.media_url; payload.media_hash = prev.media_hash; }
    const res = await db.from('homework').upsert(payload, { onConflict: 'class_name,date,subject,lesson_index' })
      .select('date,subject,lesson_index,content,media_url,media_hash,author_name,updated_at').single();
    if (res.error) throw res.error;
    S.rows[key] = res.data;
    localStorage.removeItem(draftKey(key));
    btn.textContent = 'Готово';
    toast('Текст сохранён', 'success');
    await logHw('hw_save', p.subject, p.date, p.idx, content.slice(0, 120) || '(пусто)');
    setTimeout(render, 450);
  } catch (e) {
    toast(humanError(e), 'danger');
    btn.disabled = false; btn.textContent = 'Сохранить текст';
  }
}

async function deleteFile(key) {
  const r = S.rows[key];
  if (!r || !r.media_url) return;
  if (!await askConfirm('Удалить прикреплённый файл? Текст ДЗ останется.')) return;
  const p = keyParts(key), url = r.media_url;
  const res = await db.from('homework').update({ media_url: null, media_hash: null })
    .eq('class_name', S.cls).eq('date', p.date).eq('subject', p.subject).eq('lesson_index', p.idx);
  if (res.error) { toast(humanError(res.error), 'danger'); return; }
  await removeStorage(url);
  r.media_url = null; r.media_hash = null;
  render(); toast('Файл удалён', 'success');
  await logHw('hw_file_delete', p.subject, p.date, p.idx, 'Одиночный файл');
}

async function uploadAttachments(key, files) {
  if (!canEdit()) { toast('Нет прав', 'danger'); return; }
  const MAX_BATCH = 10;
  let batch = files;
  if (files.length > MAX_BATCH) {
    batch = files.slice(0, MAX_BATCH);
    toast('За раз не больше ' + MAX_BATCH + ' файлов — остальные выбери повторно', 'warn');
  }
  const p = keyParts(key);
  const st = uploadStatus();
  let ok = 0, saved = 0;
  for (let i = 0; i < batch.length; i++) {
    if (st.cancelled) break;
    const raw = batch[i];
    const label = (i + 1) + '/' + batch.length;
    const rawExt = String(raw.name.split('.').pop() || '').toLowerCase();
    if (!EXT_MIME[rawExt]) { toast('Пропущен ' + raw.name + ': формат', 'warn'); continue; }
    if (!IMG_EXT[rawExt] && raw.size > MAX_FILE) { toast('Пропущен ' + raw.name + ': больше 10 МБ', 'warn'); continue; }
    if (IMG_EXT[rawExt] && raw.size > IMG_RAW_LIMIT) { toast('Пропущен ' + raw.name + ': больше 20 МБ', 'warn'); continue; }
    st.set('Сжимаю ' + label + ' · ' + raw.name.slice(0, 20));
    const f = await compressImage(raw);
    saved += Math.max(0, raw.size - f.size);
    if (f.size > MAX_FILE) { toast('Пропущен ' + raw.name + ': даже после сжатия больше 10 МБ', 'warn'); continue; }
    if (st.cancelled) break;
    const ext = String(f.name.split('.').pop() || '').toLowerCase();
    const thumb = await makeThumb(f);
    st.set('Проверяю ' + label);
    const hash = await sha256(f);
    if (hash && attOf(key).some(function (a) { return a.hash === hash; })) { toast('Уже прикреплён: ' + raw.name, 'warn'); continue; }
    if (st.cancelled) break;
    st.set('Загружаю ' + label + ' · ' + Math.round(f.size / 1024) + ' КБ');
    const stem = CLASS_CODE[S.cls] + '/' + p.date + '_' + p.idx + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const path = stem + '.' + ext;
    let thumbUrl = null;
    if (thumb) {
      const tp = stem + '_t.webp';
      const tu = await db.storage.from(BUCKET).upload(tp, thumb, { contentType: 'image/webp', cacheControl: '3600', upsert: false });
      if (!tu.error) thumbUrl = PUBLIC_PREFIX + tp.split('/').map(encodeURIComponent).join('/');
    }
    const up = await db.storage.from(BUCKET).upload(path, f, { contentType: EXT_MIME[ext], cacheControl: '3600', upsert: false });
    if (up.error) {
      if (thumbUrl) await removeStorage(thumbUrl);
      toast('Хранилище: ' + (up.error.message || humanError(up.error)), 'danger');
      continue;
    }
    const url = PUBLIC_PREFIX + path.split('/').map(encodeURIComponent).join('/');
    const ins = await db.from('homework_attachments').insert({
      class_name: S.cls, date: p.date, subject: p.subject, lesson_index: p.idx,
      url: url, thumb_url: thumbUrl, hash: hash, file_name: raw.name.slice(0, 120), created_by: S.user ? S.user.id : null
    }).select('id,date,subject,lesson_index,url,thumb_url,hash,file_name').single();
    if (ins.error) {
      await removeStorage(url);
      if (thumbUrl) await removeStorage(thumbUrl);
      toast('Вложение: ' + (ins.error.message || humanError(ins.error)), 'danger');
      continue;
    }
    if (!S.att[key]) S.att[key] = [];
    S.att[key].push(ins.data);
    ok++;
  }
  st.done();
  render();
  if (ok) {
    toast('Прикреплено: ' + ok + (saved > 102400 ? ' · сэкономлено ' + (saved / 1048576).toFixed(1) + ' МБ' : ''), 'success');
    await logHw('hw_save', p.subject, p.date, p.idx, 'Файлов добавлено: ' + ok);
  } else if (st.cancelled) {
    toast('Загрузка отменена', 'warn');
  }
}

function undoToast(msg, onUndo, ms, onExpire) {
  const box = $('toasts');
  if (!box) { onExpire(); return; }
  const t = document.createElement('div');
  t.className = 'toast warn undo-toast';
  const span = document.createElement('span');
  span.textContent = msg;
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'undo-btn'; btn.textContent = 'Вернуть';
  t.appendChild(span); t.appendChild(btn);
  box.appendChild(t);
  let done = false;
  function finish(undone) {
    if (done) return;
    done = true;
    clearTimeout(timer);
    t.classList.add('out');
    setTimeout(function () { t.remove(); }, 320);
    if (undone) onUndo(); else onExpire();
  }
  const timer = setTimeout(function () { finish(false); }, ms);
  btn.addEventListener('click', function () { finish(true); });
}

async function deleteAttachment(key, id, legacy) {
  if (legacy) { await deleteFile(key); return; }
  const list = attOf(key);
  let at = -1;
  for (let i = 0; i < list.length; i++) if (list[i].id === id) { at = i; break; }
  if (at < 0) return;
  const a = list[at];
  S.att[key] = list.filter(function (x) { return x.id !== id; });
  render();
  let undone = false;
  undoToast('Удалён: ' + attName(a), function () {
    undone = true;
    const cur = attOf(key).slice();
    cur.splice(Math.min(at, cur.length), 0, a);
    S.att[key] = cur;
    render();
    toast('Файл возвращён', 'success');
  }, 6000, async function () {
    if (undone) return;
    const del = await db.from('homework_attachments').delete().eq('id', id);
    if (del.error) {
      const cur = attOf(key).slice();
      cur.splice(Math.min(at, cur.length), 0, a);
      S.att[key] = cur; render();
      toast(humanError(del.error), 'danger');
      return;
    }
    await removeStorage(a.url);
if (a.thumb_url) await removeStorage(a.thumb_url);
    const pp = keyParts(key);
    await logHw('hw_file_delete', pp.subject, pp.date, pp.idx, attName(a));
  });
}
function dayText(i) {
  const date = addDays(S.monday, i), ds = ymd(date);
  let t = DAYS[i] + ', ' + dmyFull(date) + '\n';
  filterSlotsByGroup(daySlots(i + 1)).forEach(function (s) {
    const k = slotKey(ds, s.subject, s.idx);
    const r = S.rows[k];
    const files = allAtt(k);
    const text = (r && r.content && r.content.trim()) ? r.content.trim() : '';
    t += '• ' + s.subject + (s.total > 1 ? ' (' + (s.idx + 1) + (GROUP_SUBJECTS.indexOf(s.subject) >= 0 ? '-я группа' : '-й урок') + ')' : '') + ': ' + (text || (files.length ? '' : '—')) + '\n';
    files.forEach(function (a) { t += '    файл: ' + attName(a) + ' — ' + a.url + '\n'; });
  });
  return t;
}
async function copyDay(i) {
  const text = dayText(i);
  try { await navigator.clipboard.writeText(text); toast('День скопирован', 'success'); }
  catch (e) {
    const t = document.createElement('textarea');
    t.value = text; document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); toast('День скопирован', 'success'); } catch (e2) { toast('Не удалось скопировать', 'danger'); }
    t.remove();
  }
}
let draftTimer = null;
on('schedule', 'click', function (e) {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act, key = el.dataset.key;
  if (act === 'save') saveRow(key, el.closest('.row'));
  else if (act === 'delatt') deleteAttachment(key, el.dataset.att || null, el.dataset.legacy === '1');
  else if (act === 'delfile') deleteFile(key);
  else if (act === 'done') toggleDone(key, el);
  else if (act === 'tpl') { const ta = el.closest('.row').querySelector('textarea'); if (ta) openTplMenu(el, ta); }
  else if (act === 'revert') {
    localStorage.removeItem(draftKey(key));
    render(); toast('Черновик сброшен', 'warn');
  } else if (act === 'copyday') copyDay(parseInt(el.dataset.day, 10));
else if (act === 'shareday') shareDay(parseInt(el.dataset.day, 10));
});
on('schedule', 'input', function (e) {
  if (!e.target.matches('textarea')) return;
  const t = e.target;
  autogrow(t);
  clearTimeout(draftTimer);
  draftTimer = setTimeout(function () { localStorage.setItem(draftKey(t.dataset.key), t.value); }, 300);
});
on('schedule', 'change', async function (e) {
  if (!e.target.matches('input[type=file]')) return;
  const row = e.target.closest('.row');
  const sb = row && row.querySelector('[data-act="save"]');
  if (!sb) return;
  const files = Array.prototype.slice.call(e.target.files || []);
  e.target.value = '';
  if (files.length) await uploadAttachments(sb.dataset.key, files);
});
on('schedule', 'keydown', function (e) {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.matches('textarea')) {
    const row = e.target.closest('.row');
    const sb = row.querySelector('[data-act="save"]');
    if (sb) saveRow(sb.dataset.key, row);
  }
});

async function refreshUser(session) {
  if (!session) { S.user = null; paintAuth(); return; }
  const res = await db.from('profiles')
    .select('role,class_name,display_name,email,english_group,informatics_group')
    .eq('id', session.user.id).maybeSingle();
  const d = res.data;
  S.user = {
    id: session.user.id, email: session.user.email,
    role: (d && d.role) || 'user',
    class_name: (d && d.class_name) || null,
    display_name: (d && d.display_name) || session.user.email.split('@')[0]
  };
  if (d && d.english_group) S.englishGroup = String(d.english_group);
  if (d && d.informatics_group) S.informaticsGroup = String(d.informatics_group);
  updateSettingsUI(); saveSettingsToStorage(); paintAuth();
}
on('authBtn', 'click', async function () {
  if (S.user) { await db.auth.signOut(); S.user = null; paintAuth(); render(); toast('Вышел', 'warn'); }
  else openModal('loginModal');
});
async function doLogin() {
  const btn = $('loginSubmit'), err = $('loginError');
  if (err) err.className = 'err hidden';
  if (btn) { btn.disabled = true; btn.textContent = 'Вход…'; }
  const em = $('loginEmail'), pw = $('loginPassword');
  const res = await db.auth.signInWithPassword({
    email: em ? em.value.trim() : '', password: pw ? pw.value : ''
  });
  if (btn) { btn.disabled = false; btn.textContent = 'Войти'; }
  if (res.error) {
    if (err) { err.textContent = humanError(res.error); err.className = 'err'; }
    else toast(humanError(res.error), 'danger');
    return;
  }
  if (pw) pw.value = '';
  closeModal('loginModal');
  await refreshUser(res.data.session);
  render(); loadWeek();
  toast('Привет, ' + S.user.display_name, 'success');
}
on('loginSubmit', 'click', doLogin);
['loginEmail','loginPassword'].forEach(function (id) {
  on(id, 'keydown', function (e) { if (e.key === 'Enter') doLogin(); });
});

let searchTimer = null;
on('searchInput', 'input', function (e) {
  const v = e.target.value;
  const c = $('searchClear'); if (c) c.classList.toggle('hidden', !v);
  clearTimeout(searchTimer);
  searchTimer = setTimeout(function () { S.q = v; render(); }, 220);
});
on('searchClear', 'click', function () {
  const i = $('searchInput'); if (i) i.value = '';
  S.q = ''; this.classList.add('hidden'); render();
});
on('prevWeek', 'click', function () { S.monday = addDays(S.monday, -7); loadWeek(); });
on('nextWeek', 'click', function () { S.monday = addDays(S.monday, 7); loadWeek(); });
on('todayBtn', 'click', function () { S.monday = currentMonday(); loadWeek(); });
on('refreshBtn', 'click', function () { loadWeek(); toast('Обновляю…', 'warn'); });
on('onlyTodoBtn', 'click', function () {
  S.onlyTodo = !S.onlyTodo;
  render();
});
on('classSelect', 'change', function (e) {
  S.cls = e.target.value;
  localStorage.setItem('hw_class', S.cls);
  render(); loadWeek();
});
window.addEventListener('focus', function () {
  if (document.hidden) return;
  const busy = ['scheduleEditModal','changesLogModal','exportModal','loginModal','confirmModal'].some(function (id) {
    const m = $(id); return m && !m.classList.contains('hidden');
  });
  if (busy) return;
  if (Date.now() - S.fetchedAt > 60000) loadWeek();
});
on('exportBtn', 'click', function () {
  const t = ymd(new Date());
  const fri = ymd(addDays(S.monday, 4));
  const s = $('exportStart'), e = $('exportEnd');
  if (s) s.value = ymd(S.monday);
  if (e) e.value = t > fri ? fri : t;
  setText('exportClass', S.cls);
  openModal('exportModal');
});
async function fetchRange(from, to, mode) {
  let all = [], start = 0; const page = 500;
  for (;;) {
    let q = db.from('homework')
      .select('date,subject,lesson_index,content,media_url,author_name,updated_at')
      .eq('class_name', S.cls).order('date', { ascending: true }).order('subject', { ascending: true })
      .range(start, start + page - 1);
    if (mode === 'date') q = q.gte('date', from).lte('date', to);
    else q = q.gte('updated_at', new Date(from + 'T00:00:00').toISOString())
              .lte('updated_at', new Date(to + 'T23:59:59.999').toISOString());
    const res = await q;
    if (res.error) throw res.error;
    all = all.concat(res.data || []);
    if (!res.data || res.data.length < page || start > 100000) break;
    start += page;
  }
  return all;
}
async function fetchAttRange(from, to) {
  const res = await db.from('homework_attachments')
    .select('date,subject,lesson_index,url,file_name')
    .eq('class_name', S.cls).gte('date', from).lte('date', to)
    .order('created_at', { ascending: true }).limit(5000);
  if (res.error) throw res.error;
  const map = {};
  (res.data || []).forEach(function (a) {
    const k = slotKey(a.date, a.subject, a.lesson_index);
    if (!map[k]) map[k] = [];
    map[k].push(a);
  });
  return map;
}
on('exportSubmit', 'click', async function () {
  const from = $('exportStart').value, to = $('exportEnd').value;
  const mode = $('exportMode') ? $('exportMode').value : 'date';
  const btn = $('exportSubmit');
  if (!from || !to) { toast('Выбери обе даты', 'danger'); return; }
  if (from > to) { toast('Дата «С» позже даты «По»', 'danger'); return; }
  btn.disabled = true; btn.textContent = 'Готовлю…';
  try {
    const rows = await fetchRange(from, to, mode);
    const attMap = await fetchAttRange(from, to);
    const seen = {};
    const items = rows.map(function (r) {
      seen[slotKey(r.date, r.subject, r.lesson_index)] = 1;
      return { date: r.date, subject: r.subject, idx: r.lesson_index, content: r.content, media_url: r.media_url, author_name: r.author_name, updated_at: r.updated_at };
    });
    Object.keys(attMap).forEach(function (k) {
      if (seen[k]) return;
      const p = keyParts(k);
      items.push({ date: p.date, subject: p.subject, idx: p.idx, content: '', media_url: null, author_name: null, updated_at: null });
    });
    items.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      if (a.subject !== b.subject) return a.subject < b.subject ? -1 : 1;
      return a.idx - b.idx;
    });
    let text = 'Домашнее задание · ' + S.cls + '\nПериод: ' + dmyFull(parseYmd(from)) + ' — ' + dmyFull(parseYmd(to)) +
      '\nОтбор: ' + (mode === 'date' ? 'день, на который задано' : 'дата добавления/изменения') + '\n';
    let cur = '', count = 0;
    items.forEach(function (r) {
      const k = slotKey(r.date, r.subject, r.idx);
      const files = attMap[k] || [];
      const legacy = safeUrl(r.media_url);
      const body = (r.content && r.content.trim()) ? r.content.trim() : '';
      if (!body && !files.length && !legacy) return;
      if (r.date !== cur) {
        cur = r.date;
        const d = parseYmd(cur);
        text += '\n=== ' + dmyFull(d) + ', ' + DAYS[(d.getDay() + 6) % 7] + ' ===\n';
      }
      count++;
      text += '\n' + r.subject + (r.idx ? ' (' + (r.idx + 1) + '-я группа)' : '') + ':\n';
      if (body) text += body + '\n';
      if (legacy) text += 'Файл: ' + legacy + '\n';
      files.forEach(function (a) { text += 'Файл: ' + (a.file_name ? a.file_name + ' — ' : '') + a.url + '\n'; });
      if (r.author_name) text += '— ' + r.author_name + (r.updated_at ? ', ' + stamp(r.updated_at) : '') + '\n';
    });
    if (!count) text += '\nЗа этот период записей нет.\n';
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'HW_' + CLASS_CODE[S.cls] + '_' + from + '_' + to + '.txt';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    closeModal('exportModal');
    toast('Скачано предметов: ' + count, 'success');
  } catch (e) { toast(humanError(e), 'danger'); }
  btn.disabled = false; btn.textContent = 'Скачать .txt';
});
const ED = { week: null, days: {}, cancelled: {}, restored: {}, dirty: false };
function edKey(day, pos) { return day + '|' + pos; }
on('scheduleEditBtn', 'click', function () {
  if (!canEdit()) { toast('Нет прав на редактирование расписания', 'danger'); return; }
  ED.week = ymd(S.monday);
  ED.days = {}; ED.cancelled = {}; ED.restored = {}; ED.dirty = false;
  for (let d = 1; d <= 5; d++) {
    ED.days[d] = editorList(d);
    excFor(d).forEach(function (e) {
      if (e.action === 'cancel') ED.cancelled[edKey(d, e.original_position)] = e.original_subject;
    });
  }
  renderEditor();
  openModal('scheduleEditModal');
});
function renderEditor() {
  const box = $('scheduleEditDays');
  if (!box) return;
  box.innerHTML = '';
  for (let d = 1; d <= 5; d++) {
    const day = document.createElement('div');
    day.className = 'schedule-day-edit';
    const t = document.createElement('div');
    t.className = 'schedule-day-title';
    t.textContent = DAYS[d - 1] + ' · ' + dmy(addDays(S.monday, d - 1));
    day.appendChild(t);
    const list = document.createElement('div');
    list.className = 'schedule-items-list';
    list.dataset.day = d;
    ED.days[d].forEach(function (it) { list.appendChild(makeEditItem(d, it)); });
    day.appendChild(list);
    box.appendChild(day);
  }
}
function edBadge(day, it) {
  const ds = ymd(addDays(S.monday, day - 1));
  let txt = 0, files = 0;
  (it.idxs || [0]).forEach(function (ix) {
    const k = slotKey(ds, it.subject, ix);
    const r = S.rows[k];
    if (r && r.content && r.content.trim()) txt++;
    files += allAtt(k).length;
  });
  if (!txt && !files) return '';
  return (txt ? txt + ' текст' : '') + (txt && files ? ' · ' : '') + (files ? files + ' файл' : '');
}
function makeEditItem(day, it) {
  const el = document.createElement('div');
  el.className = 'schedule-item';
  el.dataset.day = day; el.dataset.pos = it.pos; el.dataset.subject = it.subject;
  const off = !!ED.cancelled[edKey(day, it.pos)];
  if (off) el.classList.add('cancelled');
  const h = document.createElement('span'); h.className = 'drag-handle'; h.textContent = '⋮⋮';
  const n = document.createElement('span'); n.className = 'subj-name'; n.textContent = it.subject + (it.grp ? ' · ' + it.grp + '-я гр' : '');
  const hb = edBadge(day, it);
  const g = document.createElement('span'); g.className = 'edit-hw'; g.textContent = hb;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'cancel-btn';
  b.textContent = off ? '↺' : '×';
  b.title = off ? 'Вернуть урок' : 'Отменить урок';
  b.addEventListener('click', function (e) { e.stopPropagation(); toggleLesson(day, it, el, b); });
  h.addEventListener('pointerdown', function (e) { startDrag(e, el); });
  el.appendChild(h); el.appendChild(n);
  if (hb) el.appendChild(g);
  el.appendChild(b);
  return el;
}
async function toggleLesson(day, it, el, btn) {
  const key = edKey(day, it.pos);
  if (ED.cancelled[key]) {
    delete ED.cancelled[key];
    ED.restored[key] = it.subject;
    el.classList.remove('cancelled');
    btn.textContent = '×'; btn.title = 'Отменить урок';
    return;
  }
  const gtxt = it.grp ? ' (' + it.grp + '-я группа)' : '';
  const ok = await askConfirm('Отменить «' + it.subject + '»' + gtxt + ' (' + DAYS[day - 1] + ')? ДЗ и все файлы переедут на следующий такой же урок — возможно, на следующей неделе. Если там уже есть ДЗ, тексты объединятся.');
  if (!ok) return;
  ED.cancelled[key] = it.subject;
  delete ED.restored[key];
  el.classList.add('cancelled');
  btn.textContent = '↺'; btn.title = 'Вернуть урок';
}
let drag = null;
function startDrag(e, el) {
  if (e.button != null && e.button !== 0) return;
  e.preventDefault();
  drag = { el: el, parent: el.parentNode };
  el.classList.add('dragging');
  try { e.target.setPointerCapture(e.pointerId); } catch (err) {}
  document.addEventListener('pointermove', onDragMove, { passive: false });
  document.addEventListener('pointerup', endDrag);
  document.addEventListener('pointercancel', endDrag);
}
function onDragMove(e) {
  if (!drag) return;
  e.preventDefault();
  const under = document.elementFromPoint(e.clientX, e.clientY);
  if (!under || !under.closest) return;
  const target = under.closest('.schedule-item');
  if (target && target !== drag.el && target.parentNode === drag.parent) {
    const r = target.getBoundingClientRect();
    const after = (e.clientY - r.top) > r.height / 2;
    drag.parent.insertBefore(drag.el, after ? target.nextSibling : target);
  }
  const card = drag.parent.closest('.modal-card');
  if (card) {
    const cr = card.getBoundingClientRect();
    if (e.clientY < cr.top + 48) card.scrollTop -= 14;
    else if (e.clientY > cr.bottom - 48) card.scrollTop += 14;
  }
}
function endDrag() {
  if (!drag) return;
  drag.el.classList.remove('dragging');
  const day = parseInt(drag.parent.dataset.day, 10);
  const byPos = {};
  baseList(day).forEach(function (b) { byPos[b.pos] = b; });
  ED.days[day] = Array.prototype.map.call(drag.parent.querySelectorAll('.schedule-item'), function (n) {
    return byPos[parseInt(n.dataset.pos, 10)];
  }).filter(Boolean);
  ED.dirty = true;
  drag = null;
  document.removeEventListener('pointermove', onDragMove);
  document.removeEventListener('pointerup', endDrag);
  document.removeEventListener('pointercancel', endDrag);
}
async function findTarget(subject, day, pos, idx) {
  const isGroup = GROUP_SUBJECTS.indexOf(subject) >= 0;
  const match = function (s) {
    if (s.subject !== subject) return false;
    return isGroup ? s.idx === idx : true;
  };
  const before = buildSlots(ED.days[day], function (x) {
    return !!ED.cancelled[edKey(day, x.pos)] && x.pos !== pos;
  });
  let start = 0;
  for (let i = 0; i < before.length; i++) {
    if (before[i].pos === pos && before[i].idx === idx) { start = i + 1; break; }
  }
  for (let i = start; i < before.length; i++) {
    if (match(before[i])) return { date: ymd(addDays(S.monday, day - 1)), idx: before[i].idx };
  }
  for (let d = day + 1; d <= 5; d++) {
    const sl = buildSlots(ED.days[d], function (x) { return !!ED.cancelled[edKey(d, x.pos)]; });
    for (let i = 0; i < sl.length; i++) {
      if (match(sl[i])) return { date: ymd(addDays(S.monday, d - 1)), idx: sl[i].idx };
    }
  }
  const nextMonday = addDays(S.monday, 7);
  const ex = await db.from('schedule_exceptions')
    .select('day_of_week,original_subject,original_position,action,new_position')
    .eq('class_name', S.cls).eq('week_start', ymd(nextMonday));
  const rows = (!ex.error && ex.data) ? ex.data : [];
  const cmap = {}, mmap = {};
  rows.forEach(function (r) {
    if (r.action === 'cancel') cmap[r.day_of_week + '|' + r.original_position] = 1;
    if (r.action === 'move') mmap[r.day_of_week + '|' + r.original_subject + '|' + r.original_position] = r.new_position;
  });
  for (let d = 1; d <= 5; d++) {
    let items = baseList(d).filter(function (it) { return !cmap[d + '|' + it.pos]; });
    if (Object.keys(mmap).length) {
      items = items.slice().sort(function (a, b) {
        const ka = mmap[d + '|' + a.subject + '|' + a.pos];
        const kb = mmap[d + '|' + b.subject + '|' + b.pos];
        const va = ka == null ? a.pos : ka, vb = kb == null ? b.pos : kb;
        return (va - vb) || (a.pos - b.pos);
      });
    }
    const sl = buildSlots(items, function () { return false; });
    for (let i = 0; i < sl.length; i++) {
      if (match(sl[i])) return { date: ymd(addDays(nextMonday, d - 1)), idx: sl[i].idx };
    }
  }
  return null;
      }
function deleteHwRow(date, subject, idx) {
  return db.from('homework').delete()
    .eq('class_name', S.cls).eq('date', date).eq('subject', subject).eq('lesson_index', idx);
}

async function moveHomework(subject, day, pos, idx, target) {
  const from = ymd(addDays(S.monday, day - 1));
  const sel = await db.from('homework').select('content,media_url,media_hash')
    .eq('class_name', S.cls).eq('date', from).eq('subject', subject).eq('lesson_index', idx).maybeSingle();
  if (sel.error) throw sel.error;
  const src = sel.data;
  const attRes = await db.from('homework_attachments').select('id')
    .eq('class_name', S.cls).eq('date', from).eq('subject', subject).eq('lesson_index', idx);
  if (attRes.error) throw attRes.error;
  const atts = attRes.data || [];
  const hasSrc = !!((src && src.content && src.content.trim()) || (src && src.media_url) || atts.length);
  if (!hasSrc) {
    if (src) await deleteHwRow(from, subject, idx);
    return false;
  }
  const dst = await db.from('homework').select('content,media_url,media_hash')
    .eq('class_name', S.cls).eq('date', target.date).eq('subject', subject).eq('lesson_index', target.idx).maybeSingle();
  if (dst.error) throw dst.error;
  const prev = dst.data;
  let content = (src && src.content) || '';
  if (prev && prev.content && prev.content.trim() && content.trim()) {
    content = prev.content.replace(/\s+$/, '') + '\n— перенесено с ' + dmy(parseYmd(from)) + ' —\n' + content;
  } else if (prev && prev.content && !content.trim()) {
    content = prev.content;
  }
  const up = await db.from('homework').upsert({
    class_name: S.cls, date: target.date, subject: subject, lesson_index: target.idx,
    content: content.slice(0, MAX_TEXT),
    media_url: (src && src.media_url) || (prev && prev.media_url) || null,
    media_hash: (src && src.media_hash) || (prev && prev.media_hash) || null
  }, { onConflict: 'class_name,date,subject,lesson_index' });
  if (up.error) throw up.error;
  const moved = [];
  try {
    for (let i = 0; i < atts.length; i++) {
      const mv = await db.from('homework_attachments')
        .update({ date: target.date, lesson_index: target.idx }).eq('id', atts[i].id);
      if (mv.error) {
        if (/23505|duplicate key/i.test(mv.error.message || '')) {
          const rm = await db.from('homework_attachments').delete().eq('id', atts[i].id);
          if (rm.error) throw rm.error;
          continue;
        }
        throw mv.error;
      }
      moved.push(atts[i].id);
    }
  } catch (e) {
    for (let i = 0; i < moved.length; i++) {
      await db.from('homework_attachments').update({ date: from, lesson_index: idx }).eq('id', moved[i]);
    }
    if (prev) {
      await db.from('homework').upsert({
        class_name: S.cls, date: target.date, subject: subject, lesson_index: target.idx,
        content: prev.content, media_url: prev.media_url, media_hash: prev.media_hash
      }, { onConflict: 'class_name,date,subject,lesson_index' });
    } else {
      await deleteHwRow(target.date, subject, target.idx);
    }
    throw e;
  }
  await deleteHwRow(from, subject, idx);
  return true;
  }

async function logChange(type, subject, day, pos, newPos, affected, details, hwDate) {
  if (!S.user) return;
  const base = {
    class_name: S.cls,
    action_type: type,
    subject: String(subject || '').slice(0, 120),
    week_start: hwDate ? ymd(mondayOf(parseYmd(hwDate))) : (ED.week || ymd(S.monday)),
    day_of_week: hwDate ? ((parseYmd(hwDate).getDay() + 6) % 7) + 1 : (day || 1),
    old_position: pos == null ? null : pos,
    new_position: newPos == null ? null : newPos,
    affected_homework: !!affected,
    changed_by: S.user.id
  };
  const full = Object.assign({}, base, {
    details: details ? String(details).slice(0, 300) : null,
    hw_date: hwDate || null
  });
  let res = await db.from('schedule_changes_log').insert(full);
  if (res.error) res = await db.from('schedule_changes_log').insert(base);
  if (res.error) {
    console.warn('journal', res.error);
    toast('Журнал: ' + (res.error.message || 'запись не сохранена'), 'warn');
  }
}

async function logHw(type, subject, dateStr, idx, details) {
  const d = ((parseYmd(dateStr).getDay() + 6) % 7) + 1;
  await logChange(type, subject, d, idx, null, false, details, dateStr);
  }
on('scheduleEditSave', 'click', async function () {
if (confirmResolve) { toast('Сначала подтверди отмену урока в окне сверху', 'warn'); return; }
const btn = this;
  btn.disabled = true; btn.textContent = 'Сохраняю…';
  let nCancel = 0, nRestore = 0, nMove = 0, nStuck = 0;
  try {
    for (const key in ED.cancelled) {
      const p = key.split('|'), day = +p[0], pos = +p[1], subject = ED.cancelled[key];
      const already = excFor(day).some(function (e) {
        return e.action === 'cancel' && e.original_position === pos && e.original_subject === subject;
      });
      if (already) continue;
      const ins = await db.from('schedule_exceptions').insert({
        class_name: S.cls, week_start: ED.week, day_of_week: day,
        original_subject: subject, original_position: pos, action: 'cancel', created_by: S.user.id
      });
      if (ins.error) throw ins.error;
      const eit = ED.days[day].filter(function (x) { return x.pos === pos; })[0];
      const idxs = (eit && eit.idxs && eit.idxs.length) ? eit.idxs : [0];
      let moved = false;
for (let i = 0; i < idxs.length; i++) {
const from = ymd(addDays(S.monday, day - 1));
const has = hasHw(slotKey(from, subject, idxs[i]));
const t = await findTarget(subject, day, pos, idxs[i]);
if (t && await moveHomework(subject, day, pos, idxs[i], t)) { moved = true; nMove++; }
else if (has && !t) { nStuck++; }
}
      await logChange('cancel', subject, day, pos, null, moved, null);
      nCancel++;
    }
    for (const key in ED.restored) {
      const p = key.split('|'), day = +p[0], pos = +p[1], subject = ED.restored[key];
      const del = await db.from('schedule_exceptions').delete()
        .eq('class_name', S.cls).eq('week_start', ED.week).eq('day_of_week', day)
        .eq('original_subject', subject).eq('original_position', pos).eq('action', 'cancel');
      if (del.error) throw del.error;
      await logChange('restore', subject, day, pos, null, false, null);
      nRestore++;
    }
    if (ED.dirty) {
      for (let d = 1; d <= 5; d++) {
        const rm = await db.from('schedule_exceptions').delete()
          .eq('class_name', S.cls).eq('week_start', ED.week).eq('day_of_week', d).eq('action', 'move');
        if (rm.error) throw rm.error;
        const rows = [];
        ED.days[d].forEach(function (it) {
          if (ED.cancelled[edKey(d, it.pos)]) return;
          rows.push({
            class_name: S.cls, week_start: ED.week, day_of_week: d,
            original_subject: it.subject, original_position: it.pos,
            action: 'move', new_position: rows.length, created_by: S.user.id
          });
        });
        if (rows.length) {
          const ins = await db.from('schedule_exceptions').insert(rows);
          if (ins.error) throw ins.error;
        }
      }
      await logChange('move', 'Порядок уроков', 1, null, null, false, 'Изменён порядок предметов');
    }
    closeModal('scheduleEditModal');
    await loadWeek();
    if (!nCancel && !nRestore && !ED.dirty) toast('Нечего сохранять: нажми × у урока и подтверди', 'warn');
else toast('Отменено: ' + nCancel + ' · возвращено: ' + nRestore + ' · ДЗ перенесено: ' + nMove, 'success');
if (nStuck) toast('Внимание: ' + nStuck + ' ДЗ остались на отменённом уроке — следующего такого предмета нет. Верни урок через ↺ или перенеси текст вручную.', 'warn');  } catch (e) {
  const raw = (e && (e.message || e.error_description)) || String(e);
  toast('Сбой: ' + raw, 'danger');
  console.error('scheduleEditSave', e);
}
btn.disabled = false; btn.textContent = 'Сохранить';
});

const journalNames = {};
async function journalName(id) {
  if (!id) return 'Участник';
  if (journalNames[id]) return journalNames[id];
  let name = null;
  try {
    const r = await db.rpc('get_user_name', { user_id: id });
    if (!r.error && r.data) name = r.data;
  } catch (e) {}
  if (!name && S.user && S.user.id === id) name = S.user.display_name;
  journalNames[id] = name || 'Участник';
  return journalNames[id];
}

const JL = { limit: 80, type: '' };
function journalFilterUI() {
  const modal = $('changesLogModal');
  const card = modal && modal.querySelector('.modal-card');
  if (!card || $('journalType')) return;
  const bar = document.createElement('div');
  bar.className = 'journal-bar';
  bar.innerHTML = '<select id="journalType" class="input"><option value="">Все события</option><option value="cancel">Отмены уроков</option><option value="restore">Возвраты</option><option value="move">Порядок</option><option value="hw_save">ДЗ</option><option value="hw_file_delete">Файлы</option></select>' +
    '<button type="button" class="btn btn-ghost btn-sm" id="journalMore">Показать ещё</button>';
  card.insertBefore(bar, $('changesLogList'));
  on('journalType', 'change', function (e) { JL.type = e.target.value; JL.limit = 80; loadJournal(); });
  on('journalMore', 'click', function () { JL.limit += 80; loadJournal(); });
}
async function loadJournal() {
  const box = $('changesLogList');
  if (!box) return;
  box.innerHTML = '<p class="empty">Загрузка…</p>';
  let q = db.from('schedule_changes_log').select('*').eq('class_name', S.cls);
  if (JL.type) q = q.eq('action_type', JL.type);
  const res = await q.order('changed_at', { ascending: false }).limit(JL.limit);
  const more = $('journalMore');
  if (res.error) {
    if (more) more.classList.add('hidden');
    box.innerHTML = '<p class="empty">Журнал недоступен</p><div class="change-details">' + esc(res.error.message || String(res.error)) + '</div>';
    return;
  }
  const rows = res.data || [];
  if (more) more.classList.toggle('hidden', rows.length < JL.limit);
  if (!rows.length) { box.innerHTML = '<p class="empty">Пока пусто.</p>'; return; }
  const labels = {
    cancel: 'Отмена урока', restore: 'Возврат урока', move: 'Порядок уроков',
    swap: 'Замена', hw_save: 'ДЗ обновлено', hw_file_delete: 'Файл удалён'
  };
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    const e = rows[i];
    const who = await journalName(e.changed_by);
    let target;
    if (e.hw_date) {
      const d = parseYmd(e.hw_date);
      target = dmyFull(d) + ', ' + (DAYS[(d.getDay() + 6) % 7] || 'выходной');
    } else if (e.day_of_week >= 1 && e.day_of_week <= 5) {
      target = DAYS[e.day_of_week - 1] + (e.week_start ? ', неделя с ' + dmy(parseYmd(e.week_start)) : '');
    } else {
      target = e.week_start ? 'неделя с ' + dmy(parseYmd(e.week_start)) : '—';
    }
    const type = String(e.action_type || '');
    out.push(
      '<div class="change-entry"><div class="change-header">' +
      '<span class="change-author">' + esc(who) + '</span>' +
      '<span class="change-time">' + esc(stamp(e.changed_at)) + '</span></div>' +
      '<div class="change-desc"><span class="change-action ' + esc(type) + '">' +
      esc(labels[type] || type || 'Событие') + '</span>' + esc(e.subject || '') + ' · ' + esc(target) +
      (e.affected_homework ? ' · ДЗ перенесено' : '') + '</div>' +
      (e.details ? '<div class="change-details">' + esc(String(e.details).slice(0, 300)) + '</div>' : '') +
      '</div>'
    );
  }
  box.innerHTML = out.join('');
}
on('changesLogBtn', 'click', function () {
  openModal('changesLogModal');
  journalFilterUI();
  JL.limit = 80;
  loadJournal();
});

(function () {
  const core = render;
  let keepY = 0;
  render = function () {
    const y = window.scrollY || window.pageYOffset || 0;
    if (S.loading) { keepY = y; core(); return; }
    const act = document.activeElement;
    const keep = (act && act.classList && act.classList.contains('ta') && act.dataset && act.dataset.key)
      ? { key: act.dataset.key, s: act.selectionStart, e: act.selectionEnd }
      : null;
    core();
    const box = $('schedule');
    if (!box) { keepY = 0; return; }
    if (keep) {
      const tas = box.querySelectorAll('.ta');
      for (let i = 0; i < tas.length; i++) {
        if (tas[i].dataset.key === keep.key) {
          try {
            tas[i].focus({ preventScroll: true });
            tas[i].setSelectionRange(keep.s, keep.e);
          } catch (e) {}
          break;
        }
      }
    }
    const goal = (y === 0 && keepY > 0) ? keepY : y;
    if (Math.abs((window.scrollY || 0) - goal) > 1) window.scrollTo(0, goal);
    keepY = 0;
  };
})();
/* ================= ЗАПУСК ================= */
(function init() {
  const sel = $('classSelect');
  if (sel) {
    sel.innerHTML = CLASSES.map(function (c) {
      return '<option value="' + esc(c) + '">' + esc(c) + '</option>';
    }).join('');
    const saved = localStorage.getItem('hw_class');
    S.cls = CLASSES.indexOf(saved) >= 0 ? saved : '9Д';
    sel.value = S.cls;
  }
  S.monday = currentMonday();
  loadSettings();
  updateSettingsUI();
  paintAuth();
  render();
  db.auth.getSession()
    .then(function (r) { return refreshUser(r.data.session); })
    .then(function () { render(); loadWeek(); })
    .catch(function () { loadWeek(); });
  db.auth.onAuthStateChange(function (event, session) {
    if (event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') return;
    refreshUser(session).then(render);
  });
})();
function dayKeys(i) {
  const ds = ymd(addDays(S.monday, i));
  return filterSlotsByGroup(daySlots(i + 1))
    .map(function (s) { return slotKey(ds, s.subject, s.idx); })
    .filter(hasHw);
}
function doneCount(keys) {
  let n = 0;
  for (let i = 0; i < keys.length; i++) if (hwDone(keys[i])) n++;
  return n;
}
function refreshCounters() {
  const box = $('schedule');
  if (!box) return;
  let totalA = 0, totalD = 0, shown = 0;
  const badges = box.querySelectorAll('[data-daycount]');
  for (let n = 0; n < badges.length; n++) {
    const i = parseInt(badges[n].dataset.daycount, 10);
    const keys = dayKeys(i);
    const d = doneCount(keys);
    totalA += keys.length; totalD += d; shown++;
    badges[n].textContent = keys.length ? d + '/' + keys.length : '—';
    const day = badges[n].closest('.day');
    const bar = day && day.querySelector('.progress > i');
    if (bar) bar.style.width = (keys.length ? Math.round(d / keys.length * 100) : 0) + '%';
  }
  setText('stats', S.cls + ' · ' + shown + ' дн. · задано ' + totalA + ' · отмечено ' + totalD + '/' + totalA + (editMode() ? ' · редактирование' : ' · чтение'));
}

function toggleDone(key, btn) {
  const k = doneKey(key);
  const was = hwDone(key);
  if (was) localStorage.removeItem(k); else localStorage.setItem(k, '1');
  if (S.onlyTodo) { render(); return; }
  if (btn) btn.classList.toggle('done', !was);
  refreshCounters();
        }
/* ================= СЖАТИЕ ФОТО ================= */
const IMG_EXT = { jpg:1, jpeg:1, png:1, webp:1 };
const IMG_MAX_SIDE = 1600;
const IMG_QUALITY = 0.82;
const IMG_RAW_LIMIT = 20 * 1024 * 1024;

async function compressImage(file) {
  const ext = String(file.name.split('.').pop() || '').toLowerCase();
  if (!IMG_EXT[ext]) return file;
  if (file.size < 180 * 1024) return file;
  let bmp = null;
  try {
    if (typeof createImageBitmap === 'function') {
      bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });    } else {
      bmp = await new Promise(function (res, rej) {
        const u = URL.createObjectURL(file);
        const im = new Image();
        im.onload = function () { URL.revokeObjectURL(u); res(im); };
        im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('decode')); };
        im.src = u;
      });
    }
    const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight;
    if (!w || !h) return file;
    const k = Math.min(1, IMG_MAX_SIDE / Math.max(w, h));
    const cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
    const cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    cv.getContext('2d').drawImage(bmp, 0, 0, cw, ch);
    if (bmp.close) bmp.close();
    const blob = await new Promise(function (res) { cv.toBlob(res, 'image/webp', IMG_QUALITY); });
    if (!blob || blob.size >= file.size) return file;
    const base = file.name.replace(/\.[^.]+$/, '');
    return new File([blob], base + '.webp', { type: 'image/webp', lastModified: Date.now() });
  } catch (e) {
    if (bmp && bmp.close) { try { bmp.close(); } catch (e2) {} }
    return file;
  }
}

function uploadStatus() {
  const box = $('toasts');
  if (!box) return { cancelled: false, set: function () {}, done: function () {} };
  const el = document.createElement('div');
  el.className = 'up-status';
  const txt = document.createElement('span');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'undo-btn';
  btn.textContent = 'Отменить';
  el.appendChild(txt);
  el.appendChild(btn);
  box.appendChild(el);
  const st = {
    cancelled: false,
    set: function (t) { txt.textContent = t; },
    done: function () { el.remove(); }
  };
  btn.addEventListener('click', function () {
    st.cancelled = true;
    btn.disabled = true;
    btn.textContent = 'Отменяю…';
  });
  return st;
}

function cleanupStorage() {
  const now = Date.now(), day = 86400000;
  const keys = Object.keys(localStorage);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    let limit = 0;
    if (k.indexOf('hw_cache|') === 0) limit = 21;
    else if (k.indexOf('hw_draft|') === 0) limit = 14;
    else if (k.indexOf('hw_done|') === 0) limit = 45;
    if (!limit) continue;
    const ds = k.split('|')[2];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ds || '')) continue;
    const t = parseYmd(ds).getTime();
    if (isFinite(t) && now - t > limit * day) localStorage.removeItem(k);
  }
}
cleanupStorage();
/* ================= ПРОСМОТР ФОТО ================= */
let LB = null;
function lbCollect(row) {
  const out = [];
  Array.prototype.forEach.call(row.querySelectorAll('.thumb, .file-btn, .file-chip a'), function (n) {
    const u = n.getAttribute('data-full') || n.getAttribute('src') || n.getAttribute('href') || '';
    if (!isImg(u)) return;
    const nm = (n.textContent || '').replace(/^(Открыть|Скачать)\s*/, '').trim();
    let ex = null;
    for (let i = 0; i < out.length; i++) if (out[i].url === u) { ex = out[i]; break; }
    if (ex) { if (nm && ex.name === 'фото') ex.name = nm; return; }
    out.push({ url: u, name: nm || 'фото' });
  });
  return out;
}
const lbCache = new Map();
function lbGet(url) {
  if (lbCache.has(url)) return lbCache.get(url);
  const im = new Image();
  im.decoding = 'async';
  im.src = url;
  const ready = im.decode
    ? im.decode().catch(function () {})
    : new Promise(function (res) { im.onload = res; im.onerror = res; });
  const rec = { im: im, ready: ready };
  lbCache.set(url, rec);
  if (lbCache.size > 6) {
    const first = lbCache.keys().next().value;
    if (first !== url) lbCache.delete(first);
  }
  return rec;
}
function lbWarm() {
  if (!LB || LB.list.length < 2) return;
  const n = LB.list[(LB.i + 1) % LB.list.length];
  if (n && !lbCache.has(n.url)) lbGet(n.url);
}
function lbApply() {
  if (!LB) return;
  const im = LB.wrap.querySelector('.lb-img');
  im.style.transform = LB.zoom
    ? 'translate3d(' + LB.px + 'px,' + LB.py + 'px,0) scale(' + LB.scale + ')'
    : 'translate3d(' + LB.dx + 'px,0,0)';
}
function lbQueue() {
  if (!LB || LB.raf) return;
  LB.raf = requestAnimationFrame(function () {
    if (!LB) return;
    LB.raf = 0;
    lbApply();
  });
}
function lbPaint() {
  if (!LB) return;
  const it = LB.list[LB.i];
  const token = ++LB.token;
  const im = LB.wrap.querySelector('.lb-img');
  const spin = LB.wrap.querySelector('.lb-spin');
  LB.zoom = false; LB.scale = 1; LB.px = 0; LB.py = 0; LB.dx = 0;
  im.classList.remove('zoom');
  LB.wrap.querySelector('.lb-name').textContent = it.name;
  LB.wrap.querySelector('.lb-count').textContent = (LB.i + 1) + ' / ' + LB.list.length;
  LB.wrap.querySelector('[data-lb="open"]').href = it.url;
  const many = LB.list.length > 1 ? '' : 'none';
  LB.wrap.querySelector('.lb-prev').style.display = many;
  LB.wrap.querySelector('.lb-next').style.display = many;
  const rec = lbGet(it.url);
  const slow = setTimeout(function () {
    if (LB && LB.token === token && spin) spin.classList.remove('hidden');
  }, 150);
  rec.ready.then(function () {
    clearTimeout(slow);
    if (!LB || LB.token !== token) return;
    if (spin) spin.classList.add('hidden');
    im.classList.remove('in');
    im.src = it.url;
    lbApply();
    requestAnimationFrame(function () {
      if (LB && LB.token === token) im.classList.add('in');
    });
    if (window.requestIdleCallback) requestIdleCallback(lbWarm, { timeout: 700 });
    else setTimeout(lbWarm, 250);
  });
}
function lbZoom(on) {
  if (!LB) return;
  LB.zoom = !!on;
  LB.scale = on ? 2.2 : 1;
  LB.px = 0; LB.py = 0; LB.dx = 0;
  LB.wrap.querySelector('.lb-img').classList.toggle('zoom', !!on);
  lbQueue();
}
function lbStep(d) {
  if (!LB || LB.list.length < 2) return;
  LB.i = (LB.i + d + LB.list.length) % LB.list.length;
  lbPaint();
}
function lbKeys(e) {
  if (!LB) return;
  if (e.key === 'Escape') lbClose();
  else if (e.key === 'ArrowLeft') lbStep(-1);
  else if (e.key === 'ArrowRight') lbStep(1);
}
function lbClose() {
  if (!LB) return;
  LB.wrap.remove();
  LB = null;
  document.removeEventListener('keydown', lbKeys);
}
function lbOpen(list, index) {
  if (!list.length) return;
  lbClose();
  const wrap = document.createElement('div');
  wrap.className = 'lb';
  wrap.innerHTML = '<div class="lb-bar"><span class="lb-name"></span><span class="lb-count"></span>' +
    '<button class="lb-btn" data-lb="zoom" type="button" title="Масштаб">⤢</button>' +
    '<a class="lb-btn" data-lb="open" target="_blank" rel="noopener noreferrer" title="Оригинал">↗</a>' +
    '<button class="lb-btn" data-lb="close" type="button" title="Закрыть">×</button></div>' +
    '<div class="lb-stage"><img class="lb-img" alt="ДЗ" decoding="async">' +
    '<div class="lb-spin hidden"></div>' +
    '<button class="lb-nav lb-prev" data-lb="prev" type="button">‹</button>' +
    '<button class="lb-nav lb-next" data-lb="next" type="button">›</button></div>' +
    '<div class="lb-foot">Свайп — листать · двойной тап — масштаб</div>';
  document.body.appendChild(wrap);
  LB = {
    wrap: wrap, list: list, i: index, token: 0, raf: 0,
    zoom: false, scale: 1, px: 0, py: 0, dx: 0,
    drag: false, moved: false, sx: 0, sy: 0, bx: 0, by: 0, t0: 0, last: 0
  };
  lbPaint();
  wrap.addEventListener('click', function (e) {
    if (LB && LB.moved) { LB.moved = false; return; }
    const b = e.target.closest('[data-lb]');
    if (b) {
      const a = b.dataset.lb;
      if (a === 'close') lbClose();
      else if (a === 'prev') lbStep(-1);
      else if (a === 'next') lbStep(1);
      else if (a === 'zoom') lbZoom(!LB.zoom);
      return;
    }
    const c = e.target.classList;
    if (c.contains('lb-stage') || c.contains('lb-foot') || c.contains('lb')) lbClose();
  });
  const stage = wrap.querySelector('.lb-stage');
  stage.addEventListener('pointerdown', function (e) {
    if (!LB) return;
    LB.drag = true; LB.moved = false;
    LB.sx = e.clientX; LB.sy = e.clientY;
    LB.bx = LB.px; LB.by = LB.py;
    LB.t0 = Date.now();
    try { stage.setPointerCapture(e.pointerId); } catch (err) {}
  });
  stage.addEventListener('pointermove', function (e) {
    if (!LB || !LB.drag) return;
    const dx = e.clientX - LB.sx, dy = e.clientY - LB.sy;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) LB.moved = true;
    if (LB.zoom) { LB.px = LB.bx + dx; LB.py = LB.by + dy; }
    else { LB.dx = Math.max(-150, Math.min(150, dx)); }
    lbQueue();
  });
  stage.addEventListener('pointerup', function (e) {
    if (!LB || !LB.drag) return;
    LB.drag = false;
    const dx = e.clientX - LB.sx, dy = e.clientY - LB.sy;
    const dt = Date.now() - LB.t0;
    if (!LB.zoom) {
      LB.dx = 0;
      if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy)) { lbStep(dx < 0 ? 1 : -1); return; }
      lbQueue();
    }
    if (!LB.moved && dt < 300) {
      if (LB.last && Date.now() - LB.last < 320) { lbZoom(!LB.zoom); LB.last = 0; }
      else LB.last = Date.now();
    }
  });
  stage.addEventListener('pointercancel', function () {
    if (!LB) return;
    LB.drag = false; LB.dx = 0; lbQueue();
  });
  document.addEventListener('keydown', lbKeys);
}
on('schedule', 'click', function (e) {
  const n = e.target.closest('.thumb, .file-btn, .file-chip a');
  if (!n) return;
  const u = n.getAttribute('data-full') || n.getAttribute('src') || n.getAttribute('href') || '';
  if (!isImg(u)) return;
  const row = n.closest('.row');
  if (!row) return;
  e.preventDefault();
  const list = lbCollect(row);
  let idx = 0;
  for (let i = 0; i < list.length; i++) if (list[i].url === u) { idx = i; break; }
  lbOpen(list, idx);
});

async function shareDay(i) {
  const text = dayText(i);
  if (navigator.share) {
    try { await navigator.share({ title: 'ДЗ · ' + S.cls, text: text }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  copyDay(i);
}
/* ================= ИКОНКИ ================= */
function svgIcon(p, size) {
  const s = size || 20;
  return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
}
const ICO = {
  eye: svgIcon('<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>'),
  eyeOff: svgIcon('<path d="M3 3l18 18"/><path d="M10.6 6.1A9.6 9.6 0 0112 6c6.4 0 10 6 10 6a17 17 0 01-3.3 3.9M6.3 8.2A16.6 16.6 0 002 12s3.6 6.5 10 6.5c1.3 0 2.5-.2 3.6-.6"/><path d="M9.6 9.9a3 3 0 004.3 4.2"/>'),
  calendar: svgIcon('<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  history: svgIcon('<path d="M3.5 12a8.5 8.5 0 103-6.5"/><path d="M3 4v4h4"/><path d="M12 8v4.5l3 1.8"/>'),
  download: svgIcon('<path d="M12 3v11"/><path d="M7.5 10.5L12 15l4.5-4.5"/><path d="M4 19h16"/>'),
  dots: svgIcon('<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>', 16),
  copy: svgIcon('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 012-2h9"/>', 17),
  share: svgIcon('<path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M5 13v6a2 2 0 002 2h10a2 2 0 002-2v-6"/>', 17),
  checkAll: svgIcon('<path d="M2 13l4 4L14 9"/><path d="M9 15l2 2 9-9"/>', 17)
};

function paintToolbar() {
  const rb = $('refreshBtn');
  if (rb) rb.remove();
  const items = [
    ['onlyTodoBtn', S.onlyTodo ? ICO.eyeOff : ICO.eye, S.onlyTodo ? 'Показать все' : 'Скрыть выполненные'],
    ['scheduleEditBtn', ICO.calendar, 'Редактировать расписание'],
    ['changesLogBtn', ICO.history, 'История изменений'],
    ['exportBtn', ICO.download, 'Экспорт ДЗ']
  ];
  items.forEach(function (m) {
    const b = $(m[0]);
    if (!b || b.dataset.ico === m[2]) return;
    b.innerHTML = m[1];
    b.dataset.ico = m[2];
    b.title = m[2];
    b.setAttribute('aria-label', m[2]);
    b.classList.add('ico');
  });
  const t = $('onlyTodoBtn'); if (t) t.classList.toggle('on', S.onlyTodo);
  const em = $('editModeBtn');
  if (em) {
    const lbl = S.editMode ? 'Выключить редактирование' : 'Включить редактирование';
    em.classList.toggle('hidden', !canEdit());
    em.classList.toggle('on', !!S.editMode);
    em.title = lbl;
    em.setAttribute('aria-label', lbl);
    em.setAttribute('aria-pressed', S.editMode ? 'true' : 'false');
  }
  const ed = $('scheduleEditBtn'); if (ed) ed.classList.toggle('hidden', !editMode());
}

(function () {
  const core = render;
  render = function () { core(); paintToolbar(); };
})();
/* ================= МЕНЮ ДНЯ ================= */
let dayMenuEl = null;
function closeDayMenu() { if (dayMenuEl) { dayMenuEl.remove(); dayMenuEl = null; } }

function markDayDone(i) {
  const keys = dayKeys(i);
  if (!keys.length) { toast('В этот день ничего не задано', 'warn'); return; }
  const all = keys.every(function (k) { return localStorage.getItem(doneKey(k)) === '1'; });
  keys.forEach(function (k) {
    if (all) localStorage.removeItem(doneKey(k)); else localStorage.setItem(doneKey(k), '1');
  });
  render();
  toast(all ? 'Отметки сняты' : 'Отмечено: ' + keys.length, 'success');
}

function openDayMenu(btn, day) {
  closeDayMenu();
  const m = document.createElement('div');
  m.className = 'day-menu';
  m.innerHTML =
    '<button type="button" data-dm="copy">' + ICO.copy + '<span>Копировать</span></button>' +
    '<button type="button" data-dm="share">' + ICO.share + '<span>Поделиться</span></button>' +
    '<div class="dm-sep"></div>' +
    '<button type="button" data-dm="done">' + ICO.checkAll + '<span>Отметить весь день</span></button>';
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect();
  const w = m.offsetWidth, h = m.offsetHeight;
  let left = Math.min(Math.max(8, r.right - w), window.innerWidth - w - 8);
  let top = r.bottom + 6;
  if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
  m.style.left = left + 'px';
  m.style.top = top + 'px';
  dayMenuEl = m;
  m.addEventListener('click', function (e) {
    const b = e.target.closest('[data-dm]');
    if (!b) return;
    const a = b.dataset.dm;
    closeDayMenu();
    if (a === 'copy') copyDay(day);
    else if (a === 'share') shareDay(day);
    else markDayDone(day);
  });
}

on('schedule', 'click', function (e) {
  const b = e.target.closest('[data-act="daymenu"]');
  if (!b) return;
  e.stopPropagation();
  openDayMenu(b, parseInt(b.dataset.day, 10));
});
document.addEventListener('click', function (e) {
  if (dayMenuEl && !e.target.closest('.day-menu') && !e.target.closest('[data-act="daymenu"]')) closeDayMenu();
});
window.addEventListener('scroll', closeDayMenu, true);
window.addEventListener('resize', closeDayMenu);
function currentMonday() {
  const now = new Date(), wd = now.getDay();
  return (wd === 6 || wd === 0) ? addDays(mondayOf(now), 7) : mondayOf(now);
}
function nextSchoolDay() { return ymd(nextSchoolDate()); }
function injectSettingsToggles() {
  const dd = $('settingsDropdown');
  if (!dd || $('hideAuthorsChk')) return;
  const sec = document.createElement('div');
  sec.className = 'dropdown-section';
  sec.innerHTML = '<label class="chk"><input type="checkbox" id="hideAuthorsChk"><span>Скрыть авторов</span></label>';
  dd.appendChild(sec);
  $('hideAuthorsChk').checked = !!S.hideAuthors;
  on('hideAuthorsChk', 'change', function (e) {
    S.hideAuthors = e.target.checked;
    saveSettingsToStorage();
    render();
  });
}

function injectPasswordEye() {
  const pw = $('loginPassword');
  if (!pw || $('pwEye')) return;
  const wrap = document.createElement('div');
  wrap.className = 'pwd-wrap';
  pw.parentNode.insertBefore(wrap, pw);
  wrap.appendChild(pw);
  const b = document.createElement('button');
  b.type = 'button'; b.id = 'pwEye'; b.className = 'pwd-eye';
  b.innerHTML = ICO.eye;
  b.title = 'Показать пароль';
  b.setAttribute('aria-label', b.title);
  wrap.appendChild(b);
  b.addEventListener('click', function () {
    const show = pw.type === 'password';
    pw.type = show ? 'text' : 'password';
    b.innerHTML = show ? ICO.eyeOff : ICO.eye;
    b.title = show ? 'Скрыть пароль' : 'Показать пароль';
    b.setAttribute('aria-label', b.title);
    pw.focus();
  });
}

injectSettingsToggles();
injectPasswordEye();
paintToolbar();
function nextSchoolDate() {
  const now = new Date(), wd = now.getDay();
  if (wd === 5) return addDays(now, 3);
  if (wd === 6) return addDays(now, 2);
  return addDays(now, 1);
}
function nextDayLabel() {
  const now = new Date();
  return ymd(nextSchoolDate()) === ymd(addDays(now, 1)) ? 'завтра' : 'след. учебный день';
}
function nextDayHint() {
  const now = new Date();
  return ymd(nextSchoolDate()) === ymd(addDays(now, 1))
    ? 'Завтра'
    : 'Следующий учебный день — ' + dmyFull(nextSchoolDate());
}
function lockScroll() { document.documentElement.classList.add('lb-open'); }
function unlockScroll() { document.documentElement.classList.remove('lb-open'); }

(function () {
  const open = lbOpen, close = lbClose;
  lbOpen = function (list, i) {
    lockScroll();
    open(list, i);
    if (!LB) unlockScroll();
  };
  lbClose = function () { if (!LB) return; close(); unlockScroll(); };
})();
async function backupExport() {
  const btn = $('backupExportBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Собираю…'; }
  try {
    const [hw, at, ex] = await Promise.all([
      db.from('homework').select('date,subject,lesson_index,content,media_url,media_hash,author_name,updated_at').eq('class_name', S.cls).limit(5000),
      db.from('homework_attachments').select('date,subject,lesson_index,url,thumb_url,hash,file_name').eq('class_name', S.cls).limit(5000),
      db.from('schedule_exceptions').select('week_start,day_of_week,original_subject,original_position,action,new_position').eq('class_name', S.cls).limit(5000)
    ]);
    if (hw.error) throw hw.error;
    const data = {
      app: 'HWloader', version: 1, class_name: S.cls, exported_at: new Date().toISOString(),
      homework: hw.data || [], attachments: at.data || [], exceptions: ex.data || []
    };
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'HWbackup_' + CLASS_CODE[S.cls] + '_' + ymd(new Date()) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast('Копия: ' + data.homework.length + ' ДЗ, ' + data.attachments.length + ' файлов', 'success');
  } catch (e) { toast(humanError(e), 'danger'); }
  if (btn) { btn.disabled = false; btn.textContent = 'Скачать копию'; }
}

async function backupImport(file) {
  if (!canEdit()) { toast('Нет прав', 'danger'); return; }
  let data;
  try { data = JSON.parse(await file.text()); } catch (e) { toast('Файл не читается как JSON', 'danger'); return; }
  if (!data || data.app !== 'HWloader' || data.class_name !== S.cls) { toast('Копия другого класса или не HWloader', 'danger'); return; }
  const nH = (data.homework || []).length, nA = (data.attachments || []).length;
  if (!await askConfirm('Восстановить ' + nH + ' ДЗ и ' + nA + ' файлов? Записи с той же датой и предметом будут перезаписаны.')) return;
  const st = uploadStatus();
  let doneH = 0, doneA = 0;
  try {
    const rows = (data.homework || []).map(function (r) {
      return { class_name: S.cls, date: r.date, subject: r.subject, lesson_index: r.lesson_index || 0,
        content: r.content || '', media_url: r.media_url || null, media_hash: r.media_hash || null };
    });
    for (let i = 0; i < rows.length; i += 50) {
      if (st.cancelled) break;
      const chunk = rows.slice(i, i + 50);
      st.set('ДЗ ' + Math.min(i + 50, rows.length) + '/' + rows.length);
      const res = await db.from('homework').upsert(chunk, { onConflict: 'class_name,date,subject,lesson_index' });
      if (res.error) throw res.error;
      doneH += chunk.length;
    }
    const have = {};
    const cur = await db.from('homework_attachments').select('hash').eq('class_name', S.cls).limit(5000);
    (cur.data || []).forEach(function (r) { if (r.hash) have[r.hash] = 1; });
    const atts = (data.attachments || []).filter(function (a) { return a.url && (!a.hash || !have[a.hash]); });
    for (let i = 0; i < atts.length; i++) {
      if (st.cancelled) break;
      st.set('Файлы ' + (i + 1) + '/' + atts.length);
      const a = atts[i];
      const ins = await db.from('homework_attachments').insert({
        class_name: S.cls, date: a.date, subject: a.subject, lesson_index: a.lesson_index || 0,
        url: a.url, thumb_url: a.thumb_url || null, hash: a.hash || null, file_name: a.file_name || null, created_by: S.user ? S.user.id : null
      });
      if (!ins.error) doneA++;
    }
    st.done();
    await loadWeek();
    toast('Восстановлено: ' + doneH + ' ДЗ, ' + doneA + ' файлов', 'success');
  } catch (e) { st.done(); toast(humanError(e), 'danger'); }
}

(function injectBackup() {
  const modal = $('exportModal');
  const card = modal && modal.querySelector('.modal-card');
  if (!card || $('backupExportBtn')) return;
  const sec = document.createElement('div');
  sec.className = 'backup-row';
  sec.innerHTML = '<div class="label">Резервная копия класса</div>' +
    '<div class="backup-actions">' +
    '<button type="button" class="btn btn-ghost btn-sm" id="backupExportBtn">Скачать копию</button>' +
    '<span class="btn btn-ghost btn-sm file-label">Загрузить копию<input type="file" id="backupFile" accept=".json,application/json"></span>' +
    '</div>';
  card.appendChild(sec);
  on('backupExportBtn', 'click', backupExport);
  on('backupFile', 'change', async function (e) {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (f) await backupImport(f);
  });
})();
/* ================= ЗАМОРОЗКА ФОНА ================= */
(function () {
  const modals = document.querySelectorAll('.modal');
  let lockY = 0, locked = false;
  function syncScrollLock() {
    let busy = false;
    for (let i = 0; i < modals.length; i++) {
      if (!modals[i].classList.contains('hidden')) { busy = true; break; }
    }
    const html = document.documentElement;
    if (busy && !locked) {
      locked = true;
      lockY = window.scrollY || 0;
      html.classList.add('no-scroll');
    } else if (!busy && locked) {
      locked = false;
      html.classList.remove('no-scroll');
      window.scrollTo(0, lockY);
    }
  }
  const mo = new MutationObserver(syncScrollLock);
  for (let i = 0; i < modals.length; i++) {
    mo.observe(modals[i], { attributes: true, attributeFilter: ['class'] });
  }
  document.addEventListener('click', function () { setTimeout(syncScrollLock, 0); }, true);
  syncScrollLock();
})();
async function cleanStorage() {
  if (!isAdmin()) return;
  const st = uploadStatus();
  try {
    const refs = {};
    const r = await Promise.all([
      db.from('homework_attachments').select('url,thumb_url').limit(5000),
      db.from('homework').select('media_url').not('media_url', 'is', null).limit(5000)
    ]);
    (r[0].data || []).forEach(function (x) {
  const p = pathFromUrl(x.url); if (p) refs[p] = 1;
  const t = pathFromUrl(x.thumb_url); if (t) refs[t] = 1;
});
    (r[1].data || []).forEach(function (x) { const p = pathFromUrl(x.media_url); if (p) refs[p] = 1; });
    const orphans = [];
    for (const cls in CLASS_CODE) {
      let off = 0;
      for (;;) {
        const ls = await db.storage.from(BUCKET).list(CLASS_CODE[cls], { limit: 1000, offset: off });
        if (ls.error || !ls.data || !ls.data.length) break;
        ls.data.forEach(function (o) {
          if (o.name) { const p = CLASS_CODE[cls] + '/' + o.name; if (!refs[p]) orphans.push(p); }
        });
        if (ls.data.length < 1000) break;
        off += 1000;
      }
    }
    st.done();
    if (!orphans.length) { toast('Осиротевших файлов нет', 'success'); return; }
    if (!await askConfirm('Удалить ' + orphans.length + ' осиротевших файлов из хранилища? Это необратимо.')) return;
    const rm = await db.storage.from(BUCKET).remove(orphans);
    if (rm.error) { toast(humanError(rm.error), 'danger'); return; }
    toast('Удалено файлов: ' + orphans.length, 'success');
  } catch (e) { st.done(); toast(humanError(e), 'danger'); }
}
function injectAdminTools() {
  const dd = $('settingsDropdown');
  if (!dd || $('cleanStorageBtn') || !isAdmin()) return;
  const sec = document.createElement('div');
  sec.className = 'dropdown-section';
  sec.innerHTML = '<button type="button" class="btn btn-ghost btn-sm" id="cleanStorageBtn">Проверить хранилище</button>';
  dd.appendChild(sec);
  on('cleanStorageBtn', 'click', cleanStorage);
}
/* ================= КЭШ ОТРИСОВКИ ================= */
var RC = null;
function rcWrap(fn) {
  return function () {
    if (RC) return fn.apply(this, arguments);
    RC = { base: {}, slots: {}, att: {}, done: {} };
    try { return fn.apply(this, arguments); } finally { RC = null; }
  };
}
function hwDone(k) {
  if (!RC) return localStorage.getItem(doneKey(k)) === '1';
  if (RC.done[k] === undefined) RC.done[k] = localStorage.getItem(doneKey(k)) === '1';
  return RC.done[k];
}
render = rcWrap(render);
refreshCounters = rcWrap(refreshCounters);
/* ================= МИНИАТЮРЫ ================= */
const IMG_THUMB_SIDE = 320;
async function makeThumb(file) {
  const ext = String(file.name.split('.').pop() || '').toLowerCase();
  if (!IMG_EXT[ext]) return null;
  let bmp = null;
  try {
    bmp = typeof createImageBitmap === 'function'
      ? await createImageBitmap(file, { imageOrientation: 'from-image' })
      : await new Promise(function (res, rej) {
          const u = URL.createObjectURL(file);
          const im = new Image();
          im.onload = function () { URL.revokeObjectURL(u); res(im); };
          im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('decode')); };
          im.src = u;
        });
    const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight;
    if (!w || !h) return null;
    const k = Math.min(1, IMG_THUMB_SIDE / Math.max(w, h));
    const cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
    const cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    cv.getContext('2d').drawImage(bmp, 0, 0, cw, ch);
    if (bmp.close) bmp.close();
    const blob = await new Promise(function (res) { cv.toBlob(res, 'image/webp', 0.7); });
    if (!blob) return null;
    return new File([blob], 't.webp', { type: 'image/webp' });
  } catch (e) {
    if (bmp && bmp.close) { try { bmp.close(); } catch (e2) {} }
    return null;
  }
}
/* ================= ШАБЛОНЫ ДЗ ================= */
const TPL_KEY = 'hw_templates';
const TPL_DEFAULT = ['§__, упр.__', 'стр.__, №__', '§__, №__–__', 'Упр.__ (письменно)', 'Выучить §__', 'Повторить §__'];
function tplList() {
  try { const s = JSON.parse(localStorage.getItem(TPL_KEY) || 'null'); if (Array.isArray(s)) return s; } catch (e) {}
  return TPL_DEFAULT.slice();
}
function tplSave(list) { try { localStorage.setItem(TPL_KEY, JSON.stringify(list.slice(0, 30))); } catch (e) {} }
let tplMenuEl = null;
function closeTplMenu() { if (tplMenuEl) { tplMenuEl.remove(); tplMenuEl = null; } }
function tplInsert(ta, text) {
  const s = ta.selectionStart || 0, e = ta.selectionEnd || 0, v = ta.value;
  const add = (v && s > 0 && !/\s$/.test(v.slice(0, s)) ? ' ' : '') + text;
  ta.value = (v.slice(0, s) + add + v.slice(e)).slice(0, MAX_TEXT);
  const pos = s + add.length;
  ta.focus();
  ta.setSelectionRange(pos, pos);
  autogrow(ta);
  localStorage.setItem(draftKey(ta.dataset.key), ta.value);
}
function openTplMenu(btn, ta) {
  closeTplMenu();
  const m = document.createElement('div');
  m.className = 'tpl-menu';
  let h = '';
  tplList().forEach(function (t, i) {
    h += '<button type="button" data-tpl="' + i + '"><span>' + esc(t) + '</span><span class="tpl-del" data-tpldel="' + i + '">×</span></button>';
  });
  h += '<div class="tpl-sep"></div><button type="button" data-tpladd="1"><span>＋ Сохранить текущий текст</span></button>';
  m.innerHTML = h;
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect();
  const w = m.offsetWidth, hh = m.offsetHeight;
  m.style.left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8) + 'px';
  let top = r.bottom + 6;
  if (top + hh > window.innerHeight - 8) top = Math.max(8, r.top - hh - 6);
  m.style.top = top + 'px';
  tplMenuEl = m;
  m.addEventListener('click', function (ev) {
    const del = ev.target.closest('[data-tpldel]');
    if (del) {
      ev.stopPropagation();
      const l = tplList();
      l.splice(parseInt(del.dataset.tpldel, 10), 1);
      tplSave(l);
      openTplMenu(btn, ta);
      return;
    }
    if (ev.target.closest('[data-tpladd]')) {
      const v = (ta.value || '').trim();
      if (!v) { toast('Поле пустое — нечего сохранять', 'warn'); return; }
      const l = tplList();
      if (l.indexOf(v) < 0) { l.unshift(v.slice(0, 80)); tplSave(l); toast('Шаблон сохранён', 'success'); }
      closeTplMenu();
      return;
    }
    const b = ev.target.closest('[data-tpl]');
    if (!b) return;
    const t = tplList()[parseInt(b.dataset.tpl, 10)];
    closeTplMenu();
    if (t != null) tplInsert(ta, t);
  });
}
document.addEventListener('click', function (e) {
  if (tplMenuEl && !e.target.closest('.tpl-menu') && !e.target.closest('[data-act="tpl"]')) closeTplMenu();
});
window.addEventListener('scroll', function (e) {
  if (tplMenuEl && e.target !== document && tplMenuEl.contains(e.target)) return;
  closeTplMenu();
}, true);
window.addEventListener('resize', closeTplMenu);
/* ================= РЕЖИМ РЕДАКТИРОВАНИЯ ================= */
function editMode() { return canEdit() && !!S.editMode; }

function setEditMode(on) {
  const act = document.activeElement;
  if (act && act.classList && act.classList.contains('ta') && act.dataset && act.dataset.key) {
    clearTimeout(draftTimer);
    localStorage.setItem(draftKey(act.dataset.key), act.value);
  }
  S.editMode = !!on;
  saveSettingsToStorage();
  render();
  toast(S.editMode ? 'Режим редактирования' : 'Режим чтения', 'success');
}

(function injectEditToggle() {
  const anchor = $('scheduleEditBtn');
  const bar = anchor && anchor.parentNode;
  if (!bar || $('editModeBtn')) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.id = 'editModeBtn';
  b.className = 'btn btn-ghost ico hidden';
  b.innerHTML = svgIcon('<path d="M4 20h4l10.5-10.5a2.1 2.1 0 00-3-3L5 17v3z"/><path d="M13.5 6.5l4 4"/>');
  bar.insertBefore(b, anchor);
  b.addEventListener('click', function () { setEditMode(!S.editMode); });
  paintToolbar();
})();
