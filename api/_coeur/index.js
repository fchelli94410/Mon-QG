// Cœur de Mon QG — le SEUL point d'écriture des tâches, relances, questions et dossiers.
// Écran, oral, Claude (MCP) et robots de nuit appellent ces fonctions, jamais la base directement.
// Principe : vérifier ce qui existe → mettre à jour au lieu de recréer → dans le doute, une question Oui/Non.
// Chaque changement est inscrit dans l'historique (qui, quand, avant, après) : tout s'explique et s'annule.

import { baseSupabase } from './base.js';
import { joindreDetail, empreinte, cleTexte, comparer, contactCle, hash, mots } from './texte.js';
import { horsListe } from './technique.js';
import { jourParis, ajouterJours, joursOuvres } from './dates.js';
import { reponseFerme, prochaineRelanceParDefaut, apresRelanceEnvoyee, estEvenement, relancesADecider } from './regles.js';
import { jugerDoublon, choisirDossier, avisDonne } from './juge.js';
import { lireReponse, titreRepondre, echecLecture, lectureRatee, CLE_DOUTE, cleDoute } from './lecteur.js';
import { guichet, brancheCoach, choixReel } from './guichet.js'; import { PRENOM } from '../_config.js';

export function coeur({ base = baseSupabase(), aujourdhui = () => jourParis(), qui = 'mon-qg', juge = jugerDoublon, choisir = choisirDossier, lire = lireReponse } = {}) {
  const trace = async (table, element, action, avant, apres, par = qui) => {
    await base.inserer('qg_historique', { table_nom: table, element_id: element, action, avant: avant || null, apres: apres || null, par, quand: new Date().toISOString() });
  };

  // Insère ; si la base répond « déjà présent », renvoie l'élément existant (jamais de doublon, jamais d'erreur muette).
  async function insererOuRetrouver(table, ligne) {
    try {
      return { ligne: await base.inserer(table, ligne), cree: true };
    } catch (e) {
      if (!e.conflit) throw e;
      const champ = e.champ && ligne[e.champ] != null ? e.champ : ligne.source_id != null ? 'source_id' : 'cle';
      const candidats = await base.lire(table, { [champ]: ligne[champ] });
      const existant = candidats.find((r) => r.statut === 'ouverte') || candidats[0];
      if (!existant) throw e;
      return { ligne: existant, cree: false };
    }
  }

  // ---------- Questions Oui/Non ----------
  // 04/12 (règle A) : TOUTE question passe par le guichet (guichet.js) : réponse déjà connue → pas de question ;
  // même mail / fil / attente → une seule ; réponse → journal + fiche. insererQuestion est l'écriture brute, réservée au guichet.
  async function insererQuestion(q) {
    const { ligne, cree } = await insererOuRetrouver('qg_questions', q);
    return { ligne, cree };
  }
  let g = null;
  const leGuichet = () => g || (g = guichet({ base, trace, aujourdhui, inserer: insererQuestion, executer: (a, ch) => executer(a, ch), creerTache: (d) => creerTache(d), repondre: (id, ch) => repondre(id, ch), noterDefaut: (d) => import('../_bilan_nuit.js').then((m) => m.noterDefaut(d)) }));
  const poserQuestion = (d) => leGuichet().poser(d);

  async function repondre(idQuestion, choix, { avant = /** @type {Function | null} */ (null) } = {}) {
    const q = await base.un('qg_questions', 'id', idQuestion);
    if (!q) throw new Error('question introuvable');
    choix = choixReel(q, choix); // Oui / Non → le choix d'origine que l'action comprend
    if (q.statut !== 'ouverte') return { deja: true, question: q };
    // 27/11 (audit) : on prend la question AVANT d'agir (verrou de version) : deux appuis rapides n'agissent qu'une fois
    let prise;
    try { prise = await base.modifier('qg_questions', q.id, { statut: 'repondue', reponse: choix, repondu_le: aujourdhui() }, q.version); }
    catch (e) { if (e.concurrence) return { deja: true, question: q }; throw e; }
    try {
      const avantRes = avant ? await avant(q, choix) : null;
      const resultat = await executer(q.action, choix);
      await trace('qg_questions', q.id, 'repondue', null, { choix });
      // F : réponse notée tout de suite au journal et sur la fiche du sujet ; vaut aussi pour les questions rattachées
      await leGuichet().apresReponse(prise, choix, { par: qui === 'claude' ? `${PRENOM} (via Claude)` : qui === 'garde' ? 'l’appli (papier lu, rangé seul, D211)' : `${PRENOM}` }).catch((e) => console.warn('après réponse', e.message));
      return { question: prise, resultat, avant: avantRes };
    } catch (e) {
      // l'action a échoué : la question est rendue, Franck pourra répondre à nouveau
      await base.modifier('qg_questions', q.id, { statut: 'ouverte', reponse: null, repondu_le: null }, prise.version).catch(() => {});
      throw e;
    }
  }

  // Ce que fait une réponse. Une seule liste d'actions possibles, connue à l'avance.
  async function executer(action, choix) {
    const oui = choix === 'Oui' || choix === (action && action.choix_oui);
    switch (action && action.type) {
      case 'meme_tache':
        return oui ? fusionnerTache(action.existant, action.donnees) : creerTache({ ...action.donnees, forcer: true });
      case 'meme_relance':
        return oui ? fusionnerRelance(action.existant, action.donnees) : creerRelance({ ...action.donnees, forcer: true });
      // 03/12 : deux tâches déjà dans la liste qui se ressemblent (passage de nuit) : Oui = réunies en une
      case 'reunir_taches':
        return oui ? reunirTaches(action.garder, action.retirer) : { rien: true };
      // 03/12 : à quel dossier rattacher cette tâche ou attente ? (choix = titre du dossier, ou « Aucun dossier »)
      case 'rattacher': {
        if (choix === 'Aucun dossier') { await base.etatEcrire('sans-dossier:' + action.id, { le: aujourdhui() }); return { rien: true }; }
        const dossierId = (action.options || {})[choix];
        return dossierId ? rattacher(action.table, action.id, dossierId, choix) : { rien: true };
      }
      case 'reunir_relances':
        return oui ? reunirRelances(action.garder, action.retirer) : { rien: true };
      case 'fermer_relance':
        return !oui ? { rien: true, brouillon_relance: action.relance } : action.element ? (await import('./ecrire2.js')).cocherElement({ base, action, jour: aujourdhui(), fermer: () => fermerRelance(action.relance, 'reponse', action.mail || null) }) : fermerRelance(action.relance, 'reponse', action.mail || null);
      case 'creer_relance':
        return oui ? creerRelance({ ...action.donnees, forcer: true }) : { rien: true };
      case 'etape_dossier': {
        // 03/12 (Franck) : dossier que rien ne fait avancer → « continuer (comment ?) ou finir »
        if (choix === 'Dossier fini') return finirDossier(action.dossier, action.titre);
        const verbe = { 'Envoyer un mail': 'Écrire un mail', 'Appeler': 'Appeler', 'Me déplacer': 'Me déplacer', 'Autre action': 'Choisir la prochaine action' }[choix];
        if (!verbe) return { rien: true };
        return creerTache({ titre: `${verbe} : ${action.titre}`, date: ajouterJours(aujourdhui(), 1), dossier_id: action.dossier, source: 'revue', forcer: true });
      }
      case 'un_jour':
        // T6 : « Un jour » depuis plus de 30 jours : Demain, Dans une semaine, Poubelle ou Garder (30 jours de plus)
        if (choix === 'Poubelle') return supprimerTache(action.tache);
        if (choix === 'Demain') return deplacerTache(action.tache, ajouterJours(aujourdhui(), 1));
        if (choix === 'Dans une semaine') return deplacerTache(action.tache, ajouterJours(aujourdhui(), 7));
        if (choix === 'Garder') return changerTache(action.tache, () => ({ un_jour_depuis: aujourdhui() }), 'gardee');
        if (/^\d{4}-\d{2}-\d{2}$/.test(choix)) return deplacerTache(action.tache, choix);
        return { rien: true };
      // M7 : expéditeur douteux : la réponse devient une règle permanente (jamais reposée)
      case 'regle_expediteur':
        await base.etatEcrire('regle-mail:' + action.adresse, { ranger: oui, nom: action.nom || null, le: aujourdhui() });
        return { regle: oui ? 'ranger' : 'garder' };
      // D2 : objectif de fin proposé pour un projet : Oui = gardé ; Non = à écrire par Franck sur la page Dossiers
      case 'objectif_projet':
        if (oui) return objectifDossier(action.projet, action.texte);
        await base.etatEcrire('objectif:' + action.projet, { refuse: action.texte, le: aujourdhui() });
        return { objectif: null };
      case 'decider_relance':
        await base.etatEcrire('decide:' + action.relance, { choix, le: aujourdhui() }); // pas reposée avant 14 jours
        if (choix === 'Abandonner') return fermerRelance(action.relance, 'abandon');
        if (choix === 'Relancer encore' || choix === 'Relancer') return reporterRelance(action.relance, aujourdhui());
        if (choix === 'Attendre 2 semaines') return reporterRelance(action.relance, ajouterJours(aujourdhui(), 14));
        if (choix === 'Appeler') {
          await reporterRelance(action.relance, prochaineRelanceParDefaut(aujourdhui()));
          return creerTache({ titre: `Appeler ${action.qui || 'ton contact'} pour ${action.objet || ''}`.trim().slice(0, 120), date: aujourdhui() /* REL7, spec § 4.10 : tâche du jour */, dossier_id: action.dossier || null, source: 'decision', source_id: `appel:${action.relance}:${aujourdhui()}`, forcer: true });
        }
        return { rien: true };
      // 28/11 : un mail envoyé règle une tâche (question posée par robots.js, questionEnvoiTache)
      case 'envoi_regle_tache': {
        if (!/^Oui/.test(choix)) return { rien: true };
        const r = await terminerTache(action.tache);
        if (/attends/.test(choix) && action.relance) { const rel = await creerRelance({ ...action.relance, forcer: true }); return { ...r, relance: rel.relance, relance_action: rel.action }; }
        return r;
      }
      // 04/12 : anciennes questions du Coach reprises dans la file unique
      case 'coach_dossier':
        return /^(Oui|Non)$/.test(choix) ? (await brancheCoach()).repondreDossier(action.dossier, choix) : { rien: true };
      case 'coach_lien':
        return oui && action.mail && action.fiche ? (await brancheCoach()).lierFiche(action.mail, action.fiche) : { rien: true };
      // 06/12 (COL11) : SCI au régime inconnu : Oui / IR = IR (2072 chaque avril), Non / IS = IS ; autre réponse = erreur, la question
      // est rendue et reposée. Gardé dans qg_etat « regime-sci:<groupe> », lu par api/_papiers_demandes.js (demandesSeules).
      case 'regime_sci': {
        const regime = { Oui: 'IR', IR: 'IR', Non: 'IS', IS: 'IS' }[choix]; if (!regime) throw new Error('réponse attendue : IR ou IS');
        await base.etatEcrire('regime-sci:' + action.groupe, { regime, nom: action.nom || null, le: aujourdhui() }); return { regime };
      }
      case 'boite_quoi': return (await import('../_boite_question.js')).repondreBoite(action, choix, { etatLire: async (c) => (await base.etats(c))[''] ?? null, etatEcrire: (c, v) => base.etatEcrire(c, v), poser: poserQuestion }); // 06/12 (COL4) ; 07/12 (point 2) : « Non » retenu, question suivante posée
      case 'rien_en_trop': return (await import('../_rien_en_trop.js')).repondreRienEnTrop(action, choix); // 06/12 (COL18) : facture sans paiement ou hors note de frais
      case 'adresse_relance': return (await import('./relancesDues.js')).repondreAdresse({ relance: (id) => base.un('qg_relances', 'id', id), changerRelance, fermerRelance, reporterRelance, creerTache, aujourdhui }, action, choix); // C119 : attente sans adresse
      case 'coach_claude': // comme « info » (default) : aucune action
      default:
        return { rien: true };
    }
  }

  // ---------- Demandes pour Claude (28/11) ----------
  // Ce que Mon QG ne sait pas faire seul (écrire un mail, chercher un document…) dit au micro ou à Siri : gardé ici,
  // Claude le voit au début de la discussion suivante (lire_en_premier), le fait, puis le coche. Jamais deux fois la même.
  async function demanderAClaude(demande) {
    const texte = String(demande || '').replace(/\s+/g, ' ').trim();
    if (!texte) throw new Error('demande vide');
    const cle = 'pour-claude:' + hash(empreinte(texte) || texte, 12);
    const deja = (await base.etats(cle))[''];
    if (deja && deja.statut === 'ouverte') return { action: 'deja', demande: deja };
    const d = { texte, statut: 'ouverte', le: new Date().toISOString(), jour: aujourdhui() };
    await base.etatEcrire(cle, d);
    return { action: 'cree', demande: { cle, ...d } };
  }
  async function demandesPourClaude() {
    const l = await base.etats('pour-claude:');
    return Object.entries(l).map(([k, v]) => ({ id: k, ...v })).filter((x) => x.statut === 'ouverte').sort((a, b) => String(a.le).localeCompare(String(b.le)));
  }
  async function demandeFaite(id, compteRendu = '') {
    const cle = 'pour-claude:' + String(id).replace(/^pour-claude:/, '');
    const d = (await base.etats(cle))[''];
    if (!d) throw new Error('demande introuvable');
    await base.etatEcrire(cle, { ...d, statut: 'faite', fait_le: new Date().toISOString(), compte_rendu: String(compteRendu || '').slice(0, 500) });
    return { action: 'faite', texte: d.texte };
  }

  // ---------- Tâches ----------
  // donnees : { titre, detail, date (AAAA-MM-JJ ou null = « un jour »), source, source_id (ex. 'mail:<id>'), mail_lien,
  //             groupe (ex. 'retours-amazon'), dossier_id, forcer }
  // Renvoie { action: 'cree' | 'maj' | 'question', tache?, question? }.
  async function creerTache(d) {
    const titre = String(d.titre || '').trim();
    if (!titre) throw new Error('titre vide');
    const date = d.date === undefined ? aujourdhui() : d.date;
    if (d.source === 'robot') return (await import('./technique.js')).noterTechnique(base, { ...d, titre, date, par: qui }); // TAC2 : jamais dans la liste
    // 1. Même source (même mail) : jamais deux tâches, même si la première est faite.
    if (d.source_id) {
      const deja = await base.un('qg_taches', 'source_id', d.source_id);
      if (deja) return { action: 'maj', tache: deja, raison: 'meme_source' };
    }
    // 2. Même genre (ex. retours Amazon) : une seule tâche ouverte, on compte.
    if (d.groupe) {
      const ouvertes = await base.lire('qg_taches', { groupe: d.groupe, statut: 'ouverte' });
      if (ouvertes.length) {
        const g = ouvertes[0];
        const nb = (g.nb_groupe || 1) + 1;
        const apres = await base.modifier('qg_taches', g.id, { nb_groupe: nb, titre: d.titre_groupe ? d.titre_groupe(nb) : g.titre, detail: [g.detail, d.detail].filter(Boolean).join(' · ').slice(0, 600) }, g.version);
        await trace('qg_taches', g.id, 'groupe+1', { nb_groupe: nb - 1 }, { nb_groupe: nb });
        return { action: 'maj', tache: apres, raison: 'groupe' };
      }
    }
    // 3. Même chose formulée autrement, parmi les tâches ouvertes.
    if (!d.forcer) {
      const ouvertes = (await base.lire('qg_taches', { statut: 'ouverte' })).filter((t) => d.source === 'garde' || !horsListe(t)); // C153 : jamais fondue dans une tâche que l'utilisateur ne voit pas
      const v = comparer(titre, ouvertes);
      if (v.verdict === 'meme') return fusionnerTache(v.element.id, { ...d, date });
      if (v.verdict === 'doute') {
        // 03/12 : l'IA tranche d'abord ; Franck n'est dérangé que si elle n'est pas sûre à 90 %
        const j = /** @type {{ verdict: string, raison?: string, certitude?: number } | null} */ (await Promise.resolve().then(() => juge({ titre, detail: d.detail, date }, v.element, { genre: 'tache' })).catch(() => null));
        if (!avisDonne(j)) return creerTache({ ...d, date, forcer: true }); // C85 : juge en panne ou muet = tâche créée, le passage du soir revoit la paire
        if (j && j.verdict === 'meme') {
          const r = await fusionnerTache(v.element.id, { ...d, date });
          await trace('qg_taches', v.element.id, 'doublon-auto', null, { titre, raison: j.raison || '' });
          return { ...r, raison: 'doublon_auto' };
        }
        if (j && j.verdict === 'different') return creerTache({ ...d, date, forcer: true });
        const { question } = await poserQuestion({
          cle: `meme_tache:${v.element.id}:${cleTexte(titre)}`, // C85 : empreinte ET marques de la nouvelle tâche
          texte: `« ${court(titre)} » : c'est la même chose que « ${court(v.element.titre)} » ?`,
          action: { type: 'meme_tache', existant: v.element.id, donnees: { ...d, date } }
        });
        // 27/11 (audit) : déjà répondue un autre jour : la réponse gardée s'applique ; 08/12 : « pas claire » = Non (rien de perdu)
        if (question.statut === 'repondue') return question.reponse === 'Oui' ? fusionnerTache(v.element.id, { ...d, date }) : creerTache({ ...d, date, forcer: true });
        return { action: 'question', question, proche: v.element };
      }
    }
    // 4. Nouvelle tâche. La clé (empreinte) est unique parmi les tâches ouvertes : un second appel identique
    //    au même instant (deux appareils, deux robots) retombe sur la première au lieu d'en créer une autre.
    const ligne = {
      cle: cleTexte(titre) || hash(titre), // relecture G1 : numéros et lettres isolées comptent
      source_id: d.source_id || null,
      titre: titre.slice(0, 120),
      detail: d.detail || null,
      date,
      un_jour_depuis: date ? null : aujourdhui(),
      statut: 'ouverte',
      source: d.source || qui,
      mail_lien: d.mail_lien || null,
      groupe: d.groupe || null,
      nb_groupe: d.groupe ? 1 : null,
      dossier_id: d.dossier_id || null,
      notion_id: d.notion_id || null,
      ordre: d.ordre ?? null,
      ...(d.un_jour_depuis && !date ? { un_jour_depuis: d.un_jour_depuis } : {})
    };
    const { ligne: t, cree } = await insererOuRetrouver('qg_taches', ligne);
    if (cree) await trace('qg_taches', t.id, 'creee', null, { titre: t.titre, date: t.date });
    if (cree) await (await import('./estimations.js')).estimerALaCreation(base, t, d.estimation).catch(() => {}); // TAC13 : priorité et durée gardées avec la tâche
    return { action: cree ? 'cree' : 'maj', tache: t };
  }

  async function fusionnerTache(id, d) {
    const t = await base.un('qg_taches', 'id', id);
    if (!t) throw new Error('tâche introuvable');
    const patch = {};
    if (d.detail && !String(t.detail || '').includes(d.detail)) patch.detail = joindreDetail(t.detail, d.detail);
    // la date la plus proche l'emporte (on ne repousse jamais en silence une chose déjà prévue)
    if (d.date && (!t.date || d.date < t.date)) { patch.date = d.date; patch.un_jour_depuis = null; }
    if (d.mail_lien && !t.mail_lien) patch.mail_lien = d.mail_lien;
    if (!Object.keys(patch).length) return { action: 'maj', tache: t, raison: 'meme' };
    const apres = await base.modifier('qg_taches', id, patch, t.version);
    await trace('qg_taches', id, 'fusionnee', t, patch);
    return { action: 'maj', tache: apres, raison: 'meme' };
  }

  const DOM = qui !== 'garde'; // C121 (M3) : un geste de robot (« garde », robots de nuit et de la compta) ne fait jamais de domino
  // C121 : dominos du cœur (dominosCoeur.js, ne lève jamais), un seul niveau ; { dominos: false } = sans (synchro, fusions, « Changer »)
  const dominos = (genre, avant, apres) => import('./dominosCoeur.js').then((m) => m[genre]({ base, aujourdhui, fermerRelance, reporterRelance, supprimerTache }, avant, apres)).catch((e) => { console.warn('dominos du cœur :', e.message); return []; }); // F5 : module illisible = geste gardé, sans domino
  async function changerTache(id, patch, action, dom = false) {
    for (let essai = 0; essai < 3; essai++) {
      const t = await base.un('qg_taches', 'id', id);
      if (!t) throw new Error('tâche introuvable');
      try {
        const apres = await base.modifier('qg_taches', id, patch(t), t.version);
        await trace('qg_taches', id, action, { statut: t.statut, date: t.date }, { statut: apres.statut, date: apres.date });
        if (dom) await dominos('apresTache', t, apres);
        return { action, tache: apres };
      } catch (e) {
        if (e.conflit) throw new Error('Une tâche identique est déjà ouverte : rien changé');
        if (!e.concurrence) throw e;
      }
    }
    throw new Error('tâche modifiée trop souvent en même temps');
  }

  // Cocher (« faite ») : idempotent, une tâche cochée deux fois reste cochée une fois.
  const terminerTache = (id, { dominos: d = DOM } = {}) => changerTache(id, (t) => (t.statut === 'faite' ? {} : { statut: 'faite', fait_le: new Date().toISOString() }), 'faite', d);
  // Effacer : sort de toutes les listes et de tous les compteurs, sans être comptée faite.
  const supprimerTache = (id, { dominos: d = DOM } = {}) => changerTache(id, () => ({ statut: 'supprimee' }), 'supprimee', d);
  const rouvrirTache = (id, { dominos: d = DOM } = {}) => changerTache(id, () => ({ statut: 'ouverte', fait_le: null }), 'rouverte', d);
  // Réordonner à la main (T11) : la carte prend la place entre ses deux voisines.
  const ordonnerTache = (id, ordre) => changerTache(id, () => ({ ordre: Number(ordre) }), 'ordonnee');
  // Déplacer : une date, ou null pour « Un jour ».
  const deplacerTache = (id, date, { dominos: d = DOM } = {}) => changerTache(id, (t) => ({ date: date || null, un_jour_depuis: date ? null : (t.un_jour_depuis || aujourdhui()) }), 'deplacee', d);
  // ECR43 (C100) : le titre écrit sur place dans la fiche des 8 jours (120 caractères au plus)
  const renommerTache = (id, titre) => changerTache(id, () => ({ titre: String(titre).trim().slice(0, 120) }), 'renommee');

  // ---------- Relances (j'attends quelqu'un) et échéances (je dois agir avant une date) ----------
  // donnees : { objet, contact, destinataires [adresses], genre 'attente'|'echeance', envoye_le, prochaine,
  //             mail_internet_id, conversation_id, envoye_a_instant, mail_lien, dossier_id, source, forcer }
  async function creerRelance(d) {
    const objet = String(d.objet || '').trim();
    if (!objet) throw new Error('objet vide');
    const genre = d.genre === 'echeance' ? 'echeance' : 'attente';
    const envoye = joursOuvres(d.envoye_le, 0) || aujourdhui(); // jour de Paris, sans heure (REL5)
    const prochaine = joursOuvres(d.prochaine, 0) || (genre === 'attente' ? prochaineRelanceParDefaut(envoye) : null);
    if (!prochaine) throw new Error(genre === 'echeance' ? 'une échéance a une date butoir' : 'une attente a toujours une date de relance (REL5)');
    const sourceId = d.source_id ? String(d.source_id) : d.mail_internet_id ? 'envoi:' + String(d.mail_internet_id).replace(/^<|>$/g, '').toLowerCase() : null;

    if (sourceId) {
      const deja = await base.un('qg_relances', 'source_id', sourceId);
      if (deja) return { action: 'maj', relance: deja, raison: 'meme_mail' };
    }
    if (!d.forcer) {
      const ouvertes = (await base.lire('qg_relances', { statut: 'ouverte' })).filter((r) => r.genre === genre);
      // Même personne (ou même fil de mail) : on compare l'objet ; la même personne rend le doute plus fort.
      const memeFil = d.conversation_id && ouvertes.find((r) => r.conversation_id === d.conversation_id);
      if (memeFil) return fusionnerRelance(memeFil.id, { ...d, prochaine });
      const memePersonne = d.contact ? ouvertes.filter((r) => memeContact(r.contact, d.contact)) : [];
      const texte = (x) => `${x.objet}`;
      const v1 = comparer(objet, memePersonne, texte);
      const v2 = v1.verdict === 'nouveau' ? comparer(objet, ouvertes, texte) : v1;
      const v = v1.verdict !== 'nouveau' ? v1 : (v2.verdict === 'meme' ? { ...v2, verdict: 'doute' } : { verdict: 'nouveau' });
      if (v.verdict === 'meme') return fusionnerRelance(v.element.id, { ...d, prochaine });
      if (v.verdict === 'doute' || memePersonne.length) {
        // même personne déjà attendue : on demande toujours avant d'ouvrir une seconde attente
        const proche = v.element || memePersonne.sort((a, b) => b.cree_le.localeCompare(a.cree_le))[0];
        // 03/12 : l'IA tranche d'abord ; Franck n'est dérangé que si elle n'est pas sûre à 90 %
        const j = /** @type {{ verdict: string, raison?: string, certitude?: number }} */ (await juge({ objet, contact: d.contact, prochaine }, proche, { genre: 'relance' }).catch(() => ({ verdict: 'doute' })));
        if (j.verdict === 'meme') {
          const r = await fusionnerRelance(proche.id, { ...d, prochaine });
          await trace('qg_relances', proche.id, 'doublon-auto', null, { objet, raison: j.raison || '' });
          return { ...r, raison: 'doublon_auto' };
        }
        if (j.verdict === 'different') return creerRelance({ ...d, prochaine, forcer: true });
        const { question } = await poserQuestion({
          cle: `meme_relance:${proche.id}:${empreinte(objet)}`,
          texte: `${court(proche.contact || '', 30) ? court(proche.contact, 30) + ' : ' : ''}« ${court(objet)} », c'est la même attente que « ${court(proche.objet)} » ?`,
          action: { type: 'meme_relance', existant: proche.id, donnees: { ...d, prochaine } }
        });
        if (question.statut === 'repondue') return question.reponse === 'Oui' ? fusionnerRelance(proche.id, { ...d, prochaine }) : creerRelance({ ...d, prochaine, forcer: true });
        return { action: 'question', question, proche };
      }
    }
    const ligne = {
      cle: `${genre}:${contactCle(d.contact) || '-'}:${empreinte(objet)}`.slice(0, 300),
      source_id: sourceId,
      genre,
      objet: objet.slice(0, 200),
      contact: d.contact || null,
      destinataires: (d.destinataires || []).map((x) => String(x).toLowerCase()),
      envoye_le: envoye,
      envoye_a_instant: d.envoye_a_instant || null,
      prochaine,
      nb_relances: d.nb_relances || 0,
      statut: 'ouverte',
      notion_id: d.notion_id || null,
      mail_internet_id: d.mail_internet_id || null,
      conversation_id: d.conversation_id || null,
      mail_lien: d.mail_lien || null,
      dossier_id: d.dossier_id || null,
      source: d.source || qui
    };
    const { ligne: r0, cree } = await insererOuRetrouver('qg_relances', ligne); const r = cree ? await (await import('./ecrire2.js')).remplirElements(base, r0) : r0; // éléments de l'attente (spec technique § 2.1)
    if (cree) await trace('qg_relances', r.id, 'creee', null, { objet: r.objet, prochaine: r.prochaine });
    return { action: cree ? 'cree' : 'maj', relance: r };
  }

  async function fusionnerRelance(id, d) {
    const r = await base.un('qg_relances', 'id', id);
    if (!r) throw new Error('relance introuvable');
    const patch = {};
    if (d.prochaine && (!r.prochaine || d.prochaine < r.prochaine)) patch.prochaine = d.prochaine;
    if (d.mail_internet_id && !r.mail_internet_id) { patch.mail_internet_id = d.mail_internet_id; patch.conversation_id = d.conversation_id || r.conversation_id; }
    const dest = [...new Set([...(r.destinataires || []), ...((d.destinataires || []).map((x) => x.toLowerCase()))])];
    if (dest.length !== (r.destinataires || []).length) patch.destinataires = dest;
    if (!Object.keys(patch).length) return { action: 'maj', relance: r, raison: 'meme' };
    const apres = await base.modifier('qg_relances', id, patch, r.version);
    await trace('qg_relances', id, 'fusionnee', null, patch);
    return { action: 'maj', relance: apres, raison: 'meme' };
  }

  async function changerRelance(id, patch, action, dom = false) {
    for (let essai = 0; essai < 3; essai++) {
      const r = await base.un('qg_relances', 'id', id);
      if (!r) throw new Error('relance introuvable');
      try {
        const apres = await base.modifier('qg_relances', id, patch(r), r.version);
        await trace('qg_relances', id, action, { statut: r.statut, prochaine: r.prochaine }, { statut: apres.statut, prochaine: apres.prochaine });
        if (dom) await dominos('apresRelance', r, apres);
        return { action, relance: apres };
      } catch (e) { if (!e.concurrence) throw e; }
    }
    throw new Error('relance modifiée trop souvent en même temps');
  }

  const fermerRelance = (id, raison = 'reponse', mail = null, { dominos: d = DOM } = {}) =>
    changerRelance(id, (r) => (r.statut !== 'ouverte' ? {} : { statut: 'fermee', ferme_raison: raison, ferme_par: mail, ferme_le: aujourdhui() }), 'fermee', d);
  const reporterRelance = (id, date, { dominos: d = DOM } = {}) => changerRelance(id, () => ({ prochaine: date }), 'reportee', d); // aucun domino (D3 va de la tâche à l'attente)

  // Franck vient d'envoyer une relance (même fil ou même personne) : +1, nouvelle date ; après 2, question « on décide ».
  async function relanceEnvoyee(id, envoyeLe = aujourdhui()) {
    const res = await changerRelance(id, (r) => {
      const a = apresRelanceEnvoyee(r, envoyeLe);
      return { nb_relances: a.nb_relances, prochaine: a.prochaine };
    }, 'relancee');
    return res;
  }

  // 03/12 : réponse certaine (même fil) → l'IA la LIT avant de fermer (lecteur.js).
  //   reponse → fermée ; accuse → reste ouverte (mail marqué lu, plus jamais pris pour une réponse) ;
  //   question → fermée + tâche « X demande : … » ; doute → question Oui/Non à Franck.
  //   inconnu (IA en panne) → audit 11 (M2) : l'attente RESTE OUVERTE, relue au passage suivant ; au 10e échec, tâche
  //   « Réponse à lire à la main », jamais de fermeture (lecteur.js : lectureRatee). Retours en plus : 'garder' | 'a-lire'.
  // mail : { id, internet_id, de, de_nom, objet, texte, lien }
  async function reponseLue(r, mail) {
    const cleMail = String(mail.id || mail.internet_id || '');
    const echec = await echecLecture(base, r, cleMail);
    if (echec.illisible || echec.tache) return echec.tache ? { fait: 'a-lire', tache: echec.tache } : { fait: 'garder', panne: true };
    const l = /** @type {{ genre: string, demande?: string }} */ (await lire(r, mail).catch(() => ({ genre: 'inconnu' })));
    if (l.genre === 'inconnu' || !l.genre) return lectureRatee({ base, trace, creerTache, aujourdhui }, r, mail, cleMail, echec);
    if (l.genre === 'accuse') {
      if (cleMail) await base.etatEcrire('accuse:' + cleMail, { relance: r.id, le: aujourdhui() });
      await trace('qg_relances', r.id, 'accuse-reception', null, { mail: cleMail, objet: mail.objet || null });
      return { fait: 'accuse' };
    }
    if (l.genre === 'doute') {
      const { question, nouvelle } = await poserQuestion({
        cle: `reponse:${r.id}:${cleMail.toLowerCase()}`,
        texte: `${mail.de_nom || mail.de} a écrit « ${court(mail.objet)} » : est-ce la vraie réponse pour « ${court(r.objet)} » ? (Non = j'attends encore)`,
        action: { type: 'fermer_relance', relance: r.id, mail: mail.internet_id || null },
        contexte: { mail_lien: mail.lien || null, qui: mail.de_nom || mail.de || null, objet: mail.objet || null, quand: mail.recu || mail.quand || null, echeance: r.prochaine || null }
      });
      if (cleMail) await base.etatEcrire(CLE_DOUTE + cleDoute(r.id, cleMail), { le: aujourdhui() }); // C158
      return { fait: 'doute', question: nouvelle ? question.id : null };
    }
    await fermerRelance(r.id, 'reponse', mail.internet_id || null);
    if (l.genre === 'question') {
      const res = await creerTache({
        titre: titreRepondre(mail.de_nom || r.contact || mail.de, l.demande, mail.objet),
        detail: `Réponse à ton attente « ${court(r.objet, 60)} »`, source: 'reponse', source_id: cleMail ? 'mail:' + cleMail : null,
        mail_lien: mail.lien || null, dossier_id: r.dossier_id || null
      });
      return { fait: 'tache', tache: res.tache || null };
    }
    return { fait: 'fermee' };
  }

  // Un mail vient d'arriver : ferme les relances dont il est la réponse (preuve dans le fil),
  // et pose une question Oui/Non quand ce n'est que probable. Jamais de fermeture sur une simple ressemblance.
  async function mailRecu(mail, { seulementSansNotion = false, lus = null, doutes = null } = {}) {
    if (lus && lus[String(mail.id || mail.internet_id || '')]) return { fermees: [], questions: [] }; // accusé de réception déjà lu
    const ouvertes = (await base.lire('qg_relances', { statut: 'ouverte' })).filter((r) => r.genre === 'attente' && (!seulementSansNotion || !r.notion_id));
    const fermees = [];
    const questions = [];
    for (const r of ouvertes) {
      if (doutes && doutes[cleDoute(r.id, mail.id || mail.internet_id)]) continue; // C158 : déjà lue sans certitude
      const v = reponseFerme(r, mail);
      if (v === 'certain') {
        const l = await reponseLue(r, mail);
        if (l.fait === 'fermee' || l.fait === 'tache') fermees.push(r.id);
        else if (l.question) questions.push(l.question);
      } else if (v === 'probable') {
        const { question, nouvelle } = await poserQuestion({
          cle: `reponse:${r.id}:${String(mail.id || mail.internet_id || '').toLowerCase()}`, // id d’abord, comme cleMail (relecture C86) : la clé d’une question déjà posée ne change pas
          texte: `${mail.de_nom || mail.de} a écrit « ${court(mail.objet)} » : c'est la réponse pour « ${court(r.objet)} » ?`,
          action: { type: 'fermer_relance', relance: r.id, mail: mail.internet_id || null },
          contexte: { mail_lien: mail.lien || null, qui: mail.de_nom || mail.de || null, objet: mail.objet || null, quand: mail.recu || mail.quand || null, echeance: r.prochaine || null }
        });
        if (nouvelle) questions.push(question.id);
      }
    }
    return { fermees, questions };
  }

  // ---------- Dossiers ----------
  // Un dossier = une fiche Notion (son id sert de dossier_id) + deux états dans le cœur :
  //   objectif:<id>     son objectif de fin (D1 : pas d'objectif, pas de dossier) ;
  //   dossier-fini:<id> fini (la fiche Notion est archivée la nuit, rien n'est supprimé).
  // (La table qg_dossiers du schéma n'est pas utilisée : les dossiers restent des fiches Notion.)
  async function objectifDossier(id, texte) {
    const t = String(texte || '').trim();
    if (!id || !t) return { action: 'refus', raison: 'objectif vide' };
    await base.etatEcrire('objectif:' + id, { texte: t.slice(0, 200), le: aujourdhui() });
    await trace('dossier', id, 'objectif', null, { texte: t.slice(0, 200) });
    return { action: 'objectif', texte: t.slice(0, 200) };
  }

  // D7 : dossier fini → ses attentes et échéances ouvertes se ferment ; ses tâches ouvertes sont renvoyées (Franck décide).
  async function finirDossier(id, titre = '') {
    if (!id) return { action: 'refus' };
    await base.etatEcrire('dossier-fini:' + id, { titre: titre || null, le: aujourdhui() });
    const fermees = [];
    for (const r of (await base.lire('qg_relances', { statut: 'ouverte' })).filter((x) => x.dossier_id === id)) {
      await fermerRelance(r.id, 'dossier_fini', null, { dominos: false }); fermees.push(r.objet); // C121 : D4 inchangé, tâches laissées à Franck
    }
    const taches = (await base.lire('qg_taches', { statut: 'ouverte' })).filter((x) => x.dossier_id === id).map((t) => ({ id: t.id, titre: t.titre }));
    await trace('dossier', id, 'fini', null, { attentes_fermees: fermees.length });
    return { action: 'fini', attentes_fermees: fermees, taches_ouvertes: taches };
  }

  // R8 : attente relancée 2 fois sans réponse, date revenue → une question « on décide » (jamais deux fois la même échéance).
  async function deciderRelances({ max = 5 } = {}) {
    let n = 0;
    const decides = await base.etats('decide:').catch(() => ({}));
    const recent = ajouterJours(aujourdhui(), -14);
    for (const r of relancesADecider(await base.lire('qg_relances', { statut: 'ouverte' }), aujourdhui())) {
      if (n >= max) break;
      if (decides[r.id] && decides[r.id].le >= recent) continue;
      const qui = String(r.contact || '').replace(/<[^>]*>/g, '').trim() || 'ton contact';
      const { nouvelle } = await poserQuestion({
        cle: `decider:${r.id}:${r.prochaine}`,
        texte: `${qui} n'a pas répondu à « ${court(r.objet)} » malgré ${r.nb_relances} relances : on fait quoi ?`,
        choix: ['Relancer encore', 'Appeler', 'Attendre 2 semaines', 'Abandonner'],
        action: { type: 'decider_relance', relance: r.id, qui, objet: court(r.objet, 60), dossier: r.dossier_id || null },
        contexte: { titre: court(r.objet), sous: `${qui} : ${r.nb_relances} relances sans réponse. Relancer, appeler, attendre ou abandonner ?` }
      });
      if (nouvelle) n++;
    }
    return n;
  }

  // Commentaire libre (écrit ou dicté) sur une tâche ou une relance : noté daté dans l'historique, rien d'autre ne change.
  async function commenter(table, id, texte) {
    const t = String(texte || '').trim();
    if (!t) throw new Error('commentaire vide');
    const el = await base.un(table, 'id', id);
    if (!el) throw new Error('introuvable');
    await trace(table, id, 'commentaire', null, { texte: t.slice(0, 1500), jour: aujourdhui() });
    return { element: el };
  }
  async function commentaires(id) {
    return (await base.lire('qg_historique', { element_id: id })).filter((h) => h.action === 'commentaire').map((h) => ({ texte: h.apres.texte, jour: h.apres.jour, quand: h.quand }));
  }

  // « C'est la même que… » (Franck, 27/11) : deux tâches réunies en une. On garde celle choisie, on y ajoute le détail
  // et la date la plus proche de l'autre, et l'autre est rangée (ni faite, ni comptée).
  async function reunirTaches(garderId, retirerId) {
    if (garderId === retirerId) throw new Error('même tâche');
    const r = await base.un('qg_taches', 'id', retirerId);
    if (!r) throw new Error('tâche introuvable');
    const g = await fusionnerTache(garderId, { detail: r.detail ? `${r.titre} : ${r.detail}` : r.titre, date: r.date, mail_lien: r.mail_lien });
    const s = await supprimerTache(retirerId, { dominos: false }); // C121 : une fusion n'est pas un geste (pas de domino)
    await trace('qg_taches', retirerId, 'reunie', null, { avec: garderId });
    return { garde: g.tache, retiree: s.tache };
  }

  // 03/12 (Franck : « traite les doublons seul à 90 %, je n'interviens que sur un vrai doute ») : chaque nuit, les tâches
  // ouvertes qui se ressemblent sont jugées ; sûr = réunies (la plus ancienne gardée) ; pas sûr = une question Oui/Non.
  // Deux attentes réunies : la plus ancienne garde la date de relance la plus proche ; l'autre est close (« réunie »).
  async function reunirRelances(garderId, retirerId) {
    if (garderId === retirerId) throw new Error('même attente');
    const r = await base.un('qg_relances', 'id', retirerId);
    if (!r) throw new Error('relance introuvable');
    const g = await fusionnerRelance(garderId, { prochaine: r.prochaine, destinataires: r.destinataires || [], mail_internet_id: r.mail_internet_id, conversation_id: r.conversation_id });
    if (r.statut === 'ouverte') await fermerRelance(retirerId, 'abandon', null, { dominos: false });
    await trace('qg_relances', retirerId, 'reunie', null, { avec: garderId });
    return { garde: g.relance };
  }

  // ---------- Rattachement au dossier (03/12, Franck) ----------
  async function rattacher(table, id, dossierId, titre = '') {
    const patch = () => ({ dossier_id: dossierId });
    const r = table === 'qg_taches' ? await changerTache(id, patch, 'rattachee') : await changerRelance(id, patch, 'rattachee');
    await trace(table, id, 'dossier', null, { dossier: dossierId, titre });
    const el = r.tache || r.relance;
    const { copierDossier } = await import('./miroir.js');
    await copierDossier(table, el, dossierId, titre);
    return r;
  }

  // Chaque nuit : tâches et attentes ouvertes sans dossier. 1) lien déjà présent dans Notion ; 2) l'IA sûre à 90 % ;
  // 3) sinon une question (3 dossiers au plus + « Aucun dossier »), 5 questions par nuit au plus.
  // dossiers : [{ id, titre, ou, contact }] (fiches ouvertes) ; parentNotion(table, el) : id du dossier déjà lié dans Notion.
  /** @param {{ dossiers?: any[], parentNotion?: (table: string, el: any) => Promise<any>, max?: number, maxQuestions?: number }} [opts] */
  async function rattacherDossiers({ dossiers = [], parentNotion = async () => null, max = 40, maxQuestions = 5 } = {}) {
    const bilan = { rattachees: /** @type {string[]} */ ([]), questions: 0, aucun: 0 };
    if (!dossiers.length) return bilan;
    const ids = new Set(dossiers.map((d) => d.id));
    const sans = await base.etats('sans-dossier:').catch(() => ({}));
    // audit 03/12 : un élément déjà en question, ou laissé en doute il y a moins de 7 jours, n'est pas repris chaque nuit
    // (avant : les 40 mêmes repassaient à l'IA toutes les nuits, les suivants jamais)
    const vus = await base.etats('rattacher-vu:').catch(() => ({}));
    const enQuestion = new Set((await base.lire('qg_questions', { statut: 'ouverte' })).map((q) => q.cle));
    const ilYa7 = ajouterJours(aujourdhui(), -7);
    const tous = [
      ...(await base.lire('qg_taches', { statut: 'ouverte' })).map((x) => ({ table: 'qg_taches', el: x })),
      ...(await base.lire('qg_relances', { statut: 'ouverte' })).map((x) => ({ table: 'qg_relances', el: x }))
    ].filter(({ el }) => !(el.dossier_id && ids.has(el.dossier_id)) && !sans[el.id] && !enQuestion.has(`rattacher:${el.id}`) && !(vus[el.id] && vus[el.id].le > ilYa7));
    const elements = tous.slice(0, max);
    bilan.restants = tous.length - elements.length; // P4 : la limite est dite, pas muette
    for (const { table, el } of elements) {
      const nom = el.titre || el.objet;
      const lie = await parentNotion(table, el).catch(() => null);
      if (lie && ids.has(lie)) {
        await rattacher(table, el.id, lie, (dossiers.find((d) => d.id === lie) || {}).titre || '');
        bilan.rattachees.push(`${nom} → ${(dossiers.find((d) => d.id === lie) || {}).titre}`);
        continue;
      }
      const c = /** @type {{ verdict: string, dossier?: any, choix: any[] }} */ (await choisir(el, dossiers).catch(() => ({ verdict: 'doute', choix: [] })));
      if (c.verdict === 'sur' && c.dossier === 'aucun') { await base.etatEcrire('sans-dossier:' + el.id, { le: aujourdhui(), par: 'ia' }); bilan.aucun++; continue; }
      if (c.verdict === 'sur') { await rattacher(table, el.id, c.dossier.id, c.dossier.titre); bilan.rattachees.push(`${nom} → ${c.dossier.titre}`); continue; }
      if (bilan.questions >= maxQuestions || !c.choix.length) { if (!c.choix.length) await base.etatEcrire('rattacher-vu:' + el.id, { le: aujourdhui() }).catch(() => {}); continue; }
      const options = Object.fromEntries(c.choix.map((d) => [court(d.titre, 50), d.id]));
      const { nouvelle } = await poserQuestion({
        cle: `rattacher:${el.id}`,
        texte: `« ${court(nom)} » : à quel dossier la rattacher ?`,
        choix: [...Object.keys(options), 'Aucun dossier'],
        action: { type: 'rattacher', table, id: el.id, options },
        contexte: { titre: court(nom), sous: 'À quel dossier la rattacher ?' }
      });
      if (nouvelle) bilan.questions++;
    }
    return bilan;
  }

  async function nettoyerDoublons({ max = 20, evenements = [] } = {}) {
    // TAC9 (08/12/2026) : tâches ressemblantes, toutes les paires (api/_coeur/regroupement.js) ; puis attentes et rendez-vous
    const bilan = await (await import('./regroupement.js')).regrouperTaches({ base, juge, poserQuestion, reunirTaches, trace, aujourdhui }, { max });
    // 03/12 : une paire déjà jugée (différentes, ou question déjà posée) n'est plus renvoyée à l'IA à chaque passage
    const vus = await base.etats('juge:').catch(() => ({}));
    const paire = (a, b) => [a, b].sort().join(':');
    const noter = (a, b, verdict) => base.etatEcrire('juge:' + paire(a, b), { verdict, le: aujourdhui() }).catch(() => {});
    // Attentes du même genre en double (ex. deux attentes « taxe d'habitation Arles »)
    const rel = (await base.lire('qg_relances', { statut: 'ouverte' })).sort((a, b) => String(a.cree_le || '').localeCompare(String(b.cree_le || '')));
    const closes = new Set();
    for (let i = 1; i < rel.length && bilan.jugees < max; i++) {
      const r = rel[i];
      const avant = rel.slice(0, i).filter((x) => !closes.has(x.id) && x.genre === r.genre);
      const v = comparer(r.objet, avant, (x) => x.objet);
      if (v.verdict === 'nouveau' || vus[paire(r.id, v.element.id)]) continue;
      bilan.jugees++;
      const j = await juge(r, v.element, { genre: 'relance' }).catch(() => ({ verdict: 'doute' }));
      if (j.verdict !== 'meme') await noter(r.id, v.element.id, j.verdict);
      if (j.verdict === 'different') continue;
      if (j.verdict === 'meme') {
        await reunirRelances(v.element.id, r.id);
        closes.add(r.id);
        bilan.reunies.push(`${r.objet} → ${v.element.objet}`);
        continue;
      }
      const { nouvelle } = await poserQuestion({
        cle: `reunir-r:${[r.id, v.element.id].sort().join(':')}`,
        texte: `« ${court(r.objet)} » : c'est la même attente que « ${court(v.element.objet)} » ?`,
        action: { type: 'reunir_relances', garder: v.element.id, retirer: r.id },
        contexte: { titre: court(r.objet), sous: `Tu attends aussi une réponse sur « ${court(v.element.objet)} ». C’est la même chose ?` }
      });
      if (nouvelle) bilan.questions++;
    }
    // Rendez-vous de l'agenda qui disent la même chose qu'une tâche (ex. rdv « Vider le compte Binance » + tâche Binance) :
    // la tâche reste (c'est elle qu'on coche), le rendez-vous n'est plus montré en double à l'accueil.
    const restantes = (await base.lire('qg_taches', { statut: 'ouverte' }));
    bilan.rdv = 0;
    for (const e of evenements) {
      if (!e || !e.id || !e.titre || bilan.jugees >= max * 2) continue;
      const v = comparer(e.titre, restantes);
      if (v.verdict === 'nouveau' || vus[paire('rdv-' + e.id, v.element.id)]) continue;
      bilan.jugees++;
      const j = v.verdict === 'meme' ? { verdict: 'meme' } : await juge({ titre: e.titre, date: String(e.debut || '').slice(0, 10) }, v.element, { genre: 'tache' }).catch(() => ({ verdict: 'doute' }));
      if (j.verdict !== 'meme') { await noter('rdv-' + e.id, v.element.id, j.verdict); continue; }
      await base.etatEcrire('rdv-tache:' + e.id, { tache: v.element.id, titre: e.titre, le: aujourdhui() });
      bilan.rdv++;
    }
    return bilan;
  }

  return {
    base, poserQuestion, guichet: leGuichet, executer, repondre, commenter, commentaires, reunirTaches, reunirRelances, nettoyerDoublons, rattacher, rattacherDossiers,
    demanderAClaude, demandesPourClaude, demandeFaite,
    creerTache, terminerTache, supprimerTache, rouvrirTache, deplacerTache, ordonnerTache, renommerTache,
    creerRelance, fermerRelance, reporterRelance, relanceEnvoyee, mailRecu, reponseLue,
    objectifDossier, finirDossier, deciderRelances
  };
}

