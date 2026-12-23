// S3 (années d'origine des déficits de FCI et leurs FEC), S6 (dossier greffe et confidentialité), S7 (TVA de FCI = balance ;
// Chelsy non assujettie). Config réelle (config/fci.json, config/chelsy.json) et cas limites ; sans réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as S from '../api/_societes_suivi.js';
import { balanceVersComptes, liasseSociete } from '../api/_liasse_is.js';
import { FCI, CHELSY } from '../api/_config.js';
import { testVraisSocietes } from './aide-reglages-prives.js';

const balance = (cfg, an = 2025) => balanceVersComptes(cfg.liasse.annees[String(an)].balance).comptes;
const solde445 = (cfg) => Math.round(cfg.liasse.annees['2025'].balance.filter((x) => x.num.startsWith('445')).reduce((s, x) => s + x.solde, 0) * 100);

test('S7 : TVA de FCI = balance (chaque compte 445 rangé dans un poste, total au centime)', () => {
  const t = S.tvaSociete(FCI, balance(FCI));
  assert.equal(t.assujettie, true);
  assert.deepEqual(t.points, []);
  assert.equal(t.egalBalance, true);
  assert.equal(t.totalBalance, solde445(FCI));
  assert.equal(t.totalPostes, t.totalBalance);
  const parPoste = Object.fromEntries(t.postes.map((p) => [p.id, p.comptes.map((c) => c.num)]));
  assert.deepEqual(parPoste.collectee, ['445712']);
  assert.deepEqual(parPoste.credit, ['445670'], 'le préfixe le plus long l’emporte (44567 avant 4456)');
  assert.deepEqual(parPoste.deductible, ['445660']);
  assert.equal(t.postes.reduce((n, p) => n + p.comptes.length, 0), FCI.liasse.annees['2025'].balance.filter((x) => x.num.startsWith('445')).length);
});

test('S7 : compte de TVA rangé nulle part = signalé (jamais un zéro caché)', () => {
  const c = { ...balance(FCI), 445200: { lib: 'TVA due intracommunautaire', debit: 0, credit: 1000 } };
  const cfg = { tva: { ...FCI.tva, postes: FCI.tva.postes.filter((p) => p.id !== 'autres') } };
  const t = S.tvaSociete(cfg, c);
  assert.equal(t.ok, false);
  assert.match(t.points[0].titre, /445200 non suivi/);
  assert.match(t.points.at(-1).titre, /TVA suivie ≠ balance/);
  assert.equal(S.tvaSociete(FCI, null).ok, false, 'balance non lue : pas de vert');
});

test('S7 : Chelsy non assujettie : aucun compte 445 ; un compte 445 mouvementé est signalé ; « à confirmer au SIE » toujours dit', () => {
  const t = S.tvaSociete(CHELSY, balance(CHELSY));
  assert.deepEqual([t.ok, t.assujettie, t.comptes.length], [true, false, 0]);
  assert.match(t.points[0].detail, /SIE/);
  const avec = S.tvaSociete(CHELSY, { ...balance(CHELSY), 445660: { lib: 'TVA déductible', debit: 2000, credit: 0 } });
  assert.equal(avec.ok, false);
  assert.match(avec.points[0].titre, /445660 mouvementé/);
});

