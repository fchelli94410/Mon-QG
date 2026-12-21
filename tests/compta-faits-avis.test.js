// Action 39 (21/12/2026, feuille de route refaire-zero, section D) : avis d'impôt sur le revenu lu une fois et rangé en faits
// (compta/faits/avis.js, api/_compta_faits_avis.js, op POST avisfaits du robot « Journal de banque », compta/preuves/avis.mjs).
// « Fini quand » de l'action 39 : champs lus et rangés, contrôles internes justes (égalités entre lignes imprimées), ancienne
// saisie de config/perso.json en comparaison seulement, 2e passage = 0 relecture. Données INVENTÉES (dépôt public) : la mise en
// page reprend celle d'un avis « pdftotext -layout » (libellé, points de conduite, signe isolé dans sa colonne).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { faitsAvis, lectureAvis, controlesAvis, jeuAvis, CHAMPS, VERSION_AVIS } from '../compta/faits/avis.js';
import { rangerAvis, reglagesAvis } from '../api/_compta_faits_avis.js';
import { rangerAvis as robotAvis } from '../compta/preuves/avis.mjs';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const L = (/** @type {string} */ libelle, /** @type {string} */ valeur) => `${libelle}${'.'.repeat(Math.max(3, 60 - libelle.length))}${' '.repeat(40)}${valeur}`;

/** avis fictif : chaque contrôle interne tombe juste ; deux blocs de déficits (BIC puis meublé) comme sur un vrai avis */
function avisFictif({ csg = '-        30', rembourse = '310', ps = '-  20', double = null } = {}) {
  return [
    '                Impôt et prélèvements sociaux sur les revenus de 2031',
    '                         Vous serez remboursé par virement le 24/07/2032',
    'IMPOT SUR LE REVENU',
    'Détail des revenus                                     Déclar. 1      Total',
    L('Revenus des associés et gérants', '1000'),
    L('Déduction 10% ou frais réels', '-     100'),
    L('Salaires, pensions, rentes nets', '900           900'),
    'Déficits des locations meublées non',
    L('professionnelles antérieurs déclarés par le foyer', '500'),
    'Déficits des locations meublées non',
    L('professionnelles antérieurs imputés en 2031', '0'),
    L('Revenus fonciers nets', '50'),
    ...(double ? [L('Revenus fonciers nets', double)] : []),
    L('Revenu brut global', '950'),
    L('CSG déductible', csg),
    L('Revenu imposable', '920'),
    L('Revenus au taux forfaitaire', 'Taux 12,8% Montant 70'),
    'Prélèvement forfaitaire déjà versé',
    L('sur revenus de capitaux mobiliers', '9      9      -      9'),
    L('Total de l\'impôt sur le revenu net', '60'),
    'PRELEVEMENTS SOCIAUX',
    L('Revenus fonciers nets 45', '50     50'),
    'CALCUL DU SOLDE DE VOTRE IMPOT POUR 2031 :',
    'IMPOT SUR LE REVENU',
    'Impôt sur le revenu 2031 dû 53:                     60',
    'Acomptes prélevés en 2031 sur votre compte bancaire :            -        400',
    'Avance perçue sur les réductions et crédits d\'impôt :            +         50',
    L('Solde d\'impôt sur les revenus 2031 :', '-      290'),
    'PRELEVEMENTS SOCIAUX',
    'Acomptes prélevés en 2031 sur votre compte bancaire :        -   12      -    8',
    `Solde des prélèvements sociaux 2031 53:                       ${ps}`,
    `QUI VOUS SERA REMBOURSE (voir notice) EST DE ${rembourse}`,
    L('Revenu fiscal de référence 25', '990'),
    'Reports sur les années suivantes',
    'Déficits industriels et commerciaux non professionnels non',
    L('déficits provenant de l\'année 2027', '111'),
    'Déficits des locations meublées non professionnelles non',
    'imputés à reporter sur la déclaration de vos revenus perçus',
    'en 2032 à souscrire en 2033 26',
    L('déficits provenant de l\'année 2028', '300'),
    L('déficits provenant de l\'année 2029', '200'),
    '',
    L('Plafond pour les cotisations versées en 2032', '=  4000'),
    L('Taux moyen d\'imposition', '5,46%'),
    L('Taux marginal d\'imposition', '11,00%')
  ].join('\n');
}
const S = sha('pdf avis fictif');

