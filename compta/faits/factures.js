// Lot base 3g (21/12/2026, plan de la base v4) : factures PDF des intermédiaires de l'étape 3 (Cleerz, Booking, conciergerie)
// rangées en FAITS (api/_faits.js). Comme les comptes rendus des gérants (compta/faits/gerant.js) : le robot « Comptes
// intermédiaires » extrait le texte « pdftotext -layout » et l'envoie avec l'empreinte des octets (le serveur n'a pas pdftotext).
// Un fait = UNE valeur imprimée trouvée par le motif de son étiquette (mêmes motifs que les lecteurs de l'étape 3,
// compta/preuves/pieces.js, prouvés sur les pièces 2025) : position = début de la valeur dans le texte reçu, libellé = l'étiquette
// imprimée devant elle (masquerTexte), empreinte du texte jointe. Rien d'autre du texte n'est gardé : ni nom, ni adresse, ni e-mail.
// Le jeu (un par source et par exercice) porte ce que le robot CALCULE à partir des règles de config/intermediaires.json
// (source.faits) : exercice (annee : « nom » = période AAAA-MM du nom du fichier, « periode » = mois du début de la période
// imprimée, « date » = mois de la date imprimée), bien (config, ou identifiant d'hébergement imprimé → source.proprietes),
// totaux par valeur lue, comparaison aux faits « fec » du jeu actif (comptes et libellé de la config). Une valeur absente, en
// double ou illisible, un bien inconnu, un mois absent ou en double = « à prouver » avec sa raison, hors des totaux.
// Complétude (relecture du lot 3g) : fréquence de config « mensuelle » (12 mois attendus) ou « annuelle » (exactement 1 facture
// dans l'exercice) ; sans fréquence (Booking : une facture par mois de départs, aucune liste des mois attendus lue), le jeu n'est
// JAMAIS complet (« complétude non prouvée »). Booking : même hébergement et même période imprimés sur deux PDF = 2e à prouver.
// Lot base 3h (relecture du lot 3g) : Booking, période comparée sur ses DATES lues (début, fin), pas sur son texte : même
// hébergement et périodes égales ou qui se chevauchent = la 2e à prouver (aussi d'un exercice à l'autre) ; période illisible
// (date impossible, fin avant début) = à prouver. Conciergerie : exercice = année IMPRIMÉE « LOCATIONS année AAAA » (fait à sa
// position, règle d'année « imprimee » imposée par le lecteur, conciergerie-v2), jamais la date d'émission ; absente = à prouver.
// Lot papiers-factures-2026-1 (27/12/2026) : factures triées par ce qui est imprimé (papiers) : période = celle lue sur la facture, jamais le nom ;
// une facture illisible est « à prouver » avec son document et, si une seule est imprimée, sa période : son mois attend.
// Fonctions pures.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait, cleJeu, cleFin } from '../../api/_faits.js';
import { masquerTexte } from '../../api/_secret.js';
import { montant, dateFr, periodeDuNom } from '../preuves/pieces.js';

