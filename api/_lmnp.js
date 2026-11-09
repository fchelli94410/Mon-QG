// Outil LMNP — écran « Ce qui manque » (09/11, décision de Franck : interface séparée de Mon QG, même moteur).
// Principe : une liste fixe des documents attendus par bien (le « catalogue »), puis on regarde dans OneDrive
// (lecture seule) si chaque document est là. Aucun calcul par l'IA : uniquement des règles écrites ici.
// Un document compte pour un mois si son nom commence par AAAA-MM (règle de nommage de Franck) et contient les bons mots.

const G = 'https://graph.microsoft.com/v1.0';
const LMNP = '01 - Immobilier/11.LMNP';
const COMPTA = (an) => `${LMNP}/116-Comptabilité & Fiscalité LMNP/LMNP${String(an).slice(2)}`;
const BANQUES = '03 - Finances personnelles/Banques';
const MARGE_JOURS = 7; // un document est « en retard » 7 jours après sa date habituelle

// Mots communs
const ELEC = /\b(edf|ohm)\b|[ée]lectricit/i;
const TF = /taxe fonci|\bTF\b|avis.*fonci/i;
const ASSU = /assurance|\baxa\b|\bpno\b|multirisque/i;
const COPRO = /syndic|appel de fonds|\bAF T\d|copro|charges de copro/i;
const PRET = /int[ée]r[êe]ts|tableau d.amortissement|attestation.*pr[êe]t/i;
const BOOKING = /booking.*commission|commission.*booking/i;
// Fichiers à ne jamais compter comme justificatif
const EXCLU = /pas une facture|doublon|\bbon de livraison\b/i;

