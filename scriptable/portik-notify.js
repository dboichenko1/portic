// Портик: уведомления. Ставит на ближайшие 14 дней:
//   утром: цитата дня (та же, что в Портике) и напоминание об утренней подготовке;
//   вечером: напоминание о вечернем разборе с вопросом.
// Запусти один раз вручную, чтобы разрешить уведомления. Дальше пусть его раз в день запускает
// автоматизация в «Командах» (как настроить, написано в README, раздел про Команды).

const SITE_RAW = 'https://dboichenko1.github.io/portic/'; // адрес твоего Портика
const MORNING = [8, 0];   // утро: часы, минуты
const EVENING = [21, 30]; // вечер: часы, минуты
const DAYS = 14;          // на сколько дней вперед
// Что делает тап по уведомлению. false: открывает Scriptable, как раньше. true: открывает Портик в Safari, утром на подготовке, вечером на разборе.
// Включай, только если пользуешься Портиком в Safari. У иконки на экране «Домой» свое хранилище, а ссылка открывает копию в Safari: там будет пустой дневник.
const OPEN_ON_TAP = false;

const SITE = SITE_RAW.trim().replace(/[?#].*$/, '').replace(/(\/\/[^\/]+\/(?:[^\/]*\/)*)[^\/]*\.html?$/i, '$1').replace(/\/+$/, '') + '/';
const EVENING_Q = ['Что я сегодня сделал хорошо?', 'Где я оступился?', 'Что сделаю иначе в следующий раз?',
  'Что сегодня было в моей власти, а что нет?', 'Какое суждение сегодня меня подвело?', 'На что ушло время, которое я не выбирал?'];

/* выбор на день: шаг взаимно простой с длиной списка, поэтому за один круг показывается все и ничего не повторяется */
function dailyPick(len, day, salt){
  if (len <= 1) return 0;
  const g = (x, y) => y ? g(y, x % y) : x;
  let a = Math.max(1, Math.round(len * 0.618)); while (g(a, len) !== 1) a++;
  return ((a * day + salt) % len + len) % len;
}
function dayIdxOf(d){ return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); }

async function loadQuotes(){
  const fm = FileManager.local();
  const path = fm.joinPath(fm.documentsDirectory(), 'portik-w.json');
  try {
    const req = new Request(SITE + 'w.json'); req.timeoutInterval = 10;
    const txt = await req.loadString(); const d = JSON.parse(txt);
    if (d && d.quotes && d.quotes.length){ fm.writeString(path, txt); return d; }
  } catch (e) {}
  if (fm.fileExists(path)){ try { return JSON.parse(fm.readString(path)); } catch (e) {} }
  return null;
}
/* если в последней копии Портика есть цитаты по твоему изданию, берем текст оттуда */
async function ownEditions(){
  const out = {};
  const mans = []; try { mans.push(FileManager.iCloud()); } catch (e) {} mans.push(FileManager.local());
  let best = null;
  for (const fm of mans){
    let dir, names; try { dir = fm.documentsDirectory(); names = fm.listContents(dir); } catch (e) { continue; }
    for (const n of names){ if (!/^portik-\d{4}-\d{2}-\d{2}.*\.json$/i.test(n)) continue; const p = fm.joinPath(dir, n); let m = 0; try { m = fm.modificationDate(p).getTime(); } catch (e) {} if (!best || m > best.m) best = { fm, p, m }; }
  }
  if (!best) return out;
  try { if (best.fm.isFileStoredIniCloud && best.fm.isFileStoredIniCloud(best.p) && !best.fm.isFileDownloaded(best.p)) await best.fm.downloadFileFromiCloud(best.p); } catch (e) {}
  try { const d = JSON.parse(best.fm.readString(best.p)); return (d.summary && d.summary.qsrc) || out; } catch (e) { return out; }
}

const D = await loadQuotes();
const own = await ownEditions();

/* убираем старые запланированные уведомления Портика и ставим новые */
const pending = await Notification.allPending();
const old = pending.filter(n => (n.threadIdentifier || '') === 'portik').map(n => n.identifier);
if (old.length) await Notification.removePending(old);

const now = new Date(); let count = 0;
for (let i = 0; i < DAYS; i++){
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
  const idx = dayIdxOf(day);
  const at = (h, m) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, 0);

  const mt = at(MORNING[0], MORNING[1]);
  if (mt > now){
    const n = new Notification();
    n.threadIdentifier = 'portik'; n.identifier = 'portik-m-' + idx;
    if (D){
      let q = D.quotes[dailyPick(D.quotes.length, idx, 7)];
      const c = own[q.t.slice(0, 60)]; if (c) q = { t: c.t, r: q.r + ' (' + c.b + ')' };
      n.title = 'Утро. Подготовка к дню'; n.body = q.t + '\n' + q.r;
    } else { n.title = 'Утро. Подготовка к дню'; n.body = 'Что сегодня может пойти не так, и что из этого в твоей власти?'; }
    if (OPEN_ON_TAP) n.openURL = SITE + '#morning';
    n.setTriggerDate(mt); await n.schedule(); count++;
  }
  const et = at(EVENING[0], EVENING[1]);
  if (et > now){
    const n = new Notification();
    n.threadIdentifier = 'portik'; n.identifier = 'portik-e-' + idx;
    n.title = 'Вечер. Разбор дня'; n.body = EVENING_Q[idx % EVENING_Q.length];
    if (OPEN_ON_TAP) n.openURL = SITE + '#evening';
    n.setTriggerDate(et); await n.schedule(); count++;
  }
}

const msg = 'Портик: запланировано уведомлений ' + count + ' на ' + DAYS + ' дней';
if (config.runsInApp){ const al = new Alert(); al.title = 'Портик'; al.message = msg; al.addAction('Ок'); await al.present(); }
Script.setShortcutOutput(msg);
Script.complete();
