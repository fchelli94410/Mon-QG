// D216 (Franck, 15/12/2026 : « il faut imaginer que quelqu'un se sert de l'application sans l'avoir créée et donc ne doit pas
// repasser par Claude ») : chaque point « à vérifier » de la trésorerie a un bouton d'action ou une règle automatique (test bloquant),
// un bouton « réglé » ne masque que des points de trésorerie, et les doublons se règlent seuls quand c'est sûr.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { cashflowLMNP, empreintePoint, TOUS } = await import('../api/_compta_cashflow.js');
const { pointsValides, EMPREINTE_POINT } = await import('../api/_compta_points.js');
const D = await import('../api/_doublons.js');
const L = await import('../api/_lmnp.js');
const G = await import('../api/_gestion.js');
await import('../public/compta-ui.js');
const UI = /** @type {any} */ (globalThis).ComptaUI;

const PRET = { banque: 'BANQUE-A', compte: 'BANQUE-A', numero: 'N1', libelle: /ECH PRET N1/, source: 'tableau lu' };
const R = (date, montant) => ({ date, montant, compte: true });
const Dt = (date, montant, libelle = 'ECH PRET N1') => ({ date, montant, libelle, compte: 'BANQUE-A' });
const AUJ = '2031-07-02';

// Tous les cas qui fabriquent un point : relevés pas pointés, prêt à vérifier (bloquant ou non), échéance absente, montant négatif,
// plusieurs débits, mois sans aucun loyer, mois sans loyer d'un bien, tableau du prêt absent, prêt mal décrit, ligne 294 mêlée.
function scenarios() {
  const loyers = (bien, mois) => ({ nom: bien, lignesRecettes: mois.map((m) => R(`2031-0${m}-10`, 1000)), lignesCharges: [] });
  return [
    cashflowLMNP({ an: 2031, aujourdhui: AUJ, biens: [loyers('A', [1, 2, 3, 4, 5, 6])], pointage: null, config: [{ nomCourt: 'A', prets: [PRET] }] }),
    cashflowLMNP({ an: 2031, aujourdhui: AUJ, biens: [loyers('A', [1, 2, 3]), loyers('B', [1, 2, 3, 5])], config: [{ nomCourt: 'A', prets: [{ ...PRET, aVerifier: 'à confirmer' }] }, { nomCourt: 'B', prets: [{ ...PRET, numero: 'N2', libelle: /ECH PRET N2/, aVerifier: 'lien', aVerifierBloquant: false }] }],
      pointage: { lignes: [Dt('2031-01-05', 100), Dt('2031-02-05', -100), Dt('2031-03-05', 100), Dt('2031-03-20', 100), Dt('2031-01-05', 50, 'ECH PRET N2')] } }),
    cashflowLMNP({ an: 2031, aujourdhui: AUJ, biens: [loyers('C', [1]), { nom: 'E', lignesRecettes: [], lignesCharges: [{ date: '2031-01-05', deductible: 10, montant: 10, ligne: 294, traitement: 'Charge', categorie: 'Intérêts', objet: 'intérêts et assurance' }] }],
      config: [{ nomCourt: 'D', prets: [{ banque: 'X' }] }, { nomCourt: 'E', prets: [PRET] }], pointage: { lignes: [] } }),
    cashflowLMNP({ an: 2030, aujourdhui: AUJ, close: true, biens: [loyers('A', [1])], config: [{ nomCourt: 'A', prets: [PRET] }], pointage: { lignes: [Dt('2030-01-05', 100), Dt('2030-01-06', 100)], releves: [{ compte: 'BANQUE-A', mois: '2030-01' }] } })
  ];
}

test('BLOQUANT : chaque point affiché de la trésorerie a un bouton d’action ou une règle automatique (jamais « demander à Claude »)', () => {
  let vus = 0;
  for (const r of scenarios()) for (const x of [...r.alertes, ...r.doutes]) {
    vus++;
    const ok = (Array.isArray(x.actions) && x.actions.length && x.actions.every((a) => a.libelle && (a.lien || a.action || a.regle))) || (typeof x.auto === 'string' && x.auto.length > 5);
    assert.ok(ok, `point sans bouton ni règle : « ${x.texte} »`);
    assert.doesNotMatch(JSON.stringify(x), /Claude/, 'aucun point ne renvoie vers Claude');
    for (const a of x.actions || []) if (a.regle) for (const e of a.regle.empreintes) assert.match(e, EMPREINTE_POINT, `empreinte refusée par la route : ${e}`);
  }
  assert.ok(vus >= 9, `au moins 9 sortes de points vus (${vus})`);
});

