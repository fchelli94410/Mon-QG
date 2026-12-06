// Factures électroniques reçues (06/12/2026, exigence COL10 du cahier des charges compta).
// Depuis le 1/09/2026, les factures arrivent aussi en format électronique : PDF Factur-X (un PDF lisible avec le XML CII
// rangé dedans), XML UBL ou XML CII seuls. Ici, on LIT seulement le fichier reçu (pièce jointe d'un mail ou fichier
// OneDrive) : fournisseur, numéro, date, HT, TVA, TTC et SIREN sont pris dans le XML, jamais devinés.
// Le fichier d'origine n'est jamais modifié : on travaille sur une copie en mémoire, il est rangé tel quel.
// Pas de connexion à une plateforme agréée, pas d'EDI ni d'abonnement : lecture des fichiers reçus seulement.
// Règle pure, sans réseau (tests/factures-electroniques.test.js).
import zlib from 'node:zlib';

// ---------- Petit lecteur XML (sans dépendance) ----------
// Rend l'arbre { nom, attrs, enfants, texte } ; les préfixes d'espace de noms sont retirés (« ram:ID » → « ID »).
// Aucune entité externe n'est suivie (DOCTYPE retiré) : un XML piégé ne peut rien charger.
const ENTITES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const entites = (s) => String(s).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => {
  if (e[0] !== '#') return ENTITES[e.toLowerCase()];
  return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
});
const local = (n) => n.replace(/^.*:/, '');

