// Audit 5 du 04/12/2026 (chaîne des documents). Familles d'écarts corrigées à la racine :
//  G3 une date vide valait « cette année » en silence : ligne À amortir « déjà compté » sans date entrée dans les achats de
//     l'année (2033-C fausse, sans erreur) ; ligne comptée (charge, recette Compté=Oui) sans date, sans erreur ;
//  M2 la société visée par une demande lue dans la signature (« Président FCI SASU » sous une demande pour Chelsy) ;
//  m1 demande à l'impératif (« Envoyez-moi », « Transmettez-moi ») non reconnue dans une réponse ;
//  M3 frais : 3 PDF au plus rangés par mail, le reste perdu en silence (mail pourtant noté fait).
// Sans réseau : Outlook et OneDrive simulés.
import test from 'node:test';
import assert from 'node:assert/strict';

const { calculerChiffres, liasseLMNP } = await import('../api/_lmnp.js');
const { horsTotaux, dateRegistre } = await import('../api/_lmnp_calculs.js');
const { SOCIETES, demandeDe } = await import('../api/_gestion.js');
const { rangerMailsLMNP } = await import('../api/_lmnp_mails.js');

// ---------- G3 : date vide ≠ cette année ----------
const AN = 2026;
const immobilisations = [{ 'Catégorie': 'Mobilier', 'Valeur brute début': 20000, 'Amortissements début': 6000 }];
const charge = (Date, Traitement, Remarque = '', plus = {}) => ({ Date, Bien: 'Arles', 'Catégorie': 'Équipement', Fournisseur: 'Boulanger', Objet: 'Lave-vaisselle', 'Montant TTC': 649, 'Déductible': 649, Traitement, Remarque, ...plus });
const calc = (charges, recettes = []) => calculerChiffres({ an: AN, recettes, reports: [], amortissements: [{ Bien: 'Arles', Composant: 'Mobilier', 'Montant 2026': 2000 }], charges });

test('G3 : À amortir « déjà compté » sans date : exclu de la 2033-C avec une erreur « date manquante » (preuve 4)', () => {
  const ch = calc([charge('', 'À amortir', 'déjà compté dans Amortissements')]);
  assert.equal(ch.acquisitions.length, 0);
  assert.ok(ch.erreurs.some((e) => /Charges ligne 2 : date manquante/.test(e)), ch.erreurs.join(' | '));
  const mob = liasseLMNP(ch, { immobilisations }).c.lignes.find((x) => x.nom === 'Mobilier');
  assert.equal(mob.augmentations, 0);
  assert.equal(mob.brutFin, mob.brutDebut);
  // témoin : daté d'une année passée, pas d'erreur, rien dans la 2033-C
  const t = calc([charge('2025-11-12', 'À amortir', 'déjà compté dans Amortissements')]);
  assert.deepEqual(t.erreurs, []);
  assert.equal(t.acquisitions.length, 0);
  // témoin : daté de l'année : augmentation de la 2033-C, dotation 0
  const a = calc([charge('2026-03-02', 'À amortir', 'déjà compté')]);
  assert.deepEqual(a.erreurs, []);
  assert.equal(a.acquisitions.length, 1);
  assert.equal(a.acquisitions[0].dotation, 0);
});

test('G3 : horsTotaux : date vide ou illisible d’un « déjà compté » = hors des totaux (jamais l’année en cours)', () => {
  assert.equal(horsTotaux('À amortir', 'déjà compté', '', AN), true);
  assert.equal(horsTotaux('À amortir', 'déjà compté', 'n’importe quoi', AN), true);
  assert.equal(horsTotaux('À amortir', 'déjà compté', '2026-05-01', AN), false);
  assert.equal(horsTotaux('À amortir', '', '', AN), false);
  assert.equal(horsTotaux('Charge', 'déjà compté', '', AN), false);
});

