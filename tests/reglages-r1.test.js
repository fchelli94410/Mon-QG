// Lot R1 Réglages (14/12/2026, D135, REG1-REG5) : registre unique des comptes et rubrique Collecte, écrits avant le code (D65).
// Données de test inventées (aucune valeur de l'utilisateur) ; un test lit aussi les vrais réglages pour REG1 (pas de valeur inventée).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { registre, collecte, verifierRegistre, problemesLecture } from '../api/_compta_reglages.js';
const require = createRequire(import.meta.url);
const json = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const charger = () => { require('../public/compta-ui.js'); require('../public/compta-reglages.js'); return globalThis.ComptaReglages; };

const REG = { comptes: [
  { id: 'a', banque: 'Banque A', nom: 'Banque A', lien: { pointage: ['A'] }, site: 's2', iban: null, cartes: [], cartesNote: 'aucune carte', organisation: 'bien X' },
  { id: 'b', banque: 'Banque B', nom: 'Banque B', lien: { pointage: ['B'] }, iban: 'FR7612345678901234567890123', cartes: [{ usage: 'carte perso', fin: '1234' }, { usage: 'carte 2', fin: null }] },
  { id: 'c', banque: 'Banque C', nom: 'Banque C', lien: { societe: 'soc' }, iban: null, cartes: [] },
  { id: 'd', banque: 'Banque D', nom: 'Banque D', lien: { pointage: ['D'] }, iban: null, cartes: [] },
] };
const LMNP = {
  chemins: { BANQUES: 'Racine/Banques' },
  comptesPointes: [['A', 'A'], ['B', 'B'], ['D', 'D'], { dossier: 'D', compte: 'D sous', ouvert: '2026-07-06' }],
  biens: [{ id: 'x', nom: 'Bien X', prets: [{ compte: 'A', numero: 'N1' }, { compte: 'A', numero: 'N2' }] }, { id: 'y', nom: 'Bien Y', prets: [{ compte: 'B', numero: 'N3' }] }, { id: 'z', nom: 'Banques', prets: null }],
};
const PERSO = { releves: { comptes: ['B'] } };
const SOC = [{ id: 'soc', nom: 'Société', releves: { dossier: 'Racine/Soc/Banque', comptes: [{ compte: '512001', nom: 'compte courant' }, { compte: '512200', nom: 'compte excédent' }] } }];

test('REG1-REG2 : fiche = registre + données lues (entités, biens, prêts, dossier, dates), rien recopié', () => {
  const r = registre({ reg: REG, lmnp: LMNP, perso: PERSO, societes: SOC });
  assert.equal(r.comptes.length, 4);
  const a = r.comptes.find((c) => c.id === 'a');
  assert.deepEqual(a.entites, ['lmnp']);
  assert.deepEqual(a.biens, ['Bien X']);
  assert.deepEqual(a.prets.map((p) => p.numero), ['N1', 'N2']);
  assert.equal(a.dossier, 'Racine/Banques/A');
  assert.equal(a.iban, null);
  const b = r.comptes.find((c) => c.id === 'b');
  assert.deepEqual(b.entites, ['lmnp', 'perso'], 'un compte utilisé par 2 entités a ses 2 entités');
  assert.deepEqual(b.cartes, [{ usage: 'carte perso', fin: '1234' }, { usage: 'carte 2', fin: null }]);
  const c = r.comptes.find((x) => x.id === 'c');
  assert.deepEqual(c.entites, ['soc']);
  assert.equal(c.dossier, 'Racine/Soc/Banque');
  assert.deepEqual(c.sousComptes.map((s) => s.nom), ['compte courant', 'compte excédent']);
  const d = r.comptes.find((x) => x.id === 'd');
  assert.deepEqual(d.sousComptes, [{ nom: 'D sous', ouvert: '2026-07-06' }]);
  // un prêt fini (ancien numéro du même prêt) n'est plus « prélevé »
  const L3 = { ...LMNP, biens: [{ id: 'x', nom: 'Bien X', prets: [{ compte: 'A', numero: 'VIEUX', fin: '2025-12' }, { compte: 'A', numero: 'N1' }] }] };
  assert.deepEqual(registre({ reg: REG, lmnp: L3, perso: PERSO, societes: SOC, mois: '2026-12' }).comptes.find((x) => x.id === 'a').prets.map((p) => p.numero), ['N1']);
  // REG2 : un prêt ajouté dans les réglages de la location meublée apparaît sans toucher au registre
  const L2 = { ...LMNP, biens: [...LMNP.biens, { id: 'w', nom: 'Bien W', prets: [{ compte: 'D', numero: 'N9' }] }] };
  assert.deepEqual(registre({ reg: REG, lmnp: L2, perso: PERSO, societes: SOC }).comptes.find((x) => x.id === 'd').biens, ['Bien W']);
});

