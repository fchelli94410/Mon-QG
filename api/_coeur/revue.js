// Cœur de Mon QG — la revue du dimanche soir (cahier des charges Q6, M7, T6, D2).
// Une fois par semaine, le dimanche à partir de 18 h (heure de Paris), Mon QG pose les questions qui l'améliorent :
//   - M7 : chaque expéditeur douteux (mails jugés « pub » par l'IA mais inconnus des règles) : « je range ou je garde ? » ;
//          la réponse devient une règle permanente, jamais reposée ;
//   - T6 : chaque tâche « Un jour » depuis plus de 30 jours : Demain, Dans une semaine, Poubelle ou Garder ;
//   - D2 : chaque vrai projet sans objectif de fin : un objectif proposé, Oui ou Non.
// Questions fermées seulement, jamais en double (clé unique), une seule revue par semaine.

import { jourParis, ajouterJours, jourSemaine } from './dates.js';
import { unJourAReproposer } from './regles.js';
import { PRENOM } from '../_config.js';

const court = (s, n = 48) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };

// Le tri note chaque expéditeur dont un mail a été jugé « pub » par l'IA sans règle connue (rien n'est rangé pour autant).
export async function noterDouteux(base, adresse, nom) {
  const a = String(adresse || '').toLowerCase();
  if (!a.includes('@')) return;
  const regle = (await base.etats('regle-mail:' + a))[''];
  if (regle) return;
  const avant = (await base.etats('douteux:' + a))[''] || { nb: 0 };
  await base.etatEcrire('douteux:' + a, { nom: nom || avant.nom || null, nb: (avant.nb || 0) + 1, dernier: new Date().toISOString() });
}

// Règles permanentes données par Franck : { adresse: true (ranger) | false (garder) }
export async function reglesExpediteurs(base) {
  const r = await base.etats('regle-mail:');
  return Object.fromEntries(Object.entries(r).map(([a, v]) => [a, !!v.ranger]));
}

export function cEstDimancheSoir(d = new Date()) {
  const j = jourParis(d);
  const h = Number(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }).format(d));
  return jourSemaine(j) === 6 && h >= 18;
}

// lecteurs : { projets(), proposerObjectif(projet) } (remplaçables dans les tests)
/**
 * @param {any} c
 * @param {{ lecteurs?: { projets?: () => Promise<any[]>, proposerObjectif?: (projet: any) => Promise<string | null> }, forcer?: boolean }} [opts]
 */
