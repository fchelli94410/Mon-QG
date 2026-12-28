// Action 69 (lot 69-tableau-base) : métriques 10 à 14 du tableau « travail pro », mesurées sur la base restaurée et l'API GitHub.
// Comptes, soldes, libellés, cases et entités INVENTÉS ; aucune vraie donnée.
import { lireCompteurs } from './aide-compteur.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chownSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mesurer, indexer, moisRapproches, metrique14, dernierPrevu, sortieSure, NOMS } from '../compta/preuves/tableau-nuit.js';
import { lireGithub, lireProduction, horairesDe } from '../scripts/tableau-nuit.mjs';
import { metriquesNuit, metriques, lireNuitGithub } from '../scripts/tableau-pro.mjs';
import { VERSION_LECTEUR } from '../compta/preuves/releves.js';
import { MASQUE } from '../api/_secret.js';
import { contenuLiasse } from '../api/_compta_liasse_suivi.js';

const RACINE = new URL('..', import.meta.url).pathname;
const jour = (/** @type {number} */ an, /** @type {number} */ mois, /** @type {number} */ j) => new Date(Date.UTC(an, mois, j)).toISOString().slice(0, 10);
const hex = (/** @type {string} */ t) => Buffer.from(t).toString('hex').padEnd(64, '0').slice(0, 64);
const COMPTES = [{ id: 'perso-a', debut: '2025-01-01', fin: null, entites: ['LMNP', 'perso'] }, { id: 'soc-b', debut: '2025-01-01', fin: null, entites: ['SOC'] }];

/** 13 relevés mensuels décalés (du 5 au 4 du mois suivant), deux lignes chacun */
function compte(/** @type {string} */ id, jourDebut = 5) {
  const releves = /** @type {any[]} */ ([]), lignes = /** @type {any[]} */ ([]); let solde = 1000; // inventé
  for (let m = -1; m < 13; m++) {
    const empreinte = hex(`${id}${m}`), ancien = solde, d = 300 + m, c = 500 + m; // inventé
    solde = ancien - d + c;
    releves.push({ empreinte, version_lecteur: VERSION_LECTEUR, compte: id, banque: 'CA', du: jour(2025, m, jourDebut), au: jour(2025, m + 1, jourDebut - 1), ancien, nouveau: solde, total_debit: d, total_credit: c, operations: 2 });
    [[-d, 6], [c, 9]].forEach(([montant, j], i) => lignes.push({ releve: empreinte, version_lecteur: VERSION_LECTEUR, compte: id, rang: i + 1, date_op: jour(2025, m, j), montant, libelle: `OPERATION FICTIVE ${m}-${i}`, page: 1 }));
  }
  return { releves, lignes };
}
const cle = (/** @type {string} */ r, /** @type {string} */ n, an = 2025) => `jeu:${r}:${an}:${hex(n)}`;

/** base complète et juste : LMNP (journal en partie double inventé) et une société */
function base() {
  const a = compte('perso-a'), b = compte('soc-b'), releves = [...a.releves, ...b.releves], lignes = [...a.lignes, ...b.lignes];
  /** @type {Map<string, any>} */ const etat = new Map();
  let h = 0;
  const jeu = (/** @type {string} */ r, /** @type {string} */ n, /** @type {any} */ v) => { const k = cle(r, n); etat.set(k, v); etat.set(`fin:${r}:2025:2026-12-22T10:00:${String(h++).padStart(2, '0')}.000Z`, { jeu: k }); return k; };
  const an25 = (/** @type {any} */ l) => l.date_op.startsWith('2025');
  const banque = (/** @type {any} */ x) => ({ releves: x.releves.map((/** @type {any} */ r) => ({ releve: r.empreinte, compte: r.compte, lignes: 2, operations: 2 })), compteurs: { releves: 14, lignes: 28, lignes_attendues: 28, lignes_en_trop: 0, releves_incomplets: 0 } });
  jeu('journal-banque', 'jb', banque(a)); jeu('journal-banque-soc', 'jbs', banque(b));
  const controles = (/** @type {number} */ n) => ({ ok: true, equilibre: true, total_debit: 1, refusees: [], lignes_banque: { attendu: n, recues: n, ecritures: n }, soldes_banque: [{ egal: true }], virement_interne_solde: 0 });
  const socL = b.lignes.filter(an25);
  const clas = jeu('classement-soc', 'cs', { releves: null, colonnes: ['id', 'compte', 'regle', 'statut'], lignes: socL.map((l, i) => [`${l.compte}|${l.releve}|${l.rang}`, l.compte, 'r', i ? 'reliee' : 'a-prouver']) });
  const jo = jeu('journal-soc', 'js', { controles: controles(socL.length), sources: { classement: clas, autre: null, fiches: 3 } });
  const liasseAppli = (/** @type {string[]} */ justes, s = jo) => ({ version_code: 'v1', sources: { journal: s }, cases: Object.fromEntries(['A', 'B', 'C'].map((c) => [c, { statut: justes.includes(c) ? 'juste' : 'a-prouver', valeur: 987654 }])) }); // inventé
  jeu('liasse-appli-soc', 'l1', liasseAppli(['A'])); jeu('liasse-appli-soc', 'l2', liasseAppli(['A', 'B']));
  const perso = a.lignes.filter(an25);
  jeu('journal-lmnp', 'jl', { controles: controles(perso.length), sources: {} });
  const id = (/** @type {any} */ l, p = 0) => `CA|${l.releve}|${l.rang}#${p}`;
  const types = ['piece', 'lmnp', 'interne', 'perso'];
  const bl = perso.flatMap((l, i) => (i === 0 ? [{ id: id(l, 0), type: 'piece' }, { id: id(l, 1), type: 'perso' }] : [{ id: id(l), type: types[i % 4] }]));
  etat.set('base-banque:2025', { maj: 'M1', lignes: bl });
  etat.set('base-liens:2025', { maj: 'M1', liens: [] });
  etat.set('base-verdicts:2025', { maj: 'M1', banque_maj: 'M1', verdicts: bl.filter((x) => ['piece', 'lmnp'].includes(x.type)).map((x, i) => ({ ligne: x.id, verdict: ['reliee', 'a-prouver', 'annule', 'perso'][i % 4] })) });
  const liasse = (/** @type {string[]} */ p) => ({ banque_maj: 'M1', version: 'v', cases: ['1', '2', '3'].map((c) => ({ case: c, statut: p.includes(c) ? 'prouvee' : 'a-prouver', prouve_centimes: p.includes(c) ? 5 : null })) }); // inventé
  const ancienne = contenuLiasse(liasse(['1'])), active = contenuLiasse(liasse(['1', '2']));
  jeu('liasse', 'a1', ancienne); jeu('liasse', 'a2', active);
  etat.set('base-liasse:2025', liasse(['1', '2']));
  return { releves, lignes, etat, jeu, liasse, liasseAppli };
}
const mes = (/** @type {any} */ b, /** @type {any} */ o = {}) => Object.fromEntries(mesurer({ releves: b.releves, lignes: b.lignes, etat: indexer(b.etat), comptes: COMPTES, annees: [2025], ...o }).map((m) => [m.id, m]));
const rouge = (/** @type {any} */ b, /** @type {string} */ id, /** @type {RegExp} */ motif) => { const m = mes(b)[id]; assert.equal(m.vert, false, m.valeur); assert.match(m.valeur, motif); return m; };

