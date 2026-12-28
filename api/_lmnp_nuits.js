// Point 19 (L17, DC23) : compteur de nuits courte durée par bien, par mois et par an, tiré des réservations lues.
// Sources vérifiées sur les vrais fichiers de Franck (docs/ETUDE-NUITEES.md § 6) : export Airbnb « Montant payé - toutes dates »
// (+ « À venir »), relevé de versements Booking (CSV), rapports de gestion mensuels de la conciergerie (PDF Cleerz).
// Rien n'est deviné : une nuit n'est comptée que si une réservation lue la porte ; un mois qu'une source ne couvre pas encore
// est « incomplet », jamais 0 ; une plateforme sans source (config « manque ») rend le total « au moins, à vérifier ».
// Règles : arrivée incluse, départ exclu ; annulation = 0 ; plus de 30 nuits = moyenne durée, hors du compteur (décision du
// 07/12 : deux réservations qui se suivent ne s'additionnent pas) mais gardée pour le contrôle du calendrier ; deux réservations
// la même nuit dans le même bien, ou plus de nuits que de jours dans le mois = rouge. Dates gardées en texte AAAA-MM-JJ.
// Ce qui est propre à Franck (fichiers, annonces, établissements) est dans config/lmnp.json (« nuits »), jamais dans ce code.

export const MOYENNE_DUREE = 30; // plus de 30 nuits = moyenne durée (cahier L17)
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
  const t = String(texte || '').replace(/^\uFEFF/, ''), lignes = []; let champ = '', ligne = [], q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { champ += '"'; i++; } else q = false; } else champ += c; continue; }
    if (c === '"') q = true; else if (c === ',') { ligne.push(champ); champ = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; ligne.push(champ); lignes.push(ligne); ligne = []; champ = ''; } else champ += c;
  }
  if (champ !== '' || ligne.length) { ligne.push(champ); lignes.push(ligne); }
  const [tete, ...corps] = lignes.filter((l) => l.some((x) => x.trim() !== ''));
  if (!tete) return Object.assign([], { entetes: [] });
  const cles = tete.map((x) => x.trim());
  return Object.assign(corps.map((l) => Object.fromEntries(cles.map((k, i) => [k, (l[i] || '').trim()]))), { entetes: cles });
}
const memeNom = (x, n) => sansAccent(x).replace(/[’']/g, "'") === sansAccent(n).replace(/[’']/g, "'");
const colonne = (ligne, ...noms) => { for (const n of noms) { const k = Object.keys(ligne).find((x) => memeNom(x, n)); if (k) return ligne[k]; } return undefined; };
// En-têtes obligatoires : une colonne renommée (ou un CSV réenregistré en « ; ») = fichier illisible, jamais un faux 0
const entetesManquantes = (entetes, obligatoires) => obligatoires.filter((o) => !(Array.isArray(o) ? o : [o]).some((n) => entetes.some((x) => memeNom(x, n)))).map((o) => (Array.isArray(o) ? o[0] : o));

// État d'une réservation : 'ok' (séjour), 'annulee' (0 nuit), 'inconnu' (statut jamais vu : nuits « à vérifier », jamais comptées en sûr)

// ---------- Airbnb : export « Montant payé » / « À venir » ----------
// Une ligne « Réservation » par séjour ; dates MOIS/JOUR/ANNÉE (prouvé par 2 sources, ETUDE-NUITEES § 6). Payout,
// « Régularisation de la résolution » et « Versement de résolution » ne sont pas des séjours.
const TYPES_AIRBNB_HORS_SEJOUR = ['payout', 'regularisation de la resolution', 'versement de resolution'];
const STATUTS_AIRBNB_SEJOUR = ['ancien voyageur', 'sejour en cours', 'confirmee', 'a venir'];
const usDate = (s) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(s || '').trim()); return m ? iso(m[3], m[1], m[2]) : null; };
export function sejoursAirbnb(texte, fichier = '') {
  const lignes = lireCSV(texte), out = [], erreurs = [];
  const manque = entetesManquantes(lignes.entetes, ['Date', 'Type', 'Code de confirmation', 'Statut de la réservation', 'Date de début', 'Date de fin', 'Logement']);
  if (manque.length) return { sejours: [], erreurs: [`${fichier} : colonne(s) introuvable(s) : ${manque.join(', ')}`] };
  let ecartMax = 0; // plus grand écart lu entre l'arrivée et la date du versement (colonne « Date ») : marge de couverture
  for (const [i, l] of lignes.entries()) {
    const type = sansAccent(colonne(l, 'Type'));
    if (TYPES_AIRBNB_HORS_SEJOUR.includes(type)) continue;
    if (type !== 'reservation') { erreurs.push(`${fichier} ligne ${i + 2} : type de ligne inconnu « ${colonne(l, 'Type')} »`); continue; }
    const code = colonne(l, 'Code de confirmation'), statut = colonne(l, 'Statut de la réservation') || '';
    const arrivee = usDate(colonne(l, 'Date de début')), depart = usDate(colonne(l, 'Date de fin')), nuitsLues = Number(colonne(l, 'Nuits')), verse = usDate(colonne(l, 'Date'));
    if (!code || !arrivee || !depart) { erreurs.push(`${fichier} ligne ${i + 2} : réservation illisible`); continue; }
    if (verse && verse >= arrivee) ecartMax = Math.max(ecartMax, ecartJours(arrivee, verse));
    const st = sansAccent(statut);
    out.push({ plateforme: 'airbnb', code, arrivee, depart, nuitsLues, etat: /annul/.test(st) ? 'annulee' : STATUTS_AIRBNB_SEJOUR.includes(st) ? 'ok' : 'inconnu', statut, logement: colonne(l, 'Logement') || '', source: `${fichier} ligne ${i + 2}` });
  }
  return { sejours: out, erreurs, margeVersement: Math.max(2, ecartMax + 1) };
}

