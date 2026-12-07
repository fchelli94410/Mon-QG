// V7 (07/12/2026) : LA liste des documents attendus par site est la même source pour l'onglet « Ce qu'on va chercher », le
// contrôle quotidien et les fiches de passage du robot de séance. Un site ajouté, retiré ou modifié change les trois à la fois.
// Sécurité : aucun mot de passe ni code ; Impôts gardés mais jamais visités ; banques en lecture seule ; jamais de connexion via
// Google, Apple, Facebook, Microsoft ou FranceConnect. Jamais de faux vert. Données FAUSSES uniquement, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { ajouterSite, noterPassage, rattacherCase, listeAttendue, traiterSites, casesDeCollecte, CLE_LISTE } from '../api/_sites.js';
import { fichePassage, fichesDePassage, accesRobot, resumeAttendus, attendusDuJour, modeConnexion, REGLES } from '../api/_fiche_passage.js';
import { controleQuotidien, texteResume, anneesControlees, TEMOIN } from '../api/_controle_quotidien.js';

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

// ---------- Relecture du 07/12 ----------
test('V7 relecture : connexion par un tiers reconnue quelle que soit l’écriture (majuscules, accents, tirets, espaces, +)', () => {
  for (const mode of ['via France Connect', 'France-Connect', 'France Connect +', 'FC+', 'FRANCECONNECT', 'Gmail', 'Hotmail', 'Outlook', 'Office 365', 'Live', 'Live ID', 'Se connecter avec Google', 'SSO Microsoft', 'iCloud', 'Meta', 'Azure AD', 'Via GitHub']) {
    const m = modeConnexion(mode);
    assert.ok(m.tiers, mode); assert.equal(m.propre, false, mode);
    const f = fiches(unSite({ ...FICHE, mode })).fiches[0];
    assert.equal(f.acces, 'franck', mode); assert.equal(f.connexion, null, `${mode} : aucune adresse donnée au robot`);
  }
});

test('V7 relecture : mode qui n’est pas une connexion propre au site = à faire par Franck (règle sûre)', () => {
  for (const mode of ['Mot de passe seul', 'Mot de passe (code sur mail)', 'Code SMS', 'Validation tél', 'Site et code mail']) assert.equal(modeConnexion(mode).propre, true, mode);
  for (const mode of ['', '—', 'Reçu par mail', 'Espace client', 'Appli seulement', 'Connexion LinkedIn']) {
    assert.equal(modeConnexion(mode).propre, false, mode);
    assert.equal(fiches(unSite().map((s) => ({ ...s, mode }))).fiches[0].aFaireParFranck, true, mode);
  }
});

test('V7 relecture : adresse en http:// (ou d’un autre compte) = à faire par Franck, https seul pour le robot', () => {
  const http = fiches(unSite({ ...FICHE, connexion: 'http://faux.invalid/connexion' })).fiches[0];
  assert.equal(http.acces, 'franck'); assert.equal(http.connexion, null);
  assert.ok(http.raisons.some((r) => /pas en https/.test(r)));
  assert.equal(accesRobot({ site: 'X', connexion: 'https://accounts.google.com/x', mode: 'mot de passe' }).acces, 'franck');
  assert.equal(accesRobot({ site: 'Microsoft', connexion: 'https://login.microsoftonline.com/', mode: 'mot de passe' }).acces, 'franck', 'le site Microsoft lui-même reste à Franck (prudent)');
});

test('V7 relecture : même règle à la saisie : le site est marqué « à faire par Franck » (réponse et tableau)', async () => {
  const s = serveur();
  const a = await s.appel('POST', '/api/home?op=sites', { action: 'ajouter', fiche: { ...FICHE, mode: 'via France Connect' } });
  assert.equal(a.status, 200);
  assert.equal(a.body.site.robot.acces, 'franck'); assert.match(a.body.avertissement, /à faire par Franck : connexion via franceconnect/);
  const t = await s.appel('GET', '/api/home?op=sites');
  assert.equal(t.body.sites[0].robot.acces, 'franck');
  const b = await s.appel('POST', '/api/home?op=sites', { action: 'ajouter', fiche: { ...FICHE, site: 'Autre Faux' } });
  assert.equal(b.body.site.robot.acces, 'robot'); assert.equal(b.body.avertissement, undefined);
});

