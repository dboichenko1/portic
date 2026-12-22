// Портик: упражнение дня. Виджет Scriptable, параметры не нужны.
const SITE = 'https://dboichenko1.github.io/portic/';

const fam = config.widgetFamily || 'medium';
const bg = Color.dynamic(new Color('#F5F5F2'), new Color('#000000'));
const ink = Color.dynamic(new Color('#000000'), new Color('#FFFFFF'));
const stone = Color.dynamic(new Color('#6B6A64'), new Color('#9A9992'));
const accent = Color.dynamic(new Color('#6E2B3A'), new Color('#D58C99'));

function dayIdx() {
  const d = new Date();
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}
/* выбор на день: шаг взаимно простой с длиной списка, поэтому за один круг показывается все и ничего не повторяется */
function dailyPick(len, day, salt){
  if (len <= 1) return 0;
  const g = (x, y) => y ? g(y, x % y) : x;
  let a = Math.max(1, Math.round(len * 0.618)); while (g(a, len) !== 1) a++;
  return ((a * day + salt) % len + len) % len;
}

async function loadExercises() {
  const fm = FileManager.local();
  const path = fm.joinPath(fm.documentsDirectory(), 'portik-w.json');
  try {
    const req = new Request(SITE + 'w.json');
    req.timeoutInterval = 10;
    const txt = await req.loadString();
    const d = JSON.parse(txt);
    if (d && d.exs && d.exs.length) {
      fm.writeString(path, txt);
      return { exs: d.exs, err: '' };
    }
  } catch (e) {
    if (fm.fileExists(path)) {
      try { return { exs: JSON.parse(fm.readString(path)).exs, err: '' }; } catch (x) {}
    }
    return { exs: null, err: String(e.message || e) };
  }
  return { exs: null, err: 'в w.json нет упражнений' };
}

function text(w, t, font, color, lines) {
  const x = w.addText(t);
  x.font = font;
  x.textColor = color;
  x.minimumScaleFactor = 0.7;
  if (lines) x.lineLimit = lines;
  return x;
}

const w = new ListWidget();
w.backgroundColor = bg;
w.setPadding(14, 16, 14, 16);
w.url = SITE + '#practice';

const { exs, err } = await loadExercises();
if (!exs) {
  text(w, 'Упражнение дня', Font.regularSystemFont(11), stone);
  w.addSpacer(6);
  text(w, 'Нет данных', new Font('Georgia', 18), ink);
  text(w, err, Font.regularSystemFont(11), accent, 4);
} else {
  const e = exs[dailyPick(exs.length, dayIdx(), 5)];
  text(w, 'Упражнение дня', Font.regularSystemFont(11), stone);
  w.addSpacer(6);
  text(w, e.title, new Font('Georgia', fam === 'small' ? 16 : 22), ink, 2);
  text(w, e.who + ', ' + e.ref, Font.regularSystemFont(12), stone, 1);
  if (fam !== 'small') {
    w.addSpacer(8);
    text(w, e.idea, Font.regularSystemFont(13), ink, fam === 'medium' ? 3 : 5);
  }
  if (fam === 'large') {
    w.addSpacer(10);
    (e.steps || []).slice(0, 5).forEach((st, i) => {
      text(w, (i + 1) + '. ' + st, Font.regularSystemFont(13), ink, 2);
      w.addSpacer(3);
    });
  }
}

if (config.runsInWidget) Script.setWidget(w);
else if (fam === 'large') await w.presentLarge();
else if (fam === 'small') await w.presentSmall();
else await w.presentMedium();
Script.complete();
