// Outils de Mon QG pour l'appli Claude : lecture du jour, dossiers, journal, tâches (04/12 : sortis de api/mcp.js, bonne pratique 3.4).
import {
  config, notion, toItem, toProperties, assurerNoublie, withRetry, DOMAINS, modifierItem, REGLES, waitUntil, syncRappels, jetonServeur, getMsEvents,
  memoireActive, synchroniser, dernieresDiscussions, dossiersRapides, journalRapide, dossiersOuverts, sommaire, Fiches, QG, verdictTache, tacheCreee,
  tacheModifiee, questionsOuvertes, repondreQuestion, demandesPourClaude, demandeFaite, TZ, dayParis, txt, sel, num, CASE_NAMES, allItems, norm,
  contexteRdv, avertirSources, ECHEANCE_PARAM, avecEcheance, MAIL_PARAM, avecMail, parisDate, findProject, journalDs, rdvParTitre, rdvOutlookFait, sansNotion, lectureCoeur
} from './_outils_aides.js';
import { echeances } from './_calendrier.js';
import { rdvTouche, evenementParis } from './_coeur/rdvJour.js'; // AGE3 (C92) : mêmes rendez-vous du jour que l'accueil et la page Agenda
import { CALENDRIER, PERSO, PRENOM } from './_config.js';
// 05/12 (faille A12) : dates limites fiscales en retard ou à moins de 30 jours, rappelées chaque jour
const echeancesFiscales = (day) => echeances(CALENDRIER, day, { perso: PERSO }).aRappeler;