test('G3 : achat à amortir sans date : exclu de la 2033-C, erreur dite ; charge ou recette comptée sans date : erreur', () => {
  const ch = calc([charge('', 'À amortir'), charge('', 'Charge')], [{ Date: '', Bien: 'Arles', Source: 'Airbnb', Objet: 'Séjour', Montant: 300, 'Compté': 'Oui' }]);
  assert.equal(ch.acquisitions.length, 0);
  assert.ok(ch.erreurs.some((e) => /Charges ligne 2 : date manquante : achat exclu/.test(e)), ch.erreurs.join(' | '));
  assert.ok(ch.erreurs.some((e) => /Charges ligne 3 : date manquante/.test(e)), ch.erreurs.join(' | '));
  assert.ok(ch.erreurs.some((e) => /Recettes ligne 2 : date manquante/.test(e)), ch.erreurs.join(' | '));
  // lignes hors totaux sans date : rien à dire (Perso, Exclu, À venir, Manquant, recette Compté=Non)
  const h = calc(['Perso', 'Exclu', 'À venir', 'Manquant'].map((t) => charge('', t)), [{ Date: '', Bien: 'Arles', Source: 'Airbnb', Objet: 'Séjour', Montant: 300, 'Compté': 'Non' }]);
  assert.deepEqual(h.erreurs, []);
});

// Test de propriété : lignes générées (dates vides, illisibles, d'autres années, de l'année, nombre Excel) × traitements × remarques.
// Invariant : une ligne qui entre dans un total (charges ou achats de l'année) a une date de l'année, ou une erreur la cite ;
// une ligne sans date lisible n'est jamais un achat de l'année ; un « déjà compté » hors de l'année n'est jamais un achat.
test('G3 (propriété) : jamais une ligne sans date de l’année comptée en silence', () => {
  let graine = 20261204;
  const hasard = (n) => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine % n; };
  const DATES = ['', '', 'pas une date', '2025-11-12', '12/06/2025', '2026-03-15', '15/09/2026', '2026-07', '2027-01-02', 46346, 45000, '2026'];
  const TRAIT = ['Charge', 'À amortir', 'À amortir (5 ans)', 'Perso', 'Exclu', 'À venir', 'Manquant'];
  const REM = ['', 'déjà compté', 'Déjà comptée dans Amortissements', 'à vérifier'];
  for (let tour = 0; tour < 300; tour++) {
    const n = 1 + hasard(6);
    const lignes = Array.from({ length: n }, (_, k) => charge(DATES[hasard(DATES.length)], TRAIT[hasard(TRAIT.length)], REM[hasard(REM.length)], { Objet: `Objet ${k}` }));
    const ch = calc(lignes);
    lignes.forEach((l, i) => {
      const ou = `Charges ligne ${i + 2}`;
      const d = dateRegistre(l.Date);
      const deLAn = !!d && !d.vide && d.an === AN;
      const citee = ch.erreurs.some((e) => e.startsWith(ou + ' :'));
      const achat = ch.acquisitions.some((a) => a.objet === l.Objet);
      const t = String(l.Traitement);
      const dejaCompte = /d[ée]j[àa] compt/i.test(l.Remarque);
      const ctx = `tour ${tour} ${JSON.stringify(l)} erreurs=${JSON.stringify(ch.erreurs)}`;
      if (!d || d.vide) assert.equal(achat, false, 'achat sans date lisible : ' + ctx);
      if (dejaCompte && !deLAn) assert.equal(achat, false, '« déjà compté » hors de l’année compté : ' + ctx);
      if (achat && !deLAn) assert.ok(citee, 'achat hors de l’année sans erreur : ' + ctx);
      if (t === 'Charge' && !deLAn) assert.ok(citee, 'charge comptée sans date de l’année, sans erreur : ' + ctx);
      if (/^À amortir/.test(t) && !dejaCompte && !deLAn) assert.ok(citee, 'achat sans date de l’année, sans erreur : ' + ctx);
      if (/^À amortir/.test(t) && dejaCompte && (!d || d.vide)) assert.ok(citee, '« déjà compté » sans date, sans erreur : ' + ctx);
      if (['Perso', 'Exclu'].includes(t)) assert.equal(achat, false);
    });
    // la 2033-C n'augmente que des achats retenus
    const mob = liasseLMNP(ch, { immobilisations }).c.lignes.reduce((s, x) => s + (x.augmentations || 0), 0);
    assert.equal(mob, ch.acquisitions.reduce((s, a) => s + a.montant, 0));
  }
});

