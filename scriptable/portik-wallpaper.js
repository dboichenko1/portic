// Портик: обои «жизнь в неделях» для экрана блокировки.
// Рисует картинку под размер экрана и отдает ее в «Команды», а команда ставит ее обоями.
// Верхняя часть экрана оставлена пустой под часы.

const BIRTH = '';        // дата рождения, например '1996-03-14'; пусто: взять из копии Портика
const LIFE = 0;          // горизонт в годах; 0: взять из копии Портика или 80
const WASTE_MIN = -1;    // минут в день на пустое; -1: взять из копии, 0: не показывать
const DARK = true;       // темные обои; false: светлые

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

const S = (BIRTH && LIFE && WASTE_MIN >= 0) ? null : await backupSummary();
const birth = (d => d && d <= new Date() ? d : null)(parseDate(BIRTH || (S && S.birth) || '')); // дата в будущем, скорее опечатка: как в приложении, считаем, что ее нет
const L = Math.max(40, Math.min(110, LIFE || (S && S.lifeYears) || 80));
const wake = (S && S.wakeHours) || 16;
const wasteMin = WASTE_MIN >= 0 ? WASTE_MIN : ((S && S.wasteAvg) || 0);

const res = Device.screenResolution();
const W = Math.round(res.width), H = Math.round(res.height);
const ctx = new DrawContext(); ctx.size = new Size(W, H); ctx.opaque = true; ctx.respectScreenScale = false;
const bg = DARK ? new Color('#000000') : new Color('#F5F5F2');
const ink = DARK ? new Color('#FFFFFF') : new Color('#000000');
const dim = DARK ? new Color('#FFFFFF', 0.16) : new Color('#000000', 0.12);
const soft = DARK ? new Color('#FFFFFF', 0.55) : new Color('#000000', 0.55);
const accent = DARK ? new Color('#D58C99') : new Color('#6E2B3A');
ctx.setFillColor(bg); ctx.fillRect(new Rect(0, 0, W, H));

if (!birth){
  ctx.setTextColor(ink); ctx.setFont(Font.systemFont(Math.round(W / 22))); ctx.setTextAlignedCenter();
  ctx.drawTextInRect('Впиши BIRTH в скрипт или сохрани копию Портика в папку Scriptable', new Rect(W * 0.1, H * 0.55, W * 0.8, H * 0.2));
} else {
  const now = new Date(); const ageYears = (now - birth) / (365.25 * 86400000);
  const total = L * 52, lived = Math.min(total, Math.floor(ageYears * 52)), rem = total - lived;
  const share = Math.min(1, wasteMin / (wake * 60)); const lost = Math.round(rem * share);
  let y = now.getFullYear() - birth.getFullYear(), mo = now.getMonth() - birth.getMonth(); if (now.getDate() < birth.getDate()) mo--; if (mo < 0){ y--; mo += 12; }

  // сетка: 52 столбца, L строк, отступы по десятилетиям; занимает нижние ~62% экрана
  const side = W * 0.08, top = H * 0.36, bottom = H * 0.06;
  const gridW = W - side * 2, gridH = H - top - bottom - W * 0.17;
  const gapR = 0.22, decade = 1.4;
  const cellByW = gridW / (52 + 51 * gapR);
  const cellByH = gridH / (L + (L - 1) * gapR + Math.floor((L - 1) / 10) * decade);
  const cell = Math.max(1, Math.min(cellByW, cellByH)), gap = cell * gapR;
  const realW = 52 * cell + 51 * gap, x0 = (W - realW) / 2;
  const realH = L * cell + (L - 1) * gap + Math.floor((L - 1) / 10) * decade * cell;
  const y0 = top + W * 0.17 + (gridH - realH) / 2;

  // шапка шириной до правого поля экрана, а не сетки: на экранах 16:9 с длинным горизонтом сетка узкая, а шрифт зависит от W
  ctx.setTextColor(ink); ctx.setTextAlignedLeft();
  ctx.setFont(Font.semiboldSystemFont(Math.round(W / 17)));
  ctx.drawTextInRect(y + ' ' + plural(y, 'год', 'года', 'лет') + (mo ? ' и ' + mo + ' мес.' : ''), new Rect(x0, top, W - x0 - side, W / 13));
  ctx.setTextColor(soft); ctx.setFont(Font.systemFont(Math.round(W / 33)));
  ctx.drawTextInRect('прожито ' + fmtNum(lived) + ' из ' + fmtNum(total) + ' недель', new Rect(x0, top + W / 13, W - x0 - side, W / 22));
  ctx.drawTextInRect('впереди ' + fmtNum(rem) + (lost ? ', на пустое ' + fmtNum(lost) : ''), new Rect(x0, top + W / 13 + W / 22, W - x0 - side, W / 22));

  for (let i = 0; i < total; i++){
    const r = Math.floor(i / 52), c = i % 52;
    const x = x0 + c * (cell + gap), yy = y0 + r * (cell + gap) + Math.floor(r / 10) * decade * cell;
    ctx.setFillColor(i < lived ? ink : (lost && i >= total - lost ? accent : dim));
    ctx.fillRect(new Rect(x, yy, cell, cell));
  }
  ctx.setTextColor(soft); ctx.setFont(Font.italicSystemFont(Math.round(W / 34))); ctx.setTextAlignedCenter();
  ctx.drawTextInRect('Пока живешь, пока можешь, становись хорошим.', new Rect(side, y0 + realH + W * 0.03, W - side * 2, W / 18));
}

const img = ctx.getImage();
if (config.runsInApp) QuickLook.present(img, false);
Script.setShortcutOutput(img);
Script.complete();
