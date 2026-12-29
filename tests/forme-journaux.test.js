// Lot forme-journaux-1 (action 77) : la liste des champs rangés des journaux, et le jugement d'un journal d'après elle. Données inventées.
// Les vrais calculs sont relus ici sans exiger « 0 champ inconnu » : un champ ajouté par un autre lot est dit, il ne casse pas ses essais.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { LISTE, GENRES, attenduDe, controlerListe, dire, formeDe, jugerForme } from '../compta/preuves/forme-journaux.js';
import { ecartsDeCodes, fiche, lireRequete, requete } from '../scripts/forme-journaux.mjs';
import { ARRETS, RAISONS } from '../compta/preuves/journal-message.js';
import { construireJournal } from '../compta/faits/journal.js';
import { cleFin, cleJeu, creerFaits, stockageMemoire } from '../api/_faits.js';
import { rangerJournalEntite } from '../api/_compta_journal_entite.js';
import { AN, CFG, D, P, idDe, monde } from './monde-sans-justificatif.js';
import { copie, juste as journalJuste, poser } from './monde-journaux-justes.js';

const REGLAGES = createRequire(import.meta.url)('../config/journal-entites.json');
const FORMES = ['lmnp', 'fec-lmnp', 'societe'], CALCUL = 'c'.repeat(64);
const ATTENDU = { an: 2031, entite: 'ZORG', cloture: '2031-12-31', comptes: 1, arretes: true, ventes: true, calcul: CALCUL, a_jour: true };
/** valeurs qui n'empêchent PAS de valider, recopiées du tableau relu par deux experts : en changer une demande de changer cette ligne */
const PERMISES = {
  'lmnp': {
    '.erreur': '',
    '.raisons[].code': 'fec-absent fin-annee-en-attente-papiers', // lot attente-papiers-1
    '.journal.statut': 'brouillon valide',
    '.journal.raisons[].code': 'operations-hors-comptes-suivis-a-prouver sans-justificatif validation-dans-un-autre-lot achats-de-decembre-a-prouver achats-de-decembre-carte-lus factures-de-l-exercice-a-prouver factures-de-l-exercice-lues', // lot factures-dites-1 ; lots hors-suivis-a-prouver-1, achats-decembre-carte-1
    '.journal.ecritures[].origine': 'banque od ouverture',
    '.journal.ecritures[].lignes[].statut': 'prouve reliee a-prouver',
    '.journal.balance.*.statut': 'prouve a-prouver',
    '.journal.controles_banque.releves[].etat': 'juste à cheval hors exercice',
    '.journal.listes.dettes_avant.etat': 'lue', // lot dette-reglee-2
    '.journal.prets[].etat': 'partage',
    '.fin_annee.familles[].etat': 'complete en-attente-papiers', // lot attente-papiers-1
    '.ouverture.controle.statut': 'lu-cabinet',
    '.ouverture_banque.comptes[].etat': 'bonne sans-ouverture',
    '.plateformes.familles[].etat': 'complete',
    '.autre_profil.familles[].etat': 'complete',
    '.gerants.familles[].etat': 'complete',
    '.conciergerie.familles[].etat': 'complete',
    '.tva_commissions.familles[].etat': 'complete' },
  'fec-lmnp': {
    '.erreur': 'fec-absent',
    '.comparaison.raisons[].code': 'journal-brouillon raisons-du-journal lignes-a-prouver lignes-retirees-a-prouver',
    '.comparaison.comptes[].causes[].statut': 'explique',
    '.comparaison.comptes[].etat': 'egal egal-lignes-differentes ecart',
    '.comparaison.resultat.passage[].statut': 'explique',
    '.comparaison.causes_non_calculees[].famille': 'interets-courus' },
  'societe': {
    '.ecritures[].origine': 'banque od ouverture piece',
    '.ecritures[].lignes[].statut': 'prouve repris-n-1 reliee',
    '.balance.*.statut': 'prouve repris-n-1',
    '.statuts[].statut': 'prouve',
    '.comparaison.lignes[].cause': 'null explique solde-egal an-solde-nul repris-cabinet',
    '.comparaison.lignes[].statut': 'prouve repris-n-1',
    '.comparaison.resultat_avant_is.cause': 'ecarts-des-comptes',
    '.comparaison.resultat_avant_is.statut': 'prouve repris-n-1' } };
const juste = (/** @type {string} */ nom) => journalJuste(nom, ATTENDU);
const champs = (/** @type {any} */ r) => r.bloquants.map((/** @type {any} */ x) => `${x.champ}=${x.vu}`);

