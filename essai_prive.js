// Essai du site privé (étiquettes, drapeau dans le texte du lecteur, synchronisation) : node essai_prive.js
// Nécessite /tmp/prive_test/site_prive.html : copie de Darwin/site_prive.html dans laquelle on ajoute, juste avant la fin du script
// principal, window.__T={D,select,lecOuvrir,ECO,ECO2,ETQ,etqDate,ecoFiltre,ecoMarque,synchro,ecoLireFichier,L,setMode:v=>{ecoMode=v}};
// (le site livré n'expose rien). Voir METHODE.md.
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const R = process.env.PRIVE_TEST || '/tmp/prive_test/', ok = [], dit = (n, v) => { ok.push(!!v); console.log(v ? 'OK ' : 'ÉCHEC', n); };
function wav(sec) { const n = 8000 * sec, b = Buffer.alloc(44 + n, 128); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40); return b; }
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--allow-file-access-from-files'] }), errs = [];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }), P = await ctx.newPage();
  P.on('pageerror', e => errs.push(e.message));
  await P.goto('file://' + R + 'site_prive.html'); await P.waitForTimeout(800);
  await P.evaluate(() => Object.assign(window, window.__T));
  const e = await P.evaluate(() => { const x = D.eps.find(x => x.F.m && !x.F.m[1]); return x ? {i: x.i, n: x.n, nom: x.F.m[0]} : null; });
  dit('un épisode avec monologue existe dans les données', !!e);
  const num = parseInt(e.nom, 10);
  fs.mkdirSync(R + 'lecteur', {recursive: true}); fs.mkdirSync(R + 'monologue', {recursive: true});
  const s = Array.from({length: 40}, (_, i) => [i, 'Phrase numéro ' + i + ' du texte d\'essai.']);
  fs.writeFileSync(R + 'lecteur/' + num + '.js', 'window.DARWIN_LEC=window.DARWIN_LEC||{};DARWIN_LEC[' + num + ']=' + JSON.stringify({f: e.nom, d: 40, o: [], s}) + ';\n');
  fs.writeFileSync(R + 'monologue/' + e.nom, wav(40));
  // 1. fiche
  await P.evaluate(i => select('ep', i), e.i); await P.waitForSelector('.eco-etiq input');
  dit('fiche : trois cases « Préféré » / « Thème difficile » / « Mauvaise qualité audio »', await P.locator('.eco-etiq input').count() === 3);
  await P.check('.eco-etiq input[data-etq="prefere"]'); await P.check('.eco-etiq input[data-etq="difficile"]'); await P.check('.eco-etiq input[data-etq="qualite"]');
  dit('cases enregistrées (préféré, difficile, qualité) et clé darwin-etiq1', await P.evaluate(n => etqDate('prefere', String(n)) && etqDate('difficile', String(n)) && etqDate('qualite', String(n)) && !!JSON.parse(localStorage.getItem('darwin-etiq1')).difficile[n], e.n));
  dit('« Écoutée en entier » toujours indépendante', await P.evaluate(n => !ECO[n], e.n));
  // 2. filtre
  { const h = fs.readFileSync(R + 'site_prive.html', 'utf8'); dit('filtre du catalogue : options « préférés », « difficiles » et « mauvaise qualité » dans la barre', h.includes('<option value="pre">préférés</option><option value="dif">difficiles</option><option value="qua">mauvaise qualité</option>')); }
  dit('ecoFiltre : modes préférés, difficiles et qualité ne gardent que l\'émission étiquetée', await P.evaluate(() => { __T.setMode('pre'); const p = D.eps.filter(ecoFiltre).length; __T.setMode('dif'); const k = D.eps.filter(ecoFiltre).length; __T.setMode('qua'); const q = D.eps.filter(ecoFiltre).length; __T.setMode(''); return p === 1 && k === 1 && q === 1; }));
  dit('marque dans le catalogue', await P.evaluate(n => /★/.test(ecoMarque({n})) && /◆/.test(ecoMarque({n})) && /⚠/.test(ecoMarque({n})), e.n));
  // 3. lecteur et texte
  await P.evaluate(i => lecOuvrir(i, {src: 'm', texte: true}), e.i); await P.waitForSelector('.lec-texte .c'); await P.waitForTimeout(600);
  dit('texte : un drapeau par phrase', await P.locator('.lec-texte .drap').count() === 40);
  { const t1 = async () => (await P.textContent('.lec-t1')).trim(), dur = await P.evaluate(() => L.a.duration);
    const f = t => { t = Math.max(0, Math.floor(t)); const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), x = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
    dit('temps de droite : durée totale au départ', dur > 0 && await t1() === f(dur) && /Durée totale/.test(await P.getAttribute('.lec-t1', 'aria-label')));
    await P.click('.lec-t1'); dit('un appui : temps restant précédé de −', /^−\d+:\d\d$/.test(await t1()) && /Temps restant/.test(await P.getAttribute('.lec-t1', 'aria-label')));
    await P.evaluate(() => { L.a.currentTime = 2; }); await P.waitForTimeout(400);
    dit('le temps restant diminue avec la lecture', await t1() === '−' + f(dur - await P.evaluate(() => L.a.currentTime)));
    dit('choix retenu dans le navigateur', await P.evaluate(() => localStorage.getItem('darwin-lec-restant')) === '1');
    await P.click('.lec-t1'); dit('second appui : retour à la durée totale', await t1() === f(dur) && await P.evaluate(() => localStorage.getItem('darwin-lec-restant')) === '0'); }
  await P.evaluate(() => L.a.pause()); await P.waitForTimeout(100);   // en pause : sinon la lecture avance pendant l'essai et fausse la comparaison
  // barre de position : le texte suit le curseur au glissement et se recale au relâchement (même en pause, même avec « Suivre » décoché)
  { const cur = () => P.evaluate(() => { const c = document.querySelector('.lec-texte .c.cur'); if (!c) return null; const r = c.getBoundingClientRect(), z = document.querySelector('.lec-texte').getBoundingClientRect(); return {i: +c.dataset.i, dans: r.top >= z.top - 1 && r.bottom <= z.bottom + 1}; });
    const bouge = (v, ev) => P.evaluate(([v, ev]) => { const p = document.querySelector('.lec-pos'); p.value = v; p.dispatchEvent(new Event(ev)); }, [v, ev]);
    await P.evaluate(() => { const z = document.querySelector('.lec-texte'); z.style.height = '70px'; });   // zone assez courte pour devoir défiler
    dit('zone de texte défilante pendant l\'essai', await P.evaluate(() => { const z = document.querySelector('.lec-texte'); return z.scrollHeight > z.clientHeight + 80; }));
    await P.evaluate(() => { document.querySelector('.lec-suivre').checked = false; document.querySelector('.lec-texte').scrollTop = 0; });
    await bouge(500, 'input'); await P.waitForTimeout(200); let c = await cur();
    dit('glissement : phrase du curseur (≈ 20) surlignée et visible, « Suivre » décoché', c && Math.abs(c.i - 20) <= 1 && c.dans);
    dit('glissement : l\'audio n\'a pas encore bougé', await P.evaluate(() => L.a.currentTime) < 5);
    await bouge(500, 'change'); await P.waitForTimeout(300); c = await cur();
    dit('relâchement : audio à ≈ 20 s, surlignement et vue recalés', Math.abs(await P.evaluate(() => L.a.currentTime) - 20) < 1 && c && Math.abs(c.i - 20) <= 1 && c.dans);
    await P.evaluate(() => { document.querySelector('.lec-texte').scrollTop = 0; document.querySelector('.lec-suivre').checked = false; });
    await bouge(900, 'input'); await bouge(900, 'change'); await P.waitForTimeout(300); c = await cur();
    dit('second déplacement après un défilement à la main : phrase ≈ 36 visible', c && Math.abs(c.i - 36) <= 1 && c.dans);
    dit('« Suivre » laissé tel que l\'utilisateur l\'avait réglé', await P.evaluate(() => document.querySelector('.lec-suivre').checked) === false); }
  const t0 = await P.evaluate(() => L.a.currentTime);
  await P.hover('.lec-texte .c[data-i="12"]'); await P.click('.lec-texte .drap[data-d="12"]'); await P.waitForTimeout(200);
  dit('drapeau : phrase 12 signalée (état, instant)', await P.evaluate(n => { const x = ETQ.err[n + ':12']; return x && x.d && x.t === 12 && document.querySelector('.drap[data-d="12"]').classList.contains('on'); }, num));
  { const t1x = await P.evaluate(() => [L.a.currentTime, L.a.paused, L.a.duration]); dit('drapeau : l\'audio n\'a pas bougé', Math.abs(t1x[0] - t0) < 0.3); }
  await P.click('.lec-texte .c[data-i="20"]'); await P.waitForTimeout(300);
  dit('clic sur la phrase : l\'audio y va', Math.abs(await P.evaluate(() => L.a.currentTime) - 20) < 1.2);
  dit('surlignement de la phrase courante toujours en place', await P.evaluate(() => !!document.querySelector('.lec-texte .c.cur')));
  const copie = await P.evaluate(() => { const p = document.querySelector('.lec-texte .c[data-i="12"]').parentNode, r = document.createRange(); r.selectNodeContents(p); const s = getSelection(); s.removeAllRanges(); s.addRange(r); const t = s.toString(); s.removeAllRanges(); return t; });
  dit('texte sélectionné : sans le symbole du drapeau', !/⚑/.test(copie) && /Phrase numéro 12/.test(copie));
  await P.click('.lec-texte .drap[data-d="12"]'); await P.waitForTimeout(150);
  dit('second clic : signalement retiré', await P.evaluate(n => ETQ.err[n + ':12'].d === null, num));
  await P.click('.lec-texte .drap[data-d="31"]');
  // 3 bis. musique dans un original : le surlignement reste sur la dernière phrase dite avant la musique (on simule un original : musique de 5 s après 10 s de monologue)
  { const cur = () => P.evaluate(() => { const c = document.querySelector('.lec-texte .c.cur'); return c ? +c.dataset.i : -1; });
    const va = async t => { await P.evaluate(t => { L.a.pause(); L.cour = -2; L.a.currentTime = t; }, t); await P.waitForTimeout(500); };
    await P.evaluate(() => { L.src = 'o'; L.data.o = [[10, 5]]; });
    await va(5);  dit('original, avant la musique : phrase 5', await cur() === 5);
    await va(12); dit('pendant la musique : le surlignement reste sur la phrase 9', await cur() === 9);
    await va(14.5); dit('fin de la musique : toujours la phrase 9', await cur() === 9);
    await va(16); dit('après la musique : phrase 11', await cur() === 11);
    await P.evaluate(() => { L.src = 'm'; L.data.o = []; L.cour = -2; }); }
  // 4. synchro (réponse simulée d'un autre appareil)
  let envoye = null;
  await P.route('https://darwin-iphone.vercel.app/**', r => { envoye = JSON.parse(r.request().postData()); r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify({format: 'darwin-ecoutees', v: 2, e: envoye.e, prefere: Object.assign({}, envoye.prefere, {'188': {d: '2026-11-15', m: Date.now()}}), difficile: Object.assign({}, envoye.difficile, {'245': {d: '2026-11-15', m: Date.now()}}), qualite: envoye.qualite, err: Object.assign({}, envoye.err, {[num + ':3']: {d: '2026-11-15', m: Date.now(), t: 3}})})}); });
  await P.evaluate(() => { localStorage.setItem('darwin-synchro-cle', JSON.stringify('cle-essai')); synchro(); }); await P.waitForTimeout(800);
  dit('synchro : envoi des sections (v2)', envoye && envoye.v === 2 && envoye.prefere[e.n] && envoye.difficile[e.n] && envoye.qualite[e.n] && envoye.err[num + ':31'] && envoye.err[num + ':31'].t === 31);
  dit('synchro : étiquette et signalement de l\'autre appareil fusionnés, drapeau 3 affiché', await P.evaluate(n => etqDate('prefere', '188') && etqDate('difficile', '245') && etqDate('err', n + ':3') && document.querySelector('.drap[data-d="3"]').classList.contains('on'), num));
  // 5. export / import
  const doc = await P.evaluate(() => JSON.stringify({format: 'darwin-ecoutees', v: 2, e: ECO2, ...ETQ}));
  await P.evaluate(() => { for (const k of Object.keys(ETQ)) ETQ[k] = {}; });
  await P.evaluate(d => ecoLireFichier(d), doc);
  dit('import : sections restaurées', await P.evaluate(n => etqDate('prefere', String(n)) && etqDate('difficile', String(n)) && etqDate('err', n + ':31'), num));
  // 6. ancien document (sans sections) accepté, rien d'effacé
  await P.evaluate(() => ecoLireFichier(JSON.stringify({format: 'darwin-ecoutees', v: 2, e: {}})));
  dit('ancien format : aucune étiquette perdue', await P.evaluate(n => etqDate('prefere', String(n)) && etqDate('difficile', String(n)) && etqDate('err', n + ':31'), num));
  console.log(errs.length ? errs : 'aucune erreur de page'); await b.close();
  if (ok.includes(false) || errs.length) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