test('base juste : 10 à 13 vertes, nombres écrits', () => {
  const m = mes(base());
  for (const id of ['10', '11', '12', '13']) assert.equal(m[id].vert, true, `${id} ${m[id].valeur}`);
  assert.match(m['10'].valeur, /perso-a 12\/12/); assert.match(m['10'].valeur, /soc-b 12\/12/);
  assert.match(m['12'].valeur, /à prouver/);
  assert.ok(Object.values(m).every((x) => !x.illisible));
});

// ---------- 10
test('10 : relevé manquant ou faux = seuls les mois touchés manquent ; relevé trimestriel accepté', () => {
  const b = base(); const parti = b.releves.findIndex((r) => r.compte === 'soc-b' && r.du === '2025-05-05');
  const [r] = b.releves.splice(parti, 1); b.lignes = b.lignes.filter((l) => l.releve !== r.empreinte);
  assert.match(rouge(b, '10', /soc-b 10\/12/).valeur, /perso-a 12\/12/);
  const f = base(); /** @type {any} */ (f.releves.find((x) => x.compte === 'soc-b' && x.du === '2025-05-05')).nouveau += 1;
  rouge(f, '10', /soc-b (9|10)\/12/);
  assert.equal(moisRapproches([{ du: '2024-12-20', au: '2025-04-02', ok: true, suit: true }, { du: '2025-04-03', au: '2025-12-31', ok: true, suit: true }], 2025), 12);
  assert.equal(moisRapproches([{ du: '2025-01-01', au: '2025-06-30', ok: true, suit: true }, { du: '2025-07-01', au: '2025-12-31', ok: true, suit: false }], 2025), 6, 'soldes non enchaînés');
  assert.equal(moisRapproches([], 2025), 0);
});
test('10 : aucun relevé, aucun compte ou aucune année = jamais vert', () => {
  const b = base(); b.releves = []; b.lignes = [];
  rouge(b, '10', /soc-b 0\/12/);
  assert.equal(mes(base(), { comptes: [] })['10'].vert, false);
  for (const id of ['10', '11', '12', '13']) assert.equal(mes(base(), { annees: [] })[id].vert, false);
});

// ---------- 11
test('11 : entité sans journal en partie double : dit, rouge', () => {
  const b = base(); for (const k of [...b.etat.keys()]) if (/^(jeu|fin):journal-lmnp:/.test(k)) b.etat.delete(k);
  rouge(b, '11', /LMNP 2025 : pas de journal en partie double/);
});
test('11 : journal non équilibré, vide, virements non soldés, écriture refusée = rouge, sans montant', () => {
  for (const [ch, motif] of /** @type {[any, RegExp][]} */ ([[{ ok: false, equilibre: false }, /SOC 2025 : journal débit ≠ crédit/], [{ ok: false, virement_interne_solde: -123456 }, /SOC 2025 : journal .*virements internes/], // inventé
    [{ lignes_banque: { attendu: 0, recues: 0, ecritures: 0 } }, /SOC 2025 : journal .*vide/], [{ ok: false, refusees: [1] }, /SOC 2025 : journal .*refusée/]])) {
    const b = base(), j = b.etat.get(cle('journal-soc', 'js')); Object.assign(j.controles, ch);
    assert.doesNotMatch(rouge(b, '11', motif).valeur, /123456/);
  }
});
test('11 : relevé rangé sous deux empreintes, ligne lue deux fois, ligne en trop ou relevé pas dans le jeu = rouge', () => {
  const b = base(), r = b.releves[4], e = hex('copie');
  b.releves.push({ ...r, empreinte: e }); b.lignes.push(...b.lignes.filter((l) => l.releve === r.empreinte).map((l) => ({ ...l, releve: e })));
  rouge(b, '11', /1 relevé\(s\) en double/); assert.equal(mes(b)['12'].vert, false, 'lignes hors du classement');
  const t = base(); t.etat.get(cle('journal-banque', 'jb')).compteurs.lignes_en_trop = 2; rouge(t, '11', /2 ligne\(s\) en trop/);
  const n = base(); n.etat.get(cle('journal-banque-soc', 'jbs')).releves.pop(); rouge(n, '11', /SOC 2025 : .*1 relevé\(s\) absent/);
});

