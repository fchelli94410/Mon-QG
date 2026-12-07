// V7 (07/12/2026) : LA liste des documents attendus par site est la même source pour l'onglet « Ce qu'on va chercher », le
// contrôle quotidien et les fiches de passage du robot de séance. Un site ajouté, retiré ou modifié change les trois à la fois.
// Sécurité : aucun mot de passe ni code ; Impôts gardés mais jamais visités ; banques en lecture seule ; jamais de connexion via
// Google, Apple, Facebook, Microsoft ou FranceConnect. Jamais de faux vert. Données FAUSSES uniquement, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { ajouterSite, noterPassage, rattacherCase, listeAttendue, traiterSites, casesDeCollecte, CLE_LISTE } from '../api/_sites.js';
import { fichePassage, fichesDePassage, accesRobot, resumeAttendus, attendusDuJour, REGLES } from '../api/_fiche_passage.js';
import { controleQuotidien, texteResume, TEMOIN } from '../api/_controle_quotidien.js';

const LE = '2026-12-06T10:00:00.000Z', AUJ = '2026-12-06', T = Date.parse('2026-12-06T05:10:00Z');
const FICHE = { site: 'Fournisseur Faux', connexion: 'https://faux.invalid/connexion', identifiant: 'faux.client@exemple.invalid', mode: 'mot de passe seul', module: 'fci', paiement: 'carte fausse' };
const SECRET = /pass(word)?\b|mot.?de.?passe"|mdp|pwd|otp|\bpin\b/i;
const CASES = [
  { cle: 'fci|banque|releve', nom: 'Relevé faux', frequence: 'mensuel', attendus: 12, module: 'fci', moduleNom: 'FCI › Banque', collecte: 'toi', ou: '' },
  { cle: 'fci|frais|facture', nom: 'Facture fausse', frequence: 'mensuel', attendus: 12, module: 'fci', moduleNom: 'FCI › Frais', collecte: 'mail', ou: '' },
  { cle: 'fci|comptes|liasse', nom: 'Liasse fausse', frequence: 'annuel', attendus: 1, module: 'fci', moduleNom: 'FCI › Comptes', collecte: 'toi', ou: '' }
];
const casesLues = (etats) => ({ gestion: { fci: { groupes: Object.entries(etats).map(([g, cases]) => ({ id: g.split('|')[1], docs: [{ id: g.split('|')[2], cases }] })) } } });
const ok = (n) => [...Array(n)].map(() => ({ etat: 'ok' }));
const unSite = (fiche = FICHE, cles = []) => {
  let l = /** @type {any} */ (ajouterSite([], fiche, LE)).liste;
  for (const c of cles) l = /** @type {any} */ (rattacherCase(l, l[0].id, c, LE, { cles: new Set(CASES.map((x) => x.cle)) })).liste;
  return l;
};
const verifie = (l) => /** @type {any} */ (noterPassage(l, l[0].id, { identifiant: l[0].identifiant, mode: l[0].mode }, LE)).liste;
const fiches = (l, etats = {}) => fichesDePassage(listeAttendue({ liste: l, an: 2026, auj: AUJ, etats, cases: CASES }), l);

test('V7 fiche : seuls les documents manquants, non vérifiés ou non lus sont à chercher, avec période, module et passage', () => {
  const l = unSite(FICHE, CASES.map((c) => c.cle));
  const etats = casesLues({ 'fci|banque|releve': [...ok(10), { etat: 'manque' }, { etat: 'a_venir' }], 'fci|frais|facture': [...ok(11), { etat: 'a_verifier' }] }); // liasse : non lue
  const o = listeAttendue({ liste: l, an: 2026, auj: AUJ, etats, cases: CASES, prochains: { 'fci|banque|releve': { date: '2026-12-08', periode: '2026-11' } } });
  const f = fichePassage(o.sites[0], l[0], 2026);
  assert.deepEqual(f.aChercher.map((d) => [d.type, d.pourquoi, d.periode, d.module, d.passage]), [
    ['Relevé faux', 'manquant', '2026-11', 'fci', '2026-12-08'],
    ['Facture fausse', 'non vérifié (jamais compté trouvé)', 'mensuel 2026', 'fci', null],
    ['Liasse fausse', 'non lu (contrôle impossible)', 'annuel 2026', 'fci', null]
  ]);
  assert.equal(f.mode, 'mot de passe seul');
  assert.equal(f.connexion, FICHE.connexion);
});

