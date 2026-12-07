// COL14 (07/12/2026) : comparaison du Word de Franck « Collecte compta 2026 - sites et sources » avec l'outil (l'outil fait
// foi), branchée sur l'écran /sites. Le Word est relu par le robot du PC (pc/releve-word.mjs) : seules les 6 colonnes de
// l'outil sortent du PC, l'identifiant en empreinte seulement ; la colonne mot de passe et la colonne « Description » ne sont
// jamais lues en texte ni comparées ; cellules fusionnées remises à leur colonne ou ligne pas relevée (relecture du 07/12).
// Sans relevé lisible, complet et récent, l'écran dit « Word pas relu », jamais « aucun écart ». Données FAUSSES. Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { ajouterSite, retirerSite, extractionWord, ecartsWord, comparaisonWord, traiterSites, zipStocke, empreinteIdentifiant, empreinteSite, COLONNES, CLE_LISTE } from '../api/_sites.js';
import { releveDuWord, choisirWord, aColonneMdp } from '../pc/releve-word.mjs';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const LE = '2026-12-06T10:00:00.000Z', AUJ = '2026-12-07', QUAND = new Date('2026-12-07T07:30:00.000Z');
const FICHE = { site: 'Banque Fausse', connexion: 'https://banque-fausse.invalid/connexion', identifiant: 'faux.client@exemple.invalid', mode: 'code SMS', module: 'fci', paiement: 'compte courant faux' };
const AUTRE = { ...FICHE, site: 'Assurance Fausse', connexion: 'https://assurance-fausse.invalid/login', identifiant: 'client-faux-42' };
const MDP = 'FauxMdp-Zz9876', ID_WORD = 'autre.identifiant@exemple.invalid', DESC = 'remarque de Franck (fausse)';
const liste1 = () => /** @type {any} */ (ajouterSite([], FICHE, LE)).liste;
const liste2 = () => /** @type {any} */ (ajouterSite(liste1(), AUTRE, LE)).liste;

// --- petit fabricant de Word (document.xml à la main) : cellule = texte, ou { t, span, tableau } ; ligne = cellules ou { cellules, avant, apres }
const xe = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const tc = (c) => {
  const o = typeof c === 'string' ? { t: c } : c;
  return `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/>${o.span ? `<w:gridSpan w:val="${o.span}"/>` : ''}${o.tcPr || ''}</w:tcPr>${o.tableau ? `<w:tbl><w:tr><w:tc><w:p><w:r><w:t>${xe(MDP)}</w:t></w:r></w:p></w:tc></w:tr></w:tbl>` : ''}<w:p><w:r><w:t xml:space="preserve">${xe(o.t || '')}</w:t></w:r></w:p></w:tc>`;
};
const tr = (l) => { const o = Array.isArray(l) ? { cellules: l } : l; const pr = (o.avant ? `<w:gridBefore w:val="${o.avant}"/>` : '') + (o.apres ? `<w:gridAfter w:val="${o.apres}"/>` : '') + (o.trPr || ''); return `<w:tr>${pr ? `<w:trPr>${pr}</w:trPr>` : ''}${o.cellules.map(tc).join('')}</w:tr>`; };
const docx = (...tableaux) => zipStocke([{ nom: 'word/document.xml', donnees: Buffer.from(`<?xml version="1.0"?><w:document xmlns:w="x"><w:body>${tableaux.map((t) => `<w:tbl><w:tblPr/>${t.map(tr).join('')}</w:tbl><w:p/>`).join('')}</w:body></w:document>`, 'utf8') }]);
// titres comme le Word de Franck (casse et espaces différents de l'outil), colonne MDP, Description et Description 2
const TITRES = ['N°', 'site', 'IDENTIFIANT', 'MDP', 'Adresse  de connexion', 'Mode de connexion', 'module concerné', 'Source de paiement', 'Description', 'Description 2'];
const ligneDe = (n, s, o = {}) => [String(n), o.site ?? s.site, o.identifiant ?? s.identifiant, MDP, s.connexion, o.mode ?? s.mode, s.module, s.paiement, DESC, `${DESC} 2`];
const releve = (buf, o = {}) => releveDuWord(buf, { fichier: 'C:\\Users\\x\\OneDrive\\Bureau\\Collecte compta 2026 - sites et sources v16.docx', dateFichier: new Date('2026-12-06T18:05:00Z'), quand: QUAND, ...o });
const page = (word) => {
  const ctx = { globalThis: {} };
  vm.runInNewContext(lire('public/sites.js'), ctx);
  return ctx.globalThis.QGSites.html({ colonnes: COLONNES.map(([cle, titre]) => ({ cle, titre })), modules: ['fci'], sites: [], casesSansSite: 0, word });
};
// rien ne sort : ni mot de passe, ni Description, ni (dans un relevé) l'empreinte du mot de passe sous Site ou Identifiant
const rien = (o) => {
  const j = JSON.stringify(o);
  assert.ok(!j.includes(MDP), 'aucun mot de passe');
  assert.ok(!j.includes('remarque de Franck'), 'aucune Description');
  if (o && o.sel) for (const e of [empreinteIdentifiant(MDP, o.sel), empreinteSite(MDP, o.sel)]) assert.ok(!j.includes(e), 'aucune empreinte du mot de passe');
};

