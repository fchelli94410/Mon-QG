// Lot SJ-2d (23/12/2026) : écriture d'une clé de qg_etat seulement si elle n'a pas changé depuis sa lecture. Deux appareils en même
// temps : le second est prévenu (faux) et recommence sur la valeur relue, rien n'est perdu. Une version pour la base, une en mémoire
// (tests), branchées dans api/_pieces.js. Appelants : api/_compta_sans_justificatif.js, api/_compta_ecriture_personne.js.
import { refuserClesFaits } from './_faits.js';

/** date d'écriture toujours plus récente que celle lue : une même date ne sert jamais deux fois @param {string} [lue] */
const majSuivante = (lue) => new Date(Math.max(Date.now(), (Date.parse(String(lue)) || 0) + 1)).toISOString();

/** @param {(chemin: string, o?: any) => Promise<any>} appel requête à la base (api/_pieces.js) */
export function etatConditionnelBase(appel) {
  return {
    /** @param {string} c @returns {Promise<{ valeur: any, maj: string } | null>} null = clé absente */
    async etatLireMaj(c) {
      const l = (await appel(`qg_etat?select=valeur,maj&cle=eq.${encodeURIComponent(c)}`)) || [];
      return l[0] ? { valeur: l[0].valeur, maj: l[0].maj } : null;
    },
    /** vrai = écrit ; faux = la clé a changé depuis la lecture @param {string} c @param {any} valeur @param {string | null} majLue null = clé absente */
    async etatEcrireSi(c, valeur, majLue) {
      refuserClesFaits([c]);
      if (majLue === null) {
        try {
          await appel('qg_etat', { method: 'POST', body: JSON.stringify([{ cle: c, valeur, maj: majSuivante() }]), headers: { Prefer: 'return=minimal' } });
          return true;
        } catch (e) {
          if (/^base 409 /.test(String(/** @type {any} */ (e)?.message))) return false; // clé créée entre-temps
          throw e;
        }
      }
      const r = await appel(`qg_etat?select=cle&cle=eq.${encodeURIComponent(c)}&maj=eq.${encodeURIComponent(majLue)}`, { method: 'PATCH', body: JSON.stringify({ valeur, maj: majSuivante(majLue) }), headers: { Prefer: 'return=representation' } });
      if (!Array.isArray(r)) throw new Error('écriture : réponse illisible');
      return r.length === 1;
    },
    /** Lot memoire-classement-1 : clés d'un préfixe et leur date d'écriture seulement, par pages triées ; coupée = erreur, jamais une liste à moitié
     * @param {string} p @returns {Promise<{ cle: string, maj: string }[]>} */
    async etatDates(p) {
      const out = [];
      for (let n = 0; n < 50; n++) {
        const l = (await appel(`qg_etat?select=cle,maj&cle=like.${encodeURIComponent(p + '*')}&order=cle&limit=1000&offset=${n * 1000}`)) || [];
        out.push(...l);
        if (l.length < 1000) return out;
      }
      throw new Error(`etatDates ${p} : plus de 50 000 lignes, lecture incomplète refusée`);
    },
    /** Lot tva-factures-texte-2 : clés d'un préfixe et leur nom seulement (jamais le contenu), filtrées par la base sur un mot du nom ; coupée = erreur
     * @param {string} p @param {string} mot @returns {Promise<{ cle: string, nom: string }[]>} */
    async etatNoms(p, mot) {
      const out = [];
      for (let n = 0; n < 50; n++) {
        const l = (await appel(`qg_etat?select=cle,nom:valeur->>nom&cle=like.${encodeURIComponent(p + '*')}&valeur->>nom=ilike.${encodeURIComponent(`*${mot}*`)}&order=cle&limit=1000&offset=${n * 1000}`)) || [];
        out.push(...l);
        if (l.length < 1000) return out;
      }
      throw new Error('etatNoms : trop de lignes, lecture incomplète refusée');
    },
    /** Lot textes-complets-1 : clés d'un préfixe dont la valeur n'a pas complet = true (champ absent compris), clés seules ; coupée = erreur
     * @param {string} p @returns {Promise<string[]>} */
    async etatIncomplets(p) {
      const out = [];
      for (let n = 0; n < 50; n++) {
        const l = (await appel(`qg_etat?select=cle&cle=like.${encodeURIComponent(p + '*')}&or=(valeur->>complet.is.null,valeur->>complet.neq.true)&order=cle&limit=1000&offset=${n * 1000}`)) || [];
        out.push(...l.map((/** @type {any} */ x) => String(x.cle)));
        if (l.length < 1000) return out;
      }
      throw new Error('etatIncomplets : trop de lignes, lecture incomplète refusée');
    },
    /** Lot textes-complets-1 : quelques champs (texte ou null) des clés données, jamais la valeur entière ; clé absente = non rendue
     * @param {string[]} cles @param {string[]} champs @returns {Promise<Record<string, string | null>[]>} */
    async etatChamps(cles, champs) {
      const out = [], sel = champs.map((k) => `${k}:valeur->>${k}`).join(',');
      for (let i = 0; i < cles.length; i += 100) {
        const l = (await appel(`qg_etat?select=cle,${sel}&cle=in.(${encodeURIComponent(cles.slice(i, i + 100).map((c) => `"${c}"`).join(','))})`)) || [];
        out.push(...l);
      }
      return out;
    },
  };
}

/** @param {Map<string, any>} etat clés en mémoire */
export function etatConditionnelMemoire(etat) {
  const majs = /** @type {Map<string, string>} */ (new Map()), dater = (/** @type {string} */ c) => { majs.set(c, majSuivante(majs.get(c))); };
  const etatLireMaj = async (/** @type {string} */ c) => (etat.has(c) ? { valeur: etat.get(c), maj: majs.get(c) ?? new Date(0).toISOString() } : null);
  return {
    dater,
    etatLireMaj,
    async etatEcrireSi(/** @type {string} */ c, /** @type {any} */ v, /** @type {string | null} */ majLue) {
      refuserClesFaits([c]);
      if (((await etatLireMaj(c))?.maj ?? null) !== majLue) return false;
      dater(c); etat.set(c, v);
      return true;
    },
    async etatIncomplets(/** @type {string} */ p) { return [...etat].filter(([c, v]) => c.startsWith(p) && !(v && v.complet === true)).map(([c]) => c).sort(); },
    async etatChamps(/** @type {string[]} */ cles, /** @type {string[]} */ champs) {
      const brut = (/** @type {any} */ v, /** @type {string} */ k) => (v && typeof v === 'object' && v[k] != null ? (typeof v[k] === 'object' ? JSON.stringify(v[k]) : String(v[k])) : null);
      return cles.filter((c) => etat.has(c)).map((c) => ({ cle: c, ...Object.fromEntries(champs.map((k) => [k, brut(etat.get(c), k)])) }));
    },
    async etatNoms(/** @type {string} */ p, /** @type {string} */ mot) {
      return [...etat].filter(([c, v]) => c.startsWith(p) && v && String(v.nom ?? '').toLowerCase().includes(mot.toLowerCase())).map(([cle, v]) => ({ cle, nom: v.nom })).sort((a, b) => (a.cle < b.cle ? -1 : 1));
    },
  };
}
