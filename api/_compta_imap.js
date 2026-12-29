// 07/12 (point 9, décision de Franck) : boîte lue en IMAP, LECTURE SEULE (config/boites.json › lecture « imap »).
// La boîte de la société reste séparée de la boîte principale (pas de transfert) : plusieurs fois par jour, les pièces jointes PDF, XML et ZIP des mails
// arrivés depuis le dernier passage sont rangées dans OneDrive (dossier de l'entité d'après config/boites.json › rangement),
// sans jamais toucher la boîte (EXAMINE + BODY.PEEK, api/_imap.js). Le mot de passe est dans la variable Vercel nommée par
// imap.variableMdp, saisie par Franck lui-même : absent = « en attente de Franck », rien n'est tenté.
// Le passage réussi (api/_boites.js › noterPassages) n'est noté que si TOUS les mails en attente ont été traités sans échec ;
// sinon la boîte vieillit et l'alerte de 48 h se déclenche (jamais un « lu » faux).
import { BOITES } from './_config.js';
import { ouvrir, guillemets, dateImap, lireMessage } from './_imap.js';
import { destination } from './_boite.js';
import { nomRange } from './_nom_range.js';

const G = 'https://graph.microsoft.com/v1.0';
const TAILLE_MAX = 20 * 1024 * 1024; // message plus gros : laissé, dit dans le bilan
const MAX_MAILS = 40; // mails traités par passage ; le reste attend le passage suivant
export const cleImap = (id) => `imap:${id}`;
export const boitesImap = (conf = BOITES) => (conf.boites || []).filter((b) => b.lecture === 'imap');
const net = (s) => String(s || '').replace(/[\\/:*?"<>|#%\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim();
const nomExpediteur = (de) => net(String(de).replace(/<[^>]*>/g, '').replace(/"/g, '')) || net((/<([^>@]+)@/.exec(de) || [])[1]);
// date du mail lue dans son en-tête ; illisible = null (jamais devinée, relecture 08/12) : la pièce est laissée « à ranger à la main »
const jourDe = (date) => { const t = Date.parse(date); return Number.isFinite(t) ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(t)) : null; };

/** Dépôt OneDrive (rien n'est écrasé ; même nom et même taille = déjà rangé, autre pièce = conflit). @returns {Promise<'ok'|'deja'|'conflit'>} */
async function deposerOneDrive(at, chemin, contenu) {
  const r = await fetch(`${G}/me/drive/root:/${chemin.split('/').map(encodeURIComponent).join('/')}:/content?@microsoft.graph.conflictBehavior=fail`, { method: 'PUT', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/octet-stream' }, body: contenu, signal: AbortSignal.timeout(15000) });
  if (r.status === 409) { // même nom déjà là : « deja » seulement si c'est la même pièce (même taille lue), sinon conflit (relecture 08/12)
    const m = await fetch(`${G}/me/drive/root:/${chemin.split('/').map(encodeURIComponent).join('/')}?$select=size`, { headers: { Authorization: 'Bearer ' + at }, signal: AbortSignal.timeout(10000) });
    const t = m.ok ? Number((await m.json()).size) : NaN;
    return t === contenu.length ? 'deja' : 'conflit';
  }
  if (!r.ok) throw new Error(`OneDrive a refusé (${r.status})`);
  return 'ok';
}

/**
 * Lit une boîte IMAP et range ses pièces jointes. Toutes les dépendances sont injectables (tests).
 * @param {any} b boîte de config/boites.json (lecture « imap »)
 * @param {{ env?: Record<string, string|undefined>, connecter?: typeof ouvrir, lire?: (k: string) => Promise<any>, ecrire?: (k: string, v: any) => Promise<any>,
 *   deposer?: (chemin: string, contenu: Buffer) => Promise<'ok'|'deja'|'conflit'>, noter?: (boite: string, d: Record<string, string>) => Promise<any>, maintenant?: number, max?: number, finA?: number }} [o]
 */
export async function lireBoiteImap(b, o = {}) {
  const env = o.env || process.env, maintenant = o.maintenant || Date.now(), max = o.max || MAX_MAILS, finA = o.finA || Infinity;
  const im = b.imap || {};
  const mdp = env[im.variableMdp];
  if (!mdp) return { ok: true, boite: b.id, attente: true, message: `${b.adresse} : mot de passe à saisir par l'utilisateur dans Vercel (variable ${im.variableMdp})` };
  const s = o.lire && o.ecrire ? null : await import('./_souvenirs.js');
  const lire = o.lire || /** @type {any} */ (s).etatLire, ecrire = o.ecrire || /** @type {any} */ (s).etatEcrire;
  const avant = (await lire(cleImap(b.id))) || {};
  const debut = new Date(maintenant).toISOString();
  const bilan = /** @type {{ ok: boolean, boite: string, mails: number, ranges: string[], deja: number, laisses: { uid: number, raison: string }[], reste: number, erreurs: string[] }} */ ({ ok: true, boite: b.id, mails: 0, ranges: [], deja: 0, laisses: [], reste: 0, erreurs: [] });
  const cx = await (o.connecter || ouvrir)({ hote: im.serveur, port: Number(im.port) || 993 });
  let dernierUid = Number(avant.dernierUid) || 0, uidvalidity = avant.uidvalidity || null;
  try {
    await cx.commande(`LOGIN ${guillemets(im.utilisateur || b.adresse)} ${guillemets(mdp)}`);
    const ex = await cx.commande(`EXAMINE ${guillemets(im.dossier || 'INBOX')}`); // lecture seule
    const uv = (ex.map((l) => /UIDVALIDITY (\d+)/i.exec(l.texte)).find(Boolean) || [])[1] || null;
    if (uv && uidvalidity && uv !== uidvalidity) dernierUid = 0; // boîte renumérotée par le serveur : on repart de la date de départ
    uidvalidity = uv;
    const rech = dernierUid ? `UID SEARCH UID ${dernierUid + 1}:*` : `UID SEARCH SINCE ${dateImap(im.depuis)}`;
    const uids = (await cx.commande(rech)).flatMap((l) => (/^\* SEARCH\b(.*)$/i.exec(l.texte) || [, ''])[1].trim().split(/\s+/)).map(Number).filter((n) => n > dernierUid).sort((x, y) => x - y);
    const lot = uids.slice(0, max);
    bilan.reste = uids.length - lot.length;
    const deposer = o.deposer || (async () => { const at = await (await import('./_tri.js')).jetonServeur('Files.ReadWrite offline_access'); if (!at) throw new Error('connexion OneDrive indisponible'); return (chemin, c) => deposerOneDrive(at, chemin, c); })();
    const dep = typeof deposer === 'function' ? deposer : await deposer;
    for (const uid of lot) {
      if (Date.now() > finA) { bilan.reste += lot.length - lot.indexOf(uid); break; }
      const taille = Number(((await cx.commande(`UID FETCH ${uid} (RFC822.SIZE)`)).map((l) => /RFC822\.SIZE (\d+)/i.exec(l.texte)).find(Boolean) || [])[1]);
      if (taille > TAILLE_MAX) { bilan.laisses.push({ uid, raison: `trop gros (${Math.round(taille / 1048576)} Mo) : à ranger à la main` }); dernierUid = uid; await ecrire(cleImap(b.id), { uidvalidity, dernierUid, maj: debut }); continue; }
      if (Date.now() + (taille > 5e6 ? 20000 : 5000) > finA) { bilan.reste += lot.length - lot.indexOf(uid); break; } // 08/12 : pas le temps de finir ce mail avant la limite : passage suivant
      const r = await cx.commande(`UID FETCH ${uid} (BODY.PEEK[])`);
      const brut = r.flatMap((l) => l.litteraux)[0];
      if (!brut) throw new Error(`mail ${uid} illisible`);
      const m = lireMessage(brut);
      const jour = jourDe(m.date);
      if (!jour && m.pieces.length) bilan.laisses.push({ uid, raison: `date du mail illisible : ${m.pieces.length} pièce(s) à ranger à la main` });
      for (const p of jour ? m.pieces : []) {
        const ext = (/\.[a-z0-9]{2,4}$/i.exec(p.nom) || ['.pdf'])[0].toLowerCase();
        if (ext === '.pdf' && p.contenu.subarray(0, 5).toString('latin1') !== '%PDF-') { bilan.laisses.push({ uid, raison: `« ${net(p.nom)} » n'est pas un vrai PDF` }); continue; }
        const dossier = destination(`${im.entite || ''} ${m.sujet}`, '', jour).dossier;
        const nommer = (suffixe) => nomRange({ date: jour, emetteur: nomExpediteur(m.de), type: net(p.nom.replace(/\.[a-z0-9]{2,4}$/i, '')) + suffixe, entite: im.nomEntite || '', ext });
        let nom = nommer(''), res = await dep(`${dossier}/${nom}`, p.contenu);
        if (res === 'conflit') { nom = nommer(` (mail ${uid})`); res = await dep(`${dossier}/${nom}`, p.contenu); } // autre pièce au même nom : le numéro du mail la distingue
        if (res === 'conflit') bilan.laisses.push({ uid, raison: `« ${net(p.nom)} » : un autre fichier porte déjà ce nom, à ranger à la main` });
        else if (res === 'deja') bilan.deja++; else bilan.ranges.push(`${dossier}/${nom}`);
      }
      bilan.mails++;
      dernierUid = uid; // mail entièrement traité : on avance
      await ecrire(cleImap(b.id), { uidvalidity, dernierUid, maj: debut }); // 08/12 : avancée gardée mail par mail (un passage coupé ne repart pas de zéro)
    }
  } catch (e) {
    bilan.ok = false;
    bilan.erreurs.push(String(/** @type {any} */ (e).message || e).slice(0, 200));
  } finally {
    await cx.fermer();
    await ecrire(cleImap(b.id), { uidvalidity, dernierUid, maj: debut });
  }
  if (bilan.ok && !bilan.reste) await (o.noter || (await import('./_boites.js')).noterPassages)(b.id, { [im.dossier || 'INBOX']: debut });
  return bilan;
}

/** Étape de nuit (op=garde&quoi=imap) : chaque boîte IMAP de config/boites.json, bornée à 35 s (marge sous les 60 s de Vercel, vu en production le 08/12). */
export async function imapNuit({ conf = BOITES, ...o } = {}) {
  const finA = Date.now() + 35000, boites = [];
  for (const b of boitesImap(conf)) boites.push(await lireBoiteImap(b, { finA, ...o }).catch((e) => ({ ok: false, boite: b.id, erreurs: [String(e.message).slice(0, 200)] })));
  const erreurs = boites.filter((x) => !x.ok).map((x) => `${x.boite} : ${(/** @type {any} */ (x).erreurs || []).join(' ; ')}`);
  return { ok: !erreurs.length, boites, ...(erreurs.length ? { erreur: erreurs.join(' ; ') } : {}) };
}