test('action 39 : chaque ligne imprimée de l\'avis est lue avec son signe, sa place et l\'empreinte du texte', () => {
  const t = avisFictif();
  const r = faitsAvis({ texte: t, octetsSha: S, nom: 'avis', id: 'id1' });
  assert.deepEqual(r.aProuver, []);
  const l = lectureAvis(r.faits);
  assert.equal(l.gerants, 100000); assert.equal(l.deduction_10, -10000); assert.equal(l.salaires_nets, 90000);
  assert.equal(l.csg_deductible, -3000); assert.equal(l.revenu_imposable, 92000); assert.equal(l.rcm_forfaitaire, 7000);
  assert.equal(l.credit_2ck, 900, '2CK : montant retenu (2e colonne)');
  assert.equal(l.fonciers_nets, 5000, 'la ligne des prélèvements sociaux (« 45 ») n\'est pas celle du barème');
  assert.equal(l.acomptes_ir, -40000, 'acomptes de l\'impôt, pas ceux des prélèvements sociaux');
  assert.equal(l.acomptes_csg_crds, -1200); assert.equal(l.acomptes_psol, -800); assert.equal(l.avance, 5000); assert.equal(l.solde_ir, -29000); assert.equal(l.solde_ps, -2000); assert.equal(l.rembourse, 31000);
  assert.equal(l.rembourse_le, '2032-07-24'); assert.equal(l.rfr, 99000); assert.equal(l.plafond_per, 400000);
  assert.equal(l.taux_moyen, 546); assert.equal(l.tmi, 1100);
  assert.deepEqual(l.deficits_lmnp_a_reporter, { 2028: 30000, 2029: 20000 }, 'seul le bloc des locations meublées, pas celui des BIC');
  for (const [k, v] of r.faits) {
    assert.match(k, new RegExp(`^fait:avis:${S}:o\\d+:${VERSION_AVIS}$`));
    assert.equal(v.texte_sha, sha(t));
    const pos = Number(/:o(\d+):/.exec(k)?.[1]);
    assert.ok(t.includes(v.libelle_imprime) && v.libelle_imprime.length > 3, `libellé imprimé tel quel : ${v.champs.etiquette}`);
    assert.equal(v.champs.fois, 1);
    if (Number.isInteger(v.montant)) assert.equal(t.slice(pos).match(/^\d+/)?.[0], String(Math.abs(v.montant) / 100), `place de ${v.champs.etiquette}`);
  }
  assert.equal(r.doc[0], `doc:${S}:${VERSION_AVIS}`);
});

test('action 39 : contrôles internes = égalités entre lignes imprimées ; un faux est dit, une ligne absente n\'est jamais « juste »', () => {
  const ok = controlesAvis(lectureAvis(faitsAvis({ texte: avisFictif(), octetsSha: S, nom: 'a', id: 'i' }).faits));
  assert.deepEqual(ok.map((c) => c.juste), [true, true, true, true, true, null]);
  const faux = controlesAvis(lectureAvis(faitsAvis({ texte: avisFictif({ csg: '-   31', rembourse: '311' }), octetsSha: S, nom: 'a', id: 'i' }).faits));
  assert.equal(faux[2].juste, false); assert.equal(faux[4].juste, false);
});

test('action 39 : même ligne imprimée deux fois avec deux valeurs = à prouver ; ligne toujours imprimée absente = à prouver', () => {
  const r = faitsAvis({ texte: avisFictif({ double: '51' }), octetsSha: S, nom: 'a', id: 'i' });
  assert.ok(r.aProuver.some((a) => a.cle === 'fonciers_nets'));
  assert.ok(r.faits.some(([, v]) => v.champs.etiquette === 'fonciers_nets' && v.champs.illisible === 1 && !('montant' in v)), 'rangé illisible, sans montant');
  const sansRfr = faitsAvis({ texte: avisFictif().replace(/^Revenu fiscal.*$/m, ''), octetsSha: S, nom: 'a', id: 'i' });
  assert.ok(sansRfr.aProuver.some((a) => a.cle === 'rfr'));
});