// ---------- M2 / m1 : demandes de documents ----------
const dg = (s, g, d) => SOCIETES[s].groupes.find((x) => x.id === g).docs.find((x) => x.id === d);
const fciBilan = dg('fci', 'comptes', 'bilan');
const chelsyBilan = dg('chelsy', 'comptes', 'bilan');
const caseAn = { periode: '2025', libelle: 'exercice 2025', etat: 'manque' };
const mail = (texte, titre = 'Bilan 2025') => ({ quand: '2026-04-10T09:00:00Z', personnes: 'Franck Chelli, Fideliance Comptable', titre, texte, lien: 'x' });
const SIG = '\nCordialement\nFranck Chelli\nPrésident FCI SASU\n06 20 26 14 15';

test('M2 : la signature « Président FCI SASU » ne fait pas d’une demande pour Chelsy une demande pour FCI', () => {
  const m = mail('Bonjour,\nPouvez-vous m’envoyer le bilan 2025 de Chelsy Invest ?' + SIG, 'Bilan 2025 Chelsy Invest');
  assert.equal(demandeDe(fciBilan, caseAn, [m], SOCIETES.fci.attendu), null);
  assert.ok(demandeDe(chelsyBilan, caseAn, [m], SOCIETES.chelsy.attendu), 'la demande vaut bien pour Chelsy');
  // société seulement dans la signature : rien
  assert.equal(demandeDe(fciBilan, caseAn, [mail('Bonjour,\nPouvez-vous m’envoyer le bilan 2025 ?' + SIG, 'Bilan')], SOCIETES.fci.attendu), null);
  // société dans le titre ou le texte écrit : demande
  assert.ok(demandeDe(fciBilan, caseAn, [mail('Bonjour,\nPouvez-vous m’envoyer le bilan 2025 ?' + SIG, 'Bilan 2025 FCI')], SOCIETES.fci.attendu));
  assert.ok(demandeDe(fciBilan, caseAn, [mail('Bonjour,\nPouvez-vous m’envoyer le bilan 2025 de FCI ?' + SIG)], SOCIETES.fci.attendu));
});

test('m1 : réponse dont la demande est à l’impératif : comptée', () => {
  for (const t of ['Envoyez-moi le bilan 2025 de FCI svp.', 'Transmettez-moi le bilan 2025 de FCI, je ne l’ai pas.', 'Adressez-nous le bilan 2025 de FCI.', 'Faites-moi parvenir le bilan 2025 de FCI.', 'Renvoyez le bilan 2025 de FCI, merci.', 'Envoie-moi le bilan 2025 de FCI.', 'Pouvez-vous m’envoyer le bilan 2025 de FCI ?'])
    assert.ok(demandeDe(fciBilan, caseAn, [mail(t + '\nFranck', 'RE: Bilan FCI')], SOCIETES.fci.attendu), t);
});

test('m1 : pas de faux positif (impératif cité, signature, simple accusé de réception)', () => {
  const faux = [
    'Merci, bien reçu.\n> Envoyez-moi le bilan 2025 de FCI svp.',
    'Merci, bien reçu le bilan 2025 de FCI.\nLe ven. 10 avr. 2026 à 09:00, Fideliance <x@f.fr> a écrit :\nTransmettez-moi le bilan 2025 de FCI.',
    'Bien reçu le bilan 2025 de FCI, merci.\nCordialement\nFranck\nEnvoyez vos factures à compta@fci.fr',
    'Bien reçu le bilan 2025 de FCI.\nDe : Fideliance\nAdressez-nous vos remarques.',
    'Bilan 2025 de FCI : l’adresse e-mail de Vanessa a changé.'
  ];
  for (const t of faux) assert.equal(demandeDe(fciBilan, caseAn, [mail(t, 'RE: Bilan FCI')], SOCIETES.fci.attendu), null, t);
});

