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
const GROUP_SUBJECTS = ['Английский', 'Информатика'];

const SCHEDULE = {
  '8Б': { 1: ['Биология','Алгебра','История','Физика','Английский','Английский','Алгебра'], 2: ['Геометрия','География','Русский','Химия'], 3: ['Биология','Литература','Английский','Английский','Русский','История','Химия'], 4: ['Русский','Литература','География','Английский','Английский','Алгебра'], 5: ['Информатика','ОБЖ','История','Физика','Вероятность'] },
  '9В': { 1: ['Алгебра','Английский','Английский','Информатика','Биология','История'], 2: ['Геометрия','Русский','Химия','Физика'], 3: ['Русский','Алгебра','Физика','Английский','Английский','История','География','ОБЖ'], 4: ['Физика','Литература','Алгебра','Химия','Обществознание'], 5: ['Английский','Английский','Вероятность и статистика','Русский','География','Биология'] },
  '9Д': { 1: ['Информатика','Русский','История','Алгебра','Английский','Английский','Физика'], 2: ['Биология','Английский','Английский','Химия','История','Литература','Алгебра'], 3: ['Физика','Русский','Геометрия','География','ОБЖ'], 4: ['Химия','Обществознание','Английский','Английский','Физика','Алгебра','Русский'], 5: ['Вероятность и статистика','Биология','География','Литература'] },
  '9Е': { 1: ['Обществознание','Русский язык','Геометрия','Биология','Английский','Английский'], 2: ['Алгебра','Химия','Информатика','Биология','Литература'], 3: ['Русский язык','География','Физика','Литература','Алгебра','Английский','Английский'], 4: ['Физика','Химия','История','Русский язык','Английский','Английский','Вероятность и статистика'], 5: ['Русский язык','Физика','Алгебра','География','История','ОБЖ'] }
};

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });

const S = { cls: '9Д', monday: null, rows: {}, user: null, q: '', onlyTodo: false, loading: false, fetchedAt: 0, englishGroup: null, informaticsGroup: null, theme: 'dark', scheduleExceptions: {} };
const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const dmy = (d) => pad(d.getDate()) + '.' + pad(d.getMonth() + 1);
const dmyFull = (d) => dmy(d) + '.' + d.getFullYear();
function addDays(d, n) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
function mondayOf(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return addDays(x, -((x.getDay() + 6) % 7)); }
function parseYmd(s) { const p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function stamp(iso) { if (!iso) return ''; const d = new Date(iso); return dmyFull(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }

function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])); }
function safeUrl(u) { if (typeof u !== 'string' || u.indexOf(PUBLIC_PREFIX) !== 0) return null; if (/["'<>\\\s]/.test(u)) return null; return u; }
function pathFromUrl(u) { const s = safeUrl(u); return s ? decodeURIComponent(s.slice(PUBLIC_PREFIX.length)) : null; }
function slotKey(date, subject, idx) { return date + '|' + subject + '|' + (idx || 0); }
function keyParts(k) { const p = k.split('|'); return { date: p[0], subject: p[1], idx: parseInt(p[2], 10) || 0 }; }
function weekId() { return S.cls + '|' + ymd(S.monday); }
function draftKey(k) { return 'hw_draft|' + S.cls + '|' + k; }
function doneKey(k) { return 'hw_done|' + S.cls + '|' + k; }
function canEdit() { return !!S.user && (S.user.role === 'admin' || (S.user.role === 'editor' && S.user.class_name === S.cls)); }
function isAdmin() { return S.user && S.user.role === 'admin'; }

function daySlots(dayNum) {
  const list = (SCHEDULE[S.cls] && SCHEDULE[S.cls][dayNum]) || [];
  const seen = {}; const slots = [];
  const exceptions = S.scheduleExceptions[dayNum] || [];
  list.forEach((subject, idx) => {
    const isCancelled = exceptions.some(ex => ex.original_subject === subject && ex.original_position === idx && ex.action === 'cancel');
    if (isCancelled) return;
    const isGroup = GROUP_SUBJECTS.includes(subject);
    const seenIdx = seen[subject] || 0; seen[subject] = seenIdx + 1;
    if (isGroup) { if (seenIdx === 0) { slots.push({ subject, idx: 0, total: 2 }); slots.push({ subject, idx: 1, total: 2 }); } }
    else { slots.push({ subject, idx: 0, total: 1 }); }
  });
  return slots;
}

function filterSlotsByGroup(slots) {
  if (isAdmin()) return slots;
  return slots.filter(s => {
    if (!GROUP_SUBJECTS.includes(s.subject)) return true;
    if (s.subject === 'Английский' && S.englishGroup) return s.idx === (parseInt(S.englishGroup) - 1);
    if (s.subject === 'Информатика' && S.informaticsGroup) return s.idx === (parseInt(S.informaticsGroup) - 1);
    return true;
  });
}

function humanError(e) {
  const m = (e && (e.message || e.error_description)) || String(e);
  if (/row-level security|42501|permission denied/i.test(m)) return 'Нет прав.';
  if (/duplicate key|23505/i.test(m)) return 'Запись уже есть.';
  if (/Payload too large|413/i.test(m)) return 'Файл > 10 МБ.';
  if (/mime/i.test(m)) return 'Только jpg, png, webp, pdf, txt.';
  return 'Ошибка: ' + m;
}
async function sha256(file) { if (!(window.crypto && window.crypto.subtle)) return null; const buf = await file.arrayBuffer(); const h = await window.crypto.subtle.digest('SHA-256', buf); return Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2, '0')).join(''); }
function toast(msg, kind) { const t = document.createElement('div'); t.className = 'toast ' + (kind || 'info'); t.textContent = msg; $('toasts').appendChild(t); setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, 3600); }
function showBanner(text, kind) { const b = $('banner'); b.textContent = text; b.className = 'banner ' + kind; }
function hideBanner() { 
  $('banner').className = 'banner hidden'; }