test('V7 relecture : au 15/01, la liste couvre N-1 et N comme le contrôle ; jamais 100 % si N-1 a des manques', async () => {
  assert.deepEqual(anneesControlees('2027-01-15'), [2026, 2027]);
  assert.deepEqual(anneesControlees('2027-06-01'), [2027]);
  // une vraie case annuelle de la configuration (attendusDuJour lit config/gestion.json), rattachée au site
  const vraie = casesDeCollecte(2027).find((c) => !c.cle.startsWith('lmnp|') && c.attendus === 1 && casesDeCollecte(2026).some((x) => x.cle === c.cle && x.attendus === 1));
  assert.ok(vraie, 'case annuelle trouvée dans la configuration');
  let l = /** @type {any} */ (ajouterSite([], FICHE, LE)).liste;
  l = verifie(/** @type {any} */ (rattacherCase(l, l[0].id, vraie.cle, LE, { cles: new Set([vraie.cle]) })).liste);
  const m = new Map([[CLE_LISTE, { sites: l, version: 1 }]]), lire = async (k) => m.get(k) ?? null;
  const etats = async (an) => casesLues({ [vraie.cle]: an === 2026 ? [{ etat: 'manque' }] : [{ etat: 'a_venir' }] });
  const vus = [];
  const o = await attendusDuJour({ lire, auj: '2027-01-15', etats: async (an) => { vus.push(an); return etats(an); } });
  assert.deepEqual(vus, [2026, 2027]);
  const r = resumeAttendus(o);
  assert.equal(r.vert, false); assert.match(r.texte, /documents attendus 2026 et 2027/); assert.match(r.texte, /2026 : 1 manquant/);
  const f = fichesDePassage(o, l);
  assert.deepEqual(f.annees, [2026, 2027]);
  assert.ok(f.fiches[0].aChercher.some((d) => d.an === 2026 && d.pourquoi === 'manquant'), 'la fiche de passage va chercher le papier 2026');
  const { rapport } = await controleQuotidien({ lire, ecrire: async () => {}, sources: async () => JSON.parse(JSON.stringify(TEMOIN)), comparerFn: () => ({ lignes: 1, verifiees: 1, nonVerifiables: [], ecarts: [] }),
    attendus: (x) => attendusDuJour({ lire, auj: x.date, annees: x.annees, etats }), maintenant: Date.parse('2027-01-15T05:00:00Z') });
  assert.doesNotMatch(rapport.texte, /100 %/); assert.match(rapport.texte, /2026 : 1 manquant/);
});

test('V7 relecture : la liste est lue après les sources (jamais deux grosses lectures ensemble) et arrêtée au délai', async () => {
  const ordre = [];
  let signal = null;
  const b = { lire: async () => null, ecrire: async () => {} };
  await controleQuotidien({ ...b, sources: async () => { ordre.push('sources début'); await new Promise((r) => setTimeout(r, 20)); ordre.push('sources fin'); return JSON.parse(JSON.stringify(TEMOIN)); },
    attendus: async () => { ordre.push('liste'); return listeAttendue({ liste: unSite(), an: 2026, auj: AUJ, cases: CASES }); }, maintenant: T });
  assert.deepEqual(ordre, ['sources début', 'sources fin', 'liste']);
  const lent = await controleQuotidien({ ...b, sources: async () => JSON.parse(JSON.stringify(TEMOIN)), attendus: (x) => { signal = x.signal; return new Promise(() => {}); }, delaiMs: 30, maintenant: T });
  assert.match(lent.rapport.attendus.texte, /délai/);
  assert.equal(signal && signal.aborted, true, 'la lecture est prévenue de s’arrêter');
  const m = new Map([[CLE_LISTE, { sites: unSite(), version: 1 }]]), arret = new AbortController(); arret.abort();
  await assert.rejects(attendusDuJour({ lire: async (k) => m.get(k) ?? null, auj: AUJ, etats: async () => ({}), signal: arret.signal }), /arrêtée par le délai/);
});

