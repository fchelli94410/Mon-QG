// COL14 (07/12/2026) : comparaison du Word de Franck « Collecte compta 2026 - sites et sources » avec l'outil (l'outil fait
// foi), branchée sur l'écran /sites. Le Word est relu par le robot du PC (pc/releve-word.mjs) : les 6 colonnes de l'outil ne
// sortent qu'en empreinte ; mot de passe et « Description » jamais lus en texte ; toute ligne douteuse (fusion, décalage,
// suivi des modifications, contenu alternatif, tableau imbriqué) refusée. Sans relevé lisible, complet, récent et non vide,
// l'écran dit « Word pas relu », jamais « aucun écart ». Chaque cas est joué avec la vraie forme du Word de Franck (N°, Site,
// Identifiant, MDP, Description) et avec la forme complète (6 colonnes de l'outil). Données FAUSSES. Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { ajouterSite, retirerSite, extractionWord, traiterSites, zipStocke, COLONNES, CLE_LISTE } from '../api/_sites.js';
import { ecartsWord, comparaisonWord, empreinteIdentifiant, empreinteSite, marqueClos, dateDe } from '../api/_comparaison_word.js';
import { releveDuWord, choisirWord, aColonneMdp, titreDeSection, cheminDansOneDrive } from '../pc/releve-word.mjs';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const LE = '2026-12-06T10:00:00.000Z', AUJ = '2026-12-07', QUAND = new Date('2026-12-07T07:30:00.000Z');
const FICHE = { site: 'Banque Fausse', connexion: 'https://banque-fausse.invalid/connexion', identifiant: 'faux.client@exemple.invalid', mode: 'code SMS', module: 'fci', paiement: 'compte courant faux' };
const AUTRE = { ...FICHE, site: 'Assurance Fausse', connexion: 'https://assurance-fausse.invalid/login', identifiant: 'client-faux-42' };
const MDP = 'FauxMdp-Zz9876', ID_WORD = 'autre.identifiant@exemple.invalid', DESC = 'remarque de Franck (fausse)';
const liste1 = () => /** @type {any} */ (ajouterSite([], FICHE, LE)).liste;
const liste2 = () => /** @type {any} */ (ajouterSite(liste1(), AUTRE, LE)).liste;

// --- fabricant de Word : cellule = texte ou { t, span, tableau, tcPr, xml } ; ligne = cellules, { cellules, avant, apres, trPr } ou { brut }
const xe = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const tc = (c) => {
  const o = typeof c === 'string' ? { t: c } : c;
  return `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/>${o.span ? `<w:gridSpan w:val="${o.span}"/>` : ''}${o.tcPr || ''}</w:tcPr>${o.tableau ? `<w:tbl><w:tr><w:tc><w:p><w:r><w:t>${xe(MDP)}</w:t></w:r></w:p></w:tc></w:tr></w:tbl>` : ''}${o.xml ?? `<w:p><w:r><w:t xml:space="preserve">${xe(o.t || '')}</w:t></w:r></w:p>`}</w:tc>`;
};
const tr = (l) => {
  if (l.brut) return l.brut;
  const o = Array.isArray(l) ? { cellules: l } : l;
  const pr = (o.avant ? `<w:gridBefore w:val="${o.avant}"/>` : '') + (o.apres ? `<w:gridAfter w:val="${o.apres}"/>` : '') + (o.trPr || '');
  return `<w:tr>${pr ? `<w:trPr>${pr}</w:trPr>` : ''}${o.cellules.map(tc).join('')}</w:tr>`;
};
const docx = (...tableaux) => zipStocke([{ nom: 'word/document.xml', donnees: Buffer.from(`<?xml version="1.0"?><w:document xmlns:w="x" xmlns:mc="y"><w:body>${tableaux.map((t) => `<w:tbl><w:tblPr/>${t.map(tr).join('')}</w:tbl><w:p/>`).join('')}</w:body></w:document>`, 'utf8') }]);

// deux formes : la vraie du Word de Franck (5 colonnes) et la complète (titres en casse et espaces libres, MDP, Description 2)
const FORMES = {
  vraie: { titres: ['N°', 'Site', 'Identifiant', 'MDP', 'Description'], ligne: (n, s, o = {}) => [String(n), o.site ?? s.site, o.identifiant ?? s.identifiant, o.mdp ?? MDP, DESC] },
  complete: {
    titres: ['N°', 'site', 'IDENTIFIANT', 'MDP', 'Adresse  de connexion', 'Mode de connexion', 'module concerné', 'Source de paiement', 'Description', 'Description 2'],
    ligne: (n, s, o = {}) => [String(n), o.site ?? s.site, o.identifiant ?? s.identifiant, o.mdp ?? MDP, s.connexion, o.mode ?? s.mode, s.module, s.paiement, DESC, `${DESC} 2`]
  }
};
const NON_COMPAREES = ['Adresse de connexion', 'Mode de connexion', 'Module concerné', 'Source de paiement'];
const releve = (buf, o = {}) => releveDuWord(buf, { fichier: 'C:\\Users\\x\\OneDrive\\Bureau\\Collecte compta 2026 - sites et sources v16.docx', dateFichier: new Date('2026-12-06T18:05:00Z'), quand: QUAND, ...o });
const page = (word) => {
  const ctx = { globalThis: {} };
  vm.runInNewContext(lire('public/sites.js'), ctx);
  return ctx.globalThis.QGSites.html({ colonnes: COLONNES.map(([cle, titre]) => ({ cle, titre })), modules: ['fci'], sites: [], casesSansSite: 0, word });
};
// rien ne sort : ni mot de passe, ni Description, ni identifiant en clair ; dans un relevé, ni site ni autre valeur en clair,
// ni l'empreinte du mot de passe
const EN_CLAIR = [FICHE.site, AUTRE.site, FICHE.connexion, AUTRE.connexion, FICHE.mode, FICHE.paiement, 'Box Fausse'];
const rien = (o) => {
  const j = JSON.stringify(o);
  assert.ok(!j.includes(MDP), 'aucun mot de passe');
  assert.ok(!j.includes('remarque de Franck'), 'aucune Description');
  for (const v of [FICHE.identifiant, AUTRE.identifiant, ID_WORD, 'box-faux']) assert.ok(!j.toLowerCase().includes(v), `aucun identifiant en clair (${v})`);
  if (o && o.sel) {
    for (const v of EN_CLAIR) assert.ok(!j.toLowerCase().includes(v.toLowerCase()), `aucune valeur en clair dans le relevé (${v})`);
    for (const e of [empreinteIdentifiant(MDP, o.sel), empreinteSite(MDP, o.sel)]) assert.ok(!j.includes(e), 'aucune empreinte du mot de passe');
  }
};