test('COL14 Word : un écart est signalé, l’outil fait foi ; l’identifiant du Word ne sort jamais (« différent »)', () => {
  const liste = liste1();
  const r = releve(docx([TITRES, ligneDe(1, FICHE, { mode: 'mode changé à la main', identifiant: ID_WORD })]));
  rien(r);
  assert.ok(!JSON.stringify(r).includes(ID_WORD), 'identifiant du Word jamais dans le relevé (empreinte seulement)');
  assert.ok(!JSON.stringify(r).includes(FICHE.site), 'nom de site du Word jamais dans le relevé (empreinte seulement)');
  assert.deepEqual(r.positions, ['tableau 1, ligne 2']);
  const c = /** @type {any} */ (comparaisonWord(r, liste, AUJ));
  assert.equal(c.relu, true);
  assert.deepEqual(c.ecarts.map((e) => e.colonne), ['Identifiant', 'Mode de connexion']);
  assert.equal(c.ecarts[0].quoi, 'identifiant différent de l’outil (l’outil fait foi)');
  assert.ok(!('word' in c.ecarts[0]) && !('outil' in c.ecarts[0]));
  assert.deepEqual([c.ecarts[1].word, c.ecarts[1].outil], ['mode changé à la main', 'code SMS']);
  const h = page(c);
  assert.match(h, /2 écart\(s\) avec l’outil/);
  assert.match(h, /identifiant différent/);
  assert.ok(!h.includes(ID_WORD));
  // relevé trafiqué avec un identifiant en clair : jamais renvoyé ni affiché
  const clair = { ...r, lignes: r.lignes.map((l) => l.map((v, i) => (i === 2 ? ID_WORD : v))) };
  assert.ok(!JSON.stringify(comparaisonWord(clair, liste, AUJ)).includes(ID_WORD));
  // ligne en plus dans le Word, ligne absente du Word ; nom venu du Word échappé à l'affichage
  // ligne en plus dans le Word : dite par sa place, jamais par son nom (le nom peut contenir un secret)
  const rAutre = releve(docx([TITRES, ligneDe(1, FICHE, { site: `Banque Fausse (${MDP})` })]));
  rien(rAutre);
  const autre = /** @type {any} */ (comparaisonWord(rAutre, liste, AUJ));
  rien(autre);
  assert.deepEqual(autre.ecarts.map((e) => e.quoi), ['tableau 1, ligne 2 absente de l’outil', 'ligne absente du Word']);
  assert.ok(!page(autre).includes(MDP));
  // relevé trafiqué avec un nom de site en clair : jamais renvoyé ni affiché ; position trafiquée remplacée
  const nomClair = { ...rAutre, lignes: rAutre.lignes.map((l) => l.map((v, i) => (i === 0 ? 'Site Inconnu <i>' : v))), positions: ['<b>x</b>'] };
  const cc = /** @type {any} */ (comparaisonWord(nomClair, liste, AUJ));
  assert.ok(!JSON.stringify(cc).includes('Site Inconnu'));
  assert.equal(cc.ecarts[0].quoi, 'une ligne du Word absente de l’outil');
});

