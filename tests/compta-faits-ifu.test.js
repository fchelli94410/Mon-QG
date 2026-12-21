// Action 41b (21/12/2026, feuille de route refaire-zero, section D) : IFU de chaque banque lus une fois et rangés en faits
// (compta/faits/ifu.js), jugés contre les informations connues de l'administration de la déclaration déposée (jeu « declaration »).
// « Fini quand » : par case et par payeur, IFU arrondi à l'euro (0,50 → 1) = montant de la déclaration ; payeur sans IFU = à prouver ;
// IFU non nul absent de la déclaration = écart ; 2e passage = 0 écriture.
// Données INVENTÉES (dépôt public) : mises en page reprises des IFU « pdftotext -layout », année 2031, SIRET fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { faitsIfu, lectureIfu, jeuIfu, euros, centimes, VERSION_IFU } from '../compta/faits/ifu.js';
import { faitsDeclaration, lectureDeclaration } from '../compta/faits/declaration.js';
import { rangerAvis, reglagesAvis } from '../api/_compta_faits_avis.js';
import { rangerAvis as robot } from '../compta/preuves/avis.mjs';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const UN = '11111111100011', DEUX = '22222222200022', TROIS = '33333333300033';

/** déclaration fictive : 2TR (deux payeurs) et 2CK (un payeur) dans les informations connues de l'administration */
const DECL = [
  'Revenus de capitaux mobiliers (2042 et 2042C)',
  '   2TR Produits de placement à revenu fixe sans abattement : 30',
  '   2CK Crédit d\'impôt prélèvement forfaitaire déjà versé : 4',
  'Informations connues de l\'administration avant modifications éventuelles par le déclarant',
  '2TR) Produits de placement à revenu fixe sans abattement',
  `${UN} - BANQUE UN : 18 euros`,
  `${DEUX} - BANQUE DEUX : 12 euros`,
  'Total : 30 euros',
  '',
  '2CK) Crédit d\'impôt prélèvement forfaitaire déjà versé',
  `${UN} - BANQUE UN : 4 euros`,
  'Total : 4 euros'
].join('\n');
const juge = lectureDeclaration(faitsDeclaration({ texte: DECL, octetsSha: sha('decl'), nom: 'd', id: 'd' }).faits);

/** IFU « montants pré-remplis » (banque un) : 2TR 17,50 → 18 ; 2CK 3,60 → 4 ; 2DC et 2BH imprimées sans montant */
const ifuUn = (/** @type {string} */ autre = '', tr = '17.50') => [
  '            IMPRIME FISCAL UNIQUE 2031',
  'N° SIRET au 31-12-2031      111 111 111 00011',
  'Revenus des actions et parts abattement de 40% si option barème     2DC',
  'Revenus déjà soumis aux prélèvements sociaux avec CSG déductible si option pour le barème     2BH',
  `Intérêts et autres produits de placement à revenu fixe      voir notice      2TR     ${tr}`,
  'Prélèvement forfaitaire non libératoire déjà versé       2CK     3.60',
  autre
].join('\n');
/** IFU « récapitulatif d'intérêts » (banque deux) : gains 12,49 → 12 */
const ifuDeux = (/** @type {string} */ siret = '222222222 00022', gains = '12.49') => [
  `SIRET au 31/12/2031   ${siret}`,
  `gains      ${gains}      TR`,
  '2CK      0      des versements      2DH'
].join('\n');

const doc = (/** @type {string} */ texte, /** @type {string} */ lecteur, /** @type {string} */ nom) => {
  const f = faitsIfu({ texte, octetsSha: sha(`pdf ${nom}`), nom, id: nom, lecteur, an: 2031 });
  return { f, d: { doc: f.doc[0], id: nom, nom, modifie: null, texte_sha: f.doc[1].texte_sha, faits: f.faits } };
};
const jeu = (/** @type {any[]} */ docs, /** @type {any} */ j = juge) => jeuIfu(2031, { docs, manquant: null, juge: j }, new Date('2026-01-01')).jeu[1];