for (const [nom, F] of Object.entries(FORMES)) {
  test(`COL14 Word (${nom}) : un écart est signalé sans la valeur du Word, l’outil fait foi`, () => {
    const liste = liste1();
    const r = releve(docx([F.titres, F.ligne(1, FICHE, { mode: 'mode changé à la main', identifiant: ID_WORD })]));
    rien(r);
    assert.deepEqual(r.erreurs, []);
    assert.deepEqual(r.positions, ['tableau 1, ligne 2']);
    const c = /** @type {any} */ (comparaisonWord(r, liste, AUJ));
    rien(c);
    assert.equal(c.relu, true);
    assert.deepEqual(c.ecarts.map((e) => e.colonne), nom === 'vraie' ? ['Identifiant'] : ['Identifiant', 'Mode de connexion']);
    assert.ok(c.ecarts.every((e) => e.quoi === 'différent de l’outil (l’outil fait foi)' && !('word' in e)));
    assert.deepEqual(c.nonComparees, nom === 'vraie' ? NON_COMPAREES : []);
    const h = page(c);
    assert.match(h, new RegExp(`${c.ecarts.length} écart\\(s\\) avec l’outil`));
    if (nom === 'vraie') assert.match(h, /Colonnes non comparées \(absentes du Word\) : Adresse de connexion, Mode de connexion, Module concerné, Source de paiement/);
    // ligne en plus dans le Word : dite par sa place, jamais par son nom (le nom peut contenir un secret)
    const rAutre = releve(docx([F.titres, F.ligne(1, FICHE, { site: `Banque Fausse (${MDP})` })]));
    rien(rAutre);
    const autre = /** @type {any} */ (comparaisonWord(rAutre, liste, AUJ));
    rien(autre);
    assert.deepEqual(autre.ecarts.map((e) => e.quoi), ['tableau 1, ligne 2 absente de l’outil', 'ligne absente du Word']);
    // relevé trafiqué (valeurs en clair, place trafiquée) : rien renvoyé
    const clair = { ...rAutre, lignes: rAutre.lignes.map((l) => l.map((v) => (v == null ? v : ID_WORD))), positions: ['<b>x</b>'] };
    const cc = /** @type {any} */ (comparaisonWord(clair, liste, AUJ));
    rien(cc);
    assert.equal(cc.ecarts[0].quoi, 'une ligne du Word absente de l’outil');
  });

  test(`COL14 Word (${nom}) : « aucun écart » seulement si tout le Word est relu (tableaux, titres répétés, casse, clos, doublons)`, () => {
    let liste = liste2();
    liste = /** @type {any} */ (ajouterSite(liste, { ...AUTRE, site: 'Box Fausse', identifiant: 'box-faux' }, LE)).liste;
    liste = /** @type {any} */ (retirerSite(liste, liste[2].id, 'résilié (faux)', LE)).liste; // « Box Fausse (compte clos le …) » dans l'outil
    liste = [...liste, { ...liste[0], id: 'double' }]; // même nom deux fois (aucun perdu)
    const box = { ...AUTRE, site: 'Box Fausse (compte clos)', identifiant: 'BOX-FAUX' };
    const r = releve(docx(
      [F.titres, F.ligne(1, FICHE, { site: 'BANQUE  fausse', mode: 'Code sms' }), F.titres, F.ligne(2, FICHE)],
      [[{ t: 'Assurances', span: F.titres.length }], F.titres, F.ligne(3, AUTRE), F.ligne(4, box), ['5', '', '', '', '', '', '', '', '', ''].slice(0, F.titres.length)]
    ));
    rien(r);
    assert.deepEqual(r.erreurs, []);
    assert.equal(r.lignes.length, 4, 'titres répétés, titre de section et ligne avec seulement un N° sautés');
    assert.deepEqual(r.clos, [false, false, false, true]);
    const c = /** @type {any} */ (comparaisonWord(r, liste, AUJ));
    assert.equal(c.relu, true);
    assert.deepEqual(c.ecarts, []);
    const h = page(c);
    assert.match(h, /aucun écart avec l’outil/);
    assert.match(h, /Collecte compta 2026 - sites et sources v16\.docx/);
    assert.match(h, /enregistré le 06\/12\/2026 19:05 \(heure de Paris\)/);
    assert.match(h, /relu le 07\/12\/2026 08:30 \(heure de Paris\)/);
    // un doublon de moins dans le Word : signalé une fois, l'autre gardé
    const moins = /** @type {any} */ (comparaisonWord(releve(docx([F.titres, F.ligne(1, FICHE), F.ligne(3, AUTRE), F.ligne(4, box)])), liste, AUJ));
    assert.deepEqual(moins.ecarts.map((e) => `${e.site}|${e.quoi}`), ['Banque Fausse|ligne absente du Word']);
    // M3 : clos dans l'outil mais ouvert dans le Word, et ouvert dans l'outil mais clos dans le Word : écart dans les deux sens
    const sens = /** @type {any} */ (comparaisonWord(releve(docx([F.titres, F.ligne(1, FICHE), F.ligne(2, FICHE), F.ligne(3, AUTRE, { site: 'Assurance Fausse - clos le 01/11' }), F.ligne(4, { ...box, site: 'Box Fausse' })])), liste, AUJ));
    assert.deepEqual(sens.ecarts.map((e) => `${e.site}|${e.quoi}`), ['Assurance Fausse|compte ouvert dans l’outil, clos dans le Word (l’outil fait foi)', 'Box Fausse (compte clos le 2026-12-06)|compte clos dans l’outil, ouvert dans le Word (l’outil fait foi)']);
  });
}

