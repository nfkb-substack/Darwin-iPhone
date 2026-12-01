// Essai des deux playlists automatiques (Préférés ★ / Thèmes difficiles ◆) : node essai_playlist_auto.js   (Playwright, aucun réseau)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const types = {'.html':'text/html; charset=utf-8','.json':'application/json','.js':'text/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
const srv = http.createServer((q, r) => { let p = q.url.split('?')[0]; if (p === '/') p = '/index.html'; const f = path.join(__dirname, 'site', p);
  if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); } r.writeHead(200, {'content-type': types[path.extname(f)] || 'application/octet-stream'}); r.end(fs.readFileSync(f)); }).listen(8771);
function wav(sec) { const n = 8000 * sec, b = Buffer.alloc(44 + n, 128); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40); return b; }
const U = 'http://localhost:8771/', ok = [], dit = (nom, v) => { ok.push(!!v); console.log(v ? 'OK ' : 'ÉCHEC', nom); };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const c = await b.newContext({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), P = await c.newPage();
  P.on('pageerror', e => errs.push(e.message));
  const nd = n => JSON.stringify({n, d: '2016-09-0' + (n - 310), o: [], s: [[0, 'Phrase un.'], [1, 'Phrase deux.']]}) + '\n';
  const liste = () => P.$$eval('ul.liste li', l => l.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  // 1. rien de marqué : les deux listes existent, vides
  await P.goto(U + '#listes'); await P.waitForSelector('ul.liste li');
  let l = await liste();
  dit('Playlists : « Préférés ★ » et « Thèmes difficiles ◆» présentes d\'emblée, automatiques, vides', l.length === 2 && /Préférés ★.*automatique.*0 émission/.test(l[0]) && /Thèmes difficiles ◆.*0 émission/.test(l[1]));
  await P.goto(U + '#l%40prefere'); await P.waitForSelector('h2');
  dit('liste vide : message « Aucune émission n\'est encore marquée », pas de bouton de lecture ni de « Retirer »', /encore marquée/.test(await P.textContent('#vue')) && await P.locator('#lirePl').count() === 0 && await P.locator('#supprPl').count() === 0);
  // 2. deux émissions sur l'iPhone, une marquée hors iPhone
  await P.goto(U + '#fichiers'); await P.waitForSelector('#importer');
  await P.setInputFiles('#choix', [{name: '313-monologue-2016-09-03-essai.mp3', mimeType: 'audio/wav', buffer: wav(4)}, {name: '314-monologue-2016-09-04-essai.mp3', mimeType: 'audio/wav', buffer: wav(4)},
    {name: 'sous-titres-essai.ndjson', mimeType: 'application/x-ndjson', buffer: Buffer.from(nd(313) + nd(314))}]);
  await P.waitForSelector('.info');
  await P.evaluate(() => { etqPoser('prefere', '314', true); etqPoser('prefere', '200', true); etqPoser('prefere', '313', true); etqPoser('difficile', '313', true); });   // 200 : jamais importée
  await P.goto(U + '#listes'); await P.waitForSelector('ul.liste li'); l = await liste();
  dit('Playlists : Préférés (3 émissions, 2 sur l\'iPhone), Difficiles (1 émission)', l.length === 2 && /Préférés.*3 émissions.*2 sur l'iPhone/.test(l[0]) && /difficiles.*1 émission.*toutes sur l'iPhone/.test(l[1]));
  await P.goto(U + '#l%40prefere'); await P.waitForSelector('h2');
  const ordre = await P.$$eval('ul.liste li', x => x.map(y => y.textContent.replace(/\s+/g, ' ').trim()));
  dit('Préférés : ordre des numéros, n° 200 grisée « absente de l\'iPhone » mais présente', ordre.length === 3 && /n° 200.*absente de l'iPhone/.test(ordre[0]) && /n° 313/.test(ordre[1]) && /n° 314/.test(ordre[2]) && await P.$eval('ul.liste li a', a => a.style.opacity) === '0.5');
  dit('message : n° 200 sera sautée ; pas de bouton « Retirer cette playlist »', /n° 200/.test(await P.textContent('.message')) && await P.locator('#supprPl').count() === 0);
  // 3. lecture : saute la 200, enchaîne 313 puis 314
  await P.click('#lirePl'); await P.waitForFunction(() => /^#e313/.test(location.hash)); await P.waitForFunction(() => document.querySelector('#audio').readyState >= 1);
  dit('lecture : démarre à la 313 (la 200, absente, est sautée)', /^#e313/.test(await P.evaluate(() => location.hash)) && await P.evaluate(() => !document.querySelector('#audio').paused));
  await P.evaluate(() => { document.querySelector('#audio').currentTime = document.querySelector('#audio').duration - 0.4; });
  await P.waitForFunction(() => /^#e314/.test(location.hash), null, {timeout: 6000});
  dit('fin de la 313 : enchaîne sur la 314', /^#e314/.test(await P.evaluate(() => location.hash)));
  // 4. retirer une étiquette pendant la lecture : la liste suit, la lecture garde sa place
  await P.waitForSelector('#etqPre'); await P.uncheck('#etqPre'); await P.waitForTimeout(200);
  const ctx = await P.evaluate(() => mem.get('ctx', null)), n = await P.evaluate(() => LISTES.get('@prefere').items.map(x => x.n));
  dit('« Préféré » décoché sur la 314 : elle sort de la liste', JSON.stringify(n) === '[200,313]');
  await P.goto(U + '#e313m'); await P.waitForSelector('#etqPre'); await P.uncheck('#etqPre'); await P.waitForTimeout(200);
  await P.goto(U + '#l%40difficile'); await P.waitForSelector('h2');
  dit('Difficiles : 313 seule, avec le bouton de lecture', await P.locator('ul.liste li').count() === 1 && await P.locator('#lirePl').count() === 1);
  // 5. les listes survivent à un rechargement, sans avoir été enregistrées avec les playlists importées
  await P.reload(); await P.waitForSelector('h2');
  dit('après rechargement : Difficiles toujours là', await P.locator('ul.liste li').count() === 1);
  dit('les listes automatiques ne sont pas enregistrées dans la base des playlists', await P.evaluate(() => new Promise(r => { const t = bd.transaction('pl'); t.objectStore('pl').getAllKeys().onsuccess = e => r(e.target.result.length === 0); })));
  console.log(errs.length ? errs : 'aucune erreur de page'); await b.close(); srv.close();
  if (ok.includes(false) || errs.length) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