test('action 41b : montants lus tels quels (centimes, SIRET avec blancs, case sans montant), un fait par ligne à sa place', () => {
  const t = ifuUn();
  const { f } = doc(t, 'montants-preremplis', 'un');
  assert.deepEqual(f.aProuver, []);
  const l = lectureIfu(f.faits);
  assert.deepEqual(l, { sirets: [UN], cases: { '2TR': 1750, '2CK': 360 }, vides: ['2DC', '2BH'], illisibles: [] });
  for (const [k, v] of f.faits) {
    assert.match(k, new RegExp(`^fait:ifu:${sha('pdf un')}:o\\d+:${VERSION_IFU}$`));
    assert.equal(v.texte_sha, sha(t));
    const ligne = t.slice(Number(/:o(\d+):/.exec(k)?.[1])).split('\n')[0];
    if (Number.isInteger(v.montant)) assert.ok(ligne.endsWith(String((v.montant / 100).toFixed(2))), `place de ${v.libelle_imprime}`);
  }
  assert.equal(centimes('NEANT'), 0); assert.equal(centimes('1 945'), 194500); assert.equal(centimes('-1.17'), -117); assert.equal(centimes('9,5'), 950);
  assert.equal(centimes('1.234'), null);
  assert.equal(euros(50), 1); assert.equal(euros(49), 0); assert.equal(euros(-117), 1); assert.equal(euros(1750), 18);
  // SIRET d'une autre année : ignoré (l'IFU porte l'exercice)
  assert.deepEqual(lectureIfu(doc(t.replace('31-12-2031', '31-12-2030'), 'montants-preremplis', 'x').f.faits).sirets, []);
});

test('action 41b : par case et par payeur, IFU arrondi = déclaration ; somme des payeurs = case ; tout juste = complet', () => {
  const j = jeu([doc(ifuUn(), 'montants-preremplis', 'un').d, doc(ifuDeux(), 'recap-interets', 'deux').d]);
  assert.deepEqual(j.lignes.filter((/** @type {any} */ x) => x.declaration !== null).map((/** @type {any} */ x) => [x.case, x.siret, x.statut]), [['2TR', UN, 'juste'], ['2TR', DEUX, 'juste'], ['2CK', UN, 'juste']]);
  assert.deepEqual(j.cases.map((/** @type {any} */ x) => [x.case, x.statut]), [['2DC', 'juste'], ['2TR', 'juste'], ['2BH', 'juste'], ['2CK', 'juste']]);
  assert.equal(j.compteurs.controles_faux, 0); assert.deepEqual(j.a_prouver, []); assert.equal(j.complet, true);
  // 12,50 arrondi à 13 ≠ 12 : écart, jamais juste
  const e = jeu([doc(ifuUn(), 'montants-preremplis', 'un').d, doc(ifuDeux(undefined, '12.50'), 'recap-interets', 'deux').d]);
  assert.equal(e.lignes.find((/** @type {any} */ x) => x.siret === DEUX && x.case === '2TR').statut, 'écart');
  assert.equal(e.cases.find((/** @type {any} */ x) => x.case === '2TR').statut, 'écart');
});