test('COL14 Word : vraie forme à 5 colonnes = colonnes non comparées, ni erreur ni écart ; Site et Identifiant obligatoires', () => {
  const court = releve(docx([FORMES.vraie.titres, FORMES.vraie.ligne(1, FICHE)]));
  rien(court);
  assert.deepEqual(court.erreurs, []);
  assert.deepEqual(court.nonComparees, NON_COMPAREES);
  const c = /** @type {any} */ (comparaisonWord(court, liste1(), AUJ));
  assert.equal(c.relu, true);
  assert.deepEqual(c.ecarts, [], 'aucun faux écart « colonne absente »');
  assert.match(page(c), /aucun écart avec l’outil/);
  // tableau sans « Identifiant » (renommé) ou sans « Site » : pas relevé (jamais un faux « aucun écart »)
  const sansId = releve(docx([['N°', 'Site', 'Login', 'MDP', 'Description'], ['1', FICHE.site, FICHE.identifiant, MDP, DESC]]));
  rien(sansId);
  assert.match(sansId.erreurs[0], /pas de colonne « Identifiant », tableau pas relevé/);
  assert.equal(/** @type {any} */ (comparaisonWord(sansId, liste1(), AUJ)).relu, false);
  assert.match(releve(docx([['N°', 'Identifiant', 'MDP'], ['1', FICHE.identifiant, MDP]])).erreurs[0], /pas de colonne « Site », tableau pas relevé/);
  // texte déplacé (w:moveFrom) jamais compté deux fois
  const deplace = FORMES.vraie.ligne(1, FICHE); deplace[1] = { xml: `<w:p><w:moveFrom w:id="1"><w:r><w:t>${FICHE.site}</w:t></w:r></w:moveFrom><w:moveTo w:id="2"><w:r><w:t>${FICHE.site}</w:t></w:r></w:moveTo></w:p>` };
  assert.deepEqual(/** @type {any} */ (comparaisonWord(releve(docx([FORMES.vraie.titres, deplace])), liste1(), AUJ)).ecarts, []);
});

