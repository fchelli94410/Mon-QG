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
