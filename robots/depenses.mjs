// Dépenses de FCI et de Chelsy Invest, et note de frais mensuelle (26/11/2026, demande de Franck).
// Règles : « Dépenses et notes de frais - règles et méthode.md » (dossier du projet).
// À partir des débits de TOUS les comptes lus par le pointage :
//   1. compte de FCI ou de Chelsy : chaque débit doit avoir sa facture dans le dossier de la société ;
//   2. comptes perso (SG, N26…) : une dépense qui ressemble à FCI (abonnement, restaurant, train, VTC…) ou qui a une
//      facture rangée chez FCI est une dépense pro payée de ta poche → elle va dans la note de frais du mois ;
//   3. ce qui reste incertain devient une question (« FCI ? Chelsy ? un bien ? perso ? »), jamais rangé au hasard.
// La note de frais d'un mois est « définitive » quand chaque ligne a son justificatif et qu'aucune question ne reste.
// Pur (aucun accès réseau) : testé par tests/depenses.test.js.
import { statutJuge } from '../api/_banque_juge.js'; // V3 : « justifié » sans papier = MANQUANT
import { destinationParDefaut } from '../api/_config.js'; // 06/12 : course Bolt ou Uber = FCI par défaut
import { centimes, nomDansFenetre, periodePiece, ecartJours, tiersConcorde, tiersDuNom, dateDuNom, question } from '../api/_rapprochement.js'; // V5 : règles uniques du rapprochement

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const montantTexte = (s) => Number(String(s).replace(/[ .]/g, '').replace(',', '.'));
const euros = (n) => n.toFixed(2).replace('.', ',');
const jour = (iso) => new Date(iso + 'T12:00:00Z').getTime() / 86400000;
// date du papier : lecteur unique api/_rapprochement.js › dateDuNom (même date que le pointage LMNP et les sociétés)
const dateNom = (nom) => dateDuNom(nom).date;
// montants écrits dans le nom d'une facture (« 31,40 € », « 92,33 EUR ») ; jamais ceux d'un avoir
const montantsNom = (j) => (/\bavoir\b/i.test(j) ? [] : [...j.matchAll(/(?<![-\d,])(\d{1,3}(?:[ .]\d{3})*,\d{2})\s*(?:€|EUR)/gi)].map((x) => montantTexte(x[1])));
const cleDe = (o) => `${o.compte}|${o.date}|${euros(o.montant)}`;

// Notes de frais déjà faites à la main (tableur « 2026 - Notes de frais FCI janvier-octobre.xlsx ») : on ne les refait pas
export const NDF_MANUELLES = { FCI: '2026-10' };