test('COL14 Word : Word absent, illisible, ancien, futur, vide ou partiel = « Word pas relu », jamais « aucun écart »', async () => {
  const liste = liste1(), bon = releve(docx([FORMES.vraie.titres, FORMES.vraie.ligne(1, FICHE)]));
  const cas = [null, undefined, { version: 3, jour: AUJ, erreur: 'aucun Word trouvé sur le PC' }, { lu: 'x', colonnes: ['Site'], lignes: [] }, { ...bon, sel: 'abc' }, { ...bon, version: 2 }, { ...bon, erreurs: 'aucune' }, { ...bon, jour: '2026-12-09' }];
  for (const r of cas) {
    const c = /** @type {any} */ (comparaisonWord(r, liste, AUJ));
    assert.equal(c.relu, false);
    assert.equal(c.texte, 'Word pas relu');
    assert.ok(!c.ecarts);
    assert.match(page(c), /Word pas relu/);
    assert.doesNotMatch(page(c), /aucun écart/);
  }
  assert.match(page(undefined), /Word pas relu/, 'réponse sans champ word : pas relu');
  // relevé à 0 ligne (titres seuls)
  const vide = /** @type {any} */ (comparaisonWord(releve(docx([FORMES.vraie.titres])), liste, AUJ));
  assert.equal(vide.relu, false);
  assert.match(vide.raison, /aucune ligne de site relevée/);
  // relevé de plus de 8 jours
  assert.equal(/** @type {any} */ (comparaisonWord(bon, liste, '2026-12-15')).relu, true, '8 jours : encore bon');
  const vieux = /** @type {any} */ (comparaisonWord(bon, liste, '2026-12-16'));
  assert.equal(vieux.texte, 'Word pas relu (relevé du 07/12)');
  assert.doesNotMatch(page(vieux), /aucun écart/);
  // op `sites`
  const base = { guard: () => true, lire: async (k) => (k === CLE_LISTE ? { sites: liste, version: 1 } : null), ecrire: async () => {}, aujourdhui: () => AUJ };
  const appel = async (extra) => { let corps = null; await traiterSites({ method: 'GET', url: '/api/home?op=sites' }, {}, { ...base, send: (_r, _c, j) => { corps = j; }, ...extra }); return /** @type {any} */ (corps); };
  assert.equal((await appel({ releveWord: async () => null })).word.texte, 'Word pas relu');
  assert.equal((await appel({})).word.relu, false);
  assert.equal((await appel({ jetonServeur: async () => null })).word.raison, 'OneDrive non joignable');
  assert.equal((await appel({ releveWord: async () => { throw new Error('panne'); } })).word.relu, false);
  const ok = await appel({ releveWord: async () => bon });
  assert.equal(ok.word.relu, true);
  assert.deepEqual(ok.word.ecarts, []);
  // choix du Word : même Word que pc/coffre.mjs, le plus récent, sans plafond ; sans colonne MDP = signalé
  const f = (chemin, version, date = 0) => ({ chemin, version, date });
  const choix = choisirWord([f('Collecte compta 2026 - sites et sources.docx', 0, 9), f('… v15.docx', 15), f('… v16.docx', 16), f('… v20.xlsx', 20)], () => true);
  assert.equal(choix.choisi && choix.choisi.chemin, '… v16.docx');
  const sans = choisirWord([f('… v16.docx', 16), f('… v17.docx', 17)], (c) => !c.includes('v17'));
  assert.deepEqual([sans.choisi, sans.sansMdp], [null, '… v17.docx']);
  assert.deepEqual(choisirWord([f('Collecte compta 2026 - sites et sources.docx', 0)], () => true), { choisi: null, sansMdp: null });
  assert.equal(aColonneMdp(docx([FORMES.vraie.titres, FORMES.vraie.ligne(1, FICHE)])), true);
  assert.equal(aColonneMdp(docx([['Site', 'Identifiant', 'Description'], [FICHE.site, FICHE.identifiant, DESC]])), false);
});

