// COL15 (06/12/2026, DC8) : toute adresse de facturation d'une source est une boîte lue par la collecte, Indésirables compris ;
// chaque boîte a son dernier passage réussi ; boîte lue habituellement et non lue depuis plus de 48 h = alerte bloquante de nuit
// et ses cases en manque attendues depuis son dernier passage = « non vérifié » (à vérifier) ; une case reçue avec sa pièce reste
// verte ; boîte jamais connectée (cf@) ou jamais lue (Gmail) = toutes les cases en manque de ses sources « non vérifiées » et
// alerte mineure « en attente de Franck » ; Indésirables : domaine ancré + SPF/DKIM. Lancé avec TZ=Europe/Paris (npm test).
import { TEMOIN } from '../api/_controle_quotidien.js';
const sourcesTemoin = async () => JSON.parse(JSON.stringify(TEMOIN)); // V4 : contrôle quotidien sur le jeu témoin (aucun réseau)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BOITES, LMNP, GESTION, compiler, verifierLmnp } from '../api/_config.js';
import { etatsBoites, appliquerBoites, boiteDeDoc, controlesBoitesNuit, noterPassages, lireIndesirables, lirePassages, boitesDeLEcran, CLE_PASSAGES } from '../api/_boites.js';
import { jeuEmploye } from '../api/_prive.js';
import { classerIndesirable, domaineDe, fraisConnu } from '../api/_lmnp_mails.js';
import { resumeCollecte } from '../api/_tri_collecte.js';
import { bilanNuit } from '../api/_bilan_nuit.js';
import { lignesEtatGestion } from '../api/_outils_notes.js';
import * as L from '../api/_lmnp.js';

const T = Date.parse('2026-12-06T05:10:00Z'), H = 3600e3, J = 24 * H;
const iso = (t) => new Date(t).toISOString();
const jour = (t) => iso(t).slice(0, 10);
const frais = { altedis: { inbox: iso(T - 2 * H), junkemail: iso(T - 3 * H), _premier: iso(T - 30 * J) } };
const vieux = { altedis: { inbox: iso(T - 50 * H), junkemail: iso(T - 3 * H), _premier: iso(T - 30 * J) } };
const memoire = (init = {}) => { const m = new Map(Object.entries(init)); return { m, lire: async (k) => m.get(k) ?? null, ecrire: async (k, v) => { m.set(k, v); return v; } }; };
// Un groupe de cases comme le moteur les rend (bien LMNP ou groupe d'une société) ; limites relatives à T
const groupe = () => ({ id: 'g', nom: 'Groupe test', compte: { ok: 1, manque: 4, a_verifier: 0, a_venir: 1, introuvable: 0 }, docs: [
  { id: 'gerance', nom: 'Relevé de gérance', collecte: 'mail', cases: [
    { periode: '2026-06', etat: 'manque', limite: jour(T - 120 * J), aDemander: true },
    { periode: '2026-09', etat: 'ok', fichiers: [{ nom: '2026-09 - Gérance.pdf', lien: 'u' }] },
    { periode: '2026-10', etat: 'manque', limite: jour(T - 5 * J), aDemander: true },
    { periode: 'unique', etat: 'manque' },
    { periode: '2026-12', etat: 'a_venir' }] },
  { id: 'tf', nom: 'Taxe foncière', collecte: 'toi', cases: [{ periode: '2026', etat: 'manque', limite: jour(T - 5 * J) }] }
] });
const tousLesDocs = () => [...LMNP.biens.flatMap((b) => b.docs), ...Object.values(GESTION.societes).flatMap((s) => s.groupes.flatMap((g) => g.docs))];
const mail = (adresse, nom, auth) => ({ id: adresse, subject: 'Facture', from: { emailAddress: { address: adresse, name: nom } }, hasAttachments: true, ...(auth ? { internetMessageHeaders: [{ name: 'Authentication-Results', value: auth }] } : {}) });
const ok = (d) => `spf=pass (sender IP is 1.2.3.4) smtp.mailfrom=${d}; dkim=pass (signature was verified) header.d=${d};dmarc=pass action=none header.from=${d};compauth=pass reason=100`;
const entetes = (adresse, nom, ...valeurs) => ({ ...mail(adresse, nom), internetMessageHeaders: valeurs.map((value) => ({ name: 'Authentication-Results', value })) });

