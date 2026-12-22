// Écran « Papiers à valider » (feuille de route, action 14) : questions, réponses gardées, image. Tout est inventé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { avecReponse, cleReponse, CLE_REPONSES, enDoute, numeroSur, questionsDe, valeurOk, zoneDuPapier } from '../compta/preuves/a-valider.js';
import { imageDePage, imageDuPapier, listePapiers, compterPapiers, opPapiers, repondrePapier } from '../api/_compta_a_valider.js';
import { piecesDeLAnnee, recalculerLiens } from '../api/_compta_base.js';
import { CLE_PLACE, CLE_SCAN, rejugerScans, repondreScans } from '../api/_compta_scans.js';
import { extraits, sha256 } from '../compta/preuves/cache-robot.js';
import { placesDesLignes, VERSION_SCANS } from '../compta/preuves/scans.mjs';
import { OCR_DPI, OCR_PAGES_MAX } from '../compta/preuves/lecture.mjs';
import { depotMemoire } from '../api/_pieces.js';

const S1 = '1'.repeat(64), S2 = '2'.repeat(64), V = 'a'.repeat(16), LE = '2025-12-20T10:00:00.000Z';
const piece = (/** @type {any} */ x = {}) => ({ rang: 1, type: 'ticket', vendeur: 'Magasin Essai', date: '2025-04-03', montant: 1200, page: 1, montant_verifie: false, montant_ocr: false, ...x });
const scan = (/** @type {string} */ p1, /** @type {string} */ p2) => ({ v: V, pages1: [p1], pages2: [p2] });
const D = 'le 03/04/2025 10:22', ID = { empreinte_fichier: S1 };
const q = (/** @type {any} */ p, /** @type {any} */ s, /** @type {any} */ pl = null) => questionsDe({ ...ID, ...p }, s, pl).questions.map((x) => [x.champ, ...x.choix.map((c) => c.valeur)]);

test('questions : seul ce qu’aucun lecteur ne retrouve est demandé ; valeur notée d’abord, trois choix au plus', () => {
  assert.deepEqual(q(piece(), scan(`TOTAL 17,00\n${D}`, `TOTAL 17,00\n${D}`)), [['montant', 1200, 1700]], 'date retrouvée : pas redemandée');
  assert.deepEqual(q(piece(), scan('TOTAL 12,00', 'rien')), [['date', '2025-04-03']], 'total retrouvé');
  assert.deepEqual(q(piece(), scan('TOTAL 12,00', D)), [['montant', 1200]], 'chacun par un lecteur différent : le total est demandé');
  assert.deepEqual(q(piece(), scan('TOTAL 13,00\nCB 14,00\nTOTAL TTC 15,00', D))[0], ['montant', 1200, 1300, 1400]);
  assert.deepEqual(q(piece({ montant: null, date: null }), scan('TOTAL 13,00', 'TOTAL 14,00\nCB 13,00')), [['montant', 1300, 1400], ['date']], 'lue par deux lecteurs d’abord');
  assert.deepEqual(q(piece({ montant: -1200 }), null), [['montant', 1200], ['date', '2025-04-03']], 'papier pas lu par le robot : les deux, en valeur positive');
  assert.deepEqual(q(piece(), scan('', `TOTAL 12,00\n${D}\fTOTAL 9,00\nle 04/04/2025 11:00`)).map((x) => x[0]), ['montant'], 'deux tickets côte à côte, tout est dans une seule moitié : date retrouvée');
  assert.deepEqual(q(piece(), scan('', `TOTAL 12,00\n${D}\fTOTAL 12,00\nle 04/04/2025 11:00`)).map((x) => x[0]), ['montant'], 'deux tickets au même total : la date départage');
  assert.deepEqual(q(piece(), scan('', `TOTAL 12,00\n${D}\fTOTAL 12,00\n${D}`)).map((x) => x[0]), ['montant', 'date'], 'même total et même jour : moitié inconnue, rien n’est tenu pour lu');
  assert.deepEqual(q(piece(), scan('', `TOTAL 12,00\n${D}\nTOTAL 9,00\nle 04/04/2025 11:00`)).map((x) => x[0]), ['montant', 'date'], 'deux tickets l’un sous l’autre');
  assert.deepEqual(q(piece({ page: null }), { v: V, pages1: ['', ''], pages2: ['TOTAL 12,00', D] }), [['montant', 1200], ['date', '2025-04-03']], 'page inconnue dans un lot');
});

test('cadre : la ligne de total avant une autre ligne au même montant ; rotation de la page gardée', () => {
  const pl = { pages: [{ page: 1, deg: 90, ratio: 0.5, lignes: [['vis 12,00', 0.1, 0.1, 0.5, 0.12, 0], ['TOTAL 12,00', 0.1, 0.6, 0.5, 0.62, 0], ['Date 03/04/2025', 0.1, 0.8, 0.5, 0.82, 0]] }] };
  const r = questionsDe({ ...ID, ...piece() }, scan('rien', 'TOTAL 17,00'), pl);
  assert.deepEqual([r.deg, r.ratio], [90, 0.5]);
  assert.deepEqual(r.questions[0].choix, [{ valeur: 1200, cadre: [0.1, 0.6, 0.5, 0.62], intitule: 'TOTAL' }, { valeur: 1700, cadre: null, intitule: '' }]);
  assert.deepEqual(r.questions[1].choix[0].cadre, [0.1, 0.8, 0.5, 0.82]);
});