for (const [nom, F] of Object.entries(FORMES)) {
  test(`COL14 Word (${nom}) : le mot de passe ne sort jamais (fusions, décalages, contenu alternatif, tableau imbriqué)`, () => {
    const liste = liste2(), T = F.titres, n = T.length;
    const sansMdp = (l) => l.filter((_, i) => i !== 3); // cellule MDP supprimée
    const partiels = [];
    const verifie = (r, motif, lignes = 0) => { rien(r); assert.equal(r.lignes.length, lignes, motif.source); assert.ok(r.erreurs.some((e) => motif.test(e)), `${motif.source} : ${r.erreurs.join(' | ')}`); partiels.push(r); };
    // corps fusionné : Identifiant sur 2 colonnes (Identifiant + MDP)
    const fus = F.ligne(2, AUTRE); fus.splice(2, 2, { t: MDP, span: 2 });
    verifie(releve(docx([T, F.ligne(1, FICHE), fus])), /ligne 3 : cellule fusionnée sur la colonne « Identifiant »/, 1);
    // fusion seulement sur des colonnes laissées (MDP + Description en fin de forme vraie, Description + Description 2 en complète)
    const laissee = F.ligne(1, FICHE); laissee.splice(n - 2, 2, { t: `${MDP} ${DESC}`, span: 2 });
    if (nom === 'vraie') laissee.splice(2, 1, FICHE.identifiant);
    const rl = releve(docx([T, laissee]));
    rien(rl);
    if (nom === 'complete') { assert.deepEqual(rl.erreurs, []); assert.deepEqual(/** @type {any} */ (comparaisonWord(rl, liste1(), AUJ)).ecarts, []); }
    // ligne trop courte (cellule MDP supprimée)
    verifie(releve(docx([T, sansMdp(F.ligne(1, FICHE))])), new RegExp(`${n - 1} colonnes au lieu de ${n}`));
    // cellule supprimée « décaler à gauche » : gridAfter=1, même total que les titres → refusée (le MDP serait sous Identifiant)
    verifie(releve(docx([T, { apres: 1, cellules: sansMdp(F.ligne(1, FICHE)).map((v, i) => (i === 2 ? MDP : v)) }])), /cellules décalées/);
    // gridBefore=1 : refusée aussi
    verifie(releve(docx([T, { avant: 1, cellules: F.ligne(1, FICHE).slice(1) }])), /cellules décalées/);
    // en-tête fusionné : « Identifiant » couvre Identifiant + MDP → tout le tableau pas relevé
    const tete = [...T]; tete.splice(2, 2, { t: 'Identifiant', span: 2 });
    verifie(releve(docx([tete, F.ligne(1, FICHE)])), /titre « Identifiant » sur une cellule fusionnée, tableau pas relevé/);
    // tableau dans une cellule
    const imb = F.ligne(1, FICHE); imb[2] = { t: FICHE.identifiant, tableau: true };
    verifie(releve(docx([T, imb])), /une cellule contient un tableau/);
    // ligne d'une cellule sur toute la largeur avec un tableau dedans : refusée (pas sautée)
    verifie(releve(docx([T, F.ligne(1, FICHE), [{ t: 'Section', span: n, tableau: true }]])), /ligne d’une cellule avec un tableau/, 1);
    // mc:AlternateContent autour des cellules (Choice et Fallback comptés deux fois) : ligne refusée
    const cel = F.ligne(1, FICHE).map(tc).join('');
    verifie(releve(docx([T, { brut: `<w:tr><mc:AlternateContent><mc:Choice Requires="w14">${cel}</mc:Choice><mc:Fallback>${cel}</mc:Fallback></mc:AlternateContent></w:tr>` }])), /contenu alternatif/);
    // mc:AlternateContent autour des lignes : tableau refusé
    const lg = tr(F.ligne(1, FICHE));
    verifie(releve(docx([T, { brut: `<mc:AlternateContent><mc:Choice Requires="w14">${lg}</mc:Choice><mc:Fallback>${lg}</mc:Fallback></mc:AlternateContent>` }])), /contenu alternatif \(mc:AlternateContent\) entre les lignes, tableau pas relevé/);
    // Site et Identifiant vides mais MDP ou Description remplis : signalé sans lire le texte
    verifie(releve(docx([T, F.ligne(1, FICHE), F.ligne(2, FICHE, { site: '', identifiant: '' }).map((v, i) => (nom === 'complete' && i > 3 && i < 8 ? '' : v))])), /du texte dans une autre colonne mais ni « Site » ni « Identifiant »/, 1);
    // relevé partiel : « Word pas relu », écarts de la partie lue sans « ligne absente du Word », rien ne sort
    for (const p of partiels) {
      const c = /** @type {any} */ (comparaisonWord(p, liste, AUJ));
      rien(c);
      assert.equal(c.relu, false);
      assert.match(c.raison, /^relevé partiel : tableau 1/);
      assert.ok(c.ecarts.every((e) => e.quoi !== 'ligne absente du Word'));
      const h = page(c);
      assert.match(h, /Word pas relu/);
      assert.doesNotMatch(h, /aucun écart/);
      assert.ok(!h.includes(MDP));
    }
  });

  test(`COL14 Word (${nom}) : suivi des modifications et fusion vers le bas`, () => {
    const T = F.titres;
    const vieux = (balise) => `<w:trPrChange w:id="1" w:author="x" w:date="2026-12-01T00:00:00Z"><w:trPr>${balise}</w:trPr></w:trPrChange>`;
    // en-tête avec un ancien gridBefore=1 et ligne avec un ancien gridAfter=1 → refusés, rien ne sort
    const r1 = releve(docx([{ cellules: T, trPr: vieux('<w:gridBefore w:val="1"/>') }, { cellules: F.ligne(1, FICHE), trPr: vieux('<w:gridAfter w:val="1"/>') }]));
    rien(r1);
    assert.equal(r1.lignes.length, 0);
    assert.match(r1.erreurs[0], /titres en suivi des modifications/);
    const r2 = releve(docx([T, F.ligne(1, FICHE), { cellules: F.ligne(2, AUTRE), trPr: vieux('<w:gridAfter w:val="1"/>') }]));
    rien(r2);
    assert.equal(r2.lignes.length, 1);
    assert.match(r2.erreurs[0], /tableau 1, ligne 3 : ligne en suivi des modifications/);
    for (const m of ['<w:del w:id="2" w:author="x" w:date="2026-12-01T00:00:00Z"/>', '<w:ins w:id="3" w:author="x" w:date="2026-12-01T00:00:00Z"/>']) {
      const r = releve(docx([T, { cellules: F.ligne(1, FICHE), trPr: m }]));
      rien(r);
      assert.equal(r.lignes.length, 0);
    }
    const cel = F.ligne(1, FICHE); cel[2] = { t: FICHE.identifiant, tcPr: '<w:tcPrChange w:id="4" w:author="x" w:date="2026-12-01T00:00:00Z"><w:tcPr><w:gridSpan w:val="2"/></w:tcPr></w:tcPrChange>' };
    const r3 = releve(docx([T, cel]));
    rien(r3);
    assert.equal(r3.lignes.length, 0);
    const ins = F.ligne(1, FICHE); ins[3] = { t: MDP, tcPr: '<w:cellIns w:id="5" w:author="x" w:date="2026-12-01T00:00:00Z"/>' };
    assert.equal(releve(docx([T, ins])).lignes.length, 0);
    // <w:vMerge/> sur Site et Identifiant = valeur de la cellule du dessus
    const suite = F.ligne(2, FICHE); suite[1] = { t: '', tcPr: '<w:vMerge/>' }; suite[2] = { t: '', tcPr: '<w:vMerge w:val="continue"/>' };
    const debut = F.ligne(1, FICHE); debut[1] = { t: FICHE.site, tcPr: '<w:vMerge w:val="restart"/>' };
    const r4 = releve(docx([T, debut, suite]));
    rien(r4);
    assert.deepEqual(r4.erreurs, []);
    assert.equal(r4.lignes[1][0], r4.lignes[0][0], 'Site repris du dessus');
    assert.equal(r4.lignes[1][2], r4.lignes[0][2], 'Identifiant repris du dessus');
    assert.equal(r4.lignes[0][0], empreinteSite(FICHE.site, r4.sel));
    // fusion vers le bas sans ligne au-dessus, ou juste après une ligne de titres répétée : erreur
    for (const t of [[T, suite], [T, debut, T, suite]]) {
      const r = releve(docx(t));
      rien(r);
      assert.match(r.erreurs[0], /fusionnée vers le bas sur la colonne « Site » sans ligne lue au-dessus/);
    }
    // du texte mais un Site vide : erreur
    const r6 = releve(docx([T, F.ligne(1, FICHE), F.ligne(2, AUTRE, { site: '' })]));
    rien(r6);
    assert.match(r6.erreurs[0], /tableau 1, ligne 3 : du texte mais pas de « Site »/);
  });
}