// ---------- 12
test('12 : ligne de banque hors du classement, sans verdict ou sans type = rouge', () => {
  const b = base(); b.etat.get('base-banque:2025').lignes.pop(); rouge(b, '12', /1 ligne\(s\) de banque hors du classement/);
  const v = base(); v.etat.get('base-verdicts:2025').verdicts.pop(); rouge(v, '12', /LMNP.*1 sans statut/);
  for (const type of ['pret', 'intermediaire', null, 'nouveau']) { const p = base(); p.etat.get('base-banque:2025').lignes.find((/** @type {any} */ x) => x.type === 'interne').type = type; rouge(p, '12', /1 sans statut/); }
  const s = base(); s.etat.get(cle('classement-soc', 'cs')).lignes[2][3] = null; rouge(s, '12', /SOC.*1 sans statut/);
  const i = base(); i.etat.get(cle('classement-soc', 'cs')).lignes.push(['soc-b|inconnu|1', 'soc-b', 'r', 'reliee']); rouge(i, '12', /1 ligne\(s\) du classement hors de la banque/);
});
test('12 : ligne sans règle « à prouver » comptée une fois ; achat de carte éclaté = une seule ligne de banque', () => {
  const b = base(); b.etat.get(cle('classement-soc', 'cs')).lignes[0][2] = null;
  const m = mes(b)['12']; assert.equal(m.vert, true, m.valeur); assert.match(m.valeur, /SOC 2025 : 24 lignes, 23 reliées, 0 annulées, 1 à prouver, 1 sans règle/);
  assert.match(m.valeur, /LMNP 2025 : 24 lignes/);
});
// lot 51f : une ligne annulée sans règle n'est exclue du compte que si son annulation est rejugée sur les lignes du relevé
const ANNULATION = { regles: [{ id: 'annulation', sens: 'credit', libelle: '^(?:\\d\\d\\.\\d\\d )?annul\\b', famille: 9, categorie: { type: 'interne' } }] };
/** lignes [date, montant, libellé, statut, règle, compte] ajoutées au relevé de la société @returns {string} « N sans règle », ou « 0 » */
function sansRegleAvec(/** @type {any[][]} */ ajout, /** @type {(b: any) => void} */ changer = () => {}, regles = /** @type {any} */ (() => ANNULATION), enPlus = 0) {
  const b = base(), modele = b.lignes.find((/** @type {any} */ l) => l.compte === 'soc-b' && l.date_op.startsWith('2025-07')), c = b.etat.get(cle('classement-soc', 'cs'));
  ajout.forEach(([date_op, montant, libelle, statut = 'annulee', regle = null, compteL = 'soc-b'], i) => {
    b.lignes.push({ ...modele, compte: compteL, rang: 50 + i, date_op, montant, libelle });
    if (date_op.startsWith('2025')) c.lignes.push([`${compteL}|${modele.releve}|${50 + i}`, compteL, regle, statut]);
  });
  changer(b);
  const comptes = [...COMPTES, { id: 'soc-c', debut: '2025-01-01', fin: null, entites: ['SOC'] }];
  const v = /SOC 2025 : (.*)/.exec(mes(b, { regles, comptes })['12'].valeur); assert.ok(v);
  assert.match(v[1], new RegExp(`, ${ajout.filter((x) => (x[3] || 'annulee') === 'annulee' && x[0].startsWith('2025')).length + enPlus} annulées,`), 'toujours comptées « annulées »');
  return (/(\d+) sans règle/.exec(v[1]) || ['', '0'])[1];
}
const V = '18.07 Virement Vir Inst vers Dupont Exemple', A = '18.07 Annul. Vir Inst vers Dupont Exemple | ¨', J = '2025-07-18';
const rejet = [J, -700, V], annul = [J, 700, A, 'annulee', 'annulation']; // inventé
test('51f : annulation retrouvée sur le relevé = la ligne annulée n’est plus « sans règle », et reste « annulée »', () => {
  assert.equal(sansRegleAvec([rejet, annul]), '0');
  assert.equal(sansRegleAvec([rejet, rejet, annul, annul]), '0', 'deux virements identiques, deux annulations');
  assert.equal(sansRegleAvec([['2025-12-30', -700, V], ['2026-01-02', 700, A]]), '0', 'annulation en janvier suivant');
});
test('51f : annulation non retrouvée = la ligne reste comptée « sans règle »', () => {
  assert.equal(sansRegleAvec([rejet]), '1', 'aucune annulation sur le relevé');
  assert.equal(sansRegleAvec([rejet, [J, 701, A, 'a-prouver', 'annulation']]), '1', 'montant différent d’un centime');
  assert.equal(sansRegleAvec([rejet, [J, 700, A.replace('Dupont', 'Martin'), 'a-prouver', 'annulation']]), '1', 'autre objet imprimé');
  assert.equal(sansRegleAvec([rejet, [J, 700, 'VIREMENT RECU', 'reliee', 'r']]), '1', 'crédit de même montant qui ne dit pas « annulation »');
  assert.equal(sansRegleAvec([rejet, [...annul, 'soc-c']]), '1', 'autre compte');
  assert.equal(sansRegleAvec([rejet, ['2025-07-24', 700, A, 'a-prouver', 'annulation']]), '1', 'plus de 5 jours');
  assert.equal(sansRegleAvec([rejet, rejet, annul]), '2', 'deux virements pour une seule annulation, ou virement refait');
  assert.equal(sansRegleAvec([rejet, annul], undefined, () => null), '1', 'entité sans règles');
});
test('51f : statut du jeu et relevé doivent dire « annulée » tous les deux', () => {
  assert.equal(sansRegleAvec([[J, -700, V, 'a-prouver'], annul]), '1');
  assert.equal(sansRegleAvec([[J, -700, V, 'reliee'], annul]), '1');
});
test('51f : libellé masqué dans la copie, ou relevé en double = rien n’est exclu', () => {
  assert.equal(sansRegleAvec([[J, -700, `${V} ref ${MASQUE}`], [J, 700, `${A.replace(' | ¨', '')} ref ${MASQUE}`, 'annulee', 'annulation']]), '1');
  assert.equal(sansRegleAvec([rejet, annul], (b) => {
    const r = b.releves.find((/** @type {any} */ x) => x.compte === 'soc-b' && x.du.startsWith('2025-07')), autre = hex('releve-en-double');
    b.releves.push({ ...r, empreinte: autre }); b.lignes.push(...b.lignes.filter((/** @type {any} */ l) => l.releve === r.empreinte).map((/** @type {any} */ l) => ({ ...l, releve: autre })));
  }), '1');
});
test('51f : annulation lue dans deux relevés = deux vrais virements ne sont pas équilibrés', () => {
  assert.equal(sansRegleAvec([rejet, rejet, annul], (b) => {
    const autre = b.releves.find((/** @type {any} */ x) => x.compte === 'soc-b' && x.du.startsWith('2025-08')).empreinte, l = b.lignes.find((/** @type {any} */ x) => x.libelle === A);
    b.lignes.push({ ...l, releve: autre, rang: 60 }); b.etat.get(cle('classement-soc', 'cs')).lignes.push([`soc-b|${autre}|60`, 'soc-b', 'annulation', 'annulee']);
  }, undefined, 1), '2');
});
test('51f : empreinte masquée dans l’identifiant du jeu = la ligne annulée est quand même retrouvée', () => {
  assert.equal(sansRegleAvec([rejet, annul], (b) => { for (const x of b.etat.get(cle('classement-soc', 'cs')).lignes.slice(-2)) x[0] = x[0].replace(/.{12}\|(\d+)$/, `${MASQUE}|$1`); }), '0');
});
test('12 : verdicts d’avant la dernière banque = périmé', () => {
  const b = base(); b.etat.get('base-verdicts:2025').banque_maj = 'M0'; rouge(b, '12', /périmé/);
  const l = base(); l.etat.get('base-liens:2025').maj = 'M2'; rouge(l, '12', /périmé/);
});