test('bouton « réglé » : le mois répondu n’est plus incomplet, les autres le restent', () => {
  const biens = [{ nom: 'A', lignesRecettes: [R('2031-01-10', 1000), R('2031-03-10', 1000)], lignesCharges: [] }, { nom: 'B', lignesRecettes: [R('2031-02-10', 1000)], lignesCharges: [] }];
  const base = { an: 2031, aujourdhui: '2031-04-02', biens, config: [{ nomCourt: 'A', prets: [PRET] }, { nomCourt: 'B', prets: [] }], pointage: { lignes: [Dt('2031-01-05', 100), Dt('2031-03-05', 100), Dt('2031-03-25', 100)] } };
  const avant = cashflowLMNP(base);
  assert.match(avant.manques.join(' | '), /A : loyers de février à vérifier/);
  assert.match(avant.manques.join(' | '), /échéances BANQUE-A de février non lues/);
  assert.match(avant.manques.join(' | '), /plusieurs débits BANQUE-A en mars/);
  const regles = [empreintePoint('A', 'sans_loyer', '2031-02'), empreintePoint('A', 'pret_sans_echeance N1', '2031-02'), empreintePoint('A', 'pret_plusieurs N1', '2031-03')].map((empreinte) => ({ empreinte, statut: 'regle' }));
  const apres = cashflowLMNP({ ...base, regles });
  assert.deepEqual(apres.manques.filter((t) => /^A :/.test(t)), []);
  assert.equal(apres.biens[0].complet, true);
  assert.equal(apres.biens[0].pret, avant.biens[0].pret, 'le montant ne change pas : seul l’état « incomplet » tombe');
  // un mois sans aucun loyer (tous biens) répondu « aucun appartement loué » : plus « à saisir », jamais repris par bien
  const vide = cashflowLMNP({ an: 2031, aujourdhui: '2031-04-02', biens: [{ nom: 'A', lignesRecettes: [R('2031-01-10', 1), R('2031-03-10', 1)], lignesCharges: [] }], config: [{ nomCourt: 'A', prets: [] }], pointage: { lignes: [] } });
  assert.match(vide.manques.join(), /Loyers de février à saisir/);
  const vide2 = cashflowLMNP({ an: 2031, aujourdhui: '2031-04-02', biens: [{ nom: 'A', lignesRecettes: [R('2031-01-10', 1), R('2031-03-10', 1)], lignesCharges: [] }], config: [{ nomCourt: 'A', prets: [] }], pointage: { lignes: [] }, regles: [{ empreinte: empreintePoint(TOUS, 'sans_loyer', '2031-02') }] });
  assert.deepEqual(vide2.manques, []);
});

test('route point-regle : seules les empreintes de trésorerie de l’année sont permises', () => {
  const e = empreintePoint('Saint-Maurice', 'sans_loyer', '2031-02');
  const ok = pointsValides({ ent: 'lmnp', an: 2031, empreintes: [e], sujet: 'Saint-Maurice : loyers de février', decision: 'pas loué' }, '2031-03-01');
  assert.ok('entrees' in ok); assert.equal(ok.entrees[0].empreinte, e); assert.equal(ok.entrees[0].date, '2031-03-01');
  assert.match(String(/** @type {any} */ (pointsValides({ ent: 'lmnp', an: 2031, empreintes: ['arles|facture edf|2031-02||'], sujet: 'xxx', decision: 'yyy' }, '2031-03-01')).erreur), /refusé/);
  assert.match(String(/** @type {any} */ (pointsValides({ ent: 'lmnp', an: 2030, empreintes: [e], sujet: 'xxx', decision: 'yyy' }, '2031-03-01')).erreur), /refusé/, 'autre année');
  assert.match(String(/** @type {any} */ (pointsValides({ ent: 'fci', an: 2031, empreintes: [e], sujet: 'xxx', decision: 'yyy' }, '2031-03-01')).erreur), /entité/);
  assert.match(String(/** @type {any} */ (pointsValides({ ent: 'lmnp', an: 2031, empreintes: Array(25).fill(e), sujet: 'xxx', decision: 'yyy' }, '2031-03-01')).erreur), /refusé/);
});