test('décision du 07/12 : une banque, une crypto ou un courtage n’est jamais « robot » tout court mais « robot + validation de Franck », quel que soit le mode', async () => {
  const VAL = /validation de Franck sur son téléphone \(SMS ou appli\), en lecture seule/;
  const banque = (site, mode, connexion = 'https://banque.invalid/connexion', module = 'perso', docs = []) => accesRobot({ site, connexion, mode, module }, docs);
  for (const [site, mode] of [['LCL', 'Validation tel'], ['Crédit Agricole Perso', 'Validation tel'], ['BRED', 'Code SMS'], ['bunq', 'Validation tél'], ['Binance', 'Mot de passe + 2FA'],
    ['N26', 'code reçu'], ['Trade Republic', 'Mot de passe'], ['Banque Fausse', 'Mot de passe seul'], ['PayPal', 'Reçu par mail'], ['BoursoBank', 'mdp'], ['ING', 'mot de passe'],
    ['Monabanq', 'mdp'], ['eToro', 'mdp'], ['Wise', 'mdp'], ['Compte Nickel', 'mdp'], ['Ledger', 'mdp'], ['Bitstack', 'mdp'], ['Shine', 'mdp']]) {
    const a = banque(site, mode);
    assert.equal(a.acces, 'validation', `${site} (${mode})`);
    assert.equal(a.libelle, 'robot + validation de Franck', site);
    assert.equal(a.banque, true, site);
    assert.match(String(a.validation), VAL, site);
    assert.deepEqual(a.raisons, [], site);
  }
  // « Sunshine » n'est pas « Shine » ; un site ordinaire reste robot
  assert.equal(banque('Sunshine Location', 'Mot de passe seul').banque, false);
  assert.equal(banque('Sunshine Location', 'Mot de passe seul').acces, 'robot');
  // reconnue aussi par le module des banques, par une case de collecte bancaire (gestion ou LMNP) ou par la fiche « banque » du robot des factures
  assert.equal(banque('Néo Fausse', 'Mot de passe', 'https://neo.invalid/', 'lmnp:banques').acces, 'validation');
  assert.equal(banque('Néo Fausse', 'Mot de passe', 'https://neo.invalid/', 'fci', [{ cle: 'fci|banque|releve' }]).acces, 'validation');
  assert.equal(banque('Néo Fausse', 'Mot de passe', 'https://neo.invalid/', 'perso', [{ cle: 'lmnp|banques|releve' }]).acces, 'validation');
  assert.equal(accesRobot({ site: 'Néo Fausse', connexion: 'https://neo.invalid/', mode: 'Mot de passe', module: 'fci', cases: ['chelsy|banque|releve'] }).acces, 'validation');
  const factures = JSON.parse(readFileSync(new URL('../pc/sites-factures.json', import.meta.url), 'utf8')).sites.filter((x) => x.type === 'banque');
  assert.ok(factures.length >= 11);
  for (const f of factures) assert.equal(banque(f.nom, 'Mot de passe', f.connexion).acces, 'validation', f.nom);
  // une banque via un autre compte ou sans https reste « à faire par Franck » (le robot n'y va jamais)
  assert.equal(banque('LCL', 'Compte Google').acces, 'franck');
  assert.equal(banque('LCL', 'Mot de passe', 'http://lcl.invalid/').acces, 'franck');
  // F6 : un site non bancaire qui demande un code SMS ou un code mail passe aussi par la validation de Franck
  for (const mode of ['Code SMS', 'Site et code mail', 'Mot de passe (code sur mail)', 'Validation tel']) {
    const nb = accesRobot({ site: 'Booking', connexion: 'https://admin.booking.com/', mode, module: 'lmnp:saintmaurice' });
    assert.equal(nb.acces, 'validation', mode); assert.equal(nb.banque, false, mode);
    assert.match(String(nb.validation), /code demandé .* validation de Franck, il ne tape jamais le code/, mode);
  }
  assert.equal(accesRobot({ site: 'Booking', connexion: 'https://admin.booking.com/', mode: 'Mot de passe seul' }).acces, 'robot');
  // fiche de passage : adresse donnée (le robot y va, avec la validation), jamais « à faire par Franck », compteur à part
  const f = fiches(unSite({ ...FICHE, site: 'Trade Republic', mode: 'Mot de passe' })), x = f.fiches[0];
  assert.equal(x.acces, 'validation'); assert.equal(x.validationFranck, true); assert.equal(x.aFaireParFranck, false);
  assert.equal(x.connexion, FICHE.connexion); assert.equal(x.libelle, 'robot + validation de Franck'); assert.match(x.lecture, /banque : lecture seule stricte/);
  assert.deepEqual([f.total.robot, f.total.validation, f.total.franck], [0, 1, 0]);
  assert.ok(f.regles.some((r) => /robot \+ validation de Franck/.test(r)));
  // TOUTES les fiches de la liste de départ où estBanque est vrai (pas une liste de noms) : jamais « robot »
  const { listeDeDepart } = await import('../api/_sites.js');
  const { estBanque } = await import('../api/_fiche_passage.js');
  const liste = listeDeDepart().liste, banques = liste.filter((s) => estBanque(s));
  assert.ok(banques.length >= 11, `${banques.length} banques`);
  for (const s of banques) {
    const a = accesRobot(s);
    assert.notEqual(a.acces, 'robot', s.site);
    if (!a.raisons.length) { assert.equal(a.acces, 'validation', s.site); assert.match(String(a.validation), VAL, s.site); }
  }
  assert.equal(accesRobot(liste.find((s) => s.site === 'Trade Republic')).acces, 'validation');
  // et aucune fiche dont le mode demande un code n'est « robot »
  for (const s of liste.filter((s) => /sms|code|valid/i.test(s.mode))) assert.notEqual(accesRobot(s).acces, 'robot', s.site);
});

