// REL6 (cahier des charges agenda ; spécifications § 4.3 et § 4.10 ; plan de tests REL6) : 20 attentes inventées sur 10 jours
// simulés, faux Outlook (un « preparer » qui note les brouillons, jamais d'envoi) :
//   relance due non préparée = 0 ; brouillon sans relance due = 0 ; doute → 0 brouillon tant que la question est ouverte ;
//   « Non » à la question de doute → brouillon de cette attente seulement, 0 pour une autre (R3) ; source pas à jour → brouillon
//   quand même et « Documents non vérifiés depuis … » (DON2) ; après 2 relances, jamais de 3e brouillon (REL7) ; brouillon jamais envoyé.
// Fausse base en mémoire : aucune vraie donnée. REL1 est simulé : chaque jour, toutes les attentes ouvertes sont « vues » ; celles
// du jeu marquées « trouvée » sont fermées le jour dû (réponse sûre) avant les brouillons, comme dans passerAttentes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { relancesAPreparer, preparerRelancesDues, brouillonApresNon, avertissementDe, preparerUne, CLE } from '../api/_coeur/relancesDues.js';

const JOURS = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'];

// 20 attentes inventées : date due dans les 10 jours (ou avant), quelques échéances, 2 déjà relancées 2 fois, 3 dont la réponse
// est trouvée par REL1 le jour dû, 2 avec un doute (question ouverte), dont une reçoit « Non » le 14/12.
function jeu() {
  const rel = [];
  for (let i = 0; i < 20; i++) {
    rel.push({ id: 'r' + i, objet: `Société ${i} : pièce ${i}`, contact: `Contact ${i} <c${i}@societe${i}.fr>`, statut: 'ouverte', genre: i === 3 || i === 11 ? 'echeance' : 'attente',
      envoye_le: '2026-11-25', prochaine: i === 0 ? '2026-12-03' : JOURS[i % 10], nb_relances: i === 5 || i === 15 ? 2 : 0, version: 1 });
  }
  return rel;
}
const TROUVEES = new Set(['r2', 'r8', 'r14']); // REL1 trouve une réponse sûre le jour dû
const DOUTES = ['r6', 'r16']; // REL1 a un doute : question ouverte
const NON = { id: 'r6', jour: '2026-12-14' }; // Franck répond « Non » à ce doute (due le 13/12)

