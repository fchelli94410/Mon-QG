// Mails envoyés de l'année (qg_memoire, source mail_envoye), lus une fois et partagés par les 4 sociétés (api/_gestion.js).
export const ENVOIS = new Map(); // an → { t, p } : mails envoyés de l'année (lecture lente), communs aux 4 sociétés
// 04/12 : lus par pages de 1 000 (avant : 800 au plus, les mails plus anciens de l'année n'étaient jamais vus → « pas encore demandé » à tort)
// 05/12 soir (chronomètre) : cette lecture prenait 10 à 17 s et chaque société la refaisait : gardée 10 min, commune aux 4
// 06/12 : la lecture EN COURS est partagée aussi (2 sociétés calculées en même temps la faisaient chacune) ; échec ou liste coupée
// au plafond = pas gardée, relue au prochain appel (comme avant)
// 06/12 (relecture) : chaque page coupée à 15 s (AbortSignal) : une base qui ne répond pas ne bloque plus le calcul ni les suivants
/** @param {number} an @param {{ lire?: (path: string, o: { signal: AbortSignal }) => Promise<any>, delai?: number }} [o] @returns {Promise<{ l: any[], coupe: boolean }>} */
export function mailsEnvoyes(an, { lire, delai = 15000 } = {}) {
  const c = ENVOIS.get(an);
  if (c && Date.now() - c.t < 600000) return c.p;
  const p = (lire ? Promise.resolve({ lireMemoire: lire }) : import('./_souvenirs.js')).then(async (m) => {
    const tous = []; let coupe = false;
    const page = (n) => m.lireMemoire(`qg_memoire?select=titre,texte,personnes,quand,lien&source=eq.mail_envoye&quand=gte.${an}-01-01&order=quand.desc,id&limit=1000&offset=${n * 1000}`, { signal: AbortSignal.timeout(delai) }).then((r) => r || []);
    for (const lot of [[0, 1, 2, 3, 4], [5, 6, 7, 8, 9]]) { // 05/12 soir : 5 pages à la fois (une à une : 10 à 17 s)
      const rs = await Promise.all(lot.map(page)); let fin = false;
      for (const r of rs) { if (fin) break; tous.push(...r); if (r.length < 1000) fin = true; }
      if (fin) break;
      if (lot[0] === 5) coupe = true; // 04/12 (audit) : plafond de 10 pages atteint, dit (plus de coupure muette)
    }
    return { l: tous, coupe };
  });
  ENVOIS.set(an, { t: Date.now(), p });
  p.then((r) => { if (r.coupe && ENVOIS.get(an)?.p === p) ENVOIS.delete(an); }, () => { if (ENVOIS.get(an)?.p === p) ENVOIS.delete(an); });
  return p;
}