test('COL14 Word : pas d’écart = « aucun écart » seulement si tout le Word est relu (tous les tableaux, titres répétés, casse, clos, doublons)', () => {
  let liste = liste2();
  liste = /** @type {any} */ (ajouterSite(liste, { ...AUTRE, site: 'Box Fausse', identifiant: 'box-faux' }, LE)).liste;
  liste = /** @type {any} */ (retirerSite(liste, liste[2].id, 'résilié (faux)', LE)).liste; // compte clos : « Box Fausse (compte clos le …) » dans l'outil
  liste = [...liste, { ...liste[0], id: 'double' }]; // même nom deux fois (aucun perdu)
  const buf = docx(
    [TITRES, ligneDe(1, FICHE, { site: 'BANQUE  fausse', mode: 'Code sms' }), TITRES, ligneDe(2, FICHE)],
    [TITRES, ligneDe(3, AUTRE), ligneDe(4, { ...AUTRE, site: 'Box Fausse', identifiant: 'BOX-FAUX' })]
  );
  const r = releve(buf);
  rien(r);
  assert.equal(r.erreurs.length, 0);
  assert.equal(r.lignes.length, 4, 'ligne de titres répétée sautée, les deux tableaux lus');
  const c = /** @type {any} */ (comparaisonWord(r, liste, AUJ));
  assert.equal(c.relu, true);
  assert.deepEqual(c.ecarts, []);
  // un doublon de moins dans le Word : signalé une fois, l'autre gardé
  const moins = /** @type {any} */ (comparaisonWord(releve(docx([TITRES, ligneDe(1, FICHE), ligneDe(3, AUTRE), ligneDe(4, { ...AUTRE, site: 'Box Fausse', identifiant: 'box-faux' })])), liste, AUJ));
  assert.deepEqual(moins.ecarts.map((e) => `${e.site}|${e.quoi}`), ['Banque Fausse|ligne absente du Word']);
  const h = page(c);
  assert.match(h, /aucun écart avec l’outil/);
  assert.match(h, /Collecte compta 2026 - sites et sources v16\.docx/);
  assert.match(h, /enregistré le 06\/12\/2026 19:05 \(heure de Paris\)/);
  assert.match(h, /relu le 07\/12\/2026 08:30 \(heure de Paris\)/);
  // colonnes de l'outil absentes du Word : écart (jamais « aucun écart » sur une comparaison incomplète)
  const court = releve(docx([['N°', 'Site', 'Identifiant', 'MDP', 'Description'], ['1', FICHE.site, FICHE.identifiant, MDP, DESC]]));
  rien(court);
  assert.deepEqual(court.erreurs, ['tableau 1 : colonne(s) absente(s) du Word : Adresse de connexion, Mode de connexion, Module concerné, Source de paiement']);
  const cCourt = /** @type {any} */ (comparaisonWord(court, liste1(), AUJ));
  assert.equal(cCourt.relu, false, 'colonnes manquantes dans un tableau = relevé partiel, « Word pas relu »');
  assert.deepEqual(cCourt.ecarts.map((e) => e.colonne), ['Adresse de connexion', 'Mode de connexion', 'Module concerné', 'Source de paiement']);
  // tableau avec des titres connus mais sans « Site » : erreur pour ce tableau
  assert.match(releve(docx([['N°', 'Identifiant', 'MDP'], ['1', FICHE.identifiant, MDP]])).erreurs[0], /pas de colonne « Site », tableau pas relevé/);
});

