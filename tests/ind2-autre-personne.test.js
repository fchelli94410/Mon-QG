// IND2 (cahier des charges agenda, ligne IND2 ; décision C88) : l'organisation marche pour une AUTRE personne et une AUTRE
// année. Le code de l'organisation (api/, public/) et config/ sont copiés dans un dossier à part ; dans la copie :
//  - réglages de l'organisation VIDES : config/organisation.json = config/organisation.exemple.json, rangement des mails vide
//    (config/tri.json), rangement des pièces sans fournisseurs (config/boites.json › rangement) ;
//  - profil d'une autre personne (jeu INVENTÉ : tests/donnees/ind2-autre-personne.json) ;
//  - horloge mise au 15 mars de (année du jour + 5) : jamais l'année de Franck, quelle que soit la date du test ;
//  - fuseau neutre America/New_York (plan de tests § 1 et RA-2, PO6) ; règles de dates (Pâques, fériés) sur deux années.
// L'appli y fait son travail sur les mails, attentes, tâches et rendez-vous de cette personne (tri, réponse reçue, fermeture
// d'une attente, cœur, agenda de la semaine, brouillon de relance, années des écrans) ; on vérifie qu'elle marche ET qu'aucune
// valeur de Franck (lue dans ses réglages, jamais écrite ici) ni l'année réelle ne sort.
// Sous Windows, aucun lien symbolique (refusé sans droits, EPERM) : node_modules est relié par une JONCTION (permise sans droits) ;
// ailleurs, lien de dossier.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const lireJson = (p) => JSON.parse(readFileSync(path.join(RACINE, p), 'utf8'));
const AN_REEL = new Date().getFullYear();
const AN = AN_REEL + 5;
const DONNEES = JSON.parse(readFileSync(path.join(RACINE, 'tests', 'donnees', 'ind2-autre-personne.json'), 'utf8')
  .replace(/AAAP/g, String(AN - 1)).replace(/AAAA/g, String(AN)));

/** Valeurs de Franck, lues dans SES réglages (jamais écrites ici) : elles ne doivent sortir d'aucun résultat de la copie. */
function valeursDeFranck() {
  const org = lireJson('config/organisation.json');
  const prof = lireJson('config/profil.json');
  const ambigus = new Set(org.motsAmbigus || []);
  const police = String(org.police || '').replace(/\s+\d+(?:[.,]\d+)?\s*$/, '').trim();
  const mots = [org.prenom, org.nom, prof.prenom, prof.nom, prof.nomComplet, ...(org.personnes || []), ...(org.societes || []), ...(org.lieux || []),
    ...(org.fournisseurs || []).filter((m) => !ambigus.has(m)), police].map((x) => String(x || '').trim()).filter((x) => x.length >= 3);
  const adresses = [...((org.adresses || {}).domaines || []), ...((org.adresses || {}).identifiants || []), ...(((prof.adresses || {}).moi) || []),
    (prof.adresses || {}).boite].map((x) => String(x || '').trim().toLowerCase()).filter((x) => x.length >= 3);
  return { mots: [...new Set(mots)], ambigus: [...ambigus], adresses: [...new Set(adresses)], uneAdresse: ((prof.adresses || {}).moi || [])[0] || '' };
}
const plier = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '');
const echapper = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function fuites(texte, v) {
  const t = plier(texte);
  const trouve = [];
  for (const m of v.mots) if (new RegExp(`(?<![\\p{L}\\d])${echapper(plier(m))}(?![\\p{L}\\d])`, 'iu').test(t)) trouve.push('mot de Franck');
  for (const m of v.ambigus) if (new RegExp(`(?<![\\p{L}\\d])${echapper(m)}(?![\\p{L}\\d])`, 'u').test(texte)) trouve.push('mot de Franck (casse exacte)');
  for (const a of v.adresses) if (t.toLowerCase().includes(a)) trouve.push('adresse de Franck');
  if (new RegExp(`(?<!\\d)${AN_REEL}(?!\\d)`).test(texte)) trouve.push(`année réelle ${AN_REEL}`);
  return [...new Set(trouve)];
}

