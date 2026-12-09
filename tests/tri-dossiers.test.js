// MAI5 (Franck, 09/12/2026) : la boîte de réception n'est plus rangée par Mon QG (sauf « Sans intérêt ») ; seul « À ranger »
// est rangé. Et un dossier du tri renommé ou déplacé garde ses règles : il est retrouvé par son identifiant fixe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dossierStable } from '../api/_tri_boite.js';

// faux Outlook : dossiers { id: { nom, parent } }, racine = parent 'racine' ; journal des appels
function fauxOutlook(dossiers) {
  const appels = [];
  globalThis.fetch = /** @type {any} */ (async (url, opt = {}) => {
    const u = decodeURIComponent(String(url).replace('https://graph.microsoft.com/v1.0', ''));
    appels.push(`${opt.method || 'GET'} ${u}`);
    const rep = (corps, status = 200) => ({ ok: status < 300, status, json: async () => corps });
    if (opt.method === 'POST') { const id = 'neuf-' + appels.length; dossiers[id] = { nom: JSON.parse(opt.body).displayName, parent: 'racine' }; return rep({ id }); }
    let m = /^\/me\/mailFolders\/([^?]+)\?/.exec(u);
    if (m) return dossiers[m[1]] ? rep({ id: m[1], parentFolderId: dossiers[m[1]].parent }) : rep({ error: 'introuvable' }, 404);
    m = /displayName eq '(.+)'/.exec(u); // recherche par nom : seulement à la racine (comme Outlook)
    if (m) return rep({ value: Object.entries(dossiers).filter(([, d]) => d.nom === m[1] && d.parent === 'racine').map(([id]) => ({ id })) });
    return rep({}, 404);
  });
  return appels;
}

test('MAI5 : dossier renommé et glissé dans un autre dossier = même dossier, jamais un nouveau', async () => {
  const dossiers = { d1: { nom: 'À ranger', parent: 'racine' } };
  const appels = fauxOutlook(dossiers);
  const memo = { ids: {}, corbeille: 'corbeille' };
  assert.equal(await dossierStable('jeton', 'À ranger', memo), 'd1', '1re fois : trouvé par son nom, identifiant noté');
  assert.equal(memo.ids['À ranger'], 'd1');
  dossiers.d1 = { nom: 'Mails à classer', parent: 'd9' }; // Franck le renomme et le range ailleurs
  assert.equal(await dossierStable('jeton', 'À ranger', memo), 'd1', 'renommé et déplacé : toujours le même');
  assert.ok(!appels.some((a) => a.startsWith('POST')), 'aucun dossier créé');
});

test('MAI5 : dossier mis à la corbeille ou supprimé = plus rien n’y part ; un nouveau « À ranger » est repris', async () => {
  const dossiers = { d1: { nom: 'À ranger', parent: 'corbeille' } };
  fauxOutlook(dossiers);
  const memo = { ids: { 'À ranger': 'd1' }, corbeille: 'corbeille' };
  const id = await dossierStable('jeton', 'À ranger', memo);
  assert.notEqual(id, 'd1', 'jamais de mails envoyés dans un dossier de la corbeille');
  assert.equal(memo.ids['À ranger'], id, 'le nouveau dossier est noté à son tour');
});

test('MAI5 : Outlook injoignable un instant = on garde l’identifiant noté (pas de dossier en double)', async () => {
  const appels = [];
  globalThis.fetch = /** @type {any} */ (async (url, opt = {}) => { appels.push(opt.method || 'GET'); return { ok: false, status: 503, json: async () => ({}) }; });
  assert.equal(await dossierStable('jeton', 'Immobilier', { ids: { Immobilier: 'd7' }, corbeille: 'corbeille' }), 'd7');
  assert.ok(!appels.includes('POST'));
});