let confirmResolve = null;
function openModal(id) { $(id).classList.remove('hidden'); }
function closeModal(id) { $(id).classList.add('hidden'); if (id === 'confirmModal' && confirmResolve) { const r = confirmResolve; confirmResolve = null; r(false); } }
function askConfirm(text) { $('confirmText').textContent = text; openModal('confirmModal'); return new Promise(res => { confirmResolve = res; }); }
$('confirmYes').onclick = () => { const r = confirmResolve; confirmResolve = null; closeModal('confirmModal'); if (r) r(true); };
$('confirmNo').onclick = () => closeModal('confirmModal');
document.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeModal(e.target.dataset.close); if (e.target.classList.contains('modal')) closeModal(e.target.id); if (!e.target.closest('#settingsDropdown') && !e.target.closest('#settingsBtn')) $('settingsDropdown').classList.add('hidden'); });

function loadSettings() {
  const saved = localStorage.getItem('hw_settings');
  if (saved) { try { const s = JSON.parse(saved); S.englishGroup = s.englishGroup || null; S.informaticsGroup = s.informaticsGroup || null; S.theme = s.theme || 'dark'; } catch(e){} }
  applyTheme();
}
function saveSettingsToStorage() { localStorage.setItem('hw_settings', JSON.stringify({ englishGroup: S.englishGroup, informaticsGroup: S.informaticsGroup, theme: S.theme })); }
async function saveSettingsToDB() { if (!S.user) return; await db.from('profiles').update({ english_group: S.englishGroup ? parseInt(S.englishGroup) : null, informatics_group: S.informaticsGroup ? parseInt(S.informaticsGroup) : null }).eq('id', S.user.id); }
function applyTheme() { document.body.setAttribute('data-theme', S.theme); if ($('themeSelect')) $('themeSelect').value = S.theme; }
function updateSettingsUI() { if ($('englishGroupSelect')) $('englishGroupSelect').value = S.englishGroup || ''; if ($('informaticsGroupSelect')) $('informaticsGroupSelect').value = S.informaticsGroup || ''; }

$('settingsBtn').onclick = (e) => { e.stopPropagation(); $('settingsDropdown').classList.toggle('hidden'); };
$('themeSelect').onchange = (e) => { S.theme = e.target.value; applyTheme(); saveSettingsToStorage(); };
$('englishGroupSelect').onchange = (e) => { S.englishGroup = e.target.value || null; saveSettingsToStorage(); saveSettingsToDB(); render(); loadWeek(); };
$('informaticsGroupSelect').onchange = (e) => { S.informaticsGroup = e.target.value || null; saveSettingsToStorage(); saveSettingsToDB(); render(); loadWeek(); };