test('deux tickets côte à côte (22/12/2026, 14 papiers sans dire lequel) : la moitié du papier par deux de ses trois marques ; jamais devinée', () => {
  const g = `MAGASIN\n777001-5550123\nTOTAL 12,00\n${D}`, d = 'MAGASIN\n777001-5550456\nTOTAL 9,00\nle 04/04/2025 11:00', z = (/** @type {any} */ x, a = g, b = d) => zoneDuPapier(piece(x), [a, b]);
  assert.deepEqual([z({}), z({ montant: 900, date: '2025-04-04' }), z({ montant: 900, date: null, numero: '777001-5550456' }), z({ montant: null, date: '2025-04-04', numero: '5550456' })], [0, 1, 1, 1]);
  const c = (/** @type {string} */ n, /** @type {string} */ t) => `MAGASIN\n777001-${n}\nTOTAL ${t}\n${D}`, flou = 'MAGA5IN\n77?001 tick 4S21\nTOTAL 12,OO\nle 03/0?/2025';
  assert.equal(z({ numero: '777001-4521' }, flou, c('4600', '9,00')), null, 'numéro de ticket court mal lu, même magasin et même jour à côté : jamais l’autre');
  assert.equal(z({ numero: '777001-4521', date: null }, flou, c('4600', '12,00')), null, 'même magasin, même prix : une seule marque');
  assert.equal(z({ numero: '777001-460' }, flou, c('4600', '9,00')), null, 'début d’un numéro plus long : pas ce numéro');
  assert.equal(z({ montant: null, date: null, numero: '777001-5550456' }), null, 'numéro seul : une seule marque');
  assert.equal(z({ montant: 900, date: null }), null, 'total seul : peut être celui de l’autre ticket');
  assert.equal(z({ numero: '777001-5550123' }, 'MAGA5IN\n77?001 tick 55?0123\nTOTAL 12,OO\nle 03/0?/2025'), null, 'bon ticket mal lu, même magasin à côté : jamais l’autre');
  assert.equal(z({}, 'illisible', `CB 12,00\nTOTAL 9,00\nle 04/04/2025 11:00`), null, 'même total payé sur l’autre ticket');
  assert.equal(z({ montant: 5000, date: '2025-04-03' }), null, 'la date seule ne suffit pas');
  assert.equal(z({ montant: 900, date: '2025-04-03' }), null, 'indices contraires');
  assert.equal(z({ numero: '5550456' }), null, 'numéro d’un côté, total de l’autre');
  assert.equal(z({ numero: '777001', montant: null, date: null }), null, 'numéro présent des deux côtés');
  assert.equal(zoneDuPapier(piece(), [g]), null, 'un seul ticket');
  // seules les lignes et les valeurs de cette moitié ; l'autre ticket n'est jamais proposé
  const pl = { pages: [{ page: 1, deg: 0, ratio: 0.7, lignes: [['TOTAL 12,00', 0.05, 0.5, 0.42, 0.52, 0], ['TOTAL 9,00', 0.56, 0.5, 0.9, 0.52, 1], ['CB 12,00', 0.55, 0.6, 0.9, 0.62, 1]] }] }; // inventé
  const r = questionsDe({ ...ID, ...piece({ montant: null, date: '2025-04-04', numero: '777001-5550456' }) }, scan('TOTAL 12,00', `${g}\f${d}`), pl);
  assert.deepEqual([r.tickets, r.cote, r.questions[0].choix], [2, [0.485, 1], [{ valeur: 900, cadre: [0.56, 0.5, 0.9, 0.52], intitule: 'TOTAL' }]]);
  assert.equal(r.questions.length, 1, 'date lue dans sa moitié : pas redemandée');
  const num = (/** @type {any} */ n, /** @type {any} */ s = scan('Facture N° 555-044444-2025', '')) => numeroSur(piece({ numero: n }), s);
  assert.deepEqual([num('555-044444-2025'), num('555-066666-2025'), num('555-9999'), num('AB-12'), num('AB-12 (1 chiffre masqué)', scan('', 'ref ab 12')), num('555-066666', null)], ['555-044444-2025', null, null, null, 'AB-12', '555-066666'], 'numéro noté d’un autre papier : jamais montré');
  const inconnu = questionsDe({ ...ID, ...piece({ montant: 5000 }) }, scan('', `${g}\f${d}`), pl);
  assert.deepEqual([inconnu.tickets, inconnu.cote], [2, null]);
});

