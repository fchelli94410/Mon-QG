// Action 41a (21/12/2026, feuille de route refaire-zero, section D) : déclaration de revenus déposée lue une fois et rangée en
// faits (compta/faits/declaration.js), par le même échange que l'avis (api/_compta_faits_avis.js, sorte « declaration »).
// « Fini quand » : chaque case imprimée rangée (centimes ou coche), informations connues de l'administration par payeur
// (sommes = total = case), toute case imprimée appartient à l'action 40 ou 41 (config), 2e passage = 0 écriture.
// Données INVENTÉES (dépôt public) : la mise en page reprend celle d'une déclaration « pdftotext -layout ».
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { faitsDeclaration, lectureDeclaration, controlesDeclaration, jeuDeclaration, VERSION_DECLARATION } from '../compta/faits/declaration.js';
import { rangerAvis, reglagesAvis } from '../api/_compta_faits_avis.js';
import { rangerAvis as robot } from '../compta/preuves/avis.mjs';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const S = sha('pdf declaration fictive');

/** déclaration fictive : cases, avance, informations de l'administration (2 payeurs), plateformes (une en double), compte étranger */
function declFictive({ tr2 = '12', total = '30', case2tr = '30', autre = '' } = {}) {
  return [
    '                                   2',
    '                  Déclaration des revenus 2031 (2042 / 2042 C / 2042 RICI)',
    'Traitements, salaires',
    '   1GB Revenus des associés et gérants - Déclarant 1 : 5000',
    'Revenus de capitaux mobiliers (2042 et 2042C)',
    `   2TR Produits de placement à revenu fixe sans abattement : ${case2tr}`,
    '   2CK Crédit d\'impôt prélèvement forfaitaire déjà versé : 4',
    '   8UU Case à cocher : compte bancaire à l\'étranger : X',
    'Avance de 60 % de réductions et crédits d\'impôt versée en début d\'année sur votre compte bancaire :',
    'Déclarant 1 : 700',
    autre,
    'Informations connues de l\'administration avant modifications éventuelles par le déclarant',
    '2TR) Produits de placement à revenu fixe sans abattement',
    '11111111100011 - BANQUE UN : 18 euros',
    `22222222200022 - BANQUE DEUX : ${tr2} euros`,
    `Total : ${total} euros`,
    '',
    '2CK) Crédit d\'impôt prélèvement forfaitaire déjà versé',
    '11111111100011 - BANQUE UN : 4 euros',
    'Total : 4 euros',
    'économie collaborative',
    'Raison sociale ou nom commercial : PLATEFORME A 999999999',
    'Revenu total brut : 900 €',
    'Montant des commissions que vous avez payées : 90',
    'Nombre de transactions réalisées : 3',
    'Raison sociale ou nom commercial : PLATEFORME A 999999999',
    'Revenu total brut : 900 €',
    'Montant des commissions que vous avez payées : 90',
    'Nombre de transactions réalisées : 3',
    '\fProfessions non salariées (2042Cpro)',
    '   5NA Revenus locations meublées non professionnelles - Déclarant 1 : 0',
    '   5GF Locations meublées non professionnelles - Déficit de 2027 : 800',
    '   DSAE Vous êtes affilié pour la sécurité sociale, au régime général des travailleurs indépendants - Déclarant 1 : X',
    'Compte d\'actifs numériques ( 1 )',
    'DEC1 : 0123456789012',
    'Désignation de l’organisme gestionnaire du compte : plateforme crypto',
    'Modalités de détention : TITULAIRE'
  ].join('\n');
}
const lire = (/** @type {string} */ t) => faitsDeclaration({ texte: t, octetsSha: S, nom: 'd', id: 'i' });
const CONNUES = ['1GB', '2TR', '2CK', '8UU', 'avance', '5NA', '5GF', 'DSAE'];
const jeu = (/** @type {string} */ t, /** @type {any} */ x = {}) => {
  const f = lire(t);
  return jeuDeclaration(2031, { docs: [{ doc: f.doc[0], id: 'i', nom: 'd', modifie: null, texte_sha: f.doc[1].texte_sha, faits: f.faits }], ancienne: null, manquant: null, attendus: CONNUES, connues: CONNUES, ...x }, new Date('2026-01-01')).jeu[1];
};