/** Copie de l'appli avec les réglages de l'autre personne ; node_modules relié sans lien symbolique sous Windows. */
function copie(/** @type {string} */ d) {
  for (const x of ['api', 'config', 'public']) cpSync(path.join(RACINE, x), path.join(d, x), { recursive: true, filter: (s) => !s.includes('node_modules') });
  writeFileSync(path.join(d, 'package.json'), readFileSync(path.join(RACINE, 'package.json')));
  if (existsSync(path.join(RACINE, 'node_modules'))) symlinkSync(path.join(RACINE, 'node_modules'), path.join(d, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
  const ecrire = (f, j) => writeFileSync(path.join(d, 'config', f), JSON.stringify(j, null, 1));
  ecrire('organisation.json', lireJson('config/organisation.exemple.json')); // réglages de l'organisation vides
  ecrire('profil.json', DONNEES.profil);
  ecrire('tri.json', DONNEES.trivide);
  const boites = lireJson('config/boites.json');
  ecrire('boites.json', { ...boites, rangement: {} }); // pas d'adresse de rangement ni de fournisseurs
  writeFileSync(path.join(d, 'ind2.json'), JSON.stringify(DONNEES));
  return d;
}

// Programme lancé dans la copie : horloge fixée, puis le travail de l'organisation sur les données de l'autre personne.
const PROGRAMME = `
const Vrai = Date, FIXE = Vrai.UTC(${AN}, 2, 15, 9);
globalThis.Date = class extends Vrai { constructor(...a) { if (a.length) super(...a); else super(FIXE); } static now() { return FIXE; } };
const { readFileSync } = await import('node:fs');
const D = JSON.parse(readFileSync('ind2.json', 'utf8'));
const AUJ = D.aujourdhui, FRANCK = process.env.IND2_ADRESSE || '';
const o = {};
const C = await import('./api/_config.js');
o.identite = { prenom: C.PRENOM, nom: C.NOM_COMPLET, signature: C.SIGNATURE, moi: C.RE_MES_ADRESSES.test(D.profil.adresses.moi[0]), ancienne: FRANCK ? C.RE_MES_ADRESSES.test(FRANCK) : false };
const cal = await import('./api/_calendrier.js');
o.annees = { premiere: cal.PREMIERE_ANNEE, suivie: cal.anneeSuivie(AUJ), demandee: cal.anneeDemandee(null, AUJ), tropVieille: cal.anneeDemandee(String(cal.PREMIERE_ANNEE - 1), AUJ), max: cal.anneeMax(AUJ) };
const dates = await import('./api/_coeur/dates.js');
o.dates = { jour: dates.jourParis(), demain: dates.lireQuand('demain', AUJ).date, le3avril: dates.lireQuand('le 3 avril', AUJ).date, sansAujourdhui: dates.lireQuand('le 20 mars').date };
const RB = await import('./api/_coeur/relanceBrouillon.js');
o.brouillon = { police: RB.nomPolice(), html: RB.htmlBrouillon('Bonjour'), relance: RB.texteParDefaut({ contact: 'Paul Girard', objet: 'devis de la cuisine', nb_relances: 0 }) };
o.semaine = (await import('./api/_coeur/semaine.js')).semaineAVenir({ evenements: D.evenements, relances: D.echeances }, AUJ);
// règles qui dépendent d'une date, sur deux années (plan de tests RA-2) : Pâques, lundi de Pâques, 14 juillet, jour ouvré suivant
o.feries = [${AN}, ${AN + 1}].map((a) => { const p = dates.paques(a); return { paques: p, lundi: dates.estJourOuvre(dates.ajouterJours(p, 1)), juillet: dates.estJourOuvre(a + '-07-14'), apres: dates.joursOuvres(p, 1) }; });
const TE = await import('./api/_tri_envois.js');
const rep =(r) => { const x = TE.reponsePour(r, D.recus); return x ? x.from.emailAddress.address : null; };
o.reponses = { menuiserie: rep(D.attente), amieGmail: rep(D.attenteGmail) };
const F = await import('./api/_fermeture.js');
const v = F.evaluerAttente(D.attente, { mails: D.mailsMemoire, fichiers: [], envoyes: [], aujourdhui: AUJ });
o.attente = { elements: v.elements.map((e) => [e.libelle, e.etat]), fermer: v.fermer, question: v.question, moi: F.estMoi(D.profil.adresses.moi[0]) };
const S = await import('./api/_coeur/sites.js');
o.sites = { noms: S.SITES.map((s) => s.nom), impots: (S.siteDeMail('ne-pas-repondre@dgfip.finances.gouv.fr') || {}).nom || null };
const T = await import('./api/_tri.js');
o.tri = D.recus.map((m) => T.ignorerVeille({ ...m, id: m.conversationId }));
o.nature = (await import('./api/_boite.js')).nature('Relevé de compte de mars');
const { coeur } = await import('./api/_coeur/index.js');
const { baseMemoire } = await import('./api/_coeur/base.js');
const k = coeur({ base: baseMemoire(), aujourdhui: () => AUJ, juge: async () => ({ verdict: 'different', certitude: 90, raison: 'test' }) });
for (const t of D.taches) await k.creerTache({ ...t, source: 'ecran', forcer: true });
const double = await k.creerTache({ ...D.taches[0] });
await k.creerRelance(D.relance);
const R = await import('./api/_coeur/regles.js');
o.coeur = { taches: k.base.tables.qg_taches.map((t) => [t.titre, t.date, t.statut]), double: double.action, relances: k.base.tables.qg_relances.map((r) => [r.objet, r.prochaine, r.statut]),
  journee: R.maJournee({ taches: k.base.tables.qg_taches, relances: k.base.tables.qg_relances, evenements: D.evenements }, AUJ) };
o.organisation = (await import('./api/_reglages_ecran.js')).nOubliePas();
process.stdout.write(JSON.stringify(o), () => process.exit(0));
`;

let SORTIE = /** @type {any} */ (null);
let TEXTE = '';
test.before(() => {
  const d = mkdtempSync(path.join(tmpdir(), 'ind2-')); // copie faite DANS le try : dossier toujours retiré, même si la copie échoue
  try {
    copie(d);
    TEXTE = execFileSync(process.execPath, ['--input-type=module', '-e', PROGRAMME], {
      cwd: d, env: { ...process.env, TZ: 'America/New_York', IND2_ADRESSE: valeursDeFranck().uneAdresse, NODE_OPTIONS: '' }, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
    }).toString();
    SORTIE = JSON.parse(TEXTE);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('IND2 : profil d’une autre personne : son prénom, sa signature, ses adresses ; plus jamais celles de Franck', () => {
  assert.deepEqual(SORTIE.identite, { prenom: 'Lucie', nom: 'Lucie Moreau', signature: 'Lucie Moreau', moi: true, ancienne: false });
  assert.match(SORTIE.brouillon.relance, /^Bonjour Paul,/);
  assert.match(SORTIE.brouillon.relance, /devis de la cuisine/);
  assert.match(SORTIE.brouillon.relance, /\nLucie$/, 'la relance est signée du prénom de l’autre personne');
  assert.equal(SORTIE.attente.moi, true, 'ses propres mails sont reconnus comme les siens');
});

test('IND2 : réglages de l’organisation vides : pas de police imposée, aucun organisme propre à Franck, l’écran tourne', () => {
  assert.equal(SORTIE.brouillon.police, '', 'aucune police inventée');
  assert.equal(SORTIE.brouillon.html, '<div>Bonjour</div><br>');
  assert.deepEqual(SORTIE.sites.noms, ['impots.gouv', 'Ameli', 'la CAF', 'l’ANTAI'], 'seuls les organismes publics communs, sans ceux du réglage de Franck');
  assert.equal(SORTIE.sites.impots, 'impots.gouv');
  assert.equal(SORTIE.nature, 'banque', 'les mots courants suffisent sans liste de fournisseurs');
  assert.equal(SORTIE.organisation, true, 'ligne « N’oublie pas » : valeur de l’exemple');
});

test('IND2 : une autre année : l’année par défaut vient de la date du jour, jamais d’une année écrite', () => {
  assert.equal(SORTIE.dates.jour, `${AN}-03-15`);
  assert.equal(SORTIE.dates.demain, `${AN}-03-16`);
  assert.equal(SORTIE.dates.le3avril, `${AN}-04-03`);
  assert.equal(SORTIE.dates.sansAujourdhui, `${AN}-03-20`, 'sans date donnée : l’année du jour de l’horloge');
  assert.deepEqual(SORTIE.annees.demandee, { an: AN - 1 }, 'en mars, l’année suivie est la précédente');
  assert.equal(SORTIE.annees.suivie, AN - 1);
  assert.ok(Number.isInteger(SORTIE.annees.premiere), 'première année des écrans compta : valeur de la compta, hors périmètre (C88)');
  assert.equal(SORTIE.annees.max, AN + 1);
  assert.ok(SORTIE.annees.tropVieille.erreur, 'une année avant la première est refusée');
});

test('IND2 : ses mails et ses attentes : réponse reçue trouvée, Gmail jamais « même société », attente fermée sur preuve', () => {
  assert.equal(SORTIE.reponses.menuiserie, 'paul.girard@menuiserie-girard.test', 'même fil : la réponse du menuisier');
  assert.equal(SORTIE.reponses.amieGmail, null, 'une autre adresse Gmail ne répond pas à l’attente de l’amie');
  assert.deepEqual(SORTIE.attente.elements, [['devis de la cuisine', 'coche'], ['plan de pose', 'coche']]);
  assert.equal(SORTIE.attente.fermer, true);
  assert.equal(SORTIE.attente.question, null);
});

test('IND2 : ses tâches, ses rendez-vous et son agenda de la semaine', () => {
  assert.deepEqual(SORTIE.coeur.taches.map((t) => t[0]), DONNEES.taches.map((t) => t.titre));
  assert.ok(SORTIE.coeur.taches.every((t) => t[1].startsWith(`${AN}-`) && t[2] === 'ouverte'));
  assert.equal(SORTIE.coeur.double, 'maj', 'la même tâche dite deux fois = une seule ligne');
  assert.deepEqual(SORTIE.coeur.relances, [['Photos du mariage', `${AN}-03-19`, 'ouverte']]);
  assert.ok(JSON.stringify(SORTIE.coeur.journee).includes('Envoyer les photos de la crèche'), 'la tâche du jour est dans sa journée');
  assert.deepEqual(SORTIE.semaine.map((x) => x.jour), [`${AN}-03-18`, `${AN}-03-19`, `${AN}-03-20`], 'rendez-vous et échéances des 7 jours, sans l’annulé ni le lointain');
  assert.match(SORTIE.semaine[1].texte, /Assurance habitation/);
  assert.deepEqual(SORTIE.tri.length, 3);
});

test('IND2 : rien de Franck ni de l’année réelle dans tout ce que l’appli a produit pour l’autre personne', () => {
  const v = valeursDeFranck();
  assert.ok(v.mots.length >= 3 && v.adresses.length >= 1, 'valeurs de Franck lues dans ses réglages (garde contre un test vide)');
  assert.deepEqual(fuites(TEXTE, v), []);
  // la recherche elle-même voit une fuite (garde contre une recherche aveugle)
  assert.ok(fuites(`x ${v.mots[0]} y`, v).length && fuites(`le ${AN_REEL}-01-01`, v).length);
});

test('IND2 : règles de dates sur deux années de l’autre personne (Pâques un dimanche, lundi de Pâques et 14 juillet chômés)', () => {
  assert.equal(SORTIE.feries.length, 2);
  for (const [i, f] of SORTIE.feries.entries()) {
    const a = AN + i;
    assert.ok(f.paques.startsWith(`${a}-`) && f.paques >= `${a}-03-22` && f.paques <= `${a}-04-25`, `Pâques ${a} entre le 22 mars et le 25 avril`);
    assert.equal(new Date(`${f.paques}T12:00:00Z`).getUTCDay(), 0, `Pâques ${a} est un dimanche`);
    assert.equal(f.lundi, false, `lundi de Pâques ${a} chômé`);
    assert.equal(f.juillet, false, `14 juillet ${a} chômé`);
    const mardi = new Date(Date.parse(`${f.paques}T12:00:00Z`) + 2 * 86400000).toISOString().slice(0, 10);
    assert.equal(f.apres, mardi, `jour ouvré après Pâques ${a} : le mardi`);
  }
});