const fiche = (id, nom, extra = {}) => ({ id, nom, dossier: 'FCI/Frais', modifie: '2031-11-14T08:00:00Z', fournisseur: 'Uber', type_doc: 'x', montant_centimes: 1240, bien: 'fci:frais', confiance: 0.9, date_piece: '2031-11-14', erreur: null, ...extra });
const essai = (a, b, decisions = {}) => {
  const lus = new Map([['x', { fichiers: [{ id: 'U1', nom: a, dossier: 'FCI/Frais' }, { id: 'U2', nom: b, dossier: 'FCI/Frais' }] }]]);
  const l = D.retirerDoublons(lus, new Map([['U1', fiche('U1', a)], ['U2', fiche('U2', b, { modifie: '2031-11-15T08:00:00Z' })]]), decisions);
  return { l, restants: lus.get('x').fichiers.length };
};
test('doublon sûr réglé seul : même fournisseur, montant, jour et n° de facture = retiré ; sinon « doublon possible » avec l’autre papier nommé', () => {
  const s = essai('Uber facture 778899.pdf', 'Uber facture 778899 copie.pdf');
  assert.deepEqual([s.restants, s.l[0].statut, s.l[0].signe], [1, 'doublon', 'meme numero']);
  const p = essai('Uber reçu.pdf', 'Uber reçu (1).pdf');
  assert.deepEqual([p.restants, p.l[0].statut], [2, 'doublon possible']);
  assert.equal(p.l[0].doublon_de.id, 'U1', 'l’autre papier a son id (bouton « pas un doublon »)');
});
test('« pas un doublon » : la paire n’est plus rapprochée, dans un sens comme dans l’autre, et la question ne passe pas sur l’autre papier', () => {
  assert.equal(essai('Uber reçu.pdf', 'Uber reçu (1).pdf', { 'dbl|U2|U1': 'pasdoublon' }).l.length, 0);
  assert.equal(essai('Uber reçu.pdf', 'Uber reçu (1).pdf', { 'dbl|U1|U2': 'pasdoublon' }).l.length, 0);
  assert.equal(L.decisionValide('dbl|ABC2|ABC1', 'pasdoublon'), true);
  assert.equal(L.decisionValide('dbl|ABC2|ABC1', 'ignore'), false);
  assert.equal(G.decisionGestionValide('dbl|ABC2|ABC1', 'pasdoublon'), true);
});

test('écran : un point avec actions montre ses boutons (lien, bouton de la page, « réglé » en 2 clics) ; une règle automatique est dite', () => {
  const h = UI.puce({ texte: 'A : loyers de février à vérifier', actions: [{ libelle: 'Ouvrir le registre', lien: '/api/home?op=ouvrir-registre&an=2031' }, { libelle: 'Déposer', action: 'deposer' }, { libelle: 'Pas loué', regle: { empreintes: ['a|tresorerie|2031-02|sans_loyer|'], sujet: 's', decision: 'd' } }] });
  assert.match(h, /href="\/api\/home\?op=ouvrir-registre&amp;an=2031"/);
  assert.match(h, /data-action="deposer"/);
  assert.match(h, /data-pt="/);
  assert.match(UI.puce({ texte: 'x', auto: 'le robot du pointage lit les relevés' }), /Se règle seul : le robot du pointage/);
});

test('trésorerie : une extourne (charge à payer de l’an passé annulée) n’est pas de l’argent : hors trésorerie, hors familles', () => {
  const C = (date, v, objet, categorie = 'Honoraires') => ({ date, deductible: v, montant: v, ligne: 242, traitement: 'Charge', categorie, objet, fournisseur: 'Cabinet' });
  const r = cashflowLMNP({ an: 2031, aujourdhui: '2031-05-02', biens: [{ nom: 'A', lignesRecettes: [R('2031-01-10', 100000)], lignesCharges: [C('2031-01-01', -103200, 'Extourne FNP honoraires bilan 2030'), C('2031-04-10', 20640, 'Bilan 2030')] }], config: [{ nomCourt: 'A', prets: [] }], pointage: { lignes: [{ date: '2031-04-20', montant: 206.4, libelle: 'PRLV CABINET', compte: 'X', statut: 'justifié', justif: 'facture-bilan.pdf' }] } });
  assert.equal(r.biens[0].depenses, 20640);
  assert.deepEqual(r.biens[0].familles, [{ nom: 'Honoraires', montant: 20640 }]);
});

test('BLOQUANT trésorerie = argent passé sur un compte : aucune écriture purement comptable n’y entre', async () => {
  const { SANS_ARGENT } = await import('../api/_compta_cashflow.js');
  for (const t of ['Extourne FNP honoraires bilan', 'Charges à payer 2030', 'Facture non parvenue', 'Charges constatées d’avance', 'OD de régularisation', 'Dotation aux amortissements', 'PCA loyers'])
    assert.match(t, SANS_ARGENT, t);
  for (const t of ['Honoraires de gestion', 'Appel de fonds travaux', 'Avoir Amazon', 'Remboursement régularisation appel de fonds', 'Taxe foncière', 'Odeurs : désodorisant', 'Code porte'])
    assert.doesNotMatch(t, SANS_ARGENT, t);
});