test('REG1 : numéro de carte entier ou IBAN mal formé refusés ; vrais réglages sans IBAN ni carte inventés', () => {
  assert.deepEqual(verifierRegistre(REG), []);
  assert.match(verifierRegistre({ comptes: [{ id: 'x', banque: 'X', nom: 'X', lien: { pointage: ['X'] }, cartes: [{ usage: 'u', fin: '4970123412341234' }] }] }).join(), /4 derniers chiffres/);
  assert.match(verifierRegistre({ comptes: [{ id: 'x', banque: 'X', nom: 'X', lien: { pointage: ['X'] }, iban: 'FR76 12' }] }).join(), /IBAN/);
  assert.match(verifierRegistre({ comptes: [{ id: 'x', banque: 'X', nom: 'X', lien: {} }] }).join(), /lien/);
  const vrai = json('config/comptes.json');
  assert.deepEqual(verifierRegistre(vrai), []);
  assert.equal(vrai.comptes.length, 9, '9 comptes, comme la maquette validée');
  assert.ok(vrai.comptes.every((c) => c.iban === null), 'aucun IBAN inventé : tous « à renseigner »');
  assert.ok(vrai.comptes.every((c) => (c.cartes || []).every((k) => k.fin === null)), 'aucun chiffre de carte inventé');
  const sites = new Set(json('pc/sites-factures.json').sites.map((s) => s.id));
  for (const c of vrai.comptes) if (c.site) assert.ok(sites.has(c.site), `site ${c.site} connu du robot du PC`);
  // chaque nom de pointage du registre existe dans les réglages de la location meublée (sinon fiche vide)
  const noms = new Set(json('config/lmnp.json').comptesPointes.map((x) => (Array.isArray(x) ? x[1] : x.compte)));
  for (const c of vrai.comptes) for (const n of (c.lien.pointage || [])) assert.ok(noms.has(n), `compte de pointage ${n} connu`);
});

const SITES = [
  { id: 's1', nom: 'Site seul', type: 'operateur' },
  { id: 's2', nom: 'Site à toi', type: 'banque', connexionSeule: false, remarque: 'clavier virtuel' },
  { id: 's3', nom: 'Site code', type: 'plateforme', remarque: 'code à chaque fois' },
  { id: 's4', nom: 'Site perdu', type: 'logiciel' },
];
const BOITES = { rangement: { adresse: 'depot@exemple.test', lmnp: 'Racine/LMNP/<aa>/<bien>', entites: [{ entite: 'Société', racine: 'Racine/Soc' }], perso: { entite: 'Perso', racine: 'Racine/Perso' } },
  boites: [{ id: 'b1', adresse: 'un@exemple.test', lecture: 'tri' }, { id: 'b2', adresse: 'deux@exemple.test', lecture: 'imap' }, { id: 'b3', adresse: 'trois@exemple.test', lecture: 'jamais', consigne: 'jamais lu' }] };
const REGLES = { quiFait: { s3: { qui: 'code', source: 'x' }, s4: { qui: 'toi', source: 'y' } }, suivi: { 'boite:tri': 'Tri', onedrive: 'Fiches' } };