const req = createRequire(import.meta.url);
const LECTEURS = req('../../config/lecteurs.json');
const sha = (/** @type {string | Buffer} */ x) => createHash('sha256').update(x).digest('hex');
const MT = String.raw`(\d{1,3}(?:[ \u00a0.]\d{3})+[.,]\d{2}|\d+[.,]\d{2})\s*€`;
const iso = (/** @type {string} */ s) => { const m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(s); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
const dateReelle = (/** @type {string | null} */ d) => { const t = d ? Date.parse(`${d}T00:00:00Z`) : NaN; return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d ? d : null; };

/**
 * @typedef {{ cle: string, re: RegExp, groupes: number[], lire: 'montant' | 'dateFr' | 'iso' | 'texte', champ?: 'reference' | 'periode_imprimee', tous?: boolean, facultative?: boolean }} Etiquette
 * @typedef {{ version: string, etiquettes: Etiquette[], montants: string[], revenu: string, libelle_revenu: string, bienPar?: 'hebergement', annee?: 'imprimee', memesMontants?: string[] }} Lecteur
 */
/** @type {Record<string, Lecteur>} lecteurs par nom (config/intermediaires.json › sources[].faits.lecteur) */
export const LECTEURS_FACTURES = {
  // facture mensuelle de conciergerie Cleerz (deux mises en page en 2025 : date sur la ligne de l'étiquette ou plus bas)
  cleerz: { version: LECTEURS.cleerz, montants: ['ttc', 'commission', 'encaisse'], revenu: 'encaisse', libelle_revenu: 'chiffre d\'affaires (total encaissé sur les plateformes) imprimé sur la facture Cleerz ; exercice = période du nom du fichier', etiquettes: [
    { cle: 'date', re: /Date d.émission[^\n]*?(\d{1,2}\s+[a-zéû]+\.?\s+\d{4})|Date d.émission\s*\n(?:[^\n]*\n){0,2}?\s{20,}(\d{1,2}\s+[a-zéû]+\.?\s+\d{4})/id, groupes: [1, 2], lire: 'dateFr' },
    { cle: 'ttc', re: new RegExp(String.raw`Total TTC\s+` + MT, 'gd'), groupes: [1], lire: 'montant', tous: true },
    { cle: 'commission', re: /Prestations de conciergerie[^\n]*?(\d{1,3}(?:[ \u00a0.]\d{3})+,\d{2}|\d+,\d{2})\s*€\s*$/md, groupes: [1], lire: 'montant' },
    { cle: 'encaisse', re: new RegExp(String.raw`(?:Chiffre d'affaire|Total encaissé sur les plateformes\s*:)\s*` + MT, 'id'), groupes: [1], lire: 'montant' }
  ] },
  // facture mensuelle de commission Booking.com (une par hébergement ; identifiant de l'hébergement imprimé)
  booking: { version: LECTEURS.booking, memesMontants: ['booking-v1'], montants: ['ventes', 'commission'], revenu: 'ventes', libelle_revenu: 'ventes de nuitées imprimées sur la facture de commission Booking ; exercice = mois du début de la période imprimée (départs)', bienPar: 'hebergement', etiquettes: [
    // lot tva-factures-texte-2 : ancienne présentation (début 2025) : « Identifiant de l'établissement », « Montant Total Dû ». Même version : une facture déjà lue donne les mêmes faits
    { cle: 'hebergement', re: /Identifiant de l.(?:hébergement|établissement)\s*:\s*(\d+)/d, groupes: [1], lire: 'texte', champ: 'reference' },
    { cle: 'periode', re: /Période\s*:\s*(\d\d\/\d\d\/\d{4}\s*-\s*\d\d\/\d\d\/\d{4})/d, groupes: [1], lire: 'texte', champ: 'periode_imprimee' },
    { cle: 'date', re: /^\s*Date\s*:\s*(\d\d\/\d\d\/\d{4})\s*$/md, groupes: [1], lire: 'iso' },
    { cle: 'ventes', re: /Réservations\s+EUR\s+(\d{1,3}(?:[ \u00a0]\d{3})*,\d{2})\s+EUR/d, groupes: [1], lire: 'montant' },
    { cle: 'commission', re: /Montant [Tt]otal [Dd]û\s+EUR\s+(\d{1,3}(?:[ \u00a0]\d{3})*,\d{2})/d, groupes: [1], lire: 'montant' },
    // lot tva-commissions-1 : de quoi juger la TVA due par le preneur ; facultatives (absentes : la facture reste lue, sa TVA non écrite).
    // De l'émetteur, seul le pays de son n° de TVA est gardé
    { cle: 'emetteur_pays', facultative: true, re: /N° de TVA\s*:\s*([A-Z]{2})[0-9A-Z]{6,}/d, groupes: [1], lire: 'texte' },
    { cle: 'mention_autoliquidation', facultative: true, re: /TVA sujette à [^\n]{0,60}(autoliquidation)/d, groupes: [1], lire: 'texte' },
    { cle: 'commission_seule', facultative: true, re: /Réservations\s+EUR\s+\d{1,3}(?:[ \u00a0]\d{3})*,\d{2}\s+EUR\s+(\d{1,3}(?:[ \u00a0]\d{3})*,\d{2})/d, groupes: [1], lire: 'montant' },
    { cle: 'frais_paiement', facultative: true, tous: true, re: /^\s*(?:Coûts de transaction|Frais de service de paiement)\s+EUR\s+(\d{1,3}(?:[ \u00a0]\d{3})*,\d{2})\s*$/gmd, groupes: [1], lire: 'montant' }
  ] },
  // facture annuelle de la conciergerie (ligne « VILLE LE jj/mm/aaaa » = émission, « LOCATIONS année AAAA » = année couverte,
  // total TTC payable, montant perçu sur l'année) ; exercice = année imprimée (lot base 3h)
  conciergerie: { version: LECTEURS.conciergerie, annee: 'imprimee', montants: ['ttc', 'percu'], revenu: 'percu', libelle_revenu: 'montant total perçu sur l\'année imprimé sur la facture de la conciergerie ; exercice = année imprimée « LOCATIONS année AAAA »', etiquettes: [
    { cle: 'date', re: /^\s*[A-ZÉÈ' -]+ LE (\d\d\/\d\d\/\d{4})\s*$/md, groupes: [1], lire: 'iso' },
    { cle: 'annee', re: /LOCATIONS\s+année\s+(\d{4})(?!\d)/d, groupes: [1], lire: 'texte', champ: 'periode_imprimee' },
    { cle: 'ttc', re: /TOTAL TTC\s+(\d{1,3}(?:[ \u00a0]\d{3})*,\d{2})/d, groupes: [1], lire: 'montant' },
    { cle: 'percu', re: /montant total perçu sur l.année\s*:\s*(\d{1,3}(?:[ \u00a0.]\d{3})*,\d{2}|\d+,\d{2})\s*€/id, groupes: [1], lire: 'montant' }
  ] }
};
export const lecteurFacture = (/** @type {string} */ nom) => (Object.hasOwn(LECTEURS_FACTURES, String(nom)) ? LECTEURS_FACTURES[nom] : null);
/** versions dont un jeu rangé donne les mêmes montants que la version courante (lot booking-relecture-1) : une facture qui attend sa relecture
 * garde ses écritures. Liste exacte, déclarée par lecteur (memesMontants) et figée par tests/compta-lot-booking-relecture-1.test.js @param {string} nom @returns {string[]} */
export const versionsMemesMontants = (nom) => { const L = lecteurFacture(nom); return L ? [L.version, ...(L.memesMontants || [])] : []; };

/**
 * Faits d'une facture : une valeur imprimée par étiquette trouvée (toutes, pour une étiquette « tous »). Texte vide (scan sans
 * texte) : document rangé sans fait (le jeu le met « à prouver »).
 * @param {string} nomLecteur @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null }} f
 */
export function faitsFacture(nomLecteur, f) {
  const L = lecteurFacture(nomLecteur);
  if (!L) throw new Error('facture : lecteur inconnu');
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('facture : empreinte du PDF invalide');
  const texte = String(f.texte || ''), texteSha = sha(texte);
  /** @type {[string, any][]} */ const faits = [];
  for (const e of L.etiquettes) {
    const trouves = e.tous ? [...texte.matchAll(e.re)] : [e.re.exec(texte)].filter((x) => x !== null);
    for (const m of /** @type {RegExpExecArray[]} */ (trouves)) {
      const g = e.groupes.find((i) => m[i] !== undefined);
      if (g === undefined || !m.indices || !m.indices[g]) continue;
      const debut = m.indices[g][0], brut = m[g];
      // étiquette = le début de la 1re ligne du motif, jusqu'au premier écart de colonne (2 espaces ou plus) : jamais le texte
      // d'une autre colonne ni d'une autre ligne (adresse, nom imprimés à côté ou entre l'étiquette et la valeur)
      const etiquette = masquerTexte(texte.slice(/** @type {number} */ (m.index), debut).split('\n')[0].trim().split(/\s{2,}|\t/)[0]).texte;
      /** @type {any} */ const v = { libelle_imprime: etiquette, champs: { etiquette: e.cle }, texte_sha: texteSha };
      if (e.lire === 'montant') { const x = montant(brut); if (x == null || !Number.isInteger(x)) v.champs.illisible = 1; else v.montant = x; }
      else if (e.lire === 'dateFr' || e.lire === 'iso') { const d = dateReelle(e.lire === 'iso' ? iso(brut) : dateFr(brut)); if (d) v.date = d; else v.champs.illisible = 1; }
      else v[e.champ || 'reference'] = brut.replace(/\s+/g, ' ').trim();
      faits.push([cleFait({ type: nomLecteur, sha: f.octetsSha, position: debut, version: L.version }), v]);
    }
  }
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, L.version), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: null, origine: 'texte', version_code: L.version, texte_sha: texteSha }]);
  return { doc, faits };
}