test('action 39 : ancienne saisie (config/perso.json) en comparaison seulement, écarts comptés, jamais corrigés', () => {
  const f = faitsAvis({ texte: avisFictif(), octetsSha: S, nom: 'a', id: 'i' });
  const docs = [{ doc: f.doc[0], id: 'i', nom: 'a', modifie: null, texte_sha: f.doc[1].texte_sha, faits: f.faits }];
  const { jeu } = jeuAvis(2031, { docs, ancienne: { impot: 60, acomptes: 400, rembourse: 999, rfr: 990 }, manquant: null }, new Date());
  const j = jeu[1];
  assert.equal(j.compteurs.ecarts_ancienne, 1);
  assert.equal(j.lecture.rembourse, 31000, 'la valeur lue reste celle de l\'avis');
  assert.equal(j.complet, true);
  const vide = jeuAvis(2031, { docs: [], ancienne: null, manquant: 'avis introuvable' }, new Date()).jeu[1];
  assert.equal(vide.complet, false); assert.equal(vide.a_prouver.length, 1);
});

test('action 39 : rangerAvis lit une fois, refuse une empreinte différente, 2e passage = 0 écriture', async () => {
  const t = avisFictif(), octets = Buffer.from('pdf avis fictif');
  const faits = creerFaits(stockageMemoire());
  const reglages = { dossier: 'impots/avis', motif: /^2032 - Avis impot 2032 sur revenus 2031\.pdf$/, ancienne: null };
  const lister = async () => [{ nom: '2032 - Avis impot 2032 sur revenus 2031.pdf', id: 'id-avis', modifie: '2032-07-10T00:00:00Z' }, { nom: 'autre.pdf', id: 'x' }];
  let telechargements = 0;
  const telecharger = async () => { telechargements++; return { nom: 'n', octets, empreinte: sha('pdf avis fictif') }; };
  const d = { faits, reglages, lister, telecharger, maintenant: new Date('2026-01-01T00:00:00Z') };
  const r1 = await rangerAvis('at', 2031, {}, d);
  assert.equal(r1.aLire.length, 1); assert.equal(r1.aLire[0].id, 'id-avis'); assert.equal(r1.ecrites, 0);
  const faux = await rangerAvis('at', 2031, { avis: [{ id: 'id-avis', empreinte: sha('autre'), texte: t }] }, d);
  assert.equal(faux.ok, false);
  const horsDossier = await rangerAvis('at', 2031, { avis: [{ id: 'x', empreinte: S, texte: t }] }, d);
  assert.equal(horsDossier.ok, false);
  const r2 = await rangerAvis('at', 2031, { avis: [{ id: 'id-avis', empreinte: S, texte: t }] }, d);
  assert.equal(r2.ok, true); assert.ok(r2.ecrites > 20); assert.equal(r2.controlesFaux, 0); assert.equal(r2.aProuver, 0); assert.equal(r2.complet, true);
  assert.equal(r2.champsLus, 26, '24 lignes simples + 2 années de déficits à reporter');
  const r3 = await rangerAvis('at', 2031, {}, d);
  assert.equal(r3.deja, true); assert.equal(r3.ecrites, 0); assert.equal(r3.aLire, undefined);
  assert.ok(telechargements >= 3);
  for (const x of [r1, r2, r3]) assert.doesNotMatch(JSON.stringify({ ...x, aLire: undefined }), /\d{3,},\d\d|Avis impot/, 'réponse en comptes seulement');
});

