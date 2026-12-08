// Cœur de Mon QG — forme d'une question posée à l'utilisateur (QUE2, spec § 4.10 ; décision G21).
// Une question = une phrase Oui / Non, 20 mots au plus, sans abréviation, qu'un enfant de 10 ans comprend.
// Les modèles de la spec § 4.10 sont écrits ici (sauf REL3 et F5, écrits par texteDoute de la fermeture) ;
// chaque modèle raccourcit lui-même les noms trop longs (avec « … ») pour tenir dans les 20 mots.

export const MOTS_MAX = 20;

// Les mots d'une phrase : la ponctuation seule (« » : ? … —) ne compte pas comme un mot.
export const motsDe = (s) => String(s || '').split(/\s+/).filter((w) => w && /[\p{L}\p{N}]/u.test(w));

// Abréviations qu'on ne doit jamais lire dans une question (formes courtes du quotidien et sigles).
const ABREV = new Set(('rdv tel tél svp stp etc cf ex qqch qqn qq pb pbs nb dr mr mme mlle mm ste sté st env doc docs info infos '
  + 'appli dos tjs bcp pr ds vs msg rép rep réf ref tâch tach sem fact').split(' '));
const SIGLE = /(?<![\p{L}\p{N}])\p{Lu}{2,}(?![\p{L}\p{N}])/u; // RDV, TVA… : un sigle n'est pas un mot de tous les jours
const POINT_ABREGE = /(?:^|\s)[\p{L}]{1,4}\.\s+\p{Ll}/u; // « tél. du », « ex. une » : point d'abréviation au milieu de la phrase

/** Abréviations trouvées dans un texte (liste vide = aucune). */
export function abreviations(s) {
  const t = String(s || '');
  const out = [];
  for (const w of motsDe(t)) {
    const nu = w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}.]+$/gu, '').replace(/\.$/, '').toLowerCase();
    if (ABREV.has(nu)) out.push(w);
  }
  const s1 = SIGLE.exec(t); if (s1) out.push(s1[0]);
  const s2 = POINT_ABREGE.exec(t); if (s2) out.push(s2[0].trim());
  return [...new Set(out)];
}

/** La règle QUE2 : { ok, mots, raisons }. */
export function formeQuestion(texte) {
  const t = String(texte || '').trim();
  const raisons = [];
  const n = motsDe(t).length;
  if (!t) raisons.push('vide');
  if (!/\?\s*$/.test(t)) raisons.push('ne se termine pas par « ? » (pas une question Oui / Non)');
  if (n > MOTS_MAX) raisons.push(`${n} mots (20 au plus)`);
  const ab = abreviations(t);
  if (ab.length) raisons.push(`abréviation : ${ab.join(', ')}`);
  return { ok: raisons.length === 0, mots: n, raisons };
}

// Raccourcit les morceaux variables (titres, noms) jusqu'à ce que la phrase tienne en 20 mots : le plus long perd
// son dernier mot, remplacé par « … ». faire(morceaux) écrit la phrase.
export function ajuster(faire, morceaux) {
  const p = morceaux.map((x) => motsDe(String(x || '').replace(/\s+/g, ' ').trim()));
  const coupes = p.map(() => false);
  const ecrire = () => faire(p.map((m, i) => m.join(' ') + (coupes[i] ? '…' : '')));
  let t = ecrire();
  while (motsDe(t).length > MOTS_MAX) {
    let i = -1;
    p.forEach((m, j) => { if (m.length > 1 && (i < 0 || m.length > p[i].length)) i = j; });
    if (i < 0) break;
    p[i] = p[i].slice(0, -1); coupes[i] = true;
    t = ecrire();
  }
  return motsDe(t).length > MOTS_MAX ? motsDe(t).slice(0, MOTS_MAX - 1).join(' ') + ' ?' : t;
}

const nomSeul = (c) => String(c || '').replace(/<[^>]*>/g, '').replace(/\s*[(;–,].*$/, '').replace(/["«»]/g, '').trim();

// ---------- Les modèles de la spec § 4.10 ----------
// REL7 : après 2 relances sans réponse.
export const texteAppel = (qui, attendu) => ajuster(([x, a]) => `Tu appelles ${x} pour « ${a} » ?`, [nomSeul(qui) || 'ton contact', attendu || 'ta demande']);
// TAC9 : deux tâches qui se ressemblent.
export const texteMemesTaches = (a, b) => ajuster(([x, y]) => `Ces deux tâches sont la même chose : « ${x} » et « ${y} » ?`, [a, b]);
// TAC6 : 30 jours dans « Un jour ».
export const texteUnJour = (titre) => ajuster(([x]) => `Je remets « ${x} » dans ta liste dans une semaine ?`, [titre]);
// DOS4 : dossier sans prochaine étape.
export const texteEtape = (dossier) => ajuster(([x]) => `On ajoute une étape au dossier « ${x} » ?`, [dossier]);