test('réponse posée sur la pièce : complète seulement, signe gardé, jamais montant_verifie, jamais une pièce déjà prouvée', () => {
  const p = { ...ID, ...piece() }, k = cleReponse(p);
  assert.deepEqual(avecReponse(p, { [k]: { champs: ['montant', 'date'], montant: 1700, le: LE } }), p, 'une réponse sur deux');
  assert.equal(avecReponse(p, { [k]: { champs: ['montant'], inconnu: true, le: LE } }), p);
  const v = avecReponse(p, { [k]: { champs: ['montant'], montant: 1700, le: LE } });
  assert.deepEqual([v.montant, v.date, v.montant_ocr, v.montant_verifie, v.ocr_par, v.note], [1700, '2025-04-03', true, false, 'utilisateur', { montant: 1200, date: '2025-04-03' }]);
  const a = { ...p, type: 'avoir', montant: -1200 };
  assert.equal(avecReponse(a, { [cleReponse(a)]: { champs: ['montant'], montant: 1700, le: LE } }).montant, -1700);
  const sur = { ...p, montant_verifie: true };
  assert.equal(avecReponse(sur, { [k]: { champs: ['montant'], montant: 1700, le: LE } }), sur);
  assert.deepEqual([enDoute(p), enDoute({ ...p, type: 'devis' }), enDoute({ ...p, montant_ocr: true }), enDoute(piece()), enDoute({ ...p, type: 'attestation', montant: null }), enDoute({ ...p, type: 'assurance', montant: null }), enDoute({ ...p, type: 'assurance' }), enDoute({ ...p, montant: null })], [true, false, false, false, false, false, true, true], 'lettre d’assurance sans montant : rien à demander ; ticket au montant pas lu : demandé');
  for (const [c, x] of /** @type {[any, any][]} */ ([['montant', 0], ['montant', 12.5], ['montant', '1200'], ['date', '2025-02-30'], ['date', '2026-01-02'], ['date', 'hier']])) assert.equal(valeurOk(c, x, '2026-01-01'), false, String(x));
  assert.ok(valeurOk('montant', 1, '2026-01-01') && valeurOk('date', '2026-01-01', '2026-01-01'));
});

const o = (/** @type {any} */ d) => ({ depot: d, porte: async () => ({ ok: true }), maintenant: () => LE, aujourdhui: '2025-12-20' });
const depot = () => {
  const d = depotMemoire([]);
  d.etat.set('base-pieces-index:lmnp:2025', { ids: ['F1', 'F2'], nb: { F1: 2, F2: 1 }, maj: LE });
  d.etat.set('base-pieces:lmnp:2025:F1', { fichier: 'F1', nom: 'ticket.pdf', dossier: null, empreinte: S1, pieces: [piece(), piece({ rang: 2, montant_verifie: true })] });
  d.etat.set('base-pieces:lmnp:2025:F2', { fichier: 'F2', nom: 'photo.jpg', dossier: null, empreinte: S2, pieces: [piece({ vendeur: null, montant: 500 })] });
  d.etat.set(CLE_SCAN + S1, scan(D, `TOTAL 17,00\n${D}`));
  d.etat.set('base-banque:2025', { maj: LE, lignes: [{ id: 'L1', compte: 'C', date: '2025-04-05', montant: -1700, libelle: 'CARTE MAGASIN ESSAI', classe: 'piece' }, { id: 'L2', compte: 'C', date: '2025-04-05', montant: -500, libelle: 'AUTRE' }] });
  return d;
};

test('parcours : liste, réponse, liens recalculés, annulation, « je ne sais pas » ; la fiche notée n’est jamais réécrite', async () => {
  const d = depot(), fiches = JSON.stringify([d.etat.get('base-pieces:lmnp:2025:F1'), d.etat.get('base-pieces:lmnp:2025:F2')]);
  const l = await listePapiers({ an: 2025 }, o(d));
  assert.equal(l.papiers.length, 2, 'la pièce déjà prouvée n’est pas une question');
  assert.deepEqual([l.papiers[0].nommees, l.papiers[1].nommees], [[0], []]);
  assert.deepEqual(l.banque[0], ['2025-04-05', -1700, 'CARTE MAGASIN ESSAI']);
  assert.deepEqual(await compterPapiers(2025, 'lmnp', d), { an: 2025, attente: 2, sans_reponse: 0, valides: 0 });
  assert.equal((await compterPapiers(2025, 'perso', d)).attente, 0);
  const lie = async () => { await recalculerLiens(d, 2025, LE).catch(() => null); return d.etat.get('base-liens:2025').liens.find((/** @type {any} */ x) => x.piece === 'F1#1'); };
  assert.equal((await lie()).ligne, null);
  const cle = l.papiers[0].cle;
  assert.deepEqual(await repondrePapier({ an: 2025, cle, champ: 'montant', valeur: 1700 }, o(d)), { ok: true, complete: true });
  const x = await lie();
  assert.deepEqual([x.ligne, x.regle], ['L1', 'unique+ocr'], 'la banque reste le juge');
  assert.equal((await listePapiers({ an: 2025 }, o(d))).papiers[0].reponse?.montant, 1700, 'jamais redemandée, mais on peut la rouvrir');
  assert.deepEqual(await compterPapiers(2025, null, d), { an: 2025, attente: 1, sans_reponse: 0, valides: 1 });
  assert.deepEqual(await repondrePapier({ an: 2025, cle, champ: 'montant', annuler: true }, o(d)), { ok: true, complete: false });
  assert.equal((await lie()).ligne, null);
  assert.equal((await piecesDeLAnnee(d, 2025))[0].montant, 1200);
  assert.equal((await repondrePapier({ an: 2025, cle, inconnu: true }, o(d))).ok, true);
  assert.deepEqual(await compterPapiers(2025, null, d), { an: 2025, attente: 1, sans_reponse: 1, valides: 0 });
  assert.equal((await lie()).ligne, null, 'hors des totaux');
  assert.equal(JSON.stringify([d.etat.get('base-pieces:lmnp:2025:F1'), d.etat.get('base-pieces:lmnp:2025:F2')]), fiches);
});

