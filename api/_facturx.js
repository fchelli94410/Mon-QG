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
// 06/12 (relecture M1) : un caractère hors Unicode (« &#x110000; ») rend le XML illisible, jamais un plantage
const entites = (s) => String(s).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => {
  if (e[0] !== '#') return ENTITES[e.toLowerCase()];
  const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  if (!(code > 0 && code <= 0x10FFFF)) throw new Error('entité hors Unicode');
  return String.fromCodePoint(code);
});
const local = (n) => n.replace(/^.*:/, '');

export function arbreXml(xml) {
  try { return arbre(xml); } catch { return null; }
}
function arbre(xml) {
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
    const attrs = {}, bruts = {};
    for (const a of m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[local(a[1])] = bruts[a[1]] = entites(a[2] ?? a[3]);
    // espace de noms de la balise (préfixe déclaré ici ou plus haut)
    const prefixe = m[3].includes(':') ? m[3].split(':')[0] : '';
    const decl = (x) => x.bruts && x.bruts[prefixe ? 'xmlns:' + prefixe : 'xmlns'];
    const ns = decl({ bruts }) ?? [...pile].reverse().map(decl).find((x) => x != null) ?? '';
    const n = { nom, ns, attrs, bruts, enfants: [], texte: '' };
    haut.enfants.push(n);
    if (!m[5]) pile.push(n);
  }
  return pile.length === 1 && racine.enfants.length === 1 ? racine.enfants[0] : null;
}

const enfant = (n, nom) => (n ? n.enfants.find((e) => e.nom === nom) : undefined);
const enfants = (n, nom) => (n ? n.enfants.filter((e) => e.nom === nom) : []);
const chemin = (n, ...noms) => noms.reduce((x, k) => enfant(x, k), n);
const val = (n) => (n ? n.texte.trim() : '');

// Montant XML (« 1234.50 ») → centimes entiers, ou null. Plus de 2 décimales : arrondi ET signalé (alertes).
const centimes = (n, alertes = [], quoi = 'montant') => {
  const t = val(n);
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  if (/\.\d{3,}$/.test(t) && !/\.\d\d0+$/.test(t)) alertes.push(`${quoi} à plus de 2 décimales (${t})`);
  return Math.round(Number(t) * 100);
};
// Date réelle (« 20261345 » ou « 2026-02-30 » refusées)
const dateReelle = (a, m, j) => {
  const d = new Date(Date.UTC(Number(a), Number(m) - 1, Number(j)));
  return d.getUTCFullYear() === Number(a) && d.getUTCMonth() === Number(m) - 1 && d.getUTCDate() === Number(j) ? `${a}-${m}-${j}` : '';
};
const luhn = (ch) => [...ch].reverse().reduce((s, c, i) => { const d = Number(c) * (i % 2 ? 2 : 1); return s + (d > 9 ? d - 9 : d); }, 0) % 10 === 0;

// SIREN (9 chiffres, clé de Luhn) tiré d'un SIREN, d'un SIRET (14 chiffres, Luhn sur les 14) ou d'un n° de TVA français
// (FR + clé + SIREN, clé = (12 + 3 × (SIREN mod 97)) mod 97). Toute clé fausse : null.
export function sirenDe(id) {
  const t = String(id || '').replace(/[\s.]/g, '').toUpperCase();
  const tva = /^FR([0-9A-Z]{2})(\d{9})$/.exec(t);
  if (tva) return luhn(tva[2]) && Number(tva[1]) === (12 + 3 * (Number(tva[2]) % 97)) % 97 && /^\d\d$/.test(tva[1]) ? tva[2] : null;
  // SIRET de La Poste (SIREN 356000000) : la somme des 14 chiffres est un multiple de 5 (pas la clé de Luhn)
  const laPoste = (x) => x.startsWith('356000000') && [...x].reduce((a, c) => a + Number(c), 0) % 5 === 0;
  if (/^\d{14}$/.test(t)) return (luhn(t) || laPoste(t)) && luhn(t.slice(0, 9)) ? t.slice(0, 9) : null;
  return /^\d{9}$/.test(t) && luhn(t) ? t : null;
}

// ---------- Lecture d'une facture CII (Factur-X) ou UBL ----------
function lireCII(r) {
  const doc = enfant(r, 'ExchangedDocument');
  const tx = enfant(r, 'SupplyChainTradeTransaction');
  const vendeur = chemin(tx, 'ApplicableHeaderTradeAgreement', 'SellerTradeParty');
  const reglement = enfant(tx, 'ApplicableHeaderTradeSettlement');
  const devise = val(enfant(reglement, 'InvoiceCurrencyCode')).toUpperCase() || 'EUR'; // « eur » = EUR
  const somme = enfant(reglement, 'SpecifiedTradeSettlementHeaderMonetarySummation');
  // la TVA peut être donnée deux fois (devise de la facture et devise de la TVA) : on prend celle de la facture
  const tvas = enfants(somme, 'TaxTotalAmount');
  const tva = tvas.find((t) => !t.attrs.currencyID || String(t.attrs.currencyID).toUpperCase() === devise) || tvas[0];
  const ids = [
    chemin(vendeur, 'SpecifiedLegalOrganization', 'ID'),
    ...enfants(vendeur, 'SpecifiedTaxRegistration').map((x) => enfant(x, 'ID'))
  ];
  const d = /^(\d{4})(\d{2})(\d{2})$/.exec(val(chemin(doc, 'IssueDateTime', 'DateTimeString')));
  const alertes = [];
  return {
    numero: val(enfant(doc, 'ID')),
    date: d ? dateReelle(d[1], d[2], d[3]) : '',
    avoir: val(enfant(doc, 'TypeCode')) === '381',
    fournisseur: val(enfant(vendeur, 'Name')),
    siren: ids.map((x) => sirenDe(val(x))).find(Boolean) || null,
    devise,
    ht: centimes(enfant(somme, 'TaxBasisTotalAmount'), alertes, 'HT'),
    tva: centimes(tva, alertes, 'TVA'),
    ttc: centimes(enfant(somme, 'GrandTotalAmount'), alertes, 'TTC'),
    alertes
  };
}

