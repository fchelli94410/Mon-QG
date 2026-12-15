// Accueil v4 (maquette du 08/12, cahier v1.5) lu sans navigateur : ECR1, ECR2, ECR4, ECR8 à ECR11, ECR15 à ECR18, ECR20, DON1, MES4.
// Données inventées ; le prénom vient de la configuration (jamais écrit dans le code ni dans ce test).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PRENOM } from '../api/_config.js';
import { maJournee } from '../api/_coeur/regles.js';
import { accueil, questionDuJour, texteJournee, momentParis, chiffre, prochainRdv, classesReglages, mettreEnFile, viderFile, squeletteAccueil, etatErreur, decalage, ligneTache, etiquetteCase, garderJour, dernierJour, oublierJour, luLeTexte } from '../public/accueil.js';
import { manqueAccueil } from '../api/_coeur/accueilVue.js';
import { messageErreur } from '../public/jour.js';

const lire = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const JOUR = '2026-12-08';
const APRES_MIDI = new Date('2026-12-08T13:00:00Z'); // 14 h à Paris
const texte = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const taches = [
  { id: 't1', statut: 'ouverte', titre: 'Poster le colis inventé', date: JOUR },
  { id: 't2', statut: 'ouverte', titre: 'Tâche inventée en retard', date: '2026-12-06' },
  { id: 't3', statut: 'ouverte', titre: 'Encore une tâche inventée', date: JOUR }
];
const vue = (plus = {}) => ({
  aujourdhui: JOUR, lignes: maJournee({ taches, relances: [] }, JOUR).lignes, fait: 2, faites_jour: [{ id: 'f1', titre: 'Faite inventée' }, { id: 'f2', titre: 'Autre faite' }],
  en_retard: 1, attends: 4, reponses_pretes: 2, prenom: PRENOM, fait_seul: [],
  questions: [{ id: 'q1', titre: 'Le mail inventé est-il la réponse ?', qui: 'Société Exemple', objet: 'Devis inventé' }],
  rendez_vous: [{ id: 'v1', titre: 'Rendez-vous inventé', debut: '2026-12-08T16:30' }], agenda: 'ok', ...plus
});
const nv = (html) => [...html.matchAll(/<b class="nv">([^<]*)<\/b>/g)].map((m) => m[1]);

test('ECR8 : anneau N/M « faites » et les 5 phrases de la journée', () => {
  const html = accueil(vue(), { maintenant: APRES_MIDI });
  assert.equal(nv(html)[0], '2', 'N = faites aujourd’hui');
  assert.match(html, /<span class="sur">\/5<\/span>/, 'M = faites + à faire');
  assert.match(html, /role="img" aria-label="2 tâches faites sur 5"/, 'VoiceOver lit l’anneau');
  assert.deepEqual(texteJournee(3, 0, 3, PRENOM), ['Encore 3 à faire.', 'On commence ?']);
  assert.deepEqual(texteJournee(3, 1, 4, PRENOM), ['Encore 3 à faire.', 'Bon début.']);
  assert.deepEqual(texteJournee(2, 3, 5, PRENOM), ['Encore 2 à faire.', 'La moitié est faite.']);
  assert.deepEqual(texteJournee(1, 4, 5, PRENOM), ['Plus qu’une !', '']);
  assert.deepEqual(texteJournee(0, 5, 5, PRENOM), ['Tout est fait.', `Belle journée, ${PRENOM}.`]);
  assert.match(texte(html), /Encore 3 à faire\. Bon début\./);
  assert.doesNotMatch(texte(html), /jours de suite/, 'la série est cachée jusqu’au lot 7');
});

