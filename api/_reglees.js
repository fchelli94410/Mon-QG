// Registre des points réglés (03/12/2026, décision de Franck : « un point réglé ne ressort plus jamais »).
// Fonctions PURES (aucun réseau). Principe : avant d'afficher ou de poser une question, on compare le constat au registre.
// Un point réglé n'est masqué que s'il porte exactement sur la même chose (empreinte = bien + document + période + code + montant).
// Si le montant ou la période change, l'empreinte change : le constat réapparaît, avec la raison (« ce qui a changé »).
// Jamais masquables : les erreurs d'intégrité de l'outil (totaux faux, centimes non entiers, état inconnu...).

export const NON_MASQUABLES = new Set(['total_faux', 'compteur_bien_faux', 'etat_inconnu', 'ecart_somme', 'centimes_non_entiers', 'lecture_incomplete', 'ligne_registre_illisible', 'case_sans_periode', 'deduit_liasse_ecart', 'deduit_hors_bornes', 'calcul_impossible', 'bien_ambigu', 'avant_debut', 'liasse_doublon', 'registre_doublon']); // 07/12 (L6) : liasse ≠ calcul, déduit hors bornes, calcul impossible, deux biens sous un nom
export const STATUTS = ['regle', 'clos'];

const norm = (v) => String(v == null ? '' : v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const centimesDe = (v) => (v == null || v === '' ? '' : String(Math.round(Number(String(v).replace(',', '.')) * 100)));

export function empreinte(c = {}) {
  return [norm(c.bien), norm(c.document), norm(c.periode), norm(c.code), centimesDe(c.montant)].join('|');
}

// Une entrée du registre : { id, empreinte | mots[], sujet, decision, par, date, preuve, statut }
export function normaliserEntree(e = {}) {
  const erreurs = [];
  if (!e.sujet) erreurs.push('sujet absent');
  if (!e.date || !/^\d{4}-\d\d-\d\d$/.test(e.date)) erreurs.push('date AAAA-MM-JJ absente');
  if (!e.preuve) erreurs.push('preuve absente (document, décision écrite ou fiche)');
  if (!e.empreinte && !(Array.isArray(e.mots) && e.mots.length)) erreurs.push('ni empreinte ni mots-clés');
  if (e.statut && !STATUTS.includes(e.statut)) erreurs.push('statut inconnu');
  if (erreurs.length) return { erreurs };
  return { entree: { id: e.id || `pr-${norm(e.sujet).replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${e.date}`, empreinte: e.empreinte || null, mots: (e.mots || []).map(norm), sujet: e.sujet, decision: e.decision || '', par: e.par || 'Franck', date: e.date, preuve: e.preuve, statut: e.statut || 'regle' } };
}

// 04/12 (audit LMNP-M3) : un mot-clé chiffré (« 120 », « 23 361 ») ne compte que comme nombre entier : « 120 » ne reconnaît
// ni « 120,50 » ni « 1 120 » ; un mot-clé en lettres garde la recherche simple
const echappe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function motPresent(texte, m) {
  if (!/^\d[\d ,.]*$/.test(m)) return texte.includes(m);
  return new RegExp(`(?<![\\d,.]|\\d )${echappe(m)}(?!\\d|[,.]\\d| \\d{3}(?!\\d))`).test(texte);
}
export function correspond(constat, entree) {
  if (!entree || !['regle', 'clos'].includes(entree.statut || 'regle')) return false;
  if (entree.empreinte && entree.empreinte === empreinte(constat)) return true;
  if (Array.isArray(entree.mots) && entree.mots.length) {
    const texte = norm([constat.bien, constat.document, constat.periode, constat.libelle, constat.detail, constat.sujet, constat.question].filter(Boolean).join(' '));
    if (!entree.mots.every((m) => motPresent(texte, m))) return false;
    // 04/12 (audit LMNP-M2, règle R3) : un document manquant n'est jamais masqué par des mots seuls quand l'entrée porte une année
    // (« cleerz, courbevoie, 2025 » = l'écart de recettes 2025, pas la facture Cleerz de mars 2025) : il faut la même période
    // (case annuelle de cette année, ou période exacte AAAA-MM / AAAA-Tn écrite dans les mots)
    if (constat.manque) {
      const ans = entree.mots.filter((m) => /^20\d\d$/.test(m));
      const p = norm(constat.periode);
      if (ans.length && !(ans.includes(p) || entree.mots.includes(p))) return false;
    }
    return true;
  }
  return false;
}

// → { affiches, masques[{constat, regle}], rouverts[{constat, regle, raison}] }
export function filtrerConstats(constats, registre) {
  const entrees = Array.isArray(registre) ? registre : [];
  const affiches = [], masques = [], rouverts = [];
  for (const c of constats || []) {
    if (NON_MASQUABLES.has(c.code)) { affiches.push(c); continue; }
    const regle = entrees.find((e) => correspond(c, e));
    if (regle) { masques.push({ constat: c, regle: regle.id }); continue; }
    // même sujet (bien + document + code) déjà réglé mais autre période ou autre montant : on affiche, en disant ce qui a changé
    const proche = entrees.find((e) => e.empreinte && e.empreinte.split('|').slice(0, 2).join('|') === empreinte(c).split('|').slice(0, 2).join('|') && e.empreinte.split('|')[3] === empreinte(c).split('|')[3]);
    if (proche) { const a = proche.empreinte.split('|'), b = empreinte(c).split('|'); rouverts.push({ constat: c, regle: proche.id, raison: a[2] !== b[2] ? `autre période (réglé : ${a[2] || '—'}, maintenant : ${b[2] || '—'})` : `autre montant (réglé : ${a[4] || '—'} c, maintenant : ${b[4] || '—'} c)` }); }
    affiches.push(c);
  }
  return { affiches, masques, rouverts };
}

// Question à poser à Franck : jamais si la réponse existe déjà (règle R4). → { poser: boolean, raison }
export function peutPoserQuestion(question, registre) {
  const regle = (registre || []).find((e) => correspond({ question: question && question.texte, detail: question && question.texte, bien: question && question.bien, document: question && question.document, periode: question && question.periode, code: question && question.code, montant: question && question.montant }, e));
  return regle ? { poser: false, raison: `déjà tranché le ${regle.date} (${regle.preuve})`, regle: regle.id } : { poser: true, raison: '' };
}

// Ajoute une entrée sans doublon (même empreinte ou mêmes mots) ; ne supprime jamais rien.
export function ajouterEntree(registre, e) {
  const r = normaliserEntree(e);
  if (r.erreurs) return { registre: registre || [], erreurs: r.erreurs };
  const liste = Array.isArray(registre) ? registre : [];
  const deja = liste.find((x) => (r.entree.empreinte && x.empreinte === r.entree.empreinte) || (!r.entree.empreinte && x.mots && x.mots.join('|') === r.entree.mots.join('|')));
  if (deja) return { registre: liste, doublon: deja.id };
  return { registre: [...liste, r.entree], ajoute: r.entree.id };
}

// Points déjà tranchés (repris des fiches Notion « RÉGLÉ », du journal Mon QG et des décisions de Franck). Fichier OneDrive « Points réglés.json » : s'ajoute à cette liste.
export const REGLES_INITIALES = [
  { sujet: 'Report 2026 des amortissements fixé à 23 361 € (liasse corrigée Fideliance du 02/12)', mots: ['report', '23 361'], date: '2026-12-03', preuve: 'fiche Notion « Outils Gestion LMNP » : RÉGLÉ 03/12', decision: 'réglé' },
  { sujet: 'Chauffe-eau Le Havre : déjà amorti par Fideliance, ligne marquée « déjà compté »', mots: ['chauffe-eau', 'le havre'], date: '2026-11-26', preuve: 'fiche Notion 26/11 + registre 2025 corrigé avec accord de Franck', decision: 'réglé' },
  { sujet: 'Courbevoie 2025 : Cleerz 1 182,84 € passé deux fois et facture de janvier 1 801,31 € oubliée (écart −618,47 €)', mots: ['cleerz', 'courbevoie', '2025'], date: '2026-11-26', preuve: 'fiche Notion 26/11 (grand livre Fideliance du 25/11, compte 706500)', decision: 'réglé' },
  { sujet: 'Airbnb « T1 Paix » (~23 787 €) compté à la fois pour Courbevoie et Saint-Maurice en 2025', mots: ['t1 paix', '2025'], date: '2026-10-26', preuve: 'discussion « Suivi LMNP 2026 Courbevoie » du 26/10 : confirmé par Franck, correction demandée au comptable', decision: 'réglé' },
  { sujet: 'Courbevoie : pas de contrat de gestion Cleerz, Franck l\'assume (ne plus jamais le rappeler)', mots: ['contrat de gestion cleerz'], date: '2026-12-04', preuve: 'décision de Franck à l\'oral, répétée depuis novembre, écrite le 04/12', decision: 'assumé' },
  { sujet: 'Saint-Maurice : nuits et blocage des calendriers résolus', mots: ['saint-maurice', 'nuits'], date: '2026-10-30', preuve: 'mémoire « saint-maurice-120-nuits » et discussion du 26/10', decision: 'réglé' },
].map((e) => normaliserEntree(e).entree).filter(Boolean);

// Entrées du registre tirées automatiquement des fiches Notion (lignes « RÉGLÉ jj/mm : … » dans « Où on en est » et l'historique).
// Prudence (tolérance zéro) : une ligne n'entre que si elle porte au moins un MONTANT précis ; les mots-clés sont ce(s) montant(s).
// Ces entrées servent à ne jamais reposer une question déjà tranchée ; elles ne masquent jamais un écart de calcul (pas d'empreinte).
// 04/12 (audit 6) : « jj/mm » ou « jj/mm/aaaa » d'une ligne RÉGLÉ → AAAA-MM-JJ. « 12/2025 » (mois/année) n'est jamais lu comme
// un jour 12 du mois 20 ; une date impossible est refusée ; sans année écrite, une date future (« 26/12 » lu le 04/12) est de l'an passé.
// 04/12 (audit 7, m2) : année sur 2 chiffres aussi (« RÉGLÉ 15/11/25 » → 2025-11-15)
export function dateReglee(ligne, annee, aujourdhui) {
  const j = /(?<![\d/])(\d{2})\/(\d{2})(?:\/(20\d\d|\d\d))?(?![\d/])/.exec(String(ligne || ''));
  if (!j) return null;
  const jour = Number(j[1]), mois = Number(j[2]);
  let an = j[3] ? Number(j[3].length === 2 ? `20${j[3]}` : j[3]) : Number(annee);
  const iso = (a) => `${a}-${j[2]}-${j[1]}`;
  const vraie = (a) => { const d = new Date(Date.UTC(a, mois - 1, jour)); return d.getUTCFullYear() === a && d.getUTCMonth() === mois - 1 && d.getUTCDate() === jour; };
  if (!Number.isInteger(an) || !vraie(an)) return null;
  if (!j[3] && aujourdhui && iso(an) > aujourdhui) an -= 1;
  return vraie(an) ? iso(an) : null; // 29/02 sans année : refusé si l'an passé n'est pas bissextile
}
const aujourdhuiParis = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });

