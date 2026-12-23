// Outils de Mon QG pour l'appli Claude : documents, compta, sujets (dossiers), relances (04/12 : sortis de api/mcp.js, bonne pratique 3.4).
import {
  notion, toProperties, withRetry, DOMAINS, relancesDs, isDay, relance, openRelances, getRelance, modifierItem, changerRelance, chercherDocument,
  verifierCompta, memoireActive, sujetComplet, dossiersOuverts, versDossier, propsMiseAJour, etatDocuments, jourP, Fiches, QG, verdictRelance,
  relanceCreee, relanceModifiee, tacheModifiee, reglerParClaude, dayParis, allItems, norm, referencesDe, ajouterReferences, trouverDossier,
  MAIL_PARAM, avecMail, findProject, clip, verdictTache, avertirSources, sansNotion, lectureCoeur
} from './_outils_aides.js';
import { SOCIETES_TENUES, PRENOM, dossierProfil } from './_config.js';
import { avecSecretsMasques } from './_secret.js'; // V3 : mot de passe, code ou n° de carte masqué dans une note (titre de fiche refusé)

// GAR7 (G45, C85) : un « dossier » demandé sans objectif de fin est une tâche du cœur, sans date (« Un jour », TAC5), copiée
// dans Notion comme les autres. Même vérification de doublon qu'ajouter_tache (verdictTache) : la même déjà ouverte = rien de
// neuf (sa copie Notion refaite si elle manque) ; proche = question à Claude, comme ajouter_tache. Cœur injoignable : refus d'avant.
/** @param {any} a */
async function dossierEnTache(a) {
  const titre = String(a.titre).replace(/^\s*·\s*/, '').trim().slice(0, 90);
  if (!QG.actif()) return { refuse: true, consigne: 'Pas de dossier sans objectif de fin : crée une tâche (ajouter_tache) ou une attente (ajouter_relance). Un dossier = un objectif à atteindre avec plusieurs étapes : redonne nouveau=true avec objectif.' };
  const copier = async (/** @type {any} */ t) => {
    if (!t || t.notion_id) return;
    const { copierTache } = await import('./_coeur/miroir.js');
    await copierTache(t, 'creee').then(async (x) => { if (x && x.id) await QG.lierNotion('qg_taches', t.id, x.id); }).catch(() => {});
  };
  const dit = (/** @type {string} */ quoi) => `Pas d'objectif de fin : ce n'est pas un dossier, c'est une tâche${quoi}. Dis à ${PRENOM} : « Gardé en tâche : ${titre}. » S'il donne un objectif de fin, redonne nouveau=true avec objectif.`;
  const verdict = a.forcer ? null : await verdictTache(titre);
  if (verdict && verdict.verdict === 'meme') {
    const t = verdict.proche ? await QG.tacheParId(verdict.proche.id).catch(() => null) : null;
    await copier(t);
    return { dossier: false, cree: false, deja: true, tache: t ? QG.courteTache(t) : verdict.proche, consigne: dit(' déjà dans la liste') };
  }
  if (verdict && verdict.verdict === 'doute') return { dossier: false, cree: false, doublon_possible: true, proches: [verdict.proche], raison: `Tâche proche déjà ouverte. Pose UNE question Oui/Non à ${PRENOM} : « C’est la même que « … » ? ». Oui = ne recrée pas. Non = renvoie avec forcer=true.` };
  // F1 : les références et les documents attendus ne sont pas perdus : ils vont dans le détail de la tâche
  const docs = (Array.isArray(a.documents_attendus) ? a.documents_attendus : []).map((x) => String((x && x.libelle) || '').trim()).filter(Boolean);
  const detail = [a.note, a.ou, a.etape, a.attend, a.references ? 'Références : ' + String(a.references).trim() : '', docs.length ? 'Documents attendus : ' + docs.join(', ') : '']
    .map((x) => String(x || '').trim()).filter(Boolean).join(' · ').slice(0, 1800) || null;
  const n = await QG.creerTache({ titre, detail: /** @type {any} */ (detail) });
  await copier(n.tache);
  return { dossier: false, cree: n.cree, tache: QG.courteTache(n.tache), consigne: dit(n.cree ? ', créée sans date (« Un jour »)' : ' déjà dans la liste') };
}

// RET3 (G54, C91) : mon_dossier lu dans l'index : la fiche (où, attend, étape, documents, références, contact, échéance) est
// remplacée par celle du cœur, la seule tenue à jour depuis l'arrêt de la copie Notion ; le reste de l'index (mails, journal,
// discussions) ne change pas. Fiche absente du cœur : l'index reste tel quel. r = réponse de sujetComplet, d = r.fiche.dossier.
async function ficheDuCoeur(r, d) {
  const pg = await Fiches.page(r.fiche.id);
  if (!pg) return;
  const v = versDossier(pg);
  for (const k of Object.keys(d)) delete d[k];
  Object.assign(d, v);
  r.fiche.titre = v.titre;
  const refs = await referencesDe(v.id).catch((e) => ({ erreur: e.message })); // G2 : reprise unique d'abord ; ratée = avertissement
  Object.assign(r.fiche, typeof refs === 'object' ? { references_avertissement: refs.erreur } : { references: refs || null });
  if (pg.url !== undefined) r.fiche.lien = pg.url;
  if (v.archive) r.fiche.clos = true;
}