test('Prénom : lu dans les données de la vue (config/profil.json), jamais écrit dans l’écran', () => {
  const fini = accueil(vue({ lignes: [], fait: 5 }), { maintenant: APRES_MIDI });
  if (PRENOM) assert.match(texte(fini), new RegExp(`Belle journée, ${PRENOM}\\.`));
  assert.match(texte(accueil(vue({ lignes: [], fait: 5, prenom: 'Prénom inventé' }))), /Belle journée, Prénom inventé\./, 'le prénom suit la donnée');
  assert.match(texte(accueil(vue({ lignes: [], fait: 5, prenom: null }))), /Tout est fait\. Belle journée\./, 'sans prénom : pas de trou');
  if (PRENOM) for (const f of ['public/accueil.js', 'public/v4.css']) assert.ok(!lire(f).includes(PRENOM), `${f} : prénom absent du code`);
  assert.match(fini, /class="journee arrive fini"/, 'tout est fait : la carte passe au vert');
});

test('ECR4 : teinte de la carte selon le moment, à l’heure de Paris', () => {
  assert.equal(momentParis(new Date('2026-12-08T07:00:00Z')), 'matin', '8 h à Paris');
  assert.equal(momentParis(new Date('2026-12-08T13:00:00Z')), 'apres-midi', '14 h à Paris');
  assert.equal(momentParis(new Date('2026-12-08T19:00:00Z')), 'soir', '20 h à Paris');
  assert.equal(momentParis(new Date('2026-12-08T02:00:00Z')), 'soir', '3 h à Paris : encore le soir');
  assert.equal(momentParis(new Date('2026-06-08T10:30:00Z')), 'apres-midi', 'heure d’été : 12 h 30 à Paris');
  assert.match(accueil(vue(), { maintenant: new Date('2026-12-08T07:00:00Z') }), /data-moment="matin"/);
  const css = lire('public/v4.css');
  for (const m of ['matin', 'soir']) assert.match(css, new RegExp(`\\.journee\\[data-moment="${m}"\\]`));
  assert.match(css, /\.journee\.fini \{ background: linear-gradient\(160deg, var\(--vert-pale\)/);
});

test('ECR11 : une valeur illisible s’affiche « ? », jamais 0 ; les chiffres connus sont montrés, 0 compris', () => {
  const html = accueil(vue({ en_retard: null, attends: null, reponses_pretes: null, fait: null, faites_jour: null }), { maintenant: APRES_MIDI });
  assert.deepEqual(nv(html), ['?', '?', '?', '?'], 'anneau et 3 compteurs : « ? »');
  assert.match(html, /aria-label="En retard : inconnu"/);
  assert.match(texte(html), /Réponses prêtes \? .*J’attends \?/, 'accès : « ? » aussi');
  assert.equal(chiffre(0), '0');
  assert.equal(chiffre(undefined), '?');
  assert.deepEqual(nv(accueil(vue({ en_retard: 0, attends: 0, reponses_pretes: 0 }))).slice(2), ['0', '0']); // compteurs : Aujourd’hui, En retard, J’attends (Aujourd’hui + En retard = reste à faire)
  assert.match(accueil(vue({ en_retard: 0 })), /class="cpt retard zero"/, 'retard à 0 : chiffre gris, pas corail');
  assert.doesNotMatch(texte(accueil(vue())), /Dossiers \d/, 'Dossiers sans nombre jusqu’au lot 5');
  assert.match(texte(accueil(vue({ agenda: 'erreur' }))), /Agenda \?/, 'agenda illisible : « ? »');
  assert.doesNotMatch(squeletteAccueil(), /\d+<\/b>|>0</, 'le squelette ne montre aucun chiffre');
  assert.doesNotMatch(accueil({}), /undefined|null|NaN/);
});

test('ECR1, TAC8 : toutes les tâches du jour, dans l’ordre du serveur, puis « Faites » ; texte jamais coupé (ECR9)', () => {
  const v = vue();
  const html = accueil(v, { maintenant: APRES_MIDI });
  const ids = [...html.matchAll(/<li class="ligne tache" data-id="([^"]+)"/g)].map((m) => m[1]);
  // 08/12 (modèle Things) : les retards regroupés dans « En retard (n) », puis les autres ; chaque groupe dans l'ordre du serveur, rien d'absent
  const retard = (l) => Number(l.retard) > 0;
  assert.deepEqual(ids, [...v.lignes.filter(retard), ...v.lignes.filter((l) => !retard(l))].map((l) => l.id), 'ordre du serveur dans chaque groupe, rien d’absent');
  assert.match(html, /<span class="retard">Depuis 2 jours<\/span>/, 'le retard en clair (sans redire « En retard » dans sa section, relecture DA 09/12)');
  assert.ok(html.indexOf('afaire-liste') < html.indexOf('faites-liste'), '« Faites » après « À faire »');
  assert.match(texte(html), /Faites Faite inventée Autre faite/);
  assert.match(html, /aria-label="Cocher : Poster le colis inventé"/, 'VoiceOver : la case dit ce qu’elle coche');
  // 08/12 (modèle Things) : titre et sous-ligne sur une ligne chacun (points de suspension) ;
  // la carte dépliée montre tout (titre entier, note, liens)
  assert.match(lire('public/v4.css'), /\.a4 \.tache \.s \{[^}]*white-space: nowrap[^}]*text-overflow: ellipsis/, 'la sous-ligne tient sur une ligne');
  assert.match(lire('public/v4.css'), /.a4 .tache .t {[^}]*-webkit-line-clamp: 2/, 'le titre tient sur 2 lignes au plus (relecture DA du 09/12)');
  assert.match(lire('public/v4.css'), /\.a4 \.tache\.ouverte \.t \{[^}]*-webkit-line-clamp: unset/, 'carte dépliée : le titre entier');
  assert.match(texte(accueil(vue({ lignes: [], fait: 0, faites_jour: [] }))), /Rien à faire ici/, 'journée vide');
});

test('ECR10, ECR17, DON1, MES4 : question du jour rendue par questionDuJour ; C130 : jamais à l’écran de l’accueil ; « À savoir (n) » en bleu', () => {
  const html = accueil(vue({ manque: [{ source: 'D4', texte: 'Agenda pas lu' }], alertes_robots: ['Robot inventé arrêté'] }), { maintenant: APRES_MIDI });
  const qh = questionDuJour(vue().questions[0]); assert.doesNotMatch(html, /data-q="q1"/, 'C130 : plus de question à l’écran (Claude y répond)');
  assert.match(qh, /data-q="q1"><p class="q-de">Société Exemple · «\u00a0Devis inventé\u00a0»<\/p><p class="q-texte">Le mail inventé est-il la réponse \?<\/p>/);
  assert.match(qh, /<div class="choix-un"><button class="btn-plein" data-choix="Oui">Oui<\/button><\/div><div class="choix-un"><button class="btn-texte" data-choix="Non">Non<\/button><\/div><\/div><button class="plus-info" data-ouvrir-q>En savoir plus/, 'sans « oui » / « non » fournis : rien sous les boutons');
  assert.match(html, /class="ligne-bleue[^"]*"[^>]*data-alertes>.*À savoir \(2\)/);
  assert.doesNotMatch(accueil(vue()), /À savoir/, 'sans alerte : pas de ligne');
  assert.doesNotMatch(accueil(vue({ questions: [] })), /Question du jour/);
});

test('ECR16, ECR18 : accès, « Fait seul (n) » seulement si n ≥ 1, bouton + rond ; menu « … » Actualiser et Tout voir', () => {
  const html = accueil(vue({ fait_seul: [{ id: 'x' }, { id: 'y' }] }), { maintenant: APRES_MIDI });
  assert.match(texte(html), /Réponses prêtes 2 .*J’attends 4 .*Dossiers .*Agenda 1 .*Tout voir 3 .*Fait seul 2/);
  assert.doesNotMatch(texte(accueil(vue())), /Fait seul/);
  assert.match(html, /<button class="plus" data-ajouter aria-label="Ajouter">/);
  assert.match(html, /data-actualiser>[\s\S]*Actualiser<\/button><button role="menuitem" data-vue="faire">/);
  assert.match(html, /data-vue="projets">/);
});

test('Rendez-vous proche : le prochain à heure fixe d’aujourd’hui, à l’heure de Paris', () => {
  const rdvs = [{ titre: 'Passé', debut: '2026-12-08T09:00' }, { titre: 'Toute la journée', debut: JOUR, journee: true }, { titre: 'B', debut: '2026-12-08T18:00' }, { titre: 'A', debut: '2026-12-08T16:30' }];
  assert.equal(prochainRdv(rdvs, APRES_MIDI).titre, 'A');
  assert.equal(prochainRdv(rdvs, new Date('2026-12-08T18:00:00Z')), null, '19 h : plus rien');
  assert.match(texte(accueil(vue(), { maintenant: APRES_MIDI })), /Rendez-vous inventé Dans 2 h 30 16:30/);
});

test('ECR15 : seulement les tailles de texte permises (16 à 44 pt, et 17 pt pour les lignes), base FIXE 17 px, mode grand dès 22 px', () => {
  const css = lire('public/v4.css');
  // 08/12 (décision de l’utilisateur, modèle Things) : titre des lignes en 17 px (1rem) ; la base ne suit plus la taille de texte de l'iPhone
  const REM = ['0.941', '1', '1.118', '1.294', '1.529', '1.765', '2', '2.588'], PX = ['16', '17', '19', '22', '26', '30', '34', '44'];
  const tailles = [...css.matchAll(/font-size:\s*([^;}]+)/g), ...css.matchAll(/font:\s*(?:\d{3}\s+)?([\d.]+(?:rem|px))/g)].map((m) => m[1].trim());
  assert.ok(tailles.length > 30, `${tailles.length} tailles lues`);
  for (const t of tailles) {
    if (/^(inherit|106\.25%)$/.test(t)) continue;
    const morceaux = [...t.matchAll(/([\d.]+)(rem|px)/g)];
    assert.ok(morceaux.length, `taille lisible : ${t}`);
    for (const [, n, u] of morceaux) assert.ok((u === 'rem' ? REM : PX).includes(n), `taille permise : ${t}`);
  }
  assert.match(css, /html:has\(body\.v4\) \{[^}]*font-size: 17px/, 'base fixe 17 px');
  assert.doesNotMatch(css, /font: -apple-system-body/, 'la taille de texte de l’iPhone ne grossit plus la liste (seul le réglage de l’appli le fait)');
  assert.match(css, /html:has\(body\.v4\) \{[^}]*scroll-padding-bottom: 130px/, 'le + ne cache rien');
  assert.deepEqual(classesReglages({}, 17), { grand: false, contraste: false, sombre: false, clair: false, reduit: false });
  assert.equal(classesReglages({}, 22).grand, true);
  assert.deepEqual(classesReglages({ contraste: true, apparence: 'sombre', anim: 'reduites' }, 17), { grand: false, contraste: true, sombre: true, clair: false, reduit: true });
  assert.match(css, /:root\.grand \.a4 \.journee-haut/);
  assert.match(css, /env\(safe-area-inset-bottom\)/);
});