export function entreesDepuisFiches(fiches = [], { annee = Number(aujourdhuiParis().slice(0, 4)), aujourdhui = aujourdhuiParis() } = {}) {
  const sorties = [];
  for (const f of fiches || []) {
    const fiche = f.fiche || f;
    const lignes = [fiche.ou, ...(Array.isArray(fiche.histo) ? fiche.histo : [])].filter(Boolean).flatMap((x) => String(x).split(/\n/));
    for (const l of lignes) {
      if (!/R[ÉE]GL[ÉE]/i.test(l)) continue;
      const montants = [...new Set((l.match(/\d{1,3}(?:[   ]\d{3})+(?:,\d{1,2})?|\d{3,}(?:,\d{1,2})?/g) || []).map((m) => norm(m).replace(/\s+/g, ' ')))].filter((m) => !/^20\d\d$/.test(m) && (/,\d{1,2}$/.test(m) || m.replace(/\D/g, '').length >= 4)); // 04/12 (audit LMNP-M3) : vrais montants seulement (centimes, ou 1 000 et plus)
      if (!montants.length) continue;
      const date = dateReglee(l, annee, aujourdhui);
      if (!date) continue;
      const r = normaliserEntree({ sujet: String(l).replace(/^\d{2}\/\d{2}\s*(\d{2}\/\d{2})?\s*/, '').slice(0, 200), mots: montants, date, preuve: `fiche Notion « ${f.titre || 'sans titre'} »`, decision: 'réglé' });
      if (r.entree) sorties.push(r.entree);
    }
  }
  const vus = new Set();
  return sorties.filter((e) => { const k = e.mots.join('|'); if (vus.has(k)) return false; vus.add(k); return true; });
}
