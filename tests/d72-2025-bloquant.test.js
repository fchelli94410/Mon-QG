// D72 (2) / D75 (Franck, 09/12/2026) : test BLOQUANT sur les vrais chiffres 2025. L'appli refait l'année close 2025 depuis la
// copie du registre de Franck (tests/donnees/lmnp-registre-2025.json, copié tel quel le 13/12/2026) avec le même moteur qu'en
// production (calculerChiffres → liasseLMNP → construirePieces, comme opPiece doc=comparaison), puis la compare compte par compte
// au FEC et au grand livre du cabinet (tests/donnees/lmnp-fec-2025.txt, lmnp-grand-livre-2025.txt) et case par case à la liasse
// corrigée déposée (config/lmnp.json › plaquettesCorrigees › 2025).
// Règle : chaque compte et chaque case est ÉGAL au cabinet, ou diffère EXACTEMENT de l'écart connu ci-dessous (écart déjà
// rapproché ligne à ligne et expliqué, D74). Un écart nouveau ou changé = npm test rouge = mise en ligne bloquée (recette.yml).
// Pourquoi figer les écarts : en année close, le rapprochement « explique » toute différence (lignes du registre que le cabinet
// n'a pas reprises) ; « 0 à expliquer » seul ne bloquerait donc jamais rien (vérifié le 13/12 : +100 € sur une charge restait vert).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const REGISTRE = JSON.parse(fs.readFileSync(new URL('./donnees/lmnp-registre-2025.json', import.meta.url), 'utf8'));
// Valeurs en centimes, relevées le 13/12/2026 sur le moteur en ligne (main 8212e036). Écart = appli − cabinet ; 0 = égal.
const FIGE = {"total":{"recettes":6639885,"charges":4661102,"avantAmort":1978783,"amort":2992600},"parLigne":{"242":3675921,"244":409415,"294":575766},"biens":[["Le Havre",565197,940274,154600],["Montévrain",824921,458236,334100],["Saint-Maurice",2380200,850863,372300],["Arles",480235,657123,268600],["Courbevoie",2389332,1754606,1863000]],"fec":{"401":0,"108000":17634589,"120000":0,"211000":0,"211100":0,"211200":0,"211300":0,"211400":-3102000,"213000":0,"213100":0,"213200":0,"213300":0,"213400":-10546800,"218100":0,"218110":0,"218120":0,"218130":0,"218140":-1861200,"218400":0,"218410":-90550,"218420":-109318,"218430":-63849,"281300":-10,"281310":0,"281320":0,"281330":0,"281340":4,"281810":40,"281811":2,"281812":-10,"281813":36,"281814":-64,"281840":0,"281841":-43,"281842":61,"281843":-29,"606100":39043,"606300":-32645,"614000":546309,"615200":-558013,"616100":10925,"616110":131988,"616120":48455,"622600":-103200,"622620":-42816,"625700":-3600,"626100":0,"626200":0,"626300":21944,"635100":0,"635120":88015,"658000":14046,"661100":-157189,"681120":13,"706100":0,"706200":3650,"706300":0,"706400":0,"706500":0,"758000":8},"grandlivre":{"108000":17582470,"120000":0,"211000":0,"211100":0,"211200":0,"211300":0,"211400":-3102000,"213000":0,"213100":0,"213200":0,"213300":0,"213400":-10546800,"218100":0,"218110":0,"218120":0,"218130":0,"218140":-1861200,"218400":0,"218410":-90550,"218420":-109318,"218430":-63849,"281300":-10,"281310":0,"281320":0,"281330":0,"281340":4,"281810":40,"281811":2,"281812":-10,"281813":36,"281814":-64,"281840":0,"281841":-43,"281842":61,"281843":-29,"606100":39043,"606300":-31061,"614000":546309,"615200":-559597,"616100":10925,"616110":131988,"616120":48455,"622600":-103200,"622620":-1176,"625700":-3600,"626100":0,"626200":0,"626300":21944,"635100":0,"635120":88015,"658000":14046,"661100":-84863,"681120":13,"706100":0,"706200":3650,"706300":0,"706400":0,"706500":-61847,"758000":8},"liasse":{"b.218":-3615,"b.232":-3615,"b.242":72421,"b.244":88015,"b.254":0,"b.264":160436,"b.270":-164151,"b.294":-157234,"b.310":-6917,"b.318":6917,"b.352":0,"b.354":0,"b.360":0,"b.370":0,"b.372":0,"c.brutFin":-15773745,"c.amortFin":0,"c.dotation":0,"e39C.B":0,"e39C.C":6917,"e39C.H":6917},"resume":{"fec":{"egaux":26,"expliques":34,"aExpliquer":0,"nonCompares":6},"grandlivre":{"egaux":24,"expliques":35,"aExpliquer":0,"nonCompares":6},"liasse":{"egaux":9,"expliques":12,"aExpliquer":0,"nonCompares":8},"d2042":{"egaux":4,"expliques":0,"aExpliquer":0}}};