test('Code couleur : corail = retard, vert = fait, jaune = étoile, chacun à sa place', () => {
  const css = lire('public/v4.css');
  const regles = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), corps: m[2] }));
  const place = { '--corail-texte': /retard/, '--corail-trait': /retard/, '--vert': /fait|faite|fini|verte|plus-un|eclat|eclair|glisse-d|vert|plein/, '--vert-fonce': /glisse-d/, '--vert-pale': /fini|eclair|glisse-d/, '--soleil': /etoile/ };
  for (const r of regles) {
    for (const [v, ok] of Object.entries(place)) {
      if (new RegExp(`var\\(${v}\\)`).test(r.corps)) assert.match(r.sel, ok, `${v} hors de sa place : ${r.sel}`);
    }
  }
  assert.match(css, /--accent: #2463CF/, 'bleu des textes');
  assert.match(css, /linear-gradient\(160deg, #5B9BFF, #2A6FE0\)/, 'dégradé bleu du +');
  assert.match(lire('public/accueil.js'), /stop-color="#5B9BFF"[\s\S]*stop-color="#2A6FE0"/, 'dégradé bleu de l’anneau');
  assert.doesNotMatch(css, /#000\b|#000000|black/, 'jamais de noir');
});

test('ECR4, ECR20 : bloc « moins d’animations » (iPhone et appli), sombre doux, contraste renforcé', () => {
  const css = lire('public/v4.css');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.a4 \*, \.a4 \*::before, \.a4 \*::after[^{]*\{ animation: none !important; transition: none !important; \}/);
  assert.match(css, /:root\.reduit \.a4 \*[^{]*\{ animation: none !important; transition: none !important; \}/);
  assert.match(css, /@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\.clair\) body\.v4 \{ color-scheme: dark; --fond: #1E1F22/);
  assert.match(css, /:root\.sombre body\.v4 \{/);
  assert.match(css, /@media \(prefers-contrast: more\)/);
  const durees = [...css.matchAll(/(?:animation|transition)[^;]*?(\d*\.?\d+)s\b/g)].map((m) => Number(m[1]));
  assert.ok(durees.every((d) => d <= 4), 'rien de plus long que le bandeau de 4 s');
  const js = lire('public/accueil.js');
  assert.match(js, /export const doux = \(\) => [^\n]*prefers-reduced-motion: reduce[^\n]*reduit/);
  assert.match(js, /if \(!doux\(\)\) return;/, 'pas de fête si moins d’animations');
  assert.match(js, /Math\.max\(1, Math\.round/, 'le compte part de 1, jamais 0');
  assert.match(js, /duration: 350/, 'l’étoile saute 350 ms');
});

test('ECR20 : gestes hors ligne gardés puis envoyés au retour du réseau ; erreur avec « Réessayer »', async () => {
  const m = new Map();
  const st = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
  assert.equal(mettreEnFile({ action: 'faite', id: 'a' }, st), true);
  mettreEnFile({ action: 'deplacer', id: 'b', date: 'demain' }, st);
  const envoyes = [];
  assert.equal(await viderFile(async (c) => { envoyes.push(c.id); }, st), 2);
  assert.deepEqual(envoyes, ['a', 'b']);
  assert.equal(await viderFile(async () => {}, st), 0, 'file vide ensuite');
  mettreEnFile({ action: 'faite', id: 'c' }, st);
  await viderFile(async () => { throw new Error('réseau'); }, st);
  assert.equal(JSON.parse(m.get('qg_file')).length, 1, 'un envoi raté reste dans la file');
  assert.match(etatErreur('Je n’arrive pas à lire tes données'), /role="alert"[\s\S]*data-reessayer/);
  assert.equal(decalage(0, 0), decalage(null, 5), 'anneau vide si rien de connu');
});

test('jour.js et les versions : accueil v4 branché, fichiers dans sw.js, numéros montés', () => {
  const js = lire('public/jour.js'), sw = lire('public/sw.js'), html = lire('public/index.html');
  assert.match(js, /jour: \(d\) => accueil\(/);
  const v = js.match(/from '\.\/accueil\.js\?v=(\d+)'/)?.[1];
  assert.ok(v && sw.includes(`'/accueil.js?v=${v}'`), 'accueil.js : même version dans jour.js et sw.js');
  const vc = html.match(/\/v4\.css\?v=(\d+)/)?.[1];
  assert.ok(vc && sw.includes(`'/v4.css?v=${vc}'`), 'v4.css : même version dans index.html et sw.js');
  assert.match(js, /document\.body\.classList\.toggle\('v4', V4\(vue\)\)/); // lots 3 à 6 : J’attends, Dossiers, Agenda et les pages du lot 6 aussi en v4
  assert.match(js, /const V4 = \(vue\) => vue === 'jour' \|\| vue === 'faire' \|\| vue === 'attends' \|\| vue === 'projets' \|\| AGENDA\.includes\(vue\) \|\| !!PAGES6\[vue\]/);
  for (const f of ['tout', 'fiche', 'ajouter']) {
    const vf = js.match(new RegExp(`from '\\./${f}\\.js\\?v=(\\d+)'`))?.[1];
    assert.ok(vf && sw.includes(`'/${f}.js?v=${vf}'`), `${f}.js : même version dans jour.js et sw.js`);
  }
  const vp = html.match(/\/pages-v4\.css\?v=(\d+)/)?.[1];
  assert.ok(vp && sw.includes(`'/pages-v4.css?v=${vp}'`), 'pages-v4.css : même version dans index.html et sw.js');
  const vj = html.match(/\/jour\.js\?v=(\d+)/)?.[1];
  assert.ok(vj && sw.includes(`'/jour.js?v=${vj}'`), 'jour.js : même version dans index.html et sw.js');
  assert.match(js, /squeletteAccueil\(\)/, 'squelette pendant la lecture');
  assert.match(js, /cocher\(li\)/);
  assert.match(js, /motFin\('Dossier fini'\)/);
  assert.match(js, /journeeFinie\(j\)/);
  assert.ok(js.split('\n').length <= 700, 'jour.js sous 700 lignes');
  assert.ok(js.split('\n').length < 698, 'lot 2 : jour.js a baissé (698 au départ)');
  assert.ok(lire('public/accueil.js').split('\n').length <= 700, 'accueil.js sous 700 lignes');
});

// ---------- relecture du lot 1 (G2, M2, M6, M7, M9, F1, F4, F5, F10) ----------
test('G2 : chaque ligne porte sa vraie date d’avant (tâche, relance, échéance) ; une échéance n’a pas de « Plus tard »', () => {
  const relances = [
    { id: 'r1', statut: 'ouverte', genre: 'attente', objet: 'Devis inventé', prochaine: '2026-12-07' },
    { id: 'e1', statut: 'ouverte', genre: 'echeance', objet: 'Échéance inventée', prochaine: '2026-12-09' }
  ];
  const lignes = maJournee({ taches, relances }, JOUR).lignes;
  const de = (id) => lignes.find((l) => l.id === id);
  assert.equal(de('t2').date, '2026-12-06', 'tâche : sa date (pas aujourd’hui moins le retard)');
  assert.equal(de('r1').prochaine, '2026-12-07');
  assert.equal(de('e1').retard, 0, 'échéance de demain : retard 0 (E3)');
  assert.match(ligneTache(de('t2')), /data-date="2026-12-06"/);
  assert.match(ligneTache(de('r1')), /data-date="2026-12-07"/);
  const e = ligneTache(de('e1'));
  assert.match(e, /data-date="2026-12-09"/);
  assert.doesNotMatch(e, /Plus tard/, 'pas de fond « Plus tard » sous une échéance');
  assert.match(e, /aria-label="Régler l’échéance : Échéance inventée"/, 'M7 : la bonne étiquette');
  assert.equal(etiquetteCase('Poster le colis', true), 'Faite : Poster le colis. Remettre à faire', 'M2 : étiquette dans « Faites »');
});

test('G1, M1, M3, M7, M8 : minuteurs gardés sur la ligne, un seul envoi, Annuler qui recharge si besoin', () => {
  const a = lire('public/accueil.js'), j = lire('public/jour.js');
  assert.match(a, /li\._t1 = setTimeout\(\(\) => \{\s*if \(!li\.classList\.contains\('faite'\)\) return;/);
  assert.match(a, /li\._t2 = setTimeout\(\(\) => \{\s*if \(!li\.classList\.contains\('faite'\)\) return;/);
  assert.match(a, /export function decocher[\s\S]*clearTimeout\(li\._t1\); clearTimeout\(li\._t2\);/);
  assert.match(j, /async function faite\(li\) \{[\s\S]*?if \(li\.classList\.contains\('faite'\) \|\| li\.dataset\.envoi\) return;/);
  assert.match(j, /if \(!v4 \|\| !li\.isConnected \|\| !r2 \|\| r2\.ok === false\) charger\(\)/);
  assert.match(j, /date: demain \}, null\)/, 'M4 : Plus tard part avec une date absolue');
  assert.doesNotMatch(j, /date: 'demain' \}, null\)/);
  assert.match(j, /li\.inert = true/);
  assert.doesNotMatch(j, /action\(\{ action: 'relance_reponse', id: li\.dataset\.id \}, 'Réglé'\)/, 'M7 : plus de fermeture en un appui');
  // G3 : la file part au démarrage ; lot 2 : l'accueil se lit sans l'attendre, puis se relit si des gestes sont partis
  assert.match(j, /envoyerFile\(\)\.finally\(\(\) => puisTrier\(charger\('jour'\)\)\)/, 'G3 : la file part au démarrage, puis une seule lecture (jamais une vue périmée)');
});

test('F10, F-4, F-5 : un geste refusé (4xx) quitte la file ; au 1er 401, panne ou 5xx, arrêt et ordre gardé', async () => {
  const m = new Map();
  const st = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
  const ids = () => JSON.parse(m.get('qg_file')).map((x) => x.id);
  for (const id of ['a', 'b', 'c', 'd', 'e']) mettreEnFile({ action: 'faite', id }, st);
  const err = { a: 404, c: 422, d: 401 };
  const vus = [];
  let n = await viderFile(async (corps) => { vus.push(corps.id); if (corps.id in err) throw Object.assign(new Error('refus'), { status: err[corps.id] }); }, st);
  assert.equal(n, 1); assert.deepEqual(vus, ['a', 'b', 'c', 'd'], 'arrêt au 1er 401 : e n’est pas tenté');
  assert.deepEqual(ids(), ['d', 'e'], '404 et 422 retirés, le 401 et la suite gardés');
  // panne réseau (sans statut) puis 503 : arrêt, rien n'est renvoyé après un échec ; un geste ajouté pendant l'envoi passe après
  for (const [panne, suite] of [[{}, 'x'], [{ status: 503 }, 'y']]) {
    m.set('qg_file', '[]'); for (const id of ['p', 'q', 'r']) mettreEnFile({ action: 'faite', id }, st);
    vus.length = 0;
    n = await viderFile(async (corps) => { vus.push(corps.id); if (corps.id === 'q') { mettreEnFile({ action: 'faite', id: suite }, st); throw Object.assign(new Error('panne'), panne); } }, st);
    assert.equal(n, 1); assert.deepEqual(vus, ['p', 'q']); assert.deepEqual(ids(), ['q', 'r', suite]);
  }
});

test('F-6 : la vue gardée a sa date de lecture, n’est plus utilisée au-delà de 3 jours ; M-2 : « Lu le … à … »', () => {
  const m = new Map();
  const st = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  const lu = new Date('2026-12-07T08:05:00Z'); // 9 h 05 à Paris
  garderJour({ aujourdhui: '2026-12-07' }, st, lu);
  assert.equal(dernierJour(st, lu.getTime() + 2 * 864e5).d.aujourdhui, '2026-12-07');
  assert.equal(dernierJour(st, lu.getTime() + 3 * 864e5 + 1), null); assert.equal(m.has('qg_dernier_jour'), false, 'effacée');
  m.set('qg_dernier_jour', JSON.stringify({ aujourdhui: '2026-12-07' })); // ancien format, sans date
  assert.equal(dernierJour(st), null);
  garderJour({ aujourdhui: '2026-12-07' }, st); oublierJour(st); assert.equal(m.has('qg_dernier_jour'), false);
  assert.equal(luLeTexte(lu.toISOString()), 'Lu le lundi 7 décembre à 9 h 05');
  assert.match(texte(accueil(vue(), { luLe: lu.toISOString() })), /Hors ligne · Lu le lundi 7 décembre à 9 h 05/);
  assert.match(lire('public/jour.js'), /oublierJour\(\); oublierJours\(\); connexion\(\)/, 'effacée au 401');
});

test('F1 : le prochain rendez-vous est celui du jour de Paris, pas encore commencé', () => {
  const quand = new Date('2026-12-08T13:00:00Z'); // 14 h à Paris
  const rdvs = [{ titre: 'Hier', debut: '2026-12-07T18:00' }, { titre: 'Passé', debut: '2026-12-08T09:00' }, { titre: 'Demain', debut: '2026-12-09T15:00' }, { titre: 'Bon', debut: '2026-12-08T16:00' }];
  assert.equal(prochainRdv(rdvs, quand).titre, 'Bon');
  assert.equal(prochainRdv([{ titre: 'Demain', debut: '2026-12-09T15:00' }], quand), null);
});

test('M6 : tâches faites ou réponses prêtes illisibles = une ligne dans « À savoir » ; F5 : une 500 n’est pas « Pas de réseau »', () => {
  assert.deepEqual(manqueAccueil({ fait: 2, reponses_pretes: 0 }), []);
  const m = manqueAccueil({ fait: null, reponses_pretes: null });
  assert.equal(m.length, 1); assert.equal(m[0].source, 'D3'); assert.match(m[0].texte, /Tâches faites et réponses prêtes : illisibles/);
  assert.match(texte(accueil(vue({ fait: null, faites_jour: null, manque: m }))), /À savoir \(1\)/);
  assert.match(lire('api/_coeur/vueJour.js'), /\.\.\.manqueAccueil\(accueil\)/); // C118 : vue « jour » sortie de api.js
  assert.doesNotMatch(messageErreur({ message: 'boum', status: 500 }), /Pas de réseau/);
  assert.match(messageErreur({ message: 'boum', status: 500 }), /erreur 500/);
});

test('M9, F4 : contrastes (corail des cases ≥ 3:1, gris ≥ 7:1 sur les cartes teintées, « 0 » ≥ 4,5:1, gris sombre ≥ 7:1)', () => {
  const css = lire('public/v4.css');
  const L = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const val = (nom, bloc = css.match(/body\.v4 \{([^}]*)\}/)[1]) => bloc.match(new RegExp(`${nom}: (#[0-9A-Fa-f]{6})`))[1];
  const clairs = ['#FFFFFF', val('--fond'), val('--pale'), val('--teinte'), val('--teinte-matin'), val('--teinte-soir'), val('--vert-pale'), val('--accent-pale')];
  assert.ok(ratio(val('--corail-trait'), '#FFFFFF') >= 3, 'corail des cases ≥ 3:1 sur blanc');
  for (const f of clairs) assert.ok(ratio(val('--gris'), f) >= 7, `gris ≥ 7:1 sur ${f}`);
  for (const f of clairs) assert.ok(ratio(val('--zero'), f) >= 4.5, `« 0 » ≥ 4,5:1 sur ${f}`);
  // F-1 : en sombre aussi sur les cartes teintées et le pâle (réglage « sombre » et iPhone en sombre)
  for (const sombre of [css.match(/:root\.sombre body\.v4 \{([^}]*)\}/)[1], css.match(/:root:not\(\.clair\) body\.v4 \{([^}]*)\}/)[1]]) {
    for (const k of ['--surface', '--fond', '--pale', '--teinte', '--teinte-matin', '--teinte-soir', '--vert-pale', '--accent-pale']) assert.ok(ratio(val('--gris', sombre), val(k, sombre)) >= 7, `gris sombre ≥ 7:1 sur ${k}`);
  }
  assert.match(css, /\.a4 \.cpt\.zero \.volet b \{ color: var\(--zero\); \}/);
});