// ---------- Booking : relevé de versements (CSV) ----------
// Une ligne « Réservation » par séjour (dates AAAA-MM-JJ, statut OK / Annulée, Nuitées, Identifiant de l'établissement).
// « (Payout) », « Ajustement de la commission », « Dépôt de garantie » ne sont pas des séjours. La fréquence de versement
// de chaque établissement (Mensuels / Hebdomadaires) sert à savoir jusqu'où le relevé est complet.
export function sejoursBooking(texte, fichier = '') {
  const lignes = lireCSV(texte), out = [], erreurs = [], frequences = {};
  const manque = entetesManquantes(lignes.entetes, [['Type/Type de transaction', 'Type de transaction'], 'Numéro de référence', "Date d'arrivée", 'Date de départ', 'Statut de la réservation', "Identifiant de l'établissement", 'Fréquence de versement', 'Date du versement']);
  if (manque.length) return { sejours: [], erreurs: [`${fichier} : colonne(s) introuvable(s) : ${manque.join(', ')}`], frequences };
  for (const [i, l] of lignes.entries()) {
    const type = sansAccent(colonne(l, 'Type/Type de transaction', 'Type de transaction')), etab = colonne(l, "Identifiant de l'établissement") || '';
    const freq = sansAccent(colonne(l, 'Fréquence de versement')), dv = colonne(l, 'Date du versement');
    if (etab && freq && ISO.test(dv || '') && (!frequences[etab] || frequences[etab].date < dv)) frequences[etab] = { date: dv, frequence: /mensuel/.test(freq) ? 'mensuel' : /hebdo/.test(freq) ? 'hebdomadaire' : 'inconnue' };
    if (['(payout)', 'ajustement de la commission', 'depot de garantie'].includes(type)) continue;
    if (type !== 'reservation') { erreurs.push(`${fichier} ligne ${i + 2} : type de ligne inconnu « ${colonne(l, 'Type/Type de transaction', 'Type de transaction')} »`); continue; }
    const code = colonne(l, 'Numéro de référence'), arrivee = colonne(l, "Date d'arrivée") || '', depart = colonne(l, 'Date de départ') || '', statut = colonne(l, 'Statut de la réservation') || '';
    if (!code || !ISO.test(arrivee) || !ISO.test(depart) || !iso(...arrivee.split('-')) || !iso(...depart.split('-'))) { erreurs.push(`${fichier} ligne ${i + 2} : réservation illisible`); continue; }
    out.push({ plateforme: 'booking', code, arrivee, depart, nuitsLues: Number(colonne(l, 'Nuitées')), etat: /^ok$/i.test(statut) ? 'ok' : /annul|cancel/i.test(statut) ? 'annulee' : 'inconnu', statut, etablissement: etab, source: `${fichier} ligne ${i + 2}` });
  }
  return { sejours: out, erreurs, frequences };
}
// Année des versements d'un relevé, lue dans son nom (« Relevé de versements 2026 ») : il ne contient que les versements de cette année
export const anneeDuReleve = (nom) => { const m = /versements\D{0,3}(20\d\d)/i.exec(String(nom || '')); return m ? Number(m[1]) : null; };

