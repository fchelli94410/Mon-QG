// D102 (13/12/2026) : audit de forme de l'écran /compta location meublée (10 corrections + 3 chiffres « à vérifier » contrôlés à la source).
// Données inventées (biens « Bien A », « Bien B », année fictive) : rien de Franck.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { chiffresPapiers, etatBilan } from '../api/_compta_bilan.js';
const require = createRequire(import.meta.url);
require('../public/compta-ui.js');
require('../public/compta-papiers.js');
require('../public/compta-bilan.js');
require('../public/compta-comptable.js');
require('../public/compta-agenda.js');
const ui = globalThis.ComptaUI, V = globalThis.ComptaVues;
const txt = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

const deb = (i) => ({ date: `2040-0${1 + (i % 9)}-0${1 + (i % 9)}`, montant: 10 + i, libelle: `Achat ${i}`, compte: 'Banque', sens: 'debit' });
const LISTE = Array.from({ length: 7 }, (_, i) => deb(i));

test('une seule liste des dépenses à justifier (aJustifierListe) : même nombre dans Papiers et dans le parcours du bilan', () => {
  const d = { annee: 2040, total: { manque: 0 }, manquants: [], banque: { parStatut: { 'à justifier': 7 }, aJustifierListe: LISTE, enRetard: LISTE.slice(0, 3) } };
  const PL = V.papiersListes({ id: 'lmnp' }, d);
  assert.equal(PL.depenses.n, 7);
  assert.equal(chiffresPapiers(d).depenses, 7);
  // un crédit dans la liste n'est jamais une dépense
  const d2 = { ...d, banque: { ...d.banque, aJustifierListe: [...LISTE, { ...deb(9), sens: 'credit' }] } };
  assert.equal(V.papiersListes({ id: 'lmnp' }, d2).depenses.n, 7); assert.equal(chiffresPapiers(d2).depenses, 7);
});