test('deux questions : la pièce ne compte qu’avec les deux ; annuler l’une garde l’autre ; réponses illisibles refusées', async () => {
  const d = depot(), cle = (await listePapiers({ an: 2025 }, o(d))).papiers[1].cle, r = (/** @type {any} */ b) => repondrePapier({ an: 2025, cle, ...b }, o(d));
  assert.equal((await r({ champ: 'montant', valeur: 500 })).complete, false);
  assert.equal((await r({ champ: 'date', valeur: '2025-04-02' })).complete, true);
  assert.equal((await r({ champ: 'date', annuler: true })).complete, false);
  assert.equal(d.etat.get(CLE_REPONSES + 2025).reponses[cle].montant, 500);
  await r({ champ: 'montant', annuler: true });
  assert.deepEqual(d.etat.get(CLE_REPONSES + 2025).reponses, {});
  for (const b of [{ champ: 'montant', valeur: 0 }, { champ: 'date', valeur: '2026-04-02' }, { champ: 'autre', valeur: 1 }, {}]) assert.equal((await r(b)).ok, false, JSON.stringify(b));
  assert.equal((await repondrePapier({ an: 2025, cle: 'x', inconnu: true }, o(d))).ok, false);
  assert.equal((await repondrePapier({ an: 'x', cle }, o(d))).ok, false);
  const bloque = { ...o(d), porte: async () => { throw new Error('sauvegarde trop vieille'); } };
  await assert.rejects(repondrePapier({ an: 2025, cle, inconnu: true }, bloque), /sauvegarde/);
  const muet = { ...d, etatEcrire: async () => {} };
  assert.match(String((await repondrePapier({ an: 2025, cle, inconnu: true }, o(muet))).erreur), /non relue/);
});

test('« pas de montant sur ce papier » : une seule réponse, papier fini, sans lien ni total ; remplacé par un montant, annulé, redonné', async () => {
  const d = depot(), cle = (await listePapiers({ an: 2025 }, o(d))).papiers[1].cle, r = (/** @type {any} */ b) => repondrePapier({ an: 2025, cle, ...b }, o(d)), gardees = () => d.etat.get(CLE_REPONSES + 2025).reponses;
  const lie = async () => { await recalculerLiens(d, 2025, LE); return d.etat.get('base-liens:2025').liens.find((/** @type {any} */ x) => x.piece === 'F2#1'); };
  assert.equal((await r({ champ: 'montant', sans_montant: true })).complete, true, 'la date n’est plus demandée');
  assert.deepEqual((await listePapiers({ an: 2025 }, o(d))).papiers[1].reponse, { sans_montant: true, complete: true });
  assert.deepEqual(await compterPapiers(2025, null, d), { an: 2025, attente: 1, sans_reponse: 0, valides: 1 });
  const p = (await piecesDeLAnnee(d, 2025)).find((x) => x.fichier === 'F2');
  assert.deepEqual([p.montant, p.montant_ocr === true, p.montant_verifie, p.note.montant], [null, false, false, 500]);
  assert.equal((await lie()).ligne, null);
  assert.equal((await r({ champ: 'montant', valeur: 500 })).complete, false);
  assert.deepEqual([gardees()[cle].montant, gardees()[cle].sans_montant], [500, undefined], 'un montant remplace « pas de montant »');
  await r({ champ: 'montant', sans_montant: true });
  assert.deepEqual([gardees()[cle].montant, gardees()[cle].sans_montant], [undefined, true]);
  await r({ champ: 'montant', annuler: true });
  assert.deepEqual(gardees(), {});
  // « je ne sais pas » gardé avec « pas de montant » : rendu entier par une annulation, sans le montant retiré (relecture 2g)
  await r({ champ: 'montant', valeur: 500, inconnu: true }); await r({ champ: 'montant', sans_montant: true, inconnu: true });
  assert.deepEqual([gardees()[cle].montant, gardees()[cle].sans_montant, gardees()[cle].inconnu], [undefined, true, true]);
  await r({ annuler: true }); assert.deepEqual([gardees()[cle].sans_montant, gardees()[cle].inconnu], [true, undefined], 'annuler « je ne sais pas » garde « pas de montant »');
  await r({ champ: 'montant', valeur: 500 });
  const muet = { ...d, etatEcrire: async (/** @type {any} */ c, /** @type {any} */ v) => { const x = structuredClone(v); delete x.reponses[cle].sans_montant; return d.etatEcrire(c, x); } };
  assert.match(String((await repondrePapier({ an: 2025, cle, champ: 'montant', sans_montant: true }, o(muet))).erreur), /non relue/);
  for (const b of [{ champ: 'date', sans_montant: true }, { sans_montant: true }, { champ: 'montant', sans_montant: 'oui' }]) assert.equal((await r(b)).ok, false, JSON.stringify(b));
});