// ---------- M3 : frais, plus de plafond silencieux ----------
function monde(pjs, { echoue = () => false } = {}) {
  const envoyes = [];
  const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
  const fetch = async (url, opts = {}) => {
    url = String(url); const meth = opts.method || 'GET';
    if (/\/rest\/v1\//.test(url)) return meth === 'GET' ? json([]) : new Response('', { status: 201 });
    if (/\/attachments\?\$select/.test(url)) return json({ value: pjs });
    const a = /\/attachments\/([^/]+)\/\$value/.exec(url);
    if (a) return echoue(decodeURIComponent(a[1])) ? new Response('', { status: 503 }) : new Response(Buffer.from('pdf'), { status: 200 });
    if (/\/\$value$/.test(url)) return new Response(Buffer.from('mail'), { status: 200 });
    if (/\/me\/drive\/root:/.test(url) && meth === 'GET') return json({}, 404);
    if (/:\/content/.test(url)) { envoyes.push(decodeURIComponent(url.split('root:/')[1].split(':/content')[0]).split('/').pop()); return json({ id: 'i', name: 'n', webUrl: 'w', parentReference: {} }); }
    return json({ value: [] });
  };
  return { envoyes, fetch };
}
const fa = (id, name, contentType = 'application/pdf') => ({ '@odata.type': '#microsoft.graph.fileAttachment', id, name, size: 40000, contentType, isInline: false });
const PJS = [...[1, 2, 3, 4, 5].map((i) => fa('pj' + i, `Invoice-000${i}.pdf`)), fa('pjx', 'detail-conso.csv', 'text/csv'), fa('sig', 'smime.p7s', 'application/pkcs7-signature')];
const ovh = { id: 'm1', internetMessageId: '<a@ovh>', subject: 'Votre facture OVHcloud FR123', from: { emailAddress: { address: 'noreply@ovh.com', name: 'OVHcloud' } }, receivedDateTime: '2026-12-01T10:00:00Z', hasAttachments: true, bodyPreview: 'Facture 120,00 € TTC' };
const passe = async (w, etat, t = Date.now()) => {
  const vrai = globalThis.fetch, vraiNow = Date.now, warn = console.warn;
  globalThis.fetch = /** @type {any} */ (w.fetch); Date.now = () => t; console.warn = () => {};
  try { return await rangerMailsLMNP('jeton', [ovh], etat, { debutTri: t }); } finally { globalThis.fetch = vrai; Date.now = vraiNow; console.warn = warn; }
};
const fait = (etat) => (etat.lmnpFaits || []).length === 1;

test('M3 : 5 factures PDF + CSV + S/MIME : les 5 PDF rangés, les autres pièces dites avec la raison, mail fait (preuve 5)', async () => {
  const w = monde(PJS), etat = {};
  const r = await passe(w, etat);
  assert.equal(w.envoyes.length, 5);
  assert.ok(w.envoyes.every((n) => /Invoice-000[1-5]/.test(n)));
  assert.deepEqual(r.ignores.map((x) => x.nom).sort(), ['detail-conso.csv', 'smime.p7s']);
  assert.ok(r.ignores.every((x) => x.pourquoi));
  assert.ok(fait(etat));
  assert.equal(etat.pjFaites, undefined, 'mail fini : aucune pièce retenue');
});

test('M3 : téléchargement en panne au milieu : mail pas fait, réessai sans doublon jusqu’au bout', async () => {
  let panne = true;
  const w = monde(PJS, { echoue: (id) => panne && id === 'pj4' }), etat = {};
  const r1 = await passe(w, etat);
  assert.equal(fait(etat), false);
  assert.equal(r1.echecs.length, 1);
  assert.equal(w.envoyes.length, 3);
  panne = false;
  await passe(w, etat);
  assert.ok(fait(etat));
  assert.equal(w.envoyes.length, 5);
  assert.equal(new Set(w.envoyes).size, 5, 'chaque PDF une seule fois');
});

test('M3 : temps de la fonction dépassé : pièces reportées (comptées), mail pas fait, rangées au passage suivant', async () => {
  const w = monde(PJS), etat = {};
  const t0 = Date.now();
  // la passe commence 41 s après le début du tri : plus de temps pour télécharger
  const vrai = globalThis.fetch, vraiNow = Date.now, warn = console.warn;
  globalThis.fetch = /** @type {any} */ (w.fetch); Date.now = () => t0 + 41000; console.warn = () => {};
  let r;
  try { r = await rangerMailsLMNP('jeton', [ovh], etat, { debutTri: t0 }); } finally { globalThis.fetch = vrai; Date.now = vraiNow; console.warn = warn; }
  assert.equal(r.reportes, 5);
  assert.equal(fait(etat), false);
  assert.equal(w.envoyes.length, 0);
  await passe(w, etat);
  assert.ok(fait(etat));
  assert.equal(w.envoyes.length, 5);
});