/**
 * Jeu d'une source de factures pour l'exercice.
 * @param {number} an @param {{ doc: string, id: string, modifie: string | null, nom: string, texte_sha?: string | null, faits: [string, any][] }[]} docs
 * @param {any} source config/intermediaires.json › sources[i] (faits : type « facture », lecteur, annee, bien, frequence ;
 *   proprietes ; fec) @param {{ fec: [string, any][] | null, jeuFec: string | null }} fec @param {Date} maintenant
 * @param {{ regles: any, ecartes: any[] } | null} [papiers] papiers triés par ce qui est imprimé : periode_imprimee de chaque document ; ecartes : lus, pas comptés, avec leur raison
 */
export function jeuFacture(an, docs, source, fec, maintenant, papiers = null) {
  const r = source.faits || {};
  const L = lecteurFacture(r.lecteur);
  if (!L) throw new Error(`${source.id} : lecteur de facture absent de la configuration`);
  if (!['nom', 'periode', 'date', 'imprimee'].includes(r.annee)) throw new Error(`${source.id} : règle d'année absente de la configuration (annee = nom, periode, date ou imprimee)`);
  if ((L.annee || null) !== (r.annee === 'imprimee' ? 'imprimee' : null)) throw new Error(`${source.id} : règle d'année « ${r.annee} » refusée par le lecteur ${r.lecteur} (attendue : ${L.annee || 'nom, periode ou date'})`);
  if (r.frequence !== undefined && !['mensuelle', 'annuelle'].includes(r.frequence)) throw new Error(`${source.id} : fréquence inconnue dans la configuration (mensuelle, annuelle ou absente)`);
  if (L.bienPar !== 'hebergement' && !r.bien) throw new Error(`${source.id} : bien absent de la configuration`);
  for (const k of Object.keys(source.fec?.totaux || {})) if (!L.montants.includes(k)) throw new Error(`${source.id} : total de comparaison inconnu dans la configuration (${k})`);
  const tries = [...docs].sort((a, b) => a.nom.localeCompare(b.nom) || a.doc.localeCompare(b.doc));
  const vus = new Set(), lignes = [], aProuver = [];
  /** @type {Map<string, string>} */ const mois = new Map();
  /** @type {Map<string, { debut: string, fin: string }[]>} */ const hebPeriodes = new Map();
  let annuelles = 0;
  let horsExercice = 0;
  for (const d of tries) {
    if (vus.has(d.doc)) continue; // même PDF sous deux noms : une seule fois
    vus.add(d.doc);
    /** @type {Map<string, [string, any][]>} */ const par = new Map();
    for (const x of d.faits) { const k = x[1].champs && x[1].champs.etiquette; par.set(k, [...(par.get(k) || []), x]); }
    if (!d.faits.length) { aProuver.push({ doc: d.doc, periode: null, raison: 'aucune valeur lue (texte vide ou mise en page inconnue)' }); continue; }
    const un = (/** @type {string} */ k) => { const l = par.get(k) || []; return l.length === 1 && !l[0][1].champs.illisible ? l[0][1] : null; };
    let periode = null;
    if (papiers) periode = /** @type {any} */ (d).periode_imprimee || null;
    else if (r.annee === 'nom') periode = periodeDuNom(d.nom);
    else if (r.annee === 'date') periode = un('date') ? String(un('date').date).slice(0, 7) : null;
    else if (r.annee === 'imprimee') periode = un('annee') ? String(un('annee').periode_imprimee) : null;
    else { const m = /^(\d\d)\/(\d\d)\/(\d{4})/.exec(String(un('periode')?.periode_imprimee || '')); periode = m && +m[2] >= 1 && +m[2] <= 12 ? `${m[3]}-${m[2]}` : null; }
    if (!periode || !(r.annee === 'imprimee' ? /^\d{4}$/ : /^\d{4}-(0[1-9]|1[0-2])$/).test(periode)) { aProuver.push({ doc: d.doc, periode: null, raison: papiers ? 'période imprimée absente' : `période absente ou illisible (règle « ${r.annee} »)` }); continue; }
    const dansExercice = periode.slice(0, 4) === String(an);
    if (L.bienPar === 'hebergement') {
      // lot base 3h : période comparée sur ses dates lues, avant le tri par exercice (un chevauchement entre deux exercices compte)
      const mp = /^(\d\d\/\d\d\/\d{4})\s*-\s*(\d\d\/\d\d\/\d{4})$/.exec(String(un('periode')?.periode_imprimee ?? '').trim());
      const debut = mp ? dateReelle(iso(mp[1])) : null, fin = mp ? dateReelle(iso(mp[2])) : null;
      if (!debut || !fin || fin < debut) { if (dansExercice) aProuver.push({ doc: d.doc, periode, raison: 'période imprimée illisible (date de début ou de fin impossible, ou fin avant début)' }); else horsExercice++; continue; }
      const heb = un('hebergement');
      if (heb) {
        const deja = hebPeriodes.get(String(heb.reference)) || [];
        const meme = deja.some((p) => p.debut === debut && p.fin === fin), chev = deja.some((p) => p.debut <= fin && debut <= p.fin);
        if (meme || chev) {
          if (dansExercice) aProuver.push({ doc: d.doc, periode, raison: meme ? 'deux factures pour le même hébergement et la même période (doublon ou rectificatif à trancher), la 2e non comptée' : 'deux factures pour le même hébergement et des périodes qui se chevauchent (doublon ou rectificatif à trancher), la 2e non comptée' });
          else horsExercice++;
          continue;
        }
        deja.push({ debut, fin }); hebPeriodes.set(String(heb.reference), deja);
      }
    }
    if (!dansExercice) { horsExercice++; continue; }
    if (r.frequence === 'mensuelle') {
      if (mois.has(periode)) { aProuver.push({ doc: d.doc, periode, raison: 'deux factures pour le même mois (doublon ou rectificatif à trancher), la 2e non comptée' }); continue; }
      mois.set(periode, d.doc);
    }
    if (r.frequence === 'annuelle') {
      if (annuelles++) { aProuver.push({ doc: d.doc, periode, raison: 'deux factures pour le même exercice (doublon ou rectificatif à trancher), la 2e non comptée' }); continue; }
    }
    const manque = L.etiquettes.filter((e) => !e.facultative).map((e) => { const l = par.get(e.cle) || []; return l.length === 0 ? `${e.cle} absent` : l.length > 1 ? `${e.cle} imprimé ${l.length} fois` : l[0][1].champs.illisible ? `${e.cle} illisible` : null; }).filter(Boolean);
    if (manque.length) { aProuver.push({ doc: d.doc, periode, raison: `lecture incomplète (${manque.join(', ')})` }); continue; }
    let bien = r.bien;
    if (L.bienPar === 'hebergement') {
      const ref = String(un('hebergement').reference);
      bien = Object.hasOwn(source.proprietes || {}, ref) ? source.proprietes[ref] : null;
      if (!bien) { aProuver.push({ doc: d.doc, periode, raison: 'identifiant d\'hébergement inconnu de la configuration (proprietes)' }); continue; }
    }
    /** @type {Record<string, number>} */ const montants = Object.fromEntries(L.montants.map((k) => [k, /** @type {number} */ (un(k).montant)]));
    const tva = L.etiquettes.some((e) => e.cle === 'mention_autoliquidation') ? { tva: { pays: un('emetteur_pays')?.reference ?? null, mention: !!un('mention_autoliquidation'), commission: un('commission_seule')?.montant ?? null,
      frais: (par.get('frais_paiement') || []).reduce((/** @type {number | null} */ n, [, v]) => (n === null || !Number.isInteger(v.montant) ? null : n + v.montant), 0) } } : {};
    lignes.push({ doc: d.doc, faits: d.faits.map(([k]) => k).sort(), bien, periode, date: un('date').date, montants, montant: montants[L.revenu], ...tva });
  }
  if (papiers) for (const x of papiers.ecartes) if (x.nature === 'illisible') aProuver.push({ doc: cleDoc(x.octets_sha, L.version), periode: x.periode || (x.imprimees && x.imprimees.length === 1 ? x.imprimees[0] : null), raison: x.raison });
  if (r.frequence === 'annuelle' && !annuelles) aProuver.push({ doc: null, periode: null, raison: 'aucune facture de l\'exercice (facture annuelle attendue, aucune datée de l\'exercice dans le dossier)' });
  if (r.frequence === undefined) aProuver.push({ doc: null, periode: null, raison: 'complétude non prouvée (aucune liste des mois attendus)' });
  if (r.frequence === 'mensuelle') for (let m = 1; m <= 12; m++) { const p = `${an}-${String(m).padStart(2, '0')}`; if (!mois.has(p)) aProuver.push({ doc: null, periode: p, raison: 'mois absent (aucune facture lue dans le dossier de l\'exercice)' }); }
  /** @type {Record<string, number>} */ const totaux = Object.fromEntries(L.montants.map((k) => [k, lignes.reduce((s, l) => s + l.montants[k], 0)]));
  /** @type {Record<string, { lu: number, fec: number | null, ecart: number | null }>} */ const comparaison = {};
  for (const [k, g] of Object.entries(/** @type {Record<string, any>} */ (source.fec?.totaux || {}))) {
    let total = null;
    if (fec.fec) {
      const re = new RegExp(g.libelle ?? source.fec.libelle ?? '', 'i');
      total = 0;
      for (const [, v] of fec.fec) if (g.comptes.includes(v.compte_fec) && re.test(v.libelle_imprime || '')) total += g.sens === 'credit' ? v.champs.credit - v.champs.debit : v.champs.debit - v.champs.credit;
    }
    comparaison[k] = { lu: totaux[k], fec: total, ecart: total === null ? null : totaux[k] - total };
  }
  const biens = L.bienPar === 'hebergement' ? [...new Set(Object.values(source.proprietes || {}).map(String))].sort() : [String(r.bien)];
  const contenu = {
    regle: `facture ${r.lecteur} : une valeur imprimée par étiquette (motifs des lecteurs de l'étape 3) ; exercice = ${papiers ? 'période imprimée sur la facture' : `règle « ${r.annee} » de la config`} ; bien = ${L.bienPar === 'hebergement' ? 'identifiant d\'hébergement imprimé → proprietes de la config' : 'config'} ; même PDF compté une fois ; valeur absente, en double ou illisible, bien inconnu${L.bienPar === 'hebergement' ? ', même hébergement et périodes (dates lues) égales ou qui se chevauchent sur deux factures, période illisible' : ''}${r.frequence === 'mensuelle' ? ', mois absent ou en double' : r.frequence === 'annuelle' ? ', aucune ou plusieurs factures dans l\'exercice' : ', complétude non prouvée (aucune liste des mois attendus)'} = à prouver, hors des totaux ; totaux comparés aux faits « fec » du jeu actif (comptes et libellé de la config)`,
    version_code: L.version, source: source.id, revenu: L.revenu, libelle_revenu: papiers ? `${L.libelle_revenu.split(' ; exercice =')[0]} ; exercice = période imprimée` : L.libelle_revenu,
    config: { faits: r, proprietes: source.proprietes ?? null, fec: source.fec ?? null, ...(papiers ? { papier: papiers.regles } : {}) }, docs: tries.map((d) => ({ doc: d.doc, id: d.id, modifie: d.modifie, texte_sha: d.texte_sha || null, faits: d.faits.length, ...(papiers ? { nom_sha: /** @type {any} */ (d).nom_sha, periode_imprimee: /** @type {any} */ (d).periode_imprimee } : {}) })), ...(papiers ? { ecartes: papiers.ecartes } : {}), jeu_fec: fec.jeuFec,
    lignes, totaux, comparaison, a_prouver: aProuver, hors_exercice: horsExercice, biens
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu(source.id, an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin(source.id, an, maintenant), { jeu: jeu[0], version_code: L.version, lignes: lignes.length }]);
  return { jeu, fin };
}
