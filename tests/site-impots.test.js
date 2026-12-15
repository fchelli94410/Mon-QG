// D227 : impots.gouv particulier en lecture seule (pc/site-impots.mjs). SEC3 changée par D223.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { requetePermise, gardeImpots, ouvrirImpots, lectureImpots, etatImpots, surveillerImpots, connecterImpots, prendreImpots, CONSULTER, LECTURES } from '../pc/site-impots.mjs';
import { deSession } from '../pc/profil-session.mjs';
import { validerConfig, adressePermise } from '../pc/sites.mjs';

const P = 'https://cfspart.impots.gouv.fr', I = 'https://cfspart-idp.impots.gouv.fr';

test('D227 : verrou réseau : fermé hors de ce site ; FranceConnect toujours coupé ; http et faux domaines coupés', () => {
  for (const e of ['ferme', 'connexion', 'lecture']) {
    for (const url of ['https://app.franceconnect.gouv.fr/api/v1/authorize', 'http://cfspart.impots.gouv.fr/', 'https://impots.gouv.fr.pirate.com/', 'pas une adresse']) assert.equal(requetePermise({ url, page: true }, e), false, `${e} ${url}`);
  }
  assert.equal(requetePermise({ url: `${P}/` , page: true }, 'ferme'), false);
  assert.equal(requetePermise({ url: `${I}/GetContexte`, methode: 'POST' }, 'connexion'), true);
  assert.equal(requetePermise({ url: `${I}/monprofil-webapp/noAuth/LostPassword`, methode: 'POST' }, 'connexion'), false, 'mot de passe oublié : jamais');
});

test('D227 : connecté = lecture seule : aucun envoi, aucune page de paiement, modification, déclaration ou réclamation', () => {
  for (const methode of ['POST', 'PUT', 'PATCH', 'DELETE']) for (const h of [P, I, 'https://www.impots.gouv.fr']) assert.equal(requetePermise({ url: `${h}/enp/ensu/x.do`, methode }, 'lecture'), false, methode + h);
  assert.deepEqual(LECTURES, ['cfspart.impots.gouv.fr/cfsu/default/compteENSU/flux.ex'], 'une seule adresse : le filtre d’affichage des paiements');
  assert.equal(requetePermise({ url: `${P}/cfsu/default/compteENSU/flux.ex?x=1`, methode: 'POST', page: true, corps: '_eventId=redirection&annee=all' }, 'lecture'), true);
  for (const corps of ['', '_eventId=payer', 'annee=all']) assert.equal(requetePermise({ url: `${P}/cfsu/default/compteENSU/flux.ex`, methode: 'POST', page: true, corps }, 'lecture'), false, corps);
  assert.equal(requetePermise({ url: `${P}/enp/x.do?_eventId=payer` }, 'lecture'), false, 'paramètre de paiement');
  assert.equal(requetePermise({ url: `${P}/cfsu/default/contratENSU/flux.ex`, methode: 'POST', page: true }, 'lecture'), false, 'contrats : pas d’envoi');
  for (const c of ['/stl/satelit.web', '/payer', '/telepaiement/accueil', '/modifierMandat', '/monprofil-webapp/', '/declaration/2042', '/reclamation', '/envoyerMessage', '/resiliation']) assert.equal(requetePermise({ url: P + c, page: true }, 'lecture'), false, c);
  assert.equal(requetePermise({ url: `${P}/enp/accueil.do`, page: true }, 'lecture'), true);
});

test('D227 : clics : deux liens de consultation et le filtre d’affichage, rien d’autre ; texte recopié, numéro fiscal masqué', async () => {
  assert.deepEqual(CONSULTER, ['interpaiements.do', 'paiementimpots.do']);
  const clics = [], choix = [], dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'impots-')), journal = [];
  const l = (nom) => ({ first() { return this; }, waitFor: async () => {}, click: async () => { clics.push(nom); }, selectOption: async (v) => { choix.push(v); }, });
  let texte = 'ancienne vue\nReste à payer : 0 €\nTotal réglé'; const suite = 'Taxes foncières 1234567890123 ou 12 34 567 890 123\nReste à payer : 0 €\nTotal dû Total réglé\n 100 € 100 €';
  const cadre = { url: () => `https://${LECTURES[0]}?a=1`, locator: l, evaluate: async () => texte };
  const page = { on: () => {}, locator: l, waitForTimeout: async () => { if (clics.length === 3 && page.repond) texte = suite; }, frames: () => [cadre], repond: false };
  const o = { log: (t) => journal.push(t), jour: 'J', sortie: dossier }, b = {};
  await prendreImpots(page, { id: 'impotspart' }, b, Date.now() + 1000, o);
  assert.match(b.erreur, /pas lu/, 'filtre sans réponse = erreur au bilan'); assert.equal(fs.readdirSync(dossier).length, 0, 'ancienne vue jamais écrite');
  clics.length = 0; choix.length = 0; page.repond = true;
  await prendreImpots(page, { id: 'impotspart' }, {}, Date.now() + 1000, o);
  assert.deepEqual(clics, [...CONSULTER.map((c) => `a[href="${c}"]:visible`), 'input[type=button][value="Valider"]']); assert.deepEqual(choix, ['all']);
  const t = fs.readFileSync(path.join(dossier, 'impotspart - paiements lus le J.txt'), 'utf8'); assert.match(t, /100 € 100 €/); assert.doesNotMatch(t + journal.join(), /\d{13}|567 890/);
  fs.rmSync(dossier, { recursive: true });
});