testVraisSocietes('S3 : déficits de FCI : années d’origine relues dans les liasses 2020-2024 ; somme = 231 038 € ; écarts des liasses signalés', () => {
  const l = liasseSociete(FCI, 2025, null);
  const tous = { 2020: 'present', 2021: 'present', 2022: 'present', 2024: 'present', 2025: 'present' };
  const d = S.deficitsSuivi(FCI, tous);
  assert.equal(d.total, l.b.cases['360'] + l.b.cases['372'], 'origines = case 360 + case 372 de la liasse 2025');
  assert.equal(d.total, FCI.liasse.annees['2025'].fiscal.deficitsAvant - FCI.annee2025.fiscal.resultat);
  // somme des origines d'avant 2025 = 231 038 € exactement (2033-D 2024 case 870, 2033-B 2025 case 360)
  const avant = d.origines.filter((o) => o.an < 2025);
  assert.equal(avant.reduce((s, o) => s + o.montant, 0), 231038);
  assert.equal(FCI.deficits.totalAvant, 231038);
  assert.deepEqual(avant.map((o) => [o.an, o.montant]), [[2020, 17594], [2021, 22502], [2022, 93234], [2024, 97708]]);
  assert.deepEqual(d.annees, [2020, 2021, 2022, 2024, 2025]);
  assert.ok(d.origines.every((o) => o.source && /Bilan - FCI\.pdf p\. \d+|liasse Fideliance 2025/.test(o.source)), 'chaque origine cite son PDF et sa page');
  // reconstitution depuis les tableaux 2033-D (ordre d'ancienneté) = configuration
  assert.deepEqual(d.reconstitution.origines, avant.map((o) => ({ an: o.an, montant: o.montant })));
  assert.equal(d.reconstitution.total, 231038);
  // 08/12 (S3, Franck) : les deux écarts des liasses sont tranchés par écrit (deficits › tranches) : notés, plus rouges
  const titres = d.points.map((p) => p.titre), notes = d.notes.map((p) => p.titre);
  assert.ok(notes.some((t) => /Déficits 2021 : report du début \(60\s081 €\) ≠ fin 2020 \(82\s914 €\) : tranché/.test(t)), '22 833 € entre 2020 et 2021 : abandonné');
  assert.ok(notes.some((t) => /Déficit 2024 : 97\s708 € .* mais 53\s776 € .* : tranché/.test(t)), '2024 : on garde 97 708 €, repris par la liasse 2025');
  assert.ok(d.notes.filter((p) => /tranché/.test(p.titre)).every((p) => /Franck, 08\/12\/2026/.test(p.detail) && /liasse|Bilan/.test(p.detail)), 'chaque écart tranché dit la décision et sa source');
  assert.equal(d.notes.filter((p) => /arrondi/.test(p.detail)).length, 2, 'les deux arrondis de 1 € (2021, 2022) : à noter, une seule fois chacun');
  assert.ok(!d.points.some((p) => /arrondi/.test(p.detail)), 'un arrondi de 1 € n’est pas rouge');
  assert.equal(d.points.filter((p) => /^Déficits? 20\d\d/.test(p.titre)).length, 0, 'plus aucun écart rouge');
  // une décision écrite pour un autre montant ne masque rien (jamais un écart caché en silence)
  const autre = S.deficitsSuivi({ ...FCI, deficits: { ...FCI.deficits, tranches: FCI.deficits.tranches.map((t) => ({ ...t, montant: t.montant + 1 })) } }, tous);
  assert.equal(autre.points.filter((p) => /^Déficits? 20\d\d/.test(p.titre)).length, 2, 'montant différent : écart rouge');
  assert.equal(autre.points.filter((p) => /^Décision écrite/.test(p.titre)).length, 2, 'décision qui ne retombe sur rien : dite');
  const sansSource = S.deficitsSuivi({ ...FCI, deficits: { ...FCI.deficits, tranches: FCI.deficits.tranches.map((t) => ({ ...t, source: '' })) } }, tous);
  assert.equal(sansSource.points.filter((p) => /^Déficits? 20\d\d/.test(p.titre)).length, 2, 'décision sans source : écart rouge');
  // seulement un arrondi de 1 € : vert, l'arrondi est noté
  const arrondi = S.deficitsSuivi({ deficits: { totalAvant: 151, liasses: [{ an: 2020, debut: 0, cree: 100, fin: 100 }, { an: 2021, debut: 100, cree: 50, fin: 151 }],
    origines: [{ an: 2020, montant: 101 }, { an: 2021, montant: 50 }] } }, { 2020: 'present', 2021: 'present' });
  assert.deepEqual([arrondi.ok, arrondi.points.length, arrondi.notes.length], [true, 0, 1]);
  assert.ok(!titres.some((t) => /FEC/.test(t)), 'tous les FEC là : aucun FEC signalé');
  assert.equal(d.ok, true);
  assert.ok(FCI.deficits.origines.filter((o) => o.an < 2025).every((o) => /534399787FEC\d{4}1231\.txt$/.test(o.fecConnu)));
});