test('la liste est bien formée ; une liste abîmée arrête tout, jamais une liste réduite', () => {
  assert.deepEqual(controlerListe(LISTE), []);
  const ko = (/** @type {(f: any, l: any) => void} */ abimer, /** @type {RegExp} */ dit) => { const l = copie(LISTE); abimer(l.journaux.societe, l); assert.match(controlerListe(l).join(' ; '), dit); assert.throws(() => jugerForme({}, 'societe', ATTENDU, l), dit); assert.throws(() => formeDe({}, 'societe', l), dit); };
  ko((f) => f.donnees.push('.entite'), /deux fois/);
  ko((f) => { f.exigences['.regle2'] = { plein: true, vide: true }; }, /une seule/);
  ko((f) => { f.exigences['.regle2'] = { pourquoi: 'rien' }; }, /une seule/);
  ko((f) => { f.exigences['.regle2'] = { plein: true, urgent: true }; }, /une seule/);
  ko((f) => { f.exigences['.regle2'] = { plein: false }; }, /plein vaut true/);
  ko((f) => { f.exigences['.regle2'] = { egale: { a: 1 } }; }, /valeur exigée/);
  ko((f) => { f.exigences['.regle2'] = { valeurs: { a: 'peut-être' } }; }, /B ou N/);
  ko((f) => { f.exigences['.regle2'] = { valeurs: {} }; }, /B ou N/);
  ko((f) => { f.exigences['.regle2'] = { comme: '.inconnu' }; }, /champ comparé/);
  ko((f) => { f.exigences['.regle2'] = { comme: '.ecritures[].num' }; }, /champ comparé/);
  ko((f) => { f.exigences['.regle2'] = { attendu: 'humeur' }; }, /attendu inconnu/);
  ko((f) => { f.exigences['.regle2'] = { plein: true, si: 'humeur' }; }, /réglage inconnu/);
  ko((f) => { f.exigences['.regle2'] = { plein: true, sauf: { champ: '.regle' } }; }, /exception illisible/);
  ko((f) => f.donnees.push('sans point'), /champ illisible/);
  for (const permanent of [false, [], ['jamais-vu'], ['prouve']]) ko((f) => { f.exigences['.statuts[].statut'].permanent = permanent; }, /permanent illisible/);
  ko((f) => { f.exigences['.regle'] = { plein: true, permanent: ['x'] }; f.donnees = f.donnees.filter((/** @type {string} */ c) => c !== '.regle'); }, /permanent illisible/);
  ko((f) => f.dictionnaires.push('.inconnu'), /dictionnaire inconnu/);
  ko((_f, l) => { l.journaux['fec-lmnp'].arret.juges = ['.an']; }, /arrêt illisible/);
  ko((f) => { delete f.donnees; }, /demandés/);
  for (const l of [null, [], {}, { version: 'x', journaux: {} }]) assert.equal(controlerListe(l).length, 1);
  assert.throws(() => jugerForme({}, 'constructor', ATTENDU), /forme inconnue/);
});

