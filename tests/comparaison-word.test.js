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
import { validerNote, ecartsWord, comparaisonWord, empreinteIdentifiant, empreinteSite, marqueClos, dateDe } from '../api/_comparaison_word.js';
import { releveDuWord, choisirWord, aColonneMdp, titreDeSection, cheminDansOneDrive, titreCase } from '../pc/releve-word.mjs';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const LE = '2026-12-06T10:00:00.000Z', AUJ = '2026-12-07', QUAND = new Date('2026-12-07T07:30:00.000Z');
const FICHE = { site: 'Banque Fausse', connexion: 'https://banque-fausse.invalid/connexion', identifiant: 'faux.client@exemple.invalid', mode: 'code SMS', module: 'fci', paiement: 'compte courant faux' };
const AUTRE = { ...FICHE, site: 'Assurance Fausse', connexion: 'https://assurance-fausse.invalid/login', identifiant: 'client-faux-42' };
const MDP = 'FauxMdp-Zz9876', ID_WORD = 'autre.identifiant@exemple.invalid', DESC = 'remarque de Franck (fausse)';
const liste1 = () => /** @type {any} */ (ajouterSite([], FICHE, LE)).liste;
const liste2 = () => /** @type {any} */ (ajouterSite(liste1(), AUTRE, LE)).liste;
// comparaison avec la date d'enregistrement du Word lue dans OneDrive : par défaut celle du relevé (Word inchangé)
const cw = (r, l, auj, o = {}) => comparaisonWord(r, l, auj, { modifieLe: r && r.modifieLe, ...o });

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
const REGLAGES = (() => { const c = { window: {} }; vm.runInNewContext(lire('public/reglages.js'), c); return c.window.QG_REGLAGES; })();
const page = (word) => {
  const ctx = { globalThis: { QG_REGLAGES: REGLAGES } }; // 07/12 (T13) : réglages des écrans (public/reglages.js)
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
    const c = /** @type {any} */ (cw(r, liste, AUJ));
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
    const autre = /** @type {any} */ (cw(rAutre, liste, AUJ));
    rien(autre);
    assert.deepEqual(autre.ecarts.map((e) => e.quoi), ['tableau 1, ligne 2 absente de l’outil', 'ligne absente du Word']);
    // relevé trafiqué (valeurs en clair, place trafiquée) : pas relu, rien renvoyé
    const clair = { ...rAutre, lignes: rAutre.lignes.map((l) => l.map((v) => (v == null ? v : ID_WORD))), positions: ['<b>x</b>'] };
    const cc = /** @type {any} */ (cw(clair, liste, AUJ));
    rien(cc);
    assert.equal(cc.relu, false);
    assert.match(cc.raison, /illisible/);
    // Identifiant en clair (Site en empreinte) : remplacé, jamais renvoyé, place trafiquée jamais affichée
    const clair2 = { ...rAutre, lignes: rAutre.lignes.map((l) => l.map((v, i) => (v == null || i === 0 ? v : ID_WORD))), positions: ['<b>x</b>'] };
    const c2 = /** @type {any} */ (cw(clair2, liste, AUJ));
    rien(c2);
    assert.equal(c2.ecarts[0].quoi, 'une ligne du Word absente de l’outil');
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
    const c = /** @type {any} */ (cw(r, liste, AUJ));
    assert.equal(c.relu, true);
    assert.deepEqual(c.ecarts, []);
    const h = page(c);
    assert.match(h, /aucun écart avec l’outil/);
    assert.match(h, /Collecte compta 2026 - sites et sources v16\.docx/);
    assert.match(h, /enregistré le 06\/12\/2026 19:05 \(heure de Paris\)/);
    assert.match(h, /relu le 07\/12\/2026 08:30 \(heure de Paris\)/);
    // un doublon de moins dans le Word : signalé une fois, l'autre gardé
    const moins = /** @type {any} */ (cw(releve(docx([F.titres, F.ligne(1, FICHE), F.ligne(3, AUTRE), F.ligne(4, box)])), liste, AUJ));
    assert.deepEqual(moins.ecarts.map((e) => `${e.site}|${e.quoi}`), ['Banque Fausse|ligne absente du Word']);
    // M3 : clos dans l'outil mais ouvert dans le Word, et ouvert dans l'outil mais clos dans le Word : écart dans les deux sens
    const sens = /** @type {any} */ (cw(releve(docx([F.titres, F.ligne(1, FICHE), F.ligne(2, FICHE), F.ligne(3, AUTRE, { site: 'Assurance Fausse - clos le 01/11' }), F.ligne(4, { ...box, site: 'Box Fausse' })])), liste, AUJ));
    assert.deepEqual(sens.ecarts.map((e) => `${e.site}|${e.quoi}`), ['Assurance Fausse|compte ouvert dans l’outil, clos dans le Word (l’outil fait foi)', 'Box Fausse (compte clos le 2026-12-06)|compte clos dans l’outil, ouvert dans le Word (l’outil fait foi)']);
  });
}

test('COL14 Word : vraie forme à 5 colonnes = colonnes non comparées, ni erreur ni écart ; Site et Identifiant obligatoires', () => {
  const court = releve(docx([FORMES.vraie.titres, FORMES.vraie.ligne(1, FICHE)]));
  rien(court);
  assert.deepEqual(court.erreurs, []);
  assert.deepEqual(court.nonComparees, NON_COMPAREES);
  const c = /** @type {any} */ (cw(court, liste1(), AUJ));
  assert.equal(c.relu, true);
  assert.deepEqual(c.ecarts, [], 'aucun faux écart « colonne absente »');
  assert.match(page(c), /aucun écart avec l’outil/);
  // tableau sans « Identifiant » (renommé) ou sans « Site » : pas relevé (jamais un faux « aucun écart »)
  const sansId = releve(docx([['N°', 'Site', 'Login', 'MDP', 'Description'], ['1', FICHE.site, FICHE.identifiant, MDP, DESC]]));
  rien(sansId);
  assert.match(sansId.erreurs[0], /pas de colonne « Identifiant », tableau pas relevé/);
  assert.equal(/** @type {any} */ (cw(sansId, liste1(), AUJ)).relu, false);
  assert.match(releve(docx([['N°', 'Identifiant', 'MDP'], ['1', FICHE.identifiant, MDP]])).erreurs[0], /pas de colonne « Site », tableau pas relevé/);
  // texte déplacé (w:moveFrom) jamais compté deux fois
  const deplace = FORMES.vraie.ligne(1, FICHE); deplace[1] = { xml: `<w:p><w:moveFrom w:id="1"><w:r><w:t>${FICHE.site}</w:t></w:r></w:moveFrom><w:moveTo w:id="2"><w:r><w:t>${FICHE.site}</w:t></w:r></w:moveTo></w:p>` };
  assert.deepEqual(/** @type {any} */ (cw(releve(docx([FORMES.vraie.titres, deplace])), liste1(), AUJ)).ecarts, []);
});