test('action 41b : payeur sans IFU, IFU muet sur la case, déclaration pas rangée : à prouver, jamais complet', () => {
  const sans = jeu([doc(ifuUn(), 'montants-preremplis', 'un').d]);
  assert.equal(sans.complet, false);
  assert.ok(sans.a_prouver.some((/** @type {any} */ a) => /2TR payeur 222222222 : payeur de la déclaration sans IFU rangé/.test(a.raison)));
  assert.equal(sans.cases.find((/** @type {any} */ x) => x.case === '2TR').statut, 'à prouver');
  const muet = jeu([doc(ifuUn().replace(/^.*2CK.*$/m, ''), 'montants-preremplis', 'un').d, doc(ifuDeux(), 'recap-interets', 'deux').d]);
  assert.ok(muet.a_prouver.some((/** @type {any} */ a) => /2CK illisible sur l'IFU/.test(a.raison)), 'ligne attendue absente = IFU illisible');
  assert.equal(muet.complet, false);
  const sansJuge = jeu([doc(ifuUn(), 'montants-preremplis', 'un').d], null);
  assert.ok(sansJuge.a_prouver.some((/** @type {any} */ a) => /déclaration déposée pas encore rangée/.test(a.raison)));
  const sansLecteur = doc(ifuUn(), 'lecteur-inconnu', 'un').f;
  assert.ok(sansLecteur.aProuver.some((a) => a.cle === 'lecteur'));
});

test('action 41b : IFU d\'un payeur absent de la déclaration : non nul = écart (oubli), arrondi à 0 = juste', () => {
  const base = [doc(ifuUn(), 'montants-preremplis', 'un').d, doc(ifuDeux(), 'recap-interets', 'deux').d];
  const oubli = jeu([...base, doc(ifuDeux('333333333 00033', '5.00'), 'recap-interets', 'trois').d]);
  const l = oubli.lignes.find((/** @type {any} */ x) => x.siret === TROIS && x.case === '2TR');
  assert.equal(l.statut, 'écart'); assert.match(l.raison, /oubli/);
  assert.equal(oubli.cases.find((/** @type {any} */ x) => x.case === '2TR').statut, 'écart');
  const zero = jeu([...base, doc(ifuDeux('333333333 00033', '0.40'), 'recap-interets', 'trois').d]);
  assert.equal(zero.lignes.find((/** @type {any} */ x) => x.siret === TROIS && x.case === '2TR').statut, 'juste');
  assert.equal(zero.complet, true);
});

test('action 41b : montant imprimé hors des lignes du lecteur = illisible (à prouver), sauf s\'il redit le montant lu ; doublon divergent = à prouver', () => {
  const redit = doc(ifuUn('Report du formulaire     2CK     3.60'), 'montants-preremplis', 'un').f;
  assert.deepEqual(redit.aProuver, []);
  const autre = doc(ifuUn('Autre ligne      2TR     99.00'), 'montants-preremplis', 'un').f;
  assert.ok(autre.aProuver.some((a) => a.cle === '2TR'));
  assert.deepEqual(lectureIfu(autre.faits).illisibles, ['2TR']);
  const j = jeu([doc(ifuUn('Autre ligne      2TR     99.00'), 'montants-preremplis', 'un').d, doc(ifuDeux(), 'recap-interets', 'deux').d]);
  assert.equal(j.complet, false);
  const memes = jeu([doc(ifuUn(), 'montants-preremplis', 'un').d, doc(ifuUn(), 'montants-preremplis', 'copie').d, doc(ifuDeux(), 'recap-interets', 'deux').d]);
  assert.equal(memes.complet, true, 'deux copies identiques du même IFU : un seul payeur');
  const diff = jeu([doc(ifuUn(), 'montants-preremplis', 'un').d, doc(ifuUn('', '17.40'), 'montants-preremplis', 'copie').d, doc(ifuDeux(), 'recap-interets', 'deux').d]);
  assert.ok(diff.a_prouver.some((/** @type {any} */ a) => /deux IFU du même payeur/.test(a.raison)));
});

test('action 41b : rangé par le même échange (sorte « ifu »), juge = jeu « declaration » rangé, 2e passage = 0 écriture', async () => {
  const faits = creerFaits(stockageMemoire());
  const maintenant = new Date('2026-01-01T00:00:00Z');
  const octetsDecl = Buffer.from('pdf decl'), sDecl = sha('pdf decl');
  const dDecl = { faits, maintenant, sorte: 'declaration', reglages: { dossier: 'impots', motif: /Declaration/, ancienne: null, attendus: [], connues: ['2TR', '2CK'] },
    lister: async () => [{ nom: 'Declaration revenus 2031.pdf', id: 'id-d' }], telecharger: async () => ({ nom: 'n', octets: octetsDecl, empreinte: sDecl }) };
  const fichiers = { 'id-1': ['2031 - IFU - BANQUE UN.pdf', ifuUn()], 'id-2': ['2031 - IFU - BANQUE DEUX.pdf', ifuDeux()] };
  const lecteur = (/** @type {string} */ nom) => (/UN/.test(nom) ? 'montants-preremplis' : 'recap-interets');
  const d = { faits, maintenant, sorte: 'ifu', reglages: { dossier: 'ifu', motif: /\.pdf$/, ancienne: null, lecteur },
    lister: async () => Object.entries(fichiers).map(([id, [nom]]) => ({ nom, id })),
    telecharger: async (/** @type {string} */ at, /** @type {string} */ id) => ({ nom: 'n', octets: Buffer.from(`pdf ${id}`), empreinte: sha(`pdf ${id}`) }) };
  const envoi = { avis: Object.entries(fichiers).map(([id, [, texte]]) => ({ id, empreinte: sha(`pdf ${id}`), texte })) };
  // sans déclaration rangée : rangé mais à prouver
  const r0 = await rangerAvis('at', 2031, envoi, d);
  assert.equal(r0.ok, true); assert.equal(r0.complet, false);
  await rangerAvis('at', 2031, { avis: [{ id: 'id-d', empreinte: sDecl, texte: DECL }] }, dDecl);
  const r1 = await rangerAvis('at', 2031, {}, { ...d, maintenant: new Date('2026-01-02T00:00:00Z') });
  assert.equal(r1.ok, true); assert.equal(r1.complet, true); assert.equal(r1.aProuver, 0); assert.equal(r1.lus, 0, 'IFU déjà rangés : rien relu, seul le juge a changé');
  assert.ok(r1.ecrites > 0);
  const r2 = await rangerAvis('at', 2031, {}, { ...d, maintenant: new Date('2026-01-03T00:00:00Z') });
  assert.equal(r2.deja, true); assert.equal(r2.ecrites, 0);
  const j = await faits.jeuActif('ifu', 2031);
  assert.equal(j && j.valeur.complet, true);
});

test('action 41b : réglages (dossier de l\'exercice, lecteur par nom de fichier), robot avec OCR des scans, code sans valeur', async () => {
  const r = reglagesAvis(2025, undefined, 'ifu');
  assert.ok(r && r.dossier.endsWith('/Revenus 2025/Banques - IFU'));
  assert.ok(r.lecteur && r.lecteur('E - IFU - CA.pdf') === 'aide-code-nu');
  assert.equal(r.lecteur('Inconnu.pdf'), null);
  assert.deepEqual(reglagesAvis(2031, undefined, 'ifu')?.lecteur?.('E - IFU - CA.pdf'), null, 'lecteurs réglés par exercice');
  const envois = /** @type {any[]} */ ([]);
  const logs = /** @type {string[]} */ ([]);
  const octets = Buffer.from('scan');
  const appel = async (/** @type {string} */ q, /** @type {any} */ corps) => {
    envois.push([q, corps]);
    if (!corps.avis) return { ok: true, aLire: [{ id: 'a', nom: 'n', empreinte: sha('scan'), pdf: octets.toString('base64') }] };
    return { ok: true, deja: false, avis: 1, champsLus: 2, attendus: 2, attendusLus: 1, controlesJustes: 1, controlesFaux: 1, ecartsAncienne: 0, aProuver: 1, ecrites: 3 };
  };
  const code = await robot(2031, appel, (m) => logs.push(m), () => '\f  \n', 'ifu', () => 'texte de l\'OCR');
  assert.equal(code, 0, 'IFU : écart ou à prouver = constat du jeu, pas une panne du robot');
  assert.equal(envois[0][0], 'op=avisfaits&an=2031&sorte=ifu');
  assert.deepEqual(envois[1][1].avis[0], { id: 'a', empreinte: sha('scan'), texte: 'texte de l\'OCR', origine: 'ocr' });
  assert.match(logs[0], /^IFU des banques 2031 : /);
  assert.equal(await robot(2031, async () => ({ ok: false, erreur: 'refus' }), () => {}, () => '', 'ifu'), 1);
  const src = readFileSync(new URL('../compta/faits/ifu.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /\d{5,}/, 'aucun montant ni identifiant dans le code');
});

test('action 41b (relecture) : ne rien lire n\'est jamais une preuve (case du lecteur introuvable, sans lecteur, montant à la ligne, code seul)', () => {
  const base = [doc(ifuUn(), 'montants-preremplis', 'un').d, doc(ifuDeux(), 'recap-interets', 'deux').d];
  // libellé déformé : la ligne attendue n'est pas reconnue ; le montant porté avec le code seul est gardé illisible
  const deforme = doc(ifuDeux('333333333 00033').replace('gains', 'Gains percus'), 'recap-interets', 'trois');
  assert.ok(deforme.f.aProuver.some((a) => /2TR : ligne attendue par le lecteur introuvable/.test(a.raison)));
  assert.ok(deforme.f.aProuver.some((a) => /hors des lignes connues/.test(a.raison)), 'montant avant le code « TR » gardé');
  const j = jeu([...base, deforme.d]);
  assert.equal(j.complet, false);
  assert.ok(!j.lignes.some((/** @type {any} */ x) => x.siret === TROIS && x.statut === 'juste'), 'IFU illisible : aucune ligne juste');
  const sans = doc(ifuDeux('333333333 00033', '9.50'), 'lecteur-inconnu', 'trois');
  assert.deepEqual(lectureIfu(sans.f.faits).illisibles.includes('lecteur'), true);
  const js = jeu([...base, sans.d]);
  assert.equal(js.complet, false); assert.ok(js.lignes.filter((/** @type {any} */ x) => x.siret === TROIS).every((/** @type {any} */ x) => x.statut === 'à prouver'));
  // montant passé à la ligne sous une case lue « vide »
  const ligne = doc(ifuUn().replace('si option barème     2DC', 'si option barème     2DC\n          1 234.56'), 'montants-preremplis', 'un'); // inventé
  assert.ok(ligne.f.aProuver.some((a) => a.cle === '2DC'));
  assert.equal(jeu([ligne.d, base[1]]).complet, false);
  // les positions des faits ajoutés après le texte restent uniques
  assert.equal(new Set(sans.f.faits.map(([k]) => k)).size, sans.f.faits.length);
});

test('action 41b (relecture) : sans déclaration, aucun contrôle juste ; montant négatif hors 2CK = à prouver ; copies dans un autre ordre = un payeur', () => {
  const docs = [doc(ifuUn(), 'montants-preremplis', 'un').d, doc(ifuDeux(), 'recap-interets', 'deux').d];
  const sans = jeu(docs, null);
  assert.equal(sans.compteurs.controles_justes, 0); assert.equal(sans.compteurs.controles_faux, 0); assert.equal(sans.complet, false);
  const neg = jeu([docs[0], doc(ifuDeux(undefined, '-12.00'), 'recap-interets', 'deux').d]);
  assert.equal(neg.lignes.find((/** @type {any} */ x) => x.siret === DEUX && x.case === '2TR').statut, 'à prouver');
  const inverse = ifuUn().split('\n'); [inverse[3], inverse[4]] = [inverse[4], inverse[3]];
  const copies = jeu([...docs, doc(inverse.join('\n'), 'montants-preremplis', 'copie').d]);
  assert.equal(copies.complet, true);
});

test('action 41b (relecture) : PDF envoyés par lots bornés, le robot redemande jusqu\'à tout lire', async () => {
  const faits = creerFaits(stockageMemoire());
  const gros = Buffer.alloc(2_000_000, 1), petit = Buffer.from('pdf id-2');
  const octets = /** @type {Record<string, Buffer>} */ ({ 'id-1': gros, 'id-2': petit, 'id-3': Buffer.alloc(1_000_000, 2) });
  const d = { faits, maintenant: new Date('2026-01-01T00:00:00Z'), sorte: 'ifu', reglages: { dossier: 'ifu', motif: /\.pdf$/, ancienne: null, lecteur: () => 'recap-interets' },
    lister: async () => ['id-1', 'id-2', 'id-3'].map((id) => ({ nom: `${id}.pdf`, id })),
    telecharger: async (/** @type {string} */ at, /** @type {string} */ id) => ({ nom: 'n', octets: octets[id], empreinte: sha(octets[id].toString('latin1')) }) };
  const r1 = await rangerAvis('at', 2031, {}, d);
  assert.deepEqual(r1.aLire.map((/** @type {any} */ x) => x.id), ['id-1', 'id-2'], '2,5 Mo au plus par réponse');
  let tours = 0;
  const code = await robot(2031, async (q, corps) => { tours++; return rangerAvis('at', 2031, corps, d); }, () => {}, () => 'texte', 'ifu');
  assert.equal(code, 0); assert.equal(tours, 3);
});

test('action 41b (relecture 2) : payeur douteux (copies divergentes, IFU illisible hors déclaration), SIRET non lu, déclaration illisible, IFU répété, montant au-dessus ou en colonnes', () => {
  const deux = doc(ifuDeux(), 'recap-interets', 'deux').d;
  const div = jeu([doc(ifuUn(), 'montants-preremplis', 'un').d, doc(ifuUn('', '250.00'), 'montants-preremplis', 'copie').d, deux]);
  assert.ok(div.lignes.filter((/** @type {any} */ x) => x.siret === UN).every((/** @type {any} */ x) => x.statut === 'à prouver'), 'jamais jugé sur la 1re copie');
  assert.equal(div.compteurs.controles_justes, div.lignes.filter((/** @type {any} */ x) => x.statut === 'juste').length + div.cases.filter((/** @type {any} */ x) => x.statut === 'juste').length);
  assert.equal(div.cases.find((/** @type {any} */ x) => x.case === '2TR').statut, 'à prouver');
  const ill = jeu([doc(ifuUn(), 'montants-preremplis', 'un').d, deux, doc(ifuDeux('333333333 00033').concat('\nAutre      2TR      500'), 'recap-interets', 'trois').d]);
  assert.equal(ill.cases.find((/** @type {any} */ x) => x.case === '2TR').statut, 'à prouver', 'IFU écarté d\'un payeur hors déclaration : la case n\'est pas juste');
  const sansSiret = jeu([doc(ifuUn(), 'montants-preremplis', 'un').d, deux, doc(ifuDeux().replace(/^SIRET.*$/m, ''), 'recap-interets', 'x').d]);
  assert.ok(sansSiret.cases.every((/** @type {any} */ x) => x.statut === 'à prouver'));
  const jugeIll = { ...juge, illisibles: [{ cle: '2TR', raison: '2TR : montant du payeur illisible' }] };
  assert.equal(jeu([doc(ifuUn(), 'montants-preremplis', 'un').d, deux], jugeIll).cases.find((/** @type {any} */ x) => x.case === '2TR').statut, 'à prouver');
  const repete = doc(ifuUn() + '\n' + ifuUn().split('\n').slice(2).join('\n'), 'montants-preremplis', 'un').f;
  assert.ok(repete.aProuver.some((a) => /imprimée deux fois/.test(a.raison)));
  assert.equal(lectureIfu(repete.faits).cases['2TR'], 1750, 'jamais additionné');
  const dessus = doc(ifuUn().replace('Revenus des actions', '      1 234.00\nRevenus des actions'), 'montants-preremplis', 'un').f; // inventé
  assert.ok(dessus.aProuver.some((a) => a.cle === '2DC'));
  const colonnes = doc(ifuUn('', '17   500'), 'montants-preremplis', 'un').f;
  assert.ok(colonnes.aProuver.some((a) => /plusieurs colonnes/.test(a.raison)));
});

test('action 41b (relecture 3) : déclaration douteuse (ligne illisible, total différent des payeurs) : case et payeurs absents à prouver, jamais complet', () => {
  const docs = [doc(ifuUn(), 'montants-preremplis', 'un').d, doc(ifuDeux(), 'recap-interets', 'deux').d, doc(ifuDeux('333333333 00033', '0.40'), 'recap-interets', 'trois').d];
  const coupe = lectureDeclaration(faitsDeclaration({ texte: DECL.replace(`${DEUX} - BANQUE DEUX : 12 euros`, `${DEUX} - BANQUE DEUX AU NOM\nTRES LONG : 12 euros`), octetsSha: sha('decl'), nom: 'd', id: 'd' }).faits);
  const j = jeu(docs, coupe);
  assert.equal(j.complet, false);
  assert.equal(j.cases.find((/** @type {any} */ x) => x.case === '2TR').statut, 'à prouver');
  assert.equal(j.lignes.find((/** @type {any} */ x) => x.siret === TROIS && x.case === '2TR').statut, 'à prouver', 'payeur « absent » peut-être la ligne illisible');
  const total = lectureDeclaration(faitsDeclaration({ texte: DECL.replace('Total : 30 euros', 'Total : 31 euros'), octetsSha: sha('decl'), nom: 'd', id: 'd' }).faits);
  assert.equal(jeu(docs, total).cases.find((/** @type {any} */ x) => x.case === '2TR').statut, 'à prouver');
});

test('action 41b (relecture 4) : chaque ligne du lecteur exigée (même case sur deux lignes), case imprimée deux fois sur la déclaration, même SIRET deux fois', () => {
  const conduite = (/** @type {string} */ deuxieme) => ['N° SIRET au 31-12-2031   111 111 111 00011',
    'Revenus des actions et parts (crédit d\'impôt inclus).........  DC   0',
    'Produits de placement à revenu fixe ..........  TR   17.50',
    'Revenus déjà soumis aux prélèvements sociaux.........  BH   0',
    'Crédits d\'impôt restituables ..........  CK   3.00', deuxieme].join('\n');
  const ok = doc(conduite('Crédits d\'impôt prélèvement restituable ..........  CK   1.00'), 'points-de-conduite', 'un').f;
  assert.deepEqual(ok.aProuver, []); assert.equal(lectureIfu(ok.faits).cases['2CK'], 400);
  const aLaLigne = doc(conduite('Crédits d\'impôt prélèvement restituable ..........  CK\n   7.00'), 'points-de-conduite', 'un').f;
  assert.ok(aLaLigne.aProuver.some((a) => /2CK : ligne attendue par le lecteur introuvable/.test(a.raison)));
  const docs = [doc(ifuUn(), 'montants-preremplis', 'un').d, doc(ifuDeux(), 'recap-interets', 'deux').d];
  const deuxFois = lectureDeclaration(faitsDeclaration({ texte: DECL.replace('   2CK Crédit', '   2CK Crédit d\'impôt prélèvement forfaitaire déjà versé : 9\n   2CK Crédit'), octetsSha: sha('decl'), nom: 'd', id: 'd' }).faits);
  assert.equal(jeu(docs, deuxFois).cases.find((/** @type {any} */ x) => x.case === '2CK').statut, 'à prouver');
  const memeSiret = lectureDeclaration(faitsDeclaration({ texte: DECL.replace(`${DEUX} - BANQUE DEUX : 12 euros`, `${UN} - BANQUE UN : 12 euros`).replace('Total : 30 euros', 'Total : 30 euros'), octetsSha: sha('decl'), nom: 'd', id: 'd' }).faits);
  const j = jeu([doc(ifuUn('', '12.00'), 'montants-preremplis', 'un').d], memeSiret);
  assert.ok(j.lignes.filter((/** @type {any} */ x) => x.case === '2TR').every((/** @type {any} */ x) => x.statut === 'à prouver'));
  assert.equal(j.complet, false);
});

test('action 41b (relecture 5) : montants en formats rares (€ collé, point des milliers, « EUR ») jamais perdus ; renvoi de note « (2) » sans effet', () => {
  const vide = (/** @type {string} */ suite) => doc(['SIRET au 31/12/2031   333333333 00033', 'Autres crédits d\'impôt restituables 2CK versements effectués à/c du 2UU', suite].join('\n'), 'formulaire-2561', 'trois').f;
  for (const v of ['12,49 €', '12,49 EUR', '1.234,56', '− 5', 'soit 12,49 € à reporter']) assert.ok(vide(v).aProuver.some((a) => a.cle === '2CK'), v); // inventé
  assert.deepEqual(vide('(2) Les montants sont communiqués à titre informatif').aProuver, []);
  for (const v of ['Autre contrat gains 2TR 1.234,56', 'Autre contrat 2TR 50,00€']) { // inventé
    const f = doc(ifuDeux() + `\n${v}`, 'recap-interets', 'deux').f;
    assert.ok(f.aProuver.some((a) => a.cle === '2TR'), v);
  }
  // un écart laisse le jeu incomplet (constat, hors « à prouver »)
  const e = jeu([doc(ifuUn(), 'montants-preremplis', 'un').d, doc(ifuDeux(undefined, '12.50'), 'recap-interets', 'deux').d]);
  assert.deepEqual(e.a_prouver, []); assert.equal(e.complet, false);
});

test('action 41b (relecture 6) : code collé à une ponctuation ou en minuscules, « 5 TR », « 2 TR » ambigu, reste de la ligne du SIRET : jamais perdus', () => {
  for (const v of ['Revenus à reporter (2TR) 99,00', 'case 2TR: 99,00', '2TR. 99,00', 'Intérêts perçus 5 TR', 'autre 2tr 99,00', 'Intérêts perçus 2 TR']) {
    const f = doc(ifuDeux() + `\n${v}`, 'recap-interets', 'deux').f;
    assert.ok(f.aProuver.some((a) => a.cle === '2TR'), v);
  }
  assert.deepEqual(doc(ifuDeux() + '\nAutres crédits 2 CK NEANT voir 2 UU', 'recap-interets', 'deux').f.aProuver, [], 'code espacé avec son montant : lu');
  const siret = doc(ifuDeux().replace('222222222 00022', '222222222 00022   2TR 40,00'), 'recap-interets', 'deux').f;
  assert.ok(siret.aProuver.some((a) => a.cle === '2TR'));
});

test('action 41b (relecture 7) : montant à la ligne près d\'un code non lu, bornes ni lettre ni chiffre ; accents et références longues sans effet', () => {
  for (const v of ['Autres intérêts à reporter  2TR\n75,00', 'Autres intérêts à reporter  2TR\n75,00 €', '75,00\nAutres intérêts à reporter  2TR',
    '[2TR] 75,00', 'Case 2TR=75,00', 'Revenus 2TR/2BH  75,00', 'Case2TR 75,00', '2TR_ 75,00']) {
    const f = doc(ifuDeux() + `\n${v}`, 'recap-interets', 'deux').f;
    assert.ok(f.aProuver.some((a) => a.cle === '2TR'), v);
  }
  for (const v of ['Vous allez très prochainement déclarer', 'prélèvement forfaitaire (TR) avec CI\n\n0000000378000031502772']) assert.deepEqual(doc(ifuDeux() + `\n${v}`, 'recap-interets', 'deux').f.aProuver, [], v);
});

test('action 41b (relecture 8) : espace insécable des milliers, tableau codes/montants, montant au bout d\'un libellé ; textes d\'aide de l\'IFU sans effet', () => {
  for (const v of ['Autres intérêts  2TR\n1\u202f299,00 €', 'Report déclaration  2DC  2TR  2BH  2CK\n10,00  99,00  0,00  3,00', '99,00  3,00\n2TR  2CK',
    'Intérêts des comptes  2TR\nfiscalisés (hors livret A)   99,00', 'Intérêts  2TR\n99,00 (1)']) {
    const f = doc(ifuDeux() + `\n${v}`, 'recap-interets', 'deux').f;
    assert.ok(f.aProuver.length > 0, v);
  }
  const vide = doc(ifuUn().replace('Revenus des actions et parts', '   1\u00a0234,00\nRevenus des actions et parts'), 'montants-preremplis', 'un').f; // inventé
  assert.ok(vide.aProuver.length > 0, 'montant à espace insécable au-dessus d\'une case');
  for (const v of ['Les renvois 2AB, 2CA, 2CK, 2DH et 8VL\ncorrespondent aux lignes de la déclaration n° 2042 ou 2042 C.', 'prélèvement (TR) avec CI\nMontant net payé 0', 'N°SIRET au 31-12- 2030 22222222200022 8VL\ncorrespondent aux lignes de la déclaration CK']) {
    assert.deepEqual(doc(ifuDeux() + `\n${v}`, 'recap-interets', 'deux').f.aProuver, [], v);
  }
});

test('action 41b (relecture 9) : un montant égal à un numéro d\'imprimé n\'est jamais effacé', () => {
  for (const v of ['Intérêts du livret     2047   TR', 'Intérêts  2042 EUR    2TR', 'Intérêts  2TR    2086 EUR']) {
    assert.ok(doc(ifuDeux() + `\n${v}`, 'recap-interets', 'deux').f.aProuver.some((a) => a.cle === '2TR'), v);
  }
});
