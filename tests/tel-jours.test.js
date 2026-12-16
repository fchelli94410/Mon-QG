// C123 — l'iPhone (body.tel) : page des jours (P1, C1), fiche pleine page (F2), page « Plus » (B3), onglets (B1), versions.
// Rendus purs, données inventées, aucun réseau. Le navigateur est testé à part : tests/ecrans-tel-jours.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pageJours, pageJour, carteTel, sousLigneTel, nomsJour, phraseCoach, coachTel, vitesseTrello, TRELLO, ordreTel, compteJour, bandeauTel, estMail, archivable } from '../public/jours-tel.js';
import { texteNotes, pageFicheTel, puceTel, choixDeplacer } from '../public/fiche-tel.js';
import { pagePlus, ACCES, pageUnJour } from '../public/plus-tel.js';
import { pageAttends } from '../public/attends.js';
import { pageDossiers4 } from '../public/dossiers.js';

const AUJ = '2026-12-14';
const jour = (date, i, cartes) => ({ date, nom: ['lundi', 'mardi'][i % 2], cartes, faites: cartes.filter((c) => c.faite).length, cochables: cartes.filter((c) => c.genre !== 'rdv').length });
const D = {
  aujourdhui: AUJ,
  resume: { retard_jour: 1 },
  tuiles: { attends: 3, reponses: 0, agenda: 2, dossiers: 1, idees: 4, unjour: 0, asavoir: 0, faitseul: null },
  jours: [
    jour(AUJ, 0, [
      { id: 'r', genre: 'rdv', titre: '10 h · Visite inventée', heure: `${AUJ}T10:00` },
      { id: 'a', genre: 'tache', titre: 'Payer la facture inventée', retard: 2, glissable: true },
      { id: 'b', genre: 'relance', titre: 'Devis inventé', detail: 'Société Exemple' },
      { id: 'c', genre: 'tache', titre: 'Tâche faite inventée', faite: true }
    ]),
    ...Array.from({ length: 7 }, (_, k) => jour(`2026-12-${15 + k}`, k + 1, []))
  ]
};