// Fournisseurs habituels de FCI (vus dans les notes de frais 2026 et le dossier FRAIS) : mot du libellé bancaire → mot du justificatif
export const FOURNISSEURS_FCI = [
  [/anthropic|claude\.ai/, /anthropic|claude/i, 'Anthropic', 'Abonnement Claude'],
  [/openai|chatgpt/, /openai|chatgpt/i, 'OpenAI', 'Abonnement OpenAI'],
  [/microsoft|msft/, /microsoft|365/i, 'Microsoft', 'Microsoft 365'],
  [/\bovh\b/, /\bovh\b/i, 'OVH', 'Nom de domaine'],
  [/hostinger/, /hostinger/i, 'Hostinger', 'Hébergement site et mail'],
  [/github/, /github/i, 'GitHub', 'Abonnement logiciel'],
  [/free telecom|freebox|free pro/, /\bfree\b/i, 'Free', 'Box internet'],
  [/infogreffe|infosociete|societe\.com|pappers/, /infogreffe|infosoci|societe|pappers/i, 'Infos sociétés', 'Recherche infos entreprise'],
  [/la poste|laposte/, /poste|recommand/i, 'La Poste', 'Courrier'],
  [/bureau vallee/, /bureau vall/i, 'Bureau Vallée', 'Fournitures de bureau'],
  [/sncf|ouigo|trainline/, /sncf|ouigo|train/i, 'SNCF', 'Billet de train (déplacement pro)'],
  [/ratp|ile.?de.?france mobilit|iledefrance|navigo|idfm/, /ratp|navigo|mobilit/i, 'Transports Île-de-France', 'Transport'],
  [/\bbolt\b|\buber\b(?!.*eats)|\bg7\b|taxi|heetch|marcel/, /bolt|uber|taxi|vtc|g7/i, 'VTC / taxi', 'Déplacement VTC'],
  [/restaurant|resto\b|brasserie|bistro|traiteur|pizzeria|sushi|grill|burger|cafe |le set gourmand/, /repas|restaurant|resto/i, 'Restaurant', 'Repas d’affaires (invités et objet à noter)'],
  [/fideliance|kolecto|capex/, /fideliance|kolecto|capex/i, 'Comptabilité', 'Honoraires'],
  [/\bsfr\b|free mobile|bouygues|orange/, /sfr|free|bouygues|orange|t[ée]l[ée]phone/i, 'Téléphone', 'Téléphone (part pro)']
];
// Débits d'un compte de société qui n'ont pas besoin de facture (le relevé, l'avis ou la décision suffit)
// 26/11 (relevés FCI 2026) : chaque justificatif « annuel » (tableau du prêt, contrat, convention) couvre tous les prélèvements
const SANS_FACTURE_SOC = [
  [/(vir|virement).*chelli.*(lyr|loyer)|(lyr|loyer).*chelli/i, 'loyer du bureau versé à Franck (convention + quittance)'],
  [/(vir|virement).*(franck chelli|chelli franck|m\.? franck|f\.?s\.? chelli|chelli sg|vers chelli)|\bndf\b|note de frais/i, 'virement à Franck (note de frais ou remboursement)'],
  [/ech(eance)? pr[eê]t|pret \d{6,}/i, 'échéance du prêt PGE (tableau d’amortissement)'],
  [/la mondiale|axa france (vie|coll)|axa sante|ag2r|madelin|prevoyance|mutuelle/i, 'cotisation du gérant : retraite, prévoyance ou santé (contrat + attestation annuelle)'],
  [/urssaf|dgfip|impots|tresor public|\bsie\b|\bcfe\b|\bis\b acompte/i, 'cotisation ou impôt (l’avis suffit)'],
  [/(vir|virement|apport).*(sleeping ?paris|othenys|boost ?invest|free ?riders|les ?3 ?m\b|trident|5 ?fantastiques|dormez bien)/i, 'avance en compte courant à une société (convention + suivi du compte courant)'],
  [/frais|cotis(ation)? (offre|carte)|offre pro|compte a composer|tenue de compte|commission|interets debiteurs|e.?releve/i, 'frais bancaires (le relevé suffit)'],
  [/compte (a terme|excedent)|\bdat\b|placement|epargne|vir(ement)? interne|vers (compte )?excedent|virement web s\.?a\.?r\.?l\.? fci/i, 'virement entre les comptes de la société']
];
const PERSO_SUR = /amazon prime|canal|netflix|spotify|basic fit|uber eats|uber \*?one|membership|deliveroo|carrefour|monoprix|franprix|auchan|leclerc|lidl|pharmacie|boulangerie|ret dab|retrait/i;

const proche = (j, o, jours) => { const d = dateNom(j); return d ? Math.abs(jour(d) - jour(o.date)) <= jours : false; };

// Justificatif de la société pour un débit : même montant écrit dans le nom et date proche (sur : justifié), sinon même fournisseur
// et date proche, sans montant dans le nom (pas sur : V5 fin, 07/12, question avec le papier en candidat, jamais justifié)
const QUESTION_NOM = 'papier du fournisseur sans montant dans son nom : le montant de ce débit n’est pas vérifié ; est-ce bien ce papier ?';
/** Statut d'une ligne d'après le papier trouvé (V5 fin) : sûr = justifié ; pas sûr = question ; rien = à justifier. */
const selon = (t) => (t && t.sur ? { statut: 'justifié', justif: t.justif } : t ? question(QUESTION_NOM, t.justif) : { statut: 'à justifier' });
function chercherJustif(o, justifs, pris, f) {
  // V5 : montant au centime, débit dans la fenêtre du type de papier (depuis la date « PAYEE » si le nom la porte, mois entier
  // pour un papier daté du mois seul : api/_rapprochement.js › periodePiece), même tiers
  const parMontant = justifs.filter((j) => !pris.has(j) && montantsNom(j).some((m) => centimes(m) === centimes(o.montant))
    && nomDansFenetre(j, o.libelle, o.date) && tiersConcorde(tiersDuNom(j), o.libelle))
    .sort((a, b) => ecartJours(/** @type {any} */ (periodePiece(a)), o.date) - ecartJours(/** @type {any} */ (periodePiece(b)), o.date));
  if (parMontant.length) return { justif: parMontant[0], sur: true };
  // même fournisseur, sans autre montant écrit dans le nom (sinon c'est une autre facture)
  if (f) {
    const j = justifs.find((x) => !pris.has(x) && f[1].test(x) && proche(x, o, 40) && !montantsNom(x).some((m) => centimes(m) !== centimes(o.montant)));
    if (j) return { justif: j, sur: false };
  }
  return null;
}