const requete = (url, methode = 'GET', type = 'document') => { const r = { fait: null, request: () => ({ url: () => url, method: () => methode, resourceType: () => type, postData: () => null }), continue: () => { r.fait = 'passe'; }, abort: () => { r.fait = 'coupé'; } }; return r; };
const garde = async (...a) => { const r = requete(...a); await gardeImpots(r); return r.fait; };
test('D227 : le verrou suit le site en cours, et le journal ne montre ni requête ni numéro fiscal', async () => {
  const lignes = [];
  ouvrirImpots('orange'); assert.equal(await garde(`${P}/`), 'coupé');
  ouvrirImpots('impotspart', (t) => lignes.push(t)); assert.equal(await garde(`${P}/`), 'passe'); assert.equal(etatImpots(), 'connexion');
  assert.equal(await garde(`${P}/enp/accueilensupres.do`), 'passe'); assert.equal(etatImpots(), 'lecture', 'espace atteint = lecture seule');
  ouvrirImpots('impotspart', (t) => lignes.push(t));
  lectureImpots(); assert.equal(await garde(`${P}/x/1234567890123?jeton=abc`, 'POST', 'fetch'), 'coupé');
  assert.equal(lignes.length, 1); assert.doesNotMatch(lignes[0], /1234567890123|jeton/);
  ouvrirImpots('orange'); assert.equal(await garde(`${P}/`), 'coupé');
});

test('D227 : redirection vers un paiement, FranceConnect ou un autre site : page fermée', () => {
  for (const [url, ferme] of [['https://app.franceconnect.gouv.fr/x', true], [`${P}/stl/satelit.web`, true], ['https://www.payfip.gouv.fr/', true], [`${P}/enp/paiementimpots.do`, false], ['about:blank', false]]) {
    ouvrirImpots('impotspart'); lectureImpots(); let f = null, fermee = false;
    surveillerImpots({ on: (e, g) => { f = g; }, close: async () => { fermee = true; } }); f({ url: () => url });
    assert.equal(fermee, ferme, url);
  }
});
test('D227 : session d’impots.gouv jamais gardée dans le fichier des cookies', () => {
  const c = (domain) => ({ name: 'x', value: 'v', domain, expires: -1 });
  assert.deepEqual(deSession([c('.impots.gouv.fr'), c('cfspart.impots.gouv.fr'), c('.booking.com')]).map((x) => x.domain), ['.booking.com']);
});

// fausse page : état du formulaire ; ce qui est saisi est noté
function faussePage({ apres = 'espace', hote = I } = {}) {
  let etape = 'spi', url = 'about:blank'; const saisi = [];
  const vu = (s) => ({ spi: ['#spi_tmp', '#btnAction'], pwd: ['#pwd_tmp', '#btnAction'], code: ['#code_tmp'], espace: [] }[etape].includes(s));
  const p = { saisi, on: () => {}, url: () => url, goto: async () => { url = `${hote}/oauth2/authorize`; }, waitForTimeout: async () => {},
    locator: (s) => ({ first() { return this; }, isVisible: async () => vu(s), waitFor: async () => { if (!vu(s)) throw new Error('absent'); }, fill: async (v) => { saisi.push([s, v]); },
      click: async () => { if (etape === 'spi') etape = 'pwd'; else if (apres === 'code') etape = 'code'; else if (apres === 'espace') { etape = 'espace'; url = `${P}/enp/`; } } }) };
  return p;
}
const S = { connexion: `${P}/LoginAccess`, domaines: ['impots.gouv.fr'] }, outils = { permis: (u) => adressePermise(u, S.domaines) };
const A = () => ({ identifiant: '0'.repeat(13), motDePasse: 'f'.repeat(4) });
test('D227 : connexion directe ; code demandé = arrêt ; mauvaise page ou mauvais identifiant = rien saisi', async () => {
  const p = faussePage(); const r = await connecterImpots(p, S, Date.now() + 60000, A(), outils);
  assert.equal(r.resultat, 'seul'); assert.deepEqual(p.saisi.map((x) => x[0]), ['#spi_tmp', '#pwd_tmp']); assert.doesNotMatch(r.mode, /0000|ffff/);
  assert.equal((await connecterImpots(faussePage({ apres: 'code' }), S, Date.now() + 60000, A(), outils)).resultat, 'code');
  for (const [message, attendu] of [['Votre mot de passe est incorrect', 'refuse'], ['Service momentanément indisponible', 'page']]) assert.equal((await connecterImpots(faussePage({ apres: 'rien' }), S, Date.now() + 300, A(), { ...outils, modeRefus: async (_, m) => `${m} ; ${message}` })).resultat, attendu, message);
  const q = faussePage({ hote: 'https://ailleurs.fr' }); assert.equal((await connecterImpots(q, S, Date.now() + 60000, A(), outils)).resultat, 'page'); assert.equal(q.saisi.length, 0);
  const m = faussePage(); assert.equal((await connecterImpots(m, S, Date.now() + 60000, { identifiant: 'a@b.fr', motDePasse: 'x' }, outils)).resultat, 'absent'); assert.equal(m.saisi.length, 0);
});

test('D227 : fiche : seule exception à SEC3, jamais la nuit, lecture seule obligatoire', () => {
  const bonne = JSON.parse(fs.readFileSync('pc/sites-factures.json', 'utf8')).sites.find((s) => s.id === 'impotspart');
  assert.equal(bonne.telephone, true); assert.equal(bonne.n, 28); assert.deepEqual(validerConfig({ sites: [bonne] }), []);
  for (const t of [{ lectureSeule: undefined }, { telephone: undefined }, { id: 'autre' }, { domaines: ['impots.gouv.fr', 'franceconnect.gouv.fr'] }, { connexion: 'https://app.franceconnect.gouv.fr/' }]) assert.match(validerConfig({ sites: [JSON.parse(JSON.stringify({ ...bonne, ...t }))] }).join(' '), /SEC3/, JSON.stringify(t));
});