test('REL6 : 20 attentes sur 10 jours : relance due non préparée = 0, brouillon sans relance due = 0, doute et « Non » respectés', async () => {
  const base = baseMemoire({ qg_relances: jeu() });
  let jour = JOURS[0];
  const k = coeur({ base, aujourdhui: () => jour });
  const brouillons = /** @type {{ id: string, jour: string, prochaine: string }[]} */ ([]);
  const preparer = async (_at, r) => { brouillons.push({ id: r.id, jour, prochaine: r.prochaine }); return { ok: true, id: 'b-' + r.id + '-' + brouillons.length, lien: 'https://outlook.example/b' }; };
  const questions = {};
  for (const id of DOUTES) {
    const r = await base.un('qg_relances', 'id', id);
    questions[id] = (await k.poserQuestion({ cle: `fermeture:${id}:piece`, texte: `Tu as déjà reçu « pièce » de Contact ?`, action: { type: 'fermer_relance', relance: id } })).question.id;
    assert.ok(questions[id], r.objet);
  }
  const manquees = [];
  const horsDue = [];
  for (jour of JOURS) {
    // REL1 : réponse sûre le jour dû → fermée (pas de brouillon)
    for (const r of await base.lire('qg_relances', { statut: 'ouverte' })) if (TROUVEES.has(r.id) && r.prochaine <= jour) await k.fermerRelance(r.id, 'reponse');
    if (jour === NON.jour) {
      const avant = brouillons.length;
      const rep = await k.repondre(questions[NON.id], 'Non');
      assert.equal(rep.resultat.brouillon_relance, NON.id, 'Non à un doute demande le brouillon de cette attente');
      const x = await brouillonApresNon(k, rep.resultat.brouillon_relance, { aujourdhui: jour, at: 'faux', preparer, lireEtat: async () => ({ texte: null }) });
      assert.equal(x.ok, true);
      assert.deepEqual(brouillons.slice(avant).map((b) => b.id), [NON.id], 'un seul brouillon, celui de cette attente (R3)');
    }
    const ouvertes = await base.lire('qg_relances', { statut: 'ouverte' });
    const verifiees = new Set(ouvertes.map((r) => r.id));
    const doutes = new Set((await base.lire('qg_questions', { statut: 'ouverte' })).map((q) => q.action.relance));
    const faitsAvant = new Set(brouillons.map((b) => b.id + '|' + b.prochaine));
    const nAvant = brouillons.length;
    await preparerRelancesDues(k, { aujourdhui: jour, verifiees, at: 'faux', preparer });
    // brouillon sans relance due = 0
    for (const b of brouillons.slice(nAvant)) {
      const r = ouvertes.find((x) => x.id === b.id);
      if (!r || r.genre !== 'attente' || !(r.prochaine <= jour) || doutes.has(r.id) || (r.nb_relances || 0) >= 2) horsDue.push(b);
    }
    // relance due non préparée = 0 (attente ouverte, due, sans doute ouvert, moins de 2 relances)
    for (const r of ouvertes) {
      if (r.genre !== 'attente' || r.prochaine > jour || doutes.has(r.id) || (r.nb_relances || 0) >= 2) continue;
      if (!faitsAvant.has(r.id + '|' + r.prochaine) && !brouillons.slice(nAvant).some((b) => b.id === r.id)) manquees.push({ id: r.id, jour });
    }
    // Franck envoie la relance d'une attente sur deux le lendemain (le tri des mails la compte : nouvelle échéance)
    for (const b of brouillons.filter((x) => x.jour === JOURS[JOURS.indexOf(jour) - 1] && Number(x.id.slice(1)) % 2 === 0)) {
      const r = await base.un('qg_relances', 'id', b.id);
      if (r.statut === 'ouverte' && r.prochaine === b.prochaine) await k.relanceEnvoyee(b.id, jour);
    }
  }
  assert.deepEqual(manquees, [], 'relance due non préparée = 0');
  assert.deepEqual(horsDue, [], 'brouillon sans relance due = 0');
  const paires = brouillons.map((b) => b.id + '|' + b.prochaine);
  assert.equal(new Set(paires).size, paires.length, 'jamais deux brouillons pour la même échéance');
  const ids = new Set(brouillons.map((b) => b.id));
  for (const id of TROUVEES) assert.ok(!ids.has(id), `réponse trouvée (${id}) : pas de brouillon`);
  for (const id of ['r3', 'r11']) assert.ok(!ids.has(id), 'une échéance n’est pas une relance');
  for (const id of ['r5', 'r15']) assert.ok(!ids.has(id), 'après 2 relances : jamais de 3e brouillon (REL7)');
  assert.ok(!ids.has('r16'), 'doute encore ouvert : aucun brouillon');
  assert.deepEqual(brouillons.filter((b) => b.id === 'r6').map((b) => b.jour), [NON.jour], 'doute : rien avant le « Non », puis tout de suite');
  assert.ok(brouillons.length >= 12, `des brouillons ont bien été préparés (${brouillons.length})`);
  const etat = await base.etats(CLE);
  assert.ok(Object.keys(etat).length >= 12 && Object.values(etat).every((e) => e.prochaine && e.lien), 'chaque brouillon est noté (échéance, lien)');
});

test('REL6 : une attente pas encore vue par REL1 aujourd’hui n’a pas de brouillon ; vue → brouillon', () => {
  const r = { id: 'a', statut: 'ouverte', genre: 'attente', prochaine: '2026-12-07', nb_relances: 0 };
  assert.equal(relancesAPreparer({ relances: [r], aujourdhui: '2026-12-07', verifiees: new Set() }).length, 0);
  assert.equal(relancesAPreparer({ relances: [r], aujourdhui: '2026-12-07', verifiees: new Set(['a']) }).length, 1);
  assert.equal(relancesAPreparer({ relances: [{ ...r, prochaine: '2026-12-08' }], aujourdhui: '2026-12-07', verifiees: new Set(['a']) }).length, 0, 'pas encore due');
});