test('MAI5 : le tri ne sort de la boîte de réception que les sans intérêt ; drapeaux et tâches seulement depuis « À traiter »', () => {
  const src = readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  assert.match(src, /!peutRanger\(\{ lu: !!m\.isRead, drapeau: m\.flag && m\.flag\.flagStatus \}\)/, 'règle unique peutRanger, sans « lu = rangé »');
  assert.match(src, /if \(!m\.aRanger && m\.flag && m\.flag\.flagStatus === 'flagged'\) \{ gardes\+\+; continue; \}/, 'mail à drapeau de la boîte : il y reste');
  assert.match(src, /const TACHES_PAR_IA = false;/, 'l’IA ne crée ni tâche ni drapeau (Franck seul, par « À traiter »)');
  assert.match(src, /x\.type === 'action' && TACHES_PAR_IA && /, 'interrupteur branché sur la création de tâche');
  assert.match(src, /mailFolders\/\$\{idT\}\/messages/, 'étape drapeaux : lit « À traiter », plus la boîte de réception');
  assert.doesNotMatch(src, /inbox\.filter\(\(x\) => x\.flag && x\.flag\.flagStatus === 'flagged' && !\(x\.categories/, 'plus de tâche pour un drapeau de la boîte');
  assert.doesNotMatch(src, /moves\.push\(\{ id: m\.id, vers: ids\[A_TRAITER\] \}\); parDossier\[A_TRAITER\] = \(parDossier\[A_TRAITER\] \|\| 0\) \+ 1; m\.fait = true/, 'aucun mail à drapeau déplacé vers « À traiter »');
  assert.doesNotMatch(src, /dossierNom\(j\.at/, 'chaque dossier du tri passe par son identifiant fixe (dossierStable)');
});

test('MAI5 : « À ranger » rangé une fois par jour (passage de nuit), sans question à Franck', () => {
  const src = readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  assert.match(src, /const idARanger = nuit \? await chercherDossierSansCreer\(j\.at, A_RANGER, MEMO\)/, '« À ranger » lu seulement la nuit');
  assert.doesNotMatch(src, /!r && m\.aRanger && !avecTache\.has\(String\(m\.id\)\) && coeurActif\(\)\) \{ try/, 'pas de question du dimanche pour un mail de « À ranger » sans règle');
});

test('MAI5 : l’étape « drapeaux » (À traiter) passe avant « attentes », pour ne plus être reportée faute de temps', () => {
  const src = readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  assert.ok(src.indexOf("await etape('drapeaux'") > -1 && src.indexOf("await etape('drapeaux'") < src.indexOf("await etape('attentes'"));
});

test('09/12 : un expéditeur avec règle de dossier n’est jamais « sans intérêt » appris ; la règle Outlook garde les mails importants', async () => {
  const src = readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  assert.match(src, /if \(reglesUtilisateur\[a\] === true && aRegleDossier\(a\)\) delete reglesUtilisateur\[a\]/, 'ancien apprentissage contraire ignoré (Panda)');
  assert.match(src, /if \(a && !\(a in reglesUtilisateur\) && !regleDe\(m\)\) \{ await base\.etatEcrire/, 'jamais appris s’il a une règle de dossier');
  assert.match(src, /&& !regleDe\(m\) && !TRANSACTIONNEL\.test/, 'appris ou newsletter : jamais un mail de paiement, facture… (mon-bien.immo)');
  assert.match(src, /if \(regleDe\(m\)\) continue; \/\/ 09\/12/, 'pub selon l’IA : jamais pour un expéditeur avec règle de dossier');
  const { corpsRegleOutlook, MOTS_IMPORTANTS } = await import('../api/_tri_boite.js');
  const c = corpsRegleOutlook(['exemple.fr'], 'dossier');
  assert.deepEqual(c.exceptions.subjectContains, MOTS_IMPORTANTS);
  assert.ok(MOTS_IMPORTANTS.includes('paiement') && MOTS_IMPORTANTS.includes('compte-rendu') && MOTS_IMPORTANTS.includes('appel de fonds'));
});

test('09/12 : « Archive » remplace « À ranger » : rangé la nuit, jamais supprimé, « À ranger » jamais recréé', () => {
  const src = readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  assert.match(src, /ARCHIVE_TRIEE_DEPUIS = COPIE_ARCHIVE_JUSQUA/);
  assert.match(src, /const idARanger = nuit \? await chercherDossierSansCreer\(/, 'À ranger lu sans être recréé');
  assert.match(src, /if \(nuit\) \{\s*const ar = \(await gget\(j\.at, `\/me\/mailFolders\/archive\/messages/, 'Archive lu la nuit seulement');
  assert.match(src, /m\.aRanger = true; m\.deArchive = true;/);
  assert.match(src, /if \(m\.deArchive\) \{ await fetch\(/, 'sans règle : reste dans Archive, marqué vu');
  assert.match(src, /if \(m\.deArchive\) \{ if \(PUB\)/, 'pub archivée : Sans intérêt, jamais corbeille');
  assert.match(src, /if \(!m\.deArchive && estConnexion\(m\)/, 'code de connexion archivé : jamais corbeille');
  assert.match(src, /< ARCHIVE_TRIEE_DEPUIS\) \{/, 'plus de copie supposée après l’arrêt des copies');
});