async function refaire2025(j) {
  const R = '../';
  const { calculerChiffres } = await import(new URL(R + 'api/_lmnp.js', import.meta.url).href);
  const { liasseLMNP } = await import(new URL(R + 'api/_lmnp_liasse.js', import.meta.url).href);
  const P = await import(new URL(R + 'api/_lmnp_pieces.js', import.meta.url).href);
  const { parseFEC, reglesFEC } = await import(new URL(R + 'api/_fec.js', import.meta.url).href);
  const { plaquettesDefinitives } = await import(new URL(R + 'api/_lmnp_recoupements.js', import.meta.url).href);
  const cfg = await import(new URL(R + 'api/_config.js', import.meta.url).href);
  const { tableauAmortissements } = await import(new URL(R + 'api/_compta_bilan.js', import.meta.url).href);
  const obj = ([h, ...l] = []) => (!h ? [] : l.filter((x) => x.some((v) => v !== '' && v != null)).map((x) => Object.fromEntries(h.map((k, i) => [String(k).trim(), x[i]]))));
  const an = 2025;
  const ch = calculerChiffres({ charges: obj(j.Charges), recettes: obj(j.Recettes), amortissements: obj(j.Amortissements), reports: obj(j.Reports), an });
  const texte = fs.readFileSync(new URL('./donnees/lmnp-fec-2025.txt', import.meta.url), 'utf8');
  const fecAn = { ...parseFEC(texte), nom: 'FEC 2025 LMNP du cabinet', texte };
  const gl = { nom: 'grand livre 2025 du cabinet', texte: fs.readFileSync(new URL('./donnees/lmnp-grand-livre-2025.txt', import.meta.url), 'utf8') };
  const L = cfg.LMNP, persoAn = cfg.PERSO.annee2025;
  ch.liasse = liasseLMNP(ch, { immobilisations: obj(j.Immobilisations), bilan: obj(j['Bilan N-1']), bilanN: obj(j['Bilan N']), cases2042: persoAn && persoAn.cases2042, verifs: { an, fecPrec: null, fecAn, grandLivre: gl, close: true } });
  const p = P.construirePieces({ ch, amortissements: obj(j.Amortissements), an, auj: '2026-12-13', fecPrec: null, fecAn, reglesLigne: reglesFEC(L.biens || [], L.fecComptes).charges, plaquettes: plaquettesDefinitives(L), c2042: persoAn && persoAn.cases2042, tableau: tableauAmortissements(ch, L.cumulOuverture), glCabinet: gl, origineDeficits: (L.deficitsParOrigine || {})['2025'] || null, close: true, detailCabinet: parseFEC(texte, { details: true }).detail || null, ecartsGLFEC: (L.ecartsGrandLivreFEC || {})['2025'] || null });
  return { ch, p };
}

const ecarts = (c) => Object.fromEntries(c.lignes.filter((l) => l.etat !== 'non_compare').map((l) => [l.compte || l.case, l.etat === 'egal' ? 0 : l.ecart]));