// freq : 'mois' (mois = liste des mois attendus, jour = jour habituel d'arrivée), 'trimestre', 'an' (limite = mois),
//        'an+1' (document de l'année reçu l'année suivante, avant le mois « limite »).
// source : 'mail' (arrive dans Outlook), 'site' (à télécharger sur le site « ou »), 'toi' (fourni par Franck).
// activite : true = n'existe que s'il y a eu des réservations ce mois-là (absence = « à vérifier », pas « manquant »).
const TOUS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
export const BIENS = [
  {
    id: 'lehavre', nom: 'Le Havre', gestion: 'Agence Poulet (longue durée)',
    dossiers: [`${LMNP}/111-Le Havre - Raspail`, (an) => `${COMPTA(an)}/Le Havre`],
    docs: [
      { id: 'crg', nom: 'Relevé de gérance Poulet', freq: 'mois', mois: TOUS, jour: 10, mots: /poulet|g[ée]rance/i, source: 'mail' },
      { id: 'copro', nom: 'Appel de fonds copropriété (YS)', freq: 'trimestre', mots: COPRO, source: 'mail' },
      { id: 'eau', nom: "Facture d'eau", freq: 'an', limite: 6, mots: /\beau\b/i, source: 'mail' },
      { id: 'tf', nom: 'Taxe foncière', freq: 'an', limite: 10, mots: TF, source: 'site', ou: 'impots.gouv' },
      { id: 'assu', nom: 'Assurance propriétaire (PNO)', freq: 'an', limite: 6, mots: ASSU, source: 'mail' },
      { id: 'pret', nom: 'Attestation intérêts prêt LCL', freq: 'an+1', limite: 2, mots: PRET, source: 'site', ou: 'LCL' }
    ]
  },
  {
    id: 'montevrain', nom: 'Montévrain (studio)', gestion: 'Immo Baltard (longue durée)',
    dossiers: [`${LMNP}/114-Montévrain - Studio FM`, (an) => `${COMPTA(an)}/Montévrain`],
    docs: [
      { id: 'crg', nom: 'Compte rendu de gérance Baltard', freq: 'mois', mois: TOUS, jour: 20, mots: /baltard|\bcrg\b/i, source: 'mail' },
      { id: 'copro', nom: 'Appel de fonds copropriété', freq: 'trimestre', mots: /matera|citya|syndic|appel de fonds|copro/i, source: 'mail' },
      { id: 'tf', nom: 'Taxe foncière', freq: 'an', limite: 10, mots: TF, source: 'site', ou: 'impots.gouv' },
      { id: 'assu', nom: 'Assurance', freq: 'an', limite: 6, mots: ASSU, source: 'mail' },
      { id: 'pret', nom: 'Attestation intérêts prêt LCL', freq: 'an+1', limite: 2, mots: PRET, source: 'site', ou: 'LCL' }
    ]
  },
  {
    id: 'saintmaurice', nom: 'Saint-Maurice', gestion: 'Toi (courte durée)',
    dossiers: [`${LMNP}/113-Saint-Maurice - Résidence principale`, (an) => `${COMPTA(an)}/Saint-Maurice`],
    docs: [
      { id: 'booking', nom: 'Facture commission Booking', freq: 'mois', mois: TOUS, jour: 5, mots: BOOKING, source: 'site', ou: 'Booking (extranet)', activite: true },
      { id: 'elec', nom: 'Facture électricité', freq: 'mois', mois: TOUS, jour: 15, mots: ELEC, source: 'site', ou: 'EDF puis OHM Énergie' },
      { id: 'box', nom: 'Box internet Free (part perso)', freq: 'mois', mois: [1, 2, 3, 4, 5, 6, 7], jour: 2, mots: /\bfree\b/i, source: 'site', ou: 'Free' },
      { id: 'copro', nom: 'Appel de fonds copropriété (ETC Gestion)', freq: 'trimestre', mots: COPRO, source: 'mail' },
      { id: 'tf', nom: 'Taxe foncière', freq: 'an', limite: 10, mots: TF, source: 'site', ou: 'impots.gouv' },
      { id: 'assu', nom: 'Assurance habitation', freq: 'an', limite: 6, mots: ASSU, source: 'mail' },
      { id: 'pret', nom: 'Attestation intérêts prêt BRED', freq: 'an+1', limite: 2, mots: PRET, source: 'site', ou: 'BRED' }
    ]
  },
  {
    id: 'arles', nom: 'Arles', gestion: 'Conciergerie arlésienne (courte durée)',
    dossiers: [`${LMNP}/115-Arles - André Benoît`, (an) => `${COMPTA(an)}/Arles`],
    docs: [
      { id: 'booking', nom: 'Facture commission Booking', freq: 'mois', mois: TOUS, jour: 5, mots: BOOKING, source: 'site', ou: 'Booking (extranet)', activite: true },
      // EDF facturait tous les 2 mois jusqu'en juillet, puis OHM chaque mois
      { id: 'elec', nom: 'Facture électricité', freq: 'mois', mois: [1, 3, 5, 7, 8, 9, 10, 11, 12], jour: 20, mots: ELEC, source: 'site', ou: 'EDF puis OHM Énergie' },
      { id: 'box', nom: 'Box internet RED by SFR', freq: 'mois', mois: TOUS, jour: 20, mots: /red by sfr|\bsfr\b/i, source: 'site', ou: 'RED by SFR' },
      { id: 'eau', nom: "Facture d'eau (ACCM)", freq: 'an', limite: 6, mots: /\baccm\b|\beau\b/i, source: 'mail' },
      { id: 'tf', nom: 'Taxe foncière', freq: 'an', limite: 10, mots: TF, source: 'site', ou: 'impots.gouv' },
      { id: 'assu', nom: 'Assurance', freq: 'an', limite: 6, mots: ASSU, source: 'mail' },
      { id: 'concierge', nom: 'Relevé annuel conciergerie', freq: 'an+1', limite: 1, mots: /conciergerie/i, source: 'mail' },
      { id: 'pret', nom: 'Attestation intérêts prêt Crédit Agricole', freq: 'an+1', limite: 2, mots: PRET, source: 'site', ou: 'Crédit Agricole' }
    ]
  },
  {
    id: 'courbevoie', nom: 'Courbevoie', gestion: 'Cleerz (courte durée)',
    dossiers: [`${LMNP}/112-Courbevoie`, (an) => `${COMPTA(an)}/Courbevoie`],
    docs: [
      { id: 'rapport', nom: 'Rapport de gestion Cleerz', freq: 'mois', mois: TOUS, jour: 10, mots: /rapport.*cleerz|cleerz.*rapport/i, source: 'site', ou: 'Cleerz' },
      { id: 'facture', nom: 'Facture Cleerz', freq: 'mois', mois: TOUS, jour: 10, mots: /cleerz.*(facture|FAC-)|facture.*cleerz/i, source: 'site', ou: 'Cleerz' },
      { id: 'elec', nom: 'Facture électricité OHM', freq: 'mois', mois: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12], jour: 15, mots: ELEC, source: 'site', ou: 'OHM Énergie' },
      { id: 'box', nom: 'Box internet Orange', freq: 'mois', mois: TOUS, jour: 19, mots: /\borange\b/i, source: 'site', ou: 'Orange' },
      { id: 'copro', nom: 'Appel de fonds copropriété', freq: 'trimestre', mots: /estale|syndic|appel de fonds|copro|\bAF T\d/i, source: 'site', ou: 'espace syndic Estale' },
      { id: 'tf', nom: 'Taxe foncière', freq: 'an', limite: 10, mots: TF, source: 'site', ou: 'impots.gouv' },
      { id: 'assu', nom: 'Assurance', freq: 'an', limite: 4, mots: ASSU, source: 'mail' },
      { id: 'pret', nom: 'Attestation intérêts prêts Crédit Agricole', freq: 'an+1', limite: 2, mots: PRET, source: 'site', ou: 'Crédit Agricole' }
    ]
  },
  {
    id: 'banques', nom: 'Relevés bancaires', gestion: 'Un relevé par mois et par banque',
    dossiers: [],
    docs: [
      { id: 'bred', nom: 'BRED (Saint-Maurice)', freq: 'mois', mois: TOUS, jour: 5, mots: /./, dossier: `${BANQUES}/BRED`, source: 'site', ou: 'BRED' },
      { id: 'lcl', nom: 'LCL (Le Havre, Montévrain)', freq: 'mois', mois: TOUS, jour: 5, mots: /./, dossier: `${BANQUES}/LCL`, source: 'site', ou: 'LCL' },
      { id: 'ca', nom: 'Crédit Agricole (Arles, Courbevoie)', freq: 'mois', mois: TOUS, jour: 5, mots: /./, dossier: `${BANQUES}/Crédit Agricole`, source: 'site', ou: 'Crédit Agricole' },
      { id: 'sg', nom: 'Société Générale (recettes)', freq: 'mois', mois: TOUS, jour: 5, mots: /./, dossier: `${BANQUES}/Société Générale`, source: 'site', ou: 'Société Générale' },
      { id: 'bunq', nom: 'bunq (sous-comptes par bien)', freq: 'mois', mois: [7, 8, 9, 10, 11, 12], jour: 5, mots: /./, dossier: `${BANQUES}/bunq`, source: 'site', ou: 'bunq' }
    ]
  }
];