test('REG5 : Collecte = sites, boîtes, dépôt, OneDrive, relevés ; « qui fait » par règle écrite ; chiffres = lignes lues', () => {
  const comptes = registre({ reg: REG, lmnp: LMNP, perso: PERSO, societes: SOC }).comptes;
  const c = collecte({ sites: SITES, boites: BOITES, regles: REGLES, comptes });
  const q = (id) => c.lignes.find((l) => l.id === id);
  assert.equal(q('site:s1').qui, 'appli');
  assert.equal(q('site:s2').qui, 'connexion');
  assert.equal(q('site:s2').comment, 'clavier virtuel');
  assert.equal(q('site:s3').qui, 'code');
  assert.equal(q('site:s4').qui, 'toi');
  assert.equal(q('boite:b1').qui, 'appli');
  assert.deepEqual(q('boite:b1').suivi, { robot: 'Tri' });
  assert.equal(q('boite:b2').suivi, null, 'pas de ligne de fraîcheur pour cette lecture : rien inventé');
  assert.equal(q('boite:b2').comment, 'lue en lecture seule plusieurs fois par jour');
  assert.equal(q('boite:b3').qui, 'jamais');
  assert.equal(q('depot').qui, 'transfert');
  assert.equal(c.lignes.filter((l) => l.type === 'OneDrive').length, 3);
  assert.deepEqual(q('releve:a').suivi, { releves: ['A'] });
  assert.deepEqual(q('releve:d').suivi, { releves: ['D', 'D sous'] }, 'sous-comptes suivis aussi');
  assert.equal(q('releve:a').qui, 'connexion', 'relevé : qui fait = celui du site de la banque');
  assert.equal(q('releve:b').qui, 'inconnu', 'compte sans site connu : « à vérifier », rien deviné');
  assert.equal(q('releve:c').suivi, null, 'compte de société pas suivi par la fraîcheur : « pas encore suivi ici »');
  assert.deepEqual(c.chiffres, { sites: 4, boites: 3, depot: 1, aRegler: 5 }, 'à régler = toi seul, jamais lue, qui fait inconnu');
});

test('REG5 : dernier passage lu dans la fraîcheur, jamais inventé', () => {
  const R = charger();
  const f = { groupes: [{ titre: 'Relevés bancaires', lignes: [{ nom: 'A', date: '2026-11-30', retard: false }, { nom: 'A2', date: '2026-10-31', retard: true }] }, { titre: 'Mails', lignes: [{ nom: 'Tri', quand: '2026-12-14T08:30:00Z', retard: false, robot: true }] }] };
  assert.deepEqual(R.passage({ suivi: { robot: 'Tri' } }, f), { texte: '14/12 à 9 h 30', retard: false });
  assert.deepEqual(R.passage({ suivi: { releves: ['A'] } }, f), { texte: 'relevé au 30/11/2026', retard: false });
  assert.deepEqual(R.passage({ suivi: { releves: ['A', 'A2'] } }, f), { texte: 'relevé au 30/11/2026', retard: true });
  assert.equal(R.passage({ suivi: null }, f), null);
  assert.equal(R.passage({ suivi: { robot: 'Inconnu' } }, f), null);
  assert.equal(R.passage({ suivi: { robot: 'Tri' } }, null), null, 'fraîcheur pas encore lue : rien');
});