// Même personne : une adresse mail en commun, ou au moins 2 mots du nom en commun (1 si le nom n'a qu'un mot).
// « SIP Arles (impots.gouv) » = « SIP Arles (impots.gouv) – Mme Verlhac » = « SIP Arles ; conciliateur@dgfip… ».
export function memeContact(a, b) {
  if (!a || !b) return false;
  const adr = (s) => new Set((String(s).toLowerCase().match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) || []));
  const A1 = adr(a), B1 = adr(b);
  if ([...A1].some((x) => B1.has(x))) return true;
  const noms = (s) => mots(String(s).replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, ' ')).filter((m) => m.length > 2 && !/^\d+$/.test(m));
  const A = noms(a), B = noms(b);
  if (!A.length || !B.length) return false;
  return A.filter((m) => B.includes(m)).length >= Math.min(2, A.length, B.length);
}

const court = (s, n = 60) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };

// ---------- Agenda ----------
// Prépare un rendez-vous Outlook. Refuse un rendez-vous sans heure (c'est une tâche).
// L'étiquette cachée (propriété étendue) porte la clé : Mon QG vérifie qu'elle n'existe pas avant de créer, et
// `transactionId` empêche Outlook de créer deux fois le même rendez-vous si l'envoi est répété.
export const PROP_CLE_RDV = 'String {7c3e2a51-6f0d-4b8e-9a2c-5d1e8f3b6a10} Name QgCle';

