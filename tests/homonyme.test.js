// Lot homonyme-1 (23/12/2026) : une question n'est jamais fermée à cause du mail d'une autre personne au nom voisin.
// Fausse base qui rend, comme la vraie (qg_chercher), les mails n'ayant qu'UN des mots du nom. Toutes les personnes sont inventées.
import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { brancherGuichet, personneCherchee } from '../api/_coeur/guichet.js';
import { mailDeLaPersonne } from '../api/_coeur/guichetProd.js';
import { RE_MES_ADRESSES } from '../api/_config.js';

const AVANT = { ...process.env }, FETCH = global.fetch;
for (const [nom, v] of [['SUPABASE_URL', 'https://base.test'], ['SUPABASE_SERVICE_KEY', 'k']]) process.env[nom] = v;
const MOI = (readFileSync(new URL('../config/profil.json', import.meta.url), 'utf8').match(/[\w.+-]+@[\w.-]+\.\w+/g) || []).find((a) => RE_MES_ADRESSES.test(a));
after(() => { global.fetch = FETCH; for (const k of Object.keys(process.env)) if (!(k in AVANT)) delete process.env[k]; Object.assign(process.env, AVANT); });

const T = '2026-11-30T12:00:00Z';
let mails, appels, n;
const pli = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const recu = (personnes, h = 1, plus = {}) => { n++; mails.push({ id: 'mail:' + n, source: 'mail_recu', titre: 'Objet ' + n, personnes, quand: new Date(Date.parse(T) - h * 3600000).toISOString(), extrait: '', meta: { conv: 'fil-' + n, mail_id: 'm' + n }, ...plus }); return 'fil-' + n; };
const envoye = (a, h = 1) => recu(`Moi <${MOI}>, ${a}`, h, { source: 'mail_envoye' });
beforeEach(() => {
  mails = []; appels = []; n = 0;
  global.fetch = async (u, o) => {
    assert.match(String(u), /rpc\/qg_chercher/); const c = JSON.parse(o.body); appels.push(c);
    const mots = pli(c.q).split(/[^a-z0-9]+/).filter((w) => w.length > 1);
    return new Response(JSON.stringify(mails.filter((m) => c.sources.includes(m.source) && mots.some((w) => pli(m.personnes + ' ' + m.titre).includes(w))).slice(0, c.limite)));
  };
});
const fil = async (qui, adresse, complet) => ((await mailDeLaPersonne(qui, T, { adresse, complet })) || {}).fil || null;
const AUTRE = 'Marc Delorme <marc@delorme.test>';

test('homonyme : le mail d’une autre personne au même nom n’est jamais retenu, même s’il est plus récent', async () => {
  recu(AUTRE);
  assert.equal(await fil('Alice Delorme'), null);
  const bon = recu(`Alice Delorme <alice@bravo.test>, Moi <${MOI}>`, 20); recu(AUTRE, 0);
  assert.equal(await fil('Alice Delorme'), bon);
  assert.equal(appels[0].limite, 50);
});

test('même personne écrite autrement : majuscules, accents, ordre, trait d’union, virgule, civilité', async () => {
  for (const [demande, affiche] of [['Zoé VERDIÈRE', 'verdiere zoe'], ['Jean-Paul Lefèvre', 'LEFEVRE Jean Paul'], ['Dupont, Jean', '"Jean DUPONT"'], ['Jean Dupont', 'Dupont, Jean'], ['Mme Alice Delorme', 'Alice Delorme'], ['Alice Delorme', 'Maître Alice Delorme']]) {
    mails = []; const f = recu(`${affiche} <x@bravo.test>, Moi <${MOI}>`); assert.equal(await fil(demande), f, demande);
  }
  recu('Mme <x@bravo.test>'); assert.equal(await fil('Mme'), null, 'civilité seule');
});