test('REG3-REG4 : écran : 10 rubriques (2 actives, 8 « bientôt » sans lien), filtre par entité, fiche avec sa source', () => {
  const R = charger();
  const comptes = registre({ reg: REG, lmnp: LMNP, perso: PERSO, societes: SOC }).comptes;
  const entites = [{ id: 'lmnp', nom: 'Location meublée' }, { id: 'perso', nom: 'Perso' }, { id: 'soc', nom: 'Société' }];
  const h = R.page({ rubrique: 'comptes', comptes, entites, filtre: '' });
  assert.equal((h.match(/class="rg-nav-i/g) || []).length, 10);
  assert.equal((h.match(/class="rg-nav-i rg-bientot"/g) || []).length, 8);
  assert.doesNotMatch(h.match(/<nav[\s\S]*<\/nav>/)[0].replace(/data-rub="(comptes|collecte)"/g, ''), /data-rub=/, 'les rubriques « bientôt » ne s’ouvrent pas');
  assert.equal((h.match(/<tr class="rg-l"/g) || []).length, 4);
  assert.match(h, /à renseigner/);
  assert.match(h, /•••• 1234/);
  assert.doesNotMatch(h, /FR7612345678901234567890123/, 'IBAN masqué dans le tableau (fin seulement)');
  const hs = R.page({ rubrique: 'comptes', comptes, entites, filtre: 'soc' });
  assert.equal((hs.match(/<tr class="rg-l"/g) || []).length, 1, 'filtre Société = seulement ses comptes');
  const fi = R.page({ rubrique: 'comptes', comptes, entites, filtre: '', fiche: 'a' });
  assert.match(fi, /Organisation décidée/);
  assert.match(fi, /bien X/);
  assert.match(fi, /Racine\/Banques\/A/);
  const c = collecte({ sites: SITES, boites: BOITES, regles: REGLES, comptes });
  const hc = R.page({ rubrique: 'collecte', collecte: c, entites, fraicheur: null });
  assert.match(hc, /pas encore suivi ici/);
  assert.match(hc, /href="\/sites"/);
  assert.match(hc, /avec toi : tu te connectes/);
  assert.match(hc, /jamais lue/);
});

test('REG3 : le lien Réglages de /compta ouvre l’écran Réglages', () => {
  const src = readFileSync(new URL('../public/compta.js', import.meta.url), 'utf8');
  assert.match(src, /href="\/reglages-compta"/);
  const v = json('vercel.json');
  assert.ok(v.rewrites.some((r) => r.source === '/reglages-compta' && r.destination === '/compta-reglages.html'));
});

test('Relecture R1 : registre absent ou illisible = problème « registre illisible » et écran « Incomplet », pas 0 compte muet', () => {
  assert.deepEqual(problemesLecture({ registre: true, collecte: true }), []);
  const pb = problemesLecture({ registre: false, collecte: true });
  assert.equal(pb.length, 1);
  assert.match(pb[0], /^registre illisible : config\/comptes\.json/);
  assert.equal(problemesLecture({ registre: false, collecte: false }).length, 2);
  assert.deepEqual(problemesLecture(), [], 'les vrais fichiers du dépôt se lisent');
  const R = charger();
  const h = R.page({ rubrique: 'comptes', comptes: [], entites: [], incomplet: true, problemes: pb });
  assert.match(h, /class="rg-rouge">Incomplet</);
  assert.match(h, /registre illisible/);
});

test('Relecture R1 : prêt fini écarté selon le mois passé (heure de Paris), pas le mois UTC', () => {
  const lm = { ...LMNP, biens: [{ id: 'x', nom: 'Bien X', prets: [{ compte: 'A', numero: 'ANCIEN', fin: '2026-11' }, { compte: 'A', numero: 'N2' }] }] };
  assert.deepEqual(registre({ reg: REG, lmnp: lm, perso: PERSO, societes: SOC, mois: '2026-11' }).comptes.find((c) => c.id === 'a').prets.map((p) => p.numero), ['ANCIEN', 'N2']);
  assert.deepEqual(registre({ reg: REG, lmnp: lm, perso: PERSO, societes: SOC, mois: '2026-12' }).comptes.find((c) => c.id === 'a').prets.map((p) => p.numero), ['N2']);
  const src = readFileSync(new URL('../api/_compta_reglages.js', import.meta.url), 'utf8');
  assert.match(src, /mois: auj\.slice\(0, 7\)/, 'etatReglages passe le mois de aujourdhuiParis()');
});

test('Relecture R1 : téléphone = une ligne résumée par compte (pastille à droite, « N comptes ») ; « ‹ Réglages » caché sur ordinateur', () => {
  const R = charger();
  const r = registre({ reg: REG, lmnp: LMNP, perso: PERSO, societes: SOC });
  const h = R.page({ rubrique: 'comptes', comptes: r.comptes, entites: [{ id: 'lmnp', nom: 'Location' }, { id: 'perso', nom: 'Perso' }, { id: 'soc', nom: 'Société' }] });
  assert.match(h, /<p class="rg-sub rg-mob">4 comptes<\/p>/);
  const lignes = h.match(/<div class="rg-row" data-fiche="/g) || [];
  assert.equal(lignes.length, 4);
  assert.match(h, /<div class="rg-row" data-fiche="a"[^>]*><div class="rg-l1"><b>Banque A<\/b><span><span class="rg-pa"/);
  assert.match(h, /<div class="rg-l2">Bien X · aucune carte · 2 prêts Bien X<\/div>/);
  const css = readFileSync(new URL('../public/compta-reglages.css', import.meta.url), 'utf8');
  const hors = css.split('@media')[0];
  assert.match(hors, /\.rg-retour\.rg-tel,\.rg-mob\{display:none\}/);
  assert.match(css, /@media \(max-width:820px\)\{[^@]*\.rg-mob\{display:block\}[^@]*\.rg-desk\{display:none\}/);
});