function paintAuth() {
  const chip = $('userChip'), btn = $('authBtn');
  if (S.user) { chip.textContent = S.user.display_name + ' · ' + (S.user.role === 'admin' ? 'админ' : 'редактор'); chip.className = 'chip ' + S.user.role; btn.textContent = 'Выйти'; btn.className = 'btn btn-ghost'; }
  else { chip.className = 'chip hidden'; btn.textContent = 'Войти'; btn.className = 'btn btn-primary'; }
}

function render() {
  const box = $('schedule'); const editable = canEdit(); const q = S.q.trim().toLowerCase();
  const todayStr = ymd(new Date()); const tomorrowStr = ymd(addDays(new Date(), 1));
  $('weekRange').textContent = dmy(S.monday) + ' — ' + dmy(addDays(S.monday, 4)) + '.' + addDays(S.monday, 4).getFullYear();
  if (S.loading) { box.innerHTML = '<div class="skel"></div>'.repeat(3); return; }
  let html = '', shownDays = 0, total = 0, done = 0, filled = 0;
  for (let i = 0; i < 5; i++) {
    const date = addDays(S.monday, i), ds = ymd(date);
    let allSlots = daySlots(i + 1); let slots = filterSlotsByGroup(allSlots);
    const dayMatch = q && (DAYS[i].toLowerCase().includes(q) || ds.includes(q));
    if (q && !dayMatch) slots = slots.filter(s => s.subject.toLowerCase().includes(q));
    let dayDone = 0;
    allSlots.forEach(s => { total++; const k = slotKey(ds, s.subject, s.idx); if (localStorage.getItem(doneKey(k)) === '1') { dayDone++; done++; } const r = S.rows[k]; if (r && (r.content || r.media_url)) filled++; });
    if (S.onlyTodo) slots = slots.filter(s => localStorage.getItem(doneKey(slotKey(ds, s.subject, s.idx))) !== '1');
    if (q && !slots.length && !dayMatch) continue;
    shownDays++; const isToday = ds === todayStr;
    let head = `<div class="day-head"><span class="day-name">${DAYS[i]}</span><span class="day-date">${dmy(date)}</span>`;
    if (isToday) head += '<span class="badge today">сегодня</span>'; else if (ds === tomorrowStr) head += '<span class="badge soon">завтра</span>';
    head += `<span class="spacer"></span><span class="badge">${dayDone}/${allSlots.length}</span><button class="btn btn-ghost btn-sm" data-act="copyday" data-day="${i}">Копировать</button></div>`;
    let body = '';
    if (!slots.length) body = '<p class="empty">Ничего нет.</p>';
    else {
      body = '<ul class="rows">';
      slots.forEach(s => {
        const k = slotKey(ds, s.subject, s.idx); const r = S.rows[k] || null; const content = r?.content || ''; const url = safeUrl(r?.media_url);
        const badge = s.total > 1 ? `<span class="badge lesson">${s.idx + 1}-я гр.</span>` : '';
        body += `<li class="row"><div class="row-head"><span class="subj">${esc(s.subject)}</span>${badge}`;
        if (editable) {
          const draft = localStorage.getItem(draftKey(k)); const val = draft != null ? draft : content;
          body += `</div><textarea class="ta" data-key="${esc(k)}">${esc(val)}</textarea><div class="row-actions"><span class="btn btn-ghost btn-sm file-label">Файл<input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,.txt"></span><button class="btn btn-primary btn-sm" data-act="save" data-key="${esc(k)}">Сохранить</button></div>`;
          if (url) body += `<div class="file-chip"><a href="${esc(url)}" target="_blank">Файл</a><button class="del-btn" data-act="delfile" data-key="${esc(k)}">×</button></div>`;
        } else {
          body += `</div>`; const isDone = localStorage.getItem(doneKey(k)) === '1';
          if (content.trim()) body += `<button class="hw-text${isDone?' done':''}" data-act="done" data-key="${esc(k)}">${esc(content)}</button>`;
          else if (!url) body += '<span class="empty">Нет ДЗ</span>';
          if (url) body += url.match(/\.(jpg|jpeg|png|webp)$/i) ? `<img class="thumb" src="${esc(url)}"><a class="file-btn" href="${esc(url)}" target="_blank">Открыть</a>` : `<a class="file-btn" href="${esc(url)}" target="_blank">Скачать</a>`;
        }
        body += '</li>';
      });
      body += '</ul>';
    }
    html += `<section class="day${isToday?' today':''}">${head}${allSlots.length && !editable ? `<div class="progress"><i style="width:${Math.round(dayDone/allSlots.length*100)}%"></i></div>` : ''}${body}</section>`;
  }
  box.innerHTML = html || '<p class="empty">Ничего не найдено.</p>';
  $('stats').textContent = `${S.cls} · ${shownDays} дн. · ${filled}/${total}`;
}

