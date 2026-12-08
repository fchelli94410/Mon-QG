// Point 19 (L17, DC23) : compteur de nuits courte durée par bien, par mois et par an, tiré des réservations lues.
// Sources vérifiées sur les vrais fichiers de Franck (docs/ETUDE-NUITEES.md § 6) : export Airbnb « Montant payé - toutes dates »
// (+ « À venir »), relevé de versements Booking (CSV), rapports de gestion mensuels de la conciergerie (PDF Cleerz).
// Rien n'est deviné : une nuit n'est comptée que si une réservation lue la porte ; un mois qu'une source ne couvre pas encore
// est « incomplet », jamais 0 ; une plateforme sans source (config « manque ») rend le total « au moins, à vérifier ».
// Règles : arrivée incluse, départ exclu ; annulation = 0 ; plus de 30 nuits = moyenne durée, hors du compteur (décision du
// 07/12 : deux réservations qui se suivent ne s'additionnent pas) mais gardée pour le contrôle du calendrier ; deux réservations
// la même nuit dans le même bien, ou plus de nuits que de jours dans le mois = rouge. Dates gardées en texte AAAA-MM-JJ.
// Ce qui est propre à Franck (fichiers, annonces, établissements) est dans config/lmnp.json (« nuits »), jamais dans ce code.

const MOYENNE_DUREE = 30; // plus de 30 nuits = moyenne durée (cahier L17)
const MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const sansAccent = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// ---------- Dates (texte, sans fuseau) ----------
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const jourValide = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
const iso = (y, m, d) => (jourValide(+y, +m, +d) ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null);
/** jours entre deux dates AAAA-MM-JJ (b - a) */
export function ecartJours(a, b) {
  const [x, y] = [a, b].map((s) => { const m = /** @type {RegExpExecArray} */ (ISO.exec(s)); return Date.UTC(+m[1], +m[2] - 1, +m[3]); });
  return Math.round((y - x) / 864e5);
}
export function jourSuivant(s) { const m = /** @type {RegExpExecArray} */ (ISO.exec(s)); const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + 1)); return t.toISOString().slice(0, 10); }
export const finDuMois = (an, mois) => /** @type {string} */ (iso(an, mois, new Date(Date.UTC(an, mois, 0)).getUTCDate()));
export const joursDuMois = (an, mois) => new Date(Date.UTC(an, mois, 0)).getUTCDate();