test('COL14 Word : « Description » et « Description 2 » ne sont jamais lues ni comparées', () => {
  const liste = liste1();
  const ex = extractionWord(liste, { [liste[0].id]: 'Description de l’outil' });
  assert.deepEqual(ecartsWord([ex.colonnes, ...ex.lignes.map((l) => [...l.slice(0, 6), 'autre remarque dans le Word'])], ex), []);
  for (const F of Object.values(FORMES)) {
    const r = releve(docx([F.titres, F.ligne(1, FICHE)]));
    rien(r);
    assert.ok(!r.colonnes.some((c) => /description/i.test(c)));
    const avecDesc = { ...r, colonnes: [...r.colonnes, 'Description', 'description 2'], lignes: r.lignes.map((l) => [...l, 'remarque très différente', 'encore autre']) };
    const c = /** @type {any} */ (comparaisonWord(avecDesc, liste, AUJ));
    assert.deepEqual(c.ecarts, []);
    assert.ok(!JSON.stringify(c).includes('remarque très différente') && !JSON.stringify(c).includes('encore autre'));
  }
});

test('COL14 Word (4e relecture) : ligne d’une cellule décalée refusée, ligne pleine largeur comptée, tableau en contenu alternatif refusé', () => {
  const T = FORMES.vraie.titres, L = FORMES.vraie.ligne, liste = liste2();
  // G1 : une cellule de 2 colonnes + gridAfter=3 (total 5 comme les titres) : pas un titre de section → refusée
  const g1 = releve(docx([T, L(1, FICHE), { apres: 3, cellules: [{ t: AUTRE.site, span: 2 }] }]));
  rien(g1);
  assert.match(g1.erreurs[0], /tableau 1, ligne 3 : cellules décalées/);
  const c1 = /** @type {any} */ (comparaisonWord(g1, liste, AUJ));
  assert.equal(c1.relu, false);
  assert.doesNotMatch(page(c1), /aucun écart/);
  // M3 (inversé en 5e relecture) : toute ligne pleine largeur qui n'est pas un titre de section connu est comptée, au-dessus
  // des titres aussi ; « Assurances » est sauté ; le Word n'est alors PAS relu (jamais « aucun écart »)
  const m3 = releve(docx([[{ t: 'Note 2026 : voir x@y.invalid', span: 5 }], T, L(1, FICHE), [{ t: 'Assurances', span: 5 }], L(2, AUTRE), [{ t: `${MDP} 12 rue Fausse`, span: 5 }]]));
  rien(m3);
  assert.deepEqual(m3.erreurs, []);
  assert.equal(m3.unesCellules, 2);
  const c3 = /** @type {any} */ (comparaisonWord(m3, liste, AUJ));
  assert.equal(c3.relu, false);
  assert.match(c3.raison, /2 ligne\(s\) d’une cellule à vérifier dans le Word/);
  assert.doesNotMatch(page(c3), /aucun écart/);
  // M2 : tableau de premier niveau dans un mc:AlternateContent (zone de texte) : refusé, jamais relu deux fois
  const tbl = `<w:tbl>${[T, L(1, FICHE)].map(tr).join('')}</w:tbl>`;
  const m2 = releve(zipStocke([{ nom: 'word/document.xml', donnees: Buffer.from(`<?xml version="1.0"?><w:document xmlns:w="x" xmlns:mc="y"><w:body><w:p><w:r><mc:AlternateContent><mc:Choice Requires="wps">${tbl}</mc:Choice><mc:Fallback>${tbl}</mc:Fallback></mc:AlternateContent></w:r></w:p></w:body></w:document>`, 'utf8') }]));
  rien(m2);
  assert.equal(m2.lignes.length, 0);
  assert.deepEqual(m2.erreurs, ['tableau 1 : contenu alternatif, tableau pas relevé', 'tableau 2 : contenu alternatif, tableau pas relevé']);
  // texte masqué (w:vanish) à côté de texte visible : jamais compté
  const cache = L(1, FICHE); cache[1] = { xml: `<w:p><w:r><w:rPr><w:vanish/></w:rPr><w:t>${MDP}</w:t></w:r><w:r><w:t>${FICHE.site}</w:t></w:r></w:p>` };
  const rv = releve(docx([T, cache]));
  rien(rv);
  assert.deepEqual(/** @type {any} */ (comparaisonWord(rv, liste1(), AUJ)).ecarts, []);
});