// ---------- Dates ----------
const MOIS_NOMS = ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export const aujourdhuiParis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const ajoute = (iso, jours) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + jours); return d.toISOString().slice(0, 10); };
const p2 = (n) => String(n).padStart(2, '0');
const finMois = (an, m) => `${an}-${p2(m)}-${p2(new Date(Date.UTC(an, m, 0)).getUTCDate())}`;

// Date lue au début du nom : « 2026-05-19 - … », « 2026-05 - … », « 2026 - … »
export function dateDuNom(nom) {
  const m = /^\s*(20\d\d)(?:[-_. ](0[1-9]|1[0-2]))?(?:[-_. ](0[1-9]|[12]\d|3[01]))?(?!\d)/.exec(String(nom || ''));
  if (!m) return null;
  return { an: +m[1], mois: m[2] ? +m[2] : null, jour: m[3] ? +m[3] : null };
}

// ---------- OneDrive (lecture seule) ----------
async function g(at, url) {
  for (let essai = 0; essai < 3; essai++) {
    const r = await fetch(url.startsWith('http') ? url : G + url, { headers: { Authorization: 'Bearer ' + at } });
    if (r.status === 401 || r.status === 403) { const e = new Error('Accès OneDrive refusé'); e.reconnect = true; throw e; }
    if (r.status === 404) return null;
    if (r.status === 429 || r.status >= 500) { await new Promise((ok) => setTimeout(ok, 600 * (essai + 1))); continue; }
    if (!r.ok) throw new Error('OneDrive a répondu ' + r.status);
    return r.json();
  }
  throw new Error('OneDrive ne répond pas');
}
const cheminApi = (p) => '/me/drive/root:/' + p.split('/').map(encodeURIComponent).join('/');