// ---------- Conciergerie : rapport de gestion mensuel (texte du PDF) ----------
// « Période : <Mois> <AAAA> », « Propriété <nom> … Résumé », « Nombre total de réservations N », « Généré le JJ/MM/AAAA »,
// lignes « JJ/MM/AAAA JJ/MM/AAAA CODE plateforme Statut Pers Nuits … ». Le rapport liste les séjours par mois de DÉPART
// (vu sur le rapport de mars 2026 : séjour du 27/02 au 02/03).
const frDate = (s) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s); return m ? iso(m[3], m[2], m[1]) : null; };
export function sejoursConciergerie(texte, fichier = '') {
  const t = String(Array.isArray(texte) ? texte.join('\n') : texte || '').replace(/\s+/g, ' ');
  const p = /P[ée]riode\s*:\s*([A-Za-zÀ-ÿ]+)\s+(\d{4})/.exec(t), props = [...t.matchAll(/Propri[ée]t[ée]\s+(.+?)\s+R[ée]sum[ée]/g)].map((x) => x[1].trim());
  const mois = p ? MOIS_FR.map(sansAccent).indexOf(sansAccent(p[1])) + 1 : 0;
  const periode = p && mois ? `${p[2]}-${String(mois).padStart(2, '0')}` : null;
  const genere = (/G[ée]n[ée]r[ée] le\s+(\d{2}\/\d{2}\/\d{4})/.exec(t) || [])[1], total = (/Nombre total de r[ée]servations\s+(\d+)/.exec(t) || [])[1];
  const sejours = [], erreurs = [];
  if (!periode) erreurs.push(`${fichier} : période illisible`);
  if (props.length !== 1 || new Set(props).size !== 1) erreurs.push(`${fichier} : ${props.length ? 'plusieurs propriétés dans le même rapport' : 'propriété illisible'}`);
  if (!genere || !frDate(genere)) erreurs.push(`${fichier} : date « Généré le » illisible`);
  if (total === undefined) erreurs.push(`${fichier} : « Nombre total de réservations » illisible`);
  const re = /(\d{2}\/\d{2}\/\d{4})\s+(\d{2}\/\d{2}\/\d{4})\s+([A-Z0-9][A-Z0-9 -]{3,24}?)\s+(airbnb|booking(?:\.com)?|abritel|vrbo|homeaway|direct|expedia)\s+([A-Za-zÀ-ÿ]+)\s+(\d+)\s+(\d+)\s/gi;
  for (let m; (m = re.exec(t));) {
    const arrivee = frDate(m[1]), depart = frDate(m[2]), pl = sansAccent(m[4]).replace('.com', '');
    if (!arrivee || !depart) { erreurs.push(`${fichier} : dates illisibles (${m[1]} ${m[2]})`); continue; }
    sejours.push({ plateforme: pl === 'vrbo' || pl === 'homeaway' ? 'abritel' : pl, code: m[3].replace(/\s+/g, ''), arrivee, depart, nuitsLues: Number(m[7]), etat: /^active$/i.test(m[5]) ? 'ok' : /annul|refus|cancel/i.test(m[5]) ? 'annulee' : 'inconnu', statut: m[5], source: fichier });
  }
  // Chaque réservation du rapport doit être lue : sinon une ligne a échappé à la lecture (code ou plateforme inattendus)
  if (total !== undefined && Number(total) !== sejours.length) erreurs.push(`${fichier} : ${total} réservation(s) annoncée(s), ${sejours.length} lue(s)`);
  return { periode, propriete: props[0] || null, genereLe: genere ? frDate(genere) : null, sejours, erreurs };
}