test('V7 fiche : aucun mot de passe ni code, même si une valeur piégée est déjà dans la liste', () => {
  const l = unSite();
  const piege = [{ ...l[0], mode: 'mdp : Abc123!', identifiant: 'code 482913' }];
  const f = fiches(piege).fiches[0];
  assert.equal(f.mode, '[masqué : secret]');
  assert.equal(f.identifiant, '[masqué : secret]');
  const json = JSON.stringify(fiches(l));
  assert.doesNotMatch(json, /"(motDePasse|password|mdp|pwd|code|pin|otp)"\s*:/i, 'aucune clé de secret');
  assert.ok(!SECRET.test(Object.keys(f).join(' ')));
  assert.ok(REGLES.some((r) => /Aucun mot de passe ni code/.test(r)));
});

test('V7 fiche : Impôts gardés mais jamais visités par le robot (à faire par Franck, aucune adresse)', () => {
  for (const fiche of [{ ...FICHE, site: 'Impôts particulier', connexion: 'https://www.impots.gouv.fr/accueil', mode: 'Jamais par le robot (SEC3)', module: 'perso' }, { ...FICHE, site: 'Espace pro', connexion: 'https://cfspro.impots.gouv.fr/' }]) {
    const p = fiches(unSite(fiche));
    assert.equal(p.fiches.length, 1, 'la ligne reste');
    const f = p.fiches[0];
    assert.equal(f.acces, 'franck'); assert.equal(f.aFaireParFranck, true); assert.equal(f.connexion, null);
    assert.ok(f.raisons.some((r) => /impôts : le robot ne s’y connecte jamais/.test(r)));
  }
});

test('V7 fiche : banque en lecture seule stricte', () => {
  const f = fiches(unSite({ ...FICHE, site: 'Crédit Agricole Faux', mode: 'Validation tel' })).fiches[0];
  assert.equal(f.banque, true); assert.equal(f.lectureSeule, true);
  assert.match(f.lecture, /banque : lecture seule stricte, jamais « Valider »/);
  const parCase = accesRobot({ site: 'Néo Fausse', connexion: 'https://x.invalid/' }, [{ cle: 'fci|banque|releve' }]);
  assert.equal(parCase.banque, true, 'une case du groupe Banque suffit');
  assert.equal(fiches(unSite()).fiches[0].lectureSeule, true, 'ailleurs aussi : lecture seule');
});

test('V7 fiche : connexion via Google, Apple, Facebook, Microsoft ou FranceConnect = à faire par Franck, et la fiche le dit', () => {
  for (const mode of ['Compte Google', 'Sign in with Apple', 'Facebook', 'Code Microsoft', 'FranceConnect']) {
    const p = fiches(unSite({ ...FICHE, mode }));
    const f = p.fiches[0];
    assert.equal(f.aFaireParFranck, true, mode); assert.equal(f.connexion, null, mode);
    assert.ok(f.raisons.some((r) => /^connexion via .+ : jamais par le robot$/.test(r)), mode);
  }
  assert.ok(REGLES.some((r) => /Jamais de connexion via Google, Apple, Facebook, Microsoft ou FranceConnect/.test(r)));
  assert.equal(fiches(unSite()).fiches[0].acces, 'robot');
});

test('V7 fiche : site « non vérifié » jamais vert, même avec tous ses documents trouvés', () => {
  const l = unSite(FICHE, ['fci|comptes|liasse']);
  const etats = casesLues({ 'fci|comptes|liasse': ok(1) });
  const f = fiches(l, etats).fiches[0];
  assert.equal(f.statut, 'non vérifié'); assert.equal(f.vert, false); assert.match(f.avertissement, /jamais compté vert/);
  assert.equal(fiches(verifie(l), etats).fiches[0].vert, true, 'vérifié et tout trouvé : vert');
  assert.equal(fiches(verifie(l), {}).fiches[0].vert, false, 'vérifié mais non lu : jamais vert');
});