test('COL14 Word : Word absent, illisible, ancien, futur, vide ou partiel = « Word pas relu », jamais « aucun écart »', async () => {
  const liste = liste1(), bon = releve(docx([FORMES.vraie.titres, FORMES.vraie.ligne(1, FICHE)]));
  const cas = [null, undefined, { version: 3, jour: AUJ, erreur: 'aucun Word trouvé sur le PC' }, { lu: 'x', colonnes: ['Site'], lignes: [] }, { ...bon, sel: 'abc' }, { ...bon, version: 2 }, { ...bon, erreurs: 'aucune' }, { ...bon, jour: '2026-12-09' }];
  for (const r of cas) {
    const c = /** @type {any} */ (cw(r, liste, AUJ));
    assert.equal(c.relu, false);
    assert.equal(c.texte, 'Word pas relu');
    assert.ok(!c.ecarts);
    assert.match(page(c), /Word pas relu/);
    assert.doesNotMatch(page(c), /aucun écart/);
  }
  assert.match(page(undefined), /Word pas relu/, 'réponse sans champ word : pas relu');
  // relevé à 0 ligne (titres seuls)
  const vide = /** @type {any} */ (cw(releve(docx([FORMES.vraie.titres])), liste, AUJ));
  assert.equal(vide.relu, false);
  assert.match(vide.raison, /aucune ligne de site relevée/);
  // relevé de plus de 8 jours
  assert.equal(/** @type {any} */ (cw(bon, liste, '2026-12-15')).relu, true, '8 jours : encore bon');
  const vieux = /** @type {any} */ (cw(bon, liste, '2026-12-16'));
  assert.equal(vieux.texte, 'Word pas relu (relevé du 07/12)');
  assert.doesNotMatch(page(vieux), /aucun écart/);
  // op `sites`
  const base = { guard: () => true, lire: async (k) => (k === CLE_LISTE ? { sites: liste, version: 1 } : null), ecrire: async () => {}, aujourdhui: () => AUJ };
  const appel = async (extra) => { let corps = null; await traiterSites({ method: 'GET', url: '/api/home?op=sites' }, {}, { ...base, send: (_r, _c, j) => { corps = j; }, ...extra }); return /** @type {any} */ (corps); };
  assert.equal((await appel({ releveWord: async () => null })).word.texte, 'Word pas relu');
  assert.equal((await appel({})).word.relu, false);
  assert.equal((await appel({ jetonServeur: async () => null })).word.raison, 'OneDrive non joignable');
  assert.equal((await appel({ releveWord: async () => { throw new Error('panne'); } })).word.relu, false);
  // date du Word non lue dans OneDrive : « Word pas relu (modification non vérifiable) », jamais « aucun écart »
  const muet = await appel({ releveWord: async () => bon });
  assert.equal(muet.word.relu, false);
  assert.equal(muet.word.texte, 'Word pas relu (modification non vérifiable)');
  assert.equal((await appel({ releveWord: async () => bon, dateWord: async () => null })).word.texte, 'Word pas relu (modification non vérifiable)');
  const ok = await appel({ releveWord: async () => bon, dateWord: async (r) => r.modifieLe });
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
    if (nom === 'complete') { assert.deepEqual(rl.erreurs, []); assert.deepEqual(/** @type {any} */ (cw(rl, liste1(), AUJ)).ecarts, []); }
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
      const c = /** @type {any} */ (cw(p, liste, AUJ));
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
    const c = /** @type {any} */ (cw(avecDesc, liste, AUJ));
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
  const c1 = /** @type {any} */ (cw(g1, liste, AUJ));
  assert.equal(c1.relu, false);
  assert.doesNotMatch(page(c1), /aucun écart/);
  // M3 (inversé en 5e relecture) : toute ligne pleine largeur qui n'est pas un titre de section connu est comptée, au-dessus
  // des titres aussi ; « Assurances » est sauté ; le Word n'est alors PAS relu (jamais « aucun écart »)
  const m3 = releve(docx([[{ t: 'Note 2026 : voir x@y.invalid', span: 5 }], T, L(1, FICHE), [{ t: 'Assurances', span: 5 }], L(2, AUTRE), [{ t: `${MDP} 12 rue Fausse`, span: 5 }]]));
  rien(m3);
  assert.deepEqual(m3.erreurs, []);
  assert.equal(m3.unesCellules, 2);
  const c3 = /** @type {any} */ (cw(m3, liste, AUJ));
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
  assert.deepEqual(/** @type {any} */ (cw(rv, liste1(), AUJ)).ecarts, []);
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
  assert.deepEqual(/** @type {any} */ (cw(meme, liste, AUJ)).ecarts, []);
  // autre date : écart
  const autre = /** @type {any} */ (cw(releve(docx([T, L(1, FICHE), box('Box Fausse - compte clos le 2026-11-01')])), liste, AUJ));
  assert.deepEqual(autre.ecarts.map((e) => `${e.quoi}|${e.word}|${e.outil}`), ['date de clôture différente de l’outil (l’outil fait foi)|2026-11-01|2026-12-06']);
  // sans date dans le Word : pas d'écart, « date de clôture non comparée » affichée
  const sansDate = /** @type {any} */ (cw(releve(docx([T, L(1, FICHE), box('Box Fausse (compte clos)')])), liste, AUJ));
  assert.deepEqual(sansDate.ecarts, []);
  assert.deepEqual(sansDate.datesNonComparees, ['Box Fausse (compte clos le 2026-12-06)']);
  assert.match(page(sansDate), /Date de clôture non comparée \(absente du Word\) : Box Fausse \(compte clos le 2026-12-06\)/);
  // doublons : un « Box Fausse » ouvert et un clos dans l'outil, le Word les donne dans l'autre ordre → appariés par statut
  const ouvert = { ...liste[1], id: 'ouvert', clos: undefined };
  const r = releve(docx([T, L(1, FICHE), box('Box Fausse (compte clos le 06/12/2026)'), box('Box Fausse')]));
  assert.deepEqual(/** @type {any} */ (cw(r, [liste[0], ouvert, liste[1]], AUJ)).ecarts, []);
  // relevé où Site ou Identifiant est dit « non comparé » : refusé
  const faux = /** @type {any} */ (cw({ ...meme, nonComparees: ['Identifiant'] }, liste, AUJ));
  assert.equal(faux.relu, false);
  assert.match(faux.raison, /non valide/);
});