// lot intermediaires-papier-1 : donnée « .gerants.familles[].ouverture_reprise » ajoutée (relue avec le lot)
test('liste figée : valeurs permises, et empreinte de toutes les exigences et données (raisons écrites à part) ; un changement est un choix relu', () => {
  const vues = Object.fromEntries(FORMES.map((n) => [n, Object.fromEntries(Object.entries(LISTE.journaux[n].exigences).filter(([, r]) => r.valeurs).map(([c, r]) => [c, Object.keys(r.valeurs).filter((k) => r.valeurs[k] === 'N').join(' ')]))]));
  assert.deepEqual(vues, PERMISES);
  const nu = FORMES.map((n) => [n, LISTE.journaux[n].arret || null, LISTE.journaux[n].dictionnaires, LISTE.journaux[n].donnees, Object.entries(LISTE.journaux[n].exigences).map(([c, { pourquoi: _p, ...r }]) => [c, r])]);
  // lot FCI-34-causes-1 : données .statuts[].leve et .statuts[].lignes (compte, débit, crédit) ajoutées
  // lot FCI-34-471-2 : donnée .statuts[].cases (cases de la liasse nommées par un statut, M3) ajoutée
  // lot FCI-34-attente-cg-1 : données .statuts[].controles[] (texte, ok), .statuts[].recherche_notee et .ecritures[].pieceManque (cas, papier) ajoutées
  // lot FCI-34-attente-cg-1, relecture 1 (G1) : donnée .ecritures[].pieceManque.compte (compte d'attente visé par la pièce) ajoutée
  // lot FCI-34-attente-cg-2 (d) : données .statuts[].recherche et .ecritures[].pieceManque.recherche (texte de la recherche notée) ajoutées
  // lot FCI-34-471-causes-1 (FAIBLE F4) : donnée .ecritures[].pieceManque.raison_origine (raison générique admise, gardée en texte) ajoutée
  // fusion FCI-34-471-causes-1 + tête du fil Chelsy 65c677cf (attente-papiers-1, papiers-lus-1) (29/12/2026) : empreinte recalculée par le test sur la liste fusionnée (données des deux côtés)
  // lot FCI-78-br-releve-1 (forme-journaux-4) : données .lignes_sans_releve[], .comparaison.lignes_sans_releve[], .comparaison.lignes[].lignes_a_part et .controles.banque_sans_releve ajoutées ; cause « sans-releve-lu » = B
  // lot FCI-78-achats-2 (repris d'achats-1) : données .controles.achats (lu, factures, exercice, ecrites, a_prouver, reglees, tva_viree, dettes) ajoutées
  // lot FCI-78-ca3od-2 (forme-journaux-5) : données .controles.tva_ca3 (version, etat, raison, jeu, ecrites, a_zero, refus, liens_relies, liens_non_trouves, trimestres[] jeu / journal / écart, cloture) ajoutées
  // lot FCI-164-controle-1 (forme-journaux-6) : données .controles.emprunts (version, statut, refus[], comptes[] compte / solde / restant_du / ecart / statut / raison / prets[] pret / entree / doc / date / restant_du) ajoutées
  assert.equal(createHash('sha256').update(JSON.stringify(nu)).digest('hex').slice(0, 16), 'c197e9956311f88f', /* fusion : lot FCI-34-471-causes-1 : .ecritures[].pieceManque.raison_origine ajoutée ; lot causes-pret-expliquees-1 : .comparaison.causes_calculees[].pieces ajoutée ; fusion attente-papiers-1 : code « fin-annee-en-attente-papiers » (N), état « en-attente-papiers » (N), données « .fin_annee.familles[].papiers » ; lot papiers-lus-1 : données « .journal.sans_justificatif.papiers_lus » (date de lecture, nombre, débit, crédit, refus), marque papier_lu des lignes, code « papiers-lus-illisible » bloquant ; lot a-part-1 : données « .journal.sans_justificatif.a_part » (accord, nombre, total, refus), marque a_part des lignes, code « non-rattache-illisible » bloquant ; lot soldes-tiers-1 : donnée « .gerants.familles[].ouverture_reglee_avant » ; lot FCI-34-attente-cg-2 : statuts et pièces de la banque reprise et du compte d'attente, relus ; lot dette-reglee-2 : dettes de l'exercice précédent, relues ; lots hors-suivis-a-prouver-1 et achats-decembre-carte-1 : codes et liste des achats de décembre, relus */ 'exigence ou donnée changée, ajoutée ou retirée : la faire relire, puis changer cette empreinte');
});

test('chaque exigence de la liste a sa panne : un journal juste passe, chaque champ abîmé ou retiré bloque', () => {
  for (const nom of FORMES) {
    const v = juste(nom), r = jugerForme(v, nom, ATTENDU);
    assert.deepEqual(r, { valide: true, bloquants: [], inconnus: [] }, nom);
    for (const [c, e] of Object.entries(LISTE.journaux[nom].exigences)) {
      const mal = Object.hasOwn(e, 'egale') ? ['autre'] : e.plein ? [[], '', 0] : e.vide ? [['x'], null, {}] : e.liste ? [null, {}] : e.entier ? [null, -1, 1.5] : e.booleen ? [null] : e.absent ? ['message'] : e.comme ? [4, null] : e.attendu ? ['autre', null] : e.nombre ? [[], [{}, {}], null] : e.a_trancher ? [0, 12] : [...Object.keys(e.valeurs).filter((k) => e.valeurs[k] === 'B' && k !== 'null'), 'jamais-vu', 7];
      for (const x of mal) { const w = copie(v); if (e.sauf) poser(w, e.sauf.champ, false); poser(w, c, x); const j = jugerForme(w, nom, ATTENDU); assert.equal(j.valide, false, `${nom} ${c} ${JSON.stringify(x)}`); assert.ok(j.bloquants.some((y) => y.champ === c), `${nom} ${c} ${JSON.stringify(x)}`); }
      if (e.absent || e.facultatif) continue;
      const w = copie(v), s = c.lastIndexOf('.'), parent = c.slice(0, s), cle = c.slice(s + 1);
      if (e.sauf) poser(w, e.sauf.champ, false);
      if (cle === '*' || cle.endsWith('[]')) continue;
      const o = parent ? parent.replace(/\[\]/g, '.[]').split('.').slice(1).reduce((/** @type {any} */ y, k) => y[k === '[]' ? 0 : k === '*' ? '999' : k], w) : w;
      delete o[cle];
      assert.ok(jugerForme(w, nom, ATTENDU).bloquants.some((y) => y.champ === c && y.vu === 'absent'), `${nom} ${c} retiré`);
    }
  }
});

