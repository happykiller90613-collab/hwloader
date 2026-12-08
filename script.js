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
const EXT_MIME = {
  jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png',
  webp:'image/webp', pdf:'application/pdf', txt:'text/plain'
};
const CLASSES = ['8Б','9В','9Д','9Е'];
const CLASS_CODE = { '8Б':'8B', '9В':'9V', '9Д':'9D', '9Е':'9E' };
const DAYS = ['Понедельник','Вторник','Среда','Четверг','Пятница'];
const GROUP_SUBJECTS = ['Английский', 'Информатика'];

const SCHEDULE = {
  '8Б': {
    1: ['Биология','Алгебра','История','Физика','Английский','Английский','Алгебра'],
    2: ['Геометрия','География','Русский','Химия'],
    3: ['Биология','Литература','Английский','Английский','Русский','История','Химия'],
    4: ['Русский','Литература','География','Английский','Английский','Алгебра'],
    5: ['Информатика','ОБЖ','История','Физика','Вероятность']
  },
  '9В': {
    1: ['Алгебра','Английский','Английский','Информатика','Биология','История'],
    2: ['Геометрия','Русский','Химия','Физика'],
    3: ['Русский','Алгебра','Физика','Английский','Английский','История','География','ОБЖ'],
    4: ['Физика','Литература','Алгебра','Химия','Обществознание'],
    5: ['Английский','Английский','Вероятность и статистика','Русский','География','Биология']
  },
  '9Д': {
    1: ['Информатика','Русский','История','Алгебра','Английский','Английский','Физика'],
    2: ['Биология','Английский','Английский','Химия','История','Литература','Алгебра'],
    3: ['Физика','Русский','Геометрия','География','ОБЖ'],
    4: ['Химия','Обществознание','Английский','Английский','Физика','Алгебра','Русский'],
    5: ['Вероятность и статистика','Биология','География','Литература']
  },
  '9Е': {
    1: ['Обществознание','Русский язык','Геометрия','Биология','Английский','Английский'],
    2: ['Алгебра','Химия','Информатика','Биология','Литература'],
    3: ['Русский язык','География','Физика','Литература','Алгебра','Английский','Английский'],
    4: ['Физика','Химия','История','Русский язык','Английский','Английский','Вероятность и статистика'],
    5: ['Русский язык','Физика','Алгебра','География','История','ОБЖ']
  }
};

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
});

const S = {
  cls: '9Д', monday: null, rows: {}, user: null, q: '', onlyTodo: false,
  loading: false, fetchedAt: 0,
  englishGroup: null, informaticsGroup: null, theme: 'dark'
};
const $ = function (id) { return document.getElementById(id); };
const pad = function (n) { return String(n).padStart(2, '0'); };
const ymd = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const dmy = function (d) { return pad(d.getDate()) + '.' + pad(d.getMonth() + 1); };
const dmyFull = function (d) { return dmy(d) + '.' + d.getFullYear(); };
function addDays(d, n) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
function mondayOf(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return addDays(x, -((x.getDay() + 6) % 7)); }
function parseYmd(s) { const p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function stamp(iso) { if (!iso) return ''; const d = new Date(iso); return dmyFull(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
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
function canEdit() {
  const u = S.user;
  return !!u && (u.role === 'admin' || (u.role === 'editor' && u.class_name === S.cls));
}
function isAdmin() { return S.user && S.user.role === 'admin'; }

function daySlots(dayNum) {
  const list = (SCHEDULE[S.cls] && SCHEDULE[S.cls][dayNum]) || [];
  const seen = {};
  const slots = [];
  
  // Получаем исключения для этой недели и дня
  const exceptions = S.scheduleExceptions || {};
  const dayExceptions = exceptions[dayNum] || [];
  
  list.forEach(function (subject, idx) {
    const isGroupSubject = GROUP_SUBJECTS.includes(subject);
    const position = idx;
    
    // Проверяем, не отменён ли урок
    const isCancelled = dayExceptions.some(ex => 
      ex.original_subject === subject && 
      ex.original_position === position && 
      ex.action === 'cancel'
    );
    
    if (isCancelled) return; // Пропускаем отменённый урок
    
    const seenIdx = seen[subject] || 0;
    seen[subject] = seenIdx + 1;
    
    if (isGroupSubject) {
      if (seenIdx === 0) {
        slots.push({ subject: subject, idx: 0, total: 2 });
        slots.push({ subject: subject, idx: 1, total: 2 });
      }
    } else {
      slots.push({ subject: subject, idx: 0, total: 1 });
    }
  });
  
  return slots;
}
  
  list.forEach(function (subject) {
    const isGroupSubject = GROUP_SUBJECTS.includes(subject);
    const idx = seen[subject] || 0;
    seen[subject] = idx + 1;
    
    if (isGroupSubject) {
      if (idx === 0) {
        slots.push({ subject: subject, idx: 0, total: 2 });
        slots.push({ subject: subject, idx: 1, total: 2 });
      }
    } else {
      slots.push({ subject: subject, idx: 0, total: 1 });
    }
  });
  
  return slots;
}

function filterSlotsByGroup(slots) {
  if (isAdmin()) return slots;
  
  return slots.filter(function (s) {
    if (!GROUP_SUBJECTS.includes(s.subject)) return true;
    if (s.subject === 'Английский' && S.englishGroup) {
      return s.idx === (parseInt(S.englishGroup) - 1);
    }
    if (s.subject === 'Информатика' && S.informaticsGroup) {
      return s.idx === (parseInt(S.informaticsGroup) - 1);
    }
    return true;
  });
}

function humanError(e) {
  const m = (e && (e.message || e.error_description)) || String(e);
  if (/row-level security|42501|permission denied/i.test(m)) return 'Нет прав. Войди как редактор этого класса или админ.';
  if (/duplicate key|23505/i.test(m)) return 'Такая запись уже есть — обнови страницу.';
  if (/check constraint|23514/i.test(m)) return 'Данные не прошли проверку сервера.';
  if (/Payload too large|413|exceeded the maximum/i.test(m)) return 'Файл больше 10 МБ.';
  if (/mime|content type/i.test(m)) return 'Разрешены только jpg, png, webp, pdf, txt.';
  if (/JWT|expired|refresh/i.test(m)) return 'Сессия истекла — выйди и войди заново.';
  if (/Failed to fetch|NetworkError|load failed/i.test(m)) return 'Нет связи с базой. Проверь интернет.';
  return 'Ошибка: ' + m;
}
async function sha256(file) {
  if (!(window.crypto && window.crypto.subtle)) return null;
  const buf = await file.arrayBuffer();
  const h = await window.crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(h)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
}
function toast(msg, kind) {
  const t = document.createElement('div');
  t.className = 'toast ' + (kind || 'info');
  t.textContent = msg;
  $('toasts').appendChild(t);
  setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 320); }, 3600);
}
function showBanner(text, kind) { const b = $('banner'); b.textContent = text; b.className = 'banner ' + kind; }
function hideBanner() { $('banner').className = 'banner hidden'; }
let confirmResolve = null;
function openModal(id) { $(id).classList.remove('hidden'); const f = $(id).querySelector('input,select,button'); if (f) f.focus(); }
function closeModal(id) {
  $(id).classList.add('hidden');
  if (id === 'confirmModal' && confirmResolve) { const r = confirmResolve; confirmResolve = null; r(false); }
}
function askConfirm(text) {
  $('confirmText').textContent = text;
  openModal('confirmModal');
  return new Promise(function (res) { confirmResolve = res; });
}
$('confirmYes').addEventListener('click', function () { const r = confirmResolve; confirmResolve = null; $('confirmModal').classList.add('hidden'); if (r) r(true); });
$('confirmNo').addEventListener('click', function () { closeModal('confirmModal'); });
document.addEventListener('click', function (e) {
  const c = e.target.closest('[data-close]');
  if (c) closeModal(c.dataset.close);
  if (e.target.classList.contains('modal')) closeModal(e.target.id);
  if (!e.target.closest('#settingsDropdown') && !e.target.closest('#settingsBtn')) {
    $('settingsDropdown').classList.add('hidden');
  }
});
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') ['loginModal','exportModal','confirmModal'].forEach(function (id) { if (!$(id).classList.contains('hidden')) closeModal(id); });
});