test('action 39 : avis introuvable = à prouver, robot en échec (jamais « sauté »)', async () => {
  const d = { faits: creerFaits(stockageMemoire()), reglages: { dossier: 'd', motif: /^rien$/, ancienne: null }, lister: async () => [], telecharger: async () => { throw new Error('jamais'); } };
  const r = await rangerAvis('at', 2031, {}, d);
  assert.equal(r.ok, true); assert.equal(r.aProuver, 1); assert.equal(r.complet, false);
  const logs = /** @type {string[]} */ ([]);
  const code = await robotAvis(2031, async () => r, (m) => logs.push(m));
  assert.equal(code, 1); assert.match(logs[0], /1 à prouver/);
});

test('action 39 : le robot lit le PDF reçu, renvoie le texte, et son journal ne porte aucun montant', async () => {
  const octets = Buffer.from('pdf avis fictif'), t = avisFictif();
  const appels = /** @type {any[]} */ ([]);
  const appel = async (/** @type {string} */ q, /** @type {any} */ corps) => {
    appels.push(corps);
    if (!corps.avis) return { ok: true, aLire: [{ id: 'id-avis', nom: 'n', empreinte: S, pdf: octets.toString('base64') }] };
    return { ok: true, deja: false, avis: 1, champsLus: 21, controlesJustes: 4, controlesFaux: 0, ecartsAncienne: 0, aProuver: 0, ecrites: 23 };
  };
  const logs = /** @type {string[]} */ ([]);
  assert.equal(await robotAvis(2031, appel, (m) => logs.push(m), () => t), 0);
  assert.equal(appels[1].avis[0].texte, t);
  assert.doesNotMatch(logs.join('\n'), /\d+,\d\d|€/);
});

test('action 39 : réglages lus dans config/perso.json, aucun libellé de l\'utilisateur ni montant dans le code', () => {
  const r = reglagesAvis(2025);
  assert.ok(r && r.motif.test('2026 - Avis impot 2026 sur revenus 2025.pdf'));
  assert.ok(!r.motif.test('2025 - Avis impot 2025 sur revenus 2024.pdf'));
  assert.equal(reglagesAvis(2025, { annee2025: {} }), null, 'sans réglages : refus, jamais un chemin écrit dans le code');
  for (const f of ['compta/faits/avis.js', 'api/_compta_faits_avis.js', 'compta/preuves/avis.mjs']) {
    const code = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    assert.doesNotMatch(code, /\d+,\d\d\s*€|31 - Impôts|Finances personnelles/, f);
  }
  assert.ok(CHAMPS.length >= 19);
});

test('action 39 (relecture) : liste fermée des champs exigés, chacun imprimé une seule fois ; sinon à prouver, jamais complet', () => {
  const jeu = (/** @type {string} */ t, /** @type {string[]} */ attendus) => {
    const f = faitsAvis({ texte: t, octetsSha: S, nom: 'a', id: 'i' });
    return jeuAvis(2031, { docs: [{ doc: f.doc[0], id: 'i', nom: 'a', modifie: null, texte_sha: f.doc[1].texte_sha, faits: f.faits }], ancienne: { impot: 60, solde: 1 }, manquant: null, attendus }, new Date()).jeu[1];
  };
  const ok = jeu(avisFictif(), ['avance', 'acomptes_ir', 'acomptes_csg_crds', 'acomptes_psol', 'plafond_per', 'deficits_lmnp_a_reporter 2028']);
  assert.equal(ok.complet, true); assert.equal(ok.compteurs.attendus_lus, ok.compteurs.attendus);
  assert.deepEqual(ok.non_comparees, ['solde'], 'clé de l\'ancienne saisie sans équivalent : dite, pas ignorée');
  const manque = jeu(avisFictif().replace(/^Avance perçue.*$/m, ''), ['avance']);
  assert.equal(manque.complet, false); assert.ok(manque.a_prouver.some((/** @type {any} */ a) => /avance exigé/.test(a.raison)));
  const deuxFois = jeu(avisFictif({ double: '50' }), ['fonciers_nets']);
  assert.equal(deuxFois.complet, false); assert.ok(deuxFois.a_prouver.some((/** @type {any} */ a) => /fonciers_nets imprimé 2 fois/.test(a.raison)));
  const sansBloc = jeu(avisFictif().replace('CALCUL DU SOLDE DE VOTRE IMPOT', 'AUTRE TITRE'), ['acomptes_ir']);
  assert.equal(sansBloc.complet, false);
});