// ---------- Jusqu'où une source est complète (« couvre » le mois) ----------
// Un séjour de courte durée a 30 nuits au plus : les nuits du mois M viennent de séjours partis au plus tard 30 jours après
// la fin de M (T). Une source couvre M quand tous ces séjours y sont forcément écrits :
// - Airbnb « Montant payé » : versement au lendemain de l'arrivée ; tout séjour qui touche M est arrivé au plus tard le
//   dernier jour de M : couvert si l'export est fait après la fin de M + la marge (plus grand écart arrivée → versement lu dans
//   le fichier, + 1 jour ; 2 jours au moins) ;
// - Booking (relevé de versements) : versement après le départ (mensuel : le 1er du mois suivant ; hebdomadaire : sous 8 jours) :
//   couvert quand le versement des départs jusqu'à T est dans un relevé exporté après lui (+1 jour de marge), et qu'un relevé de
//   chaque année concernée est lu (un relevé « 2026 » ne contient que les versements de 2026) ;
// - Conciergerie : rapports par mois de départ : couvert quand, pour CHAQUE annonce, les rapports de M jusqu'au mois de T sont lus
//   et générés après la fin de leur mois.
// Un fichier avec une erreur de lecture ne couvre rien.
const plus = (d, n) => { let x = d; for (let i = 0; i < n; i++) x = jourSuivant(x); return x; };
const premierDuMoisSuivant = (d) => { const [y, m] = d.split('-').map(Number); return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`; };
const periodesEntre = (a, b) => { const out = []; let [y, m] = a.split('-').map(Number); const [yb, mb] = b.split('-').map(Number); while (y < yb || (y === yb && m <= mb)) { out.push(`${y}-${String(m).padStart(2, '0')}`); [y, m] = m === 12 ? [y + 1, 1] : [y, m + 1]; } return out; };
// lot nuits-booking-mois-1 : mois « AAAA-MM » dont les relevés par mois de départ peuvent porter une nuit du mois (jusqu'au plus long séjour)
/** @param {number} an @param {number} mois @param {number} plusLong */
export const moisBesoin = (an, mois, plusLong) => { const fin = finDuMois(an, mois); return periodesEntre(fin.slice(0, 7), plus(fin, Math.max(MOYENNE_DUREE, plusLong)).slice(0, 7)); };
export function moisCouvert(source, an, mois) {
  // lot A25 : année entière prouvée par le relevé fiscal annuel de la plateforme (compta/faits/preuve-nuits.js)
  if (source.anneeProuvee === an) return true;
  const fin = finDuMois(an, mois), T = plus(fin, MOYENNE_DUREE);
  // lot 31 : une marge mesurée de 0 jour est respectée (« ?? », jamais remplacée par 2) ; sans marge mesurée, le jeu « nuits » met erreur
  if (source.type === 'airbnb') return !!source.exportLe && !source.erreur && plus(fin, source.marge ?? 2) <= source.exportLe;
  // lot 31 (jeu « nuits », faits Abritel) : couvert si l'export porte un paiement positif daté APRÈS la fin du mois + l'écart
  // arrivée → paiement le plus grand mesuré sur les lignes positives (jamais une marge supposée ; paiement avant l'arrivée = 0),
  // et si le début de l'année est prouvé pour ce mois (moisDebut : export de l'an d'avant lu, ou totaux égaux au FEC)
  if (source.type === 'abritel') return !source.erreur && Number.isInteger(source.ecart) && !!source.paiementMax && Number.isInteger(source.moisDebut) && mois >= source.moisDebut && plus(fin, Math.max(0, source.ecart)) < source.paiementMax;
  if (source.type === 'booking') {
    if (!source.frequence || source.frequence === 'inconnue') return false;
    const verse = source.frequence === 'mensuel' ? premierDuMoisSuivant(T) : plus(T, 8), besoin = plus(verse, 1), yv = Number(verse.slice(0, 4));
    for (let y = an; y <= yv; y++) {
      const r = (source.releves || []).find((x) => x.annee === y);
      if (!r || r.erreur || !r.exportLe) return false;
      if (y < yv ? r.exportLe <= `${y}-12-31` : r.exportLe < besoin) return false;
    }
    return true;
  }
  if (source.type === 'booking-mois') return moisBesoin(an, mois, source.plusLong).every((p) => source.prouves.includes(p)) && !source.trous.some((p) => p >= finDuMois(an, mois).slice(0, 7));
  if (source.type === 'conciergerie') {
    const besoin = periodesEntre(fin.slice(0, 7), T.slice(0, 7));
    return source.annonces.length > 0 && source.annonces.every((a) => besoin.every((p) => { const r = (source.rapports[a] || {})[p]; return r && !r.erreur && r.genereLe > finDuMois(+p.slice(0, 4), +p.slice(5, 7)); }));
  }
  return false;
}
export const dateExportDuNom = (nom) => { const m = /export\s+(\d{4}-\d{2}-\d{2})/i.exec(String(nom || '')); return m && iso(...m[1].split('-')) ? m[1] : null; };

// ---------- Compteur d'un bien ----------
// sejours : réservations de CE bien (toutes sources) ; sources : [{ type, nom, aFournir, aVerifier?, … }] ;
// manque : plateformes sans source ; raisons : autres raisons de vérifier (annonce non rattachée…).
/** @param {{ sejours: any[], sources: any[], manque?: string[], raisons?: string[], aVerifierBien?: string[] }} entree @param {number} an */
export function compterBien({ sejours, sources, manque = [], raisons = [], aVerifierBien = [] }, an) {
  const alertes = [], parCle = new Map();
  // Même réservation lue dans deux sources (plateforme + code) : gardée une fois ; dates ou état différents = à vérifier
  for (const s of sejours) {
    const cle = `${s.plateforme}|${s.code}`, deja = parCle.get(cle);
    if (!deja) { parCle.set(cle, { ...s, sources: [s.source], autres: [] }); continue; }
    if (!deja.sources.includes(s.source)) deja.sources.push(s.source);
    if (deja.arrivee !== s.arrivee || deja.depart !== s.depart || deja.etat !== s.etat) { deja.douteux = true; deja.autres.push(s); alertes.push({ code: 'sources_differentes', detail: `${cle} : ${deja.arrivee}→${deja.depart} (${deja.etat}) contre ${s.arrivee}→${s.depart} (${s.etat}, ${s.source})` }); }
  }
  const resas = [...parCle.values()].filter((s) => s.etat !== 'annulee' || s.douteux), moisDouteux = new Set();
  for (const s of resas) {
    if (s.etat === 'inconnu') { s.douteux = true; alertes.push({ code: 'statut_inconnu', detail: `${s.plateforme} ${s.code} : statut « ${s.statut} » inconnu, nuits à vérifier` }); }
    s.nuits = ecartJours(s.arrivee, s.depart);
    if (s.nuits <= 0) { alertes.push({ code: 'dates_impossibles', detail: `${s.plateforme} ${s.code} : départ ${s.depart} avant ou le jour de l'arrivée ${s.arrivee}` }); s.ignoree = true; moisDouteux.add(s.arrivee); continue; }
    if (Number.isFinite(s.nuitsLues) && s.nuitsLues > 0 && s.nuitsLues !== s.nuits) { s.douteux = true; alertes.push({ code: 'nuits_differentes', detail: `${s.plateforme} ${s.code} : ${s.nuitsLues} nuits écrites, ${s.nuits} entre les dates` }); }
    s.moyenneDuree = s.nuits > MOYENNE_DUREE;
  }
  /** @type {any[]} */
  const mois = Array.from({ length: 12 }, (_, i) => ({ mois: i + 1, nuits: 0, nuitsMoyenneDuree: 0, reservations: /** @type {any[]} */ ([]), aVerifier: 0 }));
  const occupees = new Map(); // nuit → réservations (contrôle du calendrier, moyenne durée comprise)
  for (const s of resas) {
    if (s.ignoree) continue;
    // Réservation douteuse : les nuits de TOUTES ses versions (sources aux dates différentes) sont « à vérifier »
    const nuitsDe = (x) => { const l = []; if (ecartJours(x.arrivee, x.depart) > 0) for (let j = x.arrivee; j < x.depart; j = jourSuivant(j)) l.push(j); return l; };
    if (s.douteux) for (const j of new Set((s.autres || []).flatMap(nuitsDe))) if (j < s.arrivee || j >= s.depart) { if (Number(j.slice(0, 4)) === an) { const m = mois[Number(j.slice(5, 7)) - 1]; m.aVerifier++; if (!m.reservations.includes(s)) m.reservations.push(s); } }
    for (let j = s.arrivee; j < s.depart; j = jourSuivant(j)) {
      if (!occupees.has(j)) occupees.set(j, []);
      occupees.get(j).push(s);
      if (Number(j.slice(0, 4)) !== an) continue;
      const m = mois[Number(j.slice(5, 7)) - 1];
      if (s.douteux) m.aVerifier++; else if (s.moyenneDuree) m.nuitsMoyenneDuree++; else m.nuits++;
      if (!m.reservations.includes(s)) m.reservations.push(s);
    }
  }
  const vus = new Set();
  for (const [nuit, l] of occupees) if (l.length > 1 && Number(nuit.slice(0, 4)) === an) {
    mois[Number(nuit.slice(5, 7)) - 1].chevauchement = true;
    const cle = l.map((s) => s.code).join('|');
    if (!vus.has(cle)) { vus.add(cle); alertes.push({ code: 'chevauchement', detail: `deux réservations la même nuit, dès le ${nuit} : ${l.map((s) => `${s.plateforme} ${s.code}`).join(' et ')}` }); }
  }
  for (const d of moisDouteux) if (Number(d.slice(0, 4)) === an) mois[Number(d.slice(5, 7)) - 1].douteux = true;
  const aVerifierSources = [...sources.filter((s) => s.aVerifier).map((s) => s.aVerifier), ...aVerifierBien];
  let total = 0;
  for (const m of mois) {
    m.trop = m.nuits + m.nuitsMoyenneDuree + m.aVerifier > joursDuMois(an, m.mois);
    if (m.trop) alertes.push({ code: 'mois_trop_plein', detail: `${MOIS_FR[m.mois - 1]} ${an} : plus de nuits que de jours` });
    // lot 31 : aFournir peut dépendre du mois (fonction du mois, texte écrit) : début ou fin de l'export à fournir
    m.aFournir = [...new Set(sources.filter((s) => !moisCouvert(s, an, m.mois)).map((s) => (typeof s.aFournir === 'function' ? s.aFournir(m.mois) : s.aFournir)))];
    if (!sources.length) m.aFournir.push('aucune source de réservations configurée pour ce bien');
    m.incomplet = m.aFournir.length > 0;
    m.etat = m.chevauchement || m.trop ? 'rouge' : m.incomplet ? 'incomplet' : m.aVerifier || m.douteux || manque.length || aVerifierSources.length || raisons.length ? 'a-verifier' : 'ok';
    total += m.nuits;
    m.reservations = m.reservations.map((s) => ({ plateforme: s.plateforme, code: s.code, arrivee: s.arrivee, depart: s.depart, nuits: s.nuits, moyenneDuree: s.moyenneDuree, douteux: !!s.douteux, sources: s.sources }));
  }
  const complet = !mois.some((m) => m.incomplet);
  return { mois, total, complet, rouge: mois.some((m) => m.etat === 'rouge'), auMoins: mois.some((m) => m.etat !== 'ok'),
    manque, aVerifier: [...new Set([...aVerifierSources, ...raisons])], aFournir: [...new Set(mois.flatMap((m) => m.aFournir))], alertes,
    sources: sources.map((s) => ({ type: s.type, nom: s.nom })) };
}