test('un seul élément faux dans une longue liste bloque, et dit combien, sans dire lequel', () => {
  const v = juste('societe'), solde = v.controles.soldes_banque[0];
  v.controles.soldes_banque = [solde, { ...solde, egal: false, compte: 'ZORGLUB' }, solde];
  const r = jugerForme(v, 'societe', { ...ATTENDU, comptes: 3 });
  assert.deepEqual(r.bloquants, [{ champ: '.controles.soldes_banque[].egal', exige: 'vaut true', vu: 'false', nombre: 1 }]);
  v.statuts = [{ statut: 'a-prouver' }, { statut: 'a-prouver' }, { statut: 'prouve' }];
  assert.equal(jugerForme(v, 'societe', { ...ATTENDU, comptes: 3 }).bloquants.find((x) => x.champ === '.statuts[].statut')?.nombre, 2);
});

test('champ inconnu : dit et bloquant ; clé d\'un dictionnaire : ni inconnue, ni dite ; nom de clé douteux jamais dit', () => {
  const v = juste('societe'); v.balance['411000'] = { statut: 'prouve' }; v.auxiliaires = { 411000: { ZORGLUB: { solde: 12 } } }; // inventé
  assert.equal(jugerForme(v, 'societe', ATTENDU).valide, true);
  v.nouveau_controle = { ok: false }; v['Zorglub SA'] = 12; v.controles.constructor = 1; Object.defineProperty(v, '__proto__', { value: 3, enumerable: true });
  const r = jugerForme(v, 'societe', ATTENDU);
  assert.deepEqual(r.inconnus, ['.?', '.controles.constructor', '.nouveau_controle', '.nouveau_controle.ok']); assert.equal(r.valide, false); assert.deepEqual(r.bloquants, []);
  const p = juste('societe'); p['controles.ok'] = false; p['ecritures[]'] = 1; assert.deepEqual(jugerForme(p, 'societe', ATTENDU).inconnus, ['.?'], 'clé qui imite un chemin : inconnue');
  assert.doesNotMatch(JSON.stringify([r, formeDe(v, 'societe')]), /orglub|411000/i); // inventé
});

test('une liste exigée qui vaut null, un texte ou un objet : ce qu\'elle devait contenir manque, donc bloque', () => {
  for (const x of [null, 'texte', {}]) {
    const v = juste('societe'); v.controles.soldes_banque = x; v.balance = x === null ? null : []; const vus = champs(jugerForme(v, 'societe', ATTENDU));
    assert.ok(vus.includes('.controles.soldes_banque[].egal=absent'), JSON.stringify(x)); assert.ok(vus.includes('.balance.*.statut=absent'), JSON.stringify(x));
  }
});

test('réglages de l\'entité : arrêtés et ventes exigés seulement s\'ils sont attendus, jugés dès qu\'ils sont là', () => {
  const v = juste('societe'), sans = { ...ATTENDU, arretes: false, ventes: false }; delete v.controles.arretes; delete v.controles.ventes;
  assert.equal(jugerForme(v, 'societe', sans).valide, true);
  assert.ok(champs(jugerForme(v, 'societe', ATTENDU)).includes('.controles.arretes.non_controles=absent')); assert.ok(champs(jugerForme(v, 'societe', ATTENDU)).includes('.controles.ventes.lu=absent'));
  for (const x of [undefined, null, 'oui', 0]) assert.ok(champs(jugerForme(v, 'societe', { ...ATTENDU, arretes: x })).includes('.controles.arretes.total=attendu non fourni'), 'réglage non dit : bloqué');
  v.controles.arretes = { total: 2, controles: 1, egaux: 1, ecarts: [], non_controles: [{ compte: 'x', date: null, raison: 'zorglub' }] };
  assert.deepEqual(champs(jugerForme(v, 'societe', sans)), ['.controles.arretes.controles=différent', '.controles.arretes.egaux=différent', '.controles.arretes.non_controles=pas vide']);
  v.controles.arretes = undefined; delete v.controles.arretes; v.controles.ventes = { ...juste('societe').controles.ventes, ecrites: 1, exercice: 2 };
  assert.deepEqual(champs(jugerForme(v, 'societe', sans)), ['.controles.ventes.ecrites=différent']);
});