function loadSettings() {
  const saved = localStorage.getItem('hw_settings');
  if (saved) {
    try {
      const s = JSON.parse(saved);
      S.englishGroup = s.englishGroup || null;
      S.informaticsGroup = s.informaticsGroup || null;
      S.theme = s.theme || 'dark';
    } catch (e) {}
  }
  applyTheme();
}

function saveSettingsToStorage() {
  localStorage.setItem('hw_settings', JSON.stringify({
    englishGroup: S.englishGroup,
    informaticsGroup: S.informaticsGroup,
    theme: S.theme
  }));
}

async function saveSettingsToDB() {
  if (!S.user) return;
  const res = await db.from('profiles')
    .update({ english_group: S.englishGroup ? parseInt(S.englishGroup) : null,
              informatics_group: S.informaticsGroup ? parseInt(S.informaticsGroup) : null })
    .eq('id', S.user.id);
  if (res.error) console.error('Ошибка сохранения настроек:', res.error);
}

function applyTheme() {
  document.body.setAttribute('data-theme', S.theme);
  if ($('themeSelect')) $('themeSelect').value = S.theme;
}

function updateSettingsUI() {
  if ($('englishGroupSelect')) $('englishGroupSelect').value = S.englishGroup || '';
  if ($('informaticsGroupSelect')) $('informaticsGroupSelect').value = S.informaticsGroup || '';
}

$('settingsBtn').addEventListener('click', function (e) {
  e.stopPropagation();
  $('settingsDropdown').classList.toggle('hidden');
});

$('themeSelect').addEventListener('change', function (e) {
  S.theme = e.target.value;
  applyTheme();
  saveSettingsToStorage();
});

$('englishGroupSelect').addEventListener('change', function (e) {
  S.englishGroup = e.target.value || null;
  saveSettingsToStorage();
  saveSettingsToDB();
  render();
  loadWeek();
});

$('informaticsGroupSelect').addEventListener('change', function (e) {
  S.informaticsGroup = e.target.value || null;
  saveSettingsToStorage();
  saveSettingsToDB();
  render();
  loadWeek();
});

function paintAuth() {
  const chip = $('userChip'), btn = $('authBtn');
  if (S.user) {
    chip.textContent = S.user.display_name + ' · ' + (S.user.role === 'admin' ? 'админ' : S.user.role === 'editor' ? 'редактор ' + (S.user.class_name || '') : 'читатель');
    chip.className = 'chip ' + S.user.role;
    btn.textContent = 'Выйти';
    btn.className = 'btn btn-ghost';
  } else {
    chip.className = 'chip hidden';
    btn.textContent = 'Войти';
    btn.className = 'btn btn-primary';
  }
}