test('pas la même personne : prénom composé, mot contenu dans un autre, mots répartis sur deux personnes, nom d’un seul mot', async () => {
  for (const [demande, gens] of [['Jean Dupont', 'Jean-Pierre Dupont <jp@bravo.test>'], ['Paul Martin', 'Paul Martinez <p@bravo.test>'], ['Alice Delorme', 'Alice Bravo <a@bravo.test>, ' + AUTRE], ['Delorme', AUTRE]]) {
    mails = []; recu(gens); assert.equal(await fil(demande), null, demande);
  }
  mails = []; const f = recu('BRAVO <contact@bravo.test>'); assert.equal(await fil('Bravo'), f);
});

test('adresse connue : elle décide (parfait homonyme refusé, surnom accepté)', async () => {
  recu('Alice Delorme <autre@charlie.test>');
  assert.equal(await fil('Alice Delorme', 'alice@bravo.test'), null);
  const f = recu('Agence Alice <Alice@Bravo.test>', 5); assert.equal(await fil('Alice Delorme', 'alice@bravo.test'), f);
});

test('parfait homonyme sans adresse connue : deux adresses pour ce nom = question ouverte ; une seule = retenue', async () => {
  const f = recu('Alice Delorme <alice@bravo.test>'); recu('Alice Delorme <ALICE@bravo.test>', 9); assert.equal(await fil('Alice Delorme'), f);
  recu(`Marc Delta <m@delta.test>, Alice Delorme <alice@charlie.test>`, 30); // seulement en copie d'un autre mail : compte quand même
  assert.equal(await fil('Alice Delorme'), null);
});

test('sans nom affiché : prenom.nom@ reconnu ; participant sans adresse ignoré, l’adresse du suivant n’est pas la sienne', async () => {
  let f = recu(`<delorme.alice@bravo.test>, Moi <${MOI}>`); assert.equal(await fil('Alice Delorme'), f);
  mails = []; f = recu('alice.delorme@bravo.test <alice.delorme@bravo.test>'); assert.equal(await fil('Alice Delorme'), f);
  mails = []; recu('Marc Delta, Alice Delorme <alice@bravo.test>');
  assert.equal(await fil('Alice Delorme'), null); assert.equal(await fil('Alice Delorme', 'alice@bravo.test'), null);
});

test('mail reçu : elle est l’expéditeur, pas une copie ; mail envoyé : elle est destinataire ou en copie ; mes adresses ne comptent jamais', async () => {
  recu(`Marc Delta <m@delta.test>, Alice Delorme <alice@bravo.test>`);
  assert.equal(await fil('Alice Delorme'), null); assert.equal(await fil('Alice Delorme', 'alice@bravo.test'), null);
  let f = envoye('Marc Delta <m@delta.test>, Alice Delorme <alice@bravo.test>', 3); assert.equal(await fil('Alice Delorme'), f);
  mails = []; recu(`Alice Delorme <${MOI}>`); envoye(`Alice Delorme <${MOI}>`);
  assert.equal(await fil('Alice Delorme'), null); assert.equal(await fil('Alice Delorme', MOI), null);
});

test('deux fils de la même personne : le plus récent ; au-delà de 36 h, sans date, sans personnes ou liste coupée : rien', async () => {
  recu('Alice Delorme <a@bravo.test>', 9); const f = recu('Alice Delorme <a@bravo.test>', 2); assert.equal(await fil('Alice Delorme'), f);
  mails = []; recu('Alice Delorme <a@bravo.test>', 40); recu('Alice Delorme <a@bravo.test>', 1, { quand: null }); recu(null, 1, { titre: 'Alice Delorme' });
  envoye(Array.from({ length: 9 }, (_, i) => `Personne Inventée ${i} <p${i}@bravo.test>`).join(', ') + ', Alice Delorme <a@bravo.test>');
  assert.equal(await fil('Alice Delorme'), null);
  assert.equal(await fil('', 'a@bravo.test'), null);
});

test('base coupée puis recherche avec moins de mots : l’homonyme est refusé aussi ; base en panne : erreur, jamais un mail', async () => {
  recu(AUTRE); const f = global.fetch;
  global.fetch = async (u, o) => (JSON.parse(o.body).q.split(' ').length > 1 ? new Response('{"code":"57014"}', { status: 500 }) : f(u, o));
  assert.equal(await fil('Alice Delorme'), null); assert.deepEqual(appels.map((x) => x.q), ['delorme']);
  global.fetch = async () => new Response('{}', { status: 500 }); await assert.rejects(fil('Alice Delorme'));
});