test('COL14 Word (5e relecture) : lignes d’une cellule, titres de section, tableau sans titres, texte masqué', () => {
  const T = FORMES.vraie.titres, L = FORMES.vraie.ligne, liste = liste1();
  // 1 et 2 : « Qonto pro perso franck » (pas un titre de section connu) → comptée → Word pas relu, jamais « aucun écart »
  const r1 = releve(docx([T, L(1, FICHE), [{ t: 'Qonto pro perso franck', span: 5 }]]));
  rien(r1);
  assert.equal(r1.unesCellules, 1);
  const c1 = /** @type {any} */ (cw(r1, liste, AUJ));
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
  assert.equal(/** @type {any} */ (cw(r2, liste, AUJ)).relu, true);
  // 4 : au-dessus des titres, même règle
  const r4 = releve(docx([[{ t: 'Qonto pro perso franck', span: 5 }], T, L(1, FICHE)]));
  assert.equal(r4.unesCellules, 1);
  assert.equal(/** @type {any} */ (cw(r4, liste, AUJ)).relu, false);
  // 3 (inversé en 6e relecture) : tableau sans ligne de titres reconnue mais avec du texte : erreur → pas relu ; vide : laissé
  const r3 = releve(docx([['Qonto franck@x.fr'], ['Autre note 12']], [T, L(1, FICHE)]));
  assert.deepEqual(r3.erreurs, ['tableau 1 : pas de ligne de titres reconnue, tableau pas relevé']);
  assert.equal(/** @type {any} */ (cw(r3, liste, AUJ)).relu, false);
  const vide3 = releve(docx([[''], ['']], [T, L(1, FICHE)]));
  assert.deepEqual(vide3.erreurs, []);
  assert.equal(/** @type {any} */ (cw(vide3, liste, AUJ)).relu, true);
  // 5 : cellule dont le texte est seulement masqué : refusée (Site), comptée (ligne d'une cellule), jamais vide
  const masque = (s) => ({ xml: `<w:p><w:r><w:rPr><w:vanish/></w:rPr><w:t>${s}</w:t></w:r></w:p>` });
  const l5 = L(2, FICHE); l5[1] = masque('Site Cache');
  const r5 = releve(docx([T, L(1, FICHE), l5]));
  rien(r5);
  assert.deepEqual(r5.erreurs, ['tableau 1, ligne 3 : texte seulement masqué dans la colonne « Site », ligne pas relevée']);
  assert.equal(/** @type {any} */ (cw(r5, liste, AUJ)).relu, false);
  const r5b = releve(docx([T, L(1, FICHE), [{ ...masque('Banques cachées'), span: 5 }]]));
  assert.equal(r5b.unesCellules, 1);
  // 7 : w:vanish w:val="off" = texte visible
  const l7 = L(1, FICHE); l7[1] = { xml: `<w:p><w:r><w:rPr><w:vanish w:val="off"/></w:rPr><w:t>${FICHE.site}</w:t></w:r></w:p>` };
  const c7 = /** @type {any} */ (cw(releve(docx([T, l7])), liste, AUJ));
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
  assert.deepEqual(/** @type {any} */ (cw(rp, pin, AUJ)).ecarts, []);
  // 10 : formats de date
  for (const d of ['06.12.2026', '06/12/26', '2026/12/06', '6 décembre 2026', '6 decembre 2026', '06/12/2026', '2026-12-06']) assert.equal(dateDe(`compte clos le ${d}`), '2026-12-06', d);
  assert.equal(dateDe('31/02/2026'), null);
  assert.equal(marqueClos('Box (compte clos le 6 décembre 2026)').le, '2026-12-06');
  // 8 : ligne de mauvaise longueur, Site ou Identifiant null : pas relu
  const bon = releve(docx([T, L(1, FICHE)]));
  assert.equal(/** @type {any} */ (cw(bon, liste, AUJ)).relu, true);
  for (const lignes of [[bon.lignes[0].slice(1)], [bon.lignes[0].map((v, i) => (i === bon.colonnes.indexOf('Site') ? null : v))], [bon.lignes[0].map((v, i) => (i === bon.colonnes.indexOf('Identifiant') ? null : v))], ['x']]) {
    const c = /** @type {any} */ (cw({ ...bon, lignes }, liste, AUJ));
    assert.equal(c.relu, false);
    assert.match(c.raison, /illisible/);
  }
  // 9 : date de modification notée ; Word enregistré après la relecture → « Word modifié depuis la relecture »
  assert.equal(bon.modifieLe, '2026-12-06T18:05:00.000Z');
  const avant = /** @type {any} */ (cw(bon, liste, AUJ, { modifieLe: '2026-12-06T18:06:00Z' }));
  assert.equal(avant.relu, true, 'moins de 2 minutes : même version');
  const apres = /** @type {any} */ (cw(bon, liste, AUJ, { modifieLe: '2026-12-07T08:00:00Z' }));
  assert.equal(apres.relu, false);
  assert.equal(apres.texte, 'Word modifié depuis la relecture');
  assert.match(page(apres), /Word modifié depuis la relecture/);
  assert.doesNotMatch(page(apres), /aucun écart/);
  // M2 (6e relecture) : date non vérifiable (chemin vide, Graph muet, Word renommé) → pas relu
  for (const m of [null, undefined, '']) {
    const inconnu = /** @type {any} */ (comparaisonWord(bon, liste, AUJ, { modifieLe: m }));
    assert.equal(inconnu.relu, false);
    assert.equal(inconnu.texte, 'Word pas relu (modification non vérifiable)');
    assert.doesNotMatch(page(inconnu), /aucun écart/);
  }
  assert.equal(/** @type {any} */ (comparaisonWord(bon, liste, AUJ)).relu, false);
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

test('COL14 Word (6e relecture) : tableau sans titres reconnus, colonne N°, paragraphes hors tableau, Site vide, clôture', () => {
  const T = FORMES.vraie.titres, L = FORMES.vraie.ligne, liste = liste1();
  const pasRelu = (buf, attendu) => {
    const r = releve(buf);
    rien(r);
    if (attendu) assert.ok(r.erreurs.some((e) => attendu.test(e)), JSON.stringify(r.erreurs));
    const c = /** @type {any} */ (cw(r, liste, AUJ));
    assert.equal(c.relu, false);
    assert.doesNotMatch(page(c), /aucun écart/);
    return r;
  };
  const SANS = /tableau 2 : pas de ligne de titres reconnue, tableau pas relevé/;
  // G1 : une colonne ; titres inconnus ; aucun titre ; un seul titre connu ; titres en 2e ligne ; zone de texte
  pasRelu(docx([T, L(1, FICHE)], [['Qonto franck@x.fr'], ['Revolut 0612345678']]), SANS);
  pasRelu(docx([T, L(1, FICHE)], [['Nom', 'Login', 'Mot de passe'], ['Qonto', 'franck@x.fr', MDP]]), SANS);
  pasRelu(docx([T, L(1, FICHE)], [['Qonto', 'franck@x.fr', MDP]]), SANS);
  pasRelu(docx([T, L(1, FICHE)], [['Site', 'Login', 'Mot de passe'], ['Qonto', 'franck@x.fr', MDP]]), /tableau 2, ligne 1 : pas de colonne « Identifiant »/);
  pasRelu(docx([T, L(1, FICHE)], [['Sites', 'Identifiant', 'MDP'], ['Qonto', 'franck@x.fr', MDP]]), /tableau 2, ligne 1 : pas de colonne « Site »/);
  // titres en 2e ligne (case de coin vide ou « # ») : reconnus, lus ; la ligne de section au-dessus compte si elle n'est pas un titre connu
  for (const coin of ['', '#']) {
    const r = releve(docx([[{ t: 'Banques', span: 5 }], [coin, 'Site', 'Identifiant', 'MDP', 'Description'], ['', FICHE.site, FICHE.identifiant, MDP, DESC]]));
    rien(r);
    assert.deepEqual(r.erreurs, []);
    assert.equal(r.lignes.length, 1);
    assert.deepEqual(/** @type {any} */ (cw(r, liste, AUJ)).ecarts, []);
  }
  pasRelu(docx([T, L(1, FICHE)], [[{ t: 'Comptes pro', span: 5 }], ['', 'Site', 'Identifiant', 'MDP', 'Description'], ['', 'Qonto', 'franck@x.fr', MDP, DESC]]));
  // tableau dans une zone de texte (w:pict / w:txbxContent), hors tableau ou dans une cellule
  const zone = `<w:p><w:r><w:pict><w:txbxContent><w:tbl>${[T, L(2, FICHE)].map(tr).join('')}</w:tbl></w:txbxContent></w:pict></w:r></w:p>`;
  const rz = pasRelu(zipStocke([{ nom: 'word/document.xml', donnees: Buffer.from(`<w:document xmlns:w="x"><w:body><w:tbl>${[T, L(1, FICHE)].map(tr).join('')}</w:tbl>${zone}</w:body></w:document>`, 'utf8') }]), /tableau 2 : dans une zone de texte/);
  assert.equal(rz.lignes.length, 1);
  const lz = L(2, FICHE); lz[1] = { xml: '<w:p><w:r><w:pict><w:txbxContent><w:p><w:r><w:t>Qonto</w:t></w:r></w:p></w:txbxContent></w:pict></w:r></w:p>' };
  pasRelu(docx([T, L(1, FICHE), lz]), /tableau 1, ligne 3 : une cellule contient un tableau/);
  // M1 : texte seulement dans la colonne N° : refusé ; N° en chiffres seuls sur une ligne vide : laissé
  pasRelu(docx([T, L(1, FICHE), ['Qonto franck@x.fr', '', '', '', '']]), /tableau 1, ligne 3 : la colonne « N° » n’accepte que des chiffres/);
  pasRelu(docx([T, L(1, FICHE), ['2b', FICHE.site, FICHE.identifiant, MDP, DESC]]), /N° » n’accepte que des chiffres/);
  const chiffres = releve(docx([T, L(1, FICHE), ['2', '', '', '', ''], ['3.', '', '', '', '']]));
  assert.deepEqual(chiffres.erreurs, []);
  assert.equal(/** @type {any} */ (cw(chiffres, liste, AUJ)).relu, true);
  // M3 : paragraphe non vide hors tableau : compté, pas relu ; titre de document (style Titre) et paragraphe vide : laissés
  const corps = (x) => zipStocke([{ nom: 'word/document.xml', donnees: Buffer.from(`<w:document xmlns:w="x"><w:body>${x}<w:tbl>${[T, L(1, FICHE)].map(tr).join('')}</w:tbl><w:p/><w:sectPr/></w:body></w:document>`, 'utf8') }]);
  const rp = releve(corps('<w:p><w:r><w:t>Qonto franck@x.fr</w:t></w:r></w:p>'));
  rien(rp);
  assert.equal(rp.horsTableaux, 1);
  const cp = /** @type {any} */ (cw(rp, liste, AUJ));
  assert.equal(cp.relu, false);
  assert.match(cp.raison, /1 paragraphe\(s\) hors tableau à vérifier dans le Word/);
  assert.match(page(cp), /paragraphe\(s\) hors tableau/);
  const rt = releve(corps('<w:p><w:pPr><w:pStyle w:val="Titre"/></w:pPr><w:r><w:t>Collecte compta 2026 - sites et sources v13</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">  </w:t></w:r></w:p>'));
  assert.equal(rt.horsTableaux, 0);
  assert.equal(/** @type {any} */ (cw(rt, liste, AUJ)).relu, true);
  // F1 : Site vide ('') dans un relevé : refusé (il faut une empreinte)
  const bon = releve(docx([T, L(1, FICHE)]));
  const siteVide = { ...bon, lignes: [...bon.lignes, bon.lignes[0].map((v, i) => (i === 0 ? '' : v))], positions: [...bon.positions, 'tableau 1, ligne 3'], clos: [false, false] };
  assert.match(/** @type {any} */ (cw(siteVide, liste, AUJ)).raison, /illisible/);
  // F2 : « clos le » sans date, « Clos » dans le nom : pas clos ; F3 : mois abrégé lu, date illisible = écart
  for (const s of ['Banque, clos le jardin', 'Résidence (Clos Le Pin)', 'Gîte - Clos Lescure']) assert.equal(marqueClos(s).clos, false, s);
  assert.equal(dateDe('clos le 06 déc. 2026'), '2026-12-06');
  assert.equal(dateDe('clos le 1er janv. 2027'), '2027-01-01');
  assert.equal(dateDe('06/12/2026 et 2027-01-01'), null, 'deux dates : illisible');
  assert.deepEqual(marqueClos('Box (clos le 31/02/2026)'), { clos: true, le: null, illisible: true });
  let l2 = /** @type {any} */ (ajouterSite(liste, { ...AUTRE, site: 'Box Fausse', identifiant: 'box-faux' }, LE)).liste;
  l2 = /** @type {any} */ (retirerSite(l2, l2[1].id, 'résilié (faux)', LE)).liste;
  const ri = releve(docx([T, L(1, FICHE), L(2, { ...AUTRE, site: 'Box Fausse (clos le 12/2026)', identifiant: 'box-faux' })]));
  assert.deepEqual(ri.clos, [false, 'illisible']);
  assert.deepEqual(/** @type {any} */ (cw(ri, l2, AUJ)).ecarts.map((e) => e.quoi), ['date de clôture illisible dans le Word (l’outil fait foi)']);
});

test('COL14 Word (7e relecture) : titres en liste fermée quel que soit le style, sauts de section, N° fusionné, N° à 3 chiffres, version, dates', () => {
  const T = FORMES.vraie.titres, L = FORMES.vraie.ligne, liste = liste1();
  const corps = (avant, apres = '') => zipStocke([{ nom: 'word/document.xml', donnees: Buffer.from(`<w:document xmlns:w="x"><w:body>${avant}<w:tbl>${[T, L(1, FICHE)].map(tr).join('')}</w:tbl>${apres}<w:sectPr/></w:body></w:document>`, 'utf8') }]);
  const P = (s, style = '') => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r><w:t xml:space="preserve">${s}</w:t></w:r></w:p>`;
  // G-a : un titre (Heading, Titre, TOC) avec des données compte ; seuls les titres de la liste fermée et « Collecte compta… » sont laissés
  for (const style of ['Heading2', 'Titre1', 'TOC1', 'Title', '']) {
    const r = releve(corps('', P('Qonto franck@x.fr', style)));
    rien(r);
    assert.equal(r.horsTableaux, 1, style);
    assert.equal(/** @type {any} */ (cw(r, liste, AUJ)).relu, false, style);
  }
  const ok = releve(corps(P('Collecte compta 2026 - sites et sources v13', 'Titre') + P('Banques', 'Heading1') + P('Énergie :')));
  assert.equal(ok.horsTableaux, 0);
  assert.equal(/** @type {any} */ (cw(ok, liste, AUJ)).relu, true);
  // G-b : un saut de section au milieu ne coupe pas la suite du document
  const SB = '<w:p><w:pPr><w:sectPr><w:pgSz w:orient="landscape"/></w:sectPr></w:pPr></w:p>';
  const rs = releve(corps(P('Collecte compta 2026 - sites et sources') + SB, P('Qonto franck@x.fr')));
  assert.equal(rs.horsTableaux, 1);
  assert.equal(/** @type {any} */ (cw(rs, liste, AUJ)).relu, false);
  // G-c : titre N° fusionné sur 2 colonnes : la 2e colonne n'est plus cachée
  const rn = releve(docx([[{ t: 'N°', span: 2 }, 'Site', 'Identifiant'], ['1', 'Qonto franck@x.fr', '', ''], ['2', 'x', FICHE.site, FICHE.identifiant]]));
  rien(rn);
  assert.deepEqual(rn.erreurs, ['tableau 1, ligne 2 : du texte dans une autre colonne mais ni « Site » ni « Identifiant », ligne pas relevée']);
  // suite de fusion vers le bas avec son propre texte (N° ou autre) : refusée
  assert.match(releve(docx([T, L(1, FICHE), [{ t: 'Qonto', tcPr: '<w:vMerge/>' }, '', '', '', '']])).erreurs[0], /tableau 1, ligne 3 : cellule fusionnée vers le bas avec son propre texte/);
  // M-a : N° à 3 chiffres au plus
  assert.deepEqual(releve(docx([T, L(1, FICHE), ['123', '', '', '', ''], ['12.', '', '', '', '']])).erreurs, []);
  for (const n of ['1234', '12345678', '06 12 34 56 78']) assert.match(releve(docx([T, L(1, FICHE), [n, '', '', '', '']])).erreurs[0], /N° » n’accepte que des chiffres/, n);
  // F-a : relevé d'une ancienne version : « relance le relevé »
  const bon = releve(docx([T, L(1, FICHE)]));
  const vieux = /** @type {any} */ (cw({ ...bon, version: 5 }, liste, AUJ));
  assert.equal(vieux.relu, false);
  assert.match(vieux.raison, /relance le relevé/);
  // F-b : « mar. » et date suivie d'une heure
  assert.equal(dateDe('clos le 1 mar. 2026'), '2026-03-01');
  assert.equal(dateDe('clos le 2026-03-01T00:00'), '2026-03-01');
  assert.equal(marqueClos('Banque (compte clos le 1 mar. 2026)').le, '2026-03-01');
  // F-e : une case n'est décodée pour son titre que si elle est courte avec les lettres d'un titre connu
  assert.equal(titreCase('<w:p><w:r><w:t>Site</w:t></w:r></w:p>'), 'site');
  assert.equal(titreCase(`<w:p><w:r><w:t>${MDP}</w:t></w:r></w:p>`), '?');
  assert.equal(titreCase(`<w:p><w:r><w:t>Site ${'x'.repeat(80)}</w:t></w:r></w:p>`), '?');
  assert.equal(titreCase('<w:p/>'), '');
});

test('COL14 Word (7e relecture) : « c’est une note, pas un site » validé par Franck (empreinte seule, texte changé = de nouveau à vérifier)', async () => {
  const T = FORMES.vraie.titres, L = FORMES.vraie.ligne, liste = liste1(), SN = 'ab'.repeat(16);
  const NOTE = 'Note : penser à Qonto franck@x.fr';
  const doc = (note, ligne) => zipStocke([{ nom: 'word/document.xml', donnees: Buffer.from(`<w:document xmlns:w="x"><w:body><w:p><w:r><w:t>${note}</w:t></w:r></w:p><w:tbl>${[T, L(1, FICHE), [{ t: ligne, span: 5 }]].map(tr).join('')}</w:tbl><w:sectPr/></w:body></w:document>`, 'utf8') }]);
  const r1 = releve(doc(NOTE, 'Qonto pro perso franck'), { selNotes: SN });
  rien(r1);
  assert.ok(!JSON.stringify(r1).includes('Qonto') && !JSON.stringify(r1).includes('penser'));
  assert.deepEqual(r1.aVerifier.map((x) => `${x.quoi}|${x.ou}`), ['ligne|tableau 1, ligne 3', 'paragraphe|avant le tableau 1, 1er paragraphe non vide']);
  // même texte, autre relevé (autre sel des identifiants, même sel des notes) : même empreinte
  const r1b = releve(doc(NOTE, 'Qonto pro perso franck'), { selNotes: SN });
  assert.notEqual(r1b.sel, r1.sel);
  assert.deepEqual(r1b.aVerifier, r1.aVerifier);
  // l'écran : pas relu, un bouton par élément
  const etat = new Map([[CLE_LISTE, { sites: liste, version: 1 }]]);
  const d = { guard: () => true, lire: async (k) => etat.get(k) ?? null, ecrire: async (k, v) => { etat.set(k, v); }, aujourdhui: () => AUJ, maintenant: () => '2026-12-07T09:00:00.000Z' };
  let releveCourant = r1;
  const appel = async (req) => { let code = 0, corps = null; await traiterSites(req, {}, { ...d, send: (_r, c, j) => { code = c; corps = j; }, releveWord: async () => releveCourant, dateWord: async (r) => r.modifieLe }); return { code, corps: /** @type {any} */ (corps) }; };
  const voir = async () => (await appel({ method: 'GET', url: '/api/home?op=sites' })).corps.word;
  const w1 = await voir();
  assert.equal(w1.relu, false);
  assert.equal(w1.aVerifier.length, 2);
  const h1 = page(w1);
  assert.equal((h1.match(/data-note-word="(?:tableau 1, ligne 3|avant le tableau 1, 1er paragraphe non vide)"/g) || []).length, 2);
  assert.ok(!h1.includes('scrypt:'), 'aucune empreinte envoyée au navigateur');
  assert.match(h1, /C’est une note, pas un site/);
  // refus : empreinte ou sel illisible
  assert.equal((await appel({ method: 'POST', url: '/api/home?op=sites', body: { action: 'noteWord', ou: '<b>x</b>', releveLu: w1.releveLu } })).code, 400);
  assert.equal((await appel({ method: 'POST', url: '/api/home?op=sites', body: { action: 'noteWord', ou: 'tableau 9, ligne 9', releveLu: w1.releveLu } })).code, 400);
  // Franck valide les deux : relu, « 2 élément(s) ignoré(s) » ; seule l'empreinte est gardée, avec la date et « validé par Franck »
  for (const x of w1.aVerifier) assert.equal((await appel({ method: 'POST', url: '/api/home?op=sites', body: { action: 'noteWord', ou: x.ou, releveLu: w1.releveLu } })).code, 200);
  const garde = etat.get('sites:notes-word');
  assert.equal(garde.notes.length, 2);
  assert.deepEqual(Object.keys(garde.notes[0]).sort(), ['empreinte', 'le', 'par', 'sel']);
  assert.equal(garde.notes[0].par, 'validé par Franck');
  assert.ok(!JSON.stringify(garde).includes('Qonto') && !JSON.stringify(garde).includes('penser'));
  const w2 = await voir();
  assert.equal(w2.relu, true);
  assert.equal(w2.ignores, 2);
  assert.deepEqual(w2.ecarts, []);
  assert.match(page(w2), /2 élément\(s\) ignoré\(s\) \(validés par Franck/);
  // texte de la note changé : nouvelle empreinte, de nouveau à vérifier (l'autre reste ignoré)
  releveCourant = releve(doc(`${NOTE} (bis)`, 'Qonto pro perso franck'), { selNotes: SN });
  const w3 = await voir();
  assert.equal(w3.relu, false);
  assert.deepEqual(w3.aVerifier.map((x) => x.ou), ['avant le tableau 1, 1er paragraphe non vide']);
  assert.equal(w3.ignores, 1);
  // autre sel des notes (fichier sel-notes.txt perdu) : rien n'est reconnu, tout redevient à vérifier
  releveCourant = releve(doc(NOTE, 'Qonto pro perso franck'), { selNotes: 'cd'.repeat(16) });
  assert.equal((await voir()).aVerifier.length, 2);
  // relevé trafiqué (élément mal formé ou compte faux) : pas relu
  for (const av of [[...r1.aVerifier, { quoi: 'ligne', ou: 'x', empreinte: 'scrypt:00' }], r1.aVerifier.slice(1), 'x']) assert.match(/** @type {any} */ (cw({ ...r1, aVerifier: av }, liste, AUJ)).raison, /mal formés/);
});

test('COL14 Word (8e relecture) : titre exact seulement, titre sans texte masqué, éléments masqués ou illisibles jamais validés, repères, sel des notes', async () => {
  const T = FORMES.vraie.titres, L = FORMES.vraie.ligne, liste = liste1(), SN = 'ef'.repeat(16);
  const P = (s, style = '') => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r><w:t xml:space="preserve">${s}</w:t></w:r></w:p>`;
  const TAB = `<w:tbl>${[T, L(1, FICHE)].map(tr).join('')}</w:tbl>`;
  const doc = (x) => zipStocke([{ nom: 'word/document.xml', donnees: Buffer.from(`<w:document xmlns:w="x" xmlns:m="m"><w:body>${x}<w:sectPr/></w:body></w:document>`, 'utf8') }]);
  const hors = (x) => releve(doc(x), { selNotes: SN });
  // G1 : seul le titre exact du document est laissé ; « Collecte compta » suivi de données, ou d'un retour à la ligne, compte
  assert.equal(hors(P('Collecte compta 2026 - sites et sources v13', 'Titre') + TAB).horsTableaux, 0);
  assert.equal(hors(P('Collecte compta 2026 – sites et sources') + TAB).horsTableaux, 0);
  for (const x of [P('Collecte compta : Boursorama identifiant 12345678', 'Titre'), `<w:p><w:r><w:t>Collecte compta 2026 - sites et sources</w:t><w:br/><w:t>Qonto franck@x.fr</w:t></w:r></w:p>`, P('Collecte compta')]) {
    const r = hors(x + TAB);
    rien(r);
    assert.equal(r.horsTableaux, 1, x);
  }
  // G2 : « Banques » suivi d'un morceau masqué : pas un titre, compté, marqué masqué
  const rm = hors(`<w:p><w:r><w:t>Banques</w:t></w:r><w:r><w:rPr><w:vanish/></w:rPr><w:t>Qonto franck@x.fr</w:t></w:r></w:p>${TAB}`);
  rien(rm);
  assert.equal(rm.horsTableaux, 1);
  assert.equal(rm.aVerifier[0].masque, true);
  // F2 : texte d'équation (m:t) seul : compté ; F1 : texte en CDATA : compté, marqué illisible
  assert.equal(hors(`<w:p><m:oMath><m:r><m:t>Qonto 12345678</m:t></m:r></m:oMath></w:p>${TAB}`).horsTableaux, 1);
  const rc = hors(`<w:p><w:r><w:t><![CDATA[Qonto franck@x.fr]]></w:t></w:r></w:p>${TAB}`);
  assert.equal(rc.horsTableaux, 1);
  assert.equal(rc.aVerifier[0].vide, true);
  // M2 : repères que Franck retrouve : avant / après le tableau N, Ke paragraphe non vide (titres comptés comme Franck les voit)
  const rr = hors(`${P('Collecte compta 2026 - sites et sources v13')}${P('Note 1')}${TAB}<w:p/>${P('Note 2')}${P('Note 3')}${TAB}${P('Note 4')}`);
  assert.deepEqual(rr.aVerifier.map((x) => x.ou), ['avant le tableau 1, 2e paragraphe non vide', 'après le tableau 1, 1er paragraphe non vide', 'après le tableau 1, 2e paragraphe non vide', 'après le tableau 2, 1er paragraphe non vide']);
  assert.deepEqual(hors(P('Note seule')).aVerifier.map((x) => x.ou), ['1er paragraphe non vide']);
  // F3 : morceaux collés sans espace pour l'empreinte (« Qon » + « to » = « Qonto »)
  const coupe = hors(`<w:p><w:r><w:t>Qon</w:t></w:r><w:r><w:t>to</w:t></w:r></w:p>${TAB}`), entier = hors(`${P('Qonto')}${TAB}`);
  assert.equal(coupe.aVerifier[0].empreinte, entier.aVerifier[0].empreinte);
  // M1, F1, F5 : le serveur relit l'empreinte dans le relevé (le navigateur n'envoie que la place) ; masqué ou illisible : refusé
  const r = hors(`${P('Note ordinaire')}<w:p><w:r><w:t>Banques</w:t></w:r><w:r><w:rPr><w:vanish/></w:rPr><w:t>cache</w:t></w:r></w:p><w:p><w:r><w:t><![CDATA[x]]></w:t></w:r></w:p>${TAB}`);
  assert.deepEqual(r.aVerifier.map((x) => `${x.masque}|${x.vide}`), ['false|false', 'true|false', 'false|true']);
  const etat = new Map([[CLE_LISTE, { sites: liste, version: 1 }]]);
  const d = { guard: () => true, lire: async (k) => etat.get(k) ?? null, ecrire: async (k, v) => { etat.set(k, v); }, aujourdhui: () => AUJ, maintenant: () => '2026-12-07T09:00:00.000Z' };
  const appel = async (req) => { let code = 0, corps = null; await traiterSites(req, {}, { ...d, send: (_r, c, j) => { code = c; corps = j; }, releveWord: async () => r, dateWord: async (x) => x.modifieLe }); return { code, corps: /** @type {any} */ (corps) }; };
  const note = (ou) => appel({ method: 'POST', url: '/api/home?op=sites', body: { action: 'noteWord', ou, releveLu: r.lu, empreinte: 'scrypt:' + '0'.repeat(32) } });
  const [a1, a2, a3] = r.aVerifier;
  const m = await note(a2.ou);
  assert.equal(m.code, 400);
  assert.equal(m.corps.erreur, 'contient du texte masqué : affiche-le dans Word');
  assert.equal((await note(a3.ou)).code, 400);
  assert.equal((await note(a1.ou)).code, 200);
  assert.deepEqual(etat.get('sites:notes-word').notes.map((n) => n.empreinte), [a1.empreinte], 'empreinte relue dans le relevé, pas celle envoyée');
  const w = (await appel({ method: 'GET', url: '/api/home?op=sites' })).corps.word;
  assert.equal(w.relu, false);
  assert.equal(w.ignores, 1);
  const h = page(w);
  assert.match(h, /contient du texte masqué : affiche-le dans Word/);
  assert.equal((h.match(/data-note-word=/g) || []).length, 0, 'aucun bouton pour un élément masqué ou illisible');
  // même validée (relevé trafiqué), une empreinte d'élément masqué n'est jamais ignorée
  assert.equal(/** @type {any} */ (cw(r, liste, AUJ, { notesValidees: r.aVerifier.map((x) => ({ empreinte: x.empreinte, sel: SN })) })).aVerifier.length, 2);
});

test('COL14 Word (8e relecture) : sel-notes.txt recréé seulement s’il n’existe pas', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const { selDesNotes } = await import('../pc/releve-word.mjs');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'col14-'));
  const s1 = selDesNotes(d);
  assert.match(s1, /^[0-9a-f]{32}$/);
  assert.equal(selDesNotes(d), s1);
  fs.writeFileSync(path.join(d, 'Passages sites', 'sel-notes.txt'), 'abîmé');
  assert.throws(() => selDesNotes(d), /abîmé/);
  assert.equal(fs.readFileSync(path.join(d, 'Passages sites', 'sel-notes.txt'), 'utf8'), 'abîmé', 'jamais écrasé');
  fs.rmSync(d, { recursive: true, force: true });
});