test('lettre d’assurance sans montant : pas demandée, mais une réponse déjà donnée reste appliquée, comptée et rouvrable (relecture 2g)', async () => {
  const d = depot(); d.etat.get('base-pieces:lmnp:2025:F2').pieces = [piece({ type: 'assurance', montant: null })];
  assert.deepEqual([(await listePapiers({ an: 2025 }, o(d))).papiers.length, (await compterPapiers(2025, null, d)).attente], [1, 1]);
  const cle = cleReponse((await piecesDeLAnnee(d, 2025, null, { notees: true })).find((x) => x.fichier === 'F2'));
  d.etat.set(CLE_REPONSES + 2025, { maj: LE, reponses: { [cle]: { champs: ['montant'], montant: 31200, le: LE } } });
  assert.equal((await piecesDeLAnnee(d, 2025)).find((x) => x.fichier === 'F2').montant, 31200);
  assert.deepEqual(await compterPapiers(2025, null, d), { an: 2025, attente: 1, sans_reponse: 0, valides: 1 });
  assert.equal((await listePapiers({ an: 2025 }, o(d))).papiers[1].reponse?.montant, 31200);
  assert.equal((await repondrePapier({ an: 2025, cle, champ: 'montant', annuler: true }, o(d))).ok, true);
  assert.equal((await repondrePapier({ an: 2025, cle, champ: 'montant', valeur: 31300 }, o(d))).ok, true, 'annulé puis répondu : accepté');
});

test('image sur un serveur sans aucune police : le texte d’un PDF qui n’apporte pas ses polices se dessine (22/12/2026, lettre affichée blanche)', async () => {
  const { createCanvas, loadImage, GlobalFonts } = await import('@napi-rs/canvas');
  const pdf = (/** @type {string} */ police) => {
    const s = 'BT /F1 24 Tf 20 40 Td (Total 48,90) Tj ET', o = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 100]/Contents 5 0 R/Resources<</Font<</F1 4 0 R>>>>>>',
      `<</Type/Font/Subtype/Type1/BaseFont/${police}/Encoding/WinAnsiEncoding>>`, `<</Length ${s.length}>>stream\n${s}\nendstream `];
    return Buffer.from(`%PDF-1.4\n${o.map((t, i) => `${i + 1} 0 obj${t}endobj\n`).join('')}trailer<</Root 1 0 R>>`);
  };
  const encre = async (/** @type {string} */ police) => {
    const im = await loadImage((await imageDePage(pdf(police), 'application/pdf', 1, 0)).octets), v = createCanvas(im.width, im.height), x = v.getContext('2d');
    x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, im.width, im.height).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 128) n++;
    return n / (im.width * im.height);
  };
  // le poste de test a des polices, l'hébergeur non : tout texte confié aux polices du système est effacé ici, comme en ligne
  const proto = Object.getPrototypeOf(createCanvas(1, 1).getContext('2d')), dessin = proto.fillText;
  proto.fillText = () => {};
  try { for (const police of ['Helvetica', 'Helvetica-Bold', 'Times-Roman', 'Times-Bold', 'Courier', 'Arial']) assert.ok(await encre(police) > 0.01, `${police} : page blanche`); } finally { proto.fillText = dessin; }
  // autre police absente du PDF : dessinée avec celle du paquet
  assert.ok(GlobalFonts.has('sans-serif'), 'police de remplacement pas chargée');
  assert.ok(await encre('Verdana') > 0.01);
});

test('polices : chaque fichier demandé existe et part en ligne avec api/home.js ; même version de PDF.js que unpdf', async () => {
  const { getResolvedPDFJS } = await import('unpdf');
  assert.equal(JSON.parse(readFileSync(new URL('../node_modules/pdfjs-dist/package.json', import.meta.url), 'utf8')).version, (await getResolvedPDFJS()).version);
  const v = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.match(v.functions['api/home.js'].includeFiles, /[{,]node_modules\/pdfjs-dist\/standard_fonts\/\*[,}]/);
  for (const [f, x] of Object.entries(v.functions)) assert.ok(String(/** @type {any} */ (x).includeFiles || '').length <= 256, `${f} : l'hébergeur refuse plus de 256 caractères`);
  assert.match(readFileSync(new URL('../api/_compta_a_valider.js', import.meta.url), 'utf8'), /standardFontDataUrl: POLICES, useSystemFonts: false/, 'en ligne, unpdf ne trouve pas seul ces polices');
  const la = readdirSync(new URL('../node_modules/pdfjs-dist/standard_fonts/', import.meta.url));
  for (const f of ['LiberationSans-Regular.ttf', 'LiberationSans-Bold.ttf', 'LiberationSans-Italic.ttf', 'LiberationSans-BoldItalic.ttf', 'FoxitSerif.pfb', 'FoxitFixed.pfb', 'FoxitSymbol.pfb', 'FoxitDingbats.pfb']) assert.ok(la.includes(f), f);
});

