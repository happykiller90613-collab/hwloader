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
  englishGroup: null, informaticsGroup: null, theme: 'dark',
  scheduleExceptions: {}
};
const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const dmy = (d) => pad(d.getDate()) + '.' + pad(d.getMonth() + 1);
const dmyFull = (d) => dmy(d) + '.' + d.getFullYear();
function addDays(d, n) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
function mondayOf(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return addDays(x, -((x.getDay() + 6) % 7)); }
function parseYmd(s) { const p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function stamp(iso) { if (!iso) return ''; const d = new Date(iso); return dmyFull(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
