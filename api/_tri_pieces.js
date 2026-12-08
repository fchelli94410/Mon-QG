// Étape « pièces jointes » du tri des mails (sortie de api/_tri.js le 06/12/2026, relecture COL15 M9 : fichier au plafond).
// 09/11 (outil LMNP) : pièces jointes des gestionnaires, syndics et fournisseurs rangées seules dans OneDrive (avant tout
// déplacement), puis 26/11 : documents envoyés à l'adresse de rangement (fchelli+ranger@altedis.com).
// COL15 (06/12) : les Indésirables sont lus en même temps que « Immobilier » (api/_boites.js › lireIndesirables : domaine connu
// + SPF/DKIM « pass » seulement) ; le dernier passage réussi de la boîte (boîte de réception, Indésirables) n'est noté qu'APRÈS
// le succès de la collecte (rangerMailsLMNP) : une collecte en échec ou reportée laisse vieillir le passage (alerte à 48 h).
import { rangerMailsLMNP } from './_lmnp_mails.js';
import { notion, withRetry } from './_lib.js';
import { journalDs, IMMO, jetonMail, gget, dossierNom } from './_tri_boite.js';
import { lireIndesirables, noterPassages, PRINCIPALE } from './_boites.js';

/**
 * @param {{ L: any, j: any, inbox: any[], debut: number }} o L : ligne d'état du tri ; j : jeton Outlook du tri
 * @returns {Promise<any>} bilan de la collecte (ranges, aClasser, autres, echecs, chemins, liens, indesirablesAVerifier…)
 */
export async function collecterPiecesJointes({ L, j, inbox, debut }) {
  const lmnp = /** @type {any} */ ({ ranges: [], aClasser: [], autres: [], echecs: [] });
  try {
    const jf = await jetonMail(L.etat.rt, 'Mail.ReadWrite Files.ReadWrite offline_access');
    if (!jf || !jf.at) return lmnp;
    if (jf.rt) L.etat.rt = jf.rt;
    const lireImmo = async () => {
      const immoId = await dossierNom(j.at, IMMO).catch(() => null);
      return immoId ? ((await gget(j.at, `/me/mailFolders/${immoId}/messages?$select=id,subject,from,receivedDateTime,bodyPreview,hasAttachments,internetMessageId&$orderby=receivedDateTime desc&$top=50`).catch(() => ({}))).value || []) : [];
    };
    const [immo, ind] = await Promise.all([lireImmo(), lireIndesirables(j.at).catch((e) => { console.warn('Indésirables non lus', e.message); return null; })]);
    Object.assign(lmnp, await rangerMailsLMNP(jf.at, [...inbox, ...immo, ...(ind ? ind.mails : [])], L.etat, { debutTri: debut }));
    if (ind && ind.aVerifier.length) lmnp.indesirablesAVerifier = ind.aVerifier;
    // collecte sans échec (un mail raté est réessayé, puis abandonné et dit au 10e essai) : passage réussi noté
    if (!(lmnp.echecs || []).length) await noterPassages(PRINCIPALE, { inbox: new Date(debut).toISOString(), ...(ind ? { junkemail: ind.quand } : {}) }).catch((e) => console.warn('passage de la boîte', e.message));
    try {
      const b = await import('./_boite.js').then((x) => x.rangerEnvoisAMoi(jf.at));
      lmnp.chemins = [...(lmnp.chemins || []), ...b.ranges.map((x) => `${x.dossier}/${x.nom}`)];
      lmnp.autres = [...(lmnp.autres || []), ...b.ranges];
      if (b.questions.length) await withRetry(() => notion('pages', 'POST', { parent: { data_source_id: journalDs() }, properties: {
        Titre: { title: [{ text: { content: `À classer : ${b.questions.length} document${b.questions.length > 1 ? 's' : ''} envoyé${b.questions.length > 1 ? 's' : ''} sans dire pour qui` } }] },
        Type: { select: { name: 'Activité' } }, Quand: { date: { start: new Date().toISOString() } },
        'Résumé': { rich_text: [{ text: { content: b.questions.map((q) => '• ' + q).join('\n').slice(0, 1900) } }] }
      } })).catch((e) => console.warn('journal à classer', e.message));
      // 08/12 : mails de fournisseurs écartés (pas une facture) : dits au journal, jamais rangés en silence ni perdus (le mail reste)
      if ((b.ecartes || []).length) await withRetry(() => notion('pages', 'POST', { parent: { data_source_id: journalDs() }, properties: {
        Titre: { title: [{ text: { content: `Adresse de rangement : ${b.ecartes.length} envoi${b.ecartes.length > 1 ? 's' : ''} d'un fournisseur écarté${b.ecartes.length > 1 ? 's' : ''} (pas une facture)` } }] },
        Type: { select: { name: 'Activité' } }, Quand: { date: { start: new Date().toISOString() } },
        'Résumé': { rich_text: [{ text: { content: b.ecartes.map((q) => '• ' + q).join('\n').slice(0, 1900) } }] }
      } })).catch((e) => console.warn('journal écartés', e.message));
    } catch (e) { console.warn('adresse de rangement', e.message); lmnp.echecs.push('adresse de rangement : ' + e.message); }
  } catch (e) { console.warn('lmnp mails', e.message); lmnp.echecs.push(e.message); }
  return lmnp;
}