test('COL15 config : altedis lue avec Indésirables, cf@ non connectée, Gmail jamais lu ; une boîte inconnue est refusée', () => {
  const par = Object.fromEntries(BOITES.boites.map((b) => [b.id, b]));
  assert.equal(BOITES.principale, 'altedis');
  assert.equal(BOITES.delaiHeures, 48);
  assert.equal(BOITES.margeJours, 10);
  assert.equal(par.altedis.adresse, 'fchelli@altedis.com');
  assert.deepEqual(par.altedis.dossiers.map((d) => d.id), ['inbox', 'junkemail']);
  assert.equal(par.fci.adresse, 'cf@fci-consulting.fr'); assert.equal(par.fci.lecture, 'imap'); // point 9 (07/12) : lue en IMAP dès que Franck a saisi le mot de passe dans Vercel
  assert.equal(par.gmail.adresse, 'chellifranck@gmail.com'); assert.equal(par.gmail.lecture, 'jamais');
  const ids = new Set(BOITES.boites.map((b) => b.id));
  for (const d of tousLesDocs()) if (d.boite !== undefined) assert.ok(ids.has(d.boite), `${d.id} : boîte ${d.boite}`);
  assert.equal(boiteDeDoc({ collecte: 'mail' }), 'altedis');
  assert.equal(boiteDeDoc({ collecte: 'toi' }), null);
  assert.equal(boiteDeDoc({ collecte: 'toi', boite: 'gmail' }), 'gmail');
  const brut = JSON.parse(fs.readFileSync(new URL('../config/lmnp.json', import.meta.url), 'utf8'));
  brut.biens[0].docs[0].boite = 'boite-inventee';
  assert.ok(verifierLmnp(compiler(brut, 'lmnp.json')).some((e) => /boîte « boite-inventee » absente/.test(e)));
});