test('COL14 Word : Word absent, illisible, ancien ou partiel = « Word pas relu », jamais « aucun écart »', async () => {
  const liste = liste1(), bon = releve(docx([TITRES, ligneDe(1, FICHE)]));
  const cas = [null, undefined, { version: 2, jour: AUJ, erreur: 'aucun Word trouvé sur le PC' }, { lu: 'x', colonnes: ['Site'], lignes: [] }, { ...bon, sel: 'abc' }];
  for (const r of cas) {
    const c = /** @type {any} */ (comparaisonWord(r, liste, AUJ));
    assert.equal(c.relu, false);
    assert.equal(c.texte, 'Word pas relu');
    assert.ok(!c.ecarts);
    assert.match(page(c), /Word pas relu/);
    assert.doesNotMatch(page(c), /aucun écart/);
  }
  assert.match(page(undefined), /Word pas relu/, 'réponse sans champ word : pas relu');
  // M3 : relevé de plus de 8 jours
  assert.equal(/** @type {any} */ (comparaisonWord(bon, liste, '2026-12-15')).relu, true, '8 jours : encore bon');
  const vieux = /** @type {any} */ (comparaisonWord(bon, liste, '2026-12-16'));
  assert.equal(vieux.texte, 'Word pas relu (relevé du 07/12)');
  assert.match(page(vieux), /Word pas relu \(relevé du 07\/12\)/);
  assert.doesNotMatch(page(vieux), /aucun écart/);
  // op `sites` : relevé absent, OneDrive non branché, OneDrive en panne, relevé bon
  const base = { guard: () => true, lire: async (k) => (k === CLE_LISTE ? { sites: liste, version: 1 } : null), ecrire: async () => {}, aujourdhui: () => AUJ };
  const appel = async (extra) => { let corps = null; await traiterSites({ method: 'GET', url: '/api/home?op=sites' }, {}, { ...base, send: (_r, _c, j) => { corps = j; }, ...extra }); return /** @type {any} */ (corps); };
  assert.equal((await appel({ releveWord: async () => null })).word.texte, 'Word pas relu');
  assert.equal((await appel({})).word.relu, false);
  assert.equal((await appel({ jetonServeur: async () => null })).word.raison, 'OneDrive non joignable');
  assert.equal((await appel({ releveWord: async () => { throw new Error('panne'); } })).word.relu, false);
  const ok = await appel({ releveWord: async () => bon });
  assert.equal(ok.word.relu, true);
  assert.deepEqual(ok.word.ecarts, []);
  // M2 : même Word que pc/coffre.mjs (colonne MDP), version la plus récente sans plafond, extraction de l'outil écartée
  const f = (chemin, version, date = 0) => ({ chemin, version, date });
  const choix = choisirWord([f('Collecte compta 2026 - sites et sources.docx', 0, 9), f('… v15.docx', 15), f('… v16.docx', 16), f('… v20.xlsx', 20)], () => true);
  assert.equal(choix.choisi && choix.choisi.chemin, '… v16.docx', 'v16 > v15 (aucun plafond), .xlsx et extraction de l’outil écartés');
  const sans = choisirWord([f('… v16.docx', 16), f('… v17.docx', 17)], (c) => !c.includes('v17'));
  assert.deepEqual([sans.choisi, sans.sansMdp], [null, '… v17.docx'], 'le plus récent sans colonne MDP est signalé, la v16 n’est pas lue en silence');
  assert.deepEqual(choisirWord([f('Collecte compta 2026 - sites et sources.docx', 0)], () => true), { choisi: null, sansMdp: null });
  // relevé non valide : erreurs qui ne sont pas une liste, date dans le futur
  assert.equal(/** @type {any} */ (comparaisonWord({ ...bon, erreurs: 'aucune' }, liste, AUJ)).relu, false);
  const futur = /** @type {any} */ (comparaisonWord({ ...bon, jour: '2026-12-09' }, liste, AUJ));
  assert.equal(futur.relu, false);
  assert.match(futur.raison, /futur/);
  assert.equal(aColonneMdp(docx([TITRES, ligneDe(1, FICHE)])), true);
  assert.equal(aColonneMdp(docx([['Site', 'Identifiant', 'Description'], [FICHE.site, FICHE.identifiant, DESC]])), false);
});