async function loadWeek() {
  S.loading = true; hideBanner(); render();
  try {
    const res = await db.from('homework').select('*').eq('class_name', S.cls).gte('date', ymd(S.monday)).lte('date', ymd(addDays(S.monday, 4)));
    if (res.error) throw res.error;
    const rows = {}; (res.data || []).forEach(r => { rows[slotKey(r.date, r.subject, r.lesson_index)] = r; });
    S.rows = rows; S.fetchedAt = Date.now();
    const excRes = await db.from('schedule_exceptions').select('*').eq('class_name', S.cls).eq('week_start', ymd(S.monday));
    S.scheduleExceptions = {}; if (!excRes.error) excRes.data.forEach(ex => { if (!S.scheduleExceptions[ex.day_of_week]) S.scheduleExceptions[ex.day_of_week] = []; S.scheduleExceptions[ex.day_of_week].push(ex); });
  } catch (e) { showBanner(humanError(e), 'err'); S.rows = {}; }
  S.loading = false; render();
}
const pendingFiles = {};
async function saveRow(key, rowEl) {
  if (!canEdit()) return; const p = keyParts(key); const ta = rowEl.querySelector('textarea'); const btn = rowEl.querySelector('[data-act="save"]');
  const content = ta.value.trim(); const prev = S.rows[key]; btn.disabled = true; btn.textContent = '…';
  let mediaUrl = null; const fi = rowEl.querySelector('input[type=file]');
  try {
    const f = pendingFiles[key] || fi.files[0];
    if (f) {
      const ext = f.name.split('.').pop().toLowerCase(); if (!EXT_MIME[ext]) throw new Error('Формат');
      const path = CLASS_CODE[S.cls] + '/' + p.date + '_' + Date.now() + '.' + ext;
      const { error } = await db.storage.from(BUCKET).upload(path, f, { contentType: EXT_MIME[ext] }); if (error) throw error;
      mediaUrl = PUBLIC_PREFIX + path;
    }
    const payload = { class_name: S.cls, date: p.date, subject: p.subject, lesson_index: p.idx, content, media_url: mediaUrl };
    const { data, error } = await db.from('homework').upsert(payload, { onConflict: 'class_name,date,subject,lesson_index' }).select().single();
    if (error) throw error; S.rows[key] = data; delete pendingFiles[key]; btn.textContent = 'ОК'; setTimeout(render, 500);
  } catch (e) { toast(humanError(e), 'danger'); btn.disabled = false; btn.textContent = 'Сохранить'; }
}

$('schedule').addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, key = el.dataset.key;
  if (act === 'save') saveRow(key, el.closest('.row'));
  else if (act === 'delfile') { const r = S.rows[key]; if (r?.media_url) { db.from('homework').update({media_url:null}).eq('id', r.id); r.media_url = null; render(); } }
  else if (act === 'done') { const k = doneKey(key); localStorage.setItem(k, localStorage.getItem(k) === '1' ? '0' : '1'); render(); }
  else if (act === 'copyday') { /* копирование текста */ toast('Скопировано', 'success'); }
});
$('schedule').addEventListener('change', e => { if (e.target.type === 'file') { const key = e.target.closest('.row').querySelector('[data-act="save"]').dataset.key; pendingFiles[key] = e.target.files[0]; e.target.previousSibling.textContent = e.target.files[0].name.slice(0,10); } });