// Liste tous les fichiers d'un dossier et de ses sous-dossiers (jusqu'à 5 niveaux), 6 dossiers lus à la fois.
async function fichiersDe(at, dossier) {
  const racine = await g(at, cheminApi(dossier) + '?$select=id,name,folder');
  if (!racine || !racine.folder) return { fichiers: [], absent: true };
  const fichiers = [];
  let file = [{ id: racine.id, niveau: 0, chemin: dossier }];
  while (file.length) {
    const lot = file.splice(0, 6);
    const res = await Promise.all(lot.map(async (d) => {
      const out = [];
      let url = `/me/drive/items/${d.id}/children?$top=999&$select=id,name,folder,file,webUrl,lastModifiedDateTime`;
      while (url) { const r = await g(at, url); if (!r) break; out.push(...(r.value || [])); url = r['@odata.nextLink'] || null; }
      return { d, out };
    }));
    for (const { d, out } of res) {
      for (const it of out) {
        if (it.folder) { if (d.niveau < 5 && !/archive/i.test(it.name)) file.push({ id: it.id, niveau: d.niveau + 1, chemin: d.chemin + '/' + it.name }); }
        else if (it.file) fichiers.push({ nom: it.name, lien: it.webUrl, dossier: d.chemin, modifie: it.lastModifiedDateTime });
      }
    }
  }
  return { fichiers, absent: false };
}

// ---------- Règles ----------
// Pour un document du catalogue et une liste de fichiers, renvoie une case par période attendue.
export function cases(doc, fichiers, an, auj) {
  const bons = fichiers.filter((f) => doc.mots.test(f.nom) && !EXCLU.test(f.nom)).map((f) => ({ ...f, d: dateDuNom(f.nom) })).filter((f) => f.d);
  const etat = (trouves, limite) => {
    if (trouves.length) return { etat: 'ok', fichiers: trouves.map((f) => ({ nom: f.nom, lien: f.lien })) };
    if (auj <= limite) return { etat: 'a_venir', limite };
    return { etat: doc.activite ? 'a_verifier' : 'manque', limite };
  };
  if (doc.freq === 'mois') {
    return doc.mois.map((m) => {
      const t = bons.filter((f) => f.d.an === an && f.d.mois === m);
      const habituel = `${an}-${p2(m)}-${p2(Math.min(doc.jour || 5, 28))}`;
      return { periode: `${an}-${p2(m)}`, libelle: MOIS_NOMS[m - 1], ...etat(t, ajoute(habituel, MARGE_JOURS)) };
    });
  }
  if (doc.freq === 'trimestre') {
    return [1, 2, 3, 4].map((q) => {
      const ms = [q * 3 - 2, q * 3 - 1, q * 3];
      const t = bons.filter((f) => f.d.an === an && ms.includes(f.d.mois));
      return { periode: `${an}-T${q}`, libelle: `T${q}`, mois: ms, ...etat(t, ajoute(finMois(an, q * 3 - 1), MARGE_JOURS)) };
    });
  }
  if (doc.freq === 'an') {
    const t = bons.filter((f) => f.d.an === an);
    return [{ periode: String(an), libelle: String(an), ...etat(t, finMois(an, doc.limite || 12)) }];
  }
  if (doc.freq === 'an+1') {
    const t = bons.filter((f) => f.d.an === an + 1 && (f.d.mois || 1) <= 6);
    return [{ periode: String(an), libelle: `reçu en ${an + 1}`, ...etat(t, finMois(an + 1, doc.limite || 3)) }];
  }
  return [];
}

