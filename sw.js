/* Портик: офлайн-кэш. При смене шрифтов, иконок или pdf.js подними версию. */
const CACHE = 'portik-v30';
const ASSETS = ['./', './index.html', './app.css', './app.js', './theme.js', './manifest.webmanifest', './w.html', './w.js', './w.json',
  './fonts/forum.woff2', './fonts/literata.woff2', './fonts/literata-italic.woff2',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
  './vendor/pdf.min.mjs', './vendor/pdf.worker.shim.mjs', './vendor/pdf.worker.min.mjs'];
/* сколько ждем сеть, прежде чем открыть приложение из кэша: связь бывает «есть, но не отвечает» (метро, лифт) */
const NET_WAIT = 3500;
let slowUntil = 0;

self.addEventListener('install', e => {
  /* по одному файлу: если какого-то нет на сервере, остальное все равно закэшируется и новая версия встанет.
     Что не скачалось (плохая связь в момент обновления), берем из прежнего кэша: иначе после смены версии файл пропал бы из офлайна. */
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(ASSETS.map(a =>
    c.add(new Request(a, { cache: 'reload' })).then(() => true, () => caches.match(a).then(old => old ? c.put(a, old) : null).catch(() => null).then(() => false))
  )).then(ok => {
    /* pdf.js работает только парой одной версии: если одна половина не скачалась, обе берем из прежнего кэша.
       Иначе новая библиотека легла бы рядом со старым воркером, а vendor/ отдается из кэша, и импорт PDF ломался бы до следующей версии. */
    const pdf = ['./vendor/pdf.min.mjs', './vendor/pdf.worker.min.mjs'];
    if (pdf.every(a => ok[ASSETS.indexOf(a)])) return;
    return caches.keys().then(ks => ks.filter(k => k.startsWith('portik-') && k !== CACHE))
      .then(ks => Promise.all(pdf.map(a => Promise.all(ks.map(k => caches.open(k).then(o => o.match(a)))).then(rs => rs.find(Boolean)))))
      .then(old => old.every(Boolean) ? Promise.all(pdf.map((a, i) => c.put(a, old[i]))) : null);
  }).catch(() => null)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  /* удаляем только свои старые кэши: на github.io у всех проектов один origin, чужие кэши трогать нельзя */
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('portik-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (/[?&]reset\b/.test(url.search)){
    /* сброс идет мимо кэша; без сети отдаем страницу из кэша, чтобы theme.js это увидел и ничего не удалил.
       Раньше запрос уходил в сеть без запасного пути, и без связи вместо Портика была ошибка браузера. */
    if (req.mode === 'navigate'){
      const net = fetch(req);
      e.respondWith(Promise.race([net.catch(() => null), new Promise(res => setTimeout(res, NET_WAIT))]).then(r => r || caches.match('./index.html').then(hit => hit || net)));
    }
    return;
  }
  if (url.pathname.includes('/books/')) return; /* книги не кэшируем, они читаются один раз */
  if (req.headers.has('range')) return; /* частичные ответы в кэш не кладутся */
  const isStatic = /\/(fonts|icons|vendor)\//.test(url.pathname);
  if (!isStatic){
    /* Страница, код и данные: сначала сеть, чтобы index.html, app.js и app.css были одной версии; без сети из кэша.
       У страниц ключ кэша без строки запроса и раздельный: приложение отдельно, мини-экраны w.html отдельно.
       Раньше любая страница ложилась под ключ index.html, и после захода на w.html приложение без сети открывало мини-экран. */
    const nav = req.mode === 'navigate';
    let key = req;
    if (nav){
      if (/\/(index\.html)?$/.test(url.pathname)) key = './index.html';
      else if (/\/w\.html$/.test(url.pathname)) key = './w.html';
      else return; /* остальные страницы (README и прочее) идут мимо кэша */
    }
    const cached = () => caches.match(key);
    const fromNet = fetch(req, { cache: 'no-cache' }).then(r => {
      if (r.status !== 200 || r.type !== 'basic' || r.redirected) return r;
      /* тело читаем целиком внутри ожидания: заголовки приходят, а тело застревает или обрывается (метро).
         Иначе застрявший app.js давал пустую страницу, а оборванный экран ошибки, хотя целый файл лежит в кэше. */
      return r.blob().then(b => {
        const init = { status: r.status, statusText: r.statusText, headers: r.headers };
        e.waitUntil(caches.open(CACHE).then(c => c.put(key, new Response(b, init))).catch(() => {}));
        return new Response(b, init);
      });
    });
    e.waitUntil(fromNet.catch(() => {})); /* ответ, пришедший после ожидания, все равно обновит кэш */
    const slow = Date.now() < slowUntil;
    const wait = new Promise(res => setTimeout(() => res('wait'), slow ? 0 : NET_WAIT));
    e.respondWith(Promise.race([fromNet.catch(() => null), wait]).then(r => {
      if (r === 'wait'){
        /* сеть не ответила вовремя: полминуты отдаем из кэша сразу, чтобы остальные файлы страницы не ждали по очереди */
        if (!slow) slowUntil = Date.now() + 30000;
        return cached().then(hit => hit || fromNet);
      }
      if (r && r.status < 500) return r;
      /* сети нет или хостинг отвечает ошибкой сервера: из кэша, если он есть */
      return cached().then(hit => hit || r || fromNet);
    }));
    return;
  }
  /* шрифты, иконки, pdf.js: сначала кэш */
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    if (r.status === 200 && r.type === 'basic'){ const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {})); }
    return r;
  })));
});