test('COL14 Word : le mot de passe ne sort jamais, même avec des cellules fusionnées (en-tête ou corps) ou un tableau dans une cellule', () => {
  const liste = liste2();
  const r = releve(docx([TITRES, ligneDe(1, FICHE), ligneDe(2, AUTRE)]));
  rien(r);
  assert.equal(r.colonnesLaissees, 4, 'N°, MDP, Description et Description 2 laissées sur le PC (seulement comptées)');
  assert.ok(!/mdp|mot de passe/i.test(JSON.stringify(r)), 'même pas le titre de la colonne');
  // corps fusionné : « Identifiant » sur 2 colonnes, le mot de passe glisse dans « Adresse de connexion » si on compte mal
  const corpsFusionne = releve(docx([TITRES, ligneDe(1, FICHE), ['2', AUTRE.site, { t: MDP, span: 2 }, AUTRE.connexion, AUTRE.mode, AUTRE.module, AUTRE.paiement, DESC, DESC]]));
  rien(corpsFusionne);
  assert.equal(corpsFusionne.lignes.length, 1);
  assert.match(corpsFusionne.erreurs[0], /tableau 1, ligne 3 : cellule fusionnée sur la colonne « Identifiant », ligne pas relevée/);
  // fusion avant les colonnes comparées (N° + Site) : même règle
  const avantFusion = releve(docx([TITRES, [{ t: '1', span: 2 }, FICHE.identifiant, MDP, FICHE.connexion, FICHE.mode, FICHE.module, FICHE.paiement, DESC, DESC]]));
  rien(avantFusion);
  assert.equal(avantFusion.lignes.length, 0);
  // fusion seulement sur des colonnes laissées (MDP + Description) : colonnes remises à leur place, ligne relevée, rien ne sort
  const fusionLaissee = releve(docx([TITRES, ['1', FICHE.site, FICHE.identifiant, MDP, FICHE.connexion, FICHE.mode, FICHE.module, FICHE.paiement, { t: `${MDP} ${DESC}`, span: 2 }]]));
  rien(fusionLaissee);
  assert.deepEqual(fusionLaissee.erreurs, []);
  assert.deepEqual(/** @type {any} */ (comparaisonWord(fusionLaissee, liste1(), AUJ)).ecarts, []);
  // ligne trop courte (cellule MDP manquante) : décalage refusé
  const court = releve(docx([TITRES, ['1', FICHE.site, FICHE.identifiant, FICHE.connexion, FICHE.mode, FICHE.module, FICHE.paiement, DESC, DESC]]));
  assert.match(court.erreurs[0], /9 colonnes au lieu de 10/);
  // gridBefore : la ligne commence une colonne plus loin, même nombre de colonnes que les titres → relevée à la bonne place
  const decalee = releve(docx([TITRES, { avant: 1, cellules: [FICHE.site, FICHE.identifiant, MDP, FICHE.connexion, FICHE.mode, FICHE.module, FICHE.paiement, DESC, DESC] }]));
  rien(decalee);
  assert.deepEqual(/** @type {any} */ (comparaisonWord(decalee, liste1(), AUJ)).ecarts, []);
  // en-tête fusionné : « Identifiant » couvre Identifiant + MDP → tout le tableau pas relevé
  const tete = [...TITRES]; tete.splice(2, 2, { t: 'Identifiant', span: 2 });
  const enteteFusionne = releve(docx([tete, ligneDe(1, FICHE), ligneDe(2, AUTRE)]));
  rien(enteteFusionne);
  assert.equal(enteteFusionne.lignes.length, 0);
  assert.match(enteteFusionne.erreurs[0], /titre « Identifiant » sur une cellule fusionnée, tableau pas relevé/);
  // tableau dans une cellule (le faux mot de passe est dans le tableau intérieur)
  const imbrique = releve(docx([TITRES, ligneDe(1, FICHE), ['2', AUTRE.site, { t: AUTRE.identifiant, tableau: true }, MDP, AUTRE.connexion, AUTRE.mode, AUTRE.module, AUTRE.paiement, DESC, DESC]]));
  rien(imbrique);
  assert.match(imbrique.erreurs[0], /une cellule contient un tableau, ligne pas relevée/);
  // relevé partiel : « Word pas relu » à l'écran, écarts de la partie lue sans « ligne absente du Word », rien ne sort
  for (const p of [corpsFusionne, enteteFusionne, imbrique, court]) {
    const c = /** @type {any} */ (comparaisonWord(p, liste, AUJ));
    rien(c);
    assert.equal(c.relu, false);
    assert.equal(c.texte, 'Word pas relu');
    assert.match(c.raison, /^relevé partiel : tableau 1/);
    assert.ok(c.ecarts.every((e) => e.quoi !== 'ligne absente du Word'));
    const h = page(c);
    assert.match(h, /Word pas relu/);
    assert.doesNotMatch(h, /aucun écart/);
    assert.ok(!h.includes(MDP));
  }
  // relevé trafiqué avec une colonne mot de passe : ignorée par le serveur aussi, jamais renvoyée
  const trafique = { ...r, colonnes: [...r.colonnes, 'MDP'], lignes: r.lignes.map((l) => [...l, MDP]) };
  rien(comparaisonWord(trafique, liste, AUJ));
  // cellule gardée qui ressemble à un secret : masquée sur le PC
  const fuite = releve(docx([TITRES, ligneDe(1, FICHE, { mode: `mot de passe : ${MDP}` })]));
  rien(fuite);
});