export function cleRendezVous({ date, heure, titre }) {
  return `rdv:${date}T${heure}:${mots(titre).filter((m) => m !== 'rdv').sort().join('-')}`.slice(0, 200);
}

// Titre d'agenda clair : sans « RDV » en double, première lettre en majuscule, 60 caractères au plus.
export function titreRendezVous(titre) {
  let t = String(titre || '').replace(/\s+/g, ' ').replace(/^(rdv|rendez-vous)\s*(avec\s+)?(le\s+|la\s+|les\s+)?/i, '').replace(/[.;,\s]+$/, '').trim();
  if (!t) t = 'Rendez-vous';
  t = t.charAt(0).toUpperCase() + t.slice(1);
  return t.length > 60 ? t.slice(0, 59).trim() + '…' : t;
}

// Corps du rendez-vous : toutes les infos utiles, une par ligne, liens cliquables (Outlook et iPhone).
/** @param {{ detail?: string | null, contact?: string | null, telephone?: any, adresse?: string | null, notion?: string | null, mail?: { lien?: string, titre?: string } | null, visio?: string | null, autres?: any[] }} [infos] */
export function corpsRendezVous({ detail, contact, telephone, adresse, notion, mail, visio, autres = [] } = {}) {
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const lien = (url, texte) => `<a href="${esc(url)}">${esc(texte)}</a>`;
  const lignes = [];
  if (detail) lignes.push(`<p>${esc(detail)}</p>`);
  const infos = [];
  if (contact) infos.push(`<b>Avec :</b> ${esc(contact)}`);
  if (telephone) infos.push(`<b>Téléphone :</b> ${lien('tel:' + String(telephone).replace(/[^\d+]/g, ''), telephone)}`);
  if (adresse) infos.push(`<b>Adresse :</b> ${lien('https://maps.apple.com/?q=' + encodeURIComponent(adresse), adresse)}`);
  if (visio) infos.push(`<b>Visio :</b> ${lien(visio, visio)}`);
  if (mail) infos.push(`<b>Mail lié :</b> ${lien(mail.lien, mail.titre || 'ouvrir le mail')}`);
  if (notion) infos.push(`<b>Fiche :</b> ${lien(notion, 'ouvrir la fiche du dossier')}`);
  for (const a of autres) infos.push(esc(a));
  if (infos.length) lignes.push(`<p>${infos.join('<br>')}</p>`);
  lignes.push('<p style="color:#888">Ajouté par Mon QG</p>');
  return lignes.join('');
}