export function arbreXml(xml) {
  const s = String(xml || '')
    .replace(/^﻿/, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!DOCTYPE[^>]*>/gi, '');
  /** @type {{ nom: string, attrs: Record<string, string>, enfants: any[], texte: string }} */
  const racine = { nom: '#', attrs: {}, enfants: [], texte: '' };
  const pile = [racine];
  const morceaux = /<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m;
  while ((m = morceaux.exec(s))) {
    const haut = pile[pile.length - 1];
    if (m[1] != null) { haut.texte += m[1]; continue; }
    if (m[6] != null) { haut.texte += entites(m[6]); continue; }
    const nom = local(m[3]);
    if (m[2]) {
      if (pile.length < 2 || haut.nom !== nom) return null; // balise fermée sans avoir été ouverte : XML cassé
      pile.pop();
      continue;
    }
    /** @type {Record<string, string>} */
    const attrs = {};
    for (const a of m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[local(a[1])] = entites(a[2] ?? a[3]);
    const n = { nom, attrs, enfants: [], texte: '' };
    haut.enfants.push(n);
    if (!m[5]) pile.push(n);
  }
  return pile.length === 1 && racine.enfants.length === 1 ? racine.enfants[0] : null;
}

const enfant = (n, nom) => (n ? n.enfants.find((e) => e.nom === nom) : undefined);
const enfants = (n, nom) => (n ? n.enfants.filter((e) => e.nom === nom) : []);
const chemin = (n, ...noms) => noms.reduce((x, k) => enfant(x, k), n);
const val = (n) => (n ? n.texte.trim() : '');

// Montant XML (« 1234.50 ») → centimes entiers, ou null
const centimes = (n) => {
  const t = val(n);
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
};

// SIREN (9 chiffres, clé de Luhn) tiré d'un SIREN, d'un SIRET (14 chiffres) ou d'un n° de TVA français (FR + 2 + SIREN)
export function sirenDe(id) {
  const t = String(id || '').replace(/[\s.]/g, '').toUpperCase();
  const m = /^FR[0-9A-Z]{2}(\d{9})$/.exec(t) || /^(\d{9})(?:\d{5})?$/.exec(t);
  if (!m) return null;
  let somme = 0;
  [...m[1]].reverse().forEach((c, i) => {
    const d = Number(c) * (i % 2 ? 2 : 1);
    somme += d > 9 ? d - 9 : d;
  });
  return somme % 10 === 0 ? m[1] : null;
}

// ---------- Lecture d'une facture CII (Factur-X) ou UBL ----------
function lireCII(r) {
  const doc = enfant(r, 'ExchangedDocument');
  const tx = enfant(r, 'SupplyChainTradeTransaction');
  const vendeur = chemin(tx, 'ApplicableHeaderTradeAgreement', 'SellerTradeParty');
  const reglement = enfant(tx, 'ApplicableHeaderTradeSettlement');
  const devise = val(enfant(reglement, 'InvoiceCurrencyCode')) || 'EUR';
  const somme = enfant(reglement, 'SpecifiedTradeSettlementHeaderMonetarySummation');
  // la TVA peut être donnée deux fois (devise de la facture et devise de la TVA) : on prend celle de la facture
  const tvas = enfants(somme, 'TaxTotalAmount');
  const tva = tvas.find((t) => !t.attrs.currencyID || t.attrs.currencyID === devise) || tvas[0];
  const ids = [
    chemin(vendeur, 'SpecifiedLegalOrganization', 'ID'),
    ...enfants(vendeur, 'SpecifiedTaxRegistration').map((x) => enfant(x, 'ID'))
  ];
  const d = /^(\d{4})(\d{2})(\d{2})$/.exec(val(chemin(doc, 'IssueDateTime', 'DateTimeString')));
  return {
    numero: val(enfant(doc, 'ID')),
    date: d ? `${d[1]}-${d[2]}-${d[3]}` : '',
    avoir: val(enfant(doc, 'TypeCode')) === '381',
    fournisseur: val(enfant(vendeur, 'Name')),
    siren: ids.map((x) => sirenDe(val(x))).find(Boolean) || null,
    devise,
    ht: centimes(enfant(somme, 'TaxBasisTotalAmount')),
    tva: centimes(tva),
    ttc: centimes(enfant(somme, 'GrandTotalAmount'))
  };
}

function lireUBL(r) {
  const devise = val(enfant(r, 'DocumentCurrencyCode')) || 'EUR';
  const partie = chemin(r, 'AccountingSupplierParty', 'Party');
  const legal = enfant(partie, 'PartyLegalEntity');
  const total = enfant(r, 'LegalMonetaryTotal');
  const tvas = enfants(r, 'TaxTotal').map((t) => enfant(t, 'TaxAmount')).filter(Boolean);
  const tva = tvas.find((t) => !t.attrs.currencyID || t.attrs.currencyID === devise) || tvas[0];
  const ids = [
    enfant(legal, 'CompanyID'),
    enfant(partie, 'EndpointID'),
    ...enfants(partie, 'PartyIdentification').map((x) => enfant(x, 'ID')),
    ...enfants(partie, 'PartyTaxScheme').map((x) => enfant(x, 'CompanyID'))
  ];
  const date = val(enfant(r, 'IssueDate'));
  return {
    numero: val(enfant(r, 'ID')),
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '',
    avoir: r.nom === 'CreditNote' || val(enfant(r, 'InvoiceTypeCode')) === '381',
    fournisseur: val(enfant(legal, 'RegistrationName')) || val(chemin(partie, 'PartyName', 'Name')),
    siren: ids.map((x) => sirenDe(val(x))).find(Boolean) || null,
    devise,
    ht: centimes(enfant(total, 'TaxExclusiveAmount')),
    tva: centimes(tva),
    ttc: centimes(enfant(total, 'TaxInclusiveAmount'))
  };
}

// Format d'un XML : 'CII', 'UBL' ou null (autre XML)
export function formatXml(racine) {
  if (!racine) return null;
  if (racine.nom === 'CrossIndustryInvoice') return 'CII';
  if (racine.nom === 'Invoice' || racine.nom === 'CreditNote') return 'UBL';
  return null;
}

// XML → { facture } ou { erreur }. Une facture sans numéro, date, fournisseur ou TTC n'est jamais gardée à moitié.
export function lireFactureXml(xml) {
  const racine = arbreXml(xml);
  const format = formatXml(racine);
  if (!format) return { erreur: racine ? 'XML qui n’est pas une facture UBL ou CII' : 'XML illisible' };
  const f = format === 'CII' ? lireCII(racine) : lireUBL(racine);
  const manque = ['numero', 'date', 'fournisseur', 'ttc'].filter((k) => f[k] == null || f[k] === '');
  if (manque.length) return { erreur: `facture ${format} incomplète (manque : ${manque.join(', ')})` };
  const facture = /** @type {any} */ ({ format, ...f });
  // HT + TVA doit tomber juste au centime sur le TTC : sinon l'écart est dit, jamais corrigé en silence
  const ttc = Number(f.ttc);
  if (f.ht != null && f.tva != null && f.ht + f.tva !== ttc) facture.ecart = ttc - f.ht - f.tva;
  return { facture };
}

// ---------- XML rangé dans un PDF Factur-X ----------
// Cherche les fichiers joints du PDF (objets « /Type /EmbeddedFile ») et rend leur contenu (décompressé si FlateDecode).
// Le Buffer reçu n'est pas modifié.
export function xmlsDuPdf(buf) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf || []);
  const s = b.toString('latin1');
  if (!s.startsWith('%PDF')) return [];
  const sortie = [];
  const reperes = /\/Type\s*\/EmbeddedFile(?![A-Za-z])/g;
  let m;
  while ((m = reperes.exec(s))) {
    const debut = s.lastIndexOf(' obj', m.index);
    const flux = s.indexOf('stream', m.index);
    if (debut < 0 || flux < 0) continue;
    const dico = s.slice(debut, flux);
    let i = flux + 6;
    if (s[i] === '\r') i++;
    if (s[i] === '\n') i++;
    const lg = /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(dico);
    let fin = lg ? i + Number(lg[1]) : -1;
    if (fin < 0 || !/^\s*endstream/.test(s.slice(fin, fin + 20))) fin = s.indexOf('endstream', i);
    if (fin < 0) continue;
    let donnees = b.subarray(i, fin);
    if (/\/FlateDecode/.test(dico)) {
      try { donnees = zlib.inflateSync(donnees); } catch { continue; }
    } else if (/\/Filter/.test(dico)) continue; // autre compression : non lue (dit par l'appelant : pas de XML trouvé)
    sortie.push(donnees.toString('utf8'));
  }
  return sortie;
}