test('COL14 Word (4e relecture) : date de clôture comparée, doublons appariés par statut, relevé incohérent refusé', () => {
  const T = FORMES.vraie.titres, L = FORMES.vraie.ligne;
  let liste = /** @type {any} */ (ajouterSite(liste1(), { ...AUTRE, site: 'Box Fausse', identifiant: 'box-faux' }, LE)).liste;
  liste = /** @type {any} */ (retirerSite(liste, liste[1].id, 'résilié (faux)', LE)).liste; // clos le 2026-12-06 dans l'outil
  const box = (site) => L(2, { ...AUTRE, site, identifiant: 'box-faux' });
  // même date (écrite en JJ/MM/AAAA) : aucun écart ; la date part dans le relevé
  const meme = releve(docx([T, L(1, FICHE), box('Box Fausse (compte clos le 06/12/2026)')]));
  rien(meme);
  assert.deepEqual(meme.clos, [false, '2026-12-06']);
  assert.deepEqual(/** @type {any} */ (comparaisonWord(meme, liste, AUJ)).ecarts, []);
  // autre date : écart
  const autre = /** @type {any} */ (comparaisonWord(releve(docx([T, L(1, FICHE), box('Box Fausse - compte clos le 2026-11-01')])), liste, AUJ));
  assert.deepEqual(autre.ecarts.map((e) => `${e.quoi}|${e.word}|${e.outil}`), ['date de clôture différente de l’outil (l’outil fait foi)|2026-11-01|2026-12-06']);
  // sans date dans le Word : pas d'écart, « date de clôture non comparée » affichée
  const sansDate = /** @type {any} */ (comparaisonWord(releve(docx([T, L(1, FICHE), box('Box Fausse (compte clos)')])), liste, AUJ));
  assert.deepEqual(sansDate.ecarts, []);
  assert.deepEqual(sansDate.datesNonComparees, ['Box Fausse (compte clos le 2026-12-06)']);
  assert.match(page(sansDate), /Date de clôture non comparée \(absente du Word\) : Box Fausse \(compte clos le 2026-12-06\)/);
  // doublons : un « Box Fausse » ouvert et un clos dans l'outil, le Word les donne dans l'autre ordre → appariés par statut
  const ouvert = { ...liste[1], id: 'ouvert', clos: undefined };
  const r = releve(docx([T, L(1, FICHE), box('Box Fausse (compte clos le 06/12/2026)'), box('Box Fausse')]));
  assert.deepEqual(/** @type {any} */ (comparaisonWord(r, [liste[0], ouvert, liste[1]], AUJ)).ecarts, []);
  // relevé où Site ou Identifiant est dit « non comparé » : refusé
  const faux = /** @type {any} */ (comparaisonWord({ ...meme, nonComparees: ['Identifiant'] }, liste, AUJ));
  assert.equal(faux.relu, false);
  assert.match(faux.raison, /non valide/);
});

test('COL14 Word (5e relecture) : lignes d’une cellule, titres de section, tableau sans titres, texte masqué', () => {
  const T = FORMES.vraie.titres, L = FORMES.vraie.ligne, liste = liste1();
  // 1 et 2 : « Qonto pro perso franck » (pas un titre de section connu) → comptée → Word pas relu, jamais « aucun écart »
  const r1 = releve(docx([T, L(1, FICHE), [{ t: 'Qonto pro perso franck', span: 5 }]]));
  rien(r1);
  assert.equal(r1.unesCellules, 1);
  const c1 = /** @type {any} */ (comparaisonWord(r1, liste, AUJ));
  assert.equal(c1.relu, false);
  assert.equal(c1.raison, 'relevé partiel : 1 ligne(s) d’une cellule à vérifier dans le Word');
  assert.deepEqual(c1.ecarts, []);
  assert.match(page(c1), /Word pas relu/);
  assert.doesNotMatch(page(c1), /aucun écart/);
  // 2 : liste fermée de titres de section (accents, casse et « : » final libres) ; ligne vide sautée
  for (const s of ['Banques', 'ASSURANCES :', 'Énergie', 'énergie', 'Impôts', 'Téléphonie']) assert.ok(titreDeSection(s), s);
  for (const s of ['Qonto pro perso franck', 'Banque Fausse', 'Divers 2026']) assert.ok(!titreDeSection(s), s);
  const r2 = releve(docx([[{ t: 'Banques', span: 5 }], T, L(1, FICHE), [{ t: 'Énergie :', span: 5 }], [{ t: '', span: 5 }]]));
  assert.equal(r2.unesCellules, 0);
  assert.equal(/** @type {any} */ (comparaisonWord(r2, liste, AUJ)).relu, true);
  // 4 : au-dessus des titres, même règle
  const r4 = releve(docx([[{ t: 'Qonto pro perso franck', span: 5 }], T, L(1, FICHE)]));
  assert.equal(r4.unesCellules, 1);
  assert.equal(/** @type {any} */ (comparaisonWord(r4, liste, AUJ)).relu, false);
  // 3 : tableau sans ligne de titres reconnue (une colonne « Qonto franck@x.fr ») : ignoré, ni erreur ni compte
  const r3 = releve(docx([['Qonto franck@x.fr'], ['Autre note 12']], [T, L(1, FICHE)]));
  assert.deepEqual(r3.erreurs, []);
  assert.equal(r3.unesCellules, 0);
  assert.equal(/** @type {any} */ (comparaisonWord(r3, liste, AUJ)).relu, true);
  // 5 : cellule dont le texte est seulement masqué : refusée (Site), comptée (ligne d'une cellule), jamais vide
  const masque = (s) => ({ xml: `<w:p><w:r><w:rPr><w:vanish/></w:rPr><w:t>${s}</w:t></w:r></w:p>` });
  const l5 = L(2, FICHE); l5[1] = masque('Site Cache');
  const r5 = releve(docx([T, L(1, FICHE), l5]));
  rien(r5);
  assert.deepEqual(r5.erreurs, ['tableau 1, ligne 3 : texte seulement masqué dans la colonne « Site », ligne pas relevée']);
  assert.equal(/** @type {any} */ (comparaisonWord(r5, liste, AUJ)).relu, false);
  const r5b = releve(docx([T, L(1, FICHE), [{ ...masque('Banques cachées'), span: 5 }]]));
  assert.equal(r5b.unesCellules, 1);
  // 7 : w:vanish w:val="off" = texte visible
  const l7 = L(1, FICHE); l7[1] = { xml: `<w:p><w:r><w:rPr><w:vanish w:val="off"/></w:rPr><w:t>${FICHE.site}</w:t></w:r></w:p>` };
  const c7 = /** @type {any} */ (comparaisonWord(releve(docx([T, l7])), liste, AUJ));
  assert.equal(c7.relu, true);
  assert.deepEqual(c7.ecarts, []);
});