function render() {
  const box = $('schedule');
  const editable = canEdit();
  const q = S.q.trim().toLowerCase();
  const todayStr = ymd(new Date());
  const tomorrowStr = ymd(addDays(new Date(), 1));
  $('weekRange').textContent = dmy(S.monday) + ' — ' + dmy(addDays(S.monday, 4)) + '.' + addDays(S.monday, 4).getFullYear();

  if (S.loading) { box.innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>'; return; }

  let html = '', shownDays = 0, total = 0, done = 0, filled = 0;

  for (let i = 0; i < 5; i++) {
    const date = addDays(S.monday, i), ds = ymd(date);
    let allSlots = daySlots(i + 1);
    let slots = filterSlotsByGroup(allSlots);
    
    const dayMatch = q && (DAYS[i].toLowerCase().indexOf(q) >= 0 || ds.indexOf(q) >= 0 || dmy(date).indexOf(q) >= 0);
    if (q && !dayMatch) slots = slots.filter(function (s) { return s.subject.toLowerCase().indexOf(q) >= 0; });

    let dayDone = 0;
    allSlots.forEach(function (s) {
      total++;
      const k = slotKey(ds, s.subject, s.idx);
      if (localStorage.getItem(doneKey(k)) === '1') { dayDone++; done++; }
      const r = S.rows[k];
      if (r && ((r.content && r.content.trim()) || r.media_url)) filled++;
    });
    if (S.onlyTodo) slots = slots.filter(function (s) { return localStorage.getItem(doneKey(slotKey(ds, s.subject, s.idx))) !== '1'; });
    if (q && slots.length === 0 && !dayMatch) continue;

    shownDays++;
    const isToday = ds === todayStr;
    let head = '<div class="day-head"><span class="day-name">' + DAYS[i] + '</span><span class="day-date">' + dmy(date) + '</span>';
    if (isToday) head += '<span class="badge today">сегодня</span>';
    else if (ds === tomorrowStr) head += '<span class="badge soon">завтра</span>';
    head += '<span class="spacer"></span>';
    if (allSlots.length) head += '<span class="badge">' + dayDone + '/' + allSlots.length + '</span>';
    head += '<button class="btn btn-ghost btn-sm" data-act="copyday" data-day="' + i + '" type="button">Копировать</button></div>';

    let body = '';
    if (!allSlots.length) {
      body = '<p class="empty">Расписание не заполнено. Админ может вписать предметы в блок SCHEDULE.</p>';
    } else if (!slots.length) {
      body = '<p class="empty">Всё выполнено или ничего не найдено.</p>';
    } else {
      body = '<ul class="rows">';
      slots.forEach(function (s) {
        const k = slotKey(ds, s.subject, s.idx);
        const r = S.rows[k] || null;
        const content = r && r.content != null ? String(r.content) : '';
        const url = safeUrl(r && r.media_url);
        const lessonBadge = s.total > 1 ? '<span class="badge lesson">' + (s.idx + 1) + '-я группа</span>' : '';
        body += '<li class="row"><div class="row-head"><span class="subj">' + esc(s.subject) + '</span>' + lessonBadge;

        if (editable) {
          const draft = localStorage.getItem(draftKey(k));
          const val = draft != null ? draft : content;
          if (draft != null && draft !== content) body += '<span class="badge draft">черновик</span>';
          body += '</div>';
          body += '<textarea class="ta" rows="2" maxlength="' + MAX_TEXT + '" placeholder="ДЗ…" data-key="' + esc(k) + '">' + esc(val) + '</textarea>';
          body += '<div class="row-actions">' +
                    '<span class="btn btn-ghost btn-sm file-label">Файл<input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,.txt"></span>' +
                    '<button class="btn btn-primary btn-sm" data-act="save" data-key="' + esc(k) + '" type="button">Сохранить</button>' +
                    '<button class="btn btn-ghost btn-sm" data-act="revert" data-key="' + esc(k) + '" type="button">Из базы</button>' +
                  '</div>';
          if (url) {
            body += '<div class="file-chip"><a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">Прикреплённый файл</a>' +
                    '<button class="del-btn" data-act="delfile" data-key="' + esc(k) + '" type="button" title="Удалить файл">×</button></div>';
          }
        } else {
          body += '</div>';
          const isDone = localStorage.getItem(doneKey(k)) === '1';
          if (content.trim()) {
            body += '<button class="hw-text' + (isDone ? ' done' : '') + '" data-act="done" data-key="' + esc(k) + '" type="button">' + esc(content) + '</button>';
          } else if (!url) {
            body += '<span class="empty">' + (r && content === '' ? 'Ничего не задано' : 'Пока неизвестно') + '</span>';
          }
          if (url) {
            if (/\.(jpg|jpeg|png|webp)$/i.test(url)) {
              body += '<img class="thumb" src="' + esc(url) + '" alt="ДЗ" loading="lazy"><a class="file-btn" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">Открыть картинку</a>';
            } else {
              body += '<a class="file-btn" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">Скачать файл</a>';
            }
          }
          if (r && r.author_name) body += '<div class="meta">Добавил(а): ' + esc(r.author_name) + (r.updated_at ? ' · ' + stamp(r.updated_at) : '') + '</div>';
        }
        body += '</li>';
      });
      body += '</ul>';
    }

    const pct = allSlots.length ? Math.round(dayDone / allSlots.length * 100) : 0;
    html += '<section class="day' + (isToday ? ' today' : '') + '">' + head +
            (allSlots.length && !editable ? '<div class="progress"><i style="width:' + pct + '%"></i></div>' : '') +
            body + '</section>';
  }

  box.innerHTML = html || '<p class="empty">Ничего не найдено по запросу «' + esc(S.q) + '».</p>';
  Array.prototype.forEach.call(box.querySelectorAll('.day'), function (el, n) { el.style.setProperty('--d', (n * 60) + 'ms'); });
  Array.prototype.forEach.call(box.querySelectorAll('.ta'), autogrow);
  Object.keys(pendingFiles).forEach(function (k) {
    const b = box.querySelector('[data-act="save"][data-key="' + k + '"]');
    if (b) { const lab = b.closest('.row').querySelector('.file-label'); if (lab) lab.firstChild.nodeValue = pendingFiles[k].name.slice(0, 18); }
  });
  $('stats').textContent = S.cls + ' · ' + shownDays + ' дн. · заполнено ' + filled + '/' + total + ' · отмечено ' + done +
                           (editable ? ' · режим редактирования' : ' · чтение');
}

function autogrow(t) { t.style.height = 'auto'; t.style.height = Math.min(320, Math.max(44, t.scrollHeight + 2)) + 'px'; }

function readCache(wid) { try { return JSON.parse(localStorage.getItem('hw_cache|' + wid) || 'null'); } catch (e) { return null; } }

async function loadWeek() {
  S.loading = true; hideBanner(); render();
  const wid = weekId();
  try {
    const res = await db.from('homework')
      .select('date,subject,lesson_index,content,media_url,media_hash,author_name,updated_at')
      .eq('class_name', S.cls)
      .gte('date', ymd(S.monday))
      .lte('date', ymd(addDays(S.monday, 4)))
      .limit(500);
    if (res.error) throw res.error;
    const rows = {};
    (res.data || []).forEach(function (r) { rows[slotKey(r.date, r.subject, r.lesson_index)] = r; });
    S.rows = rows; S.fetchedAt = Date.now();
        // Загружаем исключения расписания
    const excRes = await db.from('schedule_exceptions')
      .select('day_of_week,original_subject,original_position,action')
      .eq('class_name', S.cls)
      .eq('week_start', ymd(S.monday));
    
    if (!excRes.error && excRes.data) {
      S.scheduleExceptions = {};
      excRes.data.forEach(ex => {
        if (!S.scheduleExceptions[ex.day_of_week]) {
          S.scheduleExceptions[ex.day_of_week] = [];
        }
        S.scheduleExceptions[ex.day_of_week].push(ex);
      });
    } else {
      S.scheduleExceptions = {};
    }
    try { localStorage.setItem('hw_cache|' + wid, JSON.stringify({ t: Date.now(), rows: rows })); } catch (e) {}
  } catch (e) {
    const c = readCache(wid);
    if (c) { S.rows = c.rows; showBanner('Нет связи с базой. Показана сохранённая копия от ' + stamp(new Date(c.t).toISOString()), 'warn'); }
    else { S.rows = {}; showBanner(humanError(e), 'err'); }
  }
  S.loading = false; render();
    }
const pendingFiles = {};
async function removeStorage(url) {
  const p = pathFromUrl(url);
  if (!p) return;
  try { await db.storage.from(BUCKET).remove([p]); } catch (e) {}
}

async function saveRow(key, rowEl) {
  if (!canEdit()) { toast('Нет прав на редактирование', 'danger'); return; }
  const p = keyParts(key);
  const ta = rowEl.querySelector('textarea');
  const fi = rowEl.querySelector('input[type=file]');
  const btn = rowEl.querySelector('[data-act="save"]');
  const content = ta.value.replace(/\s+$/, '');
  if (content.length > MAX_TEXT) { toast('Текст длиннее ' + MAX_TEXT + ' символов', 'danger'); return; }

  const prev = S.rows[key];
  btn.disabled = true; btn.textContent = '…';
  let mediaUrl = null, mediaHash = null, uploadedPath = null;

  try {
    const f = pendingFiles[key] || (fi.files && fi.files[0]) || null;
    if (f) {
      const ext = String(f.name.split('.').pop() || '').toLowerCase();
      if (!EXT_MIME[ext]) throw new Error('Разрешены только jpg, png, webp, pdf, txt');
      if (f.size > MAX_FILE) throw new Error('Файл больше 10 МБ');

      btn.textContent = 'Проверка…';
      mediaHash = await sha256(f);
      if (mediaHash) {
        const dup = await db.from('homework').select('date,subject,lesson_index')
          .eq('class_name', S.cls).eq('media_hash', mediaHash).limit(5);
        if (!dup.error && (dup.data || []).some(function (r) { return slotKey(r.date, r.subject, r.lesson_index) !== key; })) {
          throw new Error('Этот файл уже прикреплён в другом дне или предмете этого класса');
        }
      }

      btn.textContent = 'Загрузка…';
      uploadedPath = CLASS_CODE[S.cls] + '/' + p.date + '_' + p.idx + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) + '.' + ext;
      const up = await db.storage.from(BUCKET).upload(uploadedPath, f, { contentType: EXT_MIME[ext], cacheControl: '3600', upsert: false });
      if (up.error) throw up.error;
      mediaUrl = PUBLIC_PREFIX + uploadedPath.split('/').map(encodeURIComponent).join('/');
    }

    const payload = { class_name: S.cls, date: p.date, subject: p.subject, lesson_index: p.idx, content: content };
    if (mediaUrl) { payload.media_url = mediaUrl; payload.media_hash = mediaHash; }

    const res = await db.from('homework')
      .upsert(payload, { onConflict: 'class_name,date,subject,lesson_index' })
      .select('date,subject,lesson_index,content,media_url,media_hash,author_name,updated_at')
      .single();
    if (res.error) throw res.error;

    S.rows[key] = res.data;
    localStorage.removeItem(draftKey(key));
    delete pendingFiles[key];
    if (mediaUrl && prev && prev.media_url && prev.media_url !== mediaUrl) await removeStorage(prev.media_url);

    btn.textContent = 'Готово'; btn.classList.add('ok');
    toast('Сохранено', 'success');
    setTimeout(render, 450);
  } catch (e) {
    if (uploadedPath) await removeStorage(PUBLIC_PREFIX + uploadedPath);
    toast(humanError(e), 'danger');
    btn.disabled = false; btn.textContent = 'Сохранить';
  }
}