test('guichet : nom entier et adresse lus dans la question', () => {
  const de = (note, contact, destinataires) => { const p = personneCherchee(note, { contact, destinataires }); return [p.qui, p.adresse]; };
  assert.deepEqual(de(null, 'Dupont, Jean <Jean@Bravo.test>'), ['Dupont, Jean', 'jean@bravo.test']);
  assert.deepEqual(de('Dupont', 'Dupont, Jean <jean@bravo.test>'), ['Dupont, Jean', 'jean@bravo.test']);
  assert.deepEqual(de(null, 'Paul Alpha, Agence Bravo'), ['Paul Alpha', null]);
  assert.deepEqual(de(null, 'Paul Alpha', [MOI, 'p@alpha.test']), ['Paul Alpha', 'p@alpha.test']);
  assert.deepEqual(de(null, 'Paul Alpha', ['p@alpha.test', 'q@alpha.test']), ['Paul Alpha', null]);
  assert.deepEqual(de('Marc Delta', 'Paul Alpha <p@alpha.test>'), ['Marc Delta', null], 'autre personne notée : pas l’adresse du contact');
  assert.deepEqual(de(null, 'p@alpha.test'), ['p@alpha.test', 'p@alpha.test']);
  assert.deepEqual(de(null, `Paul Alpha <${MOI}>`), ['Paul Alpha', null]);
  assert.deepEqual(de(null, null), ['', null]);
});

test('guichet entier : question fermée par le fil de la bonne personne, laissée ouverte par celui de l’homonyme', async () => {
  const passe = async () => {
    brancherGuichet({ fiches: async () => [], journal: async () => [], noterJournal: async () => null, noterFiche: async () => null, mailDeLaPersonne, filAvance: async () => true });
    try {
      const base = baseMemoire({ qg_relances: [{ id: 'r', genre: 'attente', objet: 'Devis toiture', contact: 'Alice Delorme', statut: 'ouverte', cle: 'a:r' }],
        qg_questions: [{ id: 'q', cle: 'mr:q', statut: 'ouverte', posee_le: '2026-11-30', cree_le: T, choix: ['Oui', 'Non'], texte: 'Même attente que « Devis toiture… » ?', action: { type: 'meme_relance', existant: 'r', donnees: { contact: 'Alice DELORME <alice@bravo.test>' } }, contexte: {} }] });
      await coeur({ base, aujourdhui: () => '2026-12-04' }).guichet().trier({ notion: false });
      return base.tables.qg_questions[0].statut;
    } finally { brancherGuichet(null); }
  };
  recu(AUTRE); recu('Alice Delorme <autre@charlie.test>');
  assert.equal(await passe(), 'ouverte');
  recu('Alice Delorme <alice@bravo.test>', 4);
  assert.equal(await passe(), 'repondue');
});

test('virgule ou précision dans le nom : le même contact est reconnu, avec ou sans adresse', async () => {
  for (const nom of ['De La Tour, Jean', 'Paul Alpha, Agence Bravo', 'DUPONT, Jean (Agence)', 'Le Goff, Anne']) for (const connue of [true, false]) {
    mails = []; const f = recu(`${nom} <j@bravo.test>, Moi <${MOI}>`), p = personneCherchee(null, { contact: nom + (connue ? ' <j@bravo.test>' : '') });
    assert.equal(((await mailDeLaPersonne(p.qui, T, p)) || {}).fil, f, `${nom} ${connue}`);
  }
  mails = []; const f = envoye('Marc Delta, Alice Delorme <alice@bravo.test>'); assert.equal(await fil('Alice Delorme', 'alice@bravo.test'), f, 'mail envoyé : l’adresse suffit');
});

test('heure : jusqu’à 2 h après la question, pas plus ; mail sans fil Outlook ignoré', async () => {
  const f = recu('Alice Delorme <a@bravo.test>', -1.5); recu('Alice Delorme <a@bravo.test>', -3); recu('Alice Delorme <a@bravo.test>', -1.8, { meta: {} });
  assert.equal(await fil('Alice Delorme'), f);
});