test('COL14 Word (5e relecture) : clôture dans la marque de fin seulement, dates, relevé mal formé, Word modifié depuis', () => {
  // 6 : « Le Clos Le Pin » n'est pas clos ; la marque de fin l'est
  assert.deepEqual(marqueClos('Le Clos Le Pin'), { clos: false, le: null });
  assert.deepEqual(marqueClos('Compte clos Fausse'), { clos: false, le: null });
  assert.deepEqual(marqueClos('Le Clos Le Pin (compte clos le 06/12/2026)'), { clos: true, le: '2026-12-06' });
  const liste = liste1(), T = FORMES.vraie.titres, L = FORMES.vraie.ligne;
  const pin = /** @type {any} */ (ajouterSite(liste, { ...AUTRE, site: 'Le Clos Le Pin' }, LE)).liste;
  const rp = releve(docx([T, L(1, FICHE), L(2, { ...AUTRE, site: 'Le Clos Le Pin' })]));
  assert.deepEqual(/** @type {any} */ (comparaisonWord(rp, pin, AUJ)).ecarts, []);
  // 10 : formats de date
  for (const d of ['06.12.2026', '06/12/26', '2026/12/06', '6 décembre 2026', '6 decembre 2026', '06/12/2026', '2026-12-06']) assert.equal(dateDe(`compte clos le ${d}`), '2026-12-06', d);
  assert.equal(dateDe('31/02/2026'), null);
  assert.equal(marqueClos('Box (compte clos le 6 décembre 2026)').le, '2026-12-06');
  // 8 : ligne de mauvaise longueur, Site ou Identifiant null : pas relu
  const bon = releve(docx([T, L(1, FICHE)]));
  assert.equal(/** @type {any} */ (comparaisonWord(bon, liste, AUJ)).relu, true);
  for (const lignes of [[bon.lignes[0].slice(1)], [bon.lignes[0].map((v, i) => (i === bon.colonnes.indexOf('Site') ? null : v))], [bon.lignes[0].map((v, i) => (i === bon.colonnes.indexOf('Identifiant') ? null : v))], ['x']]) {
    const c = /** @type {any} */ (comparaisonWord({ ...bon, lignes }, liste, AUJ));
    assert.equal(c.relu, false);
    assert.match(c.raison, /illisible/);
  }
  // 9 : date de modification notée ; Word enregistré après la relecture → « Word modifié depuis la relecture »
  assert.equal(bon.modifieLe, '2026-12-06T18:05:00.000Z');
  const avant = /** @type {any} */ (comparaisonWord(bon, liste, AUJ, { modifieLe: '2026-12-06T18:06:00Z' }));
  assert.equal(avant.relu, true, 'moins de 2 minutes : même version');
  assert.equal(avant.modifNonVerifiee, false);
  const apres = /** @type {any} */ (comparaisonWord(bon, liste, AUJ, { modifieLe: '2026-12-07T08:00:00Z' }));
  assert.equal(apres.relu, false);
  assert.equal(apres.texte, 'Word modifié depuis la relecture');
  assert.match(page(apres), /Word modifié depuis la relecture/);
  assert.doesNotMatch(page(apres), /aucun écart/);
  const inconnu = /** @type {any} */ (comparaisonWord(bon, liste, AUJ));
  assert.equal(inconnu.modifNonVerifiee, true);
  assert.match(page(inconnu), /non vérifiée/);
  assert.equal(cheminDansOneDrive('C:\\Users\\x\\OneDrive\\Bureau\\Collecte v16.docx', 'C:\\Users\\x\\OneDrive'), 'Bureau/Collecte v16.docx');
  assert.equal(cheminDansOneDrive('D:\\Autre\\Collecte v16.docx', 'C:\\Users\\x\\OneDrive'), '');
});

test('COL14 Word (5e relecture) : le serveur lit la date du Word et dit « Word modifié depuis la relecture »', async () => {
  const liste = liste1(), r = releve(docx([FORMES.vraie.titres, FORMES.vraie.ligne(1, FICHE)]));
  const base = { guard: () => true, lire: async (k) => (k === CLE_LISTE ? { sites: liste, version: 1 } : null), ecrire: async () => {}, aujourdhui: () => AUJ };
  let vu = null;
  let corps = /** @type {any} */ (null);
  await traiterSites({ method: 'GET', url: '/api/home?op=sites' }, {}, { ...base, send: (_r, _c, j) => { corps = j; }, releveWord: async () => r, dateWord: async (x) => { vu = x; return '2026-12-07T09:00:00Z'; } });
  const word = corps.word;
  assert.equal(vu, r);
  assert.equal(word && word.texte, 'Word modifié depuis la relecture');
});