// societes : { FCI: { comptes: /^FCI/, justifs: [...] }, Chelsy: { comptes: /^Chelsy/, justifs: [...] } }
// lmnp : résultat de pointer() (même clés) : une dépense déjà justifiée pour un bien n'est jamais reprise ici
export function ventiler(ops, lmnp, societes, decisions = {}) {
  const parCle = new Map((lmnp || []).map((l) => [l.cle, l]));
  const pris = new Set();
  const lignes = [];
  const debits = ops.filter((o) => o.sens === 'debit').sort((a, b) => a.date.localeCompare(b.date));
  for (const o of debits) {
    const cle = cleDe(o);
    const lib = norm(o.libelle);
    const f = FOURNISSEURS_FCI.find(([re]) => re.test(lib));
    const base = { cle, compte: o.compte, date: o.date, montant: o.montant, libelle: o.libelle, fournisseur: f ? f[2] : null, objet: f ? f[3] : null };
    const dec = String(decisions[cle] || '');
    const soc = Object.entries(societes).find(([, s]) => s.comptes.test(o.compte || ''));
    // 1. compte d'une société : facture de la société, ou débit qui n'en a pas besoin
    if (soc) {
      const [nom, s] = soc;
      const sf = SANS_FACTURE_SOC.find(([re]) => re.test(lib));
      if (dec) { lignes.push({ ...base, societe: nom, paye: 'société', statut: 'décidé', raison: dec }); continue; }
      if (sf) { lignes.push({ ...base, societe: nom, paye: 'société', statut: 'sans facture', raison: sf[1] }); continue; }
      const t = chercherJustif(o, s.justifs, pris, f);
      if (t) { pris.add(t.justif); lignes.push({ ...base, societe: nom, paye: 'société', ...selon(t) }); continue; }
      lignes.push({ ...base, societe: nom, paye: 'société', statut: 'à justifier' });
      continue;
    }
    // 2. compte perso ou des biens : déjà une dépense LMNP justifiée → pas pour les sociétés
    const l = parCle.get(cle);
    if (l && l.statut === 'justifié') continue;
    // décision de Franck : « fci », « chelsy », « fci: objet » ; « perso » ou « lmnp … » = hors des sociétés
    // sans décision : destination par défaut (06/12, décision de Franck : course Bolt ou Uber = « fci: … ») ; sa décision gagne toujours
    const pd = dec ? null : destinationParDefaut(o.libelle, o.compte, o.date);
    const choix = dec || (pd && pd.destination) || '';
    const decSoc = /^(fci|chelsy)\b/i.exec(choix);
    if (choix && !decSoc) continue;
    if (decSoc) {
      const nom = decSoc[1].toLowerCase() === 'fci' ? 'FCI' : 'Chelsy';
      const t = chercherJustif(o, societes[nom].justifs, pris, f);
      if (t) pris.add(t.justif);
      const objet = (choix.split(':')[1] || '').trim() || base.objet;
      lignes.push({ ...base, objet, societe: nom, paye: 'perso', ...selon(t), raison: dec ? 'décidé par toi' : pd.raison, ...(dec ? {} : { parDefaut: true }) });
      continue;
    }
    // facture rangée chez une société, même montant, date proche : c'est une dépense de cette société payée de ta poche
    let trouve = null;
    for (const [nom, s] of Object.entries(societes)) {
      // V5 : au centime ; V5 fin (07/12) : tiers exigé pour « justifié » (le nom du papier cite le marchand du relevé) ; sans le tiers
      // (ticket de restaurant nommé d'après l'invité) : question « c'est cette facture ? », jamais justifié d'office
      const xs = s.justifs.filter((x) => !pris.has(x) && montantsNom(x).some((m) => centimes(m) === centimes(o.montant)) && proche(x, o, 10));
      const j = xs.find((x) => tiersConcorde(tiersDuNom(x), o.libelle)) || xs[0];
      if (j) { trouve = { nom, j, tiers: tiersConcorde(tiersDuNom(j), o.libelle) }; break; }
    }
    if (trouve && trouve.tiers) { pris.add(trouve.j); lignes.push({ ...base, societe: trouve.nom, paye: 'perso', statut: 'justifié', justif: trouve.j, raison: 'facture rangée chez ' + trouve.nom }); continue; }
    if (trouve) { pris.add(trouve.j); lignes.push({ ...base, societe: trouve.nom + ' ?', paye: 'perso', statut: 'à classer', candidat: trouve.j, question: `facture du même montant rangée chez ${trouve.nom} (${String(trouve.j).split('/').pop()}), sans le nom du marchand du relevé : c'est elle, pour ${trouve.nom} ?` }); continue; }
    // ressemble à une dépense de FCI : question (jamais rangée d'office), avec la facture si elle existe déjà
    // mois déjà faits à la main dans le tableur : pas de question (ce qui y manque a déjà été trié par Franck)
    const manuel = NDF_MANUELLES.FCI && o.date.slice(0, 7) <= NDF_MANUELLES.FCI;
    if (f && !PERSO_SUR.test(lib) && !manuel) {
      const t = chercherJustif(o, societes.FCI.justifs, pris, f);
      if (t) pris.add(t.justif);
      lignes.push({ ...base, societe: 'FCI ?', paye: 'perso', statut: 'à classer', justif: t ? t.justif : undefined, question: `${f[2]} ${euros(o.montant)} € le ${o.date.split('-').reverse().join('/')} : c'est pour FCI ?` });
    }
  }
  return lignes;
}