test('COL15 : dernier passage par dossier ; > 48 h = panne ; aucun passage = en attente (neutre) ; dossier jamais lu compté depuis le 1er passage', () => {
  const a = etatsBoites({ passages: frais, maintenant: T }).find((e) => e.id === 'altedis');
  assert.equal(a.etat, 'ok'); assert.equal(a.lue, true);
  assert.equal(a.dernierReussi, frais.altedis.junkemail, 'dernier passage de la boîte = le plus ancien de ses dossiers');
  const panne = etatsBoites({ passages: vieux, maintenant: T }).find((e) => e.id === 'altedis');
  assert.equal(panne.etat, 'panne'); assert.equal(panne.lue, false);
  assert.match(panne.message, /Boîte de réception non lu depuis 50 h \(dernier passage réussi le 04\/12 à 04:10\)/);
  const attente = etatsBoites({ passages: {}, maintenant: T }).find((e) => e.id === 'altedis');
  assert.equal(attente.etat, 'attente'); assert.equal(attente.neutre, true);
  const debut = etatsBoites({ passages: { _debut: iso(T - 49 * H) }, maintenant: T }).find((e) => e.id === 'altedis');
  assert.equal(debut.etat, 'panne', 'toujours aucun passage 48 h après la mise en ligne : panne');
  assert.match(debut.message, /aucun passage réussi depuis la mise en ligne du 04\/12/);
  assert.equal(etatsBoites({ passages: { _debut: iso(T - 10 * H) }, maintenant: T }).find((e) => e.id === 'altedis').etat, 'attente');
  const junkRecent = etatsBoites({ passages: { altedis: { inbox: iso(T), _premier: iso(T - 10 * H) } }, maintenant: T }).find((e) => e.id === 'altedis');
  assert.equal(junkRecent.etat, 'ok', 'Indésirables pas encore lus, premier passage il y a 10 h : délai de grâce');
  const junkJamais = etatsBoites({ passages: { altedis: { inbox: iso(T), _premier: iso(T - 60 * H) } }, maintenant: T }).find((e) => e.id === 'altedis');
  assert.equal(junkJamais.etat, 'panne');
  assert.match(junkJamais.message, /Indésirables jamais lu depuis le premier passage du 03\/12/);
  const par = Object.fromEntries(etatsBoites({ passages: frais, maintenant: T }).map((e) => [e.id, e]));
  assert.equal(par.fci.etat, 'non_connectee'); assert.equal(par.fci.attenteFranck, true);
  assert.equal(par.gmail.etat, 'jamais_lue');
  assert.match(par.gmail.message, /jamais lu.*changer l'adresse de facturation/);
  assert.equal(etatsBoites({ erreur: 'mémoire 500', maintenant: T }).find((e) => e.id === 'altedis').etat, 'inconnu');
  assert.equal(etatsBoites({ nonMesure: true, maintenant: T }).find((e) => e.id === 'altedis').nonMesure, true);
});

test('COL15 : boîte OK ou en attente du 1er passage → cases inchangées ; seules les sources hors catalogue de cf@ et Gmail sont des trous', () => {
  for (const passages of [frais, {}]) {
    const g = groupe(), avant = structuredClone(g);
    const trous = appliquerBoites([g], etatsBoites({ passages, maintenant: T }), { maintenant: T });
    assert.deepEqual(g, avant);
    assert.ok(!trous.some((t) => t.document || t.boite === 'altedis'));
    assert.deepEqual(trous.map((t) => `${t.source}@${t.boite}`).sort(), ['Bolt@fci', 'Notion@gmail', 'Uber@fci']);
  }
});

test('COL15 : boîte en panne → seules les cases en manque attendues depuis son dernier passage (− 10 j) passent « non vérifié »', () => {
  const g = groupe();
  const trous = appliquerBoites([g], etatsBoites({ passages: vieux, maintenant: T }), { maintenant: T });
  const [ancien, recu, recent, sansDate, avenir] = g.docs[0].cases;
  assert.equal(recent.etat, 'a_verifier');
  assert.equal(recent.nonVerifie, true);
  assert.match(recent.motif, /^non vérifié : fchelli@altedis\.com : Boîte de réception non lu depuis 50 h/);
  assert.equal(recent.aDemander, undefined, 'non vérifié : rien à demander à Franck');
  assert.equal(ancien.etat, 'manque', 'attendue 4 mois avant le dernier passage réussi : vraiment manquante');
  assert.equal(ancien.aDemander, true);
  assert.equal(sansDate.etat, 'manque');
  assert.equal(recu.etat, 'ok', 'une case déjà reçue avec sa pièce reste verte');
  assert.equal(avenir.etat, 'a_venir');
  assert.equal(g.docs[1].cases[0].etat, 'manque', 'document récupéré sur un site : la boîte ne change rien');
  assert.deepEqual(g.compte, { ok: 1, manque: 3, a_verifier: 1, a_venir: 1, introuvable: 0 });
  const t = trous.find((x) => x.document === 'Relevé de gérance');
  assert.equal(t.boite, 'altedis'); assert.equal(t.etat, 'panne'); assert.equal(t.cases_non_verifiees, 1);
  // année close : aucune case touchée
  const g2 = groupe(), avant = structuredClone(g2);
  appliquerBoites([g2], etatsBoites({ passages: vieux, maintenant: T }), { maintenant: T, close: true });
  assert.deepEqual(g2, avant);
});

test('COL15 : une source dont l’adresse n’est pas lue (cf@, Gmail) apparaît dans la liste des trous ; toutes ses cases en manque sont non vérifiées', () => {
  const g = { id: 'g', nom: 'FCI frais', compte: { ok: 1, manque: 2, a_verifier: 0, a_venir: 0, introuvable: 0 }, docs: [
    { id: 'taxi', nom: 'Reçus de taxi', collecte: 'toi', boite: 'fci', cases: [{ periode: '2026-11', etat: 'ok', fichiers: [{ nom: 'x.pdf' }] }] },
    { id: 'notion', nom: 'Abonnement Notion', collecte: 'mail', boite: 'gmail', cases: [{ periode: '2026-01', etat: 'manque', limite: '2026-02-15', aDemander: true }, { periode: 'unique', etat: 'manque' }] }] };
  const trous = appliquerBoites([g], etatsBoites({ passages: frais, maintenant: T }), { maintenant: T });
  const taxi = trous.find((t) => t.document === 'Reçus de taxi'), notion = trous.find((t) => t.document === 'Abonnement Notion');
  assert.equal(taxi.adresse, 'cf@fci-consulting.fr'); assert.equal(taxi.etat, 'non_connectee'); assert.equal(taxi.cases_non_verifiees, 0);
  assert.equal(g.docs[0].cases[0].etat, 'ok');
  assert.equal(notion.adresse, 'chellifranck@gmail.com'); assert.equal(notion.cases_non_verifiees, 2);
  assert.match(g.docs[1].cases[0].motif, /non vérifié : chellifranck@gmail\.com n'est jamais lue : Gmail n'est jamais lu .*changer l'adresse de facturation/);
  assert.ok(g.docs[1].cases.every((c) => c.etat === 'a_verifier'));
  // mémoire pas branchée : boîte du tri non mesurée, ses cases ne bougent pas
  const g2 = groupe(); appliquerBoites([g2], etatsBoites({ nonMesure: true, maintenant: T }), { maintenant: T });
  assert.equal(g2.docs[0].cases[2].etat, 'manque');
});

test('COL15 nuit : boîte lue non lue depuis plus de 48 h = bloquante ; cf@ et Gmail = mineure « en attente de Franck » ; 1er passage attendu = rien', async () => {
  const okNuit = await controlesBoitesNuit({ lire: memoire({ [CLE_PASSAGES]: frais }).lire, maintenant: T });
  assert.ok(!okNuit.some((c) => c.bloquant), JSON.stringify(okNuit));
  assert.ok(!okNuit.some((c) => /fchelli@altedis\.com :/.test(c.message)));
  assert.ok(okNuit.some((c) => /^en attente de Franck : cf@fci-consulting\.fr n'est pas connectée.*Bolt, Uber/.test(c.message)));
  assert.ok(okNuit.some((c) => /^en attente de Franck : chellifranck@gmail\.com.*Notion/.test(c.message)));
  const ko = await controlesBoitesNuit({ lire: memoire({ [CLE_PASSAGES]: vieux }).lire, maintenant: T });
  assert.ok(ko.some((c) => c.bloquant && /^fchelli@altedis\.com : Boîte de réception non lu depuis 50 h/.test(c.message)));
  const panne = await controlesBoitesNuit({ lire: async () => { throw new Error('mémoire 503'); }, maintenant: T });
  assert.ok(panne.some((c) => c.bloquant && /altedis.*illisibles \(mémoire 503\)/.test(c.message)));
  const attente = await controlesBoitesNuit({ lire: memoire({}).lire, maintenant: T });
  assert.ok(!attente.some((c) => c.bloquant), 'mise en ligne : pas d’alerte bloquante avant le premier passage');
  const neuve = memoire({});
  assert.ok(!(await controlesBoitesNuit({ ...neuve, maintenant: T })).some((c) => c.bloquant));
  assert.equal(neuve.m.get(CLE_PASSAGES)._debut, iso(T), 'date de mise en ligne gardée au premier calcul');
  assert.ok((await controlesBoitesNuit({ ...neuve, maintenant: T + 49 * H })).some((c) => c.bloquant && /aucun passage réussi depuis la mise en ligne/.test(c.message)));
  assert.equal(neuve.m.get(CLE_PASSAGES)._debut, iso(T), 'jamais réécrite');
  const conf = { ...BOITES, boites: BOITES.boites.map((b) => ({ ...b, sourcesHorsCases: [] })) };
  assert.deepEqual(await controlesBoitesNuit({ lire: memoire({ [CLE_PASSAGES]: frais }).lire, maintenant: T, conf }), []);
  // dans le bilan de nuit : cf@ et Gmail ne remettent pas le compteur à 0 ; la boîte en panne, oui
  const b = memoire({ sauvegarde: { quand: '2026-12-06T02:00:00Z' }, [CLE_PASSAGES]: frais });
  const r = await bilanNuit({ ...b, robotsEnPanne: async () => [], sourcesControle: sourcesTemoin, echeancesDuJour: async () => [], archivesImpots: async () => [], alertesAgenda: async () => [], maintenant: T });
  assert.deepEqual(r.bloquantes, []);
  assert.ok(r.mineures.some((x) => /^boîtes mail : en attente de Franck : cf@/.test(x)));
  assert.equal(r.compteur.n, 1);
  b.m.set(CLE_PASSAGES, vieux);
  const r2 = await bilanNuit({ ...b, robotsEnPanne: async () => [], sourcesControle: sourcesTemoin, echeancesDuJour: async () => [], archivesImpots: async () => [], alertesAgenda: async () => [], maintenant: T + 24 * H });
  assert.ok(r2.bloquantes.some((x) => /^boîtes mail : fchelli@altedis\.com/.test(x)), r2.bloquantes.join(' | '));
  assert.equal(r2.compteur.n, 0);
});

test('COL15 Indésirables (vrai filtre) : hameçonnage jamais collecté, domaine ancré + SPF/DKIM/DMARC exigés, sinon « à vérifier »', () => {
  // domaine inconnu, rien de connu dans l'adresse ni le nom : ignoré
  assert.equal(classerIndesirable(mail('x@evil.ru', 'Promo', ok('evil.ru'))), null);
  assert.equal(classerIndesirable(mail('service@paypa1.com', 'Service client', ok('paypa1.com'))), null);
  assert.equal(classerIndesirable(mail('pas une adresse', 'Promo')), null);
  assert.equal(classerIndesirable(mail('service@paypal.com.secure-login.ru', 'PayPal', ok('secure-login.ru'))), null);
  assert.equal(classerIndesirable(mail('billing@anthropic.com.phish.io', 'Anthropic', ok('phish.io'))), null);
  // contre-relecture 1 : PayPal = liste fermée (config/boites.json › domainesPaypal), paypal.<autre fin> refusé même authentifié
  assert.deepEqual(BOITES.domainesPaypal, ['paypal.com', 'paypal.fr', 'paypal.de', 'paypal.co.uk']);
  assert.equal(classerIndesirable(mail('service@paypal.xx', '', ok('paypal.xx'))), null);
  assert.equal(classerIndesirable(mail('service@paypal.ru', '', ok('paypal.ru'))), null);
  // nom affiché ou domaine pirate qui contient une source connue : reconnu par l'ancien motif, domaine non confirmé → à vérifier,
  // jamais collecté (contre-relecture 3 : jamais ignoré non plus)
  for (const [a, n, d] of [['x@evil.ru', 'AXA Assurances', 'evil.ru'], ['x@evil.ru', 'Cabinet Poulet pouletimmobilier.fr', 'evil.ru'], ['no-reply@pouletimmobilier.fr.secure-login.ru', '', 'secure-login.ru'],
    ['no-reply@evilpouletimmobilier.fr', '', 'evilpouletimmobilier.fr']]) {
    assert.equal(classerIndesirable(mail(a, n, ok(d))), 'a_verifier', a);
  }
  // sources reconnues par un morceau de nom : domaine non confirmé → à vérifier ; agglo-accm.fr (domaine connu du tri) confirmé
  for (const a of ['factures@cleerz.io', 'syndic@egiweb.net', jeuEmploye('lmnp.json') === 'vrai' ? 'gestion@ys-immobilier.com' : 'gestion@syndic-exemple.com' /* motif privé (lot 72g) */, 'compta@fideliance.com']) assert.equal(classerIndesirable(mail(a, '', ok(a.split('@')[1]))), 'a_verifier', a);
  assert.equal(classerIndesirable(mail('eau@agglo-accm.fr', '', ok('agglo-accm.fr'))), 'collecte');
  assert.equal(domaineDe(mail('Facture@Mail.PouletImmobilier.FR')), 'mail.pouletimmobilier.fr');
  // domaine connu sans en-tête, SPF / DKIM / DMARC en échec, DKIM d'un autre domaine : rien rangé, à vérifier
  assert.equal(classerIndesirable(mail('facture@pouletimmobilier.fr', 'Cabinet Poulet')), 'a_verifier');
  assert.equal(classerIndesirable(mail('facture@pouletimmobilier.fr', '', 'spf=fail smtp.mailfrom=pouletimmobilier.fr; dkim=pass header.d=pouletimmobilier.fr; dmarc=pass')), 'a_verifier');
  assert.equal(classerIndesirable(mail('facture@pouletimmobilier.fr', '', 'spf=pass smtp.mailfrom=pouletimmobilier.fr; dkim=none (message not signed) header.d=none; dmarc=pass')), 'a_verifier');
  assert.equal(classerIndesirable(mail('facture@pouletimmobilier.fr', '', 'spf=pass smtp.mailfrom=evil.ru; dkim=pass header.d=evil.ru; dmarc=pass')), 'a_verifier');
  // contre-relecture 2 : DMARC ou compauth « pass » exigé ; deux en-têtes qui se contredisent (faux en-tête au-dessus) → à vérifier
  assert.equal(classerIndesirable(mail('facture@pouletimmobilier.fr', '', 'spf=pass smtp.mailfrom=pouletimmobilier.fr; dkim=pass header.d=pouletimmobilier.fr; dmarc=fail action=quarantine; compauth=fail reason=000')), 'a_verifier');
  assert.equal(classerIndesirable(mail('facture@pouletimmobilier.fr', '', 'spf=pass smtp.mailfrom=pouletimmobilier.fr; dkim=pass header.d=pouletimmobilier.fr; compauth=pass reason=100')), 'collecte');
  assert.equal(classerIndesirable(entetes('facture@pouletimmobilier.fr', '', ok('pouletimmobilier.fr'), 'spf=fail smtp.mailfrom=pouletimmobilier.fr; dkim=fail header.d=pouletimmobilier.fr; dmarc=fail')), 'a_verifier', 'faux en-tête « pass » ajouté au-dessus du vrai');
  assert.equal(classerIndesirable(entetes('facture@pouletimmobilier.fr', '', ok('pouletimmobilier.fr'), ok('pouletimmobilier.fr'))), 'collecte');
  // vraie source authentifiée (domaine ou sous-domaine) : collectée
  assert.equal(classerIndesirable(mail('facture@pouletimmobilier.fr', '', ok('pouletimmobilier.fr'))), 'collecte');
  assert.equal(classerIndesirable(mail('facture@mail.pouletimmobilier.fr', '', 'spf=pass smtp.mailfrom=mail.pouletimmobilier.fr; dkim=pass header.d=pouletimmobilier.fr; dmarc=pass')), 'collecte');
  assert.equal(classerIndesirable(mail('invoice+statements@mail.anthropic.com', 'Anthropic', ok('anthropic.com'))), 'collecte');
  assert.equal(classerIndesirable(mail('service@paypal.fr', 'PayPal', ok('paypal.fr'))), 'collecte');
  assert.equal(classerIndesirable(mail('service@e.paypal.com', 'PayPal', ok('paypal.com'))), 'collecte');
  assert.equal(classerIndesirable(mail('compta@crowe-fideliance.fr', '', ok('crowe-fideliance.fr'))), 'collecte');
});

test('COL15 boîte de réception : un reçu PayPal n’est reconnu que d’un vrai domaine PayPal, lu sur l’adresse seule', () => {
  const recu = (adresse, nom) => ({ subject: 'Reçu de votre paiement à OVH SAS', bodyPreview: 'Vous avez envoyé un paiement à OVH SAS', from: { emailAddress: { address: adresse, name: nom } } });
  assert.ok(fraisConnu(recu('service@paypal.fr', 'PayPal')));
  assert.equal(fraisConnu(recu('service@paypal.xx', 'PayPal')), null);
  assert.equal(fraisConnu(recu('x@evil.ru', 'service@paypal.fr')), null, 'adresse PayPal écrite dans le nom affiché : refusée');
});

test('COL15 : lecture des Indésirables (vrai filtre), passage noté avec le premier passage, résumé du tri', async () => {
  const mails = [mail('facture@pouletimmobilier.fr', '', ok('pouletimmobilier.fr')), mail('x@evil.ru', 'AXA'), mail('facture@immobaltard.com', 'Baltard')];
  const r = await lireIndesirables('jeton', { get: async (at, url) => { assert.match(url, /mailFolders\/junkemail\/messages\?.*internetMessageHeaders/); return { value: mails }; } });
  assert.deepEqual(r.mails.map((m) => [m.id, m.indesirable]), [['facture@pouletimmobilier.fr', true]]);
  assert.deepEqual(r.aVerifier.map((x) => x.de), ['x@evil.ru', 'facture@immobaltard.com'], '« AXA » depuis evil.ru : à vérifier, rien rangé');
  await assert.rejects(lireIndesirables('jeton', { get: async () => { throw new Error('Graph 503'); } }), /Graph 503/);
  assert.match(resumeCollecte({ indesirablesAVerifier: r.aVerifier }).join(), /Indésirables : 2 mail\(s\) d'une source connue sans SPF\/DKIM valides, rien rangé, à vérifier dans Outlook \(x@evil\.ru, facture@immobaltard\.com\)/);
  const b = memoire({ [CLE_PASSAGES]: { _maj: 'x' } });
  assert.deepEqual(await noterPassages('altedis', { inbox: iso(T), junkemail: iso(T + 1) }, b), { altedis: { inbox: iso(T), junkemail: iso(T + 1), _premier: iso(T) } });
  assert.equal((await noterPassages('altedis', { inbox: iso(T + 5) }, b)).altedis._premier, iso(T), 'premier passage gardé');
  assert.deepEqual(await lirePassages(async () => { throw Object.assign(new Error('pas branchée'), { pasBranchee: true }); }), { passages: null, erreur: null, nonMesure: true });
  // branchement : passage noté APRÈS rangerMailsLMNP et seulement sans échec ; Indésirables lus en même temps que « Immobilier »
  const src = fs.readFileSync(new URL('../api/_tri_pieces.js', import.meta.url), 'utf8');
  assert.match(src, /Promise\.all\(\[lireImmo\(\), lireIndesirables\(j\.at\)/);
  assert.ok(src.indexOf('rangerMailsLMNP(jf.at') < src.indexOf('noterPassages(PRINCIPALE'));
  assert.match(src, /if \(!\(lmnp\.echecs \|\| \[\]\)\.length\) await noterPassages\(PRINCIPALE/);
  assert.match(fs.readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8'), /etape\('pièces jointes', 28000, async \(\) => \{ lmnp = await collecterPiecesJointes\(/);
});

test('COL15 écran : total recalculé et trous rendus ; une erreur ne fait jamais tomber l’écran', async () => {
  const g = groupe(), data = { total: { ok: 1, manque: 4, a_verifier: 0, a_venir: 1, introuvable: 0, a_classer: 0 } };
  const r = await boitesDeLEcran(data, [g], { lire: memoire({ [CLE_PASSAGES]: vieux }).lire, maintenant: T });
  assert.deepEqual(data.total, { ok: 1, manque: 3, a_verifier: 1, a_venir: 1, introuvable: 0, a_classer: 0 });
  assert.ok(r.trous.some((t) => t.document === 'Relevé de gérance'));
  assert.equal(r.etats.find((e) => e.id === 'altedis').etat, 'panne');
  const casse = await boitesDeLEcran({}, [{ docs: [{ collecte: 'mail', cases: 5 }] }], { lire: memoire({ [CLE_PASSAGES]: vieux }).lire, maintenant: T });
  assert.match(casse.erreur, /^boîtes mail non vérifiées : /);
  // année close (config/lmnp.json › anneesCloses) : aucune case touchée
  const close = Number(Object.keys(LMNP.anneesCloses)[0]), g3 = groupe(), avant = structuredClone(g3);
  await boitesDeLEcran(null, [g3], { an: close, lire: memoire({ [CLE_PASSAGES]: vieux }).lire, maintenant: T });
  assert.deepEqual(g3, avant);
});

// Écrans complets (OneDrive, Notion et mémoire simulés) : boîte principale en panne → cases « mail » en manque récentes non vérifiées
const AN = Number(L.aujourdhuiParis().slice(0, 4));
async function avecMemoire(passages, fn) {
  const sauve = { u: process.env.SUPABASE_URL, k: process.env.SUPABASE_SERVICE_KEY }, fetch0 = globalThis.fetch;
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_KEY = 'cle-de-test';
  const json = (x) => new Response(JSON.stringify(x), { status: 200, headers: { 'Content-Type': 'application/json' } });
  globalThis.fetch = /** @type {any} */ (async (u) => {
    const url = decodeURIComponent(String(u));
    if (url.includes(`qg_etat?select=valeur,maj&cle=eq.${CLE_PASSAGES}`)) return json(passages ? [{ valeur: passages, maj: iso(Date.now()) }] : []);
    if (url.includes('base.test')) return json([]);
    if (url.includes('api.notion.com')) return json({ results: [] });
    return new Response('', { status: 404 });
  });
  try { return await fn(); } finally {
    globalThis.fetch = fetch0;
    if (sauve.u === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = sauve.u;
    if (sauve.k === undefined) delete process.env.SUPABASE_SERVICE_KEY; else process.env.SUPABASE_SERVICE_KEY = sauve.k;
  }
}
const casesMail = (groupes) => groupes.flatMap((b) => b.docs.filter((x) => x.collecte === 'mail').flatMap((x) => x.cases));
const passagesA = (t) => ({ altedis: { inbox: iso(t), junkemail: iso(t), _premier: iso(t - 60 * J) } });
// invariant : seules les cases attendues après (dernier passage − 10 j) sont non vérifiées ; aucune case verte sans pièce
function verifierBorne(cs, dernier) {
  const borne = dernier - BOITES.margeJours * J;
  for (const c of cs) {
    if (c.nonVerifie) { assert.equal(c.etat, 'a_verifier'); assert.ok(Date.parse(`${c.limite}T23:59:59Z`) >= borne, JSON.stringify(c)); assert.match(c.motif, /^non vérifié : fchelli@altedis\.com/); }
    if (c.etat === 'manque' && c.limite) assert.ok(Date.parse(`${c.limite}T23:59:59Z`) < borne, `case en manque après la borne : ${JSON.stringify(c)}`);
    if (c.etat === 'ok') assert.ok((c.fichiers || []).length || c.decision || c.connu || c.preuve, JSON.stringify(c));
  }
}

test('COL15 écran LMNP : boîte lue ou en attente → inchangé ; en panne → manques récents « non vérifié », trous et résumé', async () => {
  const now = Date.now();
  const lue = await avecMemoire(passagesA(now - H), () => L.etatLMNP('jeton', { an: AN, frais: true }));
  assert.ok(!casesMail(lue.biens).some((c) => c.nonVerifie));
  assert.ok(!lue.boites.trous.some((t) => t.document));
  const attente = await avecMemoire(null, () => L.etatLMNP('jeton', { an: AN, frais: true }));
  assert.ok(!casesMail(attente.biens).some((c) => c.nonVerifie), 'mise en ligne : pas de « non vérifié » de masse');
  const panne = await avecMemoire(passagesA(now - 72 * H), () => L.etatLMNP('jeton', { an: AN, frais: true }));
  verifierBorne(casesMail(panne.biens), now - 72 * H);
  assert.equal(panne.autocontrole.anomalies.filter((a) => /compteur|total/.test(a.code)).length, 0, 'compteurs recalculés');
  assert.ok(panne.boites.trous.some((t) => t.boite === 'altedis' && t.etat === 'panne'));
  assert.ok(L.resumeEtatLMNP(panne).boites_non_lues.some((t) => t.boite === 'altedis'));
  if (casesMail(lue.biens).some((c) => c.etat === 'manque')) { // des cases « mail » manquent cette année (pas en tout début d'année)
    const tres = await avecMemoire(passagesA(now - 400 * J), () => L.etatLMNP('jeton', { an: AN, frais: true }));
    assert.ok(casesMail(tres.biens).some((c) => c.nonVerifie));
    assert.ok(L.resumeEtatLMNP(tres).a_verifier.some((x) => /^non vérifié/.test(x.motif || '')));
  }
  const close = Number(Object.keys(LMNP.anneesCloses)[0]);
  const fermee = await avecMemoire(passagesA(now - 400 * J), () => L.etatLMNP('jeton', { an: close, frais: true }));
  assert.ok(!casesMail(fermee.biens).some((c) => c.nonVerifie), 'année close jamais touchée');
});

test('COL15 écran sociétés (etatGestion, bout en bout) : boîte en panne → manques « mail » récents non vérifiés, motif dans etat_gestion', async () => {
  const { etatGestion } = await import('../api/_gestion.js');
  const now = Date.now();
  const lue = await avecMemoire(passagesA(now - H), () => etatGestion('jeton', { societe: 'fci', an: AN, frais: true }));
  assert.ok(!casesMail(lue.groupes).some((c) => c.nonVerifie));
  const panne = await avecMemoire(passagesA(now - 72 * H), () => etatGestion('jeton', { societe: 'fci', an: AN, frais: true }));
  verifierBorne(casesMail(panne.groupes), now - 72 * H);
  assert.ok(panne.boites.trous.some((t) => t.boite === 'altedis' && t.etat === 'panne'));
  const recompte = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0 };
  for (const g of panne.groupes) for (const d of g.docs) for (const c of d.cases) recompte[c.etat]++;
  for (const k of Object.keys(recompte)) assert.equal(panne.total[k], recompte[k], k);
  if (casesMail(lue.groupes).some((c) => c.etat === 'manque')) {
    const tres = await avecMemoire(passagesA(now - 400 * J), () => etatGestion('jeton', { societe: 'fci', an: AN, frais: true }));
    assert.ok(casesMail(tres.groupes).some((c) => c.nonVerifie));
    assert.ok(lignesEtatGestion(tres, 'a_verifier').some((x) => /^non vérifié : fchelli@altedis\.com/.test(x.motif || '')));
  }
});