export const estXml = (type, nom) => (/xml/i.test(String(type || '')) && !/svg/i.test(String(type))) || /\.xml$/i.test(String(nom || ''));

// Fichier reçu → null (pas une facture électronique), { facture } ou { erreur }.
/** @param {{ type?: string, buf: Buffer, nom?: string }} o */
export function lireFactureElectronique({ type, buf, nom }) {
  if (estXml(type, nom)) return lireFactureXml(Buffer.from(buf).toString('utf8'));
  if (!/pdf/i.test(String(type || '')) && !/\.pdf$/i.test(String(nom || ''))) return null;
  for (const xml of xmlsDuPdf(buf)) {
    const r = lireFactureXml(xml);
    if (r.facture) return { facture: { ...r.facture, format: 'Factur-X' } };
  }
  return null;
}

const euros = (c) => (c == null ? '?' : (c / 100).toFixed(2).replace('.', ',') + ' €');

// Texte lisible d'une facture (donné à l'IA qui choisit la case, et à Claude qui lit la pièce)
export function texteFacture(f) {
  return [
    `${f.avoir ? 'Avoir' : 'Facture'} électronique ${f.format} n° ${f.numero} du ${f.date.split('-').reverse().join('/')}`,
    `Fournisseur : ${f.fournisseur}${f.siren ? ` (SIREN ${f.siren})` : ''}`,
    `Total HT : ${euros(f.ht)}`,
    `TVA : ${euros(f.tva)}`,
    `Total TTC : ${euros(f.ttc)}${f.devise && f.devise !== 'EUR' ? ' (' + f.devise + ')' : ''}`,
    ...(f.ecart ? [`Attention : HT + TVA ne tombe pas sur le TTC (écart ${euros(f.ecart)})`] : [])
  ].join('\n');
}

// Champs de lecture (même forme que champs() de _pj.js) pour nommer et ranger la pièce comme les autres
export function champsFacture(f) {
  return {
    type: 'facture',
    emetteur: f.fournisseur,
    date: f.date,
    montant: euros(f.ttc),
    bien_ou_sujet: '',
    texte: texteFacture(f),
    facture: f
  };
}
