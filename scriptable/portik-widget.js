// Портик: виджеты для Scriptable. В настройках виджета в поле Parameter напиши один из вариантов:
//   quote      цитата дня                 exercise   упражнение дня
//   virtue     грань добродетели дня      doctrine   основоположение дня
//   harbor     пристань дня, школа        ritual     утром вопросы утра, вечером вопросы вечера
//   life:1996-03-14:80:16:120             жизнь в неделях: дата рождения, горизонт лет, часов бодрствования, минут в день на пустое
//   memento:1996-03-14:80                 memento mori
// Эти виджеты берут данные с сайта один раз и кэшируют, дальше работают офлайн.
// Виджеты ниже читают последнюю резервную копию Портика. Сохрани копию из приложения
// (Дневник, Резервная копия) в Файлы, в папку iCloud Drive/Scriptable. Чем свежее копия, тем точнее.
//   level      уровень, опыт, серия       exp        активные эксперименты с таймерами
//   fig        фигурка отказа, которая заливается: время без срыва и следующий рубеж.
//              fig:кальян возьмет эксперимент, в названии которого есть «кальян». Любой размер и круглый на экране блокировки
//   today      сводка: серия, уровень, пустое за сегодня, принцип дня
//   word       слово дня из твоего словаря
//   principle  принцип дня из цитадели

