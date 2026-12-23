// Lot onedrive-direct (22/12/2026) : un fichier OneDrive pris par le robot sur un lien temporaire donné par l'appli (&lien=1), au lieu
// du contenu en base64 servi par l'appli (offre gratuite de Vercel). Rend la même forme que l'appli ({ pdf | contenu, empreinte, nom… }) :
// les appelants ne changent pas. Contrôles : hôte Microsoft, taille et empreinte annoncées par OneDrive.
// Journal PUBLIC : jamais le lien, l'hôte ni le nom du fichier ; messages fixes seulement ; jamais une exception.
import crypto from 'node:crypto';

const OPS = /^op=(pdf|piece|piecebien|fec|archive)(?=&|$)/;
const HOTES = ['.sharepoint.com', '.1drv.com', '.microsoftpersonalcontent.com'];
const BUDGET_MS = 50000; // sous les 60 s de l'appelant (compta/preuves/pieces-classement.mjs › D.part), demande du lien comprise
const ESSAIS = 3;
const ATTENTE_MAX_MS = 30000;

/** opération servie par un lien, ou null (parts suivantes d'une pièce : ancienne voie) @param {string} q */
export function opDirecte(q) {
  const m = OPS.exec(q);
  return m && !/&partie=0*[1-9]/.test(q) ? m[1] : null;
}

/** quickXorHash (base64) : https://learn.microsoft.com/onedrive/developer/code-snippets/quickxorhash @param {Uint8Array} o */
export function quickXorHash(o) {
  const plis = new Uint8Array(160), e = new Uint8Array(20); // le décalage de 11 bits par octet, sur 160 bits, revient tous les 160 octets
  for (let i = 0, k = 0; i < o.length; i++) { plis[k] ^= o[i]; if (++k === 160) k = 0; }
  for (let i = 0; i < 160; i++) {
    const bit = (i * 11) % 160, n = bit >> 3, d = bit & 7;
    e[n] ^= plis[i] << d;
    e[(n + 1) % 20] ^= plis[i] >> (8 - d);
  }
  for (let i = 0, l = o.length; i < 8; i++, l = Math.floor(l / 256)) e[12 + i] ^= l % 256;
  return Buffer.from(e).toString('base64');
}

/** hôte Microsoft en https seulement @param {string} lien */
export function lienPermis(lien) {
  try { const u = new URL(lien); return u.protocol === 'https:' && !u.username && !u.port && HOTES.some((h) => u.hostname.endsWith(h)); } catch { return false; }
}
/** document Office : zip (docx, xlsx) ou OLE (doc, xls, msg) @param {Buffer} o */
const estOffice = (o) => ['504b0304', 'd0cf11e0'].includes(o.subarray(0, 4).toString('hex'));
const sha256 = (/** @type {Buffer} */ o) => crypto.createHash('sha256').update(o).digest('hex');

export const nouveauCompte = () => ({ direct: 0, octets: 0, appli: 0, sansEmpreinte: 0, office: 0, identiques: 0, differents: 0, nonCompares: 0, /** @type {Record<string, number>} */ compares: {} });
/** bilan d'un passage, en nombres seulement @param {ReturnType<typeof nouveauCompte>} c */
export function bilanFichiers(c) {
  return `fichiers pris sur OneDrive : ${c.direct} (${Math.round(c.octets / 1e5) / 10} Mo) ; servis par l'appli : ${c.appli} ; sans empreinte annoncée : ${c.sansEmpreinte} ; documents Office à empreinte différente, lus deux fois : ${c.office}`
    + (c.identiques + c.differents + c.nonCompares ? ` ; deux voies comparées : ${c.identiques} identique(s), ${c.differents} différente(s), ${c.nonCompares} non comparée(s)` : '');
}

/**
 * @param {string} q requête de l'appli (op pdf, piece, piecebien, fec ou archive)
 * @param {{ demander: (q: string, signal?: AbortSignal) => Promise<any>, compte: ReturnType<typeof nouveauCompte>, comparer?: number,
 *   fetch?: typeof fetch, dormir?: (ms: number, signal: AbortSignal) => Promise<void>, budget?: number, masquer?: (lien: string) => void }} d
 * @returns {Promise<any>}
 */