// ---------- Rattacher les réservations lues aux biens (config/lmnp.json › biens[].nuits) ----------
// nuits.airbnb : noms d'annonce (exacts) ; nuits.booking : identifiants d'établissement ; nuits.conciergerie : noms de propriété
// (exacts, toutes obligatoires) ; nuits.manque : plateformes utilisées sans source lue (le total devient « au moins »).
// lus : { airbnb: [{ nom, exportLe, avenir, erreur, sejours }], booking: [{ nom, exportLe, annee, erreur, sejours, frequences }],
// conciergerie: [{ nom, periode, propriete, genereLe, erreur, sejours }] } ; regles.aVerifier : { airbnb?: raison, … } (config).
export function rattacher(biens, lus, an, regles = {}) {
  const touche = (s) => s.arrivee <= `${an}-12-31` && s.depart > `${an}-01-01`;
  // nuits.connus : annonces ou établissements connus mais volontairement pas pris comme source (raison dans la note du bien)
  const conf = (k) => biens.flatMap((b) => [...((b.nuits || {})[k] || []), ...(((b.nuits || {}).connus || {})[k] || [])].map(String)).map(sansAccent);
  // Annonce, établissement ou propriété lus dans un fichier, avec un séjour dans l'année, mais rattachés à aucun bien : à vérifier partout
  const inconnues = [
    ...new Set(lus.airbnb.flatMap((f) => f.sejours).filter((s) => touche(s) && !conf('airbnb').includes(sansAccent(s.logement))).map((s) => `annonce Airbnb « ${s.logement} »`)),
    ...new Set(lus.booking.flatMap((f) => f.sejours).filter((s) => touche(s) && !conf('booking').includes(s.etablissement)).map((s) => `établissement Booking ${s.etablissement}`)),
    ...new Set(lus.conciergerie.filter((r) => r.propriete && r.sejours.some(touche) && !conf('conciergerie').includes(sansAccent(r.propriete))).map((r) => `propriété « ${r.propriete} » (conciergerie)`))
  ].map((x) => `${x} non rattachée à un bien dans la configuration`);
  const parBien = new Map();
  for (const b of biens) {
    const n = b.nuits; if (!n) continue;
    const sejours = [], sources = [];
    if ((n.airbnb || []).length) {
      const noms = n.airbnb.map(sansAccent);
      // Seul le plus récent export « Montant payé » (et le plus récent « À venir ») est lu : une réservation retirée d'un export
      // plus récent n'est jamais comptée depuis un ancien ; « À venir » ajoute des séjours, ne couvre jamais le passé
      const recent = (l) => l.sort((x, y) => String(y.exportLe || '').localeCompare(String(x.exportLe || '')))[0];
      const paye = recent(lus.airbnb.filter((f) => !f.avenir)), avenir0 = recent(lus.airbnb.filter((f) => f.avenir));
      const avenir = avenir0 && (!paye || String(avenir0.exportLe || '') >= String(paye.exportLe || '')) ? avenir0 : null; // « À venir » plus ancien que « Montant payé » : périmé
      for (const f of [paye, avenir]) if (f && !f.erreur) sejours.push(...f.sejours.filter((s) => noms.includes(sansAccent(s.logement))));
      sources.push({ type: 'airbnb', nom: paye ? paye.nom : 'export Airbnb « Montant payé »', exportLe: paye ? paye.exportLe : null, erreur: paye ? paye.erreur : true, marge: paye ? paye.margeVersement : null,
        aFournir: !paye ? 'export Airbnb « Montant payé - toutes dates » (introuvable)' : paye.erreur ? `${paye.nom} : illisible, à refaire` : !paye.exportLe ? `${paye.nom} : date d'export absente du nom (« (export AAAA-MM-JJ) »)` : `export Airbnb « Montant payé » plus récent que le ${paye.exportLe.split('-').reverse().join('/')}`,
        aVerifier: regles.aVerifier && regles.aVerifier.airbnb ? regles.aVerifier.airbnb : null });
    }
    for (const e of (n.booking || []).map(String)) {
      // Un relevé par année : le plus récent export ; un relevé sans année dans son nom ne couvre rien (ses séjours restent lus)
      const parAnnee = new Map();
      for (const f of lus.booking) { const k = f.annee || 'sans-annee:' + f.nom, d = parAnnee.get(k); if (!d || String(f.exportLe || '') > String(d.exportLe || '')) parAnnee.set(k, f); }
      const garde = [...parAnnee.values()], releves = garde.filter((f) => f.annee).map((f) => ({ annee: f.annee, exportLe: f.exportLe, erreur: f.erreur, nom: f.nom }));
      for (const f of garde) if (!f.erreur) sejours.push(...f.sejours.filter((s) => s.etablissement === e));
      const freq = garde.filter((f) => !f.erreur && f.frequences[e]).map((f) => f.frequences[e]).sort((x, y) => y.date.localeCompare(x.date))[0];
      sources.push({ type: 'booking', nom: `relevé de versements Booking (établissement ${e})`, releves, frequence: freq ? freq.frequence : null,
        aFournir: !lus.booking.length ? 'relevé de versements Booking de l\'année (introuvable)' : !freq ? `relevé de versements Booking : aucun versement lu pour l'établissement ${e}` : 'relevé de versements Booking exporté plus tard (ou celui de l\'année suivante)' + (releves.some((r) => r.erreur) ? ' ; un relevé est illisible' : ''),
        aVerifier: regles.aVerifier && regles.aVerifier.booking ? regles.aVerifier.booking : null });
    }
    if ((n.conciergerie || []).length) {
      const annonces = n.conciergerie.map(String), rapports = {};
      for (const r of lus.conciergerie) {
        const a = annonces.find((x) => r.propriete && sansAccent(x) === sansAccent(r.propriete)); if (!a) continue;
        const deja = (rapports[a] = rapports[a] || {})[r.periode];
        if (!deja || (r.genereLe || '') > (deja.genereLe || '')) rapports[a][r.periode] = r; // rapport régénéré : seul le plus récent compte
      }
      for (const a of annonces) for (const r of Object.values(rapports[a] || {})) if (!r.erreur) sejours.push(...r.sejours);
      sources.push({ type: 'conciergerie', nom: 'rapports de gestion de la conciergerie', annonces, rapports, aFournir: `rapports de gestion mensuels de la conciergerie (${annonces.join(' et ')}) du mois et du suivant`,
        aVerifier: regles.aVerifier && regles.aVerifier.conciergerie ? regles.aVerifier.conciergerie : null });
    }
    parBien.set(b.id, { sejours, sources, manque: n.manque || [], raisons: inconnues, aVerifierBien: n.aVerifier ? [n.aVerifier] : [] });
  }
  return parBien;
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
  // Fichier illisible ou avec une ligne illisible : gardé avec « erreur » (il ne couvre aucun mois), jamais lu à moitié en silence
  const lire = async (f, quoi) => {
    try { const r = await quoi(await telecharger(f)); erreursLecture.push(...r.erreurs); return { ...r, nom: f.nom, lien: f.lien, erreur: r.erreurs.length > 0 }; } catch (e) { if (e.reconnect) throw e; erreursLecture.push(`${f.nom} : ${e.message}`); return { nom: f.nom, lien: f.lien, erreur: true, sejours: [], frequences: {} }; }
  };
  for (const f of choisir(regles.airbnb)) lus.airbnb.push({ ...(await lire(f, (b) => sejoursAirbnb(b.toString('utf8'), f.nom))), exportLe: dateExportDuNom(f.nom), avenir: /venir/i.test(f.nom) });
  for (const f of choisir(regles.booking)) {
    const annee = anneeDuReleve(f.nom);
    if (annee !== null && Math.abs(annee - an) > 1) continue; // relevé d'une autre année : rien à voir avec celle-ci
    lus.booking.push({ ...(await lire(f, (b) => sejoursBooking(b.toString('utf8'), f.nom))), exportLe: dateExportDuNom(f.nom), annee });
  }
  // Rapports de la conciergerie : ceux datés de l'année, de la précédente ou de la suivante (nom « AAAA-MM … »), 5 à la fois
  const proches = choisir(regles.conciergerie).filter((f) => { const m = /(20\d\d)-\d\d/.exec(f.nom); return !m || Math.abs(Number(m[1]) - an) <= 1; });
  for (let i = 0; i < proches.length; i += 5) {
    lus.conciergerie.push(...await Promise.all(proches.slice(i, i + 5).map((f) => lire(f, async (b) => { const t = await textePdf(b); if (!t || !t.join('').trim()) throw new Error('PDF sans texte'); return sejoursConciergerie(t, f.nom); }))));
  }
  const rattache = rattacher(biens, lus, an, regles);
  const resultat = biens.map((b) => ({ id: b.id, nom: b.nomCourt || b.nom, residencePrincipale: !!b.residencePrincipale, nuitsMax: b.nuitsMax || null, nuitsMaxConfirme: !!b.nuitsMaxConfirme, ...compterBien(rattache.get(b.id), an) }));
  return { an, biens: resultat, fichiers: [...lus.airbnb, ...lus.booking].map((f) => ({ nom: f.nom, lien: f.lien, exportLe: f.exportLe })), rapports: lus.conciergerie.length, erreursLecture, lu: new Date().toISOString() };
}