// Экран блокировки: те же параметры работают в виджетах Scriptable на экране блокировки.
//   прямоугольный: текст в 2-3 строки; круглый: кольцо прогресса (life, memento, level, exp, today);
//   строка над часами: одна фраза.
const SITE_RAW = 'https://dboichenko1.github.io/portic/'; // адрес твоего Портика: если сайт у тебя свой, впиши его
/* берем только адрес сайта: без ?параметров, #якоря и имени страницы вроде w.html или index.html; точку в имени хоста или папки (ivan.github.io, portik.v2) не трогаем */
const SITE = SITE_RAW.trim().replace(/[?#].*$/, '').replace(/(\/\/[^\/]+\/(?:[^\/]*\/)*)[^\/]*\.html?$/i, '$1').replace(/\/+$/, '') + '/';
const VERSION = 'виджет v13';

const param = (args.widgetParameter || 'quote').trim();
/* iOS пишет первое слово с заглавной и оставляет пробелы после двоеточия: Quote и life: 1996-03-14 значат то же самое */
const parts = param.split(':').map(s => s.trim());
const kind = (parts[0] || 'quote').toLowerCase();
const fam = config.widgetFamily || 'medium';

const bg = Color.dynamic(new Color('#F5F5F2'), new Color('#000000'));
const ink = Color.dynamic(new Color('#000000'), new Color('#FFFFFF'));
const stone = Color.dynamic(new Color('#6B6A64'), new Color('#9A9992'));
const rule = Color.dynamic(new Color('#DAD9D3'), new Color('#2C2C2A'));
const accent = Color.dynamic(new Color('#6E2B3A'), new Color('#D58C99'));
const green = Color.dynamic(new Color('#2F6A57'), new Color('#88C2AC'));
const serif = size => new Font('Georgia', size);
const serifItalic = size => new Font('Georgia-Italic', size);

function dayIdx(){ const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); }
/* выбор на день: шаг взаимно простой с длиной списка, поэтому за один круг показывается все и ничего не повторяется */
function dailyPick(len, day, salt){
  if (len <= 1) return 0;
  const g = (x, y) => y ? g(y, x % y) : x;
  let a = Math.max(1, Math.round(len * 0.618)); while (g(a, len) !== 1) a++;
  return ((a * day + salt) % len + len) % len;
}
function plural(n, a, b, c){ const m10 = n % 10, m100 = n % 100; if (m10 === 1 && m100 !== 11) return a; if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return b; return c; }
function fmtNum(n){ return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
function fmtDec(n){ return String(Math.round(n * 10) / 10).replace('.', ','); }
function yearsWord(x){ const r = Math.round(x * 10) / 10; return r % 1 !== 0 ? fmtDec(r) + ' года' : r + ' ' + plural(r, 'год', 'года', 'лет'); }
function parseDate(k){ const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k || ''); if (!m) return null; const d = new Date(+m[1], +m[2] - 1, +m[3]); return isNaN(d.getTime()) ? null : d; }
function todayKey(){ const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function fmtMin(m){ m = Math.max(0, Math.round(m)); const h = Math.floor(m / 60), mm = m % 60; return h ? h + ' ч' + (mm ? ' ' + mm + ' мин' : '') : mm + ' мин'; }
function fmtElapsed(ms){ ms = Math.max(0, ms); const d = Math.floor(ms / 86400000), h = Math.floor(ms % 86400000 / 3600000), m = Math.floor(ms % 3600000 / 60000); if (d > 0) return d + ' ' + plural(d, 'день', 'дня', 'дней') + ' ' + h + ' ч'; if (h > 0) return h + ' ч ' + m + ' мин'; return m + ' мин'; }
function firstSentence(t){ const m = /^(.*?[.!?])(\s|$)/.exec(t || ''); return m ? m[1] : (t || ''); }

let LAST_ERR = '';
async function fetchText(url){
  const req = new Request(url); req.timeoutInterval = 10;
  const txt = await req.loadString();
  const code = req.response ? req.response.statusCode : 0;
  if (code !== 200) throw new Error('HTTP ' + code + ' ' + url);
  return txt;
}
async function loadData(){
  const fm = FileManager.local();
  const path = fm.joinPath(fm.documentsDirectory(), 'portik-w.json');
  if (/\/\/(ник|nick|USERNAME)\./i.test(SITE)){ /* только сам шаблон: адрес вроде nickolay.github.io настоящий */ LAST_ERR = 'в SITE остался шаблон, впиши свой адрес'; }
  else {
    try {
      const d = JSON.parse(await fetchText(SITE + 'w.json'));
      if (d && d.quotes && d.exs){ fm.writeString(path, JSON.stringify(d)); return d; }
      throw new Error('w.json без данных');
    } catch (e) { LAST_ERR = 'w.json: ' + String(e.message || e); }
    try {
      const html = await fetchText(SITE + 'w.js');
      const m = /const D = (\{[\s\S]*?\});\n/.exec(html);
      if (m){ const d = JSON.parse(m[1]); if (d && d.quotes && d.exs){ /* в w.js только цитаты и упражнения: полный кэш из w.json не затираем и берем его */ try { const c = JSON.parse(fm.readString(path)); if (c && c.virtues && c.doctrines && c.harbors) return c; } catch (e) {} fm.writeString(path, JSON.stringify(d)); return d; } }
      LAST_ERR += '; w.js без данных';
    } catch (e) { LAST_ERR += '; w.js: ' + String(e.message || e); }
  }
  if (fm.fileExists(path)){ try { const d = JSON.parse(fm.readString(path)); if (d && d.quotes){ return d; } } catch (e) {} }
  return null;
}
async function loadBackup(){
  const managers = [];
  try { managers.push(FileManager.iCloud()); } catch (e) {}
  managers.push(FileManager.local());
  let best = null;
  for (const fm of managers){
    let dir; try { dir = fm.documentsDirectory(); } catch (e) { continue; }
    let names = []; try { names = fm.listContents(dir); } catch (e) { continue; }
    for (const n of names){
      if (!/^portik-\d{4}-\d{2}-\d{2}.*\.json$/i.test(n)) continue;
      const p = fm.joinPath(dir, n);
      let mod = 0; try { mod = fm.modificationDate(p).getTime(); } catch (e) {}
      if (!best || mod > best.mod || (mod === best.mod && n > best.n)) best = { fm, p, n, mod };
    }
  }
  if (!best) return null;
  try { if (best.fm.isFileStoredIniCloud && best.fm.isFileStoredIniCloud(best.p) && !best.fm.isFileDownloaded(best.p)) await best.fm.downloadFileFromiCloud(best.p); } catch (e) {}
  try { const d = JSON.parse(best.fm.readString(best.p)); d.__file = best.n; return d; } catch (e) { LAST_ERR = 'не прочитался ' + best.n; return null; }
}

const w = new ListWidget();
w.backgroundColor = bg;
w.setPadding(14, 16, 14, 16);
w.url = SITE;

function kicker(t){ const k = w.addText(t); k.font = Font.regularSystemFont(11); k.textColor = stone; w.addSpacer(6); }
function big(t, size, lines){ const x = w.addText(t); x.font = serif(size); x.textColor = ink; x.minimumScaleFactor = 0.6; if (lines) x.lineLimit = lines; return x; }
function body(t, lines){ const x = w.addText(t); x.font = Font.regularSystemFont(13); x.textColor = ink; x.lineLimit = lines || 3; x.minimumScaleFactor = 0.8; return x; }
function small(t, lines){ const x = w.addText(t); x.font = Font.regularSystemFont(12); x.textColor = stone; x.minimumScaleFactor = 0.7; if (lines) x.lineLimit = lines; return x; }
function cite(t){ const c = w.addText(t); c.font = serifItalic(12); c.textColor = stone; c.lineLimit = 1; c.minimumScaleFactor = 0.7; return c; }
function noData(msg){
  kicker('Портик, ' + VERSION); big('Нет данных', 18); small(msg, 2);
  const site = w.addText('SITE: ' + SITE); site.font = Font.regularSystemFont(11); site.textColor = stone; site.lineLimit = 1; site.minimumScaleFactor = 0.6;
  if (LAST_ERR){ const er = w.addText(LAST_ERR); er.font = Font.regularSystemFont(11); er.textColor = accent; er.lineLimit = 4; er.minimumScaleFactor = 0.7; }
  if (!config.runsInWidget) console.log('SITE=' + SITE + '\n' + LAST_ERR);
}
function bar(frac, color){
  const W = fam === 'small' ? 130 : 300, H = 6;
  const ctx = new DrawContext(); ctx.size = new Size(W, H); ctx.opaque = false; ctx.respectScreenScale = true;
  ctx.setFillColor(rule); ctx.fillRect(new Rect(0, 0, W, H));
  ctx.setFillColor(color || accent); ctx.fillRect(new Rect(0, 0, Math.max(2, Math.round(W * Math.max(0, Math.min(1, frac)))), H));
  const img = w.addImage(ctx.getImage()); img.leftAlignImage();
}
/* exportedAt в UTC (toISOString), а todayKey местный: сравниваем местные даты, иначе копия за сегодня ночью к востоку от Гринвича выглядит вчерашней */
function stale(d){ const x = new Date(d && d.exportedAt || NaN), k = isNaN(x) ? '' : x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); return k && k !== todayKey() ? ' по копии от ' + k.slice(8, 10) + '.' + k.slice(5, 7) : ''; }

const dataKinds = ['quote', 'exercise', 'virtue', 'doctrine', 'harbor'];
/* если в копии Портика есть цитаты по твоему изданию, цитата дня берется оттуда */
function swapEdition(q, map){ const c = map && map[q.t.slice(0, 60)]; return c ? { t: c.t, r: q.r + ' (' + c.b + ')' } : q; }
async function ownEdition(q){ try { const B = await loadBackup(); return B && B.summary && B.summary.qsrc ? swapEdition(q, B.summary.qsrc) : q; } catch (e) { return q; } }
/* данные могли прийти урезанными (из w.js или старого кэша): граней, учений и пристаней в них может не быть */
function hasKind(D){ const k = { virtue: 'virtues', doctrine: 'doctrines', harbor: 'harbors' }[kind]; return !!D && (!k || !!(D[k] && D[k].length)); }
const backupKinds = ['level', 'exp', 'today', 'word', 'principle', 'fig'];
const ACC = /^accessory/.test(fam);

/* ---------- экран блокировки ---------- */
function lifeNums(){
  const b = parseDate(parts[1]); if (!b || b > new Date()) return null; // дата в будущем, скорее опечатка: как в приложении, считаем, что ее нет
  const L = Math.max(40, Math.min(110, Number(parts[2]) || 80));
  const now = new Date(); const ageDays = (now - b) / 86400000, ageYears = ageDays / 365.25;
  let y = now.getFullYear() - b.getFullYear(), m = now.getMonth() - b.getMonth(); if (now.getDate() < b.getDate()) m--; if (m < 0){ y--; m += 12; }
  const total = L * 52, lived = Math.min(total, Math.floor(ageYears * 52));
  return { y, m, L, ageDays: Math.floor(ageDays), total, lived, rem: total - lived, frac: lived / total }; // целые дни, как в приложении и portik-life.js: fmtNum округлял бы после полудня вверх
}
function initials(t){ return String(t || '').replace(/[«»"“”.,:]/g, '').trim().slice(0, 1).toUpperCase() || '·'; }
function accModel(kind, D, B){
  const S = B && B.summary;
  const need = t => ({ inline: t, title: 'Портик', lines: [t], ring: { frac: 0, big: '?', label: 'нет данных' } });
  if (kind === 'quote'){ if (!D) return need('нет данных'); const q = B && B.summary && B.summary.qsrc ? swapEdition(D.quotes[dailyPick(D.quotes.length, dayIdx(), 7)], B.summary.qsrc) : D.quotes[dailyPick(D.quotes.length, dayIdx(), 7)]; return { inline: q.t, title: null, lines: [q.t], small: q.r, ring: { frac: 0, big: initials(q.r), label: 'цитата' } }; }
  if (kind === 'exercise'){ if (!D) return need('нет данных'); const e = D.exs[dailyPick(D.exs.length, dayIdx(), 5)]; return { inline: 'Упр.: ' + e.title, title: 'Упражнение дня', lines: [e.title], small: e.who, ring: { frac: 0, big: initials(e.title), label: 'упр.' } }; }
  if (kind === 'virtue'){ if (!D) return need('нет данных'); const v = D.virtues[dayIdx() % D.virtues.length]; const sb = v.sub[Math.floor(dayIdx() / 4) % v.sub.length]; return { inline: 'Грань дня: ' + v.name, title: 'Грань дня', lines: [v.name + ', ' + sb.name.toLowerCase()], small: sb.modern, ring: { frac: 0.25 * (D.virtues.indexOf(v) + 1), big: initials(v.name), label: 'грань' /* название («справедливость») в кольцо не помещается, остается первая буква */ } }; }
  if (kind === 'doctrine'){ if (!D) return need('нет данных'); const d = D.doctrines[dayIdx() % D.doctrines.length]; return { inline: d.title, title: d.title, lines: [d.short], ring: { frac: 0, big: initials(d.title), label: 'учение' } }; }
  if (kind === 'harbor'){ if (!D) return need('нет данных'); const h = D.harbors[(dayIdx() * 11) % D.harbors.length]; return { inline: 'Пристань: ' + h.name, title: h.name, lines: [h.theses[dayIdx() % Math.max(1, h.theses.length)] || h.summary], ring: { frac: 0, big: initials(h.name), label: 'пристань' } }; }
  if (kind === 'ritual'){ const ev = new Date().getHours() >= 15; return { inline: ev ? 'Вечер: что сделал хорошо?' : 'Утро: что может пойти не так?', title: ev ? 'Вечерний разбор' : 'Утренняя подготовка', lines: ev ? ['Что сделал хорошо?', 'Где оступился?'] : ['Что может пойти не так?', 'Что в моей власти?'], ring: { frac: new Date().getHours() / 24, big: ev ? 'В' : 'У', label: ev ? 'вечер' : 'утро' } }; }
  if (kind === 'life' || kind === 'memento'){
    const n = lifeNums(); if (!n) return need('нет даты рождения');
    const age = n.y + ' ' + plural(n.y, 'год', 'года', 'лет') + (n.m ? ' ' + n.m + ' мес' : '');
    if (kind === 'life') return { inline: age + ', прожито ' + Math.round(n.frac * 100) + '%', title: 'Жизнь в неделях', lines: [fmtNum(n.lived) + ' из ' + fmtNum(n.total) + ' недель'], bar: n.frac, ring: { frac: n.frac, big: Math.round(n.frac * 100) + '%', label: 'жизни' } };
    return { inline: 'Memento mori: ' + fmtNum(n.ageDays) + ' дн.', title: 'Memento mori', lines: [fmtNum(n.ageDays) + ' ' + plural(Math.floor(n.ageDays), 'день прожит', 'дня прожито', 'дней прожито'), 'впереди ' + fmtNum(n.rem) + ' ' + plural(n.rem, 'неделя', 'недели', 'недель')], ring: { frac: n.frac, big: n.rem > 9999 ? Math.round(n.rem / 1000) + 'к' : String(n.rem), label: 'недель' } };
  }
  if (!S) return need('нет копии');
  if (kind === 'level') return { inline: 'Ур. ' + S.level + ', серия ' + S.streak + ' дн.', title: S.levelName, lines: [S.xp + ' XP, уровень ' + S.level, 'серия ' + S.streak + ' ' + plural(S.streak, 'день', 'дня', 'дней')], bar: S.frac, ring: { frac: S.frac, big: String(S.level), label: 'уровень' } };
  if (kind === 'today') return { inline: 'Серия ' + S.streak + ', пустое ' + fmtMin(S.wasteDay === todayKey() ? S.todayWaste : 0), title: 'Портик', lines: ['серия ' + S.streak + ', уровень ' + S.level, 'пустое сегодня ' + fmtMin(S.wasteDay === todayKey() ? S.todayWaste : 0)], ring: { frac: Math.min(1, S.streak / 30), big: String(S.streak), label: 'дней' } };
  if (kind === 'exp'){
    const e = (S.exps || [])[0];
    if (!e) return { inline: 'Экспериментов нет', title: 'Эксперименты', lines: ['активных нет'], ring: { frac: 0, big: '0', label: 'эксп.' } };
    const days = e.type === 'avoid' ? Math.floor((Date.now() - e.anchor) / 86400000) : e.streak;
    const frac = expFrac(e);
    return { inline: e.title + ': ' + (e.type === 'avoid' ? fmtElapsed(Date.now() - e.anchor) : 'серия ' + e.streak), title: e.title, lines: [e.type === 'avoid' ? fmtElapsed(Date.now() - e.anchor) : 'серия ' + e.streak + ' ' + plural(e.streak, 'день', 'дня', 'дней')], bar: frac, ring: { frac, big: String(days), label: 'дней' } };
  }
  if (kind === 'fig'){
    const e = pickFigExp(S);
    if (!e) return { inline: 'Экспериментов нет', title: 'Эксперименты', lines: ['активных нет'], ring: { frac: 0, big: '0', label: 'эксп.' } };
    return { inline: e.title + ': ' + figTime(e), title: e.title, lines: [figTime(e), figSub(e)], bar: expFrac(e), fig: { f: figOf(e), lv: expFrac(e), stg: expMileInfo(e).passed }, ring: { frac: expFrac(e), big: '', label: '' } };
  }
  if (kind === 'word'){ const ws = wordList(B); if (!ws.length) return need('словарь пуст'); const x = ws[(dayIdx() * 13) % ws.length]; return { inline: x.term + ': ' + (x.tr || ''), title: x.term, lines: [x.tr || x.def || ''], ring: { frac: 0, big: initials(x.term), label: 'слово' } }; }
  if (kind === 'principle'){ const ps = (S.principles || []).filter(Boolean); if (!ps.length) return need('принципов нет'); const pr = ps[dayIdx() % ps.length]; return { inline: pr, title: null, lines: [pr], ring: { frac: 0, big: 'П', label: 'принцип' } }; }
  return need('параметр?');
}
/* слово дня выбирается из всего словаря, как в приложении: в копии он лежит целиком (dict), а в сводке только последние 40 слов */
function wordList(B){ const S = (B && B.summary) || {}; return ((B && Array.isArray(B.dict) && B.dict.length ? B.dict : S.words) || []).filter(x => x && x.term); }
/* Как в приложении: с целью доля цели, без срока доля пути до следующего рубежа (1, 3, 7, 14 ... 365 дней, дальше каждый год). */
const EXP_MILES = [1, 3, 7, 14, 21, 30, 45, 60, 90, 120, 150, 180, 240, 300, 365];
function expFrac(e){
  const d = e.type === 'avoid' ? Math.max(0, (Date.now() - e.anchor) / 86400000) : e.streak;
  /* как expProgress в приложении: у отказа в цель идут полные сутки без срыва и вне пауз. clean это чистое время на момент копии (okAt), к нему добавляем прошедшее с тех пор.
     В копии из старой версии приложения clean нет: считаем по-старому, начатыми днями */
  if (e.target){
    const di = t => { const x = new Date(t); return Math.floor(Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 86400000); };
    const done = e.type !== 'avoid' ? e.okDays : typeof e.clean === 'number' ? Math.floor(e.clean + (e.okAt ? Math.max(0, Date.now() - e.okAt) / 86400000 : 0) + 1e-9) : Math.max(e.okDays + (e.okAt ? di(Date.now()) - di(e.okAt) : 0), Math.floor(d));
    return Math.min(1, done / e.target);
  }
  let prev = 0, next = 0;
  for (const m of EXP_MILES){ if (d < m){ next = m; break; } prev = m; }
  if (!next){ prev = Math.floor(d / 365) * 365; next = prev + 365; }
  if (e.type === 'do' && figOf(e).id !== 'lungs' && d > 0 && d === prev) return 1; /* в день рубежа фигурка привычки полная, см. expLevel в приложении */
  return Math.min(1, Math.max(0, (d - prev) / (next - prev)));
}

/* ---------- фигурка эксперимента: те же контуры, что в приложении (app.js, EXP_FIGS) ---------- */
const EXP_FIGS = [
  { id:'column', n:'Колонна', top:18, bottom:106, body:'M18 18H102V30H88V94H98V106H22V94H32V30H18Z', decor:'M46 34V90M60 34V90M74 34V90M28 24H92' },
  { id:'lungs', n:'Легкие', top:32, bottom:110, body:'M52 34C40 30 22 44 16 70C10 96 14 110 30 110C42 110 52 104 54 92V40C54 36 53 34 52 34ZM68 34C80 30 98 44 104 70C110 96 106 110 90 110C78 110 68 104 66 92V40C66 36 67 34 68 34Z', decor:'M60 8V44M60 44Q54 48 48 58M60 44Q66 48 72 58M36 62Q30 74 32 88M84 62Q90 74 88 88' },
  { id:'hookah', n:'Кальян', top:8, bottom:112, body:'M44 8H76L68 20H64V66C82 70 92 82 92 94C92 106 80 112 60 112C40 112 28 106 28 94C28 82 38 70 56 66V20H52Z', decor:'M40 26H80M64 46C90 40 108 58 104 92M100 92H108' },
  { id:'heart', n:'Сердце', top:16, bottom:106, body:'M60 106C30 86 12 70 12 46C12 28 26 16 40 16C50 16 56 22 60 30C64 22 70 16 80 16C94 16 108 28 108 46C108 70 90 86 60 106Z', decor:'' },
  { id:'mountain', n:'Гора', top:24, bottom:108, body:'M8 108L44 42L56 58L74 24L112 108Z', decor:'M74 24V8L86 12L74 16M65 44L70 48L75 42L80 47L84 43' },
  { id:'shield', n:'Щит', top:10, bottom:110, body:'M60 10L102 24V56C102 82 84 100 60 110C36 100 18 82 18 56V24Z', decor:'M42 84L60 40L78 84' },
  { id:'sprout', n:'Росток', top:40, bottom:112, body:'M36 82H84L78 112H42ZM58 80C40 78 30 62 32 46C48 46 58 60 58 80ZM62 72C62 54 74 40 92 40C92 58 80 72 62 72Z', decor:'M60 82V64' },
  { id:'book', n:'Книга', top:18, bottom:106, body:'M60 28C46 20 28 18 12 22V100C28 96 46 98 60 106C74 98 92 96 108 100V22C92 18 74 20 60 28Z', decor:'M60 28V106M22 34C34 32 44 34 52 38M22 48C34 46 44 48 52 52M68 38C76 34 86 32 98 34M68 52C76 48 86 46 98 48' },
  { id:'cup', n:'Чашка', top:40, bottom:106, body:'M24 40H88V78C88 96 76 106 56 106C36 106 24 96 24 78Z', decor:'M88 50C104 50 106 74 88 76M44 30C40 24 48 20 44 12M60 30C56 24 64 20 60 12M76 30C72 24 80 20 76 12M14 112H98' },
  { id:'glass', n:'Бокал', top:12, bottom:66, body:'M34 12H86C88 40 80 62 60 66C40 62 32 40 34 12Z', decor:'M60 66V106M42 108H78' },
  { id:'phone', n:'Телефон', top:8, bottom:112, body:'M42 8H78Q90 8 90 20V100Q90 112 78 112H42Q30 112 30 100V20Q30 8 42 8Z', decor:'M54 16H66M56 104H64' },
  { id:'drop', n:'Капля', top:8, bottom:110, body:'M60 8C60 8 26 50 26 76C26 96 42 110 60 110C78 110 94 96 94 76C94 50 60 8 60 8Z', decor:'M44 80C44 90 50 96 58 98' }
];
const EXP_FIG_GUESS = [
  [/кальян|кур(ю|ить|ени|ение|ева)|сигар|никот|вейп|табак|smok|hookah/i, 'lungs'],
  [/кофе|чай|энергетик|coffee/i, 'cup'],
  [/алког|вин[оа]|пив|спиртн|бухл|alcohol/i, 'glass'],
  [/соцсет|телефон|новост|инстаграм|тикток|ютуб|youtube|экран|игр|скролл/i, 'phone'],
  [/сахар|сладк|десерт|sugar/i, 'heart'],
  [/книг|чтени|читать|страниц/i, 'book'],
  [/душ|вод[аыу]|плава/i, 'drop'],
  [/спорт|бег|отжим|зарядк|пешком|шаг|трениров|подъем/i, 'mountain'],
  [/жалоб|гнев|спор|руга|крик/i, 'shield']
];
function figOf(e){
  const byId = EXP_FIGS.find(f => f.id === e.fig); if (byId) return byId;
  const hit = EXP_FIG_GUESS.find(g => g[0].test(e.title || ''));
  return EXP_FIGS.find(f => f.id === (hit ? hit[1] : (e.type === 'do' ? 'sprout' : 'column')));
}
/* SVG-путь (M H V L C Q Z, абсолютные) в многоугольники: кривые раскладываются на отрезки */
function figPolys(d){
  const t = d.match(/[MHVLCQZ]|-?\d*\.?\d+/g) || []; const polys = []; let cur = null, x = 0, y = 0, i = 0, cmd = '';
  const num = () => Number(t[i++]);
  while (i < t.length){
    if (/[A-Z]/.test(t[i])) cmd = t[i++];
    if (cmd === 'M'){ x = num(); y = num(); cur = [[x, y]]; polys.push(cur); cmd = 'L'; }
    else if (cmd === 'L'){ x = num(); y = num(); cur.push([x, y]); }
    else if (cmd === 'H'){ x = num(); cur.push([x, y]); }
    else if (cmd === 'V'){ y = num(); cur.push([x, y]); }
    else if (cmd === 'C'){ const a = [num(), num(), num(), num(), num(), num()]; for (let k = 1; k <= 16; k++){ const s = k / 16, u = 1 - s; cur.push([u*u*u*x + 3*u*u*s*a[0] + 3*u*s*s*a[2] + s*s*s*a[4], u*u*u*y + 3*u*u*s*a[1] + 3*u*s*s*a[3] + s*s*s*a[5]]); } x = a[4]; y = a[5]; }
    else if (cmd === 'Q'){ const a = [num(), num(), num(), num()]; for (let k = 1; k <= 12; k++){ const s = k / 12, u = 1 - s; cur.push([u*u*x + 2*u*s*a[0] + s*s*a[2], u*u*y + 2*u*s*a[1] + s*s*a[3]]); } x = a[2]; y = a[3]; }
    else if (cmd === 'Z'){ if (cur && cur.length){ x = cur[0][0]; y = cur[0][1]; } cmd = ''; }
    else i++;
  }
  return polys;
}
/* оставить часть многоугольника, где y между y0 и y1 (Сазерленд — Ходжман по двум прямым) */
function clipY(poly, y0, y1){
  const cut = (pts, keep, yy) => { const out = []; for (let k = 0; k < pts.length; k++){ const a = pts[k], b = pts[(k + 1) % pts.length], ia = keep(a[1]), ib = keep(b[1]); if (ia) out.push(a); if (ia !== ib){ const s = (yy - a[1]) / (b[1] - a[1]); out.push([a[0] + (b[0] - a[0]) * s, yy]); } } return out; };
  return cut(cut(poly, v => v >= y0, y0), v => v <= y1, y1);
}
const LUNG_FX = { smoke: [[32, 60], [88, 72], [42, 76], [78, 100], [26, 88], [94, 88], [38, 100], [74, 62], [46, 62], [82, 60], [30, 72], [90, 78]], air: [[36, 66], [84, 66], [44, 90], [76, 90], [24, 78], [96, 78], [40, 52], [80, 52], [34, 96], [86, 96]], c0: [0x6F, 0x6A, 0x66], c1: [0xEE, 0x9A, 0x93], stages: 15 };
function lungTone(stage){ const t = Math.pow(Math.min(1, stage / LUNG_FX.stages), 0.8); return '#' + LUNG_FX.c0.map((v, i) => Math.round(v + (LUNG_FX.c1[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
function lungLook(stage){ const t = Math.min(1, stage / LUNG_FX.stages); return { cur: lungTone(stage), next: lungTone(stage + 1), smoke: Math.max(0, 12 - stage * 2), air: Math.min(10, stage), amp: (1.015 + 0.045 * t).toFixed(3), dur: (6 - 2 * t).toFixed(1), glow: stage >= 9 }; }
/* part: 'fill' только заливка, 'line' только контур (белый, его красит tintColor под тему), иначе все белым для экрана блокировки.
   Тему внутри картинки не определяем: Device.isUsingDarkAppearance() в виджете врет, и контур выходил черным по черному. */
function figImage(f, level, px, mono, part, stage){
  const line = new Color('#FFFFFF', 1);
  const ctx = new DrawContext(); ctx.size = new Size(px, px); ctx.opaque = false; ctx.respectScreenScale = true;
  const k = px / 120, P = (x, y) => new Point(x * k, y * k);
  const path = polys => { const p = new Path(); polys.forEach(pl => { if (pl.length < 3) return; p.move(P(pl[0][0], pl[0][1])); pl.slice(1).forEach(q => p.addLine(P(q[0], q[1]))); p.closeSubpath(); }); return p; };
  const body = figPolys(f.body), lv = Math.max(0, Math.min(1, level || 0)), top = f.bottom - (f.bottom - f.top) * lv;
  if (f.id === 'lungs' && part !== 'line'){
    /* легкие: ткань текущего этапа сверху, следующего снизу до уровня lv, дым и воздух по этапу */
    const L = lungLook(stage || 0), hx = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
    const a = hx(L.cur), b = hx(L.next), n = 26, hh = (f.bottom - f.top) / n, edge = f.bottom - (f.bottom - f.top) * lv;
    for (let j = 0; j < n; j++){
      const y0 = f.top + j * hh, s = Math.max(0, Math.min(1, ((y0 + hh / 2) - (edge - 5)) / 10));
      const rgb = a.map((v, i) => Math.round(v + (b[i] - v) * s));
      ctx.setFillColor(mono ? new Color('#FFFFFF', 0.2 + 0.4 * Math.min(1, (stage || 0) / LUNG_FX.stages)) : new Color('#' + rgb.map(v => v.toString(16).padStart(2, '0')).join(''), 1));
      if (mono){ ctx.addPath(path(body)); ctx.fillPath(); break; }
      ctx.addPath(path(body.map(pl => clipY(pl, y0 - 0.3, y0 + hh + 0.3)))); ctx.fillPath();
    }
    if (!mono){ ctx.setFillColor(new Color('#3B3734', 0.55)); LUNG_FX.smoke.slice(0, L.smoke).forEach((p, i) => { const r = (3 + i % 3) * k; ctx.fillEllipse(new Rect(p[0] * k - r, p[1] * k - r, 2 * r, 2 * r)); }); }
    ctx.setFillColor(new Color('#FFFFFF', 0.85)); LUNG_FX.air.slice(0, L.air).forEach((p, i) => { const r = (1.6 + i % 2 * 0.8) * k; ctx.fillEllipse(new Rect(p[0] * k - r, p[1] * k - r, 2 * r, 2 * r)); });
  } else if (lv > 0 && part !== 'line'){
    const c1 = [0xA8, 0xE0, 0xC6], c2 = [0x2A, 0x7A, 0x5C];
    const n = mono ? 1 : 10, h = (f.bottom + 2 - top) / n;
    for (let b = 0; b < n; b++){
      const s = b / (n - 1), rgb = c1.map((v, j) => Math.round(v + (c2[j] - v) * s));
      ctx.setFillColor(mono ? new Color('#FFFFFF', 0.55) : new Color('#' + rgb.map(v => v.toString(16).padStart(2, '0')).join(''), 1));
      ctx.addPath(path(body.map(pl => clipY(pl, top + b * h - 0.3, top + (b + 1) * h + 0.3)))); ctx.fillPath();
    }
  }
  if (part === 'fill') return ctx.getImage();
  ctx.setStrokeColor(line); ctx.setLineWidth(3.2 * k); ctx.addPath(path(body)); ctx.strokePath();
  if (f.decor){
    ctx.setLineWidth(2.2 * k);
    f.decor.split(/(?=M)/).forEach(seg => { figPolys(seg).forEach(pl => { const p = new Path(); p.move(P(pl[0][0], pl[0][1])); pl.slice(1).forEach(q => p.addLine(P(q[0], q[1]))); ctx.addPath(p); ctx.strokePath(); }); });
  }
  return ctx.getImage();
}
/* заливка фоном стека, поверх контур, перекрашенный в цвет текста текущей темы */
function figView(parent, f, lv, px, show, stg){
  const st = parent.addStack(); st.size = new Size(show, show); st.setPadding(0, 0, 0, 0);
  st.backgroundImage = figImage(f, lv, px, false, 'fill', stg);
  const im = st.addImage(figImage(f, lv, px, false, 'line', stg)); im.imageSize = new Size(show, show); im.tintColor = ink;
  return st;
}
function pickFigExp(S){
  const list = (S && S.exps) || [], q = (parts.slice(1).join(':') || '').trim().toLowerCase();
  return (q && list.find(e => (e.title || '').toLowerCase().includes(q))) || list.find(e => e.type === 'avoid') || list[0] || null;
}
function expMileInfo(e){
  const d = e.type === 'avoid' ? Math.max(0, (Date.now() - e.anchor) / 86400000) : e.streak;
  let prev = 0, next = 0, passed = 0;
  for (const m of EXP_MILES){ if (d < m){ next = m; break; } prev = m; passed++; }
  if (!next){ prev = Math.floor(d / 365) * 365; next = prev + 365; }
  return { d, next, passed };
}
function mileWord(n){ return n >= 365 && n % 365 === 0 ? (n / 365) + ' ' + plural(n / 365, 'год', 'года', 'лет') : n + ' ' + plural(n, 'день', 'дня', 'дней'); }
function figSub(e){
  if (e.target) return Math.round(expFrac(e) * 100) + '% из ' + e.target + ' ' + plural(e.target, 'дня', 'дней', 'дней');
  const m = expMileInfo(e), rem = m.next - m.d, n = rem >= 1 ? Math.ceil(rem) : Math.max(1, Math.ceil(rem * 24));
  return 'рубеж ' + mileWord(m.next) + ' через ' + (rem >= 1 ? n + ' ' + plural(n, 'день', 'дня', 'дней') : n + ' ч');
}
function figTime(e){ return e.type === 'avoid' ? fmtElapsed(Date.now() - e.anchor) : 'серия ' + e.streak + ' ' + plural(e.streak, 'день', 'дня', 'дней'); }
function renderFig(S, d){
  const e = pickFigExp(S);
  w.url = SITE + '#exp';
  w.refreshAfterDate = new Date(Date.now() + 15 * 60000);
  if (!e){ kicker('Эксперименты' + stale(d)); small('Активных экспериментов нет', 2); return; }
  const f = figOf(e), lv = expFrac(e), stg = expMileInfo(e).passed;
  const timeText = t => { const x = t.addText(figTime(e)); x.font = serif(fam === 'small' ? 22 : fam === 'large' ? 34 : 28); x.textColor = ink; x.lineLimit = 2; x.minimumScaleFactor = 0.6; return x; };
  const subText = t => { const x = t.addText(figSub(e)); x.font = Font.regularSystemFont(fam === 'small' ? 11 : 13); x.textColor = stone; x.lineLimit = 2; x.minimumScaleFactor = 0.7; return x; };
  if (fam === 'medium'){
    w.setPadding(12, 14, 12, 16);
    const row = w.addStack(); row.layoutHorizontally(); row.centerAlignContent();
    figView(row, f, lv, 120, 116, stg);
    row.addSpacer(12);
    const col = row.addStack(); col.layoutVertically();
    const k = col.addText(e.title + stale(d)); k.font = Font.regularSystemFont(12); k.textColor = stone; k.lineLimit = 1;
    col.addSpacer(4); timeText(col); col.addSpacer(4); subText(col);
    row.addSpacer();
    return;
  }
  const top = w.addStack(); top.addSpacer(); figView(top, f, lv, fam === 'large' ? 200 : 80, fam === 'large' ? 190 : 76, stg); top.addSpacer();
  w.addSpacer(fam === 'large' ? 14 : 4);
  if (fam === 'large'){ const k = w.addText(e.title + stale(d)); k.font = Font.regularSystemFont(13); k.textColor = stone; k.lineLimit = 1; k.centerAlignText(); w.addSpacer(4); }
  const t1 = timeText(w); t1.centerAlignText(); w.addSpacer(2); const t2 = subText(w); t2.centerAlignText();
}
function ringImage(frac, big, label){
  const size = 72, c = size / 2, r = size / 2 - 4;
  const ctx = new DrawContext(); ctx.size = new Size(size, size); ctx.opaque = false; ctx.respectScreenScale = true;
  const arc = to => { const p = new Path(); const n = Math.max(2, Math.ceil(to * 72)); const pts = []; for (let i = 0; i <= n; i++){ const a = -Math.PI / 2 + 2 * Math.PI * to * i / n; pts.push(new Point(c + r * Math.cos(a), c + r * Math.sin(a))); } p.addLines(pts); return p; };
  ctx.setLineWidth(5);
  ctx.setStrokeColor(new Color('#FFFFFF', 0.28)); ctx.addPath(arc(1)); ctx.strokePath();
  if (frac > 0.005){ ctx.setStrokeColor(new Color('#FFFFFF', 1)); ctx.addPath(arc(Math.min(1, frac))); ctx.strokePath(); }
  ctx.setTextColor(new Color('#FFFFFF', 1)); ctx.setTextAlignedCenter();
  ctx.setFont(Font.boldSystemFont(big.length > 3 ? 15 : 20)); ctx.drawTextInRect(big, new Rect(4, c - 15, size - 8, 22));
  ctx.setFont(Font.systemFont(9)); ctx.setTextColor(new Color('#FFFFFF', 0.85)); ctx.drawTextInRect(label, new Rect(8, c + 7, size - 16, 12));
  return ctx.getImage();
}
function renderAcc(m){
  if (fam === 'accessoryInline'){ const t = w.addText(m.inline || ''); t.lineLimit = 1; t.minimumScaleFactor = 0.6; return; }
  if (fam === 'accessoryCircular'){
    w.addAccessoryWidgetBackground = true; w.setPadding(0, 0, 0, 0);
    if (m.fig){ w.setPadding(6, 6, 6, 6); const im = w.addImage(figImage(m.fig.f, m.fig.lv, 60, true, undefined, m.fig.stg)); im.centerAlignImage(); return; }
    const img = w.addImage(ringImage(m.ring.frac || 0, m.ring.big || '', m.ring.label || '')); img.centerAlignImage();
    return;
  }
  w.setPadding(2, 4, 2, 4);
  if (m.title){ const t = w.addText(m.title); t.font = Font.semiboldSystemFont(13); t.lineLimit = 1; t.minimumScaleFactor = 0.7; }
  (m.lines || []).forEach((ln, i) => { const t = w.addText(ln); t.font = Font.systemFont(m.title ? 12 : 13); t.lineLimit = m.title ? 2 : 3; t.minimumScaleFactor = 0.65; });
  if (m.bar != null){
    w.addSpacer(3);
    const W = 150, H = 5, ctx = new DrawContext(); ctx.size = new Size(W, H); ctx.opaque = false; ctx.respectScreenScale = true;
    ctx.setFillColor(new Color('#FFFFFF', 0.28)); ctx.fillRect(new Rect(0, 0, W, H));
    ctx.setFillColor(new Color('#FFFFFF', 1)); ctx.fillRect(new Rect(0, 0, Math.max(2, Math.round(W * Math.min(1, m.bar))), H));
    const img = w.addImage(ctx.getImage()); img.leftAlignImage();
  } else if (m.small){ const t = w.addText(m.small); t.font = Font.systemFont(10); t.lineLimit = 1; t.minimumScaleFactor = 0.7; t.textOpacity = 0.75; }
}

if (ACC){
  let D = dataKinds.includes(kind) ? await loadData() : null; if (!hasKind(D)) D = null;
  const B = (backupKinds.includes(kind) || kind === 'quote') ? await loadBackup() : null;
  renderAcc(accModel(kind, D, B));
} else if (dataKinds.includes(kind)){
  const D = await loadData();
  if (!hasKind(D)){ noData('Не удалось взять данные с сайта'); }
  else if (kind === 'quote'){
    let q = D.quotes[dailyPick(D.quotes.length, dayIdx(), 7)];
    q = await ownEdition(q);
    w.url = SITE + '#note';
    kicker('Цитата дня'); big(q.t, fam === 'small' ? 15 : fam === 'medium' ? 18 : 24, fam === 'small' ? 6 : fam === 'medium' ? 5 : 10); w.addSpacer(8); cite(q.r);
  } else if (kind === 'exercise'){
    const e = D.exs[dailyPick(D.exs.length, dayIdx(), 5)];
    w.url = SITE + '#note-ex';
    kicker('Упражнение дня'); big(e.title, fam === 'small' ? 16 : 22, 2); small(e.who + ', ' + e.ref, 1);
    if (fam !== 'small'){ w.addSpacer(8); body(e.idea, fam === 'medium' ? 3 : 5); }
    if (fam === 'large'){ w.addSpacer(10); (e.steps || []).slice(0, 5).forEach((st, i) => { const t = w.addText((i + 1) + '. ' + st); t.font = Font.regularSystemFont(13); t.textColor = ink; t.lineLimit = 2; w.addSpacer(3); }); }
  } else if (kind === 'virtue'){
    const v = D.virtues[dayIdx() % D.virtues.length]; const sub = v.sub[Math.floor(dayIdx() / 4) % v.sub.length]; const ex = v.ex[dayIdx() % Math.max(1, v.ex.length)];
    kicker('Грань дня'); big(v.name, fam === 'small' ? 20 : 26, 1); small(v.gr, 1);
    if (fam !== 'small'){ w.addSpacer(8); body(v.modern, fam === 'medium' ? 2 : 4); w.addSpacer(8); body('Составляющая: ' + sub.name + '. ' + sub.modern, fam === 'medium' ? 2 : 3); }
    if (fam === 'large' && ex){ w.addSpacer(8); small('Упражнение: ' + ex, 2); }
  } else if (kind === 'doctrine'){
    const d = D.doctrines[dayIdx() % D.doctrines.length];
    kicker('Основоположение дня'); big(d.title, fam === 'small' ? 17 : 22, 2); small(d.term + ', ' + d.short, 2);
    if (fam !== 'small'){ w.addSpacer(8); body(fam === 'medium' ? firstSentence(d.modern) : d.modern, fam === 'medium' ? 3 : 7); }
    if (fam === 'large' && d.quote){ w.addSpacer(8); cite(d.quote.t.length > 90 ? d.quote.r : d.quote.t + ' ' + d.quote.r); }
  } else if (kind === 'harbor'){
    const h = D.harbors[(dayIdx() * 11) % D.harbors.length];
    kicker('Пристань дня'); big(h.name, fam === 'small' ? 17 : 22, 2); small(h.era, 1);
    if (fam !== 'small'){ w.addSpacer(8); body(h.theses[dayIdx() % Math.max(1, h.theses.length)] || h.summary, fam === 'medium' ? 3 : 4); }
    if (fam === 'large'){ w.addSpacer(8); body(h.summary, 4); if (h.quote){ w.addSpacer(8); cite(h.quote.t.length > 90 ? h.quote.r : h.quote.t); } }
  }
} else if (kind === 'ritual'){
  const hour = new Date().getHours(); const evening = hour >= 15;
  w.url = SITE + '#' + (evening ? 'evening' : 'morning');
  kicker(evening ? 'Вечер, разбор дня' : 'Утро, подготовка к дню');
  const qs = evening ? ['Что я сегодня сделал хорошо?', 'Где я оступился?', 'Что сделаю иначе в следующий раз?', 'Что было в моей власти, а что нет?'] : ['Что сегодня может пойти не так?', 'Как я хочу ответить, если так случится?', 'Что из сегодняшнего в моей власти?', 'Какую добродетель практикую сегодня?'];
  qs.slice(0, fam === 'small' ? 2 : 4).forEach(q => { const t = w.addText(q); t.font = serif(fam === 'small' ? 14 : 16); t.textColor = ink; t.lineLimit = 2; w.addSpacer(4); });
  w.addSpacer(4); small(evening ? 'Нажми, чтобы открыть вечер в Портике' : 'Нажми, чтобы открыть утро в Портике', 1);
} else if (backupKinds.includes(kind)){
  const d = await loadBackup();
  const S = d && d.summary;
  if (!S){ noData('Сохрани копию из Портика в Файлы, в папку iCloud Drive/Scriptable'); }
  else if (kind === 'level'){
    kicker('Уровень' + stale(d));
    big(S.levelName, fam === 'small' ? 18 : 24, 1);
    small(S.xp + ' XP, уровень ' + S.level + (S.next ? ', до следующего ' + (S.next - S.xp) : ''), 1);
    w.addSpacer(8); bar(S.frac, accent); w.addSpacer(8);
    small('серия ' + S.streak + ' ' + plural(S.streak, 'день', 'дня', 'дней') + (S.bestStreak > S.streak ? ', лучшая ' + S.bestStreak : '') + ', практика ' + S.practiceStreak + ' ' + plural(S.practiceStreak, 'день', 'дня', 'дней'), 2);
  } else if (kind === 'fig'){
    renderFig(S, d);
  } else if (kind === 'exp'){
    kicker('Эксперименты' + stale(d));
    const list = (S.exps || []).slice(0, fam === 'small' ? 1 : fam === 'medium' ? 2 : 5);
    if (!list.length) small('Активных экспериментов нет', 2);
    list.forEach((e, i) => {
      const t = w.addText(e.title); t.font = Font.semiboldSystemFont(14); t.textColor = ink; t.lineLimit = 1;
      const v = w.addText(e.type === 'avoid' ? fmtElapsed(Date.now() - e.anchor) : 'серия ' + e.streak + ' ' + plural(e.streak, 'день', 'дня', 'дней') + ', в зачет ' + e.okDays); v.font = serif(fam === 'small' ? 18 : 22); v.textColor = ink; v.lineLimit = 1;
      bar(expFrac(e), green);
      if (i < list.length - 1) w.addSpacer(8);
    });
  } else if (kind === 'today'){
    kicker('Портик' + stale(d));
    const line1 = w.addText('серия ' + S.streak + ' ' + plural(S.streak, 'день', 'дня', 'дней') + ', уровень ' + S.level); line1.font = serif(fam === 'small' ? 16 : 20); line1.textColor = ink; line1.lineLimit = 1;
    small(S.levelName + ', ' + S.xp + ' XP', 1);
    w.addSpacer(6);
    if (S.wasteDay === todayKey()) body('Сегодня на пустое: ' + fmtMin(S.todayWaste) + (S.running ? ', таймер идет' : ''), 1); else body('За сегодня отметок времени нет', 1);
    if ((S.exps || []).length) body('Эксперименты: ' + S.exps.length + ', ' + S.exps.map(e => e.title).slice(0, 2).join(', '), 1);
    if (fam !== 'small' && S.principles && S.principles.length){ w.addSpacer(8); const p = w.addText(S.principles[dayIdx() % S.principles.length]); p.font = serifItalic(14); p.textColor = ink; p.lineLimit = fam === 'medium' ? 2 : 4; }
  } else if (kind === 'word'){
    const words = wordList(d);
    kicker('Слово дня' + stale(d));
    if (!words.length) small('В словаре пока пусто', 2);
    else { const x = words[(dayIdx() * 13) % words.length]; big(x.term, fam === 'small' ? 22 : 28, 2); small(x.tr || x.def || '', 2); if (fam !== 'small' && x.ctx){ w.addSpacer(8); const c = w.addText(x.ctx); c.font = serifItalic(13); c.textColor = stone; c.lineLimit = 3; } }
  } else if (kind === 'principle'){
    const ps = (S.principles || []).filter(Boolean);
    kicker('Принцип дня');
    if (!ps.length) small('Принципы пока не записаны', 2);
    else big(ps[dayIdx() % ps.length], fam === 'small' ? 15 : fam === 'medium' ? 18 : 22, fam === 'small' ? 5 : 6);
  }
} else if (kind === 'life' || kind === 'memento'){
  /* те же числа, что на экране блокировки, в обычных размерах виджета и при запуске в приложении */
  const n = lifeNums();
  if (!n){ kicker('Портик'); big('Нет даты рождения', 18); small('В Parameter нужна дата: life:1996-03-14:80 или memento:1996-03-14:80', 3); }
  else if (kind === 'life'){
    const wake = Math.max(10, Math.min(20, Number(parts[3]) || 16)), waste = Math.max(0, Number(parts[4]) || 0), lost = Math.round(n.rem * Math.min(1, waste / (wake * 60)));
    kicker('Жизнь в неделях'); big(n.y + ' ' + plural(n.y, 'год', 'года', 'лет') + (n.m ? ' ' + n.m + ' мес.' : ''), fam === 'small' ? 20 : 26, 1);
    small(fmtNum(n.lived) + ' из ' + fmtNum(n.total) + ' недель, ' + Math.round(n.frac * 100) + '%', 1); w.addSpacer(8); bar(n.frac, accent); w.addSpacer(8);
    small('впереди ' + fmtNum(n.rem) + ' ' + plural(n.rem, 'неделя', 'недели', 'недель') + (lost ? ', на пустое уйдет ' + fmtNum(lost) : ''), 2);
  } else {
    kicker('Memento mori'); big(fmtNum(n.ageDays) + ' ' + plural(n.ageDays, 'день прожит', 'дня прожито', 'дней прожито'), fam === 'small' ? 18 : 24, 2);
    small('впереди ' + fmtNum(n.rem) + ' ' + plural(n.rem, 'неделя', 'недели', 'недель'), 1); w.addSpacer(8); bar(n.frac, accent);
  }
} else { kicker('Портик'); big('Неизвестный параметр', 18); small('quote, exercise, virtue, doctrine, harbor, ritual, life:дата:80:16:120, memento:дата:80, level, exp, fig, today, word, principle', 4); }

if (config.runsInWidget || config.runsInAccessoryWidget) Script.setWidget(w);
else if (fam === 'accessoryCircular') await w.presentAccessoryCircular();
else if (fam === 'accessoryRectangular') await w.presentAccessoryRectangular();
else if (fam === 'accessoryInline') await w.presentAccessoryInline();
else if (fam === 'large') await w.presentLarge();
else if (fam === 'small') await w.presentSmall();
else await w.presentMedium();
Script.complete();
