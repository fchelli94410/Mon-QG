// Chiffres connus du pointage (sortis de api/_gestion.js le 07/12/2026, plafond de taille) : valeur connue d'une case
// (config/perso.json et chiffres notés par noter_chiffre → qg_etat « chiffres_connus »), écriture d'un chiffre noté et avis
// d'impôt à (re)lire. Règles V1 (api/_verite.js) : rien n'est vert sans preuve (pièce à vrai texte, relue, montant trouvé).
// Fonctions pures, ré-exportées par api/_gestion.js.
import { PERSO } from './_config.js';
import { noteProuvee, noteAFaireVoir, chiffresDePerso, traiteParNote } from './_verite.js';

// doc.connu : « 1GB » (mot cherché dans les revenus de l'année) ou { cle: "avis.avance", mot, libelle, decalage }
//   (decalage -1 : l'avance de janvier AAAA figure sur l'avis des revenus AAAA-1). Cherché dans config/perso.json,
//   puis dans les chiffres notés par Claude en lisant une déclaration ou un avis (outil noter_chiffre → annee.notes).
// 04/12 (audit) : connu en liste (["1GB", "6DE"]) = TOUTES les infos doivent être connues ;
// avec une clé (avis.avance), seule la clé compte (plus de repli sur le mot : « Avance sur commission » n'est pas l'avance)
// 06/12 (V1, relectures) : prouve est faux par défaut, sur TOUS les chemins (config/perso.json compris).
//  - Un chiffre noté est prouvé seulement s'il est relu ET rattaché à une pièce à vrai texte (empreinte gardée par le serveur) où
//    figure ce montant (noter_chiffre le contrôle). Note libre, ancienne note, scan sans texte : jamais prouvé.
//  - Un chiffre de perso.json est vert seulement si une note prouvée du même montant existe ; une note prouvée d'un autre
//    montant le contredit : la valeur prouvée est montrée et la case passe « à revérifier » (rouge), avec les deux valeurs.
//  - Scan sans texte : note gardée « à faire voir à Franck » (décision proposée), plus relancée à la relecture.
const avecTexte = (v) => ({ ...v, prouve: v.prouve === true, texte: `${v.libelle} : ${v.montant} €` });
const fr = (m) => `${m} €`;
const motifDeux = (n) => `deux pièces prouvées disent ${fr(n.montant)} (${n.source}) et ${fr(n.conflit.montant)} (${n.conflit.source})`;
export function valeurConnue(doc, an, perso = PERSO) {
  const k = doc && doc.connu;
  if (!k) return null;
  if (Array.isArray(k)) {
    const vs = k.map((x) => valeurConnue({ connu: x }, an, perso));
    if (!vs.length || vs.some((v) => !v)) return null;
    const conflits = vs.filter((v) => v.conflit);
    return { ...vs[0], texte: vs.map((v) => v.texte).join(' ; '), valeurs: vs, prouve: vs.every((v) => v.prouve), ...(conflits.length ? { conflit: { motif: conflits.map((v) => v.conflit.motif).join(' ; ') } } : {}) };
  }
  const spec = typeof k === 'string' ? { mot: k } : k;
  const a = (perso || {})[`annee${an + (Number(spec.decalage) || 0)}`] || {};
  const src = (a.sources || [])[0] || 'config/perso.json';
  const re = !spec.cle && spec.mot ? new RegExp(spec.mot, 'i') : null;
  const notesDe = (Array.isArray(a.notes) ? a.notes : []).filter((x) => x && Number.isFinite(x.montant) && ((spec.cle && x.cle === spec.cle) || (re && re.test(String(x.libelle || '')))));
  const prouvees = notesDe.filter(noteProuvee);
  // valeur de perso.json : prouvée par une note du même montant, contredite par une note prouvée d'un autre montant
  // 3e relecture : montants comparés sans le signe ; deux pièces prouvées en désaccord = conflit (point 3) ; scan sans texte =
  // « illisible, à faire voir à Franck » (point 8)
  const dePerso = (libelle, montant) => {
    const deux = prouvees.find((x) => x.conflit && x.conflit.prouve);
    if (deux) return avecTexte({ libelle, montant: deux.montant, source: deux.source, prouve: false, conflit: { motif: motifDeux(deux) } });
    if (prouvees.some((x) => Math.abs(x.montant) === Math.abs(montant))) return avecTexte({ libelle, montant, source: src, prouve: true });
    const contraire = prouvees[0];
    if (contraire) return avecTexte({ libelle, montant: contraire.montant, source: contraire.source, prouve: false, conflit: { perso: montant, piece: contraire.montant, motif: `perso.json dit ${fr(montant)}, la pièce dit ${fr(contraire.montant)} (${contraire.source})` } });
    return avecTexte({ libelle, montant, source: src, prouve: false, ...(notesDe.some(noteAFaireVoir) ? { aFaireVoir: true } : {}) });
  };
  if (spec.cle) {
    const v = String(spec.cle).split('.').reduce((o, x) => (o && typeof o === 'object' ? o[x] : undefined), a);
    if (Number.isFinite(v)) return dePerso(spec.libelle || spec.cle, v);
  }
  const l = re && (Array.isArray(a.revenus) ? a.revenus : []).find((x) => x && re.test(String(x.libelle || '')) && Number.isFinite(x.montant));
  if (l) return dePerso(l.libelle, l.montant);
  const n = notesDe[0];
  if (!n) return null;
  // note prouvée qu'une lecture non prouvée a contredite (noterChiffreDans) : valeur prouvée montrée, à revérifier
  const conflit = noteProuvee(n) && n.conflit ? { motif: n.conflit.prouve ? motifDeux(n) : `valeur prouvée ${fr(n.montant)} (${n.source}), nouvelle lecture ${fr(n.conflit.montant)} sans preuve` } : null;
  return avecTexte({ libelle: n.libelle, montant: n.montant, source: n.source || 'noté par Claude', prouve: noteProuvee(n) && !conflit, ...(conflit ? { conflit } : {}), ...(noteAFaireVoir(n) ? { aFaireVoir: true } : {}) });
}
// Chiffres notés par Claude (qg_etat « chiffres_connus » : { annee2025: [{ cle, libelle, montant, source, date }] }) ajoutés à perso.json
// 05/12 (audit 9) : notes non lues (Supabase en panne) → erreur gardée dans _notesNonLues : rien n'est « à demander » à tort
export function avecNotes(perso, notes, erreur = null) {
  const sortie = { ...(perso || {}), ...(erreur ? { _notesNonLues: erreur } : {}) };
  for (const [k, l] of Object.entries(notes || {})) if (/^annee20\d\d$/.test(k) && Array.isArray(l)) sortie[k] = { ...(sortie[k] || {}), notes: l };
  return sortie;
}
// Ajoute ou remplace un chiffre (même clé, sinon même libellé) ; renvoie la nouvelle valeur à enregistrer.
// 06/12 (V1, relectures) : une écriture non prouvée ne remplace JAMAIS une valeur prouvée : même montant → la preuve (relecture,
// date) est gardée ; autre montant → la valeur prouvée est gardée et le conflit noté (à revérifier). Une écriture prouvée remplace.
export function noterChiffreDans(notes, { an, cle, libelle, montant, source, relu, preuve, methode, a_faire_voir }, date) {
  const k = `annee${an}`;
  const meme = (x) => (cle ? x.cle === cle : String(x.libelle).toLowerCase() === String(libelle).toLowerCase());
  const tous = Array.isArray((notes || {})[k]) ? notes[k] : [];
  const nouvelle = { ...(cle ? { cle } : {}), libelle, montant, source: source || 'noté par Claude', date, relu: relu === true, ...(preuve ? { preuve } : {}), ...(methode ? { methode } : {}), ...(a_faire_voir ? { a_faire_voir: true } : {}) };
  const avant = tous.find((x) => x && meme(x) && noteProuvee(x));
  const l = tous.filter((x) => !meme(x));
  // 3e relecture (point 3) : deux valeurs prouvées différentes = conflit (rouge), jamais un écrasement silencieux ; un conflit
  // entre deux pièces prouvées n'est effacé ni par une relecture ni par une troisième lecture
  const deux = avant && avant.conflit && avant.conflit.prouve ? avant.conflit : null;
  const egal = avant && Math.abs(avant.montant) === Math.abs(montant);
  if (avant && !noteProuvee(nouvelle)) {
    const { conflit: _c, ...garde } = avant;
    l.push(egal ? { ...garde, libelle, ...(cle ? { cle } : {}), ...(deux ? { conflit: deux } : {}) } : { ...avant, conflit: deux || { montant, source: nouvelle.source, date } });
  } else if (avant && !egal) l.push({ ...avant, conflit: deux || { montant, source: nouvelle.source, date, prouve: true } });
  else l.push({ ...nouvelle, ...(deux ? { conflit: deux } : {}) }); // 05/12 (A09) ; 06/12 (V1) preuve, méthode
  const { _maj, ...reste } = notes || {};
  return { ...reste, [k]: l };
}
// 04/12 (avance de janvier 2025 loupée : l'avis 2025 était rangé depuis octobre, jamais lu) : tout avis d'impôt ou toute
// déclaration de revenus rangé dans « 31 - Impôts » dont l'année n'a aucun chiffre connu devient « à lire par Claude »,
// au lieu d'un oubli silencieux.
// 06/12 (V1, relectures) : l'avis est relancé tant qu'un chiffre de son année (perso.json compris) n'est ni prouvé ni décidé
// « à faire voir à Franck » (scan sans texte).
const DOC_IMPOT = /avis.{0,4}imp[ôo]t|avis de situation d[ée]clarative|d[ée]claration (de |des )?revenus/i;
export function impotsNonLus(fichiers, perso = PERSO) {
  const vus = new Set();
  const anDe = (f) => (/revenus\D{0,12}(20\d\d)/i.exec(String(f.nom)) || [])[1];
  const etatAn = (an) => {
    const a = (perso || {})[`annee${an}`] || {};
    const notes = Array.isArray(a.notes) ? a.notes : [];
    const chiffres = [...chiffresDePerso(a), ...notes.filter((n) => n && Number.isFinite(n.montant))];
    if (!chiffres.length) return 'jamais lu';
    return chiffres.every((c) => traiteParNote(notes, c)) ? null : 'chiffres non vérifiés : à relire avec l’empreinte de la pièce';
  };
  return (fichiers || []).filter((f) => {
    if (!f || !/31 - Imp[ôo]ts/i.test(String(f.dossier || '')) || !DOC_IMPOT.test(String(f.nom || '')) || /locataire|copie|doublon/i.test(`${f.nom} ${f.dossier}`)) return false;
    if (!anDe(f) || !etatAn(anDe(f)) || vus.has(f.nom)) return false;
    vus.add(f.nom);
    return true;
  }).map((f) => ({ nom: f.nom, dossier: f.dossier, lien: f.lien, an: Number(anDe(f)), raison: etatAn(anDe(f)) }));
}