test('action 39 (relecture) : milliers séparés par une espace, signe collé, saut de page : jamais un nombre deviné, place juste', () => {
  const milliers = faitsAvis({ texte: avisFictif().replace(L('Revenu fiscal de référence 25', '990'), L('Revenu fiscal de référence 25', '13 461')), octetsSha: S, nom: 'a', id: 'i' });
  assert.ok(milliers.aProuver.some((a) => a.cle === 'rfr' && /milliers/.test(a.raison)));
  assert.ok(!milliers.faits.some(([, v]) => v.champs.etiquette === 'rfr' && 'montant' in v));
  const colle = faitsAvis({ texte: avisFictif({ csg: '-30' }), octetsSha: S, nom: 'a', id: 'i' });
  assert.ok(colle.aProuver.some((a) => a.cle === 'csg_deductible'));
  const t = avisFictif().replace('PRELEVEMENTS SOCIAUX\nRevenus fonciers nets 45', '\fPRELEVEMENTS SOCIAUX\nRevenus fonciers nets 45');
  const p = faitsAvis({ texte: t, octetsSha: S, nom: 'a', id: 'i' });
  assert.equal(p.doc[1].pages, 2);
  for (const [k, v] of p.faits) if (Number.isInteger(v.montant)) assert.equal(t.slice(Number(/:o(\d+):/.exec(k)?.[1])).match(/^\d+/)?.[0], String(Math.abs(v.montant) / 100));
});

test('action 39 (relecture 2) : ligne de revenus inconnue, année de déficit illisible, espace insécable, contrôle sans ligne : à prouver', () => {
  const jeu = (/** @type {string} */ t, /** @type {string[]} */ attendus = []) => {
    const f = faitsAvis({ texte: t, octetsSha: S, nom: 'a', id: 'i' });
    return jeuAvis(2031, { docs: [{ doc: f.doc[0], id: 'i', nom: 'a', modifie: null, texte_sha: f.doc[1].texte_sha, faits: f.faits }], ancienne: null, manquant: null, attendus }, new Date()).jeu[1];
  };
  // une ligne chiffrée inconnue dans le bloc des revenus : la somme du revenu brut global n'est plus prouvée
  const inconnue = jeu(avisFictif().replace(L('Revenus fonciers nets', '50'), `${L('Revenus fonciers nets', '50')}\n${L('Pensions alimentaires reçues', '7')}`));
  assert.equal(inconnue.complet, false); assert.ok(inconnue.a_prouver.some((/** @type {any} */ a) => /libellé inconnu/.test(a.raison)));
  // ligne BIC non professionnelle connue : lue et comptée dans la somme du bloc
  const bic = faitsAvis({ texte: avisFictif().replace(L('Revenus fonciers nets', '50'), `${L('BIC non pro. imposables du foyer, hors quotient', '0')}\n${L('Revenus fonciers nets', '50')}`), octetsSha: S, nom: 'a', id: 'i' });
  assert.deepEqual(bic.aProuver, []); assert.equal(lectureAvis(bic.faits).bic_np_imposables, 0);
  // une année de déficit illisible, l'autre lue : l'année illisible n'est jamais comptée comme lue
  const an = jeu(avisFictif().replace(L('déficits provenant de l\'année 2029', '200'), L('déficits provenant de l\'année 2029', '1 200')), ['deficits_lmnp_a_reporter 2028', 'deficits_lmnp_a_reporter 2029']);
  assert.equal(an.complet, false); assert.equal(an.compteurs.attendus - an.compteurs.attendus_lus, 1, 'seule 2029 manque');
  assert.ok(an.a_prouver.some((/** @type {any} */ a) => /deficits_lmnp_a_reporter 2029/.test(a.raison)));
  // milliers séparés par une espace insécable : illisible, jamais un nombre deviné
  const nbsp = faitsAvis({ texte: avisFictif().replace(L('Revenu fiscal de référence 25', '990'), L('Revenu fiscal de référence 25', '13\u00a0461')), octetsSha: S, nom: 'a', id: 'i' });
  assert.ok(nbsp.aProuver.some((a) => a.cle === 'rfr'));
  // une ligne d'un contrôle du bloc des revenus absente : contrôle sans réponse = à prouver, jamais complet
  const sansCsg = jeu(avisFictif().replace(/^CSG déductible.*$/m, ''));
  assert.equal(sansCsg.complet, false); assert.ok(sansCsg.a_prouver.some((/** @type {any} */ a) => /CSG/.test(a.raison)));
});

