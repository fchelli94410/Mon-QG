// Lot 51r (étape 51, 23/12/2026) : chaque nombre de config/fiscalite.json, sa place dans le fichier, et le même fichier avec ce seul
// nombre changé. Le changement est posé en mémoire par tests/panne-chargee.mjs, jamais écrit.

/** Clés du haut du fichier qui ne sont pas des règles en vigueur (comme tests/aide-regles-fiscales.js). */
const HORS = new Set(['version', 'note', 'gels', 'loiFinances']);

/** @typedef {{ cle: string, ou: number, brut: string }} Nombre cle : chemin dans le JSON (« impotSocietes.tauxNormal »), ou : place du texte brut */

/** Tous les nombres des règles, sauf les années d'application. @param {string} t texte JSON déjà valide @returns {Nombre[]} */
export function nombresFiscaux(t) {
  JSON.parse(t); // un fichier illisible échoue ici, avec sa raison
  /** @type {Nombre[]} */ const out = [];
  let i = 0;
  const blancs = () => { while (/\s/.test(t[i])) i++; };
  const chaine = () => { const a = i++; while (t[i] !== '"') i += t[i] === '\\' ? 2 : 1; return JSON.parse(t.slice(a, ++i)); };
  const suite = () => { blancs(); if (t[i] === ',') { i++; blancs(); } };
  const lire = (/** @type {(string | number)[]} */ p) => {
    blancs();
    if (t[i] === '"') { chaine(); return; }
    if (t[i] === '{' || t[i] === '[') {
      const objet = t[i++] === '{'; let n = 0;
      blancs();
      while (t[i] !== '}' && t[i] !== ']') {
        /** @type {string | number} */ let k = n++;
        if (objet) { k = chaine(); blancs(); i++; }
        lire([...p, k]); suite();
      }
      i++; return;
    }
    const brut = /** @type {RegExpExecArray} */ (/^[^\s,\]}]+/.exec(t.slice(i)))[0];
    if (/^-?\d/.test(brut) && !HORS.has(String(p[0])) && !/^annees?$/.test(String(p.at(-1))) && p.at(-2) !== 'annees') out.push({ cle: p.join('.'), ou: i, brut });
    i += brut.length;
  };
  lire([]);
  return out;
}

/**
 * Le fichier avec un seul nombre changé, un peu : 1 % (au moins 1) pour un entier, 0,01 pour un taux ou un zéro.
 * @param {string} t @param {Nombre} n @param {'plus' | 'moins'} sens @param {number} [voulu] pas imposé, ex. 1 pour un zéro en jours
 */
export function unSeulChange(t, n, sens, voulu) {
  const v = Number(n.brut), pas = voulu || (Number.isInteger(v) && v !== 0 ? Math.max(1, Math.round(Math.abs(v) / 100)) : 0.01);
  return t.slice(0, n.ou) + String(Number((sens === 'plus' ? v + pas : v - pas).toFixed(6))) + t.slice(n.ou + n.brut.length);
}

/**
 * Ce qui cloche entre les nombres des règles et le tableau, une phrase par défaut.
 * @param {Nombre[]} nombres @param {Record<string, any>} tableau @param {string[]} sansEffet liste fermée, tenue dans l'essai
 * @param {string} [json] fichier du tableau
 */
export function ecartsValeurs(nombres, tableau, sansEffet, json = 'regles-fiscales-valeurs.json') {
  const cles = new Set(nombres.map((n) => n.cle)), rempli = (/** @type {any} */ x) => typeof x === 'string' && x.trim().length > 0;
  const e = nombres.filter((n) => !Object.hasOwn(tableau, n.cle)).map((n) => `${n.cle} : aucun essai ne le voit ; ajouter sa ligne dans tests/${json}`);
  for (const [cle, l] of Object.entries(tableau)) {
    if (!cles.has(cle)) { e.push(`${cle} : absent des règles, ligne à retirer`); continue; }
    const permis = Object.hasOwn(l, 'sans_effet') ? ['sans_effet'] : ['test', 'titre', 'sens', 'voit'];
    const trop = Object.keys(l).filter((k) => !permis.includes(k));
    if (trop.length) e.push(`${cle} : ${trop.join(', ')} en trop`);
    if (Object.hasOwn(l, 'sans_effet')) {
      if (!rempli(l.sans_effet)) e.push(`${cle} : sans effet, sans raison`);
      if (!sansEffet.includes(cle)) e.push(`${cle} : sans effet, hors de la liste fermée de l'essai`);
    } else {
      if (!rempli(l.test) || !rempli(l.titre)) e.push(`${cle} : essai mal nommé (test, titre)`);
      if (!['calcul', 'texte'].includes(l.voit)) e.push(`${cle} : « voit » vaut calcul ou texte`);
      if (Object.hasOwn(l, 'sens') && l.sens !== 'moins') e.push(`${cle} : « sens » vaut moins, ou rien`);
    }
  }
  for (const cle of sansEffet) if (!Object.hasOwn(tableau[cle] || {}, 'sans_effet')) e.push(`${cle} : dans la liste fermée, mais pas sans effet dans le tableau`);
  return e;
}

/**
 * Le même changement en un morceau court, vu une seule fois dans le fichier : un fichier entier ne tient pas toujours dans PANNE.
 * @param {string} t @param {Nombre} n @param {'plus' | 'moins'} sens @param {number} [voulu] pas imposé
 */
export function morceau(t, n, sens, voulu) {
  const change = unSeulChange(t, n, sens, voulu), reste = t.length - n.ou - n.brut.length;
  let a = n.ou, b = reste;
  while (t.split(t.slice(a, t.length - b)).length !== 2) { a = Math.max(0, a - 20); b = Math.max(0, b - 20); }
  return { de: t.slice(a, t.length - b), par: change.slice(a, change.length - b) };
}

/**
 * L'essai nommé réussit avec le vrai fichier et échoue, sur une comparaison, avec ce seul nombre changé. Rend la raison du refus, ou null.
 * @param {(fichier: string, titre: string, panne?: any) => Promise<{ etat: string, posee: boolean }>} lancer tests/aide-pannes.js
 * @param {string} fichier @param {string} t son texte @param {Nombre} n @param {any} l ligne du tableau @param {Map<string, Promise<any>>} sains
 */
export async function voitLeNombre(lancer, fichier, t, n, l, sains) {
  const k = `${l.test}|${l.titre}`;
  if (!sains.has(k)) sains.set(k, lancer(l.test, l.titre));
  const sain = await sains.get(k);
  if (sain.etat !== 'ok') return `sans changement, l'essai devrait réussir : ${sain.etat}`;
  const x = await lancer(l.test, l.titre, { fichier, ...morceau(t, n, l.sens || 'plus', l.pas) });
  if (!x.posee) return 'fichier des règles jamais chargé par cet essai';
  return x.etat === 'rouge' ? null : `nombre changé, l'essai devrait échouer sur une comparaison : ${x.etat}`;
}