function lireUBL(r) {
  const devise = val(enfant(r, 'DocumentCurrencyCode')).toUpperCase() || 'EUR';
  const partie = chemin(r, 'AccountingSupplierParty', 'Party');
  const legal = enfant(partie, 'PartyLegalEntity');
  const total = enfant(r, 'LegalMonetaryTotal');
  const tvas = enfants(r, 'TaxTotal').map((t) => enfant(t, 'TaxAmount')).filter(Boolean);
  const tva = tvas.find((t) => !t.attrs.currencyID || String(t.attrs.currencyID).toUpperCase() === devise) || tvas[0];
  const ids = [
    enfant(legal, 'CompanyID'),
    enfant(partie, 'EndpointID'),
    ...enfants(partie, 'PartyIdentification').map((x) => enfant(x, 'ID')),
    ...enfants(partie, 'PartyTaxScheme').map((x) => enfant(x, 'CompanyID'))
  ];
  // date UBL avec fuseau permise (« 2026-01-15Z », « 2026-01-15+01:00 ») : le jour écrit est gardé
  const date = /^(\d{4})-(\d{2})-(\d{2})(?:Z|[+-]\d{2}:\d{2})?$/.exec(val(enfant(r, 'IssueDate')));
  const alertes = [];
  return {
    numero: val(enfant(r, 'ID')),
    date: date ? dateReelle(date[1], date[2], date[3]) : '',
    avoir: r.nom === 'CreditNote' || val(enfant(r, 'InvoiceTypeCode')) === '381',
    fournisseur: val(enfant(legal, 'RegistrationName')) || val(chemin(partie, 'PartyName', 'Name')),
    siren: ids.map((x) => sirenDe(val(x))).find(Boolean) || null,
    devise,
    ht: centimes(enfant(total, 'TaxExclusiveAmount'), alertes, 'HT'),
    tva: centimes(tva, alertes, 'TVA'),
    ttc: centimes(enfant(total, 'TaxInclusiveAmount'), alertes, 'TTC'),
    alertes
  };
}

// Format d'un XML : 'CII', 'UBL' ou null (autre XML)
// 06/12 (relecture M6) : le nom de la racine ne suffit pas, son espace de noms doit être celui de la norme
export const NS = {
  CII: 'urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100',
  Invoice: 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2',
  CreditNote: 'urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2'
};
export function formatXml(racine) {
  if (!racine) return null;
  if (racine.nom === 'CrossIndustryInvoice' && racine.ns === NS.CII) return 'CII';
  if ((racine.nom === 'Invoice' || racine.nom === 'CreditNote') && racine.ns === NS[racine.nom]) return 'UBL';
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
  const { alertes, ...reste } = f;
  const facture = /** @type {any} */ ({ format, ...reste });
  // HT + TVA doit tomber juste au centime sur le TTC : sinon l'écart est dit, jamais corrigé en silence
  const ttc = Number(f.ttc);
  if (f.ht != null && f.tva != null && f.ht + f.tva !== ttc) facture.ecart = ttc - f.ht - f.tva;
  // 06/12 (relecture M5) : TTC négatif = avoir aussi ; devise autre que l'euro et montant à plus de 2 décimales : signalés
  if (ttc < 0) facture.avoir = true;
  if (facture.devise !== 'EUR') alertes.push(`devise ${facture.devise} : montant en euros à vérifier`);
  if (alertes.length) facture.alertes = alertes;
  return { facture };
}

// ---------- XML rangé dans un PDF Factur-X ----------
// Cherche les fichiers joints du PDF (objets « /Type /EmbeddedFile ») et rend leur contenu (décompressé si FlateDecode).
// Le Buffer reçu n'est pas modifié.
export const XML_MAX = 5e6, TOTAL_MAX = 1e7; // 06/12 (2e relecture) : 10 Mo décompressés au plus pour tout le PDF
export function xmlsDuPdf(buf) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf || []);
  const s = b.toString('latin1');
  if (!s.startsWith('%PDF')) return [];
  const sortie = [];
  let reste = TOTAL_MAX;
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
      // 06/12 (relecture G2) : jamais plus de 5 Mo décompressés (bombe de décompression : XML ignoré)
      if (reste <= 0) break;
      try { donnees = zlib.inflateSync(donnees, { maxOutputLength: Math.min(XML_MAX, reste) }); } catch (e) {
        // trop gros : le travail de décompression déjà fait compte dans le plafond du PDF ; flux abîmé : ignoré
        if (e && /** @type {any} */ (e).code === 'ERR_BUFFER_TOO_LARGE') reste -= Math.min(XML_MAX, reste);
        continue;
      }
      reste -= donnees.length;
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
    ...(f.ecart ? [`Attention : HT + TVA ne tombe pas sur le TTC (écart ${euros(f.ecart)})`] : []),
    ...(f.alertes || []).map((a) => `Attention : ${a}`)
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