test('action 41a : chaque case imprimée est rangée telle quelle (centimes, coche, année du déficit), avec sa place et son libellé', () => {
  const t = declFictive();
  const f = lire(t);
  assert.deepEqual(f.aProuver, []);
  const r = lectureDeclaration(f.faits);
  assert.deepEqual(r.cases, { '1GB': 500000, '2TR': 3000, '2CK': 400, '8UU': 'X', avance: 70000, '5NA': 0, '5GF': 80000, DSAE: 'X' });
  assert.equal(f.faits.find(([, v]) => v.champs.case_imprimee === '5GF')?.[1].periode_imprimee, '2027');
  assert.equal(f.faits.find(([, v]) => v.champs.case_imprimee === '8UU')?.[1].libelle_imprime, 'Case à cocher : compte bancaire à l\'étranger', 'libellé jusqu\'au dernier « : »');
  assert.deepEqual(r.admin['2TR'].payeurs.map((p) => [p.siret, p.montant]), [['11111111100011', 1800], ['22222222200022', 1200]]);
  assert.equal(r.eco.length, 2, 'un bloc imprimé deux fois reste deux blocs (doublon jugé par l\'action 40)');
  assert.deepEqual(r.eco[0], { raison: 'PLATEFORME A 999999999', brut: 90000, commissions: 9000, transactions: 3 });
  assert.deepEqual(r.comptes, [{ nature: 'Compte d\'actifs numériques', organisme: 'plateforme crypto' }]);
  for (const [k, v] of f.faits) {
    assert.match(k, new RegExp(`^fait:declaration:${S}:o\\d+:${VERSION_DECLARATION}$`));
    assert.equal(v.texte_sha, sha(t));
    if (Number.isInteger(v.montant) && v.champs.case_imprimee !== 'avance') assert.ok(t.slice(Number(/:o(\d+):/.exec(k)?.[1])).split('\n')[0].includes(String(Math.abs(v.montant) / 100)), `place de ${v.libelle_imprime}`);
  }
  assert.equal(f.doc[1].pages, 2);
});

test('action 41a : contrôles = somme des payeurs = total = case ; un faux est à prouver, jamais complet', () => {
  assert.deepEqual(controlesDeclaration(lectureDeclaration(lire(declFictive()).faits)).map((c) => c.juste), [true, true, true, true]);
  const ok = jeu(declFictive());
  assert.equal(ok.complet, true); assert.equal(ok.compteurs.attendus_lus, CONNUES.length);
  const faux = jeu(declFictive({ tr2: '13' }));
  assert.equal(faux.complet, false); assert.ok(faux.a_prouver.some((/** @type {any} */ a) => /somme des payeurs/.test(a.raison)));
  const caseFausse = jeu(declFictive({ case2tr: '31' }));
  assert.ok(caseFausse.a_prouver.some((/** @type {any} */ a) => /total imprimé = case 2TR/.test(a.raison)));
});

test('action 41a : case imprimée hors des actions 40 et 41, case exigée absente, valeur illisible, ligne inconnue : à prouver', () => {
  const hors = jeu(declFictive({ autre: '   7ZZ Case inventée : 5' }));
  assert.ok(hors.a_prouver.some((/** @type {any} */ a) => /7ZZ imprimée mais dans aucune action/.test(a.raison)));
  const manque = jeu(declFictive().replace(/^.*1GB.*$/m, ''));
  assert.ok(manque.a_prouver.some((/** @type {any} */ a) => /1GB exigée et non rangée/.test(a.raison)));
  for (const v of ['5 000', '50,5', '−5', '5 €']) {
    const f = lire(declFictive().replace('Déclarant 1 : 5000', `Déclarant 1 : ${v}`));
    assert.ok(f.aProuver.some((a) => a.cle === '1GB'), v);
    assert.ok(!f.faits.some(([, x]) => x.champs.case_imprimee === '1GB' && 'montant' in x), v);
  }
  const inconnue = lire(declFictive({ autre: 'Somme mystérieuse : 12' }));
  assert.ok(inconnue.aProuver.some((a) => a.cle === 'ligne_inconnue'));
  const deux = jeu(declFictive({ autre: '   2CK Crédit d\'impôt prélèvement forfaitaire déjà versé : 4' }));
  assert.ok(deux.a_prouver.some((/** @type {any} */ a) => /2CK imprimée 2 fois/.test(a.raison)));
});

test('action 41a : ancienne saisie (config cases2042) en comparaison seulement', () => {
  const j = jeu(declFictive(), { ancienne: { '1GB': 5000, '2TR': 31, '8UU': true, '4BA': 1 } });
  assert.deepEqual(j.comparaison, [{ cle: '1GB', egal: true }, { cle: '2TR', egal: false }, { cle: '8UU', egal: true }, { cle: '4BA', egal: null }]);
  assert.equal(j.compteurs.ecarts_ancienne, 1); assert.equal(j.lecture.cases['2TR'], 3000);
});

