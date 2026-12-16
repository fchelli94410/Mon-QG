// D370 (16/12/2026, ordre de Franck du 16/12 11 h 31, relance du coordinateur 14 h 53) : revue unique, un bouton par bien de la
// location meublée et par société tenue (lus en config, rien en dur), plus « Perso » et « Je ne sais pas », info utile sous chaque
// ligne. Valeurs fictives (aucune donnée de Franck).
import test from 'node:test';
import assert from 'node:assert/strict';
await import('../public/compta-ui.js');
await import('../public/compta-revue.js');
await import('../public/compta-papiers.js');
const ui = globalThis.ComptaUI, V = globalThis.ComptaVues;
const texte = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const dec = (h) => [...h.matchAll(/data-rev-valeur="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'"));
const CHOIX = { biens: [{ id: 'b1', nom: 'Bien Un' }, { id: 'b2', nom: 'Bien Deux' }], societes: [{ id: 'soca', nom: 'Socia' }, { id: 'socb', nom: 'Socib' }] };
const LMNP = { id: 'lmnp', nom: 'Location meublée', choix: CHOIX }, SOCA = { id: 'soca', nom: 'Socia', choix: CHOIX };
const DL = { annee: 2031, banque: { aJustifierListe: [{ cle: 'Banque A|2031-01-08|15,88', date: '2031-01-08', montant: 15.88, libelle: 'Cb Magasin 08/01', compte: 'Banque A', raison: 'aucune facture trouvée' }],
  entrees: { questions: [{ cle: 'banque|Banque A|2031-02-03|120.00|c', compte: 'Banque A', date: '2031-02-03', montant: 120, libelle: 'Vir Plateforme X / REF1', question: 'Entrée de 120,00 € : versement pas rapproché.', piece: 'relevé de versement de 02/2031' }] } } };
const DS = { annee: 2031, banque: { aJustifier: [{ cle: 'banque|512001|2031-01-05|46.14', compte: '512001', date: '2031-01-05', montant: 46.14, libelle: 'Prlv Assureur / I1', sens: 'debit' }],
  entrees: { questions: [{ cle: 'banque|512001|2031-05-07|300.00|c', compte: '512001', date: '2031-05-07', montant: 300, libelle: 'Vir Tiers / R1' }] } } };
// un groupe de la revue (bloc .rev-g) dont le titre commence par « Payé à » ou « Reçu de »
const bloc = (h, debut) => h.split('<div class="mt rev-g"').find((x) => x.includes(`>${debut} :`)) || '';
const revue = (ent, d) => V.revue(ent, d, ui, V.papiersListes(ent, d).depenses.liste);

test('D370 : location meublée, dépense : un bouton par bien et par société, valeurs acceptées par le serveur', () => {
  const h = revue(LMNP, DL), v = dec(h);
  for (const t of ['Bien Un', 'Bien Deux', 'Socia', 'Socib', 'Perso', 'Je ne sais pas']) assert.match(texte(h), new RegExp(t));
  assert.ok(v.includes('lmnp Bien Un') && v.includes('lmnp Bien Deux'));
  assert.ok(v.includes('soca') && v.includes('socb'), 'identifiant seul : l\'objet de la note de frais reste celui du fournisseur (relecture)');
  // même contrôle que api/_lmnp_decisions.js › deciderPointage (perso | lmnp… | <société>: …)
  const re = /^(perso|lmnp.{0,40}|(?:soca|socb)(?:: ?[^|]{1,80})?)$/i;
  const debit = dec(bloc(h, 'Payé à'));
  assert.ok(debit.length === 4 && debit.every((x) => re.test(x)), debit.join(' / '));
});

test('D370 (relecture GRAVE) : location meublée, entrée : PAS de bouton par bien (une recette ne sort jamais sans registre) ; sociétés, « Perso », remboursement, « Je ne sais pas »', () => {
  const h = revue(LMNP, DL), b = bloc(h, 'Reçu de');
  const v = dec(b);
  assert.ok(!v.some((x) => /Bien Un|Bien Deux/.test(x)) && v.some((x) => /Socia/.test(x)));
  assert.ok(v.every((x) => x.length >= 3 && x.length <= 160 && !/[|\n]/.test(x)), 'api/_lmnp_entrees.js › deciderEntreeLMNP');
  assert.match(b, /data-rev-dec="eperso"/); assert.match(b, /data-rev-dec="erembourse"/); assert.match(b, /data-rev-nsp="1"/);
});

test('D370 : société : boutons pour les biens et les AUTRES sociétés (jamais elle-même) sur les dépenses seulement, valeurs 3 à 160 caractères', () => {
  const h = revue(SOCA, DS), v = dec(h);
  assert.equal(dec(bloc(h, 'Reçu de')).length, 0, 'entrée d\'une société : rien de nouveau (se dit en clair)');
  assert.ok(v.some((x) => /Bien Un/.test(x)) && v.some((x) => /Socib/.test(x)));
  assert.ok(!v.some((x) => /^soca\b|^Socia :/.test(x)), 'pas de bouton vers la société elle-même');
  assert.ok(v.every((x) => x.trim().length >= 3 && x.length <= 160), 'api/_gestion.js › decisionGestionValide');
  assert.match(h, /data-rev-dec="sansfacture"/);
});

test('D370 : rien en dur : sans choix lus en config, aucun bouton par bien ni par société (les anciens restent)', () => {
  const h = revue({ id: 'lmnp' }, DL);
  assert.equal(dec(h).length, 0); assert.match(h, /data-rev-dec="perso"/);
});

test('D370 : info utile sous chaque ligne : pourquoi elle est là et la pièce attendue, lues dans l\'état', () => {
  const t = texte(revue(LMNP, DL));
  assert.match(t, /aucune facture trouvée/);
  assert.match(t, /versement pas rapproché/);
  assert.match(t, /pièce attendue : relevé de versement de 02\/2031/);
});

test('D370 (relecture) : groupe venant de deux comptes = pas de bouton par bien ; nom de bien trop long = pas de bouton, jamais coupé', () => {
  const D = { annee: 2031, banque: { aJustifierListe: [
    { cle: 'Banque A|2031-01-08|15,88', date: '2031-01-08', montant: 15.88, libelle: 'Prlv Energie / A', compte: 'Banque A' },
    { cle: 'Banque B|2031-01-09|20,00', date: '2031-01-09', montant: 20, libelle: 'Prlv Energie / B', compte: 'Banque B' }] } };
  const v = dec(revue(LMNP, D));
  assert.ok(!v.some((x) => /^lmnp /.test(x)) && v.includes('soca'));
  const long = { ...LMNP, choix: { biens: [{ id: 'z', nom: 'Z'.repeat(41) }], societes: [] } };
  assert.equal(dec(revue(long, DL)).length, 0);
});

test('D370 : liste des choix lue en config (biens de type « bien », sociétés tenues)', async () => {
  const { choixRevue } = await import('../api/_compta_etat.js');
  const c = choixRevue({ biens: [{ id: 'x', nom: 'X long', nomCourt: 'X', type: 'bien' }, { id: 'f', nom: 'Impôts', type: 'commun' }] }, [{ id: 's', nom: 'S SAS', court: 'S' }]);
  assert.deepEqual(c, { biens: [{ id: 'x', nom: 'X' }], societes: [{ id: 's', nom: 'S' }] });
});