export const OUTILS = [
  {
    name: 'lire_en_premier',
    title: 'À lire en premier',
    description: `À APPELER EN PREMIER, au tout début de chaque discussion avec ${PRENOM}, avant de répondre. Renvoie ses 5 règles (à appliquer à la lettre), les dossiers à traiter aujourd'hui, le titre des autres dossiers, les dernières décisions et discussions. Détail d'un dossier : mon_dossier. Vocabulaire : on dit « dossier », jamais « sujet ». Lecture seule.`,
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    async run() {
      const ds = journalDs();
      const since = dayParis(new Date(Date.now() - 3 * 86400000));
      const q = (filter, size) => withRetry(() => notion(`data_sources/${ds}/query`, 'POST', { page_size: size, sorts: [{ property: 'Quand', direction: 'descending' }], filter }));
      const line = (r) => { const p = r.properties || {}; return { quand: (p.Quand && p.Quand.date && p.Quand.date.start || '').slice(0, 10), titre: txt(p.Titre), resume: txt(p['Résumé']) || null }; };
      // 11/11 : le sommaire des sujets remplace les 60 dernières décisions (presque toutes des réglages de l'appli, déjà codés).
      // Toutes les décisions restent dans le Journal (mon_journal) ; celles des 3 derniers jours sont renvoyées ici.
      // 17/11 : tout vient de l'index (une demi-seconde) ; Notion seulement si l'index ne répond pas
      const vite = memoireActive();
      const notionDec = () => q({ and: [{ property: 'Type', select: { equals: 'Décision' } }, { property: 'Quand', date: { on_or_after: since } }] }, 20).then((d) => (d.results || []).map(line)).catch(() => []);
      // 17/11 15 h 50 (Franck : « rien n'est à jour ») : une question du Coach restait sur l'accueil 5 h 30 après sa décision prise
      // avec Claude. Claude voit maintenant les questions ouvertes (avec id) et les ferme dans noter_journal (regle_coach).
      // 04/12 (règles A, D) : plus de liste « questions du Coach » ni de file de 5 : le guichet vérifie toutes les questions
      // (et reprend les anciennes du Coach Notion), puis UNE seule est donnée à Claude, la plus urgente.
      const qmqP = questionsOuvertes(1, { notion: false, budgetMs: 8000 }).catch(() => ({ liste: [], en_attente: 0 }));
      const [dec, dos, disc] = await Promise.all([
        vite ? journalRapide('Décision', since, 20).then((l) => (l.length ? l : notionDec())).catch(notionDec) : notionDec(),
        ((vite && !Fiches.coeurActif()) ? dossiersRapides().catch(() => null) : Promise.resolve(null)).then((l) => l || dossiersOuverts().catch(() => null)),
        vite ? dernieresDiscussions(10).catch(() => null) : Promise.resolve(null)
      ]);
      // 17/11 : chaque début de discussion rafraîchit la mémoire en arrière-plan (mails, Notion, OneDrive) sans ralentir la réponse
      if (memoireActive()) waitUntil(synchroniser({ budgetMs: 40000 }).catch(() => {}));
      // 18/11 (Franck : « Claude ne fait que de la merde ») : cette lecture faisait plusieurs pages et noyait les règles.
      // Maintenant : 5 règles, les sujets dus aujourd'hui (ligne complète), les autres en titre seul, 5 décisions, 5 discussions.
      const auj = dayParis(new Date());
      const som = dos ? sommaire(dos) : null;
      const dus = som ? som.en_cours.filter((d) => d.prochain_point && d.prochain_point <= auj) : [];
      const autres = som ? som.en_cours.filter((d) => !dus.includes(d)).map((d) => d.ligne.split(' · ')[0]) : [];
      const qmq = await qmqP;
      const dpc = await demandesPourClaude().catch(() => []);
      const pannes = await (async () => (Fiches.coeurActif() ? (await import('./_coeur/technique.js')).pannesPourClaude((await import('./_coeur/index.js')).coeur({ qui: 'claude' }).base) : []))().catch(() => []); // C146
      const aFaire = await (async () => (Fiches.coeurActif() ? (await import('./_coeur/technique.js')).travailPourClaude((await import('./_coeur/index.js')).coeur({ qui: 'claude' }).base) : []))().catch(() => []); // C153
      return {
        regles: REGLES.map((r, i) => `${i + 1}. ${r}`),
        dossiers_du_jour: som ? dus.map((d) => ({ id: d.id, ligne: d.ligne })) : 'indisponible : utilise mes_dossiers',
        autres_dossiers: autres,
        decisions_recentes: (dec || []).slice(0, 5).map((d) => d.quand + ' : ' + d.titre),
        discussions_recentes: (disc || []).slice(0, 5).map((d) => d.quand + ' : ' + d.titre + ' (' + d.id + ')'),
        ...(qmq && qmq.liste && qmq.liste.length ? { question_du_moment: qmq.liste[0], questions_en_attente: qmq.en_attente } : {}),
        ...(Array.isArray(dpc) && dpc.length ? { demandes_pour_claude: dpc } : {}),
        ...(pannes.length ? { pannes_de_robots: pannes } : {}),
        ...(aFaire.length ? { travail_pour_claude: aFaire } : {}),
        consigne: "Question réglée dans la discussion : noter_journal avec regle_coach = son id (elle se ferme aussi seule si maj_dossier, retenir ou noter_journal disent que son point est réglé)."
          + (Array.isArray(dpc) && dpc.length ? ` Demandes pour Claude (dites par ${PRENOM} au micro ou à Siri) : fais-les toi-même d'abord, une par une (mail = brouillon_mail, jamais envoyé ; document = chercher_document), puis demande_faite (id, compte rendu court) ; dis-lui en une ligne ce qui est fait.` : '')
          + (aFaire.length ? ` Travail pour Claude (C153) : ces listes ne sont plus montrées à ${PRENOM} ; avance-les toi-même (preuve sur le relevé, le fichier ou le mail) et ne lui pose que la question à laquelle lui seul peut répondre, une à la fois.` : '')
          + (pannes.length ? ` Pannes de robots : c'est ton travail, plus celui de ${PRENOM} (C146) ; répare-les toi-même, et ne lui en parle que s'il est seul à pouvoir agir.` : '')
          + (qmq && qmq.liste && qmq.liste.length ? ` Question du moment (C130, 14/12 : ${PRENOM} ne veut plus de questions) : lis toi-même le mail (outlook_email_search, toute la conversation et ses réponses), puis réponds avec repondre_question (id, choix exact) seulement si le mail le dit clairement ; sinon ne réponds pas et passe. Dis-lui en une ligne ce que tu as répondu et pourquoi. La suivante viendra au prochain lire_en_premier.` : '')
      };
    }
  },
  {
    name: 'demande_faite',
    title: 'Demande pour Claude faite',
    description: `Coche une demande de ${PRENOM} dite au micro ou à Siri (demandes_pour_claude de lire_en_premier), une fois que tu l'as réellement faite. compte_rendu : une phrase (ex. « Brouillon prêt dans Outlook »).`,
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, compte_rendu: { type: 'string' } }, required: ['id'] },
    async run(a) { return demandeFaite(String(a.id || ''), String(a.compte_rendu || '')); }
  },
  {
    name: 'repondre_question',
    title: 'Répondre à une question de Mon QG',
    description: `Enregistre la réponse de ${PRENOM} à une question Oui/Non de Mon QG (question_du_moment de lire_en_premier) : même effet qu'un appui sur l'accueil (rendez-vous posé dans l'agenda, doublon réuni, relance fermée…). Réponse donnée par ${PRENOM}, ou par Claude après lecture du mail quand il le dit clairement (C130, 14/12) ; jamais devinée.`,
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'id de la question (question_du_moment)' }, choix: { type: 'string', description: `Le choix de ${PRENOM}, exactement comme dans la liste choix (ex. Oui, Non, OK, Annuler) ; pour « À qui envoyer la relance … ? », l'adresse mail du destinataire est aussi acceptée` } }, required: ['id', 'choix'] },
    async run(a) { return repondreQuestion(String(a.id || ''), String(a.choix || '')); }
  },
  {
    name: 'ma_journee',
    title: 'Ma journée',
    description: `Journée de ${PRENOM} pour aujourd'hui (ou une date donnée). LIS D'ABORD liste_du_jour : la liste de l'écran de Mon QG, dans son ordre (ce qui est en tête est à faire d'abord ; échéances de la veille comprises) ; les listes du_jour, en_retard et attentes_a_relancer en sont le détail. Aussi : rendez-vous de l'agenda Outlook (acceptés et provisoires), tâches du jour, tâches en retard non faites, attentes et échéances arrivées à date, et dates limites fiscales en retard ou à moins de 30 jours (echeances_fiscales : à dire à ${PRENOM}). Champ avertissement (mails pas lus, robot en panne) : à dire d'abord, la liste n'est alors pas à jour. Chaque rendez-vous Outlook arrive avec son contexte : personnes, derniers mails échangés, fiche du dossier liée, site de leur société, et son id (ms_…) : rendez-vous passé ou fait = modifier_tache avec cet id et fait=true. Lecture seule.`,
    inputSchema: { type: 'object', properties: { date: { type: 'string', description: 'Jour voulu au format AAAA-MM-JJ. Par défaut : aujourd’hui (heure de Paris).' } } },
    annotations: { readOnlyHint: true },
    async run(args) {
      const day = /^\d{4}-\d{2}-\d{2}$/.test(String(args.date || '')) ? args.date : dayParis(new Date());
      // 18/11 (audit) : agenda Outlook et liste Notion lus en même temps
      const agendaP = (async () => {
        const at = await jetonServeur('Calendars.ReadWrite offline_access');
        const debut = new Date(day + 'T00:00:00Z'); debut.setUTCHours(debut.getUTCHours() - 14);
        const fin = new Date(day + 'T00:00:00Z'); fin.setUTCHours(fin.getUTCHours() + 38);
        const r = at ? await getMsEvents(at, debut.toISOString(), fin.toISOString()) : { error: 'Outlook non connecté' };
        // 18/11 (chrono) : le contexte des rendez-vous se prépare pendant la lecture de Notion (avant : après, à la suite)
        const duJour = r.events ? r.events.filter((e) => rdvTouche(evenementParis(e), day)) : [];
        const ctx = r.events ? await contexteRdv(at, duJour.slice(0, 6)).catch((e) => ({ _erreur: e.message })) : {};
        return { r, duJour, ctx };
      })();
      agendaP.catch(() => {});
      // 03/12 phase 2 : les tâches viennent du cœur (la vérité) ; Notion ne sert plus qu'au nom des dossiers
      if (QG.actif()) {
        // 04/12 : noms des dossiers lus dans le cœur (fiches), plus dans Notion
        const [fiches, j, avert] = await Promise.all([dossiersOuverts().catch(() => []), QG.journee(day), avertirSources('jour')]); // C90 (M2) : D1, D6 lus en parallèle
        const dossiers = Object.fromEntries(fiches.map((d) => [d.id, d.titre]));
        let outlook = [], note = null;
        try {
          const { r, duJour, ctx } = await agendaP;
          if (r.events) {
            outlook = duJour.map((e) => ({ id: e.id, titre: e.title, type: 'Rendez-vous Outlook', date: e.date.start, fin: e.date.end, ...(ctx[e.id] ? { contexte: ctx[e.id] } : {}) }));
            if (ctx._erreur) note = 'Contexte des rendez-vous indisponible (' + ctx._erreur + ')';
          } else note = 'Rendez-vous Outlook indisponibles (' + (r.error || 'connexion') + ') : utiliser le connecteur Microsoft 365.';
        } catch { note = 'Rendez-vous Outlook indisponibles : utiliser le connecteur Microsoft 365.'; }
        return { jour: day, liste_du_jour: j.liste || [], rendez_vous_outlook: outlook, du_jour: j.du_jour.map((t) => QG.courteTache(t, dossiers)), en_retard: j.en_retard.map((t) => QG.courteTache(t, dossiers)),
          attentes_a_relancer: j.a_relancer.map((r) => QG.courteRelance(r, dossiers)), echeances_fiscales: echeancesFiscales(day), ...(note ? { note } : {}), ...(avert ? { avertissement: avert } : {}) };
      }
      // 18/11 (chrono) : seulement les fiches utiles ici (datées, et les dossiers pour leur nom) : moins de pages à lire
      const items = await allItems({ or: [{ property: 'Date', date: { is_not_empty: true } }, { property: 'Type', select: { equals: 'Projet' } }] });
      const projets = Object.fromEntries(items.filter((i) => i.type === 'Projet').map((i) => [i.id, i.title]));
      const short = (i) => ({
        id: i.id, titre: i.title, type: i.type, domaine: i.domain || null,
        date: i.date ? i.date.start : null,
        case: i.case ? `${i.case} ${CASE_NAMES[i.case]}` : null,
        duree_min: i.duration, dans_dossier: i.parent ? (projets[i.parent] || null) : null, lien: i.url
      });
      const dated = /** @type {any[]} */ (items.filter((i) => i.date && ['Tâche', 'Agenda', 'À trier'].includes(i.type)));
      const ofDay = dated.filter((i) => i.date.start.slice(0, 10) === day).sort((a, b) => (a.case || 9) - (b.case || 9));
      const late = dated.filter((i) => i.type !== 'Agenda' && i.date.start.slice(0, 10) < day);
      // Rendez-vous Outlook du jour (acceptés et provisoires), avec le jeton gardé côté serveur
      let outlook = [], note = null;
      try {
        const { r, duJour, ctx } = await agendaP;
        if (r.events) {
          // 12/11 : chaque rendez-vous arrive avec son contexte (qui, derniers mails, fiche du sujet, site de la société),
          // pour qu'une discussion Claude normale réponde « à quel sujet » sans s'arrêter à l'agenda
          // 18/11 : avec son id, pour le cocher fait avec modifier_tache (avant : impossible, il restait affiché)
          outlook = duJour.map((e) => ({ id: e.id, titre: e.title, type: 'Rendez-vous Outlook', date: e.date.start, fin: e.date.end, ...(ctx[e.id] ? { contexte: ctx[e.id] } : {}) }));
          if (ctx._erreur) note = 'Contexte des rendez-vous indisponible (' + ctx._erreur + ')';
        }
        else note = 'Rendez-vous Outlook indisponibles (' + (r.error || 'connexion') + ') : utiliser le connecteur Microsoft 365.';
      } catch { note = 'Rendez-vous Outlook indisponibles : utiliser le connecteur Microsoft 365.'; }
      return { jour: day, rendez_vous_outlook: outlook, du_jour: ofDay.map(short), en_retard: late.map(short), echeances_fiscales: echeancesFiscales(day), ...(note ? { note } : {}) };
    }
  },
  {
    name: 'mes_dossiers', // DOS5 : ancien nom « mes_projets » encore accepté (api/_outils_noms.js, réglage ecran.finAliasOutils)
    title: 'Mes dossiers',
    description: `Dossiers ouverts de ${PRENOM} (un dossier = un objectif, plusieurs tâches), avec leur état, leur domaine et leurs tâches restantes. Lecture seule.`,
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    async run() {
      if (QG.actif()) {
        // 03/12 phase 2 : les tâches restantes viennent du cœur (rattachées au dossier par son id)
        // 04/12 : fiches lues dans le cœur
        const [fiches, parDossier] = await Promise.all([dossiersOuverts(), QG.tachesParDossier()]);
        return { dossiers: fiches.map((d) => ({ titre: d.titre, etat: d.etat || null, domaine: d.domaine || null, lien: d.url, id: d.id,
          taches_restantes: (parDossier[d.id] || []).map((t) => ({ id: t.id, titre: t.titre, date: t.date || null })) })) };
      }
      const items = await allItems();
      const projets = items.filter((i) => i.type === 'Projet');
      return {
        dossiers: projets.map((p) => {
          const taches = items.filter((t) => t.parent === p.id && t.type !== 'Projet');
          return {
            titre: p.title, etat: p.projState || null, domaine: p.domain || null, lien: p.url,
            id: p.id,
            taches_restantes: taches.map((t) => ({ id: t.id, titre: t.title, date: t.date ? t.date.start : null }))
          };
        })
      };
    }
  },
  {
    name: 'mon_journal',
    title: 'Mon journal',
    description: 'Dernières lignes du Journal Mon QG (bilans du soir, décisions, activité, mails à valider) des 8 derniers jours, et les mesures de « terminé » (compteurs T1 à T8 des 30 derniers jours, dernier tirage de relances à vérifier contre la boîte mail : résultat par noter_journal avec « tirage »). Lecture seule.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    async run() {
      const ds = journalDs();
      const since = dayParis(new Date(Date.now() - 8 * 86400000));
      // MES2, MES3 (08/12) : compteurs de la nuit et tirage du mois, lus dans le cœur (jamais bloquant)
      const mesuresP = import('./_mesures.js').then((m) => m.lireMesuresServeur()).catch((e) => ({ erreur: e.message }));
      const d = await withRetry(() => notion(`data_sources/${ds}/query`, 'POST', {
        page_size: 60,
        sorts: [{ property: 'Quand', direction: 'descending' }],
        filter: { property: 'Quand', date: { on_or_after: since } }
      }));
      return {
        // RET7 (G51, C83) : les anciens « Objectifs » restent dans Notion, ils ne sont plus mis en avant (lignes sans Type gardées)
        lignes: (d.results || []).filter((r) => !/^objectif/i.test(sel((r.properties || {}).Type).trim())).map((r) => {
          const p = r.properties || {};
          return {
            id: r.id, type: sel(p.Type), quand: (p.Quand && p.Quand.date && p.Quand.date.start) || null,
            titre: txt(p.Titre), resume: txt(p['Résumé']) || null, statut: sel(p.Statut) || null,
            serie: num(p['Série'])
          };
        }),
        mesures: await mesuresP
      };
    }
  },
  {
    name: 'ajouter_tache',
    title: 'Ajouter une tâche',
    description: `Crée une tâche pour ${PRENOM} (une chose précise ; sans date = « Un jour »). Un mail reçu qui demande une action a déjà sa tâche « Préparer la réponse » (créée par le tri) : ne la recrée pas. Donne une date si ${PRENOM} en dit une (sinon rien) ; case facultative ; le domaine : Personnel, Immobilier, Professionnel, Formation. Pour un rendez-vous saisi à la main, type « Agenda ». Confirme ensuite en une phrase.`,
    inputSchema: {
      type: 'object',
      required: ['titre', 'detail'],
      properties: { mail: MAIL_PARAM, echeance: ECHEANCE_PARAM,
        titre: { type: 'string', maxLength: 60, description: `Ce qu’il faut faire : 60 caractères maximum, un verbe + quoi, en mots simples que ${PRENOM} comprend tout de suite (ex. « Demander à la conciergerie les recettes AAAA du studio »). Pas de jargon, pas de nom de fichier ni d’outil. Une courte précision entre parenthèses est permise (ex. « Appeler Paul (clé du studio) »). Tout le reste de ce que ${PRENOM} a dit va dans detail.` },
        detail: { type: 'string', description: `OBLIGATOIRE. Une phrase claire qui dit de quoi on parle (qui, quoi, pourquoi), affichée sur la carte dans Mon QG : ${PRENOM} doit comprendre sans rien ouvrir (ex. « L’agence demande si le technicien de la box peut passer le 17/11 et quand récupérer les clés »). Seulement des faits dits par ${PRENOM} ou lus dans un mail, jamais une évidence ni un conseil. Le contexte complet va aussi dans la fiche.` },
        date: { type: 'string', description: 'AAAA-MM-JJ, ou AAAA-MM-JJTHH:MM pour une heure précise (heure de Paris) : devient un vrai rendez-vous Outlook, pas une tâche.' },
        domaine: { type: 'string', enum: DOMAINS },
        case: { type: 'integer', minimum: 1, maximum: 4 },
        duree_min: { type: 'number', description: 'Durée estimée en minutes.' },
        dans_dossier: { type: 'string', description: 'Nom (ou début du nom) du dossier dont la tâche fait partie, s’il y en a un.' },
        type: { type: 'string', enum: ['Tâche', 'Agenda'], description: 'Par défaut : Tâche.' },
        forcer_creneau: { type: 'boolean', description: `Seulement si ${PRENOM} a dit Oui pour poser le rendez-vous par-dessus un autre déjà dans l’agenda (créneau pris).` },
        forcer: { type: 'boolean', description: `À mettre à true seulement si ${PRENOM} confirme que c’est une AUTRE tâche qu’une tâche proche déjà existante.` },
        noublie: { type: 'string', maxLength: 140, description: `Un seul rappel vraiment utile que ${PRENOM} a donné pour cette tâche (ex. « prendre les photos d'identité » pour le passeport), affiché sous la carte dans Mon QG. Jamais un rappel évident ; vide si rien d'utile.` }
      }
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    async run(a) {
      if (String(a.detail || '').trim().length < 15) throw new Error(`Détail manquant : écris en une phrase de quoi parle la tâche (qui, quoi, pourquoi), pour que ${PRENOM} comprenne la carte sans rien ouvrir.`);
      if (String(a.titre || '').trim().length > 60) throw new Error('Titre trop long (' + String(a.titre).trim().length + ' caractères) : 60 maximum. Réécris-le en un verbe + quoi, en mots simples, puis réessaie.');
      // AGE1 (G31) : une heure précise = un vrai rendez-vous Outlook (un seul rappel, 1 h avant : AGE2), à la place d'une tâche ;
      // pas posé (créneau pris sans accord, Outlook injoignable, refus) : la tâche est créée quand même, l'heure dans le détail (G2)
      /** @type {any} */
      const rdv = await (await import('./_coeur/rdvHeure.js')).rendezVousOutil(a).catch((e) => { console.warn('rendez-vous :', e.message); return { garder: true, note: 'Rendez-vous pas posé (erreur) : tâche gardée avec l’heure. Dis-le.' }; });
      // posé ou déjà dans l'agenda : le mail est rangé comme traité (même chemin qu'une tâche faite), il n'attend aucune tâche
      if (rdv && !rdv.garder) return avecMail(a, rdv.cree ? await avecEcheance(a, String(rdv.date).slice(0, 10), rdv) : rdv);
      const rdvNote = rdv && rdv.garder ? { rendez_vous_non_pose: rdv.note } : {};
      if (rdv && rdv.detail) a = { ...a, detail: rdv.detail };
      // 27/11 refonte : le cœur dit d'abord si la tâche existe déjà (mêmes règles que l'écran : même chose formulée
      // autrement = on ne recrée pas ; doute = une question Oui/Non à Franck). Sans réponse du cœur : ancienne vérification.
      const verdict = a.forcer || a.type === 'Agenda' ? null : await verdictTache(a.titre);
      if (verdict && verdict.verdict === 'meme') return { ...rdvNote, cree: false, deja: true, raison: `Cette tâche existe déjà : ne la recrée pas. Pour la déplacer ou la cocher, modifier_tache avec son id. Dis à ${PRENOM} : « Déjà dans ta liste. »`, existante: verdict.proche };
      if (verdict && verdict.verdict === 'doute') return { ...rdvNote, cree: false, doublon_possible: true, raison: `Tâche proche déjà ouverte. Pose UNE question Oui/Non à ${PRENOM} : « C’est la même que « … » ? ». Oui = ne recrée pas. Non = renvoie avec forcer=true.`, proches: [verdict.proche] };
      if (!a.forcer && !verdict && !(QG.actif() && lectureCoeur())) { // RET3 : lue dans le cœur = jamais de liste Notion relue
        // anti-doublon : une tâche ouverte avec 2 mots-clés en commun, ou un titre inclus dans l’autre
        const mots = (t) => norm(t).split(/[^a-z0-9]+/).filter((m) => m.length > 3);
        const mien = mots(a.titre);
        const vu = norm(a.titre);
        const proches = (await allItems()).filter((i) => i.type !== 'Projet' && !i.archived && i.title).filter((i) => {
          const n = norm(i.title);
          const com = mots(i.title).filter((m) => mien.includes(m));
          return (n && (n.includes(vu) || vu.includes(n))) || com.length >= 2;
        });
        if (proches.length) return { ...rdvNote, cree: false, doublon_possible: true, raison: 'Tâche proche déjà ouverte. Si c’est la même, ne la recrée pas. Si c’est une autre, renvoie avec forcer=true.', proches: proches.slice(0, 5).map((i) => ({ id: i.id, titre: i.title, date: i.date ? i.date.start : null })) };
      }
      const input = { title: a.titre, type: a.type === 'Agenda' ? 'Agenda' : 'Tâche' };
      if (a.date) input.date = { start: parisDate(a.date) };
      if (a.domaine) input.domain = a.domaine;
      if (a.case) input.case = a.case;
      if (a.duree_min) input.duration = a.duree_min;
      input.detail = a.detail;
      if (a.noublie) input.noublie = a.noublie;
      if (!sansNotion()) await assurerNoublie(); // RET3 : colonnes de la base Notion plus jamais lues
      let projetTrouve = null;
      const dansDossier = a.dans_dossier || a.projet; // DOS5 : « projet » = ancien nom du champ, encore accepté
      if (dansDossier) {
        const p = await findProject(dansDossier);
        if (p) { input.parent = p.id; projetTrouve = p.title; }
      }
      const { dataSource } = config();
      const pageNotion = () => withRetry(() => notion('pages', 'POST', {
        parent: { type: 'data_source_id', data_source_id: dataSource },
        properties: toProperties(input),
        ...(a.detail ? { children: [{ object: 'block', type: 'paragraph', paragraph: { rich_text: [{ type: 'text', text: { content: String(a.detail).slice(0, 1900) } }] } }] } : {})
      }));
      // 03/12 phase 2 : la tâche naît dans le cœur (rattachée à son dossier) ; Notion ne reçoit qu'une copie
      // RET3 (C91) : lue dans le cœur = un « Agenda » sans heure naît aussi dans le cœur (copié dans Notion tant que la copie est gardée)
      if ((input.type !== 'Agenda' || lectureCoeur()) && QG.actif()) {
        const d = a.date ? parisDate(a.date) : null;
        const n = await QG.creerTache({ noublie: a.noublie || null, titre: a.titre, detail: a.detail, date: d ? d.slice(0, 10) : null, heure: d && d.length > 10 ? d.slice(11, 16) : null, dossier_id: input.parent || null });
        if (!n.cree) return { cree: false, deja: true, raison: `Cette tâche existe déjà : ne la recrée pas. Dis à ${PRENOM} : « Déjà dans ta liste. »`, existante: QG.courteTache(n.tache) };
        let copie = null;
        if (sansNotion()) copie = { url: null }; // RET3 : pas de copie Notion, champ lien gardé (vide)
        else try { const it = toItem(await pageNotion()); await QG.lierNotion('qg_taches', n.tache.id, it.id); copie = it; }
        catch (e) { console.warn('copie Notion de la tâche :', e.message); }
        if (d && d.length > 10) waitUntil(syncRappels({ force: true }).catch((e) => console.warn('rappels :', e.message)));
        return avecMail(a, await avecEcheance(a, n.tache.date, { cree: true, id: n.tache.id, titre: n.tache.titre, date: d, domaine: a.domaine || null,
          dans_dossier: projetTrouve, dans_dossier_non_trouve: dansDossier && !projetTrouve ? dansDossier : undefined, ...rdvNote, ...(copie ? { lien: copie.url } : { note: 'Tâche enregistrée ; la copie Notion a échoué (sans effet sur Mon QG).' }) }), { garder: true });
      }
      const created = await pageNotion();
      const it = toItem(created);
      if (input.type !== 'Agenda') await tacheCreee(it, a); // inscrite aussi dans le cœur (liée par son id Notion)
      if (input.date && String(input.date.start || '').length > 10) waitUntil(syncRappels({ force: true }).catch((e) => console.warn('rappels :', e.message)));
      return avecMail(a, await avecEcheance(a, it.date ? String(it.date.start).slice(0, 10) : null, { cree: true, id: it.id, titre: it.title, date: it.date ? it.date.start : null, case: it.case, domaine: it.domain || null,
        dans_dossier: projetTrouve, dans_dossier_non_trouve: dansDossier && !projetTrouve ? dansDossier : undefined, ...rdvNote, lien: it.url }), { garder: !it.archived });
    }
  },
  {
    name: 'modifier_tache',
    title: 'Modifier ou cocher une tâche',
    description: `Modifie une tâche existante de ${PRENOM} : la marquer faite (fait=true coche « Archivé », rien n'est supprimé), l'effacer (effacer=true, plus d'actualité), changer sa date, sa case, son domaine, son titre ou son rappel « N'oublie pas ». Donne l'id (vu dans ma_journee ou mes_dossiers) ; sinon donne le titre et l'outil cherche parmi les tâches non faites. Si plusieurs tâches correspondent, il renvoie la liste : demande alors laquelle à ${PRENOM}. Marche aussi pour un rendez-vous Outlook (id ms_… vu dans ma_journee, ou son titre) : fait=true le sort de Mon QG ; il reste dans l'agenda Outlook avec la catégorie « Fait (Mon QG) », rien n'est supprimé, donc pas besoin du connecteur Microsoft 365 ni de l'accord de ${PRENOM} pour ça.`,
    inputSchema: {
      type: 'object',
      properties: { mail: MAIL_PARAM, echeance: ECHEANCE_PARAM,
        id: { type: 'string' },
        titre_recherche: { type: 'string', description: 'Mots du titre, si pas d’id.' },
        fait: { type: 'boolean' },
        effacer: { type: 'boolean', description: `true = « Effacer » : ${PRENOM} laisse tomber la tâche (plus d'actualité) : elle est rangée mais PAS comptée comme faite. Jamais fait=true dans ce cas.` },
        nouveau_titre: { type: 'string', maxLength: 60, description: '60 caractères maximum, mots simples, sans jargon.' },
        date: { type: 'string', description: 'AAAA-MM-JJ ou AAAA-MM-JJTHH:MM ; chaîne vide pour retirer la date.' },
        case: { type: 'integer', minimum: 1, maximum: 4 },
        domaine: { type: 'string', enum: DOMAINS },
        noublie: { type: 'string', maxLength: 140, description: `Un seul rappel vraiment utile que ${PRENOM} a donné pour cette tâche (ex. « prendre les photos d'identité » pour le passeport), affiché sous la carte dans Mon QG. Jamais un rappel évident ; chaîne vide pour l'effacer.` },
        detail: { type: 'string', maxLength: 200, description: 'Une phrase qui dit de quoi parle la tâche (qui, quoi, pourquoi), affichée sur la carte. Faits seulement.' }
      }
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    async run(a) {
      // TAC10 : ancien nom du champ, encore envoyé par une discussion ouverte avant la mise en ligne (jamais dans le schéma)
      if (a.abandon === true && a.effacer !== true) a = { ...a, effacer: true }; // alias-ancien-nom
      const demande = typeof a.fait === 'boolean' || a.effacer === true || !!a.nouveau_titre || typeof a.date === 'string' || !!a.case || !!a.domaine
        || typeof a.noublie === 'string' || typeof a.detail === 'string' || !!a.mail || !!a.echeance;
      if (!demande) return { modifie: false, raison: 'Rien à changer : dis ce qui change (fait, effacer, date, titre, case, domaine, rappel, détail).' };
      let id = a.id;
      if (id && String(id).startsWith('ms_')) return rdvOutlookFait(a, id);
      if (a.nouveau_titre && String(a.nouveau_titre).trim().length > 60) throw new Error('Titre trop long : 60 caractères maximum, en mots simples. Réécris-le puis réessaie.');
      // 03/12 phase 2 : la tâche est cherchée et changée d'abord dans le cœur, puis sa copie Notion suit (mêmes dominos)
      if (QG.actif()) {
        let t = id ? await QG.tacheParId(id) : null;
        if (!id) {
          const found = await QG.chercherTaches(a.titre_recherche || '');
          if (found.length > 1) return { modifie: false, raison: 'Plusieurs tâches correspondent, demande laquelle.', choix: found.slice(0, 8).map((x) => QG.courteTache(x)) };
          t = found[0] || null;
        }
        if (t) {
          const apres = await QG.modifierTache(t, { noublie: a.noublie, fait: a.fait, effacer: a.effacer, date: typeof a.date === 'string' ? (a.date ? parisDate(a.date).slice(0, 10) : null) : undefined, titre: a.nouveau_titre, detail: a.detail });
          const corps = {};
          if (typeof a.fait === 'boolean') { corps.archived = a.fait; corps.faitLe = a.fait ? dayParis(new Date()) : null; }
          if (a.effacer === true) { corps.archived = true; corps.faitLe = null; corps.effacer = true; }
          if (a.nouveau_titre) corps.title = a.nouveau_titre;
          if (typeof a.date === 'string') corps.date = a.date ? { start: parisDate(a.date) } : null;
          if (a.case) corps.case = a.case;
          if (a.domaine) corps.domain = a.domaine;
          if (typeof a.noublie === 'string') corps.noublie = a.noublie;
          if (typeof a.detail === 'string') corps.detail = a.detail;
          let effets = [], note;
          if (t.notion_id && Object.keys(corps).length && !sansNotion()) { // RET3 : copie Notion coupée
            try { effets = (await modifierItem(t.notion_id, corps)).effets || []; }
            catch (e) { note = 'Copie Notion pas mise à jour (' + e.message + ') : sans effet sur Mon QG.'; }
          }
          return avecMail(a, await avecEcheance(a, apres.date, { modifie: true, id: apres.id, titre: apres.titre, fait: apres.statut === 'faite', ...(apres.statut === 'supprimee' ? { effacee: true } : {}), date: apres.date || null,
            ...(effets.length ? { aussi: effets.map((e) => e.pourquoi + ' : ' + e.id) } : {}), ...(note ? { note } : {}) }), { garder: apres.statut === 'ouverte' });
        }
        // pas dans le cœur : ancienne fiche Notion ou rendez-vous Outlook (suite ci-dessous)
        // RET3 (C91) : lue dans le cœur = jamais de fiche Notion relue ; seul un rendez-vous Outlook peut encore correspondre
        if (lectureCoeur()) {
          if (!id && (typeof a.fait === 'boolean' || a.effacer === true)) {
            const rdv = await rdvParTitre(norm(a.titre_recherche || '')).catch(() => []);
            if (rdv.length === 1) return rdvOutlookFait(a, rdv[0].id);
            if (rdv.length > 1) return { modifie: false, raison: 'Plusieurs rendez-vous Outlook correspondent, demande lequel.', choix: rdv.slice(0, 8).map((e) => ({ id: e.id, titre: e.title, date: e.date.start })) };
          }
          return { modifie: false, raison: id ? 'Aucune tâche de Mon QG ne porte cet id.' : 'Aucune tâche non faite ne correspond à « ' + (a.titre_recherche || '') + ' ».' };
        }
      }
      if (!id) {
        const q = norm(a.titre_recherche || '');
        if (!q) throw new Error('Il faut un id ou des mots du titre.');
        const found = (await allItems()).filter((i) => i.type !== 'Projet' && norm(i.title).includes(q));
        if (!found.length) {
          // 18/11 (bug « Signature vente Suffren ») : pas de tâche -> un rendez-vous Outlook de ces 8 derniers jours ou de demain ?
          if (typeof a.fait === 'boolean' || a.effacer === true) {
            const rdv = await rdvParTitre(q).catch(() => []);
            if (rdv.length === 1) return rdvOutlookFait(a, rdv[0].id);
            if (rdv.length > 1) return { modifie: false, raison: 'Plusieurs rendez-vous Outlook correspondent, demande lequel.', choix: rdv.slice(0, 8).map((e) => ({ id: e.id, titre: e.title, date: e.date.start })) };
          }
          return { modifie: false, raison: 'Aucune tâche non faite ne correspond à « ' + a.titre_recherche + ' ».' };
        }
        if (found.length > 1) return { modifie: false, raison: 'Plusieurs tâches correspondent, demande laquelle.', choix: found.slice(0, 8).map((i) => ({ id: i.id, titre: i.title, date: i.date ? i.date.start : null })) };
        id = found[0].id;
      }
      const body = {};
      if (typeof a.fait === 'boolean') { body.archived = a.fait; body.faitLe = a.fait ? new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()) : null; }
      if (a.effacer === true) { body.archived = true; body.faitLe = null; body.effacer = true; } // 18/11 : rangée, PAS faite
      if (a.nouveau_titre && String(a.nouveau_titre).trim().length > 60) throw new Error('Titre trop long : 60 caractères maximum, en mots simples. Réécris-le puis réessaie.');
      if (a.nouveau_titre) body.title = a.nouveau_titre;
      if (typeof a.date === 'string') body.date = a.date ? { start: parisDate(a.date) } : null;
      if (a.case) body.case = a.case;
      if (a.domaine) body.domain = a.domaine;
      if (typeof a.noublie === 'string') body.noublie = a.noublie;
      if (typeof a.detail === 'string') body.detail = a.detail;
      const { item: it, effets } = await modifierItem(id, body); // porte unique : mêmes dominos que dans l'appli
      await tacheModifiee(it.id, { fait: a.fait, effacer: a.effacer, date: typeof a.date === 'string' ? (a.date || null) : undefined, titre: a.nouveau_titre });
      return avecMail(a, await avecEcheance(a, it.date ? String(it.date.start).slice(0, 10) : null, { modifie: true, id: it.id, titre: it.title, fait: it.archived && !body.effacer, ...(body.effacer ? { effacee: true } : {}), date: it.date ? it.date.start : null, case: it.case, domaine: it.domain || null, ...(effets.length ? { aussi: effets.map((e) => e.pourquoi + ' : ' + e.id) } : {}) }), { garder: !it.archived });
    }
  }
];