test('C124 : 8 panneaux comme Trello : « lundi 14 », nombre, « ··· », cartes dans l’ordre du serveur, « + Ajouter une carte » en bas', () => {
  const h = pageJours(D);
  assert.equal((h.match(/<section class="jt-jour/g) || []).length, 8);
  assert.equal((h.slice(h.indexOf('<nav class="jt-points"'), h.indexOf('</nav>')).match(/<button/g) || []).length, 8);
  assert.match(h, /<nav class="jt-points"[^]*?aria-current="true"/);
  assert.match(h, /<button class="jt-zoom" data-zoom aria-pressed="false"/); // C141 : le bouton de zoom
  const p0 = pageJour(D, D.jours[0], 0);
  assert.match(p0, /<header class="jt-tete"><h2>lundi 14<\/h2><span class="jt-nb" aria-label="3 cartes">3<\/span><button class="jt-menu-b" data-menu/);
  const ordre = ['data-sorte="rdv"', 'data-id="b"', 'data-id="a"', 'data-id="c"', '+ Ajouter une carte'].map((x) => p0.indexOf(x)); // C136 : rendez-vous en haut, retards en bas ; C146 : la cochée (c) à la fin
  assert.ok(ordre.every((x, i) => x > 0 && (i === 0 || x > ordre[i - 1])), JSON.stringify(ordre));
  assert.ok(p0.endsWith('+ Ajouter une carte</button></section>'), 'relecture 4 : le coach redit la 1re carte à faire = pas affiché');
  assert.ok(pageJour(D, D.jours[2], 2).endsWith('+ Ajouter une carte</button></section>'));
  assert.match(p0, /<\/ul><button class="jt-encore" data-encore hidden><\/button>/);
  assert.match(p0, /class="jt-carte g-tache faite"/, 'C136 : une carte cochée reste visible, cochée (comme Trello)');
  assert.doesNotMatch(p0, /data-faites|jt-coach/, 'C136 : plus de « Voir les faites » ni de coach sur la page');
  assert.doesNotMatch(p0, /jt-groupe|<h3|jt-pastille|encore \d/, 'plus de groupes ni de pastilles ; un seul nombre (M3)');
  assert.match(pageJour(D, D.jours[3], 3), /Rien de prévu ce jour-là/);
  assert.match(pageJour(D, D.jours[3], 3), /data-aller="0">Revenir à aujourd’hui/);
  // l'heure du rendez-vous en étiquette : le serveur envoie « HH:MM » et l'écrit dans le titre (16 h 30, jamais « 0 h »)
  const r = pageJour(D, jour(AUJ, 0, [{ id: 'r2', genre: 'rdv', titre: '16 h 30 · Dentiste inventé', heure: '16:30' }]), 0);
  assert.match(r, /<span class="t">Dentiste inventé<\/span><span class="d"><span class="jt-et h">16 h 30<\/span>/);
  assert.match(pageJour(D, jour(AUJ, 0, [{ id: 'r3', genre: 'rdv', titre: 'Visite inventée', heure: '09:05' }]), 0), /<span class="jt-et h">9 h 05<\/span>/);
});

test('C1, M3 : « Aujourd’hui · N en retard » en une ligne courte ; le coach sous « + Ajouter une carte » (M2)', () => {
  assert.match(pageJour(D, D.jours[0], 0), /<p class="jt-sous">Aujourd’hui · 1 en retard<\/p>/);
  assert.match(pageJour(D, D.jours[1], 1), /<p class="jt-sous">Demain<\/p>/);
});

test('Relecture 4 : le coach, une seule ligne, jamais la 1re carte redite', () => {
  assert.equal(coachTel(D.jours[0].cartes), '');
  assert.equal(coachTel([]), '<p class="jt-coach">Rien de prévu aujourd’hui : profite, ou ajoute une action.</p>');
  assert.equal(coachTel([{ id: 'x', genre: 'tache', titre: 'X', faite: true }]), '<p class="jt-coach">Tout est fait pour aujourd’hui. Belle journée.</p>');
  const deux = [{ id: 'p', genre: 'tache', titre: 'Premier' }, { id: 'q', genre: 'tache', titre: 'Second', retard: 1 }];
  assert.match(coachTel(deux), /<p class="jt-coach">Commence par « Second »/, 'une carte en retard plus bas : le coach la nomme');
  assert.ok(pageJour(D, jour(AUJ, 0, []), 0).endsWith("+ Ajouter une carte</button></section>"), "C136 : pas de coach sur la page");
});

test('A1 : les étiquettes disent le retard en premier, puis le genre ; noms des jours', () => {
  assert.match(sousLigneTel({ genre: 'relance', retard: 1, titre: 'x' }), /^<span class="jt-et r">En retard de 1 jour<\/span> <span class="jt-et rel">Relance/);
  assert.equal(nomsJour({ date: AUJ, nom: 'lundi 14' }, 0).grand, 'Aujourd’hui');
  assert.equal(nomsJour({ date: '2026-12-15', nom: 'mardi 15' }, 1).grand, 'Demain');
  assert.equal(nomsJour({ date: '2026-12-17', nom: 'jeudi 17' }, 3).petit, 'dans 3 jours');
  assert.match(carteTel({ id: 'x', genre: 'tache', titre: 'A <b>', glissable: true }, AUJ), /A &lt;b&gt;/);
  assert.match(phraseCoach(D.jours[0].cartes), /^Commence par « Payer la facture inventée » : en retard de 2 jours/);
});

test('F2 : fiche pleine page : Fait en tête, puce de retard, Demain et Déplacer à…, Archiver au lieu d’Effacer', () => {
  const f = { id: 't', genre: 'tache', titre: 'Titre inventé', date: '2026-12-12', aujourdhui: AUJ, demain: '2026-12-15', titre_modifiable: true, rubriques: [{ cle: 'prochaine', titre: 'Prochaine étape', texte: 'Appeler', source: 'Claude' }], description: { texte: 'Compris', par: 'claude' } };
  assert.deepEqual(puceTel(f), { texte: 'En retard de 2 jours', retard: true });
  const h = pageFicheTel(f, { retour: 'Jours' });
  assert.ok(h.indexOf('data-principal') < h.indexOf('data-demain') && h.indexOf('data-demain') < h.indexOf('>Notes</h3>'));
  assert.match(h, /‹ Jours/);
  assert.match(h, /Archiver cette action/);
  assert.doesNotMatch(h, /Effacer/);
  assert.equal((choixDeplacer(f).match(/data-vers="2026/g) || []).length, 7);
  assert.match(choixDeplacer(f), /Un jour \(sans date\)/);
  assert.doesNotMatch(pageFicheTel({ ...f, faite: true }), /data-archiver/);
});

test('B3 : Plus : les listes avec un nombre d’abord, les zéros sur une ligne, Siri et Réglages ; « — » si pas lu', () => {
  const h = pagePlus(D);
  assert.match(h, /Rien en attente : <button[^>]*>Réponses prêtes<\/button>, <button[^>]*>Un jour<\/button>, <button[^>]*>À savoir<\/button>\./);
  assert.match(h, /Fait seul<\/span><span class="nb">—<\/span>/);
  assert.match(h, /href="\/siri.html"/);
  assert.match(h, /data-vue="reglages"/);
  assert.equal(ACCES.length, 6);
  assert.match(h, /<button class="lien-b" data-vue="unjour">Un jour<\/button>/, 'M1 : « Un jour » ouvre la page du téléphone, pas l’ancien Programme');
  assert.doesNotMatch(h, /data-vue="programme"/);
  const u = pageUnJour({ aujourdhui: AUJ, groupes: [{ cle: 'zz-sansdate', titre: 'Sans date (un jour)', cartes: [{ id: 'u1', genre: 'tache', titre: 'Ranger le grenier inventé' }] }] });
  assert.match(u, /<span>Un jour<\/span><span class="compteur">1<\/span>/);
  assert.match(u, /data-id="u1"[^]*Ranger le grenier inventé/);
  assert.match(u, /class="rond-b retour4" data-retour/);
  assert.match(pageUnJour({ groupes: [] }), /Rien sans date/);
});

test('J1, D1 : modes téléphone par un nom ({ tel: true }), ordinateur inchangé', () => {
  const d = { aujourdhui: AUJ, attentes: [{ id: 'r1', titre: 'Devis', contact: 'Société Exemple', jours: 12, due: true }, { id: 'r2', titre: 'Pièce', jours: 1 }] };
  const tel = pageAttends(d, { pc: false, tel: true });
  assert.match(tel, /À relancer aujourd’hui/);
  assert.match(tel, /depuis 12 jours/);
  assert.match(tel, /data-recu/);
  assert.doesNotMatch(tel, /h8-cote/);
  assert.match(tel, /data-actualiser-bas/);
  assert.doesNotMatch(tel, /à relancer<\/span> Relance/, 'F4 : pas de redite « à relancer Relance à faire » sur l’iPhone');
  assert.match(pageAttends(d, { pc: true }), /à relancer<\/span> Relance à faire/, 'ordinateur inchangé');
  const pc = pageAttends(d, { pc: true });
  assert.match(pc, /h8-cote/);
  assert.doesNotMatch(pc, /data-actualiser-bas/);
  assert.doesNotMatch(pageAttends(d, { pc: false, tel: false }), /data-recu/);
  const g = { aujourdhui: AUJ, groupes: { en_cours: [{ id: 'd', titre: 'Dossier inventé', prochaine: { genre: 'tache', id: 't', titre: 'Étape', retard: 2 } }], en_attente: [], pas_commences: [{ id: 'p', titre: 'Pas lancé inventé' }] } };
  const dt = pageDossiers4(g, { pc: false, tel: true });
  assert.match(dt, /en retard de 2 jours/);
  assert.doesNotMatch(dt, /en cours<\/span>/);
  assert.match(dt, /h8-apercu">Pas lancé inventé/);
  assert.doesNotMatch(dt, /data-fait-etape/);
});

test('B1 : 4 onglets du téléphone et le micro (C145) ; versions des fichiers nouveaux dans sw.js', () => {
  const html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const onglets = html.slice(html.indexOf('id="onglets"'), html.indexOf('</nav>', html.indexOf('id="onglets"')));
  for (const v of ['jour', 'attends', 'projets', 'plus']) assert.match(onglets, new RegExp(`data-vue="${v}"`));
  assert.match(onglets, /data-vue="programme" class="hors-tel"/);
  assert.match(onglets, /id="parler-tel" class="tel-seul"/);
  assert.match(html, /tel\.css\?v=21/);
  const sw = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  for (const f of ['/tel.css?v=21', '/jours-tel.js?v=23', '/fiche-tel.js?v=4', '/retour.js?v=1', '/plus-tel.js?v=4', '/compteur.js?v=1']) assert.ok(sw.includes(`'${f}'`), f);
  const css = fs.readFileSync(new URL('../public/tel.css', import.meta.url), 'utf8');
  const regles = css.replace(/\/\*[^]*?\*\//g, '').split('}').map((r) => r.trim()).filter((r) => r && !r.startsWith('@media'));
  const horsTel = regles.filter((r) => !/body\.tel|^\.tel-seul|^\.f4 \.ajout-tel|^\}/.test(r.split('{')[0]) && r.includes('{'));
  assert.deepEqual(horsTel, [], 'toute règle de tel.css est rangée sous body.tel (l’ordinateur ne change pas)');
});

test('C135 : vitesse de défilement réglée comme Trello (react-beautiful-dnd) : 0 avant 25 % du bord, 28 px à 5 %, douce au début du geste', () => {
  assert.equal(TRELLO.debut, 0.25); assert.equal(TRELLO.max, 0.05); assert.equal(TRELLO.pxMax, 28);
  assert.equal(vitesseTrello(100, 390, 2000), 0, 'à 100 px du bord d’un conteneur de 390 px : pas encore');
  assert.equal(vitesseTrello(10, 390, 2000), 28, 'tout près du bord : 28 px par image');
  const mi = vitesseTrello(58, 390, 2000); assert.ok(mi > 1 && mi < 28, 'entre les deux : accélère (' + mi + ')');
  assert.ok(vitesseTrello(58, 390, 2000) < vitesseTrello(30, 390, 2000), 'plus près = plus vite');
  assert.equal(vitesseTrello(10, 390, 100), 1, 'au tout début du geste : à peine');
  assert.ok(vitesseTrello(10, 390, 800) < 28, 'avant 1,2 s : encore adouci');
});

test('C136 : ordre par défaut (rendez-vous, puis à jour, puis retards du plus récent au plus ancien) ; une carte glissée garde sa place ; chaque carte dit sa nature', () => {
  const c = [{ id: 'v', retard: 9 }, { id: 'w', retard: 1 }, { id: 'x' }, { id: 'r', genre: 'rdv' }, { id: 'y', retard: 3, ordre: 20261214000 }, { id: 'z' }].map((k) => ({ genre: 'tache', ...k }));
  assert.deepEqual(ordreTel(c, '2026-12-14').map((k) => k.id), ['r', 'x', 'z', 'w', 'y', 'v']);
  assert.deepEqual(ordreTel(c.map((k) => ({ ...k, faite: ['r', 'x', 'y'].includes(k.id) })), '2026-12-14').map((k) => k.id), ['r', 'z', 'w', 'v', 'x', 'y'], 'C146 : les cochées en fin de liste, le rendez-vous reste en tête');
  for (const [g, mot] of [['tache', 'Tâche'], ['relance', 'Relance'], ['echeance', 'Échéance'], ['mail', 'Mail']]) assert.ok(carteTel({ id: 'k', genre: g, titre: 't' }, AUJ).includes('>' + mot + '<'), g);
  assert.ok(carteTel({ id: 'k', genre: 'rdv', titre: '10 h · t', heure: AUJ + 'T10:00' }, AUJ).includes('>Rendez-vous<'));
  const f = carteTel({ id: 'k', genre: 'tache', titre: 't', faite: true }, AUJ);
  assert.ok(f.includes('faite') && !f.includes('deja'), 'cochée : reste visible, comme Trello');
});

test('C137 : bandeau « Ma journée » (faites sur total, Rdv, Tâches, Mails à traiter, Relances) ; mails hors des colonnes ; plus de « À savoir »', () => {
  const d = { aujourdhui: AUJ, jours: [jour(AUJ, 0, [
    { id: 'r', genre: 'rdv', titre: 'Rdv' }, { id: 'a', genre: 'tache', titre: 'A' }, { id: 'b', genre: 'tache', titre: 'B', faite: true },
    { id: 'm', genre: 'tache', sorte: 'mail', titre: 'Traiter le mail' }, { id: 'p', genre: 'mail', titre: 'Réponse prête' }, { id: 'l', genre: 'relance', titre: 'Relancer' }
  ]), jour('2026-12-15', 1, [{ id: 'm2', genre: 'tache', sorte: 'mail', titre: 'Autre mail' }])], alertes_robots: [{ texte: 'Robot en panne' }] };
  assert.deepEqual(compteJour(d), { faites: 1, total: 3, rdv: 1, taches: 1, relances: 1, mails: 3 });
  assert.ok(estMail({ sorte: 'mail' }) && estMail({ genre: 'mail' }) && !estMail({ genre: 'tache' }));
  const h = bandeauTel(compteJour(d));
  assert.match(h, /Ma journée<\/span><b>1 faite sur 3<\/b>/); assert.match(h, /aria-valuenow="33"/);
  for (const mot of ['Rdv', 'Tâche', 'Mails à traiter', 'Relance']) assert.ok(h.includes('<span>' + mot + '</span>'), mot);
  const p = pageJour(d, d.jours[0], 0);
  assert.ok(!p.includes('data-id="m"') && !p.includes('data-id="p"'), 'les mails ne sont plus dans les colonnes');
  assert.ok(!/À savoir|data-alertes/.test(p), 'plus de « À savoir »');
});

test('C144 : chaque compteur ouvre exactement ce qu’il compte, avec ses gestes ; le retard ne compte plus les mails', async () => {
  const { cartesDuCompteur, pageCompteur } = await import('../public/compteur.js');
  const d = { aujourdhui: AUJ, jours: [jour(AUJ, 0, [
    { id: 'r', genre: 'rdv', titre: '10 h · Visite' }, { id: 'a', genre: 'tache', titre: 'A <b>', retard: 2 }, { id: 'b', genre: 'tache', titre: 'B', faite: true },
    { id: 'm', genre: 'tache', sorte: 'mail', titre: 'Traiter le mail', mail: 'https://exemple.test/m', retard: 4 }, { id: 'l', genre: 'relance', titre: 'Relancer' }, { id: 'e', genre: 'echeance', titre: 'Échéance' }
  ]), jour('2026-12-15', 1, [{ id: 'm', genre: 'tache', sorte: 'mail', titre: 'Le même' }, { id: 'p', genre: 'mail', titre: 'Réponse prête' }, { id: 'x', genre: 'tache', titre: 'Demain' }])] };
  const n = compteJour(d), ids = (q) => cartesDuCompteur(d, q).map((c) => c.id);
  assert.deepEqual([ids('rdv'), ids('taches'), ids('mails'), ids('relances')], [['r'], ['a'], ['m', 'p'], ['l']]);
  for (const q of ['rdv', 'taches', 'mails', 'relances']) { assert.equal(n[q], ids(q).length, q); assert.ok(bandeauTel(n).includes(`<button class="bt-c" data-compteur="${q}"`), q); }
  const h = (q) => pageCompteur(q, cartesDuCompteur(d, q));
  const gestes = (q) => [...h(q).matchAll(/data-geste="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(gestes('taches'), ['ouvrir', 'fait', 'demain', 'archiver']);
  assert.deepEqual(gestes('mails').slice(0, 4), ['ouvrir', 'fait', 'archiver', 'mail'], 'un mail : pas de « Demain » (il resterait compté)');
  assert.deepEqual(gestes('rdv'), ['rdv'], 'un rendez-vous s’ouvre seulement');
  assert.match(h('taches'), /1 tâche<\/h2>[^]*A &lt;b&gt;[^]*En retard de 2 jours/); assert.match(h('relances'), />Reçu</);
  assert.match(pageCompteur('relances', []), /0 relance<[^]*Aucune relance à faire/);
  assert.match(pageJour(d, d.jours[0], 0), /Aujourd’hui · 1 en retard/, 'les mails ne sont pas dans la colonne');
});

test('C145 : une seule case « Notes » : le mot, sinon la description corrigée ; Claude sans redire les dates ; rien de perdu', () => {
  const claude = 'Créée le 26/11.\nPrévue mardi 15 décembre.\nContact : Société Exemple.';
  assert.deepEqual(texteNotes({ description: { texte: claude, par: 'claude', claude } }), { texte: '', action: 'mot', su: ['Contact : Société Exemple.'] });
  assert.deepEqual(texteNotes({ mot: { texte: 'Mon mot' }, description: { texte: claude, par: 'claude', claude } }).texte, 'Mon mot');
  assert.deepEqual(texteNotes({ description: { texte: 'Ma description', par: 'moi', claude } }), { texte: 'Ma description', action: 'description', su: ['Contact : Société Exemple.'] });
  assert.deepEqual(texteNotes({ mot: { texte: 'Mon mot' }, description: { texte: 'Ma description', par: 'moi', claude } }), { texte: 'Mon mot', action: 'mot', su: ['Ma description', 'Contact : Société Exemple.'] });
  assert.deepEqual(texteNotes({ description: { texte: 'Créée le 26/11 depuis un mail de Société Exemple.', par: 'claude' } }).su, ['Créée le 26/11 depuis un mail de Société Exemple.'], 'l’origine utile reste');
  const h = pageFicheTel({ id: 't', genre: 'tache', titre: 'T', date: AUJ, aujourdhui: AUJ, mail: 'outlook:1', mot: { texte: 'a <b>' }, rubriques: [] });
  assert.equal((h.match(/data-mot/g) || []).length, 1);
  assert.match(h, /a &lt;b&gt;/); assert.match(h, /Ouvrir le mail/); assert.doesNotMatch(h, /Ton mot|a compris/);
});

test('C156 : tenir une tâche ou une relance montre « Lâcher ici pour archiver » ; jamais une échéance ni un rendez-vous', () => {
  assert.deepEqual(['tache', 'relance', 'echeance', 'rdv'].map(archivable), [true, true, false, false]);
});

test('C166 : une carte cochée à l’instant puis archivée : « fait » part avant « archiver » (téléphone et ordinateur)', () => {
  const lire = (n) => fs.readFileSync(new URL(`../public/${n}`, import.meta.url), 'utf8');
  assert.match(lire('jours-tel.js'), /await li\.partir\(\);\s+const r = await o\.action\(\{ action: 'archiver'/);
  assert.match(lire('huit.js'), /await li\.envoi\.catch[^\n]+\s+const r = await o\.action\(\{ action: 'archiver'/);
});

test('C171 (ECR15) : iPhone en sombre, panneaux et cartes clairs = textes foncés ; jamais un texte variable sur un fond blanc fixe', () => {
  const css = fs.readFileSync(new URL('../public/tel.css', import.meta.url), 'utf8');
  assert.match(css, /body\.tel \.a4\.jt :is\(\.jt-jour, \.jt-zoom\) \{[^}]*--texte: #1F2328;[^}]*--gris: #4A4D53;[^}]*color: var\(--texte\)/);
  for (const s of ['.h8-recu', '.jt-info']) assert.match(css, new RegExp(`body\\.tel (?:\\.a4 )?\\${s} \\{[^}]*background: var\\(--surface\\)`), s);
});

test('C174 (ECR15) : contraste renforcé, jamais le bleu foncé sur fond sombre ; étiquettes des cartes à 16 px', () => {
  const css = fs.readFileSync(new URL('../public/tel.css', import.meta.url), 'utf8');
  assert.match(css, /@media \(prefers-color-scheme: light\) \{ :root\.contraste:not\(\.sombre\) body\.tel\.v4 \{[^}]*--accent: #123C8C/);
  assert.match(css, /@media \(prefers-color-scheme: dark\) \{ :root\.contraste:not\(\.clair\) body\.tel\.v4 \{[^}]*--accent: #9CC0FF/);
  assert.match(css, /prefers-contrast: more\) and \(prefers-color-scheme: dark/);
  assert.match(css, /\.jt-carte \.d \{[^}]*font-size: \.9412rem/);
});

test('C177 (ECR15) : aucun texte sous 16 px, sauf la barre du bas du téléphone (C130) et les pictogrammes', () => {
  for (const f of ['tel.css', 'huit.css']) {
    const css = fs.readFileSync(new URL('../public/' + f, import.meta.url), 'utf8').replace(/\/\*[^]*?\*\//g, '');
    for (const r of css.split('}')) {
      const [, n, u] = /font-size: ?([\d.]+)(px|rem)/.exec(r) || [], px = u === 'rem' ? n * 17 : Number(n);
      if (n && px < 15.9) assert.match(r, /\.onglets button|\.h8-entre b|::before|::after/, f + ' : ' + r.trim().slice(0, 120));
    }
  }
});

test('C178 (ECR14) : « réussi » est signé par l’utilisateur, avec la date, la version et sa réponse', () => {
  const d = fs.readFileSync(new URL('../docs/DECISIONS-AGENDA.md', import.meta.url), 'utf8').split(/\r?\n/).find((l) => l.startsWith('| C178 |')) || '';
  assert.match(d, /16\/12\/2026.*ECR14.*qg-v308.*« C'est bon »/);
});
