// Портик: виджет «жизнь» (v5): по неделям или по дням для экрана «Домой», в том же стиле, что цитата и упражнение.
// Parameter виджета: пусто или weeks: жизнь по неделям; days: по дням. Можно добавить light или dark, например «days light».
// Дата рождения: впиши BIRTH или сохрани копию Портика в папку Scriptable (возьмется оттуда).

const BIRTH = '';   // например '1996-03-14'
const LIFE = 80;    // горизонт в годах
const SITE = 'https://dboichenko1.github.io/portic/';
// Тема: 'dark', 'light' или 'auto'. Можно и без правки скрипта: впиши dark или light в поле Parameter виджета.
// 'auto' в виджетах Scriptable часто ошибается и рисует светлую, поэтому по умолчанию темная.
const THEME = 'dark';

const fam = config.widgetFamily || 'large';
const tokens = String(args.widgetParameter || '').toLowerCase().split(/[\s,;]+/).filter(Boolean);
const themeArg = tokens.find(t => ['dark', 'light', 'auto'].includes(t)) || THEME;
const dark = themeArg === 'light' ? false : themeArg === 'auto' ? Device.isUsingDarkAppearance() : true;
const DAYS = tokens.some(t => t === 'days' || t === 'дни' || t === 'day');
const C = dark
  ? { bg: '#000000', ink: '#FFFFFF', stone: '#9A9992', rule: '#2C2C2A', accent: '#D58C99' }
  : { bg: '#F5F5F2', ink: '#000000', stone: '#6B6A64', rule: '#DAD9D3', accent: '#6E2B3A' };
const col = (h, a) => new Color(h, a == null ? 1 : a);

function parseDate(k){ const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k || ''); if (!m) return null; const d = new Date(+m[1], +m[2] - 1, +m[3]); return isNaN(d.getTime()) ? null : d; }
function plural(n, a, b, c){ const m10 = n % 10, m100 = n % 100; if (m10 === 1 && m100 !== 11) return a; if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return b; return c; }
function fmtNum(n){ return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }

async function backupSummary(){
  const mans = []; try { mans.push(FileManager.iCloud()); } catch (e) {} mans.push(FileManager.local());
  let best = null;
  for (const fm of mans){
    let dir, names; try { dir = fm.documentsDirectory(); names = fm.listContents(dir); } catch (e) { continue; }
    for (const n of names){ if (!/^portik-\d{4}-\d{2}-\d{2}.*\.json$/i.test(n)) continue; const p = fm.joinPath(dir, n); let m = 0; try { m = fm.modificationDate(p).getTime(); } catch (e) {} if (!best || m > best.m) best = { fm, p, m }; }
  }
  if (!best) return null;
  try { if (best.fm.isFileStoredIniCloud && best.fm.isFileStoredIniCloud(best.p) && !best.fm.isFileDownloaded(best.p)) await best.fm.downloadFileFromiCloud(best.p); } catch (e) {}
  try { const d = JSON.parse(best.fm.readString(best.p)); return d.summary || (d.time ? { birth: d.time.birth, lifeYears: d.time.lifeYears } : null); } catch (e) { return null; }
}

const S = BIRTH ? null : await backupSummary();
const birth = (d => d && d <= new Date() ? d : null)(parseDate(BIRTH || (S && S.birth) || '')); // дата в будущем, скорее опечатка: как в приложении, считаем, что ее нет
const L = Math.max(40, Math.min(110, (S && !BIRTH && S.lifeYears) || LIFE));
const wake = (S && S.wakeHours) || 16, wasteMin = (S && S.wasteAvg) || 0;

const w = new ListWidget();
w.backgroundColor = col(C.bg);
w.url = SITE;