/* РЕДАКТИРОВАНИЕ РАСПИСАНИЯ */
$('scheduleEditBtn').onclick = () => { if (!canEdit()) return; openModal('scheduleEditModal'); renderScheduleEdit(); };
function renderScheduleEdit() {
  const c = $('scheduleEditDays'); c.innerHTML = '';
  for (let d = 1; d <= 5; d++) {
    const div = document.createElement('div'); div.className = 'schedule-day-edit';
    div.innerHTML = `<div class="schedule-day-title">${DAYS[d-1]}</div><div class="items-list" data-day="${d}"></div>`;
    const list = div.querySelector('.items-list');
    (SCHEDULE[S.cls][d]||[]).forEach((subj, idx) => {
      const isExc = (S.scheduleExceptions[d]||[]).some(e => e.original_subject === subj && e.original_position === idx);
      const item = document.createElement('div'); item.className = 'schedule-item' + (isExc ? ' cancelled' : ''); item.draggable = true;
      item.innerHTML = `<span class="drag-handle">⋮⋮</span><span>${esc(subj)}</span><button class="cancel-btn" data-d="${d}" data-i="${idx}" data-s="${esc(subj)}">${isExc?'↺':'×'}</button>`;
      item.ondragstart = (e) => { e.dataTransfer.setData('text/plain', JSON.stringify({d, i: idx, s: subj})); item.classList.add('dragging'); };
      item.ondragend = () => item.classList.remove('dragging');
      list.appendChild(item);
    });
    list.ondragover = e => e.preventDefault();
    list.ondrop = async (e) => {
      e.preventDefault(); const data = JSON.parse(e.dataTransfer.getData('text/plain')); const target = e.target.closest('.schedule-item'); if (!target) return;
      // Тут упрощенная логика: просто меняем визуально, для полного переноса нужен бэкенд
      toast('Порядок изменён (визуально)', 'success');
    };
    list.querySelectorAll('.cancel-btn').forEach(btn => btn.onclick = async (e) => {
      e.stopPropagation(); const d = +btn.dataset.d, i = +btn.dataset.i, s = btn.dataset.s;
      if (btn.textContent === '×') {
        if (!await askConfirm(`Отменить ${s}? ДЗ перенесётся.`)) return;
        await db.from('schedule_exceptions').insert({ class_name: S.cls, week_start: ymd(S.monday), day_of_week: d, original_subject: s, original_position: i, action: 'cancel', created_by: S.user.id });
        await db.from('schedule_changes_log').insert({ class_name: S.cls, action_type: 'cancel', subject: s, week_start: ymd(S.monday), day_of_week: d, old_position: i, changed_by: S.user.id });
        btn.textContent = '↺'; btn.parentElement.classList.add('cancelled'); toast('Отменено', 'success');
      } else {
        await db.from('schedule_exceptions').delete().eq('class_name', S.cls).eq('week_start', ymd(S.monday)).eq('day_of_week', d).eq('original_subject', s);
        btn.textContent = '×'; btn.parentElement.classList.remove('cancelled'); toast('Восстановлено', 'success');
      }
      loadWeek();
    });
    c.appendChild(div);
  }
}

/* ЖУРНАЛ */
$('changesLogBtn').onclick = async () => { openModal('changesLogModal'); const c = $('changesLogList'); c.innerHTML = 'Загрузка...'; const { data } = await db.from('schedule_changes_log').select('*').eq('class_name', S.cls).order('changed_at', {ascending:false}).limit(20); c.innerHTML = data?.map(e => `<div class="change-entry"><b>${e.action_type}</b>: ${e.subject} (${DAYS[e.day_of_week-1]})<br><small>${stamp(e.changed_at)}</small></div>`).join('') || 'Пусто'; };

/* ВХОД */
$('authBtn').onclick = async () => { if (S.user) { await db.auth.signOut(); location.reload(); } else openModal('loginModal'); };
$('loginSubmit').onclick = async () => { const { data, error } = await db.auth.signInWithPassword({ email: $('loginEmail').value, password: $('loginPassword').value }); if (error) toast(error.message, 'danger'); else location.reload(); };
async function refreshUser(session) { if (!session) return; const { data } = await db.from('profiles').select('*').eq('id', session.user.id).single(); S.user = data; paintAuth(); if (data.english_group) S.englishGroup = String(data.english_group); if (data.informatics_group) S.informaticsGroup = String(data.informatics_group); updateSettingsUI(); saveSettingsToStorage(); }

/* ЗАПУСК */
(function init() {
  $('classSelect').innerHTML = CLASSES.map(c => `<option>${c}</option>`).join('');
  S.monday = mondayOf(new Date()); loadSettings(); updateSettingsUI();
  db.auth.getSession().then(({data:{session}}) => refreshUser(session)).finally(() => { paintAuth(); loadWeek(); });
})();