async function deleteFile(key) {
  const r = S.rows[key];
  if (!r || !r.media_url) return;
  const ok = await askConfirm('Удалить прикреплённый файл? Текст ДЗ останется.');
  if (!ok) return;
  const p = keyParts(key), url = r.media_url;
  const res = await db.from('homework').update({ media_url: null, media_hash: null })
    .eq('class_name', S.cls).eq('date', p.date).eq('subject', p.subject).eq('lesson_index', p.idx);
  if (res.error) { toast(humanError(res.error), 'danger'); return; }
  await removeStorage(url);
  r.media_url = null; r.media_hash = null;
  render(); toast('Файл удалён', 'success');
}

let draftTimer = null;
$('schedule').addEventListener('click', function (e) {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act, key = el.dataset.key;
  if (act === 'save') saveRow(key, el.closest('.row'));
  else if (act === 'delfile') deleteFile(key);
  else if (act === 'done') {
    const k = doneKey(key);
    if (localStorage.getItem(k) === '1') localStorage.removeItem(k); else localStorage.setItem(k, '1');
    render();
  } else if (act === 'revert') {
    localStorage.removeItem(draftKey(key));
    render(); toast('Черновик сброшен', 'warn');
  } else if (act === 'copyday') copyDay(parseInt(el.dataset.day, 10));
});
$('schedule').addEventListener('input', function (e) {
  if (!e.target.matches('textarea')) return;
  const t = e.target;
  autogrow(t);
  clearTimeout(draftTimer);
  draftTimer = setTimeout(function () { localStorage.setItem(draftKey(t.dataset.key), t.value); }, 300);
});
$('schedule').addEventListener('change', function (e) {
  if (!e.target.matches('input[type=file]')) return;
  const f = e.target.files[0];
  const key = e.target.closest('.row').querySelector('[data-act="save"]').dataset.key;
  if (!f) { delete pendingFiles[key]; return; }
  const ext = String(f.name.split('.').pop() || '').toLowerCase();
  if (!EXT_MIME[ext] || f.size > MAX_FILE) {
    toast(!EXT_MIME[ext] ? 'Только jpg, png, webp, pdf, txt' : 'Файл больше 10 МБ', 'danger');
    e.target.value = ''; delete pendingFiles[key]; return;
  }
  pendingFiles[key] = f;
  e.target.closest('.file-label').firstChild.nodeValue = f.name.slice(0, 18);
});
$('schedule').addEventListener('keydown', function (e) {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.matches('textarea')) {
    const row = e.target.closest('.row');
    saveRow(row.querySelector('[data-act="save"]').dataset.key, row);
  }
});