// 06/12 : dépenses PayPal perso (lignes de api/_paypal.js › jugerPaypal) décidées « fci: … » ou « chelsy: … » par Franck, ou course
// Bolt/Uber proposée FCI par défaut : dépense de la société payée de ta poche → note de frais du mois, une seule fois. Jamais deux
// fois : prélèvement PayPal de la banque rapproché (via) ou débit « PayPal » du même montant (0 à 7 jours après) déjà dans la note ;
// la question « c'est pour FCI ? » de ce prélèvement disparaît. « perso », « lmnp … » : rien. Mois faits à la main : rien.
// suivants : débits FCI ou Chelsy de janvier N+1 (relevé de janvier suivant) : une dépense PayPal de fin décembre réglée
// en janvier y est cherchée aussi (comptée en N+1, jamais deux fois) ; ils ne sont jamais ajoutés ici.
export function ajouterPaypal(lignes, paypal, justifsSocietes = {}, { suivants = [] } = {}) {
  const deja = new Map(lignes.map((l) => [l.cle, l]));
  const pris = new Set(lignes.filter((l) => l.justif).flatMap((l) => String(l.justif).split(' + ')));
  const questions = new Set(), ajout = [];
  // prélèvements déjà rapprochés (via) d'une dépense PayPal : jamais pris pour une autre dépense du même montant
  const servis = new Set((paypal || []).map((x) => x && x.via && deja.get(x.via)).filter(Boolean));
  const candidats = [...lignes, ...suivants];
  for (const x of paypal || []) {
    if (!x || typeof x.montant !== 'number' || !/^20\d\d-\d\d-\d\d$/.test(String(x.date || '')) || deja.has(x.cle)) continue;
    // course par défaut : destination proposée (statut « décidé », raison qui dit le défaut) ; sinon décision de Franck
    const dec = x.statut === 'décidé' && !x.parDefaut ? String(x.raison || '') : '';
    const choix = dec || (x.statut === 'décidé' && x.parDefaut && /^(fci|chelsy) par défaut/i.test(String(x.raison || '')) ? String(x.destination || '') : '');
    const soc = /^(fci|chelsy)\b/i.exec(choix);
    if (!soc) continue;
    const nom = soc[1].toLowerCase() === 'fci' ? 'FCI' : 'Chelsy';
    if (NDF_MANUELLES[nom] && x.date.slice(0, 7) <= NDF_MANUELLES[nom]) continue;
    const v = x.via && deja.get(x.via);
    if (v && v.societe === nom) continue;
    const banque = candidats.find((l) => l.societe === nom && !servis.has(l) && /paypal/i.test(String(l.libelle || '')) && centimes(l.montant) === centimes(x.montant) && jour(l.date) - jour(x.date) >= 0 && jour(l.date) - jour(x.date) <= 7);
    if (banque) { servis.add(banque); continue; }
    if (v && v.statut === 'à classer') questions.add(v.cle);
    const f = FOURNISSEURS_FCI.find(([re]) => re.test(norm(x.nom)));
    const t = chercherJustif({ date: x.date, montant: x.montant, libelle: x.nom }, justifsSocietes[nom] || [], pris, f); // V5 fin : le tiers est le nom PayPal
    if (t) pris.add(t.justif);
    ajout.push({ cle: x.cle, compte: 'PayPal', date: x.date, montant: x.montant, libelle: x.nom, fournisseur: f ? f[2] : null, objet: (choix.split(':')[1] || '').trim() || (f ? f[3] : ''),
      societe: nom, paye: 'perso', ...selon(t),
      raison: dec ? 'décidé par toi' : x.raison || choix, ...(dec ? {} : { parDefaut: true }), ...(x.via ? { via: x.via } : {}) });
  }
  return [...lignes.filter((l) => !questions.has(l.cle)), ...ajout].sort((a, b) => a.date.localeCompare(b.date));
}