test('comparaisons strictes : 1 n\'est pas vrai, deux textes égaux ne sont pas deux nombres, un champ hérité n\'est pas un champ rangé', () => {
  const v = juste('societe'); v.controles.equilibre = 1; assert.deepEqual(champs(jugerForme(v, 'societe', ATTENDU)), ['.controles.equilibre=différent']); v.controles.equilibre = true;
  Object.assign(v.comparaison.resultat_avant_is, { egal: true, cause: null }); assert.equal(jugerForme(v, 'societe', ATTENDU).valide, true, 'résultat égal : pas de cause demandée');
  const l = copie(LISTE), f = l.journaux.societe; f.donnees.push('.temoin'); f.exigences['.miroir'] = { comme: '.temoin' }; Object.assign(v, { temoin: '5', miroir: '5' }); assert.deepEqual(champs(jugerForme(v, 'societe', ATTENDU, l)), ['.miroir=différent']);
  Object.assign(v, { temoin: 5, miroir: 5 }); assert.equal(jugerForme(v, 'societe', ATTENDU, l).valide, true);
  f.exigences['.constructor'] = { plein: true }; assert.deepEqual(champs(jugerForme(v, 'societe', ATTENDU, l)), ['.constructor=absent']);
});

test('attendu : année, société, clôture, nombre de comptes, calcul et fraîcheur ; non fourni ou différent bloque', () => {
  const s = juste('societe'), f = juste('fec-lmnp');
  assert.deepEqual(champs(jugerForme(s, 'societe', { ...ATTENDU, entite: 'AUTRE' })), ['.entite=différent']);
  assert.deepEqual(champs(jugerForme(s, 'societe', { ...ATTENDU, cloture: '2030-12-31' })), ['.controles.soldes_banque[].date=différent']);
  assert.deepEqual(champs(jugerForme(s, 'societe', { ...ATTENDU, comptes: 2 })), ['.controles.soldes_banque=nombre différent']);
  for (const comptes of [null, undefined, 0]) assert.ok(champs(jugerForme(s, 'societe', { ...ATTENDU, comptes })).includes('.controles.soldes_banque=attendu non fourni'));
  assert.deepEqual(champs(jugerForme(f, 'fec-lmnp', { ...ATTENDU, calcul: 'd'.repeat(64) })), ['.calcul=différent']);
  assert.ok(champs(jugerForme(juste('lmnp'), 'lmnp', { ...ATTENDU, an: 2030 })).includes('.an=différent'));
  assert.deepEqual(champs(jugerForme(s, 'societe', { ...ATTENDU, a_jour: false })), ['à jour=périmé']);
  assert.deepEqual(champs(jugerForme(s, 'societe', { ...ATTENDU, a_jour: undefined })), ['à jour=attendu non fourni']);
  assert.ok(champs(jugerForme(s, 'societe', null)).includes('.entite=attendu non fourni'));
  assert.deepEqual(attenduDe('lmnp', 2025, REGLAGES), { an: 2025, entite: 'LMNP', cloture: '2025-12-31', comptes: Object.keys(REGLAGES.lmnp.comptes).length, arretes: false, ventes: false });
  const SANS = copie(REGLAGES); delete SANS.entites.CHELSY.arretes; // lot chelsy-arretes : Chelsy a l'option ; le cas « sans » sur réglages copiés
  const [avec, autre, sans] = [attenduDe('fci', 2025, REGLAGES), attenduDe('chelsy', 2025, REGLAGES), attenduDe('chelsy', 2025, SANS)];
  assert.deepEqual([avec.arretes, avec.ventes, autre.arretes, autre.ventes, sans.arretes], [true, true, true, false, false]);
  assert.equal(attenduDe('constructor', 2025, REGLAGES).comptes, null); assert.equal(attenduDe('INCONNUE', 2025, null).comptes, null);
});

test('journal absent ou illisible : bloqué, jamais une exception', () => {
  for (const x of [null, undefined]) assert.deepEqual(champs(jugerForme(x, 'lmnp', ATTENDU)), ['journal=absent']);
  for (const x of ['texte', 12, [], true]) assert.deepEqual(champs(jugerForme(x, 'lmnp', ATTENDU)), ['journal=illisible']);
  assert.equal(jugerForme({}, 'lmnp', ATTENDU).valide, false);
});

test('FEC du cabinet absent : ne bloque pas ; toute autre erreur de comparaison bloque', () => {
  const v = { an: 2031, maj: 'x', calcul: CALCUL, sources: {}, erreur: 'fec-absent', detail: 'fec-absent' };
  assert.equal(jugerForme(v, 'fec-lmnp', ATTENDU).valide, true);
  assert.deepEqual(champs(jugerForme({ ...v, calcul: 'autre' }, 'fec-lmnp', ATTENDU)), ['.calcul=différent']);
  for (const erreur of ['fec-en-erreur', 'comparaison-en-erreur', 'zorglub', 'zorglub-neuf']) assert.ok(champs(jugerForme({ ...v, erreur }, 'fec-lmnp', ATTENDU)).includes(`.erreur=${erreur === 'zorglub-neuf' ? 'hors liste (zorglub-neuf)' : erreur === 'zorglub' ? 'hors liste' : erreur}`));
});