export async function prendreFichier(q, d) {
  const op = /** @type {string} */ (opDirecte(q)), cle = op === 'pdf' ? 'pdf' : 'contenu';
  const fe = d.fetch || fetch, masquer = d.masquer || masquerActions;
  const dormir = d.dormir || ((ms, signal) => new Promise((ok, non) => { const t = setTimeout(ok, ms); signal.addEventListener('abort', () => { clearTimeout(t); non(new Error('délai')); }, { once: true }); }));
  const arret = new AbortController(), minuterie = setTimeout(() => arret.abort(), d.budget ?? BUDGET_MS), signal = arret.signal;
  const echec = (/** @type {string} */ erreur) => ({ ok: false, erreur: signal.aborted ? 'fichier OneDrive : délai dépassé' : erreur });

  /** demande du lien : une coupure réseau est relancée */
  const demander = async () => {
    for (let essai = 1; ; essai++) {
      try { return await d.demander(`${q}&lien=1`, signal); } catch {
        if (signal.aborted || essai >= ESSAIS) return echec('appli injoignable');
        try { await dormir(essai * 3000, signal); } catch { return echec(''); }
      }
    }
  };
  /** @param {string} lien @returns {Promise<{ octets: Buffer } | { perime: true, statut: number } | { erreur: string }>} */
  const telecharger = async (lien) => {
    for (let essai = 1; ; essai++) {
      let attente = essai * 2000, raison = 'coupure réseau';
      try {
        let url = lien, r;
        for (let saut = 0; ; saut++) {
          if (saut > 4 || !lienPermis(url)) return { erreur: 'fichier OneDrive : hôte du lien refusé' };
          r = await fe(url, { redirect: 'manual', signal }); // aucun en-tête : jamais de jeton vers cet hôte
          const suite = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null;
          if (!suite) break;
          await r.body?.cancel();
          url = new URL(suite, url).href;
          masquer(url);
        }
        if (r.status === 200) return { octets: Buffer.from(await r.arrayBuffer()) };
        await r.body?.cancel();
        if ([401, 403, 404, 410].includes(r.status)) return { perime: true, statut: r.status };
        raison = `OneDrive ${r.status}`;
        if (r.status !== 429 && r.status < 500) return { erreur: `fichier OneDrive : ${raison}` };
        const s = Number(r.headers.get('retry-after'));
        if (s > 0) attente = Math.min(s * 1000, ATTENTE_MAX_MS);
      } catch { /* coupure ou délai : jamais la cause, elle porte l'adresse */ }
      if (signal.aborted || essai >= ESSAIS) return { erreur: `fichier OneDrive : ${raison}` };
      try { await dormir(attente, signal); } catch { return { erreur: '' }; }
    }
  };

  try {
    let precedent = '', raison = '';
    for (let tour = 0; tour < 2; tour++) {
      const r = await demander();
      if (!r || !r.ok) return r || echec('réponse vide');
      if (typeof r.lien !== 'string') { d.compte.appli++; return r; } // appli en ligne plus ancienne que le robot : contenu comme avant
      masquer(r.lien);
      const t = await telecharger(r.lien);
      if ('erreur' in t) return echec(t.erreur);
      if ('perime' in t) { raison = `fichier OneDrive : lien refusé (${t.statut})`; continue; }
      const o = t.octets, empreinte = sha256(o);
      const juste = o.length === r.taille && (!r.quickXor || quickXorHash(o) === r.quickXor);
      const office = !juste && tour === 1 && empreinte === precedent && estOffice(o);
      if (!juste && !office) { precedent = empreinte; raison = 'fichier OneDrive : contenu changé ou incomplet'; continue; }
      d.compte.direct++; d.compte.octets += o.length;
      if (office) d.compte.office++;
      else if (!r.quickXor) d.compte.sansEmpreinte++;
      if ((d.comparer || 0) > (d.compte.compares[op] || 0)) {
        d.compte.compares[op] = (d.compte.compares[op] || 0) + 1;
        const ancien = await ancienneVoie(q, cle, (x) => d.demander(x, signal));
        if (!ancien) { d.compte.nonCompares++; return echec('fichier OneDrive : ancienne voie injoignable, rien comparé'); }
        if (ancien !== empreinte) { d.compte.differents++; return { ok: false, erreur: 'fichier OneDrive : les deux voies diffèrent' }; }
        d.compte.identiques++;
      }
      const { lien, taille, quickXor, ...reste } = r;
      return { ...reste, empreinte, parties: 1, [cle]: o.toString('base64') };
    }
    return echec(raison);
  } catch { return echec('fichier OneDrive : erreur du robot'); } finally { clearTimeout(minuterie); }
}

/** empreinte du même fichier par l'ancienne voie (contenu servi par l'appli, en parts pour une pièce de bien)
 * @param {string} q @param {string} cle @param {(q: string) => Promise<any>} demander */
async function ancienneVoie(q, cle, demander) {
  /** @type {Buffer[]} */ const parts = [];
  for (let i = 0, n = 1; i < n; i++) {
    const r = await demander(/&partie=\d+/.test(q) ? q.replace(/&partie=\d+/, `&partie=${i}`) : q);
    if (!r || !r.ok || typeof r[cle] !== 'string') return '';
    n = Number(r.parties) || 1;
    parts.push(Buffer.from(r[cle], 'base64'));
  }
  return sha256(Buffer.concat(parts));
}

/** le lien est masqué du journal public, seulement dans GitHub Actions ; « % » échappé, sinon la commande masquerait une autre valeur */
function masquerActions(/** @type {string} */ lien) {
  if (process.env.GITHUB_ACTIONS === 'true' && !/[\r\n]/.test(lien)) console.log(`::add-mask::${lien.replace(/%/g, '%25')}`);
}