test('COL14 Word : « Description » et « Description 2 » ne sont jamais lues ni comparées', () => {
  const liste = liste1();
  // ecartsWord sur l'extraction de l'outil (7 colonnes) : Description différente = aucun écart
  const ex = extractionWord(liste, { [liste[0].id]: 'Description de l’outil' });
  assert.deepEqual(ecartsWord([ex.colonnes, ...ex.lignes.map((l) => [...l.slice(0, 6), 'autre remarque dans le Word'])], ex), []);
  // Word de Franck : Description et Description 2 jamais dans le relevé
  const r = releve(docx([TITRES, ligneDe(1, FICHE)]));
  rien(r);
  assert.ok(!r.colonnes.some((c) => /description/i.test(c)));
  // relevé trafiqué avec des colonnes Description : jamais comparées ni renvoyées
  const avecDesc = { ...r, colonnes: [...r.colonnes, 'Description', 'description 2'], lignes: r.lignes.map((l) => [...l, 'remarque très différente', 'encore autre']) };
  const c = /** @type {any} */ (comparaisonWord(avecDesc, liste, AUJ));
  assert.deepEqual(c.ecarts, []);
  assert.ok(!JSON.stringify(c).includes('remarque très différente') && !JSON.stringify(c).includes('encore autre'));
});