test('règles des experts : miroirs du journal, dépense acceptée, à-nouveaux, solde imprimé, causes', () => {
  const l = juste('lmnp'), f = juste('fec-lmnp'), s = juste('societe'), vu = (/** @type {any} */ v, /** @type {string} */ nom) => champs(jugerForme(v, nom, ATTENDU));
  l.journal.raisons = [{ code: 'sans-justificatif', nombre: 2 }, { code: 'validation-dans-un-autre-lot' }]; l.journal.sans_justificatif.comptees = [{ source: 'x', compte: '606', montant: 1 }]; l.journal.listes.zeros = ['x']; // inventé
  assert.deepEqual(jugerForme(l, 'lmnp', ATTENDU), { valide: true, bloquants: [], inconnus: [] });
  l.journal.raisons.push({ code: 'lignes-a-prouver', nombre: 1 }, { code: 'achats-de-decembre-non-lus' }); assert.deepEqual(jugerForme(l, 'lmnp', ATTENDU).bloquants.map((x) => [x.vu, x.permanent]), [['achats-de-decembre-non-lus', true], ['lignes-a-prouver', undefined]]); l.journal.raisons = [];
  f.comparaison.raisons = ['journal-brouillon', 'raisons-du-journal', 'lignes-a-prouver', 'lignes-retirees-a-prouver'].map((code) => ({ code, nombre: 1 })); assert.deepEqual(vu(f, 'fec-lmnp'), []);
  f.comparaison.raisons.push({ code: 'ecarts-sans-cause', nombre: 1 }); assert.deepEqual(vu(f, 'fec-lmnp'), ['.comparaison.raisons[].code=ecarts-sans-cause']); f.comparaison.raisons = [];
  f.comparaison.causes_non_calculees = [{ famille: 'interets-courus', compte: '1', raison: 'x' }]; assert.deepEqual(vu(f, 'fec-lmnp'), []); f.comparaison.causes_non_calculees[0].famille = 'prets'; assert.deepEqual(vu(f, 'fec-lmnp'), ['.comparaison.causes_non_calculees[].famille=prets']);
  for (const statut of ['egal-euro', 'a-prouver', 'ecart']) { l.ouverture.controle.statut = statut; assert.deepEqual(vu(l, 'lmnp'), [`.ouverture.controle.statut=${statut}`]); } l.ouverture.controle.statut = 'lu-cabinet';
  for (const c of ['juges_par_case', 'a_prouver', 'cases_a_prouver']) { l.ouverture.controle.compteurs[c] = 3; assert.deepEqual(vu(l, 'lmnp'), [`.ouverture.controle.compteurs.${c}=différent`]); l.ouverture.controle.compteurs[c] = 0; }
  l.plateformes.restes = [{ egal: true, imprime: 0 }, { egal: true, imprime: null }]; assert.deepEqual(vu(l, 'lmnp'), ['.plateformes.restes[].imprime=à trancher']); l.plateformes.restes = [{}]; assert.deepEqual(jugerForme(l, 'lmnp', ATTENDU).bloquants.map((x) => [x.champ, x.vu, x.permanent]), [['.plateformes.restes[].egal', 'absent', true]]); l.plateformes.restes = [];
  l.conciergerie.familles[0].paiements_sans_facture = [{ ligne: 'x', date: 'x', montant: 1 }]; assert.deepEqual(vu(l, 'lmnp'), ['.conciergerie.familles[].paiements_sans_facture=pas vide']);
  s.comparaison.lignes = [{ cause: null, statut: 'prouve' }, { cause: 'repris-cabinet', statut: 'prouve' }]; assert.deepEqual(vu(s, 'societe'), []); s.comparaison.lignes[0].statut = 'a-prouver'; assert.deepEqual(vu(s, 'societe'), ['.comparaison.lignes[].statut=a-prouver']); s.comparaison.lignes[0].statut = 'prouve';
  Object.assign(s.comparaison.resultat_avant_is, { egal: false, cause: null }); assert.deepEqual(vu(s, 'societe'), ['.comparaison.resultat_avant_is.cause=null']); s.comparaison.resultat_avant_is.cause = 'ecarts-des-comptes'; assert.deepEqual(vu(s, 'societe'), []);
});