// G2 (2e relecture RET3) : références illisibles = avertissement clair, jamais un « null » qui aurait l'air vrai
const refsVues = (r) => (r && typeof r === 'object' ? { references: null, references_avertissement: r.erreur } : { references: r || null });

export const OUTILS = [
  {
    name: 'chercher_document',
    title: 'Chercher un document partout',
    description: `Trouve un document : lit d'abord CARTE.md (OneDrive ${dossierProfil('claude')}, où vit chaque dossier) et fouille le dossier qu'elle indique, cherche dans la liste de tous les fichiers OneDrive de la mémoire (1 s), puis fouille en un appel OneDrive, Outlook (mails et pièces jointes) et Notion (tâches, relances, journal), avec 1 à 4 formulations. Renvoie le résultat source par source. Ne fouille JAMAIS Gmail ni Google Drive : ${PRENOM} ne s'en sert pas. Lecture seule.`,
    inputSchema: { type: 'object', required: ['requetes'], properties: { requetes: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 4, description: "Formulations à chercher, du plus précis au plus large (ex. [\"facture eau AAAA\", \"eau\", \"nom du fournisseur\"])" } } },
    annotations: { readOnlyHint: true },
    async run(a) { return chercherDocument(a.requetes); }
  },
  {
    name: 'verifier_compta',
    title: 'Vérifier dans la compta',
    description: "Pour toute question de compta (déduit ou pas, montant, compte), appelle cet outil et réponds avec les lignes renvoyées, jamais avec un résumé, une fiche ou un mail. Aucune ligne trouvée = dis « pas trouvé dans <document> », jamais « pas déduit ». Trouve dans OneDrive le grand livre (« gd livre »), le FEC, le registre et la plaquette de l'année et de l'entité, et renvoie seulement les lignes qui contiennent tous les mots (accents et majuscules ignorés), avec document, page, compte (« Compte 6xxxx LIBELLÉ ») et les totaux de ces comptes (150 lignes au plus). Lecture seule.",
    inputSchema: { type: 'object', required: ['mots'], properties: {
      mots: { type: 'string', description: 'Mots qui doivent tous être sur la ligne (ex. « appartement location », « électricité »).' },
      annee: { type: 'integer', description: "Exercice comptable (par défaut : l'année dernière)." },
      entite: { type: 'string', enum: ['LMNP', ...SOCIETES_TENUES.map((x) => x.court), 'Perso'], description: 'Entité dont on lit la compta.' }
    } },
    annotations: { readOnlyHint: true },
    async run(a) { return verifierCompta(a); }
  },
  {
    name: 'mon_dossier',
    title: 'Un dossier en détail',
    description: `Pour « où en est X ? » : fiche complète d'un dossier de ${PRENOM} + ses tâches ouvertes, relances, derniers mails reçus ET envoyés reliés, lignes du journal et discussions passées, lus dans l'index tenu à jour à chaque changement (moins d'une seconde). Recherche par mots du titre, nom ou adresse du contact, projet ou référence (n° de dossier, facture, réservation). Contenu de la fiche : où on en est, ce qu'on attend et de qui, prochaine étape, échéance, prochain point du Coach, historique daté, RÉFÉRENCES (n° client, contrats, téléphones, adresses, identifiants), tâches ouvertes. La fiche est un résumé écrit par Claude : si un fait paraît douteux, le mail fait foi (memoire), puis corrige la fiche avec maj_dossier. Donne l'id (vu dans le sommaire de lire_en_premier) ou des mots du titre. Cherche aussi dans les dossiers clos (archivés) si rien n'est ouvert. Lecture seule.`,
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, recherche: { type: 'string', description: 'Mots du titre, nom ou adresse du contact, projet ou référence (ex. « nom du contact », « nom de l’agence », « 5037839052 »).' } } },
    annotations: { readOnlyHint: true },
    async run(a) {
      // 17/11 : réponse en un appel depuis l'index (fiche + tâches + relances + mails reliés + journal), mis à jour à chaque changement
      if (memoireActive() && (a.id || a.recherche)) {
        const r = await sujetComplet({ recherche: a.recherche, id: a.id }).catch((e) => { console.warn('dossier index', e.message); return null; });
        if (r && r.trouve) {
          const d = r.fiche.dossier || {};
          // 03/12 phase 2 : tâches et attentes du dossier lues dans le cœur (la vérité), pas dans l'index
          if (QG.actif()) { const o = await QG.duDossier(r.fiche.id).catch(() => null); if (o) { r.taches_ouvertes = o.taches_ouvertes; r.relances = o.attentes; } }
          // RET3 (C91) : la fiche elle-même (où on en est, documents, références) est relue dans le cœur, jamais la copie de l'index
          if (QG.actif()) await ficheDuCoeur(r, d).catch((e) => console.warn('fiche du cœur', e.message));
          return { source: 'index (à jour à chaque changement)', id: r.fiche.id, titre: r.fiche.titre, domaine: d.domaine || null, etat: d.etat || null, ...(d.fiche || {}),
            references: r.fiche.references || null, contact: d.contact || null, echeance: d.echeance || null, prochain_point: d.prochain || null,
            question_du_coach: d.question || null, non_d_affilee: d.relances || 0, ...(r.fiche.clos ? { clos: true } : {}),
            taches_ouvertes: r.taches_ouvertes, relances: r.relances, mails_relies: r.mails, journal: r.journal, discussions: r.discussions,
            ...(r.autres_sujets_possibles && r.autres_sujets_possibles.length ? { autres_dossiers_possibles: r.autres_sujets_possibles } : {}), lien: r.fiche.lien,
            documents: etatDocuments(d.fiche || {}),
            consigne: "Tout le dossier est là (fiche, tâches, relances, mails reçus et envoyés reliés, journal) : réponds directement, sans fouiller les mails (un mail de plus de 90 jours n'a plus son extrait ici : s'il en faut le texte, ouvre-le dans Outlook). Documents : « reçu » seulement s'il est dans documents.recus ; un document attendu absent de la liste = l'ajouter (maj_dossier documents_attendus). ÉTAT ACTUEL = ou + attend + etape seulement ; histo = HISTORIQUE CLOS : n'en ressors jamais un point comme à faire ni comme nouveau. Dès qu'un point se règle : maj_dossier avec ou = « RÉGLÉ jj/mm : … » et retire-le de etape, sinon la prochaine discussion te le fera redemander." };
        }
      }
      const tous = await dossiersOuverts();
      let d = trouverDossier(tous, a);
      // 12/11 : un sujet clos reste consultable (fiche archivée, jamais supprimée)
      if (Array.isArray(d) && !d.length) {
        const clos = trouverDossier(await dossiersOuverts({ archives: true }), a);
        if (!Array.isArray(clos)) return { clos: true, id: clos.id, titre: clos.titre, ...clos.fiche, contact: clos.contact || null, lien: clos.url };
        if (clos.length) return { plusieurs_clos: clos.map((x) => ({ id: x.id, titre: x.titre })) };
      }
      if (Array.isArray(d)) return d.length ? { plusieurs: d.map((x) => ({ id: x.id, titre: x.titre })) } : { introuvable: true, sujets: tous.map((x) => x.titre) };
      if (QG.actif()) {
        // 03/12 phase 2 : tâches et attentes du dossier lues dans le cœur
        const [ouvert, refs] = await Promise.all([QG.duDossier(d.id), referencesDe(d.id).catch((e) => ({ erreur: e.message }))]);
        return { id: d.id, titre: d.titre, domaine: d.domaine, etat: d.etat, ...d.fiche, documents: etatDocuments(d.fiche), ...refsVues(refs), contact: d.contact || null, echeance: d.echeance, prochain_point: d.prochain, question_du_coach: d.question || null, non_d_affilee: d.relances, ...ouvert, lien: d.url };
      }
      const [items, refs] = await Promise.all([allItems(), referencesDe(d.id).catch((e) => ({ erreur: e.message }))]);
      const taches = items.filter((i) => i.parent === d.id && i.type !== 'Projet').map((i) => ({ id: i.id, titre: i.title, date: i.date ? i.date.start : null }));
      return { id: d.id, titre: d.titre, domaine: d.domaine, etat: d.etat, ...d.fiche, documents: etatDocuments(d.fiche), ...refsVues(refs), contact: d.contact || null, echeance: d.echeance, prochain_point: d.prochain, question_du_coach: d.question || null, non_d_affilee: d.relances, taches_ouvertes: taches, lien: d.url };
    }
  },
  {
    name: 'maj_dossier',
    title: 'Mettre à jour un dossier',
    description: `Crée ou met à jour la fiche d'un dossier de ${PRENOM} (info nouvelle, décision, démarche faite, réponse attendue). Champs : ou (où on en est, une phrase), attend (ce qu'on attend et de qui ; chaîne vide si plus rien), etape (la prochaine étape), question (la question Oui/Non que le Coach posera au prochain point, ex. « Documents de l'assureur reçus ? »), contact (nom + adresse mail : le robot repère alors seul ses mails), echeance (AAAA-MM-JJ, seulement une vraie date imposée ; '' pour retirer), long (objectif lointain), note (une ligne pour l'historique), clos (dossier terminé : la fiche est archivée, rien n'est supprimé). DOCUMENTS (liste cochable, 23/11) : chaque document attendu = une ligne dans documents_attendus ({libelle, mots}) ; mots = 2 à 4 mots que le nom du fichier portera (ex. « attestation interets bred AAAA ») ; le robot coche seul quand un fichier rangé porte TOUS ces mots et date d'après l'ajout ; cocher = [{libelle, fichier}] quand Claude a VU le fichier (nom en preuve) ; retirer_documents = [libellés]. Ne jamais dire « reçu » sans case cochée. Le prochain point est calculé tout seul selon l'urgence. Dossier nouveau : nouveau=true + titre + domaine + objectif (un dossier = un OBJECTIF à atteindre avec plusieurs étapes ; une seule chose à faire ou à attendre — un mail, une facture, une démarche — est une tâche : ajouter_tache ou ajouter_relance, jamais un dossier).`,
    inputSchema: { type: 'object', properties: {
      id: { type: 'string' }, recherche: { type: 'string', description: 'Mots du titre, si pas d’id.' },
      nouveau: { type: 'boolean' }, titre: { type: 'string', maxLength: 60 }, domaine: { type: 'string', enum: DOMAINS },
      ou: { type: 'string' }, attend: { type: 'string' }, etape: { type: 'string' }, question: { type: 'string', maxLength: 120 },
      contact: { type: 'string' }, echeance: { type: 'string' }, long: { type: 'boolean' }, note: { type: 'string', maxLength: 200 }, clos: { type: 'boolean' },
      documents_attendus: { type: 'array', items: { type: 'object', properties: { libelle: { type: 'string' }, mots: { type: 'string', description: '2 à 4 mots du futur nom de fichier, séparés par des espaces' }, fichier: { type: 'string', description: 'document DÉJÀ en main : chemin OneDrive vu (ajouté coché)' }, quand: { type: 'string', description: 'AAAA-MM-JJ de réception, si déjà en main' } }, required: ['libelle'] } },
      cocher: { type: 'array', items: { type: 'object', properties: { libelle: { type: 'string' }, fichier: { type: 'string', description: 'nom ou chemin du fichier vu (preuve)' } }, required: ['libelle', 'fichier'] } },
      retirer_documents: { type: 'array', items: { type: 'string' } },
      vider_documents: { type: 'boolean', description: 'true = vider toute la liste de documents (réparation)' },
      objectif: { type: 'string', description: "Objectif de fin (obligatoire pour un dossier nouveau ; peut aussi être donné ou corrigé pour un dossier existant) : l'objectif à atteindre qui le fermera (ex. « Amende annulée ou payée au bon montant »). Sans objectif, pas de dossier : c'est une tâche, créée toute seule à la place (sans date) ; une chose attendue de quelqu'un = une attente (ajouter_relance)." },
      forcer: { type: 'boolean', description: 'Seulement pour un dossier sans objectif gardé en tâche : true si ' + PRENOM + ' confirme que ce n’est pas la même qu’une tâche proche déjà ouverte.' },
      references: { type: 'string', description: "Références utiles à garder (n° client, contrat, dossier, facture, téléphones, adresses, identifiant de connexion — JAMAIS un mot de passe, seulement où il se trouve), une par ligne « libellé : valeur ». Ajoutées au corps de la fiche." }
    } },
    async run(a) {
      const aujourdhui = jourP();
      if (a.nouveau && !String(a.titre || '').trim()) return { erreur: 'titre manquant' };
      // GAR7 (G45, C85) : sans objectif de fin (ou petit dossier « · », 03/12), pas de dossier : c'est une tâche, créée tout de suite
      if (a.nouveau && (/^\s*·/.test(a.titre) || !String(a.objectif || '').trim())) return dossierEnTache(a);
      const tous = await dossiersOuverts();
      let d;
      if (a.nouveau) {
        a.note = [a.note, `Objectif : ${String(a.objectif).trim()}`].filter(Boolean).join(' · ');
        const proche = trouverDossier(tous, { recherche: a.titre });
        const motsT = norm(a.titre).split(/[^a-z0-9]+/).filter((w) => w.length > 3);
        if (!Array.isArray(proche) && motsT.filter((w) => norm(proche.titre).includes(w)).length >= 2) return { existe_deja: { id: proche.id, titre: proche.titre }, consigne: 'Mets à jour celui-ci (id) au lieu d’en créer un autre.' };
        const page = await Fiches.creer(toProperties({ title: a.titre, type: 'Projet', projState: 'En cours', ...(a.domaine ? { domain: a.domaine } : {}) }));
        d = versDossier(page);
      } else {
        d = trouverDossier(tous, a);
        // 18/11 : un sujet clos (que mon_dossier sait renvoyer) n'était pas trouvé ici -> Claude en créait un doublon
        if (Array.isArray(d) && !d.length && a.id) {
          const arch = await dossiersOuverts({ archives: true }).catch(() => []);
          const x = trouverDossier(arch, { id: a.id });
          if (!Array.isArray(x)) d = x;
        }
        if (Array.isArray(d)) return d.length ? { plusieurs: d.map((x) => ({ id: x.id, titre: x.titre })) } : { introuvable: true, consigne: 'Crée-le avec nouveau=true, titre et domaine.' };
      }
      const props = propsMiseAJour(d, a, aujourdhui);
      if (a.titre && !a.nouveau) Object.assign(props, toProperties({ title: a.titre }));
      const page = await Fiches.modifier(d.id, props);
      let refsAvert = null; // G2 (2e relecture RET3) : références pas gardées = dit dans la réponse, pas seulement dans les logs
      if (a.references) await ajouterReferences(d.id, a.references).catch((e) => { console.warn('références', e.message); refsAvert = 'Références pas gardées : ' + e.message; });
      const n = versDossier(page);
      // 03/12 : objectif de fin et fin du dossier gardés dans le cœur (là où l'écran Dossiers et la revue les lisent)
      let fin = null;
      try {
        const { baseActive } = await import('./_coeur/base.js');
        if (baseActive() || QG.actif()) { // base active : comme avant ; sinon le cœur de Claude branché (tests)
          const k = QG.k();
          if (String(a.objectif || '').trim()) await k.objectifDossier(n.id, a.objectif);
          if (a.clos) fin = await k.finirDossier(n.id, n.titre);
          // REL10 (G47) : les documents attendus de la fiche = une attente du dossier, un élément par document
          else if (a.documents_attendus || a.cocher) await (await import('./_coeur/documentsAttente.js')).attenteDuDossier(k, n);
        }
      } catch (e) { console.warn('dossier cœur :', e.message); }
      // 04/12 (règle F) : le point réglé sur la fiche (ou le sujet clos) ferme la question ouverte qui le concernait
      const qf = await reglerParClaude({ dossier: n.id, clos: !!a.clos, texte: [a.ou, a.note].filter(Boolean).join(' — ') });
      return { ok: true, id: n.id, titre: n.titre, clos: !!a.clos, ...(refsAvert ? { references_avertissement: refsAvert } : {}), ...(qf && qf.length ? { questions_fermees: qf.map((x) => x.texte) } : {}), ...(fin ? { attentes_fermees: fin.attentes_fermees, taches_encore_ouvertes: (fin.taches_ouvertes || []).map((t) => t.titre) } : {}), prochain_point: n.prochain, question_du_coach: n.question || null, documents: etatDocuments(n.fiche), lien: n.url };
    }
  },
  {
    name: 'mes_relances',
    title: 'Mes relances',
    description: `Attentes (${PRENOM} attend une réponse) et échéances (date butoir) en cours : celles à relancer aujourd'hui ou en retard d'abord, puis les autres. Lecture seule. Avant d'en parler à ${PRENOM} : cherche les éléments de l'attente (chercher_document, memoire), coche ce que tu trouves (modifier_relance avec la preuve) et ne lui demande que ce qui reste introuvable. Champ avertissement (mails pas lus, robot Mémoire en panne) : à dire d'abord, la liste n'est alors pas à jour.`,
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    async run() {
      const today = dayParis(new Date());
      if (QG.actif()) { const [o, avert] = await Promise.all([QG.relancesOuvertes(today), avertirSources('attente')]); return { aujourdhui: today, a_relancer: o.a_relancer.map((r) => QG.courteRelance(r)), en_attente: o.en_attente.map((r) => QG.courteRelance(r)), ...(avert ? { avertissement: avert } : {}) }; } // C90 (M2)
      const all = await openRelances();
      return { aujourdhui: today, a_relancer: all.filter((r) => r.prochaine_relance && r.prochaine_relance.slice(0, 10) <= today), en_attente: all.filter((r) => !r.prochaine_relance || r.prochaine_relance.slice(0, 10) > today) };
    }
  },
  {
    name: 'ajouter_relance',
    title: 'Suivre une relance',
    description: `Ajoute une attente (${PRENOM} attend une réponse de quelqu'un, ou veut retenter plus tard). Une attente demande contact (nom et adresse mail) ou mail : sans destinataire, elle est refusée (c'est une tâche). Par défaut : envoyé aujourd'hui, prochaine relance dans 5 jours ouvrés. Si la relance remplace une tâche (${PRENOM} en parle depuis la carte de la tâche, ou dit « relance-moi demain » pour une tâche du jour), donne son id dans tache : la tâche est rangée (pas comptée faite) et sort de sa journée, la relance prend le relais. ÉCHÉANCE (${PRENOM} doit agir avant une date butoir, ex. « je dois clôturer ce compte avant le 31/12 ») : donne date_limite ; elle entre dans sa journée la veille, « Continuer » ou « Finir ». ÉLÉMENTS : écris dossier « Qui : A, B et C » (une chose attendue par élément) ; chaque élément reçu (fichier rangé, mail de la même société, autre fil compris) se coche seul et l'attente se ferme quand tout est coché. Signer ou payer = ajouter_tache, pas une attente. Jamais d'attente sur un mail non envoyé (brouillon) : tâche « envoyer ».`,
    inputSchema: {
      type: 'object', required: ['dossier'],
      properties: { mail: MAIL_PARAM,
        dossier: { type: 'string', description: `Ce qu’on attend, court (pour une échéance : ce que ${PRENOM} doit faire, verbe + objet).` },
        date_limite: { type: 'string', description: `AAAA-MM-JJ : date butoir. Seulement pour une échéance (${PRENOM} doit agir avant cette date), jamais pour une simple attente.` },
        contact: { type: 'string', description: 'Nom et adresse mail de qui doit répondre. Obligatoire pour une attente (sans contact ni mail : refusée), pas pour une échéance.' },
        envoye_le: { type: 'string', description: 'AAAA-MM-JJ, par défaut aujourd’hui.' },
        prochaine_relance: { type: 'string', description: 'AAAA-MM-JJ, par défaut dans 5 jours ouvrés.' },
        canal: { type: 'string', enum: ['Mail', 'Téléphone', 'Courrier', 'Autre'] },
        projet: { type: 'string' },
        notes: { type: 'string' },
        tache: { type: 'string', description: "id de la tâche que cette relance remplace (vu dans ma_journee ou mon_dossier) : elle est rangée, pas comptée faite." },
        forcer: { type: 'boolean', description: `À mettre à true seulement si ${PRENOM} confirme que c’est une AUTRE attente qu’une relance proche déjà suivie.` }
      }
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    async run(a) {
      // 03/12 (décision de Franck) : une échéance naît seulement dans le cœur (la base Notion des relances ne connaît que les attentes)
      if (isDay(a.date_limite)) {
        if (!QG.actif()) return { cree: false, raison: 'Les échéances demandent le cœur de Mon QG, inactif en ce moment : crée plutôt une tâche datée de la veille (ajouter_tache).' };
        const p = a.projet ? await findProject(a.projet).catch(() => null) : null;
        const n = await QG.creerRelance({ objet: a.dossier, contact: a.contact || null, prochaine: a.date_limite, dossier_id: p ? p.id : null, genre: 'echeance', forcer: !!a.forcer });
        if (!n.cree) return { cree: false, deja: true, raison: n.question ? `Une échéance proche existe : une question Oui/Non est posée à ${PRENOM} dans Mon QG.` : `Cette échéance est déjà suivie. Dis à ${PRENOM} : « Déjà suivie. »`, ...(n.relance ? { existante: QG.courteRelance(n.relance) } : {}) };
        return avecMail(a, { cree: true, ...QG.courteRelance(n.relance), ...(p ? { rattachee_a: p.title } : {}) });
      }
      // C119 : jamais d'attente sans destinataire (REL6 ne pouvait pas préparer sa relance, T5 la comptait chaque nuit)
      if (!String(a.contact || '').trim() && !String(a.mail || '').trim()) return { cree: false, refuse: true, raison: `Pas d’attente sans destinataire : donne contact (nom et adresse mail de la personne qui doit répondre) ou mail (le mail envoyé). Si personne n’est à relancer, c’est une tâche (ajouter_tache).` };
      // 27/11 refonte : jamais deux relances pour la même attente (cas des 3 relances TH Arles)
      const v = a.forcer ? null : await verdictRelance({ dossier: a.dossier, contact: a.contact });
      if (v && v.verdict === 'meme') return { cree: false, deja: true, raison: `Cette attente est déjà suivie : ne la recrée pas. Pour changer sa date, modifier_relance avec son id. Dis à ${PRENOM} : « Déjà suivie. »`, existante: v.proche };
      if (v && v.verdict === 'doute') return { cree: false, doublon_possible: true, raison: `Une attente proche existe déjà (même personne ou même dossier). Pose UNE question Oui/Non à ${PRENOM} : « C’est la même attente que « … » ? ». Oui = modifier_relance sur celle-ci. Non = renvoie avec forcer=true.`, proches: [v.proche] };
      const envoye = isDay(a.envoye_le) ? a.envoye_le : dayParis(new Date());
      const props = {
        Dossier: { title: [{ text: { content: clip(a.dossier) } }] },
        'Envoyé le': { date: { start: envoye } },
        'Prochaine relance': { date: { start: isDay(a.prochaine_relance) ? a.prochaine_relance : (await import('./_coeur/regles.js')).prochaineRelanceParDefaut(envoye) } },
        Statut: { select: { name: 'En attente' } },
        'Nombre de relances': { number: 0 }
      };
      if (a.contact) props.Contact = { rich_text: [{ text: { content: clip(a.contact) } }] };
      if (a.canal) props.Canal = { select: { name: a.canal } };
      if (a.projet) props.Projet = { rich_text: [{ text: { content: clip(a.projet) } }] };
      if (a.notes) props.Notes = { rich_text: [{ text: { content: clip(a.notes) } }] };
      const pageNotion = () => withRetry(() => notion('pages', 'POST', { parent: { type: 'data_source_id', data_source_id: relancesDs() }, properties: props }));
      // 03/12 phase 2 : l'attente naît dans le cœur (rattachée à son dossier) ; Notion ne reçoit qu'une copie
      if (QG.actif()) {
        const p = a.projet ? await findProject(a.projet).catch(() => null) : null;
        const n = await QG.creerRelance({ objet: a.dossier, contact: a.contact || null, envoye_le: envoye, prochaine: isDay(a.prochaine_relance) ? a.prochaine_relance : null, dossier_id: p ? p.id : null });
        if (!n.cree) return { cree: false, deja: true, raison: `Cette attente est déjà suivie. Dis à ${PRENOM} : « Déjà suivie. »`, existante: QG.courteRelance(n.relance) };
        let note;
        if (!sansNotion()) try { const pg = await pageNotion(); await QG.lierNotion('qg_relances', n.relance.id, pg.id); } // RET3 : copie coupée par défaut
        catch (e) { note = 'Attente enregistrée ; la copie Notion a échoué (sans effet sur Mon QG).'; }
        let tacheRangee;
        if (a.tache && !String(a.tache).startsWith('ms_')) {
          const t = await QG.tacheParId(a.tache);
          if (t) {
            await QG.modifierTache(t, { effacer: true, dominos: false }); // C121 : « Changer » tâche → attente, l'attente neuve reste ouverte
            if (t.notion_id && !sansNotion()) await modifierItem(t.notion_id, { archived: true, faitLe: null, effacer: true }, { dominos: false }).catch(() => {});
            tacheRangee = { id: t.id, titre: t.titre, rangee: true };
          } else tacheRangee = { id: a.tache, rangee: false, raison: 'tâche introuvable' };
        }
        return avecMail(a, { cree: true, ...QG.courteRelance(n.relance), ...(p ? { rattachee_a: p.title } : {}), ...(tacheRangee ? { tache_remplacee: tacheRangee } : {}), ...(note ? { note } : {}) });
      }
      const c = await pageNotion();
      // 23/11 (Franck : relance « demain » créée depuis la carte du devis, la tâche restait dans sa journée) :
      // la tâche remplacée est rangée (Archivé, sans « Fait le »), sans dominos pour ne pas fermer la relance qu'on vient de créer
      let tacheRangee;
      if (a.tache && !String(a.tache).startsWith('ms_')) {
        tacheRangee = await modifierItem(a.tache, { archived: true, faitLe: null, effacer: true }, { dominos: false })
          .then(({ item }) => ({ id: item.id, titre: item.title, rangee: true }))
          .catch((e) => ({ id: a.tache, rangee: false, raison: e.message }));
      }
      const copie = await relanceCreee(relance(c)); // inscrite aussi dans le cœur ; audit 12 (M2) : échec dit, plus avalé
      if (tacheRangee && tacheRangee.rangee) await tacheModifiee(tacheRangee.id, { effacer: true, dominos: false });
      return avecMail(a, Object.assign({ cree: true }, relance(c), tacheRangee ? { tache_remplacee: tacheRangee } : {}, copie && copie.action === 'echec' ? { copie_coeur: `ratée (${copie.erreur}) : rattrapée à la prochaine synchro` } : {}));
    }
  },
  {
    name: 'modifier_relance',
    title: 'Mettre à jour une relance',
    description: `Met à jour une attente : action « relance » (${PRENOM} vient de relancer : compteur +1, prochaine relance dans 5 jours ouvrés sauf date donnée), « repondu » (la réponse est arrivée), « clos » (abandonné), ou simplement une nouvelle date. Donne l'id (vu dans mes_relances) ou des mots du dossier ; si plusieurs correspondent, demande lequel.`,
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        recherche: { type: 'string', description: 'Mots du dossier ou du contact, si pas d’id.' },
        action: { type: 'string', enum: ['relance', 'repondu', 'clos', 'date'] },
        prochaine_relance: { type: 'string', description: 'AAAA-MM-JJ' },
        notes: { type: 'string' }
      }
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    async run(a) {
      // 03/12 phase 2 : l'attente est cherchée et changée d'abord dans le cœur ; sa copie Notion suit (mêmes dominos)
      if (QG.actif()) {
        let r0 = a.id ? await QG.relanceParId(a.id) : null;
        if (!a.id) {
          if (!norm(a.recherche || '')) throw new Error('Il faut un id ou des mots du dossier.');
          const found = await QG.chercherRelances(a.recherche);
          if (found.length > 1) return { modifie: false, raison: 'Plusieurs attentes correspondent, demande laquelle.', choix: found.slice(0, 8).map((x) => QG.courteRelance(x)) };
          r0 = found[0] || null;
          if (!r0) return { modifie: false, raison: 'Aucune attente en cours ne correspond à « ' + a.recherche + ' ».' };
        }
        if (r0) {
          const action = a.action || (isDay(a.prochaine_relance) ? 'date' : a.notes ? 'notes' : '');
          if (!action) throw new Error('Rien à modifier.');
          if (action === 'repondu') { // REL9 : le même « reçu » que le bouton et la réponse trouvée seule (api/_coeur/recu.js)
            const x = await (await import('./_coeur/recu.js')).recu(QG.k(), { id: r0.id, par: 'claude' });
            if (a.notes) { await QG.modifierRelance(r0, 'notes', { notes: a.notes }); if (r0.notion_id && !sansNotion()) await changerRelance(r0.notion_id, 'notes', { notes: a.notes, dominos: false }).catch(() => {}); }
            return { modifie: true, ...QG.courteRelance(x.relance || r0), statut: (x.relance || r0).statut, ...(x.effets.length ? { effets: x.effets } : {}), ...(x.note ? { note: x.note } : {}) };
          }
          const apres = await QG.modifierRelance(r0, action, { prochaine: isDay(a.prochaine_relance) ? a.prochaine_relance : null, notes: a.notes });
          let effets = [], note;
          if (r0.notion_id && !sansNotion()) { // RET3 : copie Notion coupée = jamais relue
            try {
              const row = { id: r0.notion_id }; // copie : _cascade relit la fiche qu'il écrit, pas de lecture en plus
              effets = (await changerRelance(row.id, action, { row, prochaine: isDay(a.prochaine_relance) ? a.prochaine_relance : apres.prochaine, notes: a.notes })).effets || [];
            } catch (e) { note = 'Copie Notion pas mise à jour (' + e.message + ') : sans effet sur Mon QG.'; }
          }
          return { modifie: true, ...QG.courteRelance(apres), statut: apres.statut, ...(effets.length ? { effets } : {}), ...(note ? { note } : {}) };
        }
        if (lectureCoeur()) return { modifie: false, raison: 'Aucune attente de Mon QG ne porte cet id.' }; // RET3 : jamais de fiche Notion relue
      }
      let row;
      if (a.id) {
        row = await getRelance(a.id);
      } else {
        const q = norm(a.recherche || '');
        if (!q) throw new Error('Il faut un id ou des mots du dossier.');
        const found = (await openRelances()).filter((r) => norm(r.dossier + ' ' + (r.contact || '')).includes(q));
        if (!found.length) return { modifie: false, raison: 'Aucune relance en cours ne correspond à « ' + a.recherche + ' ».' };
        if (found.length > 1) return { modifie: false, raison: 'Plusieurs relances correspondent, demande laquelle.', choix: found.slice(0, 8) };
        row = found[0];
      }
      // porte unique (10/11) : mêmes dominos que dans l'appli (tâche « relancer X » liée rangée quand l'attente finit)
      const action = a.action || (isDay(a.prochaine_relance) ? 'date' : a.notes ? 'notes' : '');
      if (!action) throw new Error('Rien à modifier.');
      if (action === 'repondu' && !a.notes) { const x = await (await import('./_coeur/recu.js')).recu(null, { notionId: row.id, row, par: 'claude' }); if (x.note) throw new Error(x.note); return { modifie: true, effets: x.effets, ...row, statut: 'Répondu' }; } // REL9 (cœur absent)
      const r = await changerRelance(row.id, action, { row, prochaine: a.prochaine_relance, notes: a.notes });
      await relanceModifiee(row.id, action, isDay(a.prochaine_relance) ? a.prochaine_relance : null);
      return Object.assign({ modifie: true, effets: r.effets }, r.relance);
    }
  }
];

// V3 (2e relecture du 06/12) : un secret écrit est masqué (••••) jusqu'à la fin de sa phrase, la réponse le dit ; refus complet
// seulement pour le titre d'une fiche. retenir : même règle dans retenirDiscussion (api/_souvenirs.js).
for (const o of OUTILS) if (o.name === 'maj_dossier') o.run = avecSecretsMasques(o.run.bind(o), { refuser: [] });