test('COL14 Word : suivi des modifications, fusion vers le bas, Site vide et titres de section (relecture du 07/12)', () => {
  const liste = liste2();
  const vieux = (balise) => `<w:trPrChange w:id="1" w:author="x" w:date="2026-12-01T00:00:00Z"><w:trPr>${balise}</w:trPr></w:trPrChange>`;
  // grave 1 : en-tête avec un ancien gridBefore=1 et ligne avec un ancien gridAfter=1 (suivi des modifications) → refusés, rien ne sort
  const r1 = releve(docx([{ cellules: TITRES, trPr: vieux('<w:gridBefore w:val="1"/>') }, { cellules: ligneDe(1, FICHE), trPr: vieux('<w:gridAfter w:val="1"/>') }]));
  rien(r1);
  assert.equal(r1.lignes.length, 0);
  assert.match(r1.erreurs[0], /titres en suivi des modifications, tableau pas relevé/);
  const r2 = releve(docx([TITRES, ligneDe(1, FICHE), { cellules: ligneDe(2, AUTRE), trPr: vieux('<w:gridAfter w:val="1"/>') }]));
  rien(r2);
  assert.equal(r2.lignes.length, 1);
  assert.match(r2.erreurs[0], /tableau 1, ligne 3 : ligne en suivi des modifications/);
  // ligne supprimée ou insérée en suivi : pas relevée
  for (const m of ['<w:del w:id="2" w:author="x" w:date="2026-12-01T00:00:00Z"/>', '<w:ins w:id="3" w:author="x" w:date="2026-12-01T00:00:00Z"/>']) {
    const r = releve(docx([TITRES, { cellules: ligneDe(1, FICHE), trPr: m }]));
    rien(r);
    assert.equal(r.lignes.length, 0);
  }
  // tcPrChange (ancienne largeur de cellule) et cellIns : ligne refusée
  const cel = ligneDe(1, FICHE); cel[2] = { t: FICHE.identifiant, tcPr: '<w:tcPrChange w:id="4" w:author="x" w:date="2026-12-01T00:00:00Z"><w:tcPr><w:gridSpan w:val="2"/></w:tcPr></w:tcPrChange>' };
  const r3 = releve(docx([TITRES, cel]));
  rien(r3);
  assert.equal(r3.lignes.length, 0);
  const ins = ligneDe(1, FICHE); ins[3] = { t: MDP, tcPr: '<w:cellIns w:id="5" w:author="x" w:date="2026-12-01T00:00:00Z"/>' };
  assert.equal(releve(docx([TITRES, ins])).lignes.length, 0);
  // grave 2 : <w:vMerge/> sur Site et Identifiant = valeur de la cellule du dessus (même colonne)
  const suite = ligneDe(2, FICHE); suite[1] = { t: '', tcPr: '<w:vMerge/>' }; suite[2] = { t: '', tcPr: '<w:vMerge w:val="continue"/>' };
  const debut = ligneDe(1, FICHE); debut[1] = { t: FICHE.site, tcPr: '<w:vMerge w:val="restart"/>' };
  const r4 = releve(docx([TITRES, debut, suite]));
  rien(r4);
  assert.deepEqual(r4.erreurs, []);
  assert.equal(r4.lignes.length, 2);
  assert.equal(r4.lignes[1][0], r4.lignes[0][0], 'Site repris du dessus');
  assert.equal(r4.lignes[1][2], r4.lignes[0][2], 'Identifiant repris du dessus');
  assert.equal(r4.lignes[0][0], empreinteSite(FICHE.site, r4.sel));
  // fusion vers le bas sans ligne lue au-dessus : erreur
  const r5 = releve(docx([TITRES, suite]));
  rien(r5);
  assert.equal(r5.lignes.length, 0);
  assert.match(r5.erreurs[0], /fusionnée vers le bas sur la colonne « Site » sans ligne lue au-dessus/);
  // du texte mais un Site vide : erreur, jamais jetée en silence (jamais « aucun écart »)
  const r6 = releve(docx([TITRES, ligneDe(1, FICHE), ligneDe(2, AUTRE, { site: '' })]));
  rien(r6);
  assert.match(r6.erreurs[0], /tableau 1, ligne 3 : du texte mais pas de « Site »/);
  assert.equal(/** @type {any} */ (comparaisonWord(r6, liste1(), AUJ)).relu, false);
  // moyen 5 : titre de section d'une cellule fusionnée avant les titres (« Banques »), et sur toute la largeur après : sautés
  const r7 = releve(docx([[{ t: 'Banques', span: 10 }], TITRES, ligneDe(1, FICHE), [{ t: 'Assurances', span: 10 }], ligneDe(2, AUTRE)]));
  rien(r7);
  assert.deepEqual(r7.erreurs, []);
  assert.deepEqual(/** @type {any} */ (comparaisonWord(r7, liste, AUJ)).ecarts, []);
  assert.deepEqual(r7.positions, ['tableau 1, ligne 3', 'tableau 1, ligne 5']);
});