test('3e relecture du 07/12 (M6, F1, F2, M8) : mode réservé à Franck = « à faire par Franck » même pour une banque ; banques et formes de code ajoutées ; pc/sites-factures.json embarqué', () => {
  const a = (site, mode, connexion = 'https://compte.invalid/connexion') => accesRobot({ site, connexion, mode, module: 'perso' });
  // M6 : jamais, Franck seulement, appli seulement, pas de site web, courrier papier, vide (même une banque)
  for (const mode of ['jamais', 'Franck seulement', 'Appli seulement', 'appli seule', 'pas de site web', 'Courrier papier', '', '—']) {
    for (const site of ['LCL', 'Binance', 'Booking']) {
      const x = a(site, mode);
      assert.equal(x.acces, 'franck', `${site} (${mode})`);
      assert.equal(x.libelle, 'à faire par Franck', `${site} (${mode})`);
      assert.ok(x.raisons.some((r) => /à faire par Franck|non reconnu/.test(r)), `${site} (${mode})`);
      assert.equal(x.raisons.length, new Set(x.raisons).size, `raison en double : ${site} (${mode})`);
    }
  }
  // F1 : nouvelles banques, crypto et courtage reconnues (validation de Franck, jamais robot tout court)
  for (const site of ['BforBank', 'Bourso', 'Amex', 'American Express', 'Younited', 'Cetelem', 'Cofidis', 'Floa', 'Oney', 'Klarna', 'Alma', 'Stripe', 'SumUp', 'Skrill',
    'Bitvavo', 'Bybit', 'OKX', 'Coinhouse', 'Meria', 'Bitget', 'Kucoin', 'XTB', 'Trading 212', 'IBKR', 'Scalable Capital', 'Linxea', 'Yomoni', 'Ramify', 'Swan', 'Blank']) {
    const x = a(site, 'Mot de passe');
    assert.equal(x.banque, true, site); assert.equal(x.acces, 'validation', site);
  }
  assert.equal(a('Almanach Fictif', 'Mot de passe').banque, false); // « alma » seulement en mot entier
  // F2 : formes de code (site ordinaire) : validation de Franck, il ne tape jamais le code
  for (const mode of ['deux étapes', 'A2F', 'MFA', 'vérification par e-mail', 'one-time password', 'clé de sécurité', 'passkey', 'notification sur le téléphone'].map((c) => `Mot de passe + ${c}`)) {
    const x = a('Site Ordinaire', mode);
    assert.equal(x.acces, 'validation', mode); assert.match(String(x.validation), /il ne tape jamais le code/, mode);
  }
  // M8 : la liste des banques du robot des factures est lue par req(...) et embarquée par Vercel
  const src = readFileSync(new URL('../api/_fiche_passage.js', import.meta.url), 'utf8');
  assert.match(src, /const req = createRequire\(import\.meta\.url\)/);
  assert.match(src, /req\('\.\.\/pc\/sites-factures\.json'\)/);
  const v = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.match(v.functions['api/home.js'].includeFiles, /pc\/sites-factures\.json/);
  assert.match(v.functions['api/home.js'].includeFiles, /config\/sites-depart\.json/);
});