test('D72 : 2025 refait depuis le registre = chiffres figés, sans erreur de lecture', async () => {
  const { ch } = await refaire2025(REGISTRE);
  assert.deepEqual(ch.erreurs, []);
  assert.deepEqual(ch.total, FIGE.total);
  assert.deepEqual(ch.parLigne, FIGE.parLigne);
  assert.deepEqual(ch.biens.map((b) => [b.nom, b.recettes, b.charges, b.amort]), FIGE.biens);
});

test('D72 : chaque compte du FEC et du grand livre, chaque case de la liasse = cabinet, ou l’écart connu exactement', async () => {
  const { p } = await refaire2025(REGISTRE);
  for (const k of ['fec', 'grandlivre', 'liasse']) {
    assert.deepEqual(ecarts(p.comparaison[k]), FIGE[k], `${k} : écart nouveau ou changé avec le cabinet`);
    assert.equal(p.comparaison[k].resume.aExpliquer, 0, `${k} : écart à expliquer`);
  }
  assert.deepEqual(p.comparaison.d2042.resume, FIGE.resume.d2042);
  // cases qui DOIVENT être égales au cabinet : amortissements de l'année, cumul, résultat fiscal (cases 352 à 372)
  for (const c of ['b.254', 'c.amortFin', 'c.dotation', 'e39C.B', 'b.352', 'b.360', 'b.370']) assert.equal(ecarts(p.comparaison.liasse)[c], 0, c);
});

test('D72 : le test casse vraiment : 100 € de plus sur une charge du registre = écart changé, donc rouge', async () => {
  const j = structuredClone(REGISTRE);
  const i = j.Charges.findIndex((r, k) => k > 0 && r[7] === 'Charge' && typeof r[5] === 'number' && r[5] > 200);
  j.Charges[i][5] += 100; if (typeof j.Charges[i][6] === 'number') j.Charges[i][6] += 100;
  const { p } = await refaire2025(j);
  assert.equal(p.comparaison.fec.resume.aExpliquer, 0, 'le rapprochement seul reste vert (raison du figeage)');
  assert.notDeepEqual(ecarts(p.comparaison.fec), FIGE.fec);
  assert.notDeepEqual(ecarts(p.comparaison.liasse), FIGE.liasse);
});

// D110 (lot F1 FCI, 14/12/2026) : même règle pour la société à l'IS. Le résultat 2025 affiché par /compta (api/_compta_etat.js ›
// photoSociete, année close) est LU dans la décision d'affectation signée et doit retomber au centime sur la balance du grand livre
// du cabinet (config/fci.json › liasse › annees › 2025) ; charges par famille de la balance figées. Un écart = npm test rouge.
test('D72 FCI : résultat 2025 affiché = perte de 41 421,75 € = décision signée = grand livre du cabinet ; familles figées', async () => {
  const { photoSociete } = await import('../api/_compta_etat.js');
  const { resultatDe } = await import('../api/_ecritures.js');
  const { chiffresSociete } = await import('../api/_config.js');
  const cfg = chiffresSociete('fci');
  const o = await photoSociete('fci', 2025, { auj: '2026-12-14' });
  assert.equal(o.close, true);
  assert.equal(o.resultat.resultat, -4142175);
  assert.equal(o.resultat.resultat, Math.round(cfg.approbation.decisionsLues['2025'].resultat * 100));
  assert.equal(o.resultat.resultat, -resultatDe(cfg.liasse.annees['2025'].balance));
  assert.deepEqual(o.resultat.aVerifier, []);
  assert.deepEqual(o.resultat.familles.map((f) => [f.cle, f.montant]), [['60', 1440313], ['61', 980133], ['62', 1173476], ['63', 435300], ['64', 2591590], ['65', 9000], ['66', 68139], ['67', 180000], ['68', 2778963]]);
  assert.equal(o.resultat.fiscal.resultat, -3182500);
});