// ---------- 13
test('13 : case perdue vue même si le total reste égal ; perdue puis retrouvée = pas une régression', () => {
  const b = base(); b.jeu('liasse-appli-soc', 'l3', b.liasseAppli(['A', 'C'])); rouge(b, '13', /SOC 2025 : 2 justes sur 3, 1 perdue\(s\)/);
  b.jeu('liasse-appli-soc', 'l4', b.liasseAppli(['A', 'B', 'C'])); assert.equal(mes(b)['13'].vert, true);
  const l = base(); l.jeu('liasse', 'a3', contenuLiasse(l.liasse(['2', '3']))); l.etat.set('base-liasse:2025', l.liasse(['2', '3'])); rouge(l, '13', /LMNP 2025 : 2 justes sur 3, 1 perdue\(s\)/);
});
test('13 : un seul jeu = rien à comparer ; liasse d’aujourd’hui pas historisée = périmé ; 0 juste reste affiché', () => {
  const b = base(); for (const k of [...b.etat.keys()]) if (/^fin:liasse-appli-soc:/.test(k) && b.etat.get(k).jeu === cle('liasse-appli-soc', 'l1')) b.etat.delete(k);
  rouge(b, '13', /SOC 2025 : .*rien à comparer/);
  const p = base(); p.etat.set('base-liasse:2025', p.liasse(['1', '2', '3'])); rouge(p, '13', /LMNP 2025 : .*périmé/);
  const z = base(); z.etat.set(cle('liasse-appli-soc', 'l1'), z.liasseAppli([])); z.etat.set(cle('liasse-appli-soc', 'l2'), z.liasseAppli([])); assert.match(mes(z)['13'].valeur, /SOC 2025 : 0 justes sur 3/);
});
test('13 : baisse admise seulement si elle est écrite avec un choix « pro »', () => {
  const b = base(); b.jeu('liasse-appli-soc', 'l3', { ...b.liasseAppli(['A']), version_code: 'v2' });
  const baisses = [{ cases: ['B'], choix: 'c1' }];
  assert.equal(mes(b, { baisses, decisions: [{ id: 'c1', verdict: 'pro' }] })['13'].vert, true);
  assert.equal(mes(b, { baisses, decisions: [{ id: 'c1', verdict: 'non' }] })['13'].vert, false);
});