function dayText(i) {
  const date = addDays(S.monday, i), ds = ymd(date);
  let t = DAYS[i] + ', ' + dmyFull(date) + '\n';
  daySlots(i + 1).forEach(function (s) {
    const r = S.rows[slotKey(ds, s.subject, s.idx)];
    t += '• ' + s.subject + (s.total > 1 ? ' (' + (s.idx + 1) + '-я группа)' : '') + ': ' +
         ((r && r.content && r.content.trim()) ? r.content.trim() : '—') +
         ((r && safeUrl(r.media_url)) ? ' [файл: ' + safeUrl(r.media_url) + ']' : '') + '\n';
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

async function refreshUser(session) {
  if (!session) { S.user = null; paintAuth(); return; }
  const res = await db.from('profiles').select('role,class_name,display_name,email,english_group,informatics_group').eq('id', session.user.id).maybeSingle();
  const d = res.data;
  S.user = {
    id: session.user.id, email: session.user.email,
    role: (d && d.role) || 'user',
    class_name: (d && d.class_name) || null,
    display_name: (d && d.display_name) || session.user.email.split('@')[0]
  };
  if (d && d.english_group) S.englishGroup = String(d.english_group);
  if (d && d.informatics_group) S.informaticsGroup = String(d.informatics_group);
  updateSettingsUI();
  saveSettingsToStorage();
  paintAuth();
}
$('authBtn').addEventListener('click', async function () {
  if (S.user) { await db.auth.signOut(); S.user = null; paintAuth(); render(); toast('Вышел', 'warn'); }
  else openModal('loginModal');
});
$('loginSubmit').addEventListener('click', doLogin);
['loginEmail','loginPassword'].forEach(function (id) {
  $(id).addEventListener('keydown', function (e) { if (e.key === 'Enter') doLogin(); });
});
async function doLogin() {
  const btn = $('loginSubmit'), err = $('loginError');
  err.className = 'err hidden';
  btn.disabled = true; btn.textContent = 'Вход…';
  const res = await db.auth.signInWithPassword({
    email: $('loginEmail').value.trim(),
    password: $('loginPassword').value
  });
  btn.disabled = false; btn.textContent = 'Войти';
  if (res.error) { err.textContent = humanError(res.error); err.className = 'err'; return; }
  $('loginPassword').value = '';
  closeModal('loginModal');
  await refreshUser(res.data.session);
  render(); loadWeek();
  toast('Привет, ' + S.user.display_name, 'success');
        }
$('exportBtn').addEventListener('click', function () {
  const t = ymd(new Date());
  $('exportStart').value = ymd(S.monday);
  $('exportEnd').value = t > ymd(addDays(S.monday, 4)) ? ymd(addDays(S.monday, 4)) : t;
  $('exportClass').textContent = S.cls;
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
    if (!res.data || res.data.length < page || start > 20000) break;
    start += page;
  }
  return all;
}
$('exportSubmit').addEventListener('click', async function () {
  const from = $('exportStart').value, to = $('exportEnd').value, mode = $('exportMode').value;
  const btn = $('exportSubmit');
  if (!from || !to) { toast('Выбери обе даты', 'danger'); return; }
  if (from > to) { toast('Дата «С» позже даты «По»', 'danger'); return; }
  btn.disabled = true; btn.textContent = 'Готовлю…';
  try {
    const rows = await fetchRange(from, to, mode);
    let text = 'Домашнее задание · ' + S.cls + '\nПериод: ' + dmyFull(parseYmd(from)) + ' — ' + dmyFull(parseYmd(to)) +
               '\nОтбор: ' + (mode === 'date' ? 'день, на который задано' : 'дата добавления/изменения') + '\n';
    if (!rows.length) text += '\nЗа этот период записей нет.\n';
    let cur = '';
    rows.forEach(function (r) {
      if (r.date !== cur) {
        cur = r.date;
        const d = parseYmd(cur);
        text += '\n=== ' + dmyFull(d) + ', ' + DAYS[(d.getDay() + 6) % 7] + ' ===\n';
      }
      const has = (r.content && r.content.trim()) || safeUrl(r.media_url);
      if (!has) return;
      text += '\n' + r.subject + (r.lesson_index ? ' (' + (r.lesson_index + 1) + '-я группа)' : '') + ':\n';
      if (r.content && r.content.trim()) text += r.content.trim() + '\n';
      if (safeUrl(r.media_url)) text += 'Файл: ' + safeUrl(r.media_url) + '\n';
      if (r.author_name) text += '— ' + r.author_name + (r.updated_at ? ', ' + stamp(r.updated_at) : '') + '\n';
    });
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'HW_' + CLASS_CODE[S.cls] + '_' + from + '_' + to + '.txt';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    closeModal('exportModal');
    toast('Скачано записей: ' + rows.length, 'success');
  } catch (e) { toast(humanError(e), 'danger'); }
  btn.disabled = false; btn.textContent = 'Скачать .txt';
});

let searchTimer = null;
$('searchInput').addEventListener('input', function (e) {
  const v = e.target.value;
  $('searchClear').classList.toggle('hidden', !v);
  clearTimeout(searchTimer);
  searchTimer = setTimeout(function () { S.q = v; render(); }, 220);
});
$('searchClear').addEventListener('click', function () {
  $('searchInput').value = ''; S.q = ''; this.classList.add('hidden'); render();
});
$('prevWeek').addEventListener('click', function () { S.monday = addDays(S.monday, -7); loadWeek(); });
$('nextWeek').addEventListener('click', function () { S.monday = addDays(S.monday, 7); loadWeek(); });
$('todayBtn').addEventListener('click', function () { S.monday = mondayOf(new Date()); loadWeek(); });
$('refreshBtn').addEventListener('click', function () { loadWeek(); toast('Обновляю…', 'warn'); });
$('onlyTodoBtn').addEventListener('click', function () {
  S.onlyTodo = !S.onlyTodo;
  this.classList.toggle('on', S.onlyTodo);
  this.textContent = S.onlyTodo ? 'Показать все' : 'Скрыть выполненные';
  render();
});
$('classSelect').addEventListener('change', function (e) {
  S.cls = e.target.value;
  localStorage.setItem('hw_class', S.cls);
  render(); loadWeek();
});
window.addEventListener('focus', function () {
  if (Object.keys(pendingFiles).length) return;
  if (Date.now() - S.fetchedAt > 60000) loadWeek();
});

(function init() {
  const sel = $('classSelect');
  sel.innerHTML = CLASSES.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('');
  const saved = localStorage.getItem('hw_class');
  S.cls = CLASSES.indexOf(saved) >= 0 ? saved : '9Д';
  sel.value = S.cls;
  S.monday = mondayOf(new Date());
  
  loadSettings();
  updateSettingsUI();
  paintAuth(); render();

  db.auth.getSession().then(function (r) { return refreshUser(r.data.session); })
    .then(function () { render(); loadWeek(); })
    .catch(function () { loadWeek(); });

  db.auth.onAuthStateChange(function (event, session) {
    if (event === 'TOKEN_REFRESHED') return;
    refreshUser(session).then(render);
  });
  /* ================= РЕДАКТИРОВАНИЕ РАСПИСАНИЯ ================= */
let currentEditWeek = null;
let draggedItem = null;
let editState = {}; // хранит изменения до сохранения

$('scheduleEditBtn').addEventListener('click', function () {
  if (!canEdit()) { toast('Нет прав на редактирование расписания', 'danger'); return; }
  currentEditWeek = ymd(S.monday);
  editState = {};
  openScheduleEditModal();
});

function openScheduleEditModal() {
  const container = $('scheduleEditDays');
  container.innerHTML = '';
  
  for (let dayNum = 1; dayNum <= 5; dayNum++) {
    const dayDiv = document.createElement('div');
    dayDiv.className = 'schedule-day-edit';
    dayDiv.dataset.day = dayNum;
    
    const title = document.createElement('div');
    title.className = 'schedule-day-title';
    title.textContent = DAYS[dayNum - 1] + ' (' + dmy(addDays(S.monday, dayNum - 1)) + ')';
    dayDiv.appendChild(title);
    
    const itemsList = document.createElement('div');
    itemsList.className = 'schedule-items-list';
    itemsList.dataset.day = dayNum;
    
    const subjects = SCHEDULE[S.cls][dayNum] || [];
    subjects.forEach(function (subj, idx) {
      const item = createScheduleItem(subj, idx, dayNum);
      itemsList.appendChild(item);
    });
    
    dayDiv.appendChild(itemsList);
    container.appendChild(dayDiv);
    
    // Drag-and-drop для списка
    itemsList.addEventListener('dragover', handleDragOver);
    itemsList.addEventListener('drop', handleDrop);
  }
  
  openModal('scheduleEditModal');
}

function createScheduleItem(subject, position, dayNum) {
  const item = document.createElement('div');
  item.className = 'schedule-item';
  item.draggable = true;
  item.dataset.subject = subject;
  item.dataset.position = position;
  item.dataset.day = dayNum;
  
  // Проверяем, есть ли уже исключение
  const key = dayNum + '_' + position;
  const isCancelled = editState[key] === 'cancelled';
  if (isCancelled) item.classList.add('cancelled');
  
  item.innerHTML = `
    <span class="drag-handle">⋮⋮</span>
    <span class="subj-name">${esc(subject)}</span>
    <button class="cancel-btn" type="button" title="Отменить урок">${isCancelled ? '↺' : '×'}</button>
  `;
  
  item.addEventListener('dragstart', handleDragStart);
  item.addEventListener('dragend', handleDragEnd);
  
  const cancelBtn = item.querySelector('.cancel-btn');
  cancelBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    toggleCancel(subject, position, dayNum, item);
  });
  
  return item;
 }
  function handleDragStart(e) {
  draggedItem = this;
  this.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', '');
}

function handleDragEnd(e) {
  this.classList.remove('dragging');
  document.querySelectorAll('.schedule-item').forEach(item => {
    item.classList.remove('drag-over');
  });
  draggedItem = null;
}

function handleDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
}

function handleDrop(e) {
  e.preventDefault();
  if (!draggedItem) return;
  
  const target = e.target.closest('.schedule-item');
  if (!target || target === draggedItem) return;
  
  const parent = target.parentNode;
  const allItems = Array.from(parent.querySelectorAll('.schedule-item'));
  const draggedIdx = allItems.indexOf(draggedItem);
  const targetIdx = allItems.indexOf(target);
  
  if (draggedIdx < targetIdx) {
    parent.insertBefore(draggedItem, target.nextSibling);
  } else {
    parent.insertBefore(draggedItem, target);
  }
  
  // Обновляем позиции в dataset
  updatePositions(parent);
  
  // Сохраняем новое состояние
  const dayNum = parseInt(parent.dataset.day);
  const newSubjects = Array.from(parent.querySelectorAll('.schedule-item')).map(item => item.dataset.subject);
  editState[dayNum + '_order'] = newSubjects;
}

function updatePositions(parent) {
  const items = parent.querySelectorAll('.schedule-item');
  items.forEach((item, idx) => {
    item.dataset.position = idx;
  });
}
  async function toggleCancel(subject, position, dayNum, itemEl) {
  const key = dayNum + '_' + position;
  
  if (editState[key] === 'cancelled') {
    // Восстанавливаем урок
    editState[key] = null;
    itemEl.classList.remove('cancelled');
    itemEl.querySelector('.cancel-btn').textContent = '×';
    toast('Урок восстановлен', 'success');
  } else {
    // Отменяем урок
    const ok = await askConfirm(
      `Отменить "${subject}" на ${DAYS[dayNum - 1]}?\n` +
      `Если есть ДЗ, оно перенесётся на следующий урок этого предмета.`
    );
    if (!ok) return;
    
    editState[key] = 'cancelled';
    itemEl.classList.add('cancelled');
    itemEl.querySelector('.cancel-btn').textContent = '↺';
    
    // Ищем следующий урок этого предмета
    const nextLesson = findNextLesson(subject, dayNum, position);
    
    if (nextLesson) {
      const date = ymd(addDays(S.monday, dayNum - 1));
      const oldKey = slotKey(date, subject, position);
      const oldRow = S.rows[oldKey];
      
      if (oldRow && (oldRow.content || oldRow.media_url)) {
        const nextDate = ymd(addDays(S.monday, nextLesson.day - 1));
        const payload = {
          class_name: S.cls,
          date: nextDate,
          subject: subject,
          lesson_index: nextLesson.position,
          content: oldRow.content || '',
          media_url: oldRow.media_url || null,
          media_hash: oldRow.media_hash || null
        };
        
        const res = await db.from('homework')
          .upsert(payload, { onConflict: 'class_name,date,subject,lesson_index' });
        
        if (!res.error) {
          // Удаляем старое ДЗ
          await db.from('homework').delete()
            .eq('class_name', S.cls).eq('date', date)
            .eq('subject', subject).eq('lesson_index', position);
          
          toast(`ДЗ перенесено на ${DAYS[nextLesson.day - 1]} (${dmy(addDays(S.monday, nextLesson.day - 1))})`, 'success');
        }
      } else {
        toast('Урок отменён', 'success');
      }
    } else {
      toast('Урок отменён (ДЗ не найдено для переноса)', 'success');
    }
  }
}

function findNextLesson(subject, fromDay, fromPosition) {
  // Ищем в этой неделе
  for (let d = fromDay; d <= 5; d++) {
    const subjects = SCHEDULE[S.cls][d] || [];
    const startPos = (d === fromDay) ? fromPosition + 1 : 0;
    for (let p = startPos; p < subjects.length; p++) {
      if (subjects[p] === subject) {
        const key = d + '_' + p;
        if (editState[key] !== 'cancelled') {
          return { day: d, position: p };
        }
      }
    }
  }
  
  // Ищем в следующей неделе
  for (let d = 1; d <= 5; d++) {
    const subjects = SCHEDULE[S.cls][d] || [];
    for (let p = 0; p < subjects.length; p++) {
      if (subjects[p] === subject) {
        return { day: d, position: p, nextWeek: true };
      }
    }
  }
  
  return null;
      }
  $('scheduleEditSave').addEventListener('click', async function () {
  const btn = this;
  btn.disabled = true;
  btn.textContent = 'Сохраняю...';
  
  try {
    // Сохраняем отменённые уроки
    for (const key in editState) {
      if (editState[key] === 'cancelled') {
        const [dayNum, position] = key.split('_').map(Number);
        const subject = SCHEDULE[S.cls][dayNum][position];
        
        // Проверяем, нет ли уже такого исключения
        const existing = await db.from('schedule_exceptions')
          .select('id')
          .eq('class_name', S.cls)
          .eq('week_start', currentEditWeek)
          .eq('day_of_week', dayNum)
          .eq('original_subject', subject)
          .eq('original_position', position)
          .maybeSingle();
        
        if (!existing.data) {
          const res = await db.from('schedule_exceptions').insert({
            class_name: S.cls,
            week_start: currentEditWeek,
            day_of_week: dayNum,
            original_subject: subject,
            original_position: position,
            action: 'cancel',
            created_by: S.user.id
          });
          
          if (res.error) throw res.error;
          
          // Записываем в журнал
          await db.from('schedule_changes_log').insert({
            class_name: S.cls,
            action_type: 'cancel',
            subject: subject,
            week_start: currentEditWeek,
            day_of_week: dayNum,
            old_position: position,
            affected_homework: true,
            changed_by: S.user.id
          });
        }
      }
    }
    
    closeModal('scheduleEditModal');
    await loadWeek();
    toast('Расписание обновлено', 'success');
  } catch (e) {
    toast(humanError(e), 'danger');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Сохранить';
  }
});
  /* ================= ЖУРНАЛ ИЗМЕНЕНИЙ ================= */
$('changesLogBtn').addEventListener('click', async function () {
  openModal('changesLogModal');
  await loadChangesLog();
});

async function loadChangesLog() {
  const container = $('changesLogList');
  container.innerHTML = '<div class="text-center">Загрузка...</div>';
  
  const res = await db.from('schedule_changes_log')
    .select('*')
    .eq('class_name', S.cls)
    .order('changed_at', { ascending: false })
    .limit(50);
  
  if (res.error) {
    container.innerHTML = '<div class="err">Ошибка загрузки: ' + esc(res.error.message) + '</div>';
    return;
  }
  
  if (!res.data || res.data.length === 0) {
    container.innerHTML = '<div class="empty">История изменений пуста</div>';
    return;
  }
  
  container.innerHTML = '';
  
  for (const entry of res.data) {
    const div = document.createElement('div');
    div.className = 'change-entry';
    
    const actionLabels = {
      'cancel': 'Отмена урока',
      'move': 'Перенос',
      'swap': 'Замена',
      'restore': 'Восстановление'
    };
    
    const authorName = await getUserName(entry.changed_by);
    const time = stamp(entry.changed_at);
    const weekLabel = 'Неделя с ' + dmy(parseYmd(entry.week_start));
    
    div.innerHTML = `
      <div class="change-header">
        <span class="change-author">${esc(authorName)}</span>
        <span class="change-time">${time}</span>
      </div>
      <div class="change-desc">
        <span class="change-action ${entry.action_type}">${actionLabels[entry.action_type] || entry.action_type}</span>
        ${esc(entry.subject)} на ${DAYS[entry.day_of_week - 1]}<br>
        <span style="color:var(--dim);font-size:11px">${weekLabel}</span>
        ${entry.affected_homework ? ' · ДЗ перенесено' : ''}
      </div>
    `;
    
    container.appendChild(div);
  }
}

async function getUserName(userId) {
  if (!userId) return 'Неизвестно';
  const res = await db.from('profiles')
    .select('display_name,email')
    .eq('id', userId)
    .maybeSingle();
  if (res.data) return res.data.display_name || res.data.email.split('@')[0];
  return 'Неизвестно';
          }
})();