// ---------- Point complet ----------
let cache = null; // { cle, t, data }
export async function etatLMNP(at, { an, frais = false } = {}) {
  const auj = aujourdhuiParis();
  an = Number(an) || Number(auj.slice(0, 4));
  const cle = String(an);
  if (!frais && cache && cache.cle === cle && Date.now() - cache.t < 5 * 60000) return { ...cache.data, depuisCache: true };

  // Tous les dossiers à lire (une seule lecture par dossier, en parallèle par bien)
  const chemins = new Set();
  for (const b of BIENS) {
    for (const d of b.dossiers) chemins.add(typeof d === 'function' ? d(an) : d);
    for (const doc of b.docs) if (doc.dossier) { chemins.add(`${doc.dossier}/${an}`); chemins.add(`${doc.dossier}/${an + 1}`); }
  }
  const lus = new Map();
  const liste = [...chemins];
  for (let i = 0; i < liste.length; i += 4) {
    const lot = liste.slice(i, i + 4);
    const r = await Promise.all(lot.map((c) => fichiersDe(at, c).catch((e) => { if (e.reconnect) throw e; return { fichiers: [], erreur: e.message }; })));
    lot.forEach((c, k) => lus.set(c, r[k]));
  }

  const biens = BIENS.map((b) => {
    const dossiersBien = b.dossiers.map((d) => (typeof d === 'function' ? d(an) : d));
    const fichiersBien = dossiersBien.flatMap((c) => (lus.get(c) || {}).fichiers || []);
    const absents = dossiersBien.filter((c) => (lus.get(c) || {}).absent);
    const docs = b.docs.map((doc) => {
      const src = doc.dossier ? [`${doc.dossier}/${an}`, `${doc.dossier}/${an + 1}`].flatMap((c) => (lus.get(c) || {}).fichiers || []) : fichiersBien;
      const cs = cases(doc, src, an, auj);
      return { id: doc.id, nom: doc.nom, freq: doc.freq, source: doc.source, ou: doc.ou || '', activite: !!doc.activite, cases: cs };
    });
    const compte = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0 };
    for (const d of docs) for (const c of d.cases) compte[c.etat]++;
    return { id: b.id, nom: b.nom, gestion: b.gestion, docs, compte, dossiersAbsents: absents };
  });

  const total = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0 };
  for (const b of biens) for (const k of Object.keys(total)) total[k] += b.compte[k];
  const data = { an, aujourdhui: auj, maj: new Date().toISOString(), total, biens };
  cache = { cle, t: Date.now(), data };
  return data;
}

// =====================================================================
// Écran « Les chiffres » — lu dans le registre OneDrive « LMNP AAAA - Registre.xlsx » (LMNPaa).
// Tous les calculs en centimes entiers (aucune erreur d'arrondi), règles fiscales écrites ici.
// =====================================================================
export const registreChemin = (an) => `${COMPTA(an)}/LMNP ${an} - Registre.xlsx`;
const ORDRE_BIENS = ['Le Havre', 'Montévrain', 'Saint-Maurice', 'Arles', 'Courbevoie'];
// Charges qui reviennent chaque mois (servent à prévoir la fin d'année) ; les autres (taxe foncière, assurance, achats…) sont déjà payées ou ponctuelles
const RECURRENTES = new Set(['Gestion', 'Commissions', 'Énergie', 'Internet']);