// Note de frais d'un mois pour une société : les dépenses payées de ta poche, avec l'état de chaque justificatif
export function noteDeFrais(lignes, societe, mois) {
  const du = lignes.filter((l) => l.date.startsWith(mois));
  const items = du.filter((l) => l.societe === societe && l.paye === 'perso')
    .map((l) => ({ date: l.date, fournisseur: l.fournisseur || l.libelle.slice(0, 40), objet: l.objet || '', paye: l.compte, montant: l.montant, justificatif: statutJuge(l) === 'justifié' ? 'OK' : 'MANQUANT', lien: l.justif || null }));
  const questions = du.filter((l) => l.statut === 'à classer' && String(l.societe).startsWith(societe)).length;
  const manquants = items.filter((x) => x.justificatif !== 'OK').length;
  const total = Math.round(items.reduce((s, x) => s + x.montant, 0) * 100) / 100;
  const dejaFaite = NDF_MANUELLES[societe] && mois <= NDF_MANUELLES[societe];
  const numero = `NDF ${societe} ${mois}`;
  // 26/11 : remboursement reconnu sur le compte de la société : virement à Franck après la fin du mois,
  // du montant exact de la note, ou dont le libellé cite la note (« NDF FCI 2026-11 »)
  const cite = new RegExp(`ndf.{0,12}${mois.slice(0, 4)}.?${mois.slice(5, 7)}|ndf.{0,12}${mois.slice(5, 7)}.?${mois.slice(0, 4)}`, 'i');
  const vir = total > 0 && lignes.find((l) => l.societe === societe && l.paye === 'société' && /virement à Franck/.test(l.raison || '') && l.date > `${mois}-31`
    && (centimes(l.montant) === centimes(total) || cite.test(norm(l.libelle))));
  const rembourse = vir ? { date: vir.date, montant: vir.montant, ecart: Math.round((vir.montant - total) * 100) / 100 } : null;
  const etat = dejaFaite ? 'faite à la main (tableur)' : !items.length && !questions ? 'rien'
    : rembourse && !rembourse.ecart ? 'remboursée' : rembourse ? 'remboursée avec un écart' : manquants || questions ? 'en attente' : 'définitive';
  return { numero, societe, mois, items, total, manquants, questions, rembourse, etat };
}

// Écarts à montrer à Franck, une carte à la fois : dépense sans facture, question de classement
export function ecarts(lignes) {
  return lignes.filter((l) => l.statut === 'à justifier' || l.statut === 'à classer')
    .map((l) => ({ cle: l.cle, date: l.date, montant: l.montant, compte: l.compte, libelle: l.libelle, societe: l.societe,
      type: l.statut === 'à classer' ? 'classer' : 'facture',
      question: l.question || `${l.fournisseur || l.libelle.slice(0, 40)} ${euros(l.montant)} € le ${l.date.split('-').reverse().join('/')} (${l.compte}) : il manque la facture.` }));
}

export { euros, cleDe };