test('V7 contrôle quotidien : liste non verte, non lue ou en panne = jamais « 100 % », signal visible', async () => {
  const m = new Map(), b = { lire: async (k) => m.get(k) ?? null, ecrire: async (k, v) => { m.set(k, v); } };
  const tout = { lignes: 1, verifiees: 1, nonVerifiables: [], ecarts: [] };
  assert.match(texteResume(tout), /100 % vérifié/);
  const l = unSite(FICHE, ['fci|comptes|liasse']);
  const r = resumeAttendus(listeAttendue({ liste: l, an: 2026, auj: AUJ, etats: casesLues({ 'fci|comptes|liasse': ok(1) }), cases: CASES.slice(2) }));
  assert.equal(r.vert, false, 'site non vérifié');
  assert.doesNotMatch(texteResume({ ...tout, attendus: r }), /100 %/);
  const panne = await controleQuotidien({ ...b, sources: async () => JSON.parse(JSON.stringify(TEMOIN)), attendus: async () => { throw new Error('OneDrive en panne'); }, maintenant: T });
  assert.match(panne.rapport.attendus.texte, /contrôle impossible \(OneDrive en panne\)/);
  assert.ok(panne.signaux.some((s) => s.decl === 'documents attendus' && /contrôle impossible/.test(s.message)));
  const lent = await controleQuotidien({ ...b, sources: async () => JSON.parse(JSON.stringify(TEMOIN)), attendus: () => new Promise(() => {}), delaiMs: 30, maintenant: T });
  assert.match(lent.rapport.attendus.texte, /délai/);
});

/** Faux serveur : qg_etat en mémoire ; onglet, fiches et contrôle quotidien lisent tous LA liste. */
function serveur({ robot = false, guard = true } = {}) {
  const etat = new Map();
  const etats = async () => ({ gestion: {}, lmnp: null, erreurs: ['OneDrive non joignable : trouvés non contrôlés'] });
  const d = { guard: () => guard, send: (res, status, body) => { res.status = status; res.body = body; return res; }, vientDeGithub: async () => robot,
    lire: async (k) => (etat.has(k) ? { ...etat.get(k), _maj: 'x' } : {}), ecrire: async (k, v) => { etat.set(k, JSON.parse(JSON.stringify(v))); }, etats, aujourdhui: () => AUJ, maintenant: () => LE };
  const appel = async (methode, url, body) => { const res = {}; await traiterSites({ method: methode, url, body }, res, d); return res; };
  const trois = async () => {
    const onglet = (await appel('GET', '/api/home?op=sites&vue=chercher&an=2026')).body;
    const passage = (await appel('GET', '/api/home?op=sites&vue=passage&an=2026')).body;
    const m = new Map();
    const { rapport } = await controleQuotidien({ lire: async (k) => m.get(k) ?? null, ecrire: async (k, v) => { m.set(k, v); }, sources: async () => JSON.parse(JSON.stringify(TEMOIN)), attendus: (o) => attendusDuJour({ lire: d.lire, auj: o.date, etats }), maintenant: T });
    return { onglet: onglet.parSite.map((s) => s.site), fiches: passage.fiches.map((f) => f.site), controle: rapport.attendus.sites.map((s) => s.site), sansSite: [onglet.sansSite.length, passage.sansSite.length, rapport.attendus.total.casesSansSite], passage, rapport };
  };
  return { etat, appel, trois };
}
const memes = (x, attendu) => { assert.deepEqual(x.onglet, attendu); assert.deepEqual(x.fiches, attendu); assert.deepEqual(x.controle, attendu); assert.equal(new Set(x.sansSite).size, 1, `sans site : ${x.sansSite}`); };