// Minutes entre la veille à 19 h et le début du rendez-vous : le rappel Outlook arrive la veille au soir sur l'iPhone.
export function rappelVeille(date, heure) {
  const instant = (j, h) => {
    // heure de Paris → instant UTC (décalage du jour lui-même : +1 h l'hiver, +2 h l'été)
    const t = Date.parse(`${j}T${h}:00Z`);
    const off = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Paris', timeZoneName: 'shortOffset' }).format(new Date(t)).match(/GMT([+-]\d+)/);
    return t - Number(off ? off[1] : 1) * 3600000;
  };
  const [a, m, d] = date.split('-').map(Number);
  const veille = new Date(Date.UTC(a, m - 1, d - 1)).toISOString().slice(0, 10);
  return Math.round((instant(date, heure) - instant(veille, '19:00')) / 60000);
}

export const CATEGORIE_RDV = 'Rdv Mon QG'; // jamais « Mon QG » : cette catégorie sert aux rappels techniques, cachés partout

// Prépare un rendez-vous Outlook. Refuse un rendez-vous sans heure (c'est une tâche).
// L'étiquette cachée (propriété étendue) porte la clé : Mon QG vérifie qu'elle n'existe pas avant de créer, et
// `transactionId` empêche Outlook de créer deux fois le même rendez-vous si l'envoi est répété.
export function preparerRendezVous({ titre, date, heure, duree_min = 60, lieu = null, ...infos }) {
  if (!estEvenement({ date, heure })) return { erreur: 'sans_heure' };
  const propre = titreRendezVous(titre);
  const cle = cleRendezVous({ date, heure, titre: propre });
  const [a, mo, j] = date.split('-').map(Number);
  const [h, m] = heure.split(':').map(Number);
  const fin = new Date(Date.UTC(a, mo - 1, j, h, m + duree_min)).toISOString().slice(0, 16);
  return {
    cle,
    titre: propre,
    debut: `${date}T${heure}`,
    fin,
    graph: {
      subject: propre,
      start: { dateTime: `${date}T${heure}:00`, timeZone: 'Europe/Paris' },
      end: { dateTime: `${fin}:00`, timeZone: 'Europe/Paris' },
      ...(lieu || infos.adresse ? { location: { displayName: lieu || infos.adresse } } : {}),
      body: { contentType: 'html', content: corpsRendezVous(infos) },
      isReminderOn: true,
      reminderMinutesBeforeStart: 60, // AGE2 (G42, C08) : un seul rappel, 1 h avant (avant : la veille à 19 h, rappelVeille)
      transactionId: uuidDepuis(cle),
      categories: [CATEGORIE_RDV],
      singleValueExtendedProperties: [{ id: PROP_CLE_RDV, value: cle }]
    }
  };
}