test('action 41a : rangée par le même échange que l\'avis (sorte « declaration »), lue une fois, 2e passage = 0 écriture', async () => {
  const t = declFictive(), octets = Buffer.from('pdf declaration fictive');
  const faits = creerFaits(stockageMemoire());
  const reglages = { dossier: 'impots', motif: /^2032-\d\d-\d\d - Declaration revenus 2031\.pdf$/, ancienne: null, attendus: CONNUES, connues: CONNUES };
  const lister = async () => [{ nom: '2032-06-01 - Declaration revenus 2031.pdf', id: 'id-d' }, { nom: '2032-06-01 - Declaration revenus fonciers 2031.pdf', id: 'x' }];
  const d = { faits, reglages, lister, telecharger: async () => ({ nom: 'n', octets, empreinte: S }), maintenant: new Date('2026-01-01T00:00:00Z'), sorte: 'declaration' };
  const r1 = await rangerAvis('at', 2031, {}, d);
  assert.equal(r1.aLire.length, 1); assert.equal(r1.aLire[0].id, 'id-d');
  const r2 = await rangerAvis('at', 2031, { avis: [{ id: 'id-d', empreinte: S, texte: t }] }, d);
  assert.equal(r2.ok, true); assert.equal(r2.complet, true); assert.equal(r2.attendusLus, CONNUES.length); assert.equal(r2.controlesJustes, 4);
  const r3 = await rangerAvis('at', 2031, {}, d);
  assert.equal(r3.deja, true); assert.equal(r3.ecrites, 0);
  assert.ok((await faits.jeuActif('declaration', 2031)), 'jeu « declaration », distinct du jeu « avis »');
  assert.equal(await faits.jeuActif('avis', 2031), null);
  assert.equal((await rangerAvis('at', 2031, {}, { ...d, sorte: 'inconnue' })).ok, false);
});

test('action 41a : réglages dans config/perso.json (motif, cases exigées, cases des actions 40 et 41), robot par sorte', async () => {
  const r = reglagesAvis(2025, undefined, 'declaration');
  assert.ok(r && r.motif.test('2026-06-03 - Declaration revenus 2025.pdf'));
  assert.ok(!r.motif.test('2026-06-03 - Declaration revenus fonciers 2025.pdf'));
  for (const k of r.attendus) assert.ok(r.connues.includes(k), `${k} exigée et rattachée à une action`);
  const appels = /** @type {string[]} */ ([]);
  const logs = /** @type {string[]} */ ([]);
  const code = await robot(2031, async (q) => { appels.push(q); return { ok: true, deja: true, avis: 1, champsLus: 8, attendus: 8, attendusLus: 8, controlesJustes: 4, controlesFaux: 0, ecartsAncienne: 0, aProuver: 0 }; }, (m) => logs.push(m), () => '', 'declaration');
  assert.equal(code, 0); assert.equal(appels[0], 'op=avisfaits&an=2031&sorte=declaration'); assert.match(logs[0], /^Déclaration déposée 2031 : /);
  const code2 = readFileSync(new URL('../compta/faits/declaration.js', import.meta.url), 'utf8');
  assert.doesNotMatch(code2, /\d{5,}/, 'aucun montant ni identifiant dans le code');
});

test('action 41a (relecture) : rubrique sans total, valeur passée à la ligne, 2e revenu brut sans raison sociale, sorte piégée : à prouver ou refus', async () => {
  const sansTotal = jeu(declFictive().replace('Total : 4 euros', ''));
  assert.equal(sansTotal.complet, false); assert.ok(sansTotal.a_prouver.some((/** @type {any} */ a) => /non vérifiable/.test(a.raison)));
  const ligne = lire(declFictive({ autre: '   7JW Réduction inventée :\n1500' }));
  assert.ok(ligne.aProuver.some((a) => a.cle === '7JW'));
  const brut = lire(declFictive().replace('Nombre de transactions réalisées : 3\nRaison sociale ou nom commercial : PLATEFORME A 999999999\n', 'Nombre de transactions réalisées : 3\n'));
  assert.ok(brut.aProuver.some((a) => a.cle === 'eco_brut'), 'rattaché à aucune plateforme, jamais à la précédente');
  const d = { faits: creerFaits(stockageMemoire()), reglages: { dossier: 'd', motif: /x/, ancienne: null }, lister: async () => [], telecharger: async () => { throw new Error('jamais'); }, sorte: 'constructor' };
  assert.equal((await rangerAvis('at', 2031, {}, d)).ok, false);
});