test('REL6 / DON2 : inventaire des documents de plus de 48 h → brouillon quand même, avec « Documents non vérifiés depuis le … »', async () => {
  const base = baseMemoire({ qg_relances: [{ id: 'a', objet: 'X : devis', statut: 'ouverte', genre: 'attente', prochaine: '2026-12-07', nb_relances: 0, version: 1 }] });
  const k = coeur({ base, aujourdhui: () => '2026-12-07' });
  let n = 0;
  const b = await preparerRelancesDues(k, { aujourdhui: '2026-12-07', verifiees: new Set(['a']), at: 'faux', preparer: async () => { n++; return { ok: true, id: 'b1', lien: 'l' }; }, inventaireDu: '2026-12-04' });
  assert.deepEqual([n, b.prepares.length], [1, 1]);
  assert.equal((await base.etats(CLE)).a.avertissement, 'Documents non vérifiés depuis le 04/12');
  assert.equal(avertissementDe('2026-12-06', '2026-12-07'), null, 'inventaire récent : rien à dire');
});

test('REL6 : Outlook injoignable → aucun brouillon noté, refait au passage suivant ; « Non » sur une attente pas due → rien', async () => {
  const base = baseMemoire({ qg_relances: [{ id: 'a', objet: 'X : devis', statut: 'ouverte', genre: 'attente', prochaine: '2026-12-07', nb_relances: 0, version: 1 }, { id: 'p', objet: 'Y : bail', statut: 'ouverte', genre: 'attente', prochaine: '2026-12-20', nb_relances: 0, version: 1 }] });
  const k = coeur({ base, aujourdhui: () => '2026-12-07' });
  const b = await preparerRelancesDues(k, { aujourdhui: '2026-12-07', verifiees: new Set(['a']), at: null, preparer: async () => { throw new Error('jamais appelé'); } });
  assert.equal(b.prepares.length, 0);
  assert.deepEqual(await base.etats(CLE), {});
  let appels = 0;
  const x = await brouillonApresNon(k, 'p', { aujourdhui: '2026-12-07', at: 'faux', preparer: async () => { appels++; return { ok: true }; } });
  assert.deepEqual([x.ok, appels], [true, 0], 'pas due : le brouillon viendra seul le jour dû');
});