// Avant de créer :
//   - même clé, ou même moment avec un titre proche → il existe déjà, on ne recrée pas ;
//   - un autre rendez-vous qui chevauche le créneau → on ne crée pas, on propose le premier créneau libre.
// existants : [{ titre, debut: 'AAAA-MM-JJTHH:MM', fin: 'AAAA-MM-JJTHH:MM', cle? }]
// Renvoie { action: 'creer' | 'existe' | 'chevauchement', evenement?, libre? }.
export function verifierRendezVous(existants, { titre, date, heure, duree_min = 60 }) {
  const propre = titreRendezVous(titre);
  const cle = cleRendezVous({ date, heure, titre: propre });
  const liste = (existants || []).filter((e) => !e.annule && e.debut && e.debut.length > 10);
  const memeCle = liste.find((e) => e.cle === cle);
  if (memeCle) return { action: 'existe', evenement: memeCle };
  const debut = `${date}T${heure}`;
  const memeHeure = liste.filter((e) => e.debut.slice(0, 16) === debut);
  const v = comparer(titreRendezVous(titre), memeHeure, (e) => titreRendezVous(e.titre));
  if (v.verdict === 'meme') return { action: 'existe', evenement: v.element };
  const finDe = (d, min) => { const [a, mo, j] = d.slice(0, 10).split('-').map(Number); const [h, m] = d.slice(11, 16).split(':').map(Number); return new Date(Date.UTC(a, mo - 1, j, h, m + min)).toISOString().slice(0, 16); };
  const chevauche = (d, f) => liste.find((e) => e.debut.slice(0, 16) < f && (e.fin || finDe(e.debut, 60)).slice(0, 16) > d);
  const conflit = chevauche(debut, finDe(debut, duree_min));
  if (!conflit) return { action: 'creer' };
  // premier créneau libre du même jour après le conflit, avant 21 h
  let essai = (conflit.fin || finDe(conflit.debut, 60)).slice(0, 16);
  for (let i = 0; i < 12 && essai.slice(0, 10) === date && essai.slice(11, 16) <= '21:00'; i++) {
    const autre = chevauche(essai, finDe(essai, duree_min));
    if (!autre) return { action: 'chevauchement', evenement: conflit, libre: essai.slice(11, 16) };
    essai = (autre.fin || finDe(autre.debut, 60)).slice(0, 16);
  }
  return { action: 'chevauchement', evenement: conflit, libre: null };
}

function uuidDepuis(s) {
  const h = hash(s, 32);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