test('relecture : page inconnue dite ; « je ne sais pas » annulé rend la réponse d’avant ; question posée gardée si le robot lit le papier entre-temps ; clé avec page et vendeur', async () => {
  const deux = { v: V, pages1: ['', ''], pages2: ['TOTAL 12,00', D] };
  assert.equal(questionsDe({ ...ID, ...piece({ page: null }) }, deux, null).page, null);
  assert.equal(questionsDe({ ...ID, ...piece({ page: null }) }, null, null).page, null);
  assert.equal(questionsDe({ ...ID, ...piece({ page: 2 }) }, deux, null).page, 2);
  const d = depot(), cle = (await listePapiers({ an: 2025 }, o(d))).papiers[1].cle, r = (/** @type {any} */ b) => repondrePapier({ an: 2025, cle, ...b }, o(d));
  await r({ champ: 'montant', valeur: 500 });
  const avant = structuredClone(d.etat.get(CLE_REPONSES + 2025).reponses);
  await r({ inconnu: true });
  assert.equal((await compterPapiers(2025, null, d)).sans_reponse, 1);
  await r({ annuler: true });
  assert.deepEqual(d.etat.get(CLE_REPONSES + 2025).reponses, avant);
  d.etat.set(CLE_SCAN + S2, scan('', D));
  assert.deepEqual((await listePapiers({ an: 2025 }, o(d))).papiers[1].questions.map((x) => x.champ), ['montant', 'date']);
  await rejugerScans(d, 2025);
  assert.equal((await r({ champ: 'date', valeur: '2025-04-03' })).complete, true);
  await r({ inconnu: true });
  d.etat.set(CLE_SCAN + S2, scan('', `TOTAL 5,00\n${D}`));
  assert.equal((await rejugerScans(d, 2025)).prouvees, 0, 'un lecteur ne passe jamais devant « je ne sais pas »');
  assert.notEqual(cleReponse({ ...ID, ...piece({ page: 1 }) }), cleReponse({ ...ID, ...piece({ page: 2 }) }));
  assert.notEqual(cleReponse({ ...ID, ...piece() }), cleReponse({ ...ID, ...piece({ vendeur: 'Autre' }) }));
});

test('robot : place des lignes demandée seulement pour un papier encore en doute, rangée masquée, une fois par version', async () => {
  const d = depot();
  assert.deepEqual((await rejugerScans(d, 2025)).aPlacer, [S1]);
  const pages = placesDesLignes([0], [{ mots: [{ texte: 'Mot de passe : Zq8kLp3x', x0: 10, y0: 20, x1: 90, y1: 40 }, { texte: 'Mot de passe : Zq8kLp3x TOTAL 12,00', x0: 10, y0: 60, x1: 90, y1: 80 }], deg: 90, l: 100, h: 200 }]);
  assert.deepEqual(pages, [{ page: 1, deg: 90, ratio: 0.5, lignes: [['Mot de passe : Zq8kLp3x TOTAL 12,00', 0.1, 0.3, 0.9, 0.4, 0]] }], 'une ligne sans montant ni date n’est pas rangée');
  assert.deepEqual(placesDesLignes([0], [{ mots: null, deg: 0, l: 1, h: 1 }]), [], 'page illisible');
  assert.equal((await repondreScans({ v: V, placer: { sha256: S1, pages } }, o(d))).ok, true);
  assert.ok(!JSON.stringify(d.etat.get(CLE_PLACE + S1)).includes('Zq8kLp3x'));
  assert.deepEqual((await rejugerScans(d, 2025)).aPlacer, []);
  for (const p of [[{ page: 0, deg: 0, ratio: 1, lignes: [] }], [{ page: 1, deg: 45, ratio: 1, lignes: [] }], [{ page: 1, deg: 0, ratio: 1, lignes: [['a', 0, 0, 2, 1, 0]] }], [{ page: 1, deg: 0, ratio: 1, lignes: [['a', 0, 0, 1, 1]] }], [{ page: 1, deg: 0, lignes: [] }], 'x']) assert.equal((await repondreScans({ v: V, placer: { sha256: S1, pages: p } }, o(d))).ok, false, JSON.stringify(p));
});

test('lecteur de scans changé sans nouvelle version : bloqué (les textes rangés ne correspondraient plus)', () => {
  const lire = (/** @type {string} */ f) => readFileSync(new URL(`../compta/preuves/${f}`, import.meta.url), 'utf8');
  const lecteur = sha256([lire('ocr2.py'), lire('ocr2-paquets.txt'), lire('ocr-page.js'), extraits(lire('lecture-scan.js'), ['lignesSituees', 'lignesDesMots', 'ticketsDeLaPage', 'LIGNE_TOTAL', 'montants']),
    extraits(lire('scans.mjs'), ['lettresDe', 'pagesScannees', 'motsLecteur2', 'textesDesLecteurs']), `${OCR_DPI}:${OCR_PAGES_MAX}`].join('\n')).slice(0, 16);
  assert.deepEqual([VERSION_SCANS, lecteur], ['4c82701ec9d72515', '55d841af4e575aed'], 'lecteur changé : mettre une nouvelle VERSION_SCANS (tous les scans seront relus une fois) et cette empreinte');
});

