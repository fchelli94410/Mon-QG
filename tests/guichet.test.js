// Guichet unique des questions (décision du 04/12/2026, règles A à G) : aucun réseau, base en mémoire, branchements simulés.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { brancherGuichet, couvre, motsSens, morceauxFiche, depuisCoach } from '../api/_coeur/guichet.js';

const JOUR = '2026-12-04';

// ---------- A : aucun générateur ne contourne le guichet ----------
function fichiers(dir, out = []) {
  for (const n of fs.readdirSync(dir)) {
    const p = path.join(dir, n);
    if (n === 'node_modules' || n.startsWith('.git')) continue;
    if (fs.statSync(p).isDirectory()) fichiers(p, out);
    else if (/\.(js|mjs|cjs|py|ps1|sh)$/.test(n)) out.push(p);
  }
  return out;
}
const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODULES = ['api', 'pc', 'robots', 'outils', '.github'].map((d) => path.join(RACINE, d)).filter((d) => fs.existsSync(d)).flatMap((d) => fichiers(d));

test('A : aucun module n’écrit une question sans passer par le guichet (qg_questions, Coach Notion)', () => {
  assert.ok(MODULES.length > 40, 'les modules sont bien parcourus');
  const fautes = [];
  for (const f of MODULES) {
    const rel = path.relative(RACINE, f).split(path.sep).join('/');
    const s = fs.readFileSync(f, 'utf8');
    const guichet = /api\/_coeur\/guichet(Prod)?\.js$/.test(rel);
    const lignes = s.split('\n');
    lignes.forEach((l, i) => {
      // écriture directe dans la table des questions (insertion), hors de l'écriture brute réservée au guichet
      if (/(inserer|insererOuRetrouver)\(\s*['"]qg_questions['"]/.test(l) && !(rel === 'api/_coeur/index.js' && /async function insererQuestion/.test(lignes.slice(Math.max(0, i - 3), i + 1).join('\n')))) fautes.push(`${rel}:${i + 1} insère dans qg_questions`);
      if (/qg_questions/.test(l) && /method:\s*['"]POST['"]/.test(l)) fautes.push(`${rel}:${i + 1} POST sur qg_questions`);
      // ligne « Coach » créée dans le Journal Notion (les filtres « equals: 'Coach' » ne font que lire)
      if (/name:\s*['"]Coach['"]/.test(l) && !guichet) fautes.push(`${rel}:${i + 1} crée une question Coach dans Notion`);
      if (/insererQuestion/.test(l) && rel !== 'api/_coeur/index.js') fautes.push(`${rel}:${i + 1} utilise l’écriture brute des questions`);
    });
  }
  assert.deepEqual(fautes, []);
  // l'unique fonction poserQuestion du cœur délègue au guichet
  const idx = fs.readFileSync(path.join(RACINE, 'api/_coeur/index.js'), 'utf8');
  assert.match(idx, /const poserQuestion = \(d\) => leGuichet\(\)\.poser\(d\)/);
  assert.equal((idx.match(/insererQuestion\(/g) || []).length, 1, 'insererQuestion n’est appelée que par le guichet (passée en paramètre)');
  // tous les générateurs connus passent par poserQuestion (donc par le guichet) ; api/_dossiers.js n'en est plus un (Coach du matin retiré, RET5, C89)
  const generateurs = MODULES.filter((f) => /poserQuestion\(|questionCoach\(|poserParClaude\(/.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(RACINE, f).split(path.sep).join('/'));
  for (const g of ['api/_coeur/robots.js', 'api/_coeur/revue.js', 'api/_coeur/brouillons.js', 'api/_coeur/index.js', 'api/_souvenirs.js', 'api/_outils_notes.js']) assert.ok(generateurs.includes(g), `${g} passe par le guichet`);
});

test('A : une question posée par n’importe quel générateur porte la marque du guichet (thème, liens, effets)', async () => {
  brancherGuichet({ fiches: async () => [], journal: async () => [], filAvance: async () => null, noterJournal: async () => null, noterFiche: async () => null });
  try {
    const c = coeur({ base: baseMemoire(), aujourdhui: () => JOUR });
    const r = await c.creerRelance({ objet: 'Facture originale', contact: 'Elsan', forcer: true });
    await c.deciderRelances();
    const { question } = await c.poserQuestion({ cle: 'test:x', texte: 'Test ?', action: { type: 'fermer_relance', relance: r.relance.id } });
    assert.ok(question.contexte.theme && question.contexte.lien && Array.isArray(question.contexte.fusion));
  } finally { brancherGuichet(null); }
});

// ---------- B : vérifications ----------
test('B : un morceau « RÉGLÉ » de fiche ne règle que son propre point (Pinel reste ouvert)', () => {
  const fiche = 'Où on en est : ÉTAT AU 03/12. RÉGLÉ (Fideliance 30/11) : PER 3 005 € non déduit des 27 655 € car déjà déduit au bilan FCI ; compte étranger 2025 = Binance seulement ; pertes LMNP reportables confirmées. OUVERT : correction Pinel 7JW 4 340 € de la déclaration 2025 : pas de confirmation écrite (relance 08/12).\n03/12 RÉGLÉ : PER non déduit, Binance seul, pertes LMNP confirmées (mail Fideliance 30/11). Ne plus les redemander.';
  const { regles, ouverts } = morceauxFiche(fiche);
  assert.equal(regles.length, 2);
  assert.equal(ouverts.length, 1);
  const pinel = motsSens('Fideliance a corrigé la déclaration 2025 (Pinel) ?');
  assert.ok(!regles.some((x) => couvre(x, pinel)), 'Pinel n’est pas réglé');
  assert.ok(ouverts.some((x) => couvre(x, motsSens('correction Pinel déclaration'))));
  const per = motsSens('Le PER est-il déjà déduit au bilan FCI ?');
  assert.ok(regles.some((x) => couvre(x, per)), 'le PER est réglé : la question ne serait pas posée');
});

// ---------- Cas réels du 04/12 rejoués ----------
const FICHES = [
  { id: 'fiche-binance', titre: '· Binance : nouveaux frais sur le compte', clos: true, texte: 'Où on en est : 19/11 : Franck choisit de transférer ses cryptos vers Trade Republic.' },
  { id: 'fiche-perso', titre: 'Mes comptes perso (outil compta et impôts)', clos: false, texte: 'Où on en est : ÉTAT AU 03/12. RÉGLÉ (Fideliance 30/11) : PER 3 005 € non déduit des 27 655 € car déjà déduit au bilan FCI ; compte étranger 2025 = Binance seulement ; pertes LMNP reportables confirmées. OUVERT : correction Pinel 7JW 4 340 € de la déclaration 2025 : pas de confirmation écrite (relance 08/12).\nQuestion : Fideliance a confirmé la correction Pinel 2025 ?' },
  { id: 'fiche-lmnp', titre: 'Outils Gestion LMNP', clos: false, texte: 'Où on en est : outil en ligne.' },
  { id: 'fiche-cleerz', titre: 'Cleerz Courbevoie : dégâts + contrat 2027', clos: false, texte: 'Où on en est : le 09/11, Franck a posé des questions à Fabien.' }
];
const coachRow = (id, titre, statut = 'À valider', question = '', quand = '2026-11-27T04:11:00Z') => ({ id, titre, statut, question, resume: '', quand });
const COACH = [
  coachRow('n-lmnp-1', '« RE: LMNP 2025 – charges à ajouter au grand livre (justificatifs joint… » concerne-t-il le sujet « Outils Gestion LMNP » ?'),
  coachRow('n-lmnp-2', 'Ton mail « Re: Dernières Questions 2025 – FCI et ma déclaration » concerne-t-il « Outils Gestion LMNP » ?'),
  coachRow('n-lmnp-3', 'Ton mail « Re: LMNP 2025 – Courbevoie : recette Cleerz de janvier manq… » concerne-t-il « Outils Gestion LMNP » ?'),
  coachRow('n-lmnp-4', 'Ton mail « Re: espace impotgouv pro » concerne-t-il « Outils Gestion LMNP » ?'),
  coachRow('n-cleerz', 'Cleerz Courbevoie : dégâts + contrat 2027 : Fabien a-t-il répondu à ton mail du 09/11 ?', 'À valider', 'dossier:fiche-cleerz'),
  coachRow('n-pinel', 'Mes comptes perso (outil compta et impôts) : Fideliance a corrigé la déclaration 2025 (Pinel) ?', 'À valider', 'dossier:fiche-perso'),
  coachRow('n-binance', '· Binance : nouveaux frais sur le compte : Compte Binance vidé avant le 29/11 ?', 'À valider', 'dossier:fiche-binance'),
  coachRow('n-binance-ancien', '· Binance : nouveaux frais sur le compte : Compte Binance vidé avant le 29/11 ?', 'Traité', 'dossier:fiche-binance', '2026-11-26T07:42:00Z')
];
// les mails des liens : tous déjà répondus (le fil a avancé) ou envoyés par Franck
const MAILS = {
  'RE: LMNP 2025 – charges à ajouter au grand livre (justificatifs joint': { id: 'm-charges', fil: 'fil-charges', envoye: false, quand: '2026-11-28T09:00:00Z', de: 'Vanessa SOUBRIER' }
};

function monde({ filsAvances = new Set(['fil-charges', 'fil-v1', 'fil-v2', 'fil-s1', 'fil-s2', 'fil-binance']) } = {}) {
  const journal = [];
  const fichesNotees = [];
  const coach = COACH.map((x) => ({ ...x }));
  brancherGuichet({
    fiches: async () => FICHES,
    journal: async () => [],
    filAvance: async (fil) => filsAvances.has(fil),
    mailParObjet: async (o) => MAILS[Object.keys(MAILS).find((k) => k.startsWith(o.slice(0, 30)))] || null,
    noterJournal: async (l) => { journal.push(l); return 'j' + journal.length; },
    noterFiche: async (id, e) => { fichesNotees.push({ id, ...e }); return true; },
    coachNotion: async () => coach,
    coachNotionTraiter: async (id, raison) => { const x = coach.find((y) => y.id === id); x.statut = 'Traité'; x.raison = raison; return true; },
    repondreDossier: async () => ({ ok: true })
  });
  return { journal, fichesNotees, coach };
}
// état de l'accueil le 04/12 au matin : 5 questions Mon QG ouvertes (réécrites telles qu'elles étaient dans la base)
function base0412() {
  const relances = [
    { id: 'r-vanessa', genre: 'attente', objet: 'Fideliance : FEC 2025, accusé de dépôt liasse LMNP corrigée, contrat Pennylane FCI, réponses impôts perso', contact: 'Vanessa Soubrier (Fideliance)', statut: 'ouverte', cle: 'a:v', prochaine: '2026-12-08' },
    { id: 'r-marie', genre: 'attente', objet: 'Fideliance : abandons FCI (1 800 €) et validation des baux des bureaux', contact: 'Marie Soubise (Fideliance)', statut: 'ouverte', cle: 'a:m', prochaine: '2026-12-08' }
  ];
  const taches = [{ id: 't-binance', titre: 'Vider le compte Binance avant le 29/11', statut: 'ouverte', date: '2026-11-28', dossier_id: 'fiche-binance', cle: 't:b' }];
  const mr = (id, existant, contact, objet, fil) => ({ id, cle: 'meme_relance:' + id, statut: 'ouverte', posee_le: '2026-12-03', cree_le: '2026-12-03T10:00:00Z', choix: ['Oui', 'Non'], texte: `${contact} : « ${objet} », c'est la même attente ?`,
    action: { type: 'meme_relance', existant, donnees: { contact, objet, conversation_id: fil, envoye_a_instant: '2026-12-03T09:00:00Z' } } });
  const questions = [
    mr('q-v1', 'r-vanessa', 'Vanessa SOUBRIER', 'Confirmation du solde du compte Courbevoie', 'fil-v1'),
    mr('q-v2', 'r-vanessa', 'Vanessa SOUBRIER', 'Espace impots.gouv pro : création bloquée', 'fil-v2'),
    mr('q-s1', 'r-marie', 'Madame Soubise', 'Abandons FCI : pièces', 'fil-s1'),
    mr('q-s2', 'r-marie', 'Marie SOUBISE', 'Baux des bureaux', 'fil-s2'),
    { id: 'q-envoi', cle: 'envoi-tache:x', statut: 'ouverte', posee_le: '2026-12-01', cree_le: '2026-12-01T10:00:00Z', choix: ['Oui, j’attends sa réponse', 'Oui', 'Non'], texte: 'Vider le compte Binance avant le 29/11 : Ton mail à Marie SOUBISE (« Re: Dernières Questions 2025 – FCI et m… ») la règle-t-il ?',
      action: { type: 'envoi_regle_tache', tache: 't-binance', relance: { objet: 'Re: Dernières Questions 2025 – FCI et ma déclaration', contact: 'Marie SOUBISE', conversation_id: 'fil-binance', envoye_a_instant: '2026-12-01T09:00:00Z' } } }
  ];
  return baseMemoire({ qg_relances: relances, qg_taches: taches, qg_questions: questions });
}

test('Cas réels du 04/12 : 14 questions ouvertes → seules restent celles sans réponse écrite (Pinel, Cleerz)', async () => {
  const m = monde();
  try {
    const base = base0412();
    const c = coeur({ base, aujourdhui: () => JOUR });
    const avant = base.tables.qg_questions.filter((q) => q.statut === 'ouverte').length + m.coach.filter((x) => x.statut === 'À valider').length;
    assert.equal(avant, 12, '5 questions Mon QG + 7 du Coach encore « À valider » dans ce jeu');
    const b = await c.guichet().trier({ notion: true, budgetMs: 60000 });
    const restent = b.ouvertes.map((q) => q.texte);
    assert.equal(restent.length, 2, 'restent : ' + restent.join(' | '));
    assert.ok(restent.some((t) => /Pinel/.test(t)), 'Pinel : aucun mail ne confirme la correction → la question reste');
    assert.ok(restent.some((t) => /Fabien a-t-il répondu/.test(t)), 'Cleerz : aucune trace écrite → la question reste');
    // Binance (sujet clos, même question déjà traitée), Soubrier / Soubise (fils déjà répondus), liens LMNP (mails répondus ou envoyés)
    for (const re of [/Binance vidé/, /charges à ajouter/, /espace impotgouv/, /Dernières Questions 2025 – FCI et ma déclaration » concerne/]) {
      assert.ok(b.fermees.some((f) => re.test(f.texte)), 'close seule : ' + re);
    }
    assert.equal(base.tables.qg_questions.filter((q) => /^q-[vs]/.test(q.id) && q.statut === 'ouverte').length, 0, 'plus aucune « Même attente que… »');
    assert.equal(base.tables.qg_questions.find((q) => q.id === 'q-envoi').statut, 'repondue', '« Ton mail à Marie SOUBISE la règle-t-il ? » : close (sujet Binance clos)');
    // une ligne au journal dit pourquoi, pour chacune
    assert.ok(m.journal.length >= b.fermees.length);
    assert.ok(m.journal.every((l) => /Question close seule/.test(l.titre) && l.resume.length > 5));
    // le Journal Notion ne garde plus aucune question ouverte
    assert.equal(m.coach.filter((x) => x.statut === 'À valider').length, 0);
  } finally { brancherGuichet(null); }
});

test('C : deux questions pour la même attente (mêmes mails de Vanessa) = une seule ; la réponse vaut pour les deux', async () => {
  monde({ filsAvances: new Set() });
  try {
    const base = baseMemoire({ qg_relances: [{ id: 'r1', genre: 'attente', objet: 'Fideliance : FEC 2025', contact: 'Vanessa Soubrier', statut: 'ouverte', cle: 'a:1' }] });
    const c = coeur({ base, aujourdhui: () => JOUR });
    const a = await c.poserQuestion({ cle: 'mr:1', texte: 'Même attente ? (1)', action: { type: 'meme_relance', existant: 'r1', donnees: { contact: 'Vanessa SOUBRIER', objet: 'Solde Courbevoie', conversation_id: 'f1' } } });
    const b = await c.poserQuestion({ cle: 'mr:2', texte: 'Même attente ? (2)', action: { type: 'meme_relance', existant: 'r1', donnees: { contact: 'Vanessa SOUBRIER', objet: 'Espace pro', conversation_id: 'f2' } } });
    assert.equal(a.nouvelle, true);
    assert.equal(b.fusionnee, true);
    assert.equal(base.tables.qg_questions.filter((q) => q.statut === 'ouverte').length, 1);
    await c.repondre(a.question.id, 'Oui');
    assert.equal(base.tables.qg_questions.filter((q) => q.statut === 'ouverte').length, 0);
    assert.equal(base.tables.qg_questions.find((q) => q.cle === 'mr:2').statut, 'repondue', 'la question rattachée a la même réponse');
  } finally { brancherGuichet(null); }
});

// ---------- D, E : affichage (exigence QUE1 du cahier agenda : une seule question à la fois) ----------
test('D, E : une seule question visible, la plus urgente, avec qui / objet / date et ce que Oui et Non déclenchent', async () => {
  monde({ filsAvances: new Set() });
  const api = await import('../api/_coeur/api.js');
  const projets = api.lecteurs.projets;
  api.lecteurs.projets = async () => [];
  try {
    const base = baseMemoire({ qg_relances: [{ id: 'r1', genre: 'attente', objet: 'Facture originale', contact: 'Elsan', statut: 'ouverte', cle: 'a:1', prochaine: '2026-12-10' }, { id: 'r2', genre: 'attente', objet: 'Taxe habitation', contact: 'SIP Arles', statut: 'ouverte', cle: 'a:2', prochaine: '2026-12-05' }] });
    const c = coeur({ base, aujourdhui: () => JOUR, qui: 'ecran' });
    await c.poserQuestion({ cle: 'rep:1', texte: 'Elsan a écrit « Votre facture » : c’est la réponse pour « Facture originale » ?', action: { type: 'fermer_relance', relance: 'r1' }, contexte: { qui: 'Elsan', objet: 'Votre facture', quand: '2026-12-03T13:05:00Z', echeance: '2026-12-10' } });
    await c.poserQuestion({ cle: 'rep:2', texte: 'Ornella Fournier a écrit « Votre réclamation » : c’est la réponse pour « Taxe habitation » ?', action: { type: 'fermer_relance', relance: 'r2' }, contexte: { qui: 'Ornella Fournier', objet: 'Votre réclamation', quand: '2026-12-02T09:30:00Z', echeance: '2026-12-05' } });
    await c.poserQuestion({ cle: 'objectif:1', texte: 'Objectif de fin : « Taxe payée au bon montant » ?', action: { type: 'objectif_projet', projet: 'p1', texte: 'Taxe payée' } });
    api.remettreTriAZero();
    const v = await api.lireVue('jour', {}, c);
    assert.equal(v.questions.length, 1, 'une seule question à l’écran');
    assert.equal(v.questions_en_attente, 2, 'les autres attendent');
    const q = v.questions[0];
    assert.equal(q.qui, 'Ornella Fournier', 'la plus urgente d’abord (échéance du 05/12)');
    assert.equal(q.objet, 'Votre réclamation');
    assert.equal(q.quand, '02/12 à 10 h 30', 'date et heure de Paris');
    assert.match(q.oui, /je ne surveille plus ce dossier/);
    assert.match(q.non, /continue de surveiller/);
    // l'écran affiche ces informations
    const js = fs.readFileSync(path.join(RACINE, 'public/jour.js'), 'utf8');
    assert.match(js, /qs\.slice\(0, 1\)\.map\(questionHTML\)/, 'l’écran ne dessine qu’une question');
    for (const champ of ['q.qui', 'q.objet', 'q.quand', 'q.oui', 'q.non']) assert.ok(js.includes(champ), 'l’écran montre ' + champ);
    // après la réponse, la suivante apparaît
    await api.agir({ action: 'repondre', id: q.id, choix: 'Non' }, c);
    api.remettreTriAZero();
    const v2 = await api.lireVue('jour', {}, c);
    assert.equal(v2.questions.length, 1);
    assert.equal(v2.questions[0].qui, 'Elsan');
    assert.equal(v2.questions_en_attente, 1);
  } finally { api.lecteurs.projets = projets; brancherGuichet(null); }
});

// ---------- F, G : réponse enregistrée, jamais reposée ----------
test('F, G : après une réponse, journal + fiche « RÉGLÉ » ; relancer le tri ou reposer la question ne la fait pas revenir', async () => {
  const m = monde({ filsAvances: new Set() });
  try {
    const base = baseMemoire();
    const c = coeur({ base, aujourdhui: () => JOUR });
    const d = depuisCoach(COACH.find((x) => x.id === 'n-pinel'));
    const p = await c.poserQuestion(d);
    assert.equal(p.nouvelle, true, 'Pinel : pas de réponse écrite, la question est posée');
    await c.repondre(p.question.id, 'Oui');
    assert.ok(m.journal.some((l) => l.type === 'Décision' && /Pinel/.test(l.titre) && /Oui/.test(l.titre)), 'réponse notée au journal');
    const f = m.fichesNotees.find((x) => x.id === 'fiche-perso');
    assert.ok(f && f.regle && /^RÉGLÉ 04\/12 : /.test(f.ligne), 'fiche passée en « RÉGLÉ 04/12 : … »');
    // non-retour : le tri relancé ne rouvre rien ; la même question (autre clé, même sujet) n'est pas reposée
    const b = await c.guichet().trier({ notion: false, budgetMs: 60000 });
    assert.equal(b.ouvertes.length, 0);
    const encore = await c.poserQuestion({ ...d, cle: 'coach:fiche-perso:2026-12-11' });
    assert.ok(!encore.nouvelle && encore.evitee, 'même question déjà répondue : pas reposée');
    assert.equal(base.tables.qg_questions.filter((q) => q.statut === 'ouverte').length, 0);
  } finally { brancherGuichet(null); }
});

test('F : une réponse donnée à Claude (maj_dossier, retenir, noter_journal) ferme la question correspondante', async () => {
  monde({ filsAvances: new Set() });
  try {
    const base = baseMemoire();
    const c = coeur({ base, aujourdhui: () => JOUR });
    const p = await c.poserQuestion(depuisCoach(COACH.find((x) => x.id === 'n-pinel')));
    const autre = await c.poserQuestion(depuisCoach(COACH.find((x) => x.id === 'n-cleerz')));
    // un fait sans rapport ne ferme rien
    assert.equal((await c.guichet().fermerParClaude({ texte: 'Rendez-vous chez le dentiste confirmé jeudi' })).length, 0);
    const f = await c.guichet().fermerParClaude({ dossier: 'fiche-perso', texte: 'RÉGLÉ 04/12 : Fideliance a confirmé par mail la correction de la déclaration 2025 (Pinel 7JW).' });
    assert.equal(f.length, 1);
    assert.equal(base.tables.qg_questions.find((q) => q.id === p.question.id).statut, 'repondue');
    assert.equal(base.tables.qg_questions.find((q) => q.id === autre.question.id).statut, 'ouverte', 'l’autre question reste');
    // id nommé (noter_journal regle_coach) avec la réponse de Franck
    const g = await c.guichet().fermerParClaude({ ids: [autre.question.id], reponse: 'Non' });
    assert.equal(g.length, 1);
    assert.equal(base.tables.qg_questions.find((q) => q.id === autre.question.id).reponse, 'Non');
  } finally { brancherGuichet(null); }
});

test('B : la réponse déjà au journal ou un point RÉGLÉ sur la fiche empêche la question', async () => {
  const journal = [{ id: 'j1', titre: 'Fideliance a confirmé la correction Pinel de la déclaration 2025', texte: 'Type : Décision', quand: '2026-12-04T08:00:00Z', fiche_id: 'notion:fiche-perso', type: 'Décision' }];
  brancherGuichet({ fiches: async () => FICHES, journal: async () => journal, filAvance: async () => null, noterJournal: async () => null, noterFiche: async () => null });
  try {
    const c = coeur({ base: baseMemoire(), aujourdhui: () => JOUR });
    const p = await c.poserQuestion(depuisCoach(COACH.find((x) => x.id === 'n-pinel')));
    assert.ok(p.evitee && /journal/.test(p.evitee.raison), 'réponse trouvée au journal');
    const per = await c.poserQuestion({ cle: 'per', texte: 'Mes comptes perso (outil compta et impôts) : le PER est-il déjà déduit au bilan FCI ?', action: { type: 'coach_dossier', dossier: 'fiche-perso' }, contexte: { dossier_id: 'fiche-perso' } });
    assert.ok(per.evitee && /RÉGLÉ/.test(per.evitee.raison), 'point marqué RÉGLÉ : jamais rouvert');
  } finally { brancherGuichet(null); }
});

test('G sans excès : un rendez-vous ou une décision qui revient exprès (R5) est reposé ; jamais bloqué par une ancienne réponse', async () => {
  monde({ filsAvances: new Set() });
  try {
    const base = baseMemoire();
    const c = coeur({ base, aujourdhui: () => JOUR });
    const a = await c.poserQuestion({ cle: 'rdv:m1:nouveau:2026-12-05:11:00', texte: 'Dentiste : Ajouter à l’agenda le 05/12 à 11 h ?', action: { type: 'creer_rdv', rdv: { titre: 'Dentiste', jour: '2026-12-05' } } });
    await c.repondre(a.question.id, 'Non');
    const b = await c.poserQuestion({ cle: 'rdv:m2:nouveau:2027-01-09:11:00', texte: 'Dentiste : Ajouter à l’agenda le 05/12 à 11 h ?', action: { type: 'creer_rdv', rdv: { titre: 'Dentiste', jour: '2027-01-09' } } });
    assert.equal(b.nouvelle, true, 'autre mail, autre rendez-vous : la question est posée');
  } finally { brancherGuichet(null); }
});

test('B : question ancienne sans mail noté (« Même attente que… ? ») : le mail de la personne est retrouvé, fil avancé → close', async () => {
  brancherGuichet({ fiches: async () => [], journal: async () => [], noterJournal: async () => null, noterFiche: async () => null,
    mailDeLaPersonne: async (qui) => (/Soubrier/i.test(qui) ? { id: 'm-v', fil: 'fil-v', quand: '2026-11-30T11:37:00Z', objet: 'Re: espace impotgouv pro' } : null),
    filAvance: async (fil) => fil === 'fil-v' });
  try {
    const base = baseMemoire({
      qg_relances: [{ id: 'r-v', genre: 'attente', objet: 'Fideliance : FEC 2025', contact: 'Vanessa Soubrier', statut: 'ouverte', cle: 'a:v' }],
      qg_questions: [{ id: 'q-old', cle: 'mr:old', statut: 'ouverte', posee_le: '2026-11-30', cree_le: '2026-11-30T12:47:00Z', choix: ['Oui', 'Non'],
        texte: 'Même attente que « Fideliance : FEC 2025… » ?', action: { type: 'meme_relance', existant: 'r-v', donnees: { contact: 'Vanessa SOUBRIER <v.s@exemple.fr>' } }, contexte: {} }]
    });
    const c = coeur({ base, aujourdhui: () => JOUR });
    const b = await c.guichet().trier({ notion: false });
    assert.equal(base.tables.qg_questions.find((q) => q.id === 'q-old').statut, 'repondue');
    assert.equal(b.ouvertes.length, 0);
  } finally { brancherGuichet(null); }
});

test('B : un rendez-vous déjà passé n’est plus demandé (OK / Annuler)', async () => {
  const { presenter } = await import('../api/_coeur/api.js');
  const q = { id: 'r', texte: 'Foot : Ajouté à l’agenda le 01/12 à 19 h', choix: ['OK', 'Annuler'], action: { type: 'rdv_ajoute', rdv: { titre: 'Foot', jour: '2020-12-01' } }, contexte: {} };
  assert.equal(presenter(q, { taches: [], relances: [] }).inutile, true);
  const futur = { ...q, action: { type: 'rdv_ajoute', rdv: { titre: 'Foot', jour: '2099-12-01' } } };
  assert.ok(!presenter(futur, { taches: [], relances: [] }).inutile);
});

test('F : « ne plus demander » dit à Claude sur un sujet ferme toutes ses questions', async () => {
  brancherGuichet({ fiches: async () => [{ id: 'f-cleerz', titre: 'Cleerz Courbevoie : dégâts + contrat 2027', clos: false, texte: '' }], journal: async () => [], filAvance: async () => null, noterJournal: async () => null, noterFiche: async () => null });
  try {
    const base = baseMemoire({ qg_questions: [{ id: 'q-c', cle: 'coach:c', statut: 'ouverte', posee_le: '2026-11-27', cree_le: '2026-11-27T04:11:00Z', choix: ['Oui', 'Non'],
      texte: 'Cleerz Courbevoie : dégâts + contrat 2027 : Fabien a-t-il répondu à ton mail du 09/11 ?', action: { type: 'coach_dossier', dossier: 'f-cleerz' }, contexte: { dossier_id: 'f-cleerz' } }] });
    const c = coeur({ base, aujourdhui: () => JOUR });
    const f = await c.guichet().fermerParClaude({ dossier: 'f-cleerz', texte: 'RÉGLÉ 04/12 : Franck : je l’ai déjà dit, ne plus demander.' });
    assert.equal(f.length, 1);
    assert.equal(base.tables.qg_questions[0].statut, 'repondue');
  } finally { brancherGuichet(null); }
});

test('B : « Ton mail à X règle-t-il cette tâche ? » sans aucun mot commun est fermée (rapprochement absurde)', async () => {
  const { sansRapport } = await import('../api/_coeur/guichet.js');
  assert.equal(sansRapport('Créer mes deux comptes Amazon', 'RE: espace impotgouv pro Vanessa SOUBRIER'), true);
  assert.equal(sansRapport('Vider le compte Binance avant le 29/11', 'Re: Binance : frais Marie SOUBISE'), false);
  brancherGuichet({ fiches: async () => [], journal: async () => [], filAvance: async () => null, noterJournal: async () => null, noterFiche: async () => null });
  try {
    const base = baseMemoire({ qg_taches: [{ id: 't-a', titre: 'Créer mes deux comptes Amazon', statut: 'ouverte' }],
      qg_questions: [{ id: 'q-a', cle: 'envoi-tache:m:t-a', statut: 'ouverte', posee_le: '2026-12-03', cree_le: '2026-12-03T10:35:00Z', choix: ['Oui, j’attends sa réponse', 'Oui', 'Non'],
        texte: 'Créer mes deux comptes Amazon : Ton mail à Vanessa SOUBRIER (« RE: espace impotgouv pro ») la règle-t-il ?',
        action: { type: 'envoi_regle_tache', tache: 't-a', relance: { objet: 'RE: espace impotgouv pro', contact: 'Vanessa SOUBRIER <v.s@exemple.fr>' } }, contexte: {} }] });
    const c = coeur({ base, aujourdhui: () => JOUR });
    await c.guichet().trier({ notion: false });
    assert.equal(base.tables.qg_questions[0].statut, 'repondue');
  } finally { brancherGuichet(null); }
});

test('B : « même chose que… ? » entre deux tâches sans aucun mot commun est fermée ; avec un mot commun, elle reste', async () => {
  brancherGuichet({ fiches: async () => [], journal: async () => [], filAvance: async () => null, noterJournal: async () => null, noterFiche: async () => null });
  try {
    const base = baseMemoire({
      qg_taches: [{ id: 't1', titre: 'Mettre les mots de passe des sites dans l’outil LMNP', statut: 'ouverte' }, { id: 't2', titre: 'Décider l’organisation des comptes bunq (LMNP)', statut: 'ouverte' },
        { id: 't3', titre: 'Facture Saur Arles', statut: 'ouverte' }, { id: 't4', titre: 'Payer la facture Saur', statut: 'ouverte' }],
      qg_relances: [{ id: 'r1', genre: 'attente', objet: 'Confirmation de fuite radiateur', contact: 'Kimberly', statut: 'ouverte', cle: 'a:k' }],
      qg_questions: [
        { id: 'qa', cle: 'x:a', statut: 'ouverte', posee_le: JOUR, cree_le: '2026-12-03T14:47:00Z', choix: ['Oui', 'Non'], texte: 'Même chose ?', action: { type: 'reunir_taches', garder: 't2', retirer: 't1' }, contexte: {} },
        { id: 'qb', cle: 'x:b', statut: 'ouverte', posee_le: JOUR, cree_le: '2026-12-03T14:48:00Z', choix: ['Oui', 'Non'], texte: 'Kimberly a écrit « Re: Please park properly in space 29 » : c’est la réponse ?', action: { type: 'fermer_relance', relance: 'r1', mail: 'm' }, contexte: { objet: 'Re: Please park properly in space 29 (red car).' } },
        { id: 'qc', cle: 'x:c', statut: 'ouverte', posee_le: JOUR, cree_le: '2026-12-03T14:49:00Z', choix: ['Oui', 'Non'], texte: 'Même chose ?', action: { type: 'reunir_taches', garder: 't3', retirer: 't4' }, contexte: {} }
      ] });
    const c = coeur({ base, aujourdhui: () => JOUR });
    await c.guichet().trier({ notion: false });
    const st = (id) => base.tables.qg_questions.find((q) => q.id === id).statut;
    assert.equal(st('qa'), 'repondue'); assert.equal(st('qb'), 'ouverte', 'même personne : peut être la réponse, demandé'); assert.equal(st('qc'), 'ouverte');
    assert.equal(base.tables.qg_relances[0].statut, 'ouverte', 'l’attente reste suivie');
  } finally { brancherGuichet(null); }
});

test('B : deux tâches qui ne partagent qu’un nom de plateforme (Airbnb) n’ont pas de rapport', async () => {
  const { sansRapport } = await import('../api/_coeur/guichet.js');
  assert.equal(sansRapport('Envoie un message à Nicolas pour l’arrivée (Airbnb)', 'Valider enregistrement Airbnb Saint-Maurice'), true);
  assert.equal(sansRapport('Envoie un message à Nicolas pour l’arrivée (Airbnb)', 'Arrivée de Nicolas samedi'), false);
});

test('Oui / Non seulement : une question à plusieurs boutons devient une question fermée claire ; Oui et Non mènent au bon choix', async () => {
  brancherGuichet({ fiches: async () => [], journal: async () => [], filAvance: async () => null, noterJournal: async () => null, noterFiche: async () => null });
  try {
    const base = baseMemoire({ qg_relances: [{ id: 'r1', genre: 'attente', objet: 'Avenant prévoyance', contact: 'Mme Gaspard', statut: 'ouverte', cle: 'a:g', prochaine: '2026-12-01', nb_relances: 2 }] });
    const c = coeur({ base, aujourdhui: () => JOUR });
    const p = await c.poserQuestion({ cle: 'decider:r1', texte: 'Mme Gaspard n’a pas répondu : on fait quoi ?', choix: ['Relancer encore', 'Appeler', 'Attendre 2 semaines', 'Abandonner'],
      action: { type: 'decider_relance', relance: 'r1', qui: 'Mme Gaspard', objet: 'Avenant prévoyance' } });
    assert.deepEqual(p.question.choix, ['Oui', 'Non']);
    const { presenter } = await import('../api/_coeur/api.js');
    const v = presenter(p.question, { taches: [], relances: base.tables.qg_relances });
    assert.deepEqual(v.choix, ['Oui', 'Non']);
    assert.match(v.sous, /\?$/);
    assert.match(v.non, /2 semaines/);
    await c.repondre(p.question.id, 'Non');
    assert.equal(base.tables.qg_relances[0].prochaine, '2026-12-18', 'Non = attendre 2 semaines (rien n’est abandonné)');
    // une ancienne question déjà en base (OK / Annuler) est montrée en Oui / Non
    const vieille = { id: 'v', texte: 'Foot : Ajouté à l’agenda le 01/12', choix: ['OK', 'Annuler'], action: { type: 'rdv_ajoute', rdv: { titre: 'Foot', jour: '2099-01-01' } }, contexte: { titre: 'Foot', sous: 'Ajouté à l’agenda le 01/01 à 19 h' } };
    const vv = presenter(vieille, { taches: [], relances: [] });
    assert.deepEqual(vv.choix, ['Oui', 'Non']);
    assert.match(vv.sous, /Je le garde dans l’agenda \?/);
  } finally { brancherGuichet(null); }
});

// 04/12 (fermeture automatique) : la question « c'est la réponse pour… ? » d'une attente fermée seule n'est jamais montrée.
test('B : attente déjà fermée (fermeture automatique) → sa question est traitée seule, jamais montrée', async () => {
  brancherGuichet({ fiches: async () => [], journal: async () => [], filAvance: async () => null, noterJournal: async () => null, noterFiche: async () => null });
  try {
    const c = coeur({ base: baseMemoire(), aujourdhui: () => JOUR });
    const r = await c.creerRelance({ objet: 'Fideliance : FEC 2025, accusé de dépôt', contact: 'Vanessa Soubrier', forcer: true });
    const { question } = await c.poserQuestion({ cle: 'fermeture:test', texte: 'Fichier « FEC 2025 » le 02/12 : ça règle « FEC 2025 » ?', action: { type: 'fermer_relance', relance: r.relance.id } });
    assert.equal(question.statut, 'ouverte');
    await c.fermerRelance(r.relance.id, 'reponse');
    const b = await c.guichet().trier({ notion: false, budgetMs: 60000 });
    assert.ok(b.fermees.some((x) => x.raison === 'attente déjà fermée'), JSON.stringify(b.fermees));
    assert.ok(!b.ouvertes.some((x) => x.id === question.id));
  } finally { brancherGuichet(null); }
});

// ---------- QUE3 (08/12) : une question répondue n'est jamais reposée, pour chaque source, même après un nouveau tri ----------
test('QUE3 : 0 question reposée après réponse, pour chaque source (relances, tâches, dossiers, compta), même après un nouveau passage du tri', async () => {
  brancherGuichet({ fiches: async () => [], journal: async () => [], filAvance: async () => null, noterJournal: async () => null, noterFiche: async () => null });
  const { revueDimanche } = await import('../api/_coeur/revue.js');
  const { jourParis, ajouterJours } = await import('../api/_coeur/dates.js');
  try {
    let jour = JOUR;
    const base = baseMemoire();
    const c = coeur({ base, aujourdhui: () => jour });
    const ouvertes = () => base.tables.qg_questions.filter((q) => q.statut === 'ouverte');
    const tri = async () => (await c.guichet().trier({ notion: false, budgetMs: 2000 })).ouvertes;
    const version = (table, id) => base.tables[table].find((x) => x.id === id).version;
    const reposee = async (d, msg) => { const p = await c.poserQuestion(d); assert.ok(!p.nouvelle, msg); return p; };

    // Relances : « Tu appelles X ? » (REL7), puis le générateur repasse (nouvelle date de relance = nouvelle clé)
    const r = (await c.creerRelance({ objet: 'Devis du portail', contact: 'Atelier Duval', prochaine: JOUR, forcer: true })).relance;
    await base.modifier('qg_relances', r.id, { nb_relances: 2 }, version('qg_relances', r.id));
    assert.equal(await c.deciderRelances(), 1);
    const qr = ouvertes().find((q) => q.action.type === 'decider_relance');
    await c.repondre(qr.id, 'Non');
    const encore = { cle: `decider:${r.id}:2026-12-18`, texte: 'Atelier Duval n’a pas répondu : on fait quoi ?', choix: ['Appeler', 'Attendre 2 semaines'], action: { ...qr.action } };
    const ev = await reposee(encore, 'relance : pas reposée avant 14 jours, quelle que soit la clé');
    assert.equal(ev.evitee.raison, 'même sujet déjà répondu');
    // Relances : « est-ce la réponse ? » (REL3) répondu Non : le tri suivant ne la rouvre pas, la même question non plus
    const r2 = (await c.creerRelance({ objet: 'Attestation d’assurance', contact: 'Paul Lenoir', prochaine: JOUR, forcer: true })).relance;
    const doute = { cle: `fermeture:${r2.id}:attestation`, texte: 'Fichier « attestation » : ça règle « Attestation d’assurance » ?', source: 'fermeture', action: { type: 'fermer_relance', relance: r2.id }, contexte: { document: { genre: 'fichier', nom: 'attestation.pdf', quand: '2026-12-03' } } };
    await c.repondre((await c.poserQuestion(doute)).question.id, 'Non');
    await reposee(doute, 'même clé : jamais reposée');
    await reposee({ ...doute, cle: `fermeture:${r2.id}:attestation:2` }, 'même question, autre clé : jamais reposée');

    // Tâches : 30 jours dans « Un jour » (revue réelle), répondu Non ; 30 jours plus tard la revue repasse (nouvelle clé)
    const t = (await c.creerTache({ titre: 'Ranger le grenier', forcer: true })).tache;
    const vieux = ajouterJours(jourParis(), -40);
    await base.modifier('qg_taches', t.id, { date: null, un_jour_depuis: vieux }, version('qg_taches', t.id));
    await revueDimanche(c, { forcer: true });
    const qu = ouvertes().find((q) => q.action.type === 'un_jour');
    await c.repondre(qu.id, 'Non');
    await base.modifier('qg_taches', t.id, { un_jour_depuis: ajouterJours(vieux, -1) }, version('qg_taches', t.id));
    await revueDimanche(c, { forcer: true });
    assert.ok(!ouvertes().some((q) => q.action.type === 'un_jour'), 'tâche « Un jour » : demandée une seule fois');
    // Tâches : deux tâches qui se ressemblent, répondu Non (deux tâches gardées) : jamais reposé pour cette paire
    const a = (await c.creerTache({ titre: 'Vider le grenier', date: JOUR, forcer: true })).tache;
    const b = (await c.creerTache({ titre: 'Vider le grenier du haut', date: JOUR, forcer: true })).tache;
    const paire = await c.poserQuestion({ cle: `reunir:${[a.id, b.id].sort().join(':')}`, texte: '« Vider le grenier du haut » : c’est la même chose ?', action: { type: 'reunir_taches', garder: a.id, retirer: b.id } });
    await c.repondre(paire.question.id, 'Non');
    await reposee({ cle: `reunir:nuit:${b.id}:${a.id}`, texte: 'Ces deux tâches se ressemblent encore ?', action: { type: 'reunir_taches', garder: b.id, retirer: a.id } }, 'même paire : jamais reposée');

    // Dossiers : dossier sans prochaine étape (DOS4, générateur réel), répondu Non ; la semaine suivante (nouvelle clé) : pas reposé
    await (await import('../api/_coeur/dossiersVue.js')).poserQuestionsEtape(c, { projets: async () => [{ id: 'D-JARDIN', titre: 'Jardin', cree: '2026-11-01' }], aujourdhui: JOUR, forcer: true }); // DOS4 : chaque jour au tri
    const qd = ouvertes().find((q) => q.action.type === 'etape_dossier');
    await c.repondre(qd.id, 'Non');
    await reposee({ cle: 'etape:D-JARDIN:semaine-suivante', texte: 'Dossier « Jardin » : rien ne le fait avancer. Prochaine étape ?', choix: ['Autre action', 'Rien'], action: { type: 'etape_dossier', dossier: 'D-JARDIN', titre: 'Jardin' } }, 'dossier : une fois');

    // Compta (boîte à classer) : la même clé ou le même texte ne revient jamais une fois répondu
    const compta = { cle: 'boite:essai:1', texte: 'Fichier « relevé de novembre » : c’est « relevé de banque » ?', source: 'boite', action: { type: 'boite_quoi' }, contexte: { source: 'boite' } };
    const qc = (await c.poserQuestion(compta)).question;
    await base.modifier('qg_questions', qc.id, { statut: 'repondue', reponse: 'Non', repondu_le: jour }, qc.version); // réponse notée comme repondre() (sans lancer la compta)
    await reposee(compta, 'compta : même clé');
    await reposee({ ...compta, cle: 'boite:essai:2' }, 'compta : même question, autre clé');

    // Nouveau passage du tri : rien ne revient
    assert.deepEqual((await tri()).map((q) => q.texte), []);
    assert.equal(ouvertes().length, 0);
    // « pas avant 14 jours » pour REL7 : le 14e jour, la question peut revenir (spec § 4.10)
    jour = ajouterJours(JOUR, 14);
    assert.equal((await c.poserQuestion({ ...encore, cle: `decider:${r.id}:2026-12-18:bis` })).nouvelle, true);
  } finally { brancherGuichet(null); }
});

test('D166 : « c\'est quoi ? » d\'un fichier jamais fermée par ressemblance, reposée si close sans réponse, jamais redemandée après réponse', async () => {
  const journal = [{ id: 'j1', titre: 'Liste des papiers compta 2025 faite, fichier relevé classé', texte: 'Type : Décision', quand: '2026-12-04T08:00:00Z', type: 'Décision' }];
  brancherGuichet({ fiches: async () => FICHES, journal: async () => journal, filAvance: async () => null, noterJournal: async () => null, noterFiche: async () => null });
  try {
    const base = baseMemoire();
    const c = coeur({ base, aujourdhui: () => JOUR });
    const d = { cle: 'boite:chelsy:g1:abc:compta', texte: 'Fichier « Relevé compta 2025.pdf » : c\'est un papier pour la compta ?', choix: ['Oui', 'Non'], action: { type: 'boite_quoi', societe: 'chelsy', an: 2026, fichiers: ['f1'] } };
    const p = await c.poserQuestion(d);
    assert.ok(p.nouvelle, 'posée malgré une ligne du journal qui « ressemble »');
    // une note sans la nommer ne la ferme pas
    assert.equal((await c.guichet().fermerParClaude({ texte: 'Papier compta 2025 classé, relevé fait' })).length, 0);
    assert.equal(base.tables.qg_questions.find((q) => q.id === p.question.id).statut, 'ouverte');
    // close seule (ancienne règle) : reposée au passage suivant
    const q = base.tables.qg_questions.find((x) => x.id === p.question.id);
    q.statut = 'repondue'; q.reponse = 'Traité';
    const r = await c.poserQuestion(d);
    assert.ok(r.nouvelle && r.reposee, 'reposée');
    assert.equal(base.tables.qg_questions.find((x) => x.id === p.question.id).statut, 'ouverte');
    // réponse de Franck : plus jamais redemandée
    const o = base.tables.qg_questions.find((x) => x.id === p.question.id);
    await base.modifier('qg_questions', o.id, { statut: 'repondue', reponse: 'Non', repondu_le: JOUR }, o.version); // comme repondre() (sans lancer la compta)
    const s = await c.poserQuestion(d);
    assert.ok(!s.nouvelle, 'réponse retenue : pas redemandée');
    assert.equal(base.tables.qg_questions.find((x) => x.id === p.question.id).reponse, 'Non');
    assert.ok(!(await c.poserQuestion({ ...d, cle: 'boite:chelsy:g1:abc:compta:2' })).nouvelle, 'même question, autre clé : pas redemandée');
    // relecture D166 : même texte, AUTRE fichier (nom coupé identique) : posée quand même
    const autre = await c.poserQuestion({ ...d, cle: 'boite:chelsy:g1:def:compta', action: { ...d.action, fichiers: ['f2'] } });
    assert.ok(autre.nouvelle, 'autre fichier au même nom coupé : sa propre question');
  } finally { brancherGuichet(null); }
});

test('mails-direct-1 : mails non vérifiés (Outlook en panne) = la question n’est pas jugée ; « aucun mail » = jugée comme avant', async () => {
  const passe = async (mailDeLaPersonne) => {
    brancherGuichet({ fiches: async () => [], journal: async () => [], noterJournal: async () => null, noterFiche: async () => null, mailDeLaPersonne, filAvance: async () => false });
    try {
      const q = { choix: ['Oui', 'Non'], texte: 'Même attente que « Fideliance : FEC 2025… » ?', action: { type: 'meme_relance', existant: 'r-v', donnees: { contact: 'Vanessa SOUBRIER <v.s@exemple.fr>' } }, contexte: {} };
      const base = baseMemoire({ qg_relances: [{ id: 'r-v', genre: 'attente', objet: 'Fideliance : FEC 2025', contact: 'Vanessa Soubrier', statut: 'ouverte', cle: 'a:v' }],
        qg_questions: [{ ...q, id: 'q-rep', cle: 'mr:rep', statut: 'repondue', reponse: 'Oui', repondue_le: '2026-12-01T10:00:00Z', posee_le: '2026-11-29', cree_le: '2026-11-29T10:00:00Z' }, { ...q, id: 'q-old', cle: 'mr:old', statut: 'ouverte', posee_le: '2026-11-30', cree_le: '2026-11-30T12:47:00Z' }] });
      await coeur({ base, aujourdhui: () => JOUR }).guichet().trier({ notion: false });
      return base.tables.qg_questions.find((x) => x.id === 'q-old').statut;
    } finally { brancherGuichet(null); }
  };
  assert.equal(await passe(async () => null), 'repondue');
  assert.equal(await passe(async () => { throw new Error('mails non vérifiés'); }), 'ouverte');
});

test('mails-direct-1 : ancienne question du Coach dont le mail n’a pas pu être cherché : reprise au passage suivant, rien n’est écrit', async () => {
  const essai = async (mailParObjet) => {
    const coach = COACH.map((x) => ({ ...x, statut: 'À valider' })), traites = [];
    brancherGuichet({ fiches: async () => FICHES, journal: async () => [], filAvance: async () => false, mailParObjet, noterJournal: async () => 'j', noterFiche: async () => true, coachNotion: async () => coach, coachNotionTraiter: async (id) => { traites.push(id); return true; }, repondreDossier: async () => ({ ok: true }) });
    try { await coeur({ base: baseMemoire({}), aujourdhui: () => JOUR }).guichet().trier({ notion: true }); return traites.length; } finally { brancherGuichet(null); }
  };
  const sans = await essai(async () => null), panne = await essai(async () => { throw new Error('mails non vérifiés'); });
  assert.ok(panne < sans, `en panne ${panne}, sans mail ${sans}`);
});