// ---------- Lecture d'un CSV (guillemets, virgules dans les champs, BOM) ----------
export function lireCSV(texte) {
  const t = String(texte || '').replace(/^﻿/, ''), lignes = []; let champ = '', ligne = [], q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { champ += '"'; i++; } else q = false; } else champ += c; continue; }
    if (c === '"') q = true; else if (c === ',') { ligne.push(champ); champ = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; ligne.push(champ); lignes.push(ligne); ligne = []; champ = ''; } else champ += c;
  }
  if (champ !== '' || ligne.length) { ligne.push(champ); lignes.push(ligne); }
  const [tete, ...corps] = lignes.filter((l) => l.some((x) => x.trim() !== ''));
  if (!tete) return [];
  const cles = tete.map((x) => x.trim());
  return corps.map((l) => Object.fromEntries(cles.map((k, i) => [k, (l[i] || '').trim()])));
}
const colonne = (ligne, ...noms) => { for (const n of noms) { const k = Object.keys(ligne).find((x) => sansAccent(x).replace(/[’']/g, "'") === sansAccent(n)); if (k) return ligne[k]; } return undefined; };

// ---------- Airbnb : export « Montant payé » / « À venir » ----------
// Une ligne « Réservation » par séjour ; dates MOIS/JOUR/ANNÉE (prouvé par 2 sources, ETUDE-NUITEES § 6). Payout,
// « Régularisation de la résolution » et « Versement de résolution » ne sont pas des séjours.
const usDate = (s) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(s || '').trim()); return m ? iso(m[3], m[1], m[2]) : null; };
export function sejoursAirbnb(texte, fichier = '') {
  const out = [], erreurs = [];
  for (const [i, l] of lireCSV(texte).entries()) {
    if (sansAccent(colonne(l, 'Type')) !== 'reservation') continue;
    const code = colonne(l, 'Code de confirmation'), statut = colonne(l, 'Statut de la réservation') || '';
    const arrivee = usDate(colonne(l, 'Date de début')), depart = usDate(colonne(l, 'Date de fin')), nuitsLues = Number(colonne(l, 'Nuits'));
    if (!code || !arrivee || !depart) { erreurs.push(`${fichier} ligne ${i + 2} : réservation illisible`); continue; }
    out.push({ plateforme: 'airbnb', code, arrivee, depart, nuitsLues, annulee: /annul/i.test(statut), statut, logement: colonne(l, 'Logement') || '', source: `${fichier} ligne ${i + 2}` });
  }
  return { sejours: out, erreurs };
}

// ---------- Booking : relevé de versements (CSV) ----------
// Une ligne « Réservation » par séjour (dates AAAA-MM-JJ, statut OK / Annulée, Nuitées, Identifiant de l'établissement).
// « (Payout) », « Ajustement de la commission », « Dépôt de garantie » ne sont pas des séjours. La fréquence de versement
// de chaque établissement (Mensuels / Hebdomadaires) sert à savoir jusqu'où le relevé est complet.
export function sejoursBooking(texte, fichier = '') {
  const out = [], erreurs = [], frequences = {};
  for (const [i, l] of lireCSV(texte).entries()) {
    const type = sansAccent(colonne(l, 'Type/Type de transaction', 'Type de transaction', 'Type')), etab = colonne(l, "Identifiant de l'établissement") || '';
    const freq = sansAccent(colonne(l, 'Fréquence de versement')), dv = colonne(l, 'Date du versement');
    if (etab && freq && ISO.test(dv || '') && (!frequences[etab] || frequences[etab].date < dv)) frequences[etab] = { date: dv, frequence: /mensuel/.test(freq) ? 'mensuel' : /hebdo/.test(freq) ? 'hebdomadaire' : 'inconnue' };
    if (type !== 'reservation') continue;
    const code = colonne(l, 'Numéro de référence'), arrivee = colonne(l, "Date d'arrivée"), depart = colonne(l, 'Date de départ'), statut = colonne(l, 'Statut de la réservation') || '';
    if (!code || !ISO.test(arrivee || '') || !ISO.test(depart || '') || !iso(...arrivee.split('-')) || !iso(...depart.split('-'))) { erreurs.push(`${fichier} ligne ${i + 2} : réservation illisible`); continue; }
    out.push({ plateforme: 'booking', code, arrivee, depart, nuitsLues: Number(colonne(l, 'Nuitées')), annulee: /annul|cancel/i.test(statut), statut, etablissement: etab, source: `${fichier} ligne ${i + 2}` });
  }
  return { sejours: out, erreurs, frequences };
}

// ---------- Conciergerie : rapport de gestion mensuel (texte du PDF) ----------
// « Période : <Mois> <AAAA> », « Propriété <nom> … Résumé », lignes « JJ/MM/AAAA JJ/MM/AAAA CODE plateforme Statut Pers Nuits … ».
// Le rapport liste les séjours par mois de DÉPART (vu sur le rapport de mars 2026 : séjour du 27/02 au 02/03).
const frDate = (s) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s); return m ? iso(m[3], m[2], m[1]) : null; };
export function sejoursConciergerie(texte, fichier = '') {
  const t = String(Array.isArray(texte) ? texte.join('\n') : texte || '').replace(/\s+/g, ' ');
  const p = /P[ée]riode\s*:\s*([A-Za-zÀ-ÿ]+)\s+(\d{4})/.exec(t), prop = /Propri[ée]t[ée]\s+(.+?)\s+R[ée]sum[ée]/.exec(t);
  const mois = p ? MOIS_FR.indexOf(sansAccent(p[1]).replace('fevrier', 'février').replace('aout', 'août').replace('decembre', 'décembre')) + 1 : 0;
  const periode = p && mois ? `${p[2]}-${String(mois).padStart(2, '0')}` : null;
  const sejours = [], erreurs = [];
  if (!periode) erreurs.push(`${fichier} : période illisible`);
  if (!prop) erreurs.push(`${fichier} : propriété illisible`);
  const re = /(\d{2}\/\d{2}\/\d{4})\s+(\d{2}\/\d{2}\/\d{4})\s+([A-Z0-9][A-Z0-9 ]{3,24}?)\s+(airbnb|booking|abritel|vrbo|direct|expedia)\s+([A-Za-zéÉ]+)\s+(\d+)\s+(\d+)\s/gi;
  for (let m; (m = re.exec(t));) {
    const arrivee = frDate(m[1]), depart = frDate(m[2]);
    if (!arrivee || !depart) { erreurs.push(`${fichier} : dates illisibles (${m[1]} ${m[2]})`); continue; }
    sejours.push({ plateforme: sansAccent(m[4]) === 'vrbo' ? 'abritel' : sansAccent(m[4]), code: m[3].replace(/\s+/g, ''), arrivee, depart, nuitsLues: Number(m[7]), annulee: !/^active$/i.test(m[5]), statut: m[5], propriete: prop ? prop[1].trim() : '', source: `${fichier}` });
  }
  return { periode, propriete: prop ? prop[1].trim() : null, sejours, erreurs };
}

// ---------- Jusqu'où une source est complète ----------
// Airbnb : l'export porte tous les séjours payés (versés au lendemain de l'arrivée) : un mois fini avant la date d'export est couvert.
// Booking : un séjour est versé après le départ (mensuel : le 1er du mois suivant ; hebdomadaire : sous 8 jours). Les nuits du
// mois M viennent de séjours partis au plus tard en M+1 (30 nuits au plus) : M est couvert quand ceux-là sont versés.
// Conciergerie : rapports par mois de départ : M est couvert quand les rapports de M et de M+1 sont là.
const moisSuivant = (an, m) => (m === 12 ? [an + 1, 1] : [an, m + 1]);
export function moisCouvert(source, an, mois) {
  if (source.type === 'airbnb') return !!source.exportLe && finDuMois(an, mois) < source.exportLe;
  if (source.type === 'booking') {
    if (!source.exportLe || !source.frequence || source.frequence === 'inconnue') return false;
    const [a2, m2] = moisSuivant(an, mois), fin = finDuMois(a2, m2);
    return ecartJours(fin, source.exportLe) >= (source.frequence === 'mensuel' ? 1 : 8);
  }
  if (source.type === 'conciergerie') { const [a2, m2] = moisSuivant(an, mois); const k = (a, m) => `${a}-${String(m).padStart(2, '0')}`; return source.periodes.has(k(an, mois)) && source.periodes.has(k(a2, m2)); }
  return false;
}
export const dateExportDuNom = (nom) => { const m = /export\s+(\d{4}-\d{2}-\d{2})/i.exec(String(nom || '')); return m && iso(...m[1].split('-')) ? m[1] : null; };

// ---------- Compteur d'un bien ----------
// sejours : réservations de CE bien (toutes sources) ; sources : [{ type, nom, exportLe?, frequence?, periodes? }] ; manque : plateformes sans source.
export function compterBien({ sejours, sources, manque = [] }, an) {
  const alertes = [], parCle = new Map();
  // Même réservation lue dans deux sources (plateforme + code) : gardée une fois ; dates différentes = à vérifier, nuits non comptées
  for (const s of sejours) {
    const cle = `${s.plateforme}|${s.code}`, deja = parCle.get(cle);
    if (!deja) { parCle.set(cle, { ...s, sources: [s.source] }); continue; }
    deja.sources.push(s.source);
    if (deja.arrivee !== s.arrivee || deja.depart !== s.depart || deja.annulee !== s.annulee) { deja.conflit = true; alertes.push({ code: 'sources_differentes', detail: `${cle} : ${deja.arrivee}→${deja.depart}${deja.annulee ? ' (annulée)' : ''} contre ${s.arrivee}→${s.depart}${s.annulee ? ' (annulée)' : ''} (${s.source})` }); }
  }
  const resas = [...parCle.values()].filter((s) => !s.annulee || s.conflit);
  for (const s of resas) {
    s.nuits = ecartJours(s.arrivee, s.depart);
    if (s.nuits <= 0) { alertes.push({ code: 'dates_impossibles', detail: `${s.plateforme} ${s.code} : départ ${s.depart} avant ou le jour de l'arrivée ${s.arrivee}` }); s.ignoree = true; continue; }
    if (Number.isFinite(s.nuitsLues) && s.nuitsLues > 0 && s.nuitsLues !== s.nuits) alertes.push({ code: 'nuits_differentes', detail: `${s.plateforme} ${s.code} : ${s.nuitsLues} nuits écrites, ${s.nuits} entre les dates` });
    s.moyenneDuree = s.nuits > MOYENNE_DUREE;
  }
  /** @type {any[]} */
  const mois = Array.from({ length: 12 }, (_, i) => ({ mois: i + 1, nuits: 0, nuitsMoyenneDuree: 0, reservations: /** @type {any[]} */ ([]), aVerifier: 0 }));
  const occupees = new Map(); // nuit → réservations (contrôle du calendrier, moyenne durée comprise)
  for (const s of resas) {
    if (s.ignoree) continue;
    for (let j = s.arrivee; j < s.depart; j = jourSuivant(j)) {
      if (!occupees.has(j)) occupees.set(j, []);
      occupees.get(j).push(s);
      if (Number(j.slice(0, 4)) !== an) continue;
      const m = mois[Number(j.slice(5, 7)) - 1];
      if (s.conflit) m.aVerifier++; else if (s.moyenneDuree) m.nuitsMoyenneDuree++; else m.nuits++;
      if (!m.reservations.includes(s)) m.reservations.push(s);
    }
  }
  for (const [nuit, l] of occupees) if (l.length > 1 && Number(nuit.slice(0, 4)) === an) {
    const m = mois[Number(nuit.slice(5, 7)) - 1]; m.chevauchement = true;
    const d = `${nuit} : ${l.map((s) => `${s.plateforme} ${s.code}`).join(' et ')}`;
    if (!alertes.some((a) => a.code === 'chevauchement' && a.cle === l.map((s) => s.code).join('|'))) alertes.push({ code: 'chevauchement', cle: l.map((s) => s.code).join('|'), detail: `deux réservations la même nuit, dès le ${d}` });
  }
  let total = 0, complet = true;
  for (const m of mois) {
    m.trop = m.nuits + m.nuitsMoyenneDuree + m.aVerifier > joursDuMois(an, m.mois);
    if (m.trop) alertes.push({ code: 'mois_trop_plein', detail: `${MOIS_FR[m.mois - 1]} ${an} : plus de nuits que de jours` });
    m.sourcesManquantes = sources.filter((s) => !moisCouvert(s, an, m.mois)).map((s) => s.nom);
    m.etat = m.chevauchement || m.trop ? 'rouge' : !sources.length || m.sourcesManquantes.length ? 'incomplet' : m.aVerifier || manque.length ? 'a-verifier' : 'ok';
    if (m.etat === 'incomplet') complet = false;
    total += m.nuits;
    m.reservations = m.reservations.map((s) => ({ plateforme: s.plateforme, code: s.code, arrivee: s.arrivee, depart: s.depart, nuits: s.nuits, moyenneDuree: s.moyenneDuree, conflit: !!s.conflit, sources: s.sources }));
  }
  const rouge = mois.some((m) => m.etat === 'rouge');
  return { mois, total, complet, rouge, auMoins: !complet || manque.length > 0 || mois.some((m) => m.aVerifier), manque, alertes, sources: sources.map((s) => ({ type: s.type, nom: s.nom, exportLe: s.exportLe || null, frequence: s.frequence || null })) };
}

// ---------- Rattacher les réservations lues aux biens (config/lmnp.json › biens[].nuits) ----------
// nuits.airbnb : noms d'annonce (exacts) ; nuits.booking : identifiants d'établissement ; nuits.conciergerie : expression du nom
// de propriété ; nuits.manque : plateformes utilisées sans source lue (le total devient « au moins »).
export function rattacher(biens, lus) {
  const parBien = new Map();
  for (const b of biens) {
    const n = b.nuits; if (!n) continue;
    const sejours = [], sources = [];
    const okAnnonce = (s) => (n.airbnb || []).some((x) => sansAccent(x) === sansAccent(s.logement));
    for (const f of lus.airbnb) { const l = f.sejours.filter(okAnnonce); if ((n.airbnb || []).length) { sejours.push(...l); sources.push({ type: 'airbnb', nom: f.nom, exportLe: f.exportLe }); } }
    for (const f of lus.booking) for (const e of n.booking || []) {
      sejours.push(...f.sejours.filter((s) => s.etablissement === String(e)));
      sources.push({ type: 'booking', nom: `${f.nom} (établissement ${e})`, exportLe: f.exportLe, frequence: f.frequences[String(e)] ? f.frequences[String(e)].frequence : null });
    }
    if (n.conciergerie) {
      const rapports = lus.conciergerie.filter((r) => r.propriete && n.conciergerie.test(r.propriete));
      for (const r of rapports) sejours.push(...r.sejours);
      sources.push({ type: 'conciergerie', nom: 'rapports de la conciergerie', periodes: new Set(rapports.map((r) => r.periode)) });
    }
    parBien.set(b.id, { sejours, sources, manque: n.manque || [] });
  }
  return parBien;
}
// Une source configurée sans aucun fichier lu reste une source (jamais couverte) : le bien est « incomplet », pas à 0
export function sourcesSansFichier(bien, lus) {
  const n = bien.nuits || {}, out = [];
  if ((n.airbnb || []).length && !lus.airbnb.length) out.push({ type: 'airbnb', nom: 'export Airbnb (aucun fichier trouvé)' });
  if ((n.booking || []).length && !lus.booking.length) out.push({ type: 'booking', nom: 'relevé de versements Booking (aucun fichier trouvé)' });
  return out;
}

// ---------- Lecture OneDrive (serveur) ----------
/** @param {any} at @param {{ an?: any, biens?: any[], config?: any, lister?: Function, telecharger?: Function, textePdf?: Function }} [o] */
export async function nuitsLMNP(at, o = {}) {
  const { LMNP: CFG } = await import('./_config.js');
  const an = Number(o.an) || Number(new Date().toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' }).slice(0, 4));
  const biens = (o.biens || CFG.biens).filter((b) => b.nuits), regles = (o.config || CFG.nuits) || {};
  const lister = o.lister || (async () => {
    const L = await import('./_lmnp.js'), vus = new Map(), erreurs = [];
    for (const b of biens) for (const d of L.dossiersLus(b, an)) {
      const r = await L.fichiersDe(at, d).catch((e) => { if (e.reconnect) throw e; erreurs.push(`${d} : ${e.message}`); return { fichiers: [] }; });
      for (const f of r.fichiers) vus.set(f.id, f);
    }
    return { fichiers: [...vus.values()], erreurs };
  });
  const telecharger = o.telecharger || (async (f) => (await (await import('./_pieces.js')).telechargerParId(at, f)).contenu);
  const textePdf = o.textePdf || (async (buf) => (await import('./_pj.js')).textePDFBrut(buf));
  const { fichiers, erreurs } = await lister();
  /** @type {{ airbnb: any[], booking: any[], conciergerie: any[] }} */
  const lus = { airbnb: [], booking: [], conciergerie: [] };
  const erreursLecture = [...erreurs];
  const choisir = (re) => (re ? fichiers.filter((f) => re.test(f.nom)) : []);
  const lire = async (f, quoi) => { try { return await quoi(await telecharger(f)); } catch (e) { if (e.reconnect) throw e; erreursLecture.push(`${f.nom} : ${e.message}`); return null; } };
  for (const f of choisir(regles.airbnb)) { const r = await lire(f, (b) => sejoursAirbnb(b.toString('utf8'), f.nom)); if (r) { erreursLecture.push(...r.erreurs); lus.airbnb.push({ nom: f.nom, lien: f.lien, exportLe: dateExportDuNom(f.nom) || String(f.modifie || '').slice(0, 10) || null, sejours: r.sejours }); } }
  for (const f of choisir(regles.booking)) { const r = await lire(f, (b) => sejoursBooking(b.toString('utf8'), f.nom)); if (r) { erreursLecture.push(...r.erreurs); lus.booking.push({ nom: f.nom, lien: f.lien, exportLe: dateExportDuNom(f.nom) || String(f.modifie || '').slice(0, 10) || null, sejours: r.sejours, frequences: r.frequences }); } }
  // Rapports de la conciergerie : seulement ceux datés de l'année, de la précédente ou de la suivante (nom « AAAA-MM … »), 5 à la fois
  const proches = choisir(regles.conciergerie).filter((f) => { const m = /(20\d\d)-\d\d/.exec(f.nom); return !m || Math.abs(Number(m[1]) - an) <= 1; });
  for (let i = 0; i < proches.length; i += 5) {
    const lot = await Promise.all(proches.slice(i, i + 5).map((f) => lire(f, async (b) => { const t = await textePdf(b); if (!t || !t.join('').trim()) throw new Error('PDF sans texte'); return sejoursConciergerie(t, f.nom); })));
    for (const r of lot) if (r) { erreursLecture.push(...r.erreurs); lus.conciergerie.push(r); }
  }
  const rattache = rattacher(biens, lus);
  const resultat = biens.map((b) => {
    const x = rattache.get(b.id); x.sources.push(...sourcesSansFichier(b, lus));
    return { id: b.id, nom: b.nomCourt || b.nom, residencePrincipale: !!b.residencePrincipale, nuitsMax: b.nuitsMax || null, nuitsMaxConfirme: !!b.nuitsMaxConfirme, ...compterBien(x, an) };
  });
  return { an, biens: resultat, fichiers: [...lus.airbnb, ...lus.booking].map((f) => ({ nom: f.nom, lien: f.lien, exportLe: f.exportLe })), rapports: lus.conciergerie.length, erreursLecture, lu: new Date().toISOString() };
}