test('COL14 Word (9e relecture) : contenu spécial (équation, CDATA, commentaire, style masqué) toujours à vérifier, jamais validable ; relevé changé ; vrai titre v13', async () => {
  const T = FORMES.vraie.titres, L = FORMES.vraie.ligne, liste = liste1(), SN = '12'.repeat(16);
  const W = (s, rPr = '') => `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${s}</w:t></w:r>`;
  const TAB = `<w:tbl>${[T, L(1, FICHE)].map(tr).join('')}</w:tbl>`;
  const doc = (x, styles) => zipStocke([{ nom: 'word/document.xml', donnees: Buffer.from(`<w:document xmlns:w="x" xmlns:m="m"><w:body>${x}<w:sectPr/></w:body></w:document>`, 'utf8') }, ...(styles == null ? [] : [{ nom: 'word/styles.xml', donnees: Buffer.from(styles, 'utf8') }])]);
  const STYLES = '<w:styles xmlns:w="x"><w:style w:type="character" w:styleId="Cache"><w:rPr><w:vanish/></w:rPr></w:style><w:style w:type="character" w:styleId="Cache2"><w:basedOn w:val="Cache"/></w:style><w:style w:type="paragraph" w:styleId="ParaCache"><w:rPr><w:vanish/></w:rPr></w:style><w:style w:type="character" w:styleId="Gras"><w:rPr><w:b/></w:rPr></w:style></w:styles>';
  const un = (x, styles = STYLES) => { const r = releve(doc(`${TAB}<w:p>${x}</w:p>`, styles), { selNotes: SN }); rien(r); return r; };
  const MATH = '<m:oMath><m:r><m:t>Boursorama 1234</m:t></m:r></m:oMath>';
  // GRAVE : équation dans un paragraphe (même après « Banques » ou le titre exact) : compté, spécial, jamais un titre
  for (const x of [W('Banques') + MATH, MATH, W('Collecte compta 2026 - sites et sources') + MATH]) {
    const r = un(x);
    assert.equal(r.horsTableaux, 1, x);
    assert.equal(r.aVerifier[0].special, true);
    assert.equal(/** @type {any} */ (cw(r, liste, AUJ)).relu, false);
  }
  // ligne d'une seule cellule avec une équation ; case Identifiant avec une équation : refusée
  const rl = releve(docx([T, [{ xml: `<w:p>${W('Banques')}${MATH}</w:p>`, span: 5 }], L(1, FICHE)]), { selNotes: SN });
  assert.equal(rl.unesCellules, 1);
  assert.equal(rl.aVerifier[0].special, true);
  const li = L(1, FICHE); li[2] = { xml: `<w:p>${W(FICHE.identifiant)}<m:oMath><m:r><m:t> mdp Qonto99</m:t></m:r></m:oMath></w:p>` };
  const ri = releve(docx([T, li]));
  rien(ri);
  assert.deepEqual(ri.erreurs, ['tableau 1, ligne 2 : contenu spécial (équation, CDATA, commentaire ou style inconnu) dans la colonne « Identifiant », ligne pas relevée']);
  assert.ok(!JSON.stringify(ri).includes('Qonto99'));
  // FAIBLE 4 : CDATA ou commentaire, même en partie : spécial
  for (const x of [W('Banques') + '<w:r><w:t><![CDATA[Boursorama 1234]]></w:t></w:r>', W('Penser à relancer') + '<w:r><w:t>Bourso<!--x-->rama 1234</w:t></w:r>']) assert.equal(un(x).aVerifier[0].special, true, x);
  // MOYEN 3 : styles masqués (rStyle, héritage basedOn, pStyle) et specVanish = masqué ; styles.xml illisible + rStyle = spécial
  assert.equal(un(W('Penser à relancer') + W('Boursorama 1234', '<w:rStyle w:val="Cache"/>')).aVerifier[0].masque, true);
  assert.equal(un(W('Penser à relancer') + W('Boursorama 1234', '<w:rStyle w:val="Cache2"/>')).aVerifier[0].masque, true);
  assert.equal(un(W('Penser à relancer') + W('Boursorama 1234', '<w:specVanish/>')).aVerifier[0].masque, true);
  assert.equal(un(`<w:pPr><w:pStyle w:val="ParaCache"/></w:pPr>${W('Boursorama 1234')}`).aVerifier[0].masque, true);
  const gras = un(W('Penser à relancer') + W('Boursorama 1234', '<w:rStyle w:val="Gras"/>'));
  assert.deepEqual([gras.aVerifier[0].masque, gras.aVerifier[0].special], [false, false]);
  const sansStyles = un(W('Penser à relancer') + W('Boursorama 1234', '<w:rStyle w:val="Gras"/>'), null);
  assert.equal(sansStyles.aVerifier[0].special, true);
  // « Banques » + style masqué : pas un titre
  assert.equal(un(W('Banques') + W('Boursorama 1234', '<w:rStyle w:val="Cache"/>')).horsTableaux, 1);
  // aucun bouton, refus du serveur (validerNote), jamais ignoré même si l'empreinte est dans la liste
  const r = un(W('Banques') + MATH);
  assert.equal(validerNote({}, r, r.aVerifier[0].ou, r.lu, 'x').erreur, 'contenu spécial (équation, CDATA, commentaire ou style inconnu) : vérifie-le dans Word');
  const c = /** @type {any} */ (cw(r, liste, AUJ, { notesValidees: [{ empreinte: r.aVerifier[0].empreinte, sel: SN }] }));
  assert.equal(c.relu, false);
  assert.match(page(c), /contenu spécial/);
  assert.doesNotMatch(page(c), /data-note-word=/);
  // MOYEN 2 : l'écran renvoie l'instant du relevé affiché ; relevé changé depuis : refus
  const a = un(W('Penser à relancer'));
  assert.equal(validerNote({}, a, a.aVerifier[0].ou, '2026-12-06T07:30:00.000Z', 'x').erreur, 'le Word a changé, recharge la page');
  assert.equal(validerNote({}, a, a.aVerifier[0].ou, undefined, 'x').erreur, 'le Word a changé, recharge la page');
  assert.ok(!('erreur' in validerNote({}, a, a.aVerifier[0].ou, a.lu, 'x')));
  assert.match(page(/** @type {any} */ (cw(a, liste, AUJ))), new RegExp(`data-releve="${a.lu.replace(/\./g, '\\.')}"`));
  // FAIBLE 5 : vrai titre du Word v13, deux-points ou tiret, (vN) entre parenthèses ou non ; une ligne, 80 signes au plus
  for (const s of ['Collecte compta 2026 : sites et sources (v13, 06/12/2026)', 'Collecte compta 2026 : sites et sources', 'Collecte compta 2026 - sites et sources (v16)', 'Collecte compta 2026 – sites et sources v16']) assert.equal(un(W(s)).horsTableaux, 0, s);
  for (const s of ['Collecte compta 2026 : sites et sources (v13, 06/12/2026) Boursorama 1234', 'Collecte compta 2026 : sites et sources v16 Boursorama']) assert.equal(un(W(s)).horsTableaux, 1, s);
});
