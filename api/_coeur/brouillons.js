// Cœur de Mon QG — lien « brouillon préparé par Claude ↔ tâche » (cahier des charges § 10.1 et 10.4).
// Quand Claude écrit un brouillon pour une tâche, le lien est gardé par identifiant (jamais par ressemblance de mots).
// Quand ce brouillon part (vu dans les mails envoyés, même vers une autre adresse ou avec un autre objet) :
//   - la tâche est cochée (dans le cœur et dans Notion) ;
//   - une seule question Oui/Non : « Réponse envoyée à X. Tu attends une réponse ? » (Oui = relance).
// Filet de sécurité : si l'alerte d'Outlook se perd, la synchro relit les brouillons liés et rattrape.

const G = 'https://graph.microsoft.com/v1.0';
const PREFIXE = 'brouillon:';

// Identifiant fixe d'Outlook : il ne change pas quand le brouillon est envoyé (il passe dans « Éléments envoyés »).
async function idFixe(at, id) {
  const { idFixe: f } = await import('../_souvenirs.js');
  return f(at, id);
}

// Trouve la tâche du cœur : par son id (cœur ou Notion), sinon par le mail auquel le brouillon répond.
async function trouverTache(c, { tache, mailIds = /** @type {any[]} */ ([]) }) {
  if (tache) {
    const t = (await c.base.un('qg_taches', 'id', tache)) || (await c.base.lire('qg_taches', { notion_id: tache }))[0];
    if (t) return t;
  }
  for (const m of mailIds.filter(Boolean)) {
    const t = (await c.base.lire('qg_taches', { source_id: 'outlook:' + m }))[0] || (await c.base.lire('qg_taches', { source_id: 'mail:' + m }))[0];
    if (t) return t;
  }
  return null;
}

// Appelé par l'outil brouillon_mail juste après la création du brouillon.
export async function lierBrouillon(c, at, { brouillonId, tache, repondreA }) {
  const imm = await idFixe(at, brouillonId);
  const mailImm = repondreA ? await idFixe(at, repondreA).catch(() => repondreA) : null;
  const t = await trouverTache(c, { tache, mailIds: [repondreA, mailImm] });
  if (!t) return { lie: false };
  await c.base.etatEcrire(PREFIXE + imm, { tache: t.id, notion: t.notion_id || null, titre: t.titre, cree: new Date().toISOString() });
  return { lie: true, tache: t.titre };
}

const nomDe = (r) => ((r && r.emailAddress) || {}).name || ((r && r.emailAddress) || {}).address || '';

// Un mail vient de partir : est-ce un brouillon lié à une tâche ?  m = message Graph (avec toRecipients, conversationId…)
export async function envoiTraite(c, immId, m) {
  const liens = await c.base.etats(PREFIXE + immId);
  const lien = liens[''];
  if (!lien || lien.traite) return null;
  const t = await c.base.un('qg_taches', 'id', lien.tache);
  if (t && t.statut === 'ouverte') {
    const r = await c.terminerTache(t.id);
    const { copierTache } = await import('./miroir.js');
    await copierTache(r.tache, 'faite');
  }
  const dest = (m.toRecipients || [])[0];
  const qui = nomDe(dest) || 'ton contact';
  const adresses = (m.toRecipients || []).map((x) => String(((x || {}).emailAddress || {}).address || '').toLowerCase()).filter(Boolean);
  const { question } = await c.poserQuestion({
    cle: 'envoi:' + immId,
    texte: `Réponse envoyée à ${qui}. Tu attends une réponse ?`,
    action: { type: 'creer_relance', donnees: {
      objet: lien.titre, contact: dest ? `${nomDe(dest)} <${dest.emailAddress.address}>` : null, destinataires: adresses,
      envoye_le: new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(m.sentDateTime || Date.now())), envoye_a_instant: m.sentDateTime || null,
      mail_internet_id: m.internetMessageId || null, conversation_id: m.conversationId || null, source: 'brouillon'
    } },
    contexte: { titre: lien.titre, sous: `Réponse envoyée à ${qui}. Tu attends sa réponse ?` }
  });
  await c.base.etatEcrire(PREFIXE + immId, { ...lien, traite: new Date().toISOString() });
  return { tache_cochee: lien.titre, question: question.id };
}

// Audit 04/12 (M13) : un brouillon de demande préparé par Claude puis jamais envoyé laissait croire que la demande était
// partie. Plus de 2 jours sans envoi → une seule question sur l'accueil (« pas encore envoyé »), jamais répétée.
export const OUBLI_JOURS = 2;
export const brouillonOublie = (lien, maintenant = Date.now()) => !!(lien && lien.cree && !lien.traite && !lien.abandonne && !lien.alerte && maintenant - +new Date(lien.cree) > OUBLI_JOURS * 86400000);

// Filet de sécurité (appelé par la synchro) : relit chaque brouillon lié pas encore traité.
export async function verifierBrouillons(c, at, { maintenant = Date.now() } = {}) {
  const liens = await c.base.etats(PREFIXE);
  const bilan = /** @type {{ envoyes: number, supprimes: number, oublies?: number }} */ ({ envoyes: 0, supprimes: 0 });
  for (const [imm, lien] of Object.entries(liens)) {
    if (lien.traite || lien.abandonne) continue;
    const r = await fetch(`${G}/me/messages/${encodeURIComponent(imm)}?$select=isDraft,toRecipients,sentDateTime,internetMessageId,conversationId,subject`, { headers: { Authorization: 'Bearer ' + at, Prefer: 'IdType="ImmutableId"' } });
    if (r.status === 404) { await c.base.etatEcrire(PREFIXE + imm, { ...lien, abandonne: new Date().toISOString() }); bilan.supprimes++; continue; }
    if (!r.ok) continue;
    const m = await r.json();
    if (!m.isDraft) { await envoiTraite(c, imm, m); bilan.envoyes++; continue; }
    if (brouillonOublie(lien, maintenant)) {
      const jours = Math.floor((maintenant - +new Date(lien.cree)) / 86400000);
      await c.poserQuestion({
        cle: 'brouillon_oublie:' + imm,
        texte: `Brouillon pour « ${String(lien.titre || 'ta demande').slice(0, 80)} » pas encore envoyé (depuis ${jours} jours).`,
        action: { type: 'info' },
        contexte: { titre: String(lien.titre || 'Brouillon pas envoyé').slice(0, 80), sous: `Le brouillon attend dans Outlook depuis ${jours} jours : envoie-le ou supprime-le.`, source: 'brouillon' }
      }).catch((e) => console.warn('brouillon oublié :', e.message));
      await c.base.etatEcrire(PREFIXE + imm, { ...lien, alerte: new Date(maintenant).toISOString() });
      bilan.oublies = (bilan.oublies || 0) + 1;
    }
  }
  return bilan;
}