test('action 39 (relecture 3) : signe typographique, signe après le nombre, point de milliers = illisible ; deux champs d\'une ligne illisible = un fait', async () => {
  for (const csg of ['\u2212        30', '\u2013        30', '30 -', '1.030']) {
    const r = faitsAvis({ texte: avisFictif({ csg }), octetsSha: S, nom: 'a', id: 'i' });
    assert.ok(r.aProuver.some((a) => a.cle === 'csg_deductible'), csg);
    assert.ok(!r.faits.some(([, v]) => v.champs.etiquette === 'csg_deductible' && 'montant' in v), csg);
  }
  const t = avisFictif().replace('compte bancaire :        -   12      -    8', 'compte bancaire :        - 1 200      -    8');
  const r = faitsAvis({ texte: t, octetsSha: S, nom: 'a', id: 'i' });
  assert.ok(r.aProuver.some((a) => a.cle === 'acomptes_csg_crds') && r.aProuver.some((a) => a.cle === 'acomptes_psol'));
  assert.equal(new Set(r.faits.map(([k]) => k)).size, r.faits.length, 'aucune clé en double : l\'avis se range quand même');
  const faits = creerFaits(stockageMemoire());
  await assert.doesNotReject(() => faits.ajouter([r.doc, ...r.faits]));
});

test('action 39 (relecture 4) : un signe collé aux points de conduite garde sa valeur et sa place', () => {
  const t = avisFictif().replace(L('Solde d\'impôt sur les revenus 2031 :', '-      290'), 'Solde d\'impôt sur les revenus 2031 :.......-      290');
  const r = faitsAvis({ texte: t, octetsSha: S, nom: 'a', id: 'i' });
  assert.deepEqual(r.aProuver, []);
  assert.equal(lectureAvis(r.faits).solde_ir, -29000);
  const [k] = /** @type {[string, any]} */ (r.faits.find(([, v]) => v.champs.etiquette === 'solde_ir'));
  assert.equal(t.slice(Number(/:o(\d+):/.exec(k)?.[1])).match(/^\d+/)?.[0], '290');
});

test('action 39 (relecture 5) : tout tiret ou parenthèse inconnus, colonne manquante, date collée à d\'autres chiffres = illisible', () => {
  for (const csg of ['\u00ad        30', '\u2010        30', '\u2011        30', '\u2012        30', '\u2015        30', '\ufe63        30', '\uff0d        30', '\u2043        30', '( 30 )']) {
    const r = faitsAvis({ texte: avisFictif({ csg }), octetsSha: S, nom: 'a', id: 'i' });
    assert.ok(r.aProuver.some((a) => a.cle === 'csg_deductible'), JSON.stringify(csg));
  }
  const une = faitsAvis({ texte: avisFictif().replace('compte bancaire :        -   12      -    8', 'compte bancaire :                    -    8'), octetsSha: S, nom: 'a', id: 'i' });
  assert.ok(une.aProuver.some((a) => a.cle === 'acomptes_csg_crds') && une.aProuver.some((a) => a.cle === 'acomptes_psol'));
  assert.ok(!une.faits.some(([, v]) => /acomptes_(csg_crds|psol)/.test(v.champs.etiquette) && 'montant' in v));
  const date = faitsAvis({ texte: avisFictif().replace('le 24/07/2032', 'le 124/07/20321'), octetsSha: S, nom: 'a', id: 'i' });
  assert.equal(lectureAvis(date.faits).rembourse_le, undefined);
});