// Montant Excel (nombre, ou texte « 1 234,56 € ») → centimes entiers ; null si illisible
export function centimes(v) {
  if (typeof v === 'number' && isFinite(v)) return Math.round(v * 100);
  const s = String(v == null ? '' : v).replace(/[\s  €]/g, '').replace(',', '.');
  if (!s) return 0;
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

// Lignes d'un onglet → objets { titre de colonne: valeur }
function enObjets(values) {
  const [tete, ...lignes] = values || [];
  if (!tete) return [];
  const cols = tete.map((t) => String(t).trim());
  return lignes.filter((l) => l.some((x) => x !== '' && x != null)).map((l) => Object.fromEntries(cols.map((c, i) => [c, l[i]])));
}

// Calcul pur (testable sans réseau) à partir des 4 onglets déjà lus
export function calculerChiffres({ charges, recettes, amortissements, reports }) {
  const erreurs = [];
  const biens = new Map(ORDRE_BIENS.map((n) => [n, { nom: n, recettes: 0, charges: 0, amort: 0, lignesRecettes: [], parCategorie: {}, aVerifier: [], moisCouverts: 0, recurrentes: 0 }]));
  const bien = (nom, ou) => {
    const n = String(nom || '').trim();
    if (!biens.has(n)) { erreurs.push(`${ou} : bien inconnu « ${n} »`); return null; }
    return biens.get(n);
  };
  recettes.forEach((r, i) => {
    const b = bien(r.Bien, `Recettes ligne ${i + 2}`); const m = centimes(r.Montant);
    if (m === null) { erreurs.push(`Recettes ligne ${i + 2} : montant illisible`); return; }
    if (!b) return;
    const compte = String(r['Compté'] || '').trim().toLowerCase() === 'oui';
    if (compte) { b.recettes += m; const d = dateDuNom(String(r.Date || '')); if (d && d.mois) b.moisCouverts = Math.max(b.moisCouverts, d.mois); }
    b.lignesRecettes.push({ source: r.Source, objet: r.Objet, montant: m, compte });
    if (/à vérifier|à confirmer|non comptée/i.test(r.Remarque || '')) b.aVerifier.push(`${r.Source} : ${r.Remarque}`);
  });
  charges.forEach((c, i) => {
    const b = bien(c.Bien, `Charges ligne ${i + 2}`); const d = centimes(c['Déductible']); const m = centimes(c['Montant TTC']);
    if (d === null || m === null) { erreurs.push(`Charges ligne ${i + 2} : montant illisible`); return; }
    if (!b) return;
    if (/à vérifier|à confirmer|double paiement/i.test(c.Remarque || '')) b.aVerifier.push(`${c.Fournisseur} (${c.Objet}) : ${c.Remarque}`);
    if (String(c.Traitement || '').trim() !== 'Charge') return;
    if (Math.abs(d) > Math.abs(m)) erreurs.push(`Charges ligne ${i + 2} : déductible plus grand que le montant`);
    b.charges += d;
    const cat = String(c['Catégorie'] || 'Divers').trim();
    if (RECURRENTES.has(cat)) b.recurrentes += d;
    b.parCategorie[cat] = (b.parCategorie[cat] || 0) + d;
  });
  amortissements.forEach((a, i) => {
    const b = bien(a.Bien, `Amortissements ligne ${i + 2}`); const cle = Object.keys(a).find((k) => /^montant/i.test(k)); const m = centimes(cle ? a[cle] : null);
    if (m === null) { erreurs.push(`Amortissements ligne ${i + 2} : montant illisible`); return; }
    if (b) b.amort += m;
  });
  let deficits = 0, ard = 0;
  reports.forEach((r) => {
    const m = centimes(r.Montant) || 0;
    if (/d[ée]ficit/i.test(r.Nature)) deficits += m; else if (/amortissement/i.test(r.Nature)) ard += m;
  });

  const liste = [...biens.values()].map((b) => ({
    ...b, avantAmort: b.recettes - b.charges, apresAmort: b.recettes - b.charges - b.amort,
    parCategorie: Object.entries(b.parCategorie).map(([nom, montant]) => ({ nom, montant })).sort((x, y) => y.montant - x.montant)
  }));
  const R = liste.reduce((s, b) => s + b.recettes, 0);
  const C = liste.reduce((s, b) => s + b.charges, 0);
  const A = liste.reduce((s, b) => s + b.amort, 0);

  const fiscal = fiscalite(R - C, A, deficits, ard);
  return {
    biens: liste,
    total: { recettes: R, charges: C, avantAmort: R - C, amort: A },
    fiscal,
    erreurs
  };
}


// Règles LMNP au réel (une seule activité pour tous les biens), en centimes :
// 1) l'amortissement ne peut pas créer de déficit (art. 39 C du CGI) : il est limité au résultat avant amortissement ;
// 2) les amortissements reportés des années passées s'utilisent ensuite, dans la même limite (sans limite de durée) ;
// 3) les déficits des années passées (10 ans) s'imputent sur le bénéfice qui reste.
export function fiscalite(avant, A, deficits, ard) {
  const etapes = [];
  let res = avant;
  const amortDeduit = Math.max(0, Math.min(A, res)); res -= amortDeduit;
  etapes.push({ libelle: "Amortissements de l'année déduits", montant: -amortDeduit || 0 });
  const ardUtilise = Math.max(0, Math.min(ard, res)); res -= ardUtilise;
  etapes.push({ libelle: 'Amortissements reportés utilisés', montant: -ardUtilise || 0 });
  let defUtilise = 0;
  if (res > 0) { defUtilise = Math.min(deficits, res); res -= defUtilise; }
  etapes.push({ libelle: 'Déficits passés utilisés', montant: -defUtilise || 0 });
  const nouveauDeficit = avant < 0 ? -avant : 0;
  const ardFin = ard - ardUtilise + (A - amortDeduit);
  const deficitsFin = deficits - defUtilise + nouveauDeficit;
  return {
    etapes, imposable: Math.max(0, res),
    reportsDebut: { deficits, ard },
    reportsFin: { deficits: deficitsFin, ard: ardFin },
    // Bénéfice (recettes − charges) qu'il est encore possible de faire sans résultat imposable
    marge: res > 0 ? 0 : ardFin + deficitsFin
  };
}

// Prélèvements sociaux sur les revenus LMNP perçus en 2026 : 18,6 % (LFSS 2026, CSG 10,6 % + CRDS 0,5 % + solidarité 7,5 %)
export const PRELEVEMENTS_SOCIAUX = 18.6;
export const TRANCHES = [0, 11, 30, 41, 45];

// Projection au 31/12 + impôt dû au titre du LMNP.
// plus : { [bien]: { recettes, charges } } en centimes, saisis par Franck ; sinon, rythme moyen des mois déjà connus.
export function projeter(ch, { tmi = 30, plus = {} } = {}) {
  const tauxIR = TRANCHES.includes(Number(tmi)) ? Number(tmi) : 30;
  const biens = ch.biens.map((b) => {
    const restants = b.moisCouverts ? 12 - b.moisCouverts : 0;
    const auto = {
      recettes: b.moisCouverts ? Math.round(b.recettes / b.moisCouverts * restants) : 0,
      charges: b.moisCouverts ? Math.round(b.recurrentes / b.moisCouverts * restants) : 0
    };
    const p = plus[b.nom] || {};
    const recettes = Number.isInteger(p.recettes) ? p.recettes : auto.recettes;
    const charges = Number.isInteger(p.charges) ? p.charges : auto.charges;
    return { nom: b.nom, moisCouverts: b.moisCouverts, auto, recettes, charges, saisi: Number.isInteger(p.recettes) || Number.isInteger(p.charges) };
  });
  const dR = biens.reduce((s, b) => s + b.recettes, 0);
  const dC = biens.reduce((s, b) => s + b.charges, 0);
  const R = ch.total.recettes + dR, C = ch.total.charges + dC;
  const f = fiscalite(R - C, ch.total.amort, ch.fiscal.reportsDebut.deficits, ch.fiscal.reportsDebut.ard);
  const impotIR = Math.round(f.imposable * tauxIR / 100);
  const impotPS = Math.round(f.imposable * PRELEVEMENTS_SOCIAUX / 100);
  return {
    tmi: tauxIR, ps: PRELEVEMENTS_SOCIAUX, biens,
    fin: { recettes: R, charges: C, avantAmort: R - C, amort: ch.total.amort },
    fiscal: f, impot: { ir: impotIR, ps: impotPS, total: impotIR + impotPS },
    // Chaque euro de bénéfice au-delà de la marge coûterait (TMI + 18,6 %) d'impôt
    coutParEuroAuDela: tauxIR + PRELEVEMENTS_SOCIAUX
  };
}

async function lireOnglet(at, chemin, onglet) {
  const r = await g(at, cheminApi(chemin) + `:/workbook/worksheets('${encodeURIComponent(onglet)}')/usedRange(valuesOnly=true)?$select=values`);
  if (!r) return null;
  return enObjets(r.values);
}

let cacheChiffres = null;
export async function chiffresLMNP(at, { an, frais = false } = {}) {
  an = Number(an) || Number(aujourdhuiParis().slice(0, 4));
  if (!frais && cacheChiffres && cacheChiffres.an === an && Date.now() - cacheChiffres.t < 5 * 60000) return cacheChiffres.data;
  const chemin = registreChemin(an);
  const [charges, recettes, amortissements, reports] = await Promise.all(['Charges', 'Recettes', 'Amortissements', 'Reports'].map((o) => lireOnglet(at, chemin, o)));
  if (!charges || !recettes) return { an, absent: true, registre: chemin };
  const data = { an, registre: chemin, maj: new Date().toISOString(), ...calculerChiffres({ charges, recettes, amortissements: amortissements || [], reports: reports || [] }) };
  cacheChiffres = { an, t: Date.now(), data };
  return data;
}