export async function revueDimanche(c, { lecteurs = {}, forcer = false } = {}) {
  const auj = jourParis();
  const semaine = ajouterJours(auj, -jourSemaine(auj));
  if (!forcer && (await c.base.etats('revue:' + semaine))['']) return { deja: true };
  const bilan = { expediteurs: 0, un_jour: 0, objectifs: 0 };

  // M7 — expéditeurs douteux (les plus fréquents d'abord, 8 au plus par semaine)
  const douteux = Object.entries(await c.base.etats('douteux:')).sort((a, b) => (b[1].nb || 0) - (a[1].nb || 0)).slice(0, 8);
  for (const [adresse, d] of douteux) {
    const qui = d.nom || adresse;
    const { nouvelle } = await c.poserQuestion({
      cle: 'expediteur:' + adresse,
      texte: `Mails de ${qui} : je les range directement dans « Sans intérêt » ?`,
      action: { type: 'regle_expediteur', adresse, nom: d.nom || null },
      contexte: { titre: court(`Mails de ${qui}`), sous: `${d.nb} mail${d.nb > 1 ? 's' : ''} jugé${d.nb > 1 ? 's' : ''} sans intérêt. Les ranger directement à l'avenir ?` }
    });
    if (nouvelle) bilan.expediteurs++;
  }

  // T6 — « Un jour » depuis plus de 30 jours
  const taches = await c.base.lire('qg_taches', { statut: 'ouverte' });
  for (const t of unJourAReproposer(taches, auj)) {
    const { nouvelle } = await c.poserQuestion({
      cle: `unjour:${t.id}:${t.un_jour_depuis}`,
      texte: `« ${court(t.titre)} » attend dans « Un jour » depuis plus de 30 jours : on la date, on la jette ou on la garde ?`,
      choix: ['Demain', 'Dans une semaine', 'Poubelle', 'Garder'],
      action: { type: 'un_jour', tache: t.id },
      contexte: { titre: court(t.titre), sous: 'Dans « Un jour » depuis plus de 30 jours : on la date, on la jette ou on la garde ?' }
    });
    if (nouvelle) bilan.un_jour++;
  }

  // D1/D2 — tout dossier a un objectif de fin (03/12 : plus de tri Projets / Suivis) : 3 propositions au plus par semaine
  if (lecteurs.projets) {
    const objectifs = await c.base.etats('objectif:');
    const sans = (await lecteurs.projets()).filter((p) => !objectifs[p.id] && !/^\s*·/.test(p.titre || '')).slice(0, 3);
    for (const p of sans) {
      const texte = lecteurs.proposerObjectif ? await lecteurs.proposerObjectif(p).catch(() => null) : null;
      if (!texte) continue;
      const { nouvelle } = await c.poserQuestion({
        cle: 'objectif:' + p.id,
        texte: `Dossier « ${court(p.titre, 40)} » : objectif de fin « ${court(texte, 80)} » ?`,
        action: { type: 'objectif_projet', projet: p.id, texte },
        contexte: { titre: court(`Dossier ${p.titre}`), sous: `Fini quand : « ${court(texte, 90)} » ?` }
      });
      if (nouvelle) bilan.objectifs++;
    }
  }

  // 03/12 (Franck) — dossiers que rien ne fait avancer (aucune tâche ni attente ouverte rattachée) : continuer (comment ?) ou finir.
  // 5 au plus par semaine ; jamais reposé la même semaine.
  if (lecteurs.projets) {
    const ouvertes = [...taches, ...(await c.base.lire('qg_relances', { statut: 'ouverte' }))];
    const avancent = new Set(ouvertes.map((x) => x.dossier_id).filter(Boolean));
    const finis = await c.base.etats('dossier-fini:');
    const immobiles = (await lecteurs.projets()).filter((p) => !avancent.has(p.id) && !finis[p.id] && !/^\s*·/.test(p.titre || '') && !/termin|clos|archiv|abandon/i.test(p.etat || '')).slice(0, 5);
    bilan.immobiles = 0;
    for (const p of immobiles) {
      const { nouvelle } = await c.poserQuestion({
        cle: `etape:${p.id}:${semaine}`,
        texte: `Dossier « ${court(p.titre, 40)} » : rien ne le fait avancer. Prochaine étape ?`,
        choix: ['Envoyer un mail', 'Appeler', 'Me déplacer', 'Autre action', 'Dossier fini'],
        action: { type: 'etape_dossier', dossier: p.id, titre: court(p.titre, 60) },
        contexte: { titre: court(`Dossier ${p.titre}`), sous: 'Plus rien à faire ni à attendre. C’est fini ?' }
      });
      if (nouvelle) bilan.immobiles++;
    }
  }

  await c.base.etatEcrire('revue:' + semaine, { faite: new Date().toISOString(), ...bilan });
  return bilan;
}

// Objectif de fin proposé par l'IA en une phrase (« Appartement Suffren vendu et acte signé »).
export async function proposerObjectif(p) {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key) return null;
  const consigne = `Propose l'objectif de fin de ce projet de ${PRENOM}, en UNE phrase courte au passé composé ou en résultat observable (ex. « Appartement vendu et acte signé », « Contrat signé avec la conciergerie »). Pas de verbe à l'infinitif, pas de conseil. Projet : « ${p.titre} »${p.detail ? ` — où on en est : ${p.detail}` : ''}. Réponds UNIQUEMENT en JSON : {"objectif":"..."}`;
  for (const model of [...new Set([process.env.GEMINI_TEXT_MODEL, 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'].filter(Boolean))]) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: consigne }] }], generationConfig: { temperature: 0, maxOutputTokens: 120, responseMimeType: 'application/json' } }) });
      if (!r.ok) continue;
      const d = await r.json();
      const t = ((((d.candidates || [])[0] || {}).content || {}).parts || []).map((x) => x.text || '').join('');
      const o = String((JSON.parse(t.replace(/^```(json)?|```$/g, '').trim()) || {}).objectif || '').trim();
      if (o && o.length <= 140) return o;
    } catch { /* modèle suivant */ }
  }
  return null;
}