testVraisSocietes('S3 : FEC d’une année d’origine absent = signalé (jamais vert) ; OneDrive pas lu ≠ absent', () => {
  const manque = S.deficitsSuivi(FCI, { 2020: 'present', 2021: 'present', 2022: 'present', 2025: 'present' });
  const p = manque.points.find((x) => /FEC 2024 manquant/.test(x.titre));
  assert.ok(p, 'FEC 2024 absent signalé');
  assert.match(p.titre, /déficit de 97\s708 € né en 2024/);
  assert.match(p.detail, /534399787FEC20241231\.txt/);
  assert.ok(S.deficitsSuivi(FCI, {}).points.filter((x) => /FEC \d{4} manquant/.test(x.titre)).length === 5);
  assert.ok(S.deficitsSuivi(FCI, null).points.some((x) => /FEC 2020 non vérifié/.test(x.titre)), 'OneDrive pas lu ≠ absent');
  // toutes les années connues et leurs FEC là, sans liasses en écart : vert
  const cfg = { deficits: { origines: [{ an: 2019, montant: 1000 }, { an: 2025, montant: 500 }, { an: 2018, montant: 0 }] } };
  assert.deepEqual(S.deficitsSuivi(cfg, { 2019: 'present', 2025: 'present' }).points, []);
  assert.deepEqual(S.deficitsSuivi(cfg, { 2019: 'present', 2025: 'present' }).annees, [2019, 2025], 'déficit épuisé : FEC plus exigé');
  const inconnu = S.deficitsSuivi({ deficits: { origines: [{ an: null, montant: 300 }] } }, {});
  assert.match(inconnu.points[0].titre, /300 € de déficits sans année d'origine/);
  assert.equal(S.deficitsSuivi(CHELSY).sansDeficit, true);
});

test('S3 : reconstitution des origines : ordre d’ancienneté, plafond 1 M€ + 50 %, somme ≠ total signalée', () => {
  assert.equal(S.plafondImputation(800000), 800000);
  assert.equal(S.plafondImputation(3000000), 2000000, '1 M€ + 50 % de 2 M€');
  const liasses = [
    { an: 2018, debut: 0, cree: 100, fin: 100 }, { an: 2019, debut: 100, cree: 50, fin: 150 },
    { an: 2020, debut: 150, impute: 120, benefice: 120, fin: 30 }];
  const r = S.originesDepuisLiasses(liasses);
  assert.deepEqual(r.origines, [{ an: 2019, montant: 30 }], '2018 imputé en premier, puis 20 de 2019');
  assert.deepEqual(r.ecarts, []);
  const gros = S.originesDepuisLiasses([{ an: 2020, debut: 0, cree: 3000000, fin: 3000000 }, { an: 2021, debut: 3000000, impute: 2500000, benefice: 3000000, fin: 500000 }]);
  assert.match(gros.ecarts[0].titre, /au-delà du plafond/);
  const peu = S.originesDepuisLiasses([{ an: 2020, debut: 0, cree: 100, fin: 100 }, { an: 2021, debut: 100, impute: 10, benefice: 60, fin: 90 }]);
  assert.match(peu.ecarts[0].titre, /imputation incomplète/);
  // somme des origines ≠ total d'avant : signalé
  const faux = { deficits: { totalAvant: 200, liasses, origines: [{ an: 2019, montant: 30 }] } };
  assert.ok(S.deficitsSuivi(faux, { 2019: 'present' }).points.some((p) => /Somme des années d'origine \(30 €\) ≠ déficits reportables d'avant \(200 €\)/.test(p.titre)));
  const autre = { deficits: { liasses, origines: [{ an: 2019, montant: 31 }] } };
  assert.ok(S.deficitsSuivi(autre, { 2019: 'present' }).points.some((p) => /né en 2019 : 31 € en configuration, 30 € d'après les liasses/.test(p.titre)));
});

test('S3 : FEC des années d’origine lus en même temps ; celui déjà lu n’est pas relu ; panne = non lu', async () => {
  const cfg = { deficits: { origines: [{ an: 2019, montant: 1 }, { an: 2020, montant: 1 }, { an: 2021, montant: 1 }, { an: 2025, montant: 1 }, { an: null, montant: 5 }] } };
  const lus = [];
  const lire = async (an) => { lus.push(an); if (an === 2020) return null; if (an === 2021) throw new Error('503'); return { comptes: {} }; };
  const r = await S.fecDesDeficits(cfg, lire, { 2025: { comptes: {} } });
  assert.deepEqual(r, { 2019: 'present', 2020: 'absent', 2021: 'nonLu', 2025: 'present' });
  assert.deepEqual(lus.sort(), [2019, 2020, 2021]);
  assert.equal(S.etatFEC({ rejete: true }), 'refuse');
  await assert.rejects(S.fecDesDeficits(cfg, async () => { throw Object.assign(new Error('x'), { reconnect: true }); }), (e) => e.reconnect);
});

test('S6 : dossier greffe de FCI (SARL) : pièces, dates, micro-entreprise, confidentialité à décider', () => {
  const l = liasseSociete(FCI, 2025, null);
  const g = S.suiviSociete(FCI, 2026, { liasse: l, liasseAvant: l }).greffe;
  assert.deepEqual([g.obligatoire, g.categorie, g.categorieConfirmee], [true, 'micro', true]);
  // deux cas d'échéance, jamais un « 31/07 » fixe : dépôt valant approbation (L223-31) avant le 30/06, ou approbation puis dépôt
  assert.deepEqual(g.echeances, [
    { cas: 'Dépôt des comptes signés valant approbation (associé unique seul gérant, art. L223-31)', depotAvant: '2027-06-30' },
    { cas: 'Approbation par décision, puis dépôt', approbationAvant: '2027-06-30', depot: 'dans le mois qui suit l’approbation (2 mois en ligne)', depotAuPlusTard: '2027-07-30', depotAuPlusTardEnLigne: '2027-08-30' }]);
  assert.ok(!('depotAvant' in g));
  assert.deepEqual(g.pieces.map((p) => p.id), ['comptes', 'approbation', 'affectation']);
  // Kbis du 10/03/2026 : activité inscrite avec gestion de participations → totale exclue, affichée avec sa source ; Franck décide
  assert.equal(g.confidentialite.possible, 'compte de résultat seulement (à confirmer par Franck)');
  assert.match(g.confidentialite.detail, /Holding : acquisition et la gestion de participation/);
  assert.match(g.confidentialite.detail, /Kbis de FCI du 10\/03\/2026/);
  assert.match(g.confidentialite.detail, /confidentialité totale exclue \(art\. L232-25\)/);
  const sansKbis = S.dossierGreffe({ greffe: { ...FCI.greffe, confidentialite: { activiteTitres: null } } }, 2026, { bilan: 1, ca: 1 }, { bilan: 1, ca: 1 });
  assert.equal(sansKbis.confidentialite.possible, 'à trancher');
  assert.deepEqual(g.points.map((p) => p.titre), ['Confidentialité des comptes au greffe : à décider']);
  // un seul exercice connu (2025) : catégorie dite à confirmer
  const seul = S.suiviSociete(FCI, 2025, { liasse: l }).greffe;
  assert.deepEqual([seul.categorie, seul.categorieConfirmee], ['micro', false]);
  assert.match(seul.points[0].detail, /un seul exercice connu/);
  // option choisie : la déclaration de confidentialité rejoint le dossier
  const avec = S.dossierGreffe({ greffe: { ...FCI.greffe, confidentialite: { activiteTitres: false, choix: 'demandee' } } }, 2026, { bilan: 356139, ca: 42055 }, { bilan: 356139, ca: 42055 });
  assert.deepEqual([avec.ok, avec.confidentialite.possible], [true, 'totale']);
  assert.deepEqual(avec.pieces.map((p) => p.id), ['comptes', 'approbation', 'affectation', 'confidentialite']);
  const titres = S.dossierGreffe({ greffe: { ...FCI.greffe, confidentialite: { activiteTitres: true, groupe: false, choix: 'non' } } }, 2026, { bilan: 356139, ca: 42055 });
  assert.equal(titres.confidentialite.possible, 'compte de résultat');
  assert.equal(titres.pieces.length, 3, 'option refusée : pas de déclaration');
});

test('S6 : catégorie : pas plus d’un seuil dépassé sur trois ; effectif inconnu pris en compte', () => {
  const s = FCI.greffe.seuils;
  assert.equal(S.categorieEntreprise(s, { bilan: s.micro.bilan, ca: s.micro.ca, salaries: null }), 'micro', 'au seuil = pas dépassé');
  assert.equal(S.categorieEntreprise(s, { bilan: s.micro.bilan + 1, ca: 1, salaries: 0 }), 'micro', 'un seul seuil dépassé');
  assert.equal(S.categorieEntreprise(s, { bilan: s.micro.bilan + 1, ca: s.micro.ca + 1, salaries: 0 }), 'petite');
  assert.equal(S.categorieEntreprise(s, { bilan: s.micro.bilan + 1, ca: 1, salaries: null }), null, 'dépend de l’effectif inconnu');
  assert.equal(S.categorieEntreprise(s, { bilan: s.petite.bilan + 1, ca: s.petite.ca + 1, salaries: 0 }), 'autre');
  assert.equal(S.categorieEntreprise(s, { bilan: null, ca: 1, salaries: 0 }), null);
});

test('S6 : la catégorie ne change qu’après deux exercices consécutifs', () => {
  const s = FCI.greffe.seuils, micro = { bilan: 1, ca: 1, salaries: 0 }, petite = { bilan: s.micro.bilan + 1, ca: s.micro.ca + 1, salaries: 0 };
  assert.deepEqual(S.categorieRetenue(s, petite, petite).categorie, 'petite');
  const r = S.categorieRetenue(s, petite, micro);
  assert.deepEqual([r.categorie, r.confirmee], ['micro', false], 'un seul exercice au-dessus : micro gardée');
  assert.match(r.detail, /deux exercices consécutifs/);
  assert.deepEqual([S.categorieRetenue(s, micro).categorie, S.categorieRetenue(s, micro).confirmee], ['micro', false]);
});

test('S6 : Chelsy (société civile) : pas de dépôt au greffe, raison dite', () => {
  const g = S.dossierGreffe(CHELSY, 2026);
  assert.deepEqual([g.ok, g.obligatoire, g.pieces.length], [true, false, 0]);
  assert.match(g.raison, /sociétés civiles ne déposent pas/);
});

test('S3, S6, S7 : la route « Déclaration » des sociétés rend le suivi (vrai appel, sans OneDrive)', async () => {
  const { declarationSociete } = await import('../api/_liasse_is.js');
  const fci = await declarationSociete('fci', '2025', async () => null);
  assert.equal(fci.horsLigne, true);
  assert.deepEqual([fci.suivi.tva.egalBalance, fci.suivi.greffe.categorie], [true, 'micro']);
  assert.ok(fci.suivi.deficits.points.some((p) => /FEC 2025 non vérifié/.test(p.titre)), 'hors ligne : FEC des déficits « non vérifié », jamais « manquant »');
  const chelsy = await declarationSociete('chelsy', '2025', async () => null);
  assert.deepEqual([chelsy.suivi.tva.assujettie, chelsy.suivi.greffe.obligatoire], [false, false]);
});

test('S3 : FEC au nom officiel SIREN rangé hors d’un dossier « FCI » : trouvé ; fecTrouve ne télécharge rien', async () => {
  const CPT = await import('../api/_compta.js');
  const f0 = globalThis.fetch, w = console.warn; console.warn = () => {};
  const vus = [];
  const fec = ['JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise',
    'VT\tVentes\t1\t20240115\t411000\tClients\t\t\tF1\t20240115\tVente\t1200,00\t0,00\t\t\t20240115\t\t',
    'VT\tVentes\t1\t20240115\t706000\tPrestations\t\t\tF1\t20240115\tVente\t0,00\t1200,00\t\t\t20240115\t\t'].join('\n');
  globalThis.fetch = async (url) => {
    const u = decodeURIComponent(String(url)); vus.push(u);
    if (!u.startsWith('https://graph.microsoft.com')) throw new Error('réseau coupé (simulé)');
    if (u.includes('/search(q=')) return new Response(JSON.stringify({ value: [{ name: '534399787FEC20241231.txt', file: {}, parentReference: { path: '/drive/root:/Archives 2024/Comptable' }, webUrl: 'https://x/a', lastModifiedDateTime: new Date(Date.UTC(2026, 5, 1, 1, 2, 3)).toISOString() }] }), { status: 200 });
    return new Response(fec, { status: 200 });
  };
  try {
    assert.equal(await CPT.fecAnnee('t', 2024, { entite: 'FCI' }), null, 'sans siren : chemin sans « fci » = pas à FCI');
    const lu = await CPT.fecAnnee('t', 2024, { entite: 'FCI', siren: '534399787' });
    assert.equal(lu && lu.nom, '534399787FEC20241231.txt', 'avec le siren : le nom officiel suffit');
    assert.ok(vus.some((u) => u.includes("search(q='534399787FEC20241231')")), 'recherche par nom officiel');
    assert.equal(await CPT.fecAnnee('t', 2024, { entite: 'FCI', siren: '111111111' }), null, 'le SIREN d’une autre société ne suffit pas');
    vus.length = 0;
    assert.deepEqual(await CPT.fecTrouve('t', 2024, { entite: 'FCI', siren: '534399787' }), { trouve: true, nom: '534399787FEC20241231.txt' });
    assert.ok(vus.every((u) => u.includes('/search(q=')), 'présence vérifiée par recherche seule, aucun téléchargement');
    assert.equal(S.etatFEC({ trouve: true }), 'present');
  } finally { globalThis.fetch = f0; console.warn = w; }
});

test('S6 rejeu 2025 : dépôt au greffe lu (source), date et certificat « à vérifier », jamais déduits', () => {
  const g = S.dossierGreffe(FCI, 2025, { bilan: 356139, ca: 42055 }, null, '2026-12-08');
  assert.equal(g.depot.etat, 'indice');
  assert.equal(g.ok, false, 'indice seul : jamais vert');
  assert.ok(g.points.some((p) => p.titre === 'Dépôt au greffe des comptes 2025 : à vérifier' && /certificat de dépôt/.test(p.detail)));
  assert.match(g.depot.source, /infogreffe\.fr.*Chiffre d'affaires 2025 : 42 K€/);
  assert.deepEqual(g.depot.aVerifier, ['date du dépôt', 'certificat de dépôt du greffe']);
  assert.ok(!g.points.some((p) => /aucune preuve/.test(p.titre)));
  // sans preuve lue, après la date limite : point dit ; avant : rien
  const sans = { greffe: { ...FCI.greffe, depotsLus: {} } };
  assert.ok(S.dossierGreffe(sans, 2025, {}, null, '2026-12-08').points.some((p) => p.titre === 'Dépôt au greffe des comptes 2025 : aucune preuve lue'));
  assert.ok(!S.dossierGreffe(sans, 2025, {}, null, '2026-08-01').points.some((p) => /aucune preuve/.test(p.titre)));
  // preuve sans source = pas de preuve
  assert.equal(S.dossierGreffe({ greffe: { ...FCI.greffe, depotsLus: { 2025: { etat: 'depose' } } } }, 2025, {}, null, '2026-12-08').depot, null);
});