test('vrai calcul du journal LMNP (monde d\'essai) : chaque champ exigé est rangé ; il est bloqué pour les bonnes raisons', async (t) => {
  const m = await monde({ lignes: [P(1, -3490), P(2, -1200)], decisions: { [idDe(1)]: D(P(1, -3490)) } }), [v, f] = [await m.depot.etatLire(`base-journal-lmnp:${AN}`), await m.depot.etatLire(`base-fec-comptes:${AN}`)]; // inventé
  const attendu = { ...attenduDe('LMNP', AN, { lmnp: CFG }), calcul: v.calcul, a_jour: true }, r = jugerForme(v, 'lmnp', attendu), g = jugerForme(f, 'fec-lmnp', attendu);
  t.diagnostic(`champs inconnus : ${[...r.inconnus, ...g.inconnus].join(', ') || 'aucun'}`);
  assert.equal(r.valide, false); assert.ok(champs(r).includes('.journal.raisons[].code=achats-de-decembre-non-lus')); assert.ok(!champs(r).some((x) => /validation-dans-un-autre-lot|sans-justificatif/.test(x)));
  assert.deepEqual(r.bloquants.filter((x) => x.vu === 'absent' && x.champ.startsWith('.journal.')), []);
  assert.deepEqual(g.bloquants.filter((x) => x.vu === 'absent'), []); assert.ok(!champs(g).some((x) => /raisons-du-journal|journal-brouillon/.test(x)));
});

test('vrai moteur des journaux de société : liste des soldes vide et « ok » vrai, bloqué quand même', () => {
  const cfg = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { b: '512001' }, journaux: { b: { code: 'BQ' } }, contreparties: { r: '768000' } }, lignes = [{ id: 'b|x|1', compte: 'b', date: '2031-02-01', montant: 500, libelle: 'x', regle: 'r', statut: 'reliee' }]; // inventé
  const j = (/** @type {any} */ soldes) => { const x = construireJournal({ an: 2031, cfg, lignes, soldes }); return { ...juste('societe'), ecritures: x.ecritures, balance: x.balance, controles: x.controles }; }, a = { ...ATTENDU, arretes: false, ventes: false };
  const vide = j({}); assert.equal(vide.controles.ok, true); assert.deepEqual(champs(jugerForme(vide, 'societe', a)), ['.controles.soldes_banque=nombre différent']);
  assert.deepEqual(champs(jugerForme(j({ b: { date: '2031-12-31', solde: 500 } }), 'societe', a)), []); // inventé
  assert.deepEqual(champs(jugerForme(j({ b: { date: '2031-11-30', solde: 500 } }), 'societe', a)), ['.controles.soldes_banque[].date=différent']); // inventé
});

test('vrai rangement d\'une société, sans grand livre ni FEC : jugé d\'après ses réglages, bloqué champ par champ', async (t) => {
  // lot chelsy-arretes : plus aucune société réelle sans l'option ; l'une d'elles la perd le temps de l'essai (même objet que le robot lit), rendue à la fin
  const E = Object.keys(REGLAGES.entites).find((k) => k !== 'FCI') || '', avant = REGLAGES.entites[E].arretes; delete REGLAGES.entites[E].arretes; t.after(() => { if (avant !== undefined) REGLAGES.entites[E].arretes = avant; });
  const e = E.toLowerCase(), compte = Object.keys(REGLAGES.entites[E].comptes)[0], faits = creerFaits(stockageMemoire()), m = new Date('2026-01-01T00:00:00Z');
  const colonnes = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'];
  const cl = { colonnes, compteurs: { lignes: 1 }, lignes: [['a', compte, '2031-02-01', -500, 'x', null, null, null, 'a-prouver', 'r', null]] }, rl = { comptes: [{ compte, releves: [{ au: '2031-12-31', nouveau: -500 }] }] }; // inventé
  const [kc, kr] = [cleJeu(`classement-${e}`, 2031, cl), cleJeu(`releves-${e}`, 2031, rl)];
  await faits.ajouter([[kc, cl], [cleFin(`classement-${e}`, 2031, m), { jeu: kc }], [kr, rl], [cleFin(`releves-${e}`, 2031, m), { jeu: kr }]]);
  assert.equal((await rangerJournalEntite(2031, E, { premiereAnnee: 2040, faits, base: async () => [], maintenant: m })).ok, true);
  const r = jugerForme((await faits.jeuActif(`journal-${e}`, 2031))?.valeur, 'societe', { ...attenduDe(E, 2031, REGLAGES), a_jour: true });
  t.diagnostic(`champs inconnus : ${r.inconnus.join(', ') || 'aucun'} ; ${champs(r).join(' ; ')}`);
  assert.equal(r.valide, false); assert.ok(!champs(r).some((x) => /^\.(controles\.(arretes|ventes)|entite)/.test(x)));
});