// ---------- fraîcheur, illisible, masque
test('jeu dont une source n’est plus la bonne = périmé (11 et 13), même à deux niveaux', () => {
  const b = base(); b.jeu('classement-soc', 'neuf', b.etat.get(cle('classement-soc', 'cs')));
  rouge(b, '11', /SOC 2025 : .*périmé/); rouge(b, '13', /SOC 2025 : .*périmé/);
  // relecture (MOYEN) : jeux cités par « documents » du classement
  const d = base(); d.etat.get(cle('classement-soc', 'cs')).documents = { factures: cle('factures-soc', 'b'), autre: null }; d.jeu('factures-soc', 'b', {});
  assert.equal(mes(d)['12'].vert, true, mes(d)['12'].valeur); d.jeu('factures-soc', 'c', {});
  for (const id of ['11', '12', '13']) rouge(d, id, /SOC 2025 : .*périmé \(factures-soc/);
});
test('jeu absent ou de forme inconnue = absent ou illisible, jamais 0 ni vert', () => {
  const b = base(); for (const k of [...b.etat.keys()]) if (/^fin:classement-soc:/.test(k)) b.etat.delete(k); rouge(b, '12', /SOC 2025 : classement absent/);
  const i = base(); i.etat.set(cle('liasse-appli-soc', 'l2'), { cases: 'x' }); const m = rouge(i, '13', /SOC 2025 : .*illisible/); assert.equal(m.illisible, true);
  const t = base(); t.etat.set('base-banque:2025', { maj: 'M1', lignes: 'coupé' }); assert.equal(rouge(t, '12', /LMNP 2025 : .*illisible/).illisible, true);
  const j = base(); j.etat.delete(cle('journal-soc', 'js')); assert.equal(rouge(j, '11', /SOC 2025 : .*illisible/).illisible, true);
});
test('empreinte en partie masquée dans la copie : reconnue si une seule convient', () => {
  const b = base(), v = b.etat.get('base-banque:2025'), l = v.lignes[5], w = b.etat.get('base-verdicts:2025').verdicts.find((/** @type {any} */ x) => x.ligne === l.id);
  l.id = l.id.replace(/^(CA\|.{20}).{16}/, '$1••••'); if (w) w.ligne = l.id;
  assert.equal(mes(b)['12'].vert, true, mes(b)['12'].valeur);
});

// ---------- 14
const T = Date.parse('2026-12-23T01:50:00Z');
const G = () => /** @type {any} */ ({ robots: [{ fichier: 'jour.yml', etat: 'active', cree: '2026-01-01T00:00:00Z', crons: ['40 5 * * *'], passage: { quand: '2026-12-22T05:50:00Z', conclusion: 'success' } }], production: { deploye: 'ok', pages: [200, 200] }, restauration: { quand: '2026-12-23T01:45:00Z' } });
const S = { le: '2026-12-22T21:34:00Z', jusqu_au: '2027-01-05T06:00:00Z', raison: 'essai', robots: ['jour.yml'] };
test('14 : tout bon = verte ; chaque panne = rouge et nommée', () => {
  const v = (/** @type {any} */ g, s = {}, t = T) => metrique14(g, { maintenant: t, suspendus: s });
  assert.equal(v(G()).vert, true, v(G()).valeur);
  const cas = /** @type {[(g: any) => void, RegExp][]} */ ([
    [(g) => { g.robots[0].passage.conclusion = 'failure'; }, /jour en échec/], [(g) => { g.robots[0].passage.quand = '2026-12-20T05:50:00Z'; }, /jour pas passé/],
    [(g) => { g.robots[0].passage = null; }, /jour pas passé/], [(g) => { g.robots[0].etat = 'disabled_manually'; }, /jour arrêté/], [(g) => { g.robots[0].erreur = 'HTTP 502'; }, /jour non lu \(HTTP 502\)/],
    [(g) => { g.robots = []; }, /aucun robot/], [(g) => { g.production.deploye = 'echec'; }, /mise en ligne en échec/], [(g) => { g.production.deploye = 'inconnu'; }, /mise en ligne non lue/],
    [(g) => { g.production.pages = [200, 503]; }, /appli.*503/], [(g) => { g.production.pages = []; }, /appli/], [(g) => { g.restauration = null; }, /restauration jamais/], [(g) => { g.restauration.quand = '2026-12-15T01:45:00Z'; }, /restauration.*8 j/]]);
  for (const [f, motif] of cas) { const g = G(); f(g); const m = v(g); assert.equal(m.vert, false, String(motif)); assert.match(m.valeur, motif); }
});
test('14 : suspendu exprès = nommé, pas vert ; après la date de fin, règle ordinaire', () => {
  const g = G(); g.robots[0].etat = 'disabled_manually';
  const m = metrique14(g, { maintenant: T, suspendus: S }); assert.equal(m.vert, false); assert.match(m.valeur, /1 suspendu\(s\) exprès \(jour\)/); assert.doesNotMatch(m.valeur, /arrêté/);
  assert.match(metrique14(g, { maintenant: Date.parse('2027-01-06T10:00:00Z'), suspendus: S }).valeur, /jour arrêté/);
});
test('14 : robot de janvier jamais passé = pas encore attendu ; rouge après son horaire', () => {
  const g = G(); g.robots.push({ fichier: 'an.yml', etat: 'active', cree: '2026-12-01T00:00:00Z', crons: ['17 6 6,12,20 1 *'], passage: null });
  const m = metrique14(g, { maintenant: T, suspendus: {} }); assert.equal(m.vert, true, m.valeur); assert.match(m.valeur, /an pas encore attendu/);
  assert.match(metrique14(g, { maintenant: Date.parse('2027-01-07T00:00:00Z'), suspendus: {} }).valeur, /an pas passé/);
  assert.equal(new Date(/** @type {number} */ (dernierPrevu(['7 0-21/3 * * *'], Date.parse('2026-12-22T10:00:00Z')))).toISOString(), '2026-12-22T09:07:00.000Z');
  assert.equal(new Date(/** @type {number} */ (dernierPrevu(['31 2 * * 1'], T))).toISOString(), '2026-12-21T02:31:00.000Z');
  assert.equal(dernierPrevu(['n’importe quoi'], T), null);
  g.robots[1].crons = ['x']; assert.match(metrique14(g, { maintenant: T, suspendus: {} }).valeur, /an horaire illisible/);
});

// ---------- lectures GitHub et adresse
const rep = (/** @type {any} */ j, status = 200) => ({ ok: status < 400, status, json: async () => j });
test('GitHub : annulé écarté, main seulement, commit de documents remonté, restauration cherchée dans les étapes', async () => {
  /** @type {string[]} */ const vues = [];
  const f = /** @type {any} */ (async (/** @type {string} */ u) => {
    vues.push(u);
    if (u.includes('/actions/workflows?')) return rep({ workflows: [{ path: '.github/workflows/jour.yml', state: 'active', created_at: '2026-01-01T00:00:00Z' }, { path: '.github/workflows/sauvegarde.yml', state: 'active', created_at: '2026-01-01T00:00:00Z' }] });
    if (u.includes('/runs/7/jobs')) return rep({ jobs: [{ steps: [{ name: 'Restaurer la sauvegarde', conclusion: 'success' }, { name: 'Rejouer le juge', conclusion: 'skipped' }] }] });
    if (u.includes('/runs/6/jobs')) return rep({ jobs: [{ steps: [{ name: 'Restaurer la sauvegarde', conclusion: 'success' }, { name: 'Rejouer le juge', conclusion: 'success' }] }] });
    if (u.includes('/runs?')) return rep({ workflow_runs: [{ id: 8, conclusion: 'cancelled', created_at: '2026-12-22T09:00:00Z' }, { id: 7, conclusion: 'failure', created_at: '2026-12-22T01:00:00Z' }, { id: 6, conclusion: 'success', created_at: '2026-12-21T01:00:00Z' }] });
    if (u.includes('/commits?')) return rep([{ sha: 'a' }, { sha: 'b' }]);
    if (u.includes('/commits/a/')) return rep({ statuses: [{ context: 'Vercel – appli', state: 'success', description: 'Canceled by Ignored Build Step' }] });
    if (u.includes('/commits/b/')) return rep({ statuses: [{ context: 'Vercel – autre', state: 'success', description: 'fait' }, { context: 'Vercel – appli', state: 'failure', description: 'raté' }] });
    return rep({}, 404);
  });
  const o = { depot: 'p/d', jeton: 'x', fetch: f, robots: [{ fichier: 'jour.yml', crons: ['40 5 * * *'] }], projet: 'Vercel – appli', pause: 0, restauree: null };
  const g = await lireGithub(o);
  assert.deepEqual(g.robots[0].passage, { quand: '2026-12-22T01:00:00Z', conclusion: 'failure' });
  assert.equal(g.deploye, 'echec'); assert.deepEqual(g.restauration, { quand: '2026-12-21T01:00:00Z' });
  assert.ok(vues.filter((u) => u.includes('/runs?')).every((u) => u.includes('branch=main') && u.includes('status=completed')));
  assert.deepEqual((await lireGithub({ ...o, restauree: '2026-12-23T01:45:00Z' })).restauration, { quand: '2026-12-23T01:45:00Z' });
});
test('GitHub : tête de main sans état Vercel ou réponse de forme inattendue = non lue, sans exception (relecture, FAIBLE)', async () => {
  const o = (/** @type {any} */ commits) => ({ depot: 'p/d', jeton: 'x', robots: [], projet: 'v', pause: 0, restauree: null, fetch: /** @type {any} */ (async (/** @type {string} */ u) => rep(u.includes('/commits?') ? commits : u.includes('/commits/a/') ? { statuses: [] } : u.includes('/commits/') ? { statuses: [{ context: 'v', state: 'success', description: 'fait' }] } : {})) });
  assert.equal((await lireGithub(o([{ sha: 'a' }, { sha: 'b' }]))).deploye, 'inconnu');
  assert.equal((await lireGithub(o([{ sha: 'b' }, { sha: 'a' }]))).deploye, 'ok');
  assert.equal((await lireGithub(o({ message: 'x' }))).deploye, 'inconnu');
});
test('GitHub saturé : trois essais puis « non lu » avec le code, jamais une exception ni une vieille valeur', async () => {
  let n = 0; const f = /** @type {any} */ (async () => { n++; return rep({}, 502); });
  const g = await lireGithub({ depot: 'p/d', jeton: 'x', fetch: f, robots: [{ fichier: 'jour.yml', crons: ['40 5 * * *'] }], projet: 'v', pause: 0, restauree: null });
  assert.equal(g.robots[0].erreur, 'HTTP 502'); assert.equal(g.deploye, 'inconnu'); assert.equal(g.restauration, null); assert.ok(n >= 3 && n < 30);
  assert.deepEqual(await lireProduction('https://exemple.invalid', /** @type {any} */ (async () => { throw new Error('détail privé'); }), 0), [0, 0]);
  assert.deepEqual(await lireProduction('', f, 0), []);
});
test('horaires lus dans les fichiers des robots du dépôt', () => {
  const h = horairesDe(join(RACINE, '.github/workflows')); assert.deepEqual(h.find((x) => x.fichier === 'sauvegarde.yml')?.crons, ['41 1 * * *']);
  assert.ok(!h.some((x) => x.fichier === 'surveillance.yml')); assert.ok(h.length >= 10);
  assert.ok(h.every((x) => x.crons.every((c) => dernierPrevu([c], T) !== null)), 'chaque horaire du dépôt est compris');
});

// ---------- sortie publique et copie
test('sortie : schéma fermé, un texte inattendu ou un montant est refusé', () => {
  const ok = { le: '2026-12-23T01:50:00Z', metriques: Object.keys(NOMS).map((id) => ({ id, vert: false, valeur: 'SOC : 24 lignes' })) };
  assert.equal(sortieSure(ok), true);
  for (const mauvais of [{ ...ok, plus: 1 }, { ...ok, le: 'hier' }, { ...ok, metriques: ok.metriques.slice(1) }, { ...ok, metriques: ok.metriques.map((m) => ({ ...m, libelle: 'x' })) },
    { ...ok, metriques: ok.metriques.map((m) => ({ ...m, valeur: 'solde 1 234,56 €' })) }, { ...ok, metriques: ok.metriques.map((m) => ({ ...m, valeur: 'x | y' })) }, { ...ok, metriques: ok.metriques.map((m) => ({ ...m, valeur: 'a\nb' })) }, null, 'x']) assert.equal(sortieSure(/** @type {any} */ (mauvais)), false, JSON.stringify(mauvais)); // inventé
  for (const m of mesurer({ releves: base().releves, lignes: base().lignes, etat: indexer(base().etat), comptes: COMPTES, annees: [2025] })) assert.doesNotMatch(m.valeur, /FICTIVE|987654|€/);
});
test('copie du tableau : mesure datée, trop vieille à la relecture = rouge, absente ou abîmée = « non lue »', () => {
  const mesure = { le: '2026-12-22T01:50:00Z', metriques: Object.keys(NOMS).map((id) => ({ id, vert: true, valeur: 'bon' })) };
  const v = (/** @type {any} */ x) => metriquesNuit(x);
  assert.ok(v({ relu_le: '2026-12-23T01:00:00Z', mesure }).every((m) => m.vert && /mesuré le 22\/12\/2026/.test(m.valeur)));
  assert.ok(v({ relu_le: '2026-12-25T01:00:00Z', mesure }).every((m) => !m.vert && /plus de 2 jours/.test(m.valeur)));
  for (const x of [null, {}, { relu_le: '2026-12-23T01:00:00Z', mesure: { ...mesure, plus: 1 } }, { relu_le: 'x', mesure }]) assert.ok(v(x).every((m) => !m.vert && /non lue/.test(m.valeur)));
  assert.deepEqual(v(null).map((m) => m.id), ['10', '11', '12', '13', '14']);
  for (const m of metriques()) if (Number(m.id) >= 10 && Number(m.id) <= 14) assert.doesNotMatch(m.valeur, /^non mesuré$/);
});
test('copie : la dernière annotation du robot est relue ; accès refusé = null', async () => {
  const mesure = { le: '2026-12-22T01:50:00Z', metriques: Object.keys(NOMS).map((id) => ({ id, vert: true, valeur: 'bon' })) };
  const lire = async (/** @type {string} */ u) => {
    if (u.includes('/runs?')) return { workflow_runs: [{ id: 2 }, { id: 1 }] };
    if (u.includes('/runs/2/jobs')) return { jobs: [{ id: 22 }] };
    if (u.includes('/runs/1/jobs')) return { jobs: [{ id: 11 }] };
    if (u.includes('/check-runs/22/')) return [{ title: 'autre', message: 'x' }];
    return [{ title: 'tableau-nuit', message: JSON.stringify(mesure) }];
  };
  assert.deepEqual(await lireNuitGithub(lire), mesure);
  assert.equal(await lireNuitGithub(async () => { throw new Error('401'); }), null);
});

// ---------- robot et programme entier
test('robot : après le juge, toujours si non annulé, base locale, droits de lecture seulement', () => {
  const y = readFileSync(join(RACINE, '.github/workflows/sauvegarde.yml'), 'utf8'), i = y.indexOf('node scripts/tableau-nuit.mjs'), e = y.slice(y.lastIndexOf('- name:', i), i);
  assert.ok(i > y.indexOf('node scripts/juge-restaure.mjs') && i > y.lastIndexOf('upload-artifact', y.indexOf('id: compte')));
  assert.match(e, /if: \$\{\{ !cancelled\(\) \}\}/); assert.match(e, /PGHOST: localhost/); assert.match(e, /steps\.restauration\.outcome/); assert.match(e, /steps\.juge\.outcome/); assert.doesNotMatch(e, /continue-on-error/);
  assert.match(y, /permissions:\n(?: {2}.*\n)*? {2}actions: read/); assert.match(y, / {2}statuses: read/); assert.doesNotMatch(y, /(?:contents|actions|statuses): write/);
  const s = readFileSync(join(RACINE, 'scripts/tableau-nuit.mjs'), 'utf8'); assert.doesNotMatch(s, /\b(insert|update|delete|truncate|drop|alter)\b/i);
});

const tmp = mkdtempSync(join(tmpdir(), 'qg-tab-'));
let env = /** @type {any} */ ({ ...process.env }), arret = () => {};
if (!process.env.PGHOST) {
  const racine = '/usr/lib/postgresql', b = existsSync(racine) ? readdirSync(racine).sort().reverse().map((v) => join(racine, v, 'bin')).find((d) => existsSync(join(d, 'initdb'))) : '';
  assert.ok(b, 'Postgres introuvable : donner PGHOST ou installer postgresql');
  const d = join(tmp, 'd'), root = process.getuid && process.getuid() === 0;
  const idPg = (/** @type {string} */ o) => Number(execFileSync('id', [o, 'postgres'], { encoding: 'utf8' }));
  if (root) chownSync(tmp, idPg('-u'), idPg('-g'));
  const pg = (/** @type {string} */ bin, /** @type {string[]} */ a) => execFileSync(root ? 'runuser' : join(b, bin), root ? ['-u', 'postgres', '--', join(b, bin), ...a] : a, { stdio: 'ignore' });
  pg('initdb', ['-D', d, '-A', 'trust', '-U', 'qg']);
  pg('pg_ctl', ['-D', d, '-o', `-k ${tmp} -p 5497 -c listen_addresses=`, '-l', join(tmp, 'log'), '-w', 'start']);
  env = { ...env, PGHOST: tmp, PGPORT: '5497', PGUSER: 'qg' };
  arret = () => pg('pg_ctl', ['-D', d, '-m', 'immediate', 'stop']);
}
after(() => { try { arret(); } catch { /* déjà arrêtée */ } rmSync(tmp, { recursive: true, force: true }); });
const psql = (/** @type {string} */ db, /** @type {string} */ sql) => execFileSync('psql', ['-X', '-q', '-tA', '-v', 'ON_ERROR_STOP=1', '-d', db, '-f', '-'], { env, encoding: 'utf8', input: sql });

test('programme entier : base restaurée mesurée, résumé et annotation écrits ; base absente ou distante = code 1 sans rien de la base', () => {
  const resume = join(tmp, 'resume.md'), b = base();
  const lancer = (/** @type {any} */ e) => { writeFileSync(resume, ''); return spawnSync('node', ['scripts/tableau-nuit.mjs'], { cwd: RACINE, encoding: 'utf8', env: { ...env, GH_TOKEN: '', GITHUB_TOKEN: '', APPLI: '', GITHUB_STEP_SUMMARY: resume, RESTAURATION: 'success', JUGE: 'success', ...e } }); };
  const loin = lancer({ PGHOST: 'db.exemple.fr' }); assert.equal(loin.status, 1); assert.match(loin.stdout, /refusé, seule la base restaurée locale/);
  psql('postgres', 'drop database if exists qg_tab'); psql('postgres', 'create database qg_tab');
  const vide = lancer({ PGDATABASE: 'qg_tab' }); assert.equal(vide.status, 1); assert.match(readFileSync(resume, 'utf8'), /base restaurée illisible/);
  const q = (/** @type {any} */ x) => `$j$${JSON.stringify(x)}$j$`;
  psql('qg_tab', `create table qg_etat (cle text primary key, valeur jsonb); create table compta_releves as select * from jsonb_to_recordset(${q(b.releves)}) as x(empreinte text, version_lecteur text, compte text, banque text, du date, au date, ancien bigint, nouveau bigint, total_debit bigint, total_credit bigint, operations int);
    create table compta_lignes as select * from jsonb_to_recordset(${q(b.lignes)}) as x(releve text, version_lecteur text, compte text, rang int, date_op date, montant bigint, libelle text, page int);
    insert into qg_etat select x.cle, x.valeur from jsonb_to_recordset(${q([...b.etat].map(([cle_, valeur]) => ({ cle: cle_, valeur })))}) as x(cle text, valeur jsonb);`);
  const r = lancer({ PGDATABASE: 'qg_tab' }), t = readFileSync(resume, 'utf8');
  assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(t, /\| 10 \|/); assert.match(t, /\| 14 \|/);
  const m = /::notice title=tableau-nuit::(.*)/.exec(r.stdout); assert.ok(m); assert.equal(sortieSure(JSON.parse(m[1].replaceAll('%25', '%'))), true);
  assert.doesNotMatch(r.stdout + r.stderr + t, /FICTIVE|987654/);
  const rate = lancer({ PGDATABASE: 'qg_tab', RESTAURATION: 'failure', JUGE: 'skipped' }); assert.equal(rate.status, 0); assert.match(readFileSync(resume, 'utf8'), /non lues?, restauration ratée/);
});

test('l’année est toujours écrite (11, 12, 13), et le compteur gelé relit la vraie phrase de la mesure (lot A51d)', () => {
  const lus = (/** @type {number[]} */ annees) => { const m = mes(base(), { annees }); for (const id of ['11', '12', '13']) for (const p of m[id].valeur.split(' ; ')) assert.match(p, /^(LMNP|SOC) 20\d\d : /); return lireCompteurs({ mesure: { le: '2031-05-01T01:00:00Z', metriques: Object.values(m) } }).valeurs; };
  const un = lus([2025]), deux = lus([2025, 2026]);
  assert.deepEqual([...un.keys()], ['LMNP 2025', 'SOC 2025']); assert.deepEqual([...deux.keys()].sort(), ['LMNP 2025', 'LMNP 2026', 'SOC 2025', 'SOC 2026']);
  assert.equal(un.get('SOC 2025')['lignes reliées'], 23); assert.deepEqual(deux.get('SOC 2025'), un.get('SOC 2025'));
});