if (!birth){
  w.setPadding(14, 16, 14, 16);
  const k = w.addText('Жизнь в неделях'); k.font = Font.regularSystemFont(11); k.textColor = col(C.stone);
  w.addSpacer(6);
  const t = w.addText('Нет даты рождения'); t.font = new Font('Georgia', 18); t.textColor = col(C.ink);
  const s = w.addText('Впиши BIRTH в начале скрипта или сохрани копию Портика в папку Scriptable'); s.font = Font.regularSystemFont(12); s.textColor = col(C.stone);
} else {
  const now = new Date();
  const ageYears = (now - birth) / (365.25 * 86400000);
  let y = now.getFullYear() - birth.getFullYear(), mo = now.getMonth() - birth.getMonth(); if (now.getDate() < birth.getDate()) mo--; if (mo < 0){ y--; mo += 12; }
  const total = L * 52, lived = Math.min(total, Math.floor(ageYears * 52)), rem = total - lived;
  const share = Math.min(1, wasteMin / (wake * 60)), lost = Math.round(rem * share);
  const pct = Math.round(lived / total * 100);
  const age = y + ' ' + plural(y, 'год', 'года', 'лет') + (mo ? ' ' + mo + ' мес.' : '');

  // Размеры виджетов в точках для типичного айфона; картинка рисуется в 3x и вписывается в виджет.
  const SZ = { small: [170, 170], medium: [364, 170], large: [364, 382] }[fam] || [364, 382];
  const K = 3, Wd = SZ[0] * K, Ht = SZ[1] * K, P = 16 * K;
  const ctx = new DrawContext(); ctx.size = new Size(Wd, Ht); ctx.opaque = true; ctx.respectScreenScale = false;
  /* фон рисуем прямо в картинку: прозрачные места фоновой картинки iOS заливает светлым, и тема «ломается» */
  ctx.setFillColor(col(C.bg)); ctx.fillRect(new Rect(0, 0, Wd, Ht));
  const text = (t, x, yy, ww, hh, font, color, align) => { ctx.setFont(font); ctx.setTextColor(color); if (align === 'right') ctx.setTextAlignedRight(); else if (align === 'center') ctx.setTextAlignedCenter(); else ctx.setTextAlignedLeft(); ctx.drawTextInRect(t, new Rect(x, yy, ww, hh)); };
  const serif = s => new Font('Georgia', s * K), sys = s => Font.systemFont(s * K), sysb = s => Font.semiboldSystemFont(s * K);

  // годы клетками: 10 в ряд (десятилетие), текущий год заполнен на прожитую долю, будущее на пустое красным
  const years = (x, yy, ww, hh, cols0) => {
    const cols = cols0 || 10, rows = Math.ceil(L / cols), gap = Math.max(2 * K, ww * 0.03);
    const cell = Math.min((ww - gap * (cols - 1)) / cols, (hh - gap * (rows - 1)) / rows);
    const gx = x + (ww - (cell * cols + gap * (cols - 1))) / 2;
    const lostYears = rem / 52 * share;
    for (let i = 0; i < L; i++){
      const r = Math.floor(i / cols), c = i % cols, cx = gx + c * (cell + gap), cy = yy + r * (cell + gap);
      const rad = cell * 0.18;
      /* узкая часть клетки (первые дни после дня рождения): радиус не больше половины ширины, а нулевую ширину не рисуем. Иначе скругление шире самой фигуры */
      const shape = (f, w2) => { if (w2 <= 0) return; const r2 = Math.min(rad, w2 / 2); const p = new Path(); p.addRoundedRect(new Rect(cx, cy, w2, cell), r2, r2); ctx.addPath(p); ctx.setFillColor(f); ctx.fillPath(); };
      if (i < Math.floor(ageYears)) shape(col(C.ink), cell);
      else {
        shape(col(C.rule), cell);
        if (i === Math.floor(ageYears)) shape(col(C.ink), cell * (ageYears - Math.floor(ageYears)));
        else if (lost && i >= L - Math.ceil(lostYears)) shape(col(C.accent, 0.85), cell);
      }
    }
  };
  // недели: вся жизнь, 52 в ряд, просветы по десятилетиям
  const weeks = (x, yy, ww, hh) => {
    const gapR = 0.25, dec = 1.6;
    const cell = Math.min(ww / (52 + 51 * gapR), hh / (L + (L - 1) * gapR + Math.floor((L - 1) / 10) * dec));
    const gap = cell * gapR, rw = 52 * cell + 51 * gap, gx = x + (ww - rw);
    for (let i = 0; i < total; i++){
      const r = Math.floor(i / 52), c = i % 52;
      ctx.setFillColor(i < lived ? col(C.ink) : (lost && i >= total - lost ? col(C.accent, 0.85) : col(C.rule)));
      ctx.fillRect(new Rect(gx + c * (cell + gap), yy + r * (cell + gap) + Math.floor(r / 10) * dec * cell, cell, cell));
    }
    if (lived < total){ // текущая неделя чуть ярче
      const r = Math.floor(lived / 52), c = lived % 52;
      ctx.setFillColor(col(C.accent)); ctx.fillRect(new Rect(gx + c * (cell + gap) - cell * 0.15, yy + r * (cell + gap) + Math.floor(r / 10) * dec * cell - cell * 0.15, cell * 1.3, cell * 1.3));
    }
  };

  // текущий год по месяцам: 12 строк, в каждой столько клеток, сколько дней в месяце
  const yearMonths = (x, yy, ww, hh) => {
    const gapR = 0.25, cell = Math.min(ww / (31 + 30 * gapR), hh / (12 + 11 * gapR)), gap = cell * gapR;
    const gx = x + (ww - (31 * cell + 30 * gap)) / 2;
    const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    for (let m = 0; m < 12; m++){
      const dm = new Date(now.getFullYear(), m + 1, 0).getDate();
      for (let d = 0; d < dm; d++){
        const t = new Date(now.getFullYear(), m, d + 1).getTime();
        const p = new Path(); p.addRoundedRect(new Rect(gx + d * (cell + gap), yy + m * (cell + gap), cell, cell), cell * 0.22, cell * 0.22); ctx.addPath(p);
        ctx.setFillColor(t < t0 ? col(C.ink) : t === t0 ? col(C.accent) : col(C.rule)); ctx.fillPath();
      }
    }
  };
  // текущий год по дням: 7 строк (дни недели) на 53 столбца, как календарь активности
  const yearDays = (x, yy, ww, hh) => {
    const y0 = new Date(now.getFullYear(), 0, 1), y1 = new Date(now.getFullYear() + 1, 0, 1);
    const nDays = Math.round((y1 - y0) / 86400000), today = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(now.getFullYear(), 0, 1)) / 86400000); // в UTC: летом местная полночь на час ближе к 1 января, и floor давал вчерашний день
    const off = (y0.getDay() + 6) % 7, colsN = Math.ceil((nDays + off) / 7), gapR = 0.22;
    const cell = Math.min(ww / (colsN + (colsN - 1) * gapR), hh / (7 + 6 * gapR)), gap = cell * gapR;
    const gx = x + (ww - (colsN * cell + (colsN - 1) * gap)) / 2;
    for (let d = 0; d < nDays; d++){
      const k = d + off, c = Math.floor(k / 7), r = k % 7;
      const p = new Path(); p.addRoundedRect(new Rect(gx + c * (cell + gap), yy + r * (cell + gap), cell, cell), cell * 0.22, cell * 0.22); ctx.addPath(p);
      ctx.setFillColor(d < today ? col(C.ink) : d === today ? col(C.accent) : col(C.rule)); ctx.fillPath();
    }
  };
  const livedDays = Math.floor((now - birth) / 86400000), totalDays = Math.round(L * 365.25), remDays = Math.max(0, totalDays - livedDays);
  const lostDays = Math.round(remDays * share);

  if (!DAYS){
    if (fam === 'small'){
      text(age, P, P - 4 * K, Wd - 2 * P, 26 * K, serif(19), col(C.ink));
      text('осталось ' + fmtNum(rem) + ' нед.', P, P + 22 * K, Wd - 2 * P, 16 * K, sys(12), col(C.stone));
      years(P, P + 44 * K, Wd - 2 * P, Ht - 2 * P - 44 * K);
    } else if (fam === 'medium'){
      const leftW = 150 * K;
      text(age, P, P - 4 * K, leftW, 28 * K, serif(22), col(C.ink));
      text(fmtNum(lived) + ' из ' + fmtNum(total), P, P + 28 * K, leftW, 16 * K, sys(12), col(C.stone));
      text('осталось ' + fmtNum(rem), P, P + 44 * K, leftW, 16 * K, sys(12), col(C.stone));
      if (lost) text(fmtNum(lost) + ' на пустое', P, P + 60 * K, leftW, 16 * K, sys(12), col(C.accent));
      text(pct + '%', P, Ht - P - 34 * K, leftW, 36 * K, serif(30), col(C.ink));
      years(P + leftW + 8 * K, P, Wd - 2 * P - leftW - 8 * K, Ht - 2 * P);
    } else {
      const leftW = 132 * K;
      text(age, P, P - 4 * K, leftW, 54 * K, serif(22), col(C.ink));
      text(pct + '%', P, P + 52 * K, leftW, 40 * K, serif(34), col(C.ink));
      text(fmtNum(lived) + ' из ' + fmtNum(total), P, P + 96 * K, leftW, 16 * K, sys(12), col(C.stone));
      text('осталось ' + fmtNum(rem), P, P + 112 * K, leftW, 16 * K, sys(12), col(C.stone));
      if (lost) text(fmtNum(lost) + ' на пустое', P, P + 128 * K, leftW, 16 * K, sys(12), col(C.accent));
      weeks(P + leftW + 8 * K, P, Wd - 2 * P - leftW - 8 * K, Ht - 2 * P);
    }
  } else {
    const yPct = Math.round((now - new Date(now.getFullYear(), 0, 1)) / (new Date(now.getFullYear() + 1, 0, 1) - new Date(now.getFullYear(), 0, 1)) * 100);
    if (fam === 'small'){
      text(fmtNum(livedDays), P, P - 4 * K, Wd - 2 * P, 30 * K, serif(26), col(C.ink));
      text('осталось ' + fmtNum(remDays), P, P + 26 * K, Wd - 2 * P, 16 * K, sys(12), col(C.stone));
      yearMonths(P, P + 50 * K, Wd - 2 * P, Ht - 2 * P - 50 * K);
    } else if (fam === 'medium'){
      text(fmtNum(livedDays), P, P - 4 * K, 170 * K, 34 * K, serif(30), col(C.ink));
      text('из ' + fmtNum(totalDays) + ', осталось ' + fmtNum(remDays), P, P + 32 * K, 200 * K, 16 * K, sys(12), col(C.stone));
      if (lost) text(fmtNum(lostDays) + ' на пустое', P + 210 * K, P + 32 * K, Wd - 2 * P - 210 * K, 16 * K, sys(12), col(C.accent), 'right');
      text(now.getFullYear() + ', ' + yPct + '%', Wd - P - 120 * K, P - 2 * K, 120 * K, 16 * K, sys(12), col(C.stone), 'right');
      yearDays(P, P + 58 * K, Wd - 2 * P, Ht - 2 * P - 58 * K);
    } else {
      text(fmtNum(livedDays), P, P - 4 * K, 210 * K, 44 * K, serif(36), col(C.ink));
      text('из ' + fmtNum(totalDays) + ', осталось ' + fmtNum(remDays), P, P + 38 * K, Wd - 2 * P, 16 * K, sys(12), col(C.stone));
      if (lost) text(fmtNum(lostDays) + ' на пустое', P, P + 54 * K, Wd - 2 * P, 16 * K, sys(12), col(C.accent));
      text(now.getFullYear() + ', ' + yPct + '%', Wd - P - 120 * K, P + 2 * K, 120 * K, 16 * K, sys(12), col(C.stone), 'right');
      yearMonths(P, P + 84 * K, Wd - 2 * P, 150 * K);
      years(P, P + 252 * K, Wd - 2 * P, Ht - 2 * P - 252 * K, 20);
    }
  }
  w.setPadding(0, 0, 0, 0);
  w.backgroundImage = ctx.getImage();
}

if (config.runsInWidget) Script.setWidget(w);
else if (fam === 'small') await w.presentSmall();
else if (fam === 'medium') await w.presentMedium();
else await w.presentLarge();
Script.complete();