test('forme relevée : types, nombres et valeurs fermées seulement ; jamais un montant, un nom ni un texte libre', () => {
  const v = juste('societe'); v.statuts = [{ statut: 'a-prouver', raison: 'Zorglub 1234', quoi: 'x' }, { statut: 'Zorglub', raison: null, quoi: 'x' }]; // inventé
  const f = formeDe(v, 'societe'), de = (/** @type {string} */ c) => f.find((x) => x.champ === c);
  assert.deepEqual(de('.statuts[].statut'), { champ: '.statuts[].statut', types: ['texte'], nombre: 2, connu: true, valeurs: { 'a-prouver': 1, 'hors liste': 1 } });
  assert.deepEqual(de('.statuts[].raison'), { champ: '.statuts[].raison', types: ['null', 'texte'], nombre: 2, connu: true });
  assert.doesNotMatch(JSON.stringify([f, jugerForme(v, 'societe', ATTENDU)]), /orglub|1234/i); // inventé
  for (const g of GENRES) assert.ok(FORMES.some((n) => Object.values(LISTE.journaux[n].exigences).some((r) => Object.hasOwn(/** @type {any} */ (r), g))), g);
  for (const n of FORMES) for (const r of Object.values(LISTE.journaux[n].exigences)) assert.doesNotMatch(dire(r), /undefined/);
});

test('programme : la fiche, la requête qui ne rend que la forme, et les codes du code comparés à la liste', () => {
  const texte = fiche(LISTE, null, { ARRETS, RAISONS });
  for (const n of FORMES) for (const c of Object.keys(LISTE.journaux[n].exigences)) assert.ok(texte.includes(`\`${c}\``), c);
  assert.match(texte, /bloque aujourd'hui tout journal/); assert.doesNotMatch(texte, /undefined/);
  assert.deepEqual(ecartsDeCodes({ ...LISTE }, { ARRETS: ['banque-absente'], RAISONS: ['zorglub-neuf'] }).absents, ['zorglub-neuf']); assert.ok(ecartsDeCodes(LISTE, { ARRETS: [], RAISONS: [] }).disparus.includes('moteur-faux'));
  const q = requete(LISTE, 2031); assert.match(q, /base-journal-lmnp:2031/); assert.match(q, /fin:journal-/); assert.match(q, /then e\.key else '\?' end k/, 'clé inconnue sans forme de champ : jamais dite'); assert.doesNotMatch(q, /\b(insert|update|delete|drop|alter)\b/i); assert.throws(() => requete(LISTE, /** @type {any} */ ("2031'; drop")), /année/);
  assert.ok(q.includes(`split_part(cle, ':', 2) in (${Object.keys(REGLAGES.entites).map((k) => `'journal-${k.toLowerCase()}'`).join(', ')})`), 'sociétés réglées seulement : « journal-banque » n\'en est pas une'); assert.ok(q.includes("split_part(cle, ':', 3) = '2031'"), 'exercice demandé seulement'); assert.throws(() => requete(LISTE, 2031, []), /société/); assert.throws(() => requete(LISTE, 2031, ["x') or true"]), /société/);
  const lignes = [{ forme: 'societe', champ: '.balance.411000.solde', type: 'number', nombre: 2, valeurs: null }, { forme: 'societe', champ: '.statuts[].statut', type: 'string', nombre: 3, valeurs: 'a-prouver:3' }, { forme: 'societe', champ: '.neuf', type: 'object', nombre: 1, valeurs: null }]; // inventé
  const lues = lireRequete(lignes, LISTE); assert.deepEqual(lues.societe.map((x) => [x.champ, x.connu]), [['.balance.*.solde', true], ['.neuf', false], ['.statuts[].statut', true]]);
  assert.deepEqual(lireRequete([{ forme: 'societe', champ: '.controles.Zorglub SA[]', type: 'string', nombre: 1, valeurs: null }, { forme: 'societe', champ: '.comparaison.sansCause', type: 'number', nombre: 1, valeurs: null }], LISTE).societe.map((x) => [x.champ, x.connu]), [['.comparaison.sansCause', true], ['.controles.?[]', false]]);
  const avec = fiche(LISTE, lues, { ARRETS, RAISONS }); assert.match(avec, /inconnus[^\n]*\n[^\n]*`\.neuf`/i); assert.match(avec, /a-prouver \(3\)/);
  assert.throws(() => lireRequete({}, LISTE), /illisible/); assert.throws(() => lireRequete([{ forme: 'autre', champ: '.x' }], LISTE), /illisible/);
});