test('REL6 : branchements (lecture du code) : passage seul après REL1, « Non » de l’écran et de Claude, brouillon jamais envoyé', () => {
  const lire = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  assert.match(lire('api/_fermeture.js'), /preparerRelancesDues\(k, \{ aujourdhui: jourJ, verifiees, inventaireDu, maintenant, finA: Date\.now\(\) \+ budgetBrouillons \}\)/, 'passerAttentes prépare les brouillons après REL1');
  assert.match(lire('api/_coeur/api.js'), /res\.brouillon_relance\) return \{ ok: true, message: \(await \(await import\('\.\/relancesDues\.js'\)\)\.brouillonApresNon\(c, res\.brouillon_relance/, 'Non (écran et Claude : même action repondre)');
  assert.match(lire('api/_coeur/index.js'), /case 'fermer_relance':\s*\n\s*return !oui \? \{ rien: true, brouillon_relance: action\.relance \}/, 'Non = rien fermé, brouillon demandé');
  const b = lire('api/_coeur/relanceBrouillon.js') + lire('api/_coeur/relancesDues.js');
  assert.doesNotMatch(b, /\/send\b|sendMail/, 'aucun envoi : brouillon seulement');
});

test('relecture G1 : bouton « Préparer la relance » à 8 h puis passage seul à 10 h → un seul brouillon pour l’échéance', async () => {
  const base = baseMemoire({ qg_relances: [{ id: 'a', objet: 'X : devis', statut: 'ouverte', genre: 'attente', prochaine: '2026-12-07', nb_relances: 0, version: 1 }] });
  const k = coeur({ base, aujourdhui: () => '2026-12-07' });
  let n = 0;
  const preparer = async () => { n++; return { ok: true, id: 'b' + n, lien: 'l' }; };
  const r = await base.un('qg_relances', 'id', 'a');
  assert.equal((await preparerUne(k, r, { prep: preparer, jeton: 'faux', aujourdhui: '2026-12-07', par: 'bouton' })).ok, true);
  const b = await preparerRelancesDues(k, { aujourdhui: '2026-12-07', verifiees: new Set(['a']), at: 'faux', preparer });
  assert.deepEqual([n, b.prepares.length], [1, 0], 'le passage seul ne refait pas le brouillon du bouton');
  const api = fs.readFileSync(new URL('../api/_coeur/api.js', import.meta.url), 'utf8');
  const bouton = api.slice(api.indexOf("case 'brouillon_relance'"), api.indexOf("case 'brouillon_reponse'"));
  assert.match(bouton, /preparerAvecMention\(c, r, \{ prep: preparerRelance, jeton: at, aujourdhui: auj, par: 'bouton' \}\)/, 'le bouton écrit la marque de l’échéance');
});

// REL7 (G35, spec § 4.10, plan de tests REL7) : après 2 relances sans réponse → « Tu appelles X pour A ? » (rang 3), jamais de
// 3e brouillon, pas reposée avant 14 jours (13e jour non, 15e oui). Fausse base, guichet sans réseau, données inventées.
test('REL7 : 2 relances sans réponse → « Tu appelles X pour A ? » rang 3 ; 0 troisième brouillon ; 13e jour non, 15e oui', async () => {
  const { brancherGuichet, ouiNon } = await import('../api/_coeur/guichet.js');
  const { rangFile } = await import('../api/_coeur/questionsFile.js');
  const { ajouterJours } = await import('../api/_coeur/dates.js');
  brancherGuichet({ fiches: async () => [], journal: async () => [], filAvance: async () => null, noterJournal: async () => null, noterFiche: async () => null });
  const J = '2026-12-10';
  const horloge = { jour: J };
  const base = baseMemoire();
  const k = coeur({ base, aujourdhui: () => horloge.jour });
  const r = (await k.creerRelance({ objet: 'Facture du chauffe-eau', contact: 'Atelier Exemple <atelier@exemple.fr>', prochaine: J, forcer: true })).relance;
  const fiche = () => base.tables.qg_relances.find((x) => x.id === r.id);
  await base.modifier('qg_relances', r.id, { nb_relances: 2 }, fiche().version);
  // 0 troisième brouillon : l'attente relancée 2 fois n'est jamais à préparer, même due et vue
  assert.deepEqual(relancesAPreparer({ relances: [fiche()], aujourdhui: J, verifiees: new Set([String(r.id)]) }), [], '0 troisième brouillon');
  assert.equal(await k.deciderRelances(), 1);
  const q = base.tables.qg_questions.find((x) => x.cle.startsWith('decider:'));
  assert.equal(rangFile(q, J), 3, 'rang 3 de la file (§ 4.5)');
  assert.equal(ouiNon(q).question, 'Tu appelles Atelier Exemple pour « Facture du chauffe-eau » ?');
  assert.equal(await k.deciderRelances(), 0, 'question ouverte : pas une 2e');
  await k.repondre(q.id, 'Non');
  assert.equal(fiche().statut, 'ouverte', 'Non : l’attente reste');
  assert.equal(fiche().prochaine, ajouterJours(J, 14), 'Non : rien avant 2 semaines');
  const remettreDue = async (jour) => { horloge.jour = jour; await base.modifier('qg_relances', r.id, { prochaine: jour }, fiche().version); };
  await remettreDue(ajouterJours(J, 13));
  assert.equal(await k.deciderRelances(), 0, '13e jour : pas reposée');
  await remettreDue(ajouterJours(J, 15));
  assert.equal(await k.deciderRelances(), 1, '15e jour : reposée');
  const q2 = base.tables.qg_questions.filter((x) => x.cle.startsWith('decider:') && x.statut === 'ouverte')[0];
  await k.repondre(q2.id, 'Oui');
  const appel = base.tables.qg_taches.find((t) => /^Appeler Atelier Exemple pour Facture du chauffe-eau/.test(t.titre));
  assert.ok(appel && appel.date === horloge.jour, 'Oui : tâche du jour « Appeler X pour A »');
  assert.equal(fiche().statut, 'ouverte', 'Oui : l’attente reste');
  assert.deepEqual(relancesAPreparer({ relances: [fiche()], aujourdhui: fiche().prochaine, verifiees: new Set([String(r.id)]) }), [], 'toujours 0 troisième brouillon');
});