test('V7 un site ajouté apparaît à la fois dans l’onglet, les fiches de passage et le contrôle quotidien', async () => {
  const s = serveur();
  await s.appel('POST', '/api/home?op=sites', { action: 'ajouter', fiche: FICHE });
  const avant = await s.trois();
  await s.appel('POST', '/api/home?op=sites', { action: 'ajouter', fiche: { ...FICHE, site: 'Second Faux' } });
  const id = s.etat.get(CLE_LISTE).sites[1].id, cle = casesDeCollecte(2026)[0].cle;
  await s.appel('POST', '/api/home?op=sites', { action: 'rattacher', id, cle });
  const apres = await s.trois();
  memes(apres, ['Fournisseur Faux', 'Second Faux']);
  assert.equal(apres.sansSite[0], avant.sansSite[0] - 1, 'la case rattachée quitte « sans site » dans les trois');
  assert.ok(apres.passage.fiches[1].aChercher.some((d) => d.cle === cle));
  assert.equal(apres.rapport.attendus.vert, false, 'site « non vérifié » et trouvés non lus : jamais vert');
});

test('V7 un site retiré (« compte clos ») quitte les trois à la fois, ses cases repassent « sans site »', async () => {
  const s = serveur();
  await s.appel('POST', '/api/home?op=sites', { action: 'ajouter', fiche: FICHE });
  await s.appel('POST', '/api/home?op=sites', { action: 'ajouter', fiche: { ...FICHE, site: 'Second Faux' } });
  const id = s.etat.get(CLE_LISTE).sites[1].id;
  await s.appel('POST', '/api/home?op=sites', { action: 'rattacher', id, cle: casesDeCollecte(2026)[0].cle });
  const avant = await s.trois();
  await s.appel('POST', '/api/home?op=sites', { action: 'retirer', id, raison: 'compte fermé (faux)' });
  const apres = await s.trois();
  memes(apres, ['Fournisseur Faux']);
  assert.equal(apres.sansSite[0], avant.sansSite[0] + 1);
  assert.ok(s.etat.get(CLE_LISTE).sites.some((x) => x.id === id && x.clos), 'historique gardé');
});

test('V7 un site modifié change les trois à la fois (nom, mode « Compte Google » = à faire par Franck)', async () => {
  const s = serveur();
  await s.appel('POST', '/api/home?op=sites', { action: 'ajouter', fiche: FICHE });
  const id = s.etat.get(CLE_LISTE).sites[0].id;
  assert.equal((await s.trois()).passage.fiches[0].acces, 'robot');
  await s.appel('POST', '/api/home?op=sites', { action: 'modifier', id, fiche: { site: 'Fournisseur Renommé', mode: 'Compte Google' } });
  const apres = await s.trois();
  memes(apres, ['Fournisseur Renommé']);
  assert.equal(apres.passage.fiches[0].aFaireParFranck, true);
  assert.equal(apres.passage.fiches[0].mode, 'Compte Google');
});

test('V7 op `sites` vue=passage : Franck connecté ou robot GitHub seulement ; affichage sans mot de passe', async () => {
  const dehors = serveur({ guard: false });
  assert.equal((await dehors.appel('GET', '/api/home?op=sites&vue=passage')).status, undefined, 'sans connexion : rien rendu');
  const robot = serveur({ guard: false, robot: true });
  robot.etat.set(CLE_LISTE, { sites: unSite(), version: 1 });
  const p = await robot.appel('GET', '/api/home?op=sites&vue=passage&an=2026');
  assert.equal(p.status, 200); assert.equal(p.body.fiches[0].site, 'Fournisseur Faux');
  assert.equal((await robot.appel('GET', '/api/home?op=sites&vue=chercher')).status, undefined, 'le robot ne lit que les fiches');
  const ctx = { globalThis: {} };
  vm.runInNewContext(readFileSync(new URL('../public/sites.js', import.meta.url), 'utf8'), ctx);
  const page = ctx.globalThis.QGSites.htmlPassage(p.body);
  assert.match(page, /Fiches de passage 2026/); assert.match(page, /Fournisseur Faux/); assert.match(page, /Jamais de connexion via Google/);
  assert.match(page, /pas vérifiés \(jamais verts\)/);
  assert.doesNotMatch(page, /<script/);
});