test('image : seulement un papier de la liste, jamais un papier protégé ; PDF rendu droit, photo telle quelle', async () => {
  const { createCanvas, loadImage } = await import('@napi-rs/canvas');
  const c = createCanvas(300, 200), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 300, 200); x.fillStyle = '#f00'; x.fillRect(0, 0, 300, 20);
  const png = c.toBuffer('image/png');
  assert.deepEqual(await imageDePage(png, 'image/png', 1, 0), { type: 'image/png', octets: png, pages: 1 });
  const t = await imageDePage(png, 'image/tiff', 1, 90), im = await loadImage(t.octets);
  assert.deepEqual([t.type, im.width, im.height], ['image/jpeg', 200, 300]);
  const v = createCanvas(200, 300), y = v.getContext('2d'); y.drawImage(im, 0, 0);
  const px = (/** @type {number} */ a, /** @type {number} */ b) => [...y.getImageData(a, b, 1, 1).data].slice(0, 2).map((n) => (n > 128 ? 1 : 0));
  assert.deepEqual([px(195, 150), px(5, 150)], [[1, 0], [1, 1]], 'tournée dans le sens des aiguilles : le haut passe à droite');
  // PDF d'une page : bandeau rouge en haut
  const flux = '1 0 0 rg 0 180 300 20 re f', pdf = Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R>>endobj\n4 0 obj<</Length ${flux.length}>>stream\n${flux}\nendstream endobj\ntrailer<</Root 1 0 R>>`);
  const r1 = await loadImage((await imageDePage(pdf, 'application/pdf', 1, 90)).octets);
  assert.equal(Math.round((r1.height / r1.width) * 100), 150);
  await assert.rejects(imageDePage(pdf, 'application/pdf', 2, 0), /absente/);
  const d = depot(), papiers = (await listePapiers({ an: 2025 }, o(d))).papiers, appels = /** @type {string[]} */ ([]);
  const f = async (/** @type {string} */ u) => { appels.push(u); return { ok: true, status: 200, headers: new Headers({ 'content-type': 'image/png' }), arrayBuffer: async () => png }; };
  assert.equal(/** @type {any} */ (await imageDuPapier('jeton', { an: 2025, cle: 'x' }, { depot: d, fetch: f })).statut, 404);
  assert.equal(appels.length, 0);
  assert.equal(/** @type {any} */ (await imageDuPapier('jeton', { an: 2025, cle: papiers[1].cle }, { depot: d, fetch: f })).type, 'image/png');
  assert.match(appels[0], /items\/F2\/content$/);
  d.lignes.set('F2', { id: 'F2', nom: 'x', erreur: 'quarantaine : papier' });
  assert.equal(/** @type {any} */ (await imageDuPapier('jeton', { an: 2025, cle: papiers[1].cle }, { depot: d, fetch: f })).statut, 403);
});

test('routes : session exigée, réponse par la personne connectée seulement', async () => {
  const d = depot();
  const appel = async (/** @type {any} */ req, /** @type {any} */ x = {}) => { /** @type {any} */ let r; await opPapiers('papiers-a-valider', { url: '/api/home?op=papiers-a-valider&an=2025', method: 'GET', ...req }, {}, { send: (/** @type {any} */ _, /** @type {number} */ s, /** @type {any} */ c) => { r = [s, c]; }, guard: () => true, isLoggedIn: () => true, jetonServeur: async () => 'j', ...o(d), ...x }); return r; };
  assert.equal((await appel({}))[1].papiers.length, 2);
  assert.equal(await appel({}, { guard: () => false }), undefined);
  assert.equal((await appel({ method: 'POST', body: {} }, { isLoggedIn: () => false }))[0], 401);
  assert.equal((await appel({ method: 'POST', body: { an: 2025 } }))[0], 400);
  assert.equal((await appel({ method: 'DELETE' }))[0], 405);
  assert.equal((await appel({ url: '/api/home?op=papiers-a-valider&an=2025&domaine=zz' }))[0], 400);
  assert.equal((await appel({ url: '/api/home?op=papiers-a-valider&an=2025&compte=1' }))[1].attente, 2);
});

test('deux copies du même papier : une seule question ; champ illisible refusé même avec « annuler » ; question affichée gardée si le robot lit le papier avant la première réponse', async () => {
  const d = depot();
  d.etat.set('base-pieces-index:lmnp:2025', { ids: ['F1', 'F2', 'F3'], nb: { F1: 2, F2: 1, F3: 1 }, maj: LE });
  d.etat.set('base-pieces:lmnp:2025:F3', { ...d.etat.get('base-pieces:lmnp:2025:F2'), fichier: 'F3', nom: 'copie.jpg' });
  const l = await listePapiers({ an: 2025 }, o(d)), cle = l.papiers[1].cle;
  assert.deepEqual([l.papiers.length, (await compterPapiers(2025, null, d)).attente], [2, 2]);
  assert.deepEqual(l.papiers[1].note, { montant: 500, date: '2025-04-03' });
  assert.equal((await repondrePapier({ an: 2025, cle, champ: '__proto__', annuler: true }, o(d))).ok, false);
  assert.deepEqual(l.papiers[1].questions.map((x) => x.champ), ['montant', 'date']);
  d.etat.set(CLE_SCAN + S2, scan('', D));
  assert.equal((await repondrePapier({ an: 2025, cle, champ: 'date', valeur: '2025-04-03' }, o(d))).ok, true, 'la date était demandée à l’écran');
});

test('relecture 2b : « annuler » envoyé deux fois ne retire rien de plus ; page quittée = réponses écrites ensemble, dans l’ordre', async () => {
  const d = depot(), cle = (await listePapiers({ an: 2025 }, o(d))).papiers[1].cle, r = (/** @type {any} */ b) => repondrePapier({ an: 2025, cle, ...b }, o(d)), gardee = () => d.etat.get(CLE_REPONSES + 2025).reponses[cle];
  await r({ champ: 'montant', valeur: 500 }); await r({ inconnu: true }); await r({ annuler: true }); await r({ annuler: true });
  assert.equal(gardee().montant, 500);
  assert.equal((await repondrePapier({ an: 2025, suite: [{ cle, champ: 'montant', valeur: 500 }, { cle, champ: 'date', valeur: '2025-04-02' }, { cle, champ: 'montant', annuler: true }, { terminer: true }] }, o(d))).ok, true);
  assert.deepEqual([gardee().montant, gardee().date], [undefined, '2025-04-02']);
  assert.equal((await repondrePapier({ an: 2025, suite: [] }, o(d))).ok, false);
});

test('relecture 2d : papier repris : valeur et « inconnu » en une seule écriture, à la réponse comme à l’annulation', async () => {
  const d = depot(), cle = (await listePapiers({ an: 2025 }, o(d))).papiers[1].cle, r = (/** @type {any} */ b) => repondrePapier({ an: 2025, cle, ...b }, o(d)), g = () => { const { montant, date, inconnu } = d.etat.get(CLE_REPONSES + 2025).reponses[cle]; return [montant, date, inconnu]; };
  await r({ champ: 'montant', valeur: 500 }); await r({ champ: 'date', valeur: '2025-04-02' }); await r({ inconnu: true });
  assert.deepEqual(await r({ champ: 'montant', valeur: 600, inconnu: true }), { ok: true, complete: false });
  assert.deepEqual(g(), [600, '2025-04-02', true]);
  assert.equal((await r({ champ: 'montant', annuler: true, inconnu: true })).ok, true);
  assert.deepEqual(g(), [undefined, '2025-04-02', true]);
  await r({ champ: 'date', annuler: true, inconnu: true }); assert.deepEqual(g(), [undefined, undefined, true], 'toujours sans réponse, jamais oublié');
  assert.equal((await r({ champ: 'montant', valeur: 0, inconnu: true })).ok, false);
  await r({ champ: 'montant', valeur: 500 }); assert.equal((await r({ champ: 'date', valeur: '2025-04-02' })).complete, true);
});

test('société : sa propre banque, année et suivante ; robot : fichiers des pièces en doute, à lire même nommés d’une autre année (22/12/2026)', async () => {
  const { creerFaits, stockageMemoire, cleJeu, cleFin } = await import('../api/_faits.js'), faits = creerFaits(stockageMemoire()), d = depot();
  for (const [an, date] of /** @type {[number, string][]} */ ([[2025, '2025-12-29'], [2026, '2026-01-12']])) {
    const j = { complet: true, colonnes: ['date', 'montant', 'libelle'], lignes: [[date, -50000, `CHEQUE ${an}`]] };
    await faits.ajouter([[cleJeu('classement-fci', an, j), j], [cleFin('classement-fci', an, new Date(LE)), { jeu: cleJeu('classement-fci', an, j) }]]);
  }
  d.etat.set('base-pieces-index:fci:2025', { ids: ['F9'], nb: { F9: 1 }, maj: LE });
  d.etat.set('base-pieces:fci:2025:F9', { fichier: 'F9', nom: 'recu.pdf', dossier: null, empreinte: '9'.repeat(64), pieces: [piece({ type: 'autre', theme: 'don', numero: 'R-12', montant: null, date: null, page: 2 })] });
  const l = await listePapiers({ an: 2025, domaine: 'fci' }, { ...o(d), faits });
  assert.deepEqual(l.banque, [['2025-12-29', -50000, 'CHEQUE 2025'], ['2026-01-12', -50000, 'CHEQUE 2026']]);
  assert.deepEqual(l.papiers.map((p) => [p.numero, p.theme, p.page, p.questions.map((x) => x.champ)]), [['R-12', 'don', 2, ['montant', 'date']]]);
  const seule = creerFaits(stockageMemoire()), j26 = { complet: true, colonnes: ['date', 'montant', 'libelle'], lignes: [['2026-01-12', -50000, 'CHEQUE']] };
  await seule.ajouter([[cleJeu('classement-fci', 2026, j26), j26], [cleFin('classement-fci', 2026, new Date(LE)), { jeu: cleJeu('classement-fci', 2026, j26) }]]);
  assert.deepEqual((await listePapiers({ an: 2025, domaine: 'fci' }, { ...o(d), faits: seule })).banque, [], 'année du papier pas lue : pas encore lue, même si la suivante l’est');
  assert.deepEqual((await listePapiers({ an: 2025, domaine: 'fci' }, o(d))).banque, [], 'faits absents : aucune ligne, jamais celles des biens');
  assert.deepEqual(/** @type {any} */ (await repondreScans({ attendus: true, an: 2025 }, o(d))).fichiers.sort(), ['F1', 'F2', 'F9']);
  assert.equal((await repondreScans({ attendus: true, an: 'x' }, o(d))).ok, false);
});