test('Résultats : total en haut (même composant que l’Accueil, D106 R1), mois incomplets comptés, écart avec la liasse dit une fois', () => {
  const CF = { an: 2040, dernierMoisClos: 12, total: { loyers: 300000, depenses: 50000, pret: 120000, impots: 10000, reste: 120000, complet: true },
    biens: [{ nom: 'Bien A', loyers: 300000, depenses: 50000, pret: 120000, impots: 10000, reste: 120000, complet: true, prets: [], manques: [] }],
    mois: [{ mois: '2040-01', loyers: 1, depenses: 0, pret: 0, impots: 0, reste: 1, complet: true, manques: [] }, { mois: '2040-02', loyers: 1, depenses: 0, pret: 0, impots: 0, reste: 1, complet: false, manques: ['x'] }], manques: [], sources: [] };
  const p = { an: 2040, close: true, cashflow: CF, biens: [{ nom: 'Bien A', resultatComptable: -1013817 }], total: { resultatComptable: -1013817 },
    fiscalDefinitif: { comptable: { resultat: -1006900, ecartRegistre: -6917 } } };
  const h = V.bilan({ id: 'lmnp' }, { annee: 2040, _photo: p }, ui), t = txt(h);
  assert.match(h, /cf-duo/); assert.doesNotMatch(t, /Total de la location meublée|· registre/);
  assert.match(t, /2 mois, dont 1 incomplet/); assert.doesNotMatch(t, /en vert, \d+ en rouge/);
  assert.match(t, /la liasse corrigée du cabinet retient −10 069,00 € \(écart de 69,17 €, registre plus bas/); assert.match(t, /La liasse déposée fait foi/);
  assert.doesNotMatch(t, /déjà rapproché/); // relecture G4 : rien d'affirmé sans le lire
  assert.doesNotMatch(t, /[Tt]ouche /);
});

test('année close : Papiers et Agenda sans action ni échéance', () => {
  const d = { annee: 2040, annee_close: 'tout fourni', total: { manque: 0 }, manquants: [], banque: null };
  const pa = V.papiers({ id: 'lmnp' }, d, ui);
  assert.match(txt(pa), /Année 2040 close/); assert.doesNotMatch(pa, /data-action="(deposer|scanner)"/);
  const ag = V.agenda({ id: 'lmnp' }, { ...d, _photo: { an: 2040, close: true } }, ui);
  assert.match(txt(ag), /Année 2040 close/);
});

test('Bilan comptable : aucun texte technique (chemin, outil, moteur, prénom) ; amortissements avec la liasse du cabinet', async () => {
  const AN = 2040, APRES = `${AN + 1}-03-01`;
  const e39 = { sourceB: 'onglet Reports', decide: true, prorata: false, nonReparti: {}, total: { dotations: 300000, B: 50000, C: 100000, G: 20000, H: 130000 },
    biens: [{ nom: 'Bien A', dotations: 300000, B: 50000, C: 100000, G: 20000, H: 130000 }] };
  const ch = { an: AN, registre: 'Compta/LMNP 2040 - Registre.xlsx', erreurs: [], autocontrole: { ok: true, anomalies: [] }, e39,
    cumulAmortissements: { parBien: {}, constats: [] }, controles: { a_verifier: [] }, feuille: { signable: true, raisons: [] },
    liasse: { controles: [], d2031: { benefice: 0, deficit: 0 }, d2042: {}, a: { net: 1 }, c: { brutFin: 1 }, erreurs: [] }, biens: [{ nom: 'Bien A', lignesRecettes: [], lignesCharges: [] }] };
  const deps = { at: 'j', auj: APRES, ce: { cleCopie: () => 'k', copieLue: async () => ({}), copieGardee: async () => true }, lmnp: { aujourdhuiParis: () => APRES },
    config: { LMNP: { anneesCloses: { [AN]: 'tout fourni' }, biens: [] }, PERSO: {}, CALENDRIER: {} }, chiffres: async () => ch,
    etat: async () => ({ pointage: { juge: { entrees: { historiques: [] } } } }), resume: () => ({ total: { manque: 0 }, manquants: [], banque: { aJustifierListe: [] } }),
    signature: async () => ({ signature: { etat: 'non signée' } }), archives: async () => { throw new Error('dossier introuvable'); } };
  const b = await etatBilan('lmnp', new URLSearchParams(`an=${AN}`), deps);
  const h = V.comptable({ id: 'lmnp' }, { annee: AN, _photo: { an: AN }, _bilan: b }, ui);
  for (const r of [/config\//, /api\//, /etat_lmnp/, /moteur/, /op archives/, /\boutil\b/]) assert.doesNotMatch(txt(h), r);
  assert.match(h, /class="bc-num"/);
  assert.doesNotMatch(h, /<th>Cumul déduit<\/th>/); assert.match(txt(h), /Cumul déduit par appartement : pas encore disponible/); // D106 (B7)
  // liasse du cabinet lue : note sous le tableau
  const b2 = { ...b, amortissements: { ...b.amortissements, cabinet: { reportFin: 2336100, ecart: 6917 } } };
  assert.match(txt(V.comptable({ id: 'lmnp' }, { annee: AN, _photo: { an: AN }, _bilan: b2 }, ui)), /Liasse du cabinet : 23 361,00 € reportés.*le registre en compte 69,17 € de plus.*la liasse déposée fait foi/);
  // relecture G3 : écart inconnu = « à vérifier », jamais « égal au registre »
  const b3 = { ...b, amortissements: { ...b.amortissements, cabinet: { reportFin: 2336100, ecart: null } } };
  const t3 = txt(V.comptable({ id: 'lmnp' }, { annee: AN, _photo: { an: AN }, _bilan: b3 }, ui));
  assert.match(t3, /écart avec le registre : à vérifier/); assert.doesNotMatch(t3, /égal au registre/);
});

test('relecture G1-G2 : l’Accueil compte les papiers comme Papiers (cases seules) ; les autres entités gardent leur total', async () => {
  require('../public/compta-accueil.js');
  const cases = [{ document: 'Avis de taxe', debits: [] }, { document: 'Justificatifs du mois', debits: [deb(1)] }];
  const banque = { parStatut: { 'à justifier': 7 }, aJustifierListe: LISTE, moisManquants: ['2040-03'], comptesManquants: [{ compte: 'Banque', mois: ['2040-03'] }], nonLus: ['x.pdf'] };
  const h = txt(V.accueil({ id: 'lmnp' }, { annee: 2040, total: { ok: 5, manque: 2 }, manquants: cases, banque, _photo: { an: 2040 } }, ui));
  assert.match(h, /5 papiers reçus · 1 manquant /); // D106 (A2) assert.match(h, /7 dépenses à justifier/);
  const f = txt(V.accueil({ id: 'fci', nom: 'FCI' }, { annee: 2040, total: { ok: 5, manque: 12 }, manquants: [], banque: { ...banque, aJustifierListe: undefined } }, ui));
  assert.match(f, /12 papiers attendus/);
});

test('serveur : écart registre − liasse en centimes ; total reporté de la liasse lu par fiscalDefinitif', async () => {
  const { fiscalDefinitif } = await import('../api/_compta_etat.js');
  const cfg = { plaquettesCorrigees: { 2040: { resultatFiscal: 0, b: { 310: -10069 }, e39C: { H: 23361 } } } };
  const r = await fiscalDefinitif(2040, { configLmnp: cfg, configPerso: {} }, -1013817);
  assert.equal(r.fiscalDefinitif.comptable.resultat, -1006900); assert.equal(r.fiscalDefinitif.comptable.ecartRegistre, -6917);
  assert.equal(r.fiscalDefinitif.amortReportesCumul, 2336100);
  assert.equal((await fiscalDefinitif(2040, { configLmnp: cfg, configPerso: {} })).fiscalDefinitif.comptable.ecartRegistre, undefined);
});

// D106 (audit « ce qui manque pour 9 », A1 à A3) : Accueil sans date redite, papiers sans contradiction, entrées d'argent comme Papiers
test('D106 Accueil : « N papiers reçus · N introuvables » puis « aucun autre papier attendu » ; entrées d’argent mêmes mots et icône que Papiers', () => {
  require('../public/compta-accueil.js');
  const banque = { etat: 'bloquant', entrees: { bloquant: true, questions: [{ date: '2040-01-02', montant: 1 }, { date: '2040-01-03', montant: 2 }] }, bloquantDebits: true, moisManquants: [], aJustifierListe: [] };
  const h = V.accueil({ id: 'lmnp' }, { annee: 2040, total: { ok: 240, manque: 0, introuvable: 3 }, manquants: [], banque, _photo: { an: 2040, lu_le: '2040-12-13T10:00:00Z' } }, ui), t = txt(h);
  assert.match(t, /240 papiers reçus · 3 introuvables aucun autre papier attendu à ce jour/); assert.doesNotMatch(t, /\b0 manquant|registre lu le/);
  assert.match(t, /2 entrées d’argent à expliquer dire d’où vient chaque virement · dans Papiers/); assert.doesNotMatch(t, /lignes du relevé en retard/);
  assert.match(h, /background:#FFF4E0;color:#9A6212"><svg[^>]*><path d="M3 10l9-6/, 'icône banque, comme dans Papiers');
});
