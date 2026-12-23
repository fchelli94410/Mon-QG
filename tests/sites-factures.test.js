// DC20 / SEC4 / SEC3 : robot des factures qui se connecte seul (pc/sites-factures.json, pc/sites.mjs, pc/coffre.mjs,
// pc/factures.mjs). Sans navigateur ni Windows : configuration, filtre des liens, arrêt sur code ou captcha, un essai,
// coffre (secret jamais en argument), aucun secret dans un journal, passage de relevé masqué.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validerConfig, avecDefauts, lienPermis, boutonPermis, blocage, prochaineDemande, masquer, enTetePassage, heureParis, ETATS, adressePermise, domaineDe, codeParSms, CHAMP_CODE, CAPTCHA_VISIBLE, sansRequete, dossierOneDrive, ADRESSES_INTERDITES } from '../pc/sites.mjs';
import { commandeCoffre, cible } from '../pc/coffre.mjs';
import { essaiDuJour, unEssai, bilanSeance, optionsPassage } from '../pc/seance.mjs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const TEXTE = lire('pc/sites-factures.json');
const CONF = JSON.parse(TEXTE);

test('config des sites : valide, ids uniques, https, RED et Orange gardés', () => {
  assert.deepEqual(validerConfig(CONF), []);
  const ids = CONF.sites.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes('redsfr') && ids.includes('orange'));
  assert.ok(CONF.sites.length >= 20, 'tous les sites de la collecte');
  for (const s of CONF.sites) {
    assert.match(s.connexion, /^https:\/\//, s.id);
    for (const k of ['documents', 'paiement', 'profil']) assert.ok(s[k] === null || /^https:\/\//.test(s[k]), `${s.id} ${k}`);
    assert.ok(s.source, `${s.id} : source (woob, invoice-collector ou relevé)`);
  }
});

test('D198 : options du passage : --frais seulement avec --passage, liste des sites, --sauf', () => {
  assert.deepEqual(optionsPassage(['--frais=orange,cleerz', '--sauf=booking,airbnb'], true), { frais: true, fraisSeuls: ['orange', 'cleerz'], sauf: ['booking', 'airbnb'] });
  assert.equal(optionsPassage(['--frais'], false).frais, false, 'jamais hors passage');
  assert.deepEqual(optionsPassage(['--frais'], true), { frais: true, fraisSeuls: null, sauf: [] });
  assert.match(lire('pc/passage-sites.bat'), /--passage --frais=[a-z,]+ --sauf=booking,airbnb/);
});

test('point 8 (D198) : tableau des sites relié au robot : chaque site du robot porte l’id de sa ligne dans Mon QG (qg), sans doublon', () => {
  const qg = CONF.sites.map((s) => s.qg);
  for (const s of CONF.sites) assert.match(String(s.qg), /^s-[a-z0-9-]+$/, `${s.id} : qg manquant`);
  assert.equal(new Set(qg).size, qg.length, 'deux sites du robot sur la même ligne de Mon QG');
  // les 3 espaces Crédit Agricole partagent l'adresse : seul l'id les sépare
  assert.deepEqual(CONF.sites.filter((s) => s.id.startsWith('cragr')).map((s) => s.qg).sort(), ['s-creditagricolechelsyinvest', 's-creditagricolefci', 's-creditagricoleperso']);
});

test('COL7 : pages documents / paiement / profil — le motif « déconnecté » ne les prend pas pour la page de connexion ; banques en lecture seule ; null = remarque', () => {
  for (const brut of CONF.sites) {
    const s = avecDefauts(brut);
    for (const k of ['documents', 'paiement', 'profil']) {
      if (!brut[k]) continue;
      assert.equal(s.deconnecte.test(brut[k]), false, `${brut.id} ${k} : pris pour la page de connexion`);
      const u = new URL(brut[k]);
      assert.doesNotMatch(u.pathname + u.hash, /virement|transfer|send-money|\/pay(?:er|now)?\b|signer|ordre/i, `${brut.id} ${k} : page d'action interdite`);
    }
    if (!brut.documents || !brut.paiement || !brut.profil) assert.ok(brut.remarque,`${brut.id} : dire en remarque pourquoi une adresse manque`);
  }
  const remplis = CONF.sites.filter((s) => s.documents || s.paiement || s.profil).map((s) => s.id);
  for (const id of ['redsfr', 'orange', 'ovh', 'openai', 'microsoft', 'hostinger', 'canalplus', 'paypal']) assert.ok(remplis.includes(id), id);
});

test('config des sites : aucun champ secret, aucun identifiant, numéro de compte ni impots.gouv / FranceConnect (SEC3)', () => {
  const sites = JSON.stringify(CONF.sites);
  for (const s of CONF.sites) assert.doesNotMatch([s.id, s.nom, s.connexion, s.documents, s.paiement, s.profil].join(' '), s.id === 'impotspart' ? /franceconnect/i : /impots|franceconnect/i, s.id); // D227 : seule exception, en lecture seule
  assert.doesNotMatch(TEXTE, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, 'aucune adresse e-mail');
  assert.doesNotMatch(TEXTE, /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,}/, 'aucun IBAN');
  assert.doesNotMatch(sites.replace(/https:\/\/[^"]+/g, ''), /\d{6,}/, 'aucun numéro de compte ou de client');
  assert.doesNotMatch(sites, /"(motDePasse|password|mdp|code|totp|secret|iban|login|email|identifiant)"\s*:\s*"[^"#.[:]*"/i);
  // le contrôle refuse un champ secret, un id en double, une adresse http ou impots.gouv
  const mauvais = { sites: [
    { id: 'a', nom: 'A', type: 'logiciel', connexion: 'https://a.fr/', source: 'x', motDePasse: 'oups' },
    { id: 'a', nom: 'A2', type: 'logiciel', connexion: 'http://a.fr/', source: 'x' },
    { id: 'impots', nom: 'Impôts', type: 'administration', connexion: 'https://www.impots.gouv.fr/', source: 'x' }
  ] };
  const pb = validerConfig(mauvais).join('\n');
  assert.match(pb, /champ « motDePasse » non permis/);
  assert.match(pb, /id en double/);
  assert.match(pb, /https/);
  assert.match(pb, /SEC3/);
  assert.ok(CONF.exclus.some((e) => /impots/i.test(e.nom)) && CONF.exclus.some((e) => /franceconnect/i.test(e.nom)));
});

test('valeurs par défaut sûres : champ mot de passe, identifiant visible, motif « déconnecté »', () => {
  const s = avecDefauts({ id: 'x', nom: 'X', type: 'banque', connexion: 'https://x.fr/' });
  assert.match(s.selecteurs.motDePasse, /input\[type=password\]:visible/);
  assert.match(s.selecteurs.identifiant, /input\[type=email\]:visible/);
  assert.equal(s.banque, true);
  assert.equal(s.connexionSeule, true);
  assert.ok(s.deconnecte.test('https://x.fr/login'));
  // 07/12 : toute fiche « banque » (PayPal compris) ne se connecte jamais seule : validation de Franck ;
  // 13/12 (D94) : sauf les sites à pavé de chiffres décrit (Crédit Agricole), tapé par le robot depuis le coffre (tests/clavier-virtuel.test.js)
  const banques = CONF.sites.filter((x) => x.type === 'banque' && !x.clavierVirtuel && !x.telephone); // D209 : telephone = validation de Franck dans son appli (N26)
  assert.ok(banques.some((x) => x.id === 'paypal'));
  for (const x of banques) { assert.equal(x.connexionSeule, false, x.id); assert.equal(avecDefauts(x).connexionSeule, false, x.id); }
});

test('filtre des liens : garde les PDF, refuse Payer, Valider, Virement, Signer, Modifier, Supprimer', () => {
  assert.equal(lienPermis({ texte: 'Télécharger la facture de novembre', href: '/factures/123' }), true);
  assert.equal(lienPermis({ texte: '', href: 'https://x.fr/doc/f.pdf?x=1' }), true);
  assert.equal(lienPermis({ texte: 'Télécharger', href: '#' }), true);
  assert.equal(lienPermis({ texte: 'Relevé de compte (PDF)', href: '' }), true);
  assert.equal(lienPermis({ texte: 'Fichier', href: '/f.pdf;jsessionid=1' }), true);
  for (const t of ['Payer ma facture', 'Valider', 'Faire un virement', 'Signer le contrat', 'Modifier mon RIB', 'Supprimer', 'Régler maintenant']) assert.equal(lienPermis({ texte: t, href: '/x.pdf' }), false, t);
  assert.equal(lienPermis({ texte: 'Mon profil', href: '/profil' }), false);
  // bouton de connexion : « Valider » refusé sur une banque
  assert.equal(boutonPermis('Valider', true), false);
  assert.equal(boutonPermis('Se connecter', true), true);
  assert.equal(boutonPermis('Valider', false), true);
  assert.equal(boutonPermis('Payer', false), false);
});

test('code SMS, double authentification ou captcha : arrêt pour ce site', () => {
  assert.equal(blocage('Saisissez le code reçu par SMS au 06 •• •• •• 12'), 'code');
  assert.equal(blocage('Double authentification : entrez le code'), 'code');
  assert.equal(blocage('Validez la connexion depuis votre appli'), 'code');
  assert.equal(blocage('Je ne suis pas un robot'), 'captcha');
  assert.equal(blocage('Vérification que vous êtes humain (Cloudflare)'), 'captcha');
  assert.equal(blocage('Vos factures : novembre 2026'), null);
});

test('une seule demande à Franck à la fois, la plus ancienne d’abord', () => {
  const d = prochaineDemande({ orange: { nom: 'Orange / Sosh', depuis: '2026-12-06T10:00:00Z', raison: 'code' }, airbnb: { nom: 'Airbnb', depuis: '2026-12-05T10:00:00Z', raison: 'captcha' } });
  assert.match(d.texte, /^Franck : Airbnb demande un code/);
  assert.equal(d.enAttente, 1);
  assert.equal(prochaineDemande({}), null);
});

test('un seul essai de connexion par site et par jour, même d’une séance à l’autre', () => {
  const registre = {};
  assert.equal(essaiDuJour(registre, 'orange', '2026-12-06'), true);
  assert.equal(essaiDuJour(registre, 'orange', '2026-12-06'), false);
  assert.equal(essaiDuJour(registre, 'orange', '2026-12-07'), true);
  const e = unEssai();
  assert.equal(e('free'), true);
  assert.equal(e('free'), false);
  // le robot vérifie les deux avant toute saisie
  assert.match(lire('pc/factures.mjs'), /!essai\(s\.id\) \|\| !essaiDuJour\(essais, s\.id, JOUR\)/);
});

test('bilan : états « connecté seul », « code à donner par Franck », « mot de passe absent du coffre », « page à régler »', () => {
  const b = bilanSeance({ a: { nom: 'A', etat: ETATS.seul }, b: { nom: 'B', etat: ETATS.code }, c: { nom: 'C', etat: ETATS.absent }, d: { nom: 'D', etat: ETATS.page }, e: { nom: 'E', ouverte: true } });
  assert.deepEqual(b.connectesSeuls, ['A']);
  assert.deepEqual(b.codesADonner, ['B']);
  assert.deepEqual(b.motsDePasseAbsents, ['C']);
  assert.deepEqual(b.pagesARegler, ['D']);
  assert.deepEqual(b.resteesOuvertes, ['E']);
});

test('coffre de Windows : le secret ne passe jamais en argument de ligne de commande', () => {
  const secret = 'Tr3s$ecret-Exemple!';
  const c = commandeCoffre('ecrire', cible('orange'), { u: 'franck', p: secret });
  assert.equal(c.exe, 'powershell.exe');
  const tout = c.args.join(' ');
  assert.ok(!tout.includes(secret), 'secret absent des arguments');
  const script = Buffer.from(c.args[c.args.indexOf('-EncodedCommand') + 1], 'base64').toString('utf16le');
  assert.ok(!script.includes(secret), 'secret absent du script');
  assert.match(script, /CredWriteW/);
  assert.match(script, /MonQG:orange/);
  assert.match(script, /\[Console\]::In\.ReadToEnd\(\)/);
  assert.ok(c.entree.includes(secret), 'le secret part par l’entrée standard');
  const l = commandeCoffre('lire', cible('orange', true));
  assert.equal(l.entree, '');
  assert.match(Buffer.from(l.args.at(-1), 'base64').toString('utf16le'), /CredReadW[\s\S]*MonQG:orange:totp/);
  assert.match(Buffer.from(commandeCoffre('ranger', cible('free')).args.at(-1), 'base64').toString('utf16le'), /Read-Host 'Mot de passe[^']*' -AsSecureString/);
  assert.throws(() => commandeCoffre('lire', "MonQG:x'; Remove-Item"), /invalide/);
});

test('aucun journal, erreur ou bilan ne contient une variable de secret', () => {
  for (const f of ['pc/factures.mjs', 'pc/coffre.mjs']) {
    const src = lire(f);
    for (const l of src.split('\n')) {
      if (/\blog\(|console\.|new Error\(|ecrireBilan\(|writeFileSync\(/.test(l)) assert.doesNotMatch(l, /\bacces\b|motDePasse|codeTotp|\bsecret\b|\bd\.p\b|r\.stdout|r\.stderr/, `${f} : ${l.trim()}`);
    }
  }
});

test('passage de relevé : masquage (IBAN, carte, cryptogramme, mot de passe, code) et en-tête', () => {
  const t = masquer('IBAN : FR76 3000 6000 0112 3456 7890 189\nCarte 4970 1234 5678 9012\nCryptogramme : 123\nMot de passe : Abc!234\nCode reçu : 482913\nTitulaire : Franck');
  assert.match(t, /FR •••• 0189/);
  assert.doesNotMatch(t, /3000 6000|0112 3456/);
  assert.match(t, /•••• •••• •••• 9012/);
  assert.doesNotMatch(t, /4970 1234/);
  assert.match(t, /Cryptogramme : •••/);
  assert.doesNotMatch(t, /Abc!234|482913|: 123\b/);
  assert.match(t, /Titulaire : Franck/);
  const quand = new Date('2026-12-06T16:30:00Z');
  const e = enTetePassage({ quand, site: { id: 'orange', nom: 'Orange / Sosh' }, url: 'https://espace-client.orange.fr/facture-paiement', connexion: 'connecté seul', mode: 'identifiant et mot de passe du coffre' });
  assert.match(e, /^Passage du 06\/12\/2026 17:30 \(heure de Paris\)/);
  assert.match(e, /Adresse : https:\/\/espace-client\.orange\.fr\/facture-paiement/);
  assert.match(e, /Connexion : connecté seul/);
  assert.match(e, /Mode de connexion constaté : identifiant et mot de passe du coffre/);
  assert.equal(heureParis(quand).jour, '2026-12-06');
});

test('passage de relevé : lecture seule, texte visible seulement (jamais la valeur d’un champ mot de passe), copie OneDrive', () => {
  const src = lire('pc/factures.mjs');
  const releve = src.slice(src.indexOf('async function releve'), src.indexOf('const bilan = {}'));
  assert.match(releve, /masquer\(/);
  assert.doesNotMatch(releve, /\.click\(|\.fill\(|screenshot|content\(\)|innerHTML/);
  assert.match(src, /document\.body\.innerText/);
  assert.doesNotMatch(src, /inputValue|outerHTML|innerHTML|screenshot/);
  assert.match(src, /dossierOneDrive\(process\.env, fs\.existsSync\)/);
  assert.match(src, /path\.join\(d, 'Passages sites', JOUR\)/);
  assert.match(src, /--passage/);
  assert.match(lire('pc/passage-sites.bat'), /factures\.mjs --passage/);
});

test('Chrome : vrai Chrome lancé par le robot puis piloté, sans --enable-automation, fermé à la fin', () => {
  const src = lire('pc/factures.mjs');
  assert.match(src, /--remote-debugging-port=/);
  assert.match(src, /--user-data-dir=/);
  assert.match(src, /--no-first-run/);
  assert.match(src, /connectOverCDP\(`http:\/\/127\.0\.0\.1:\$\{port\}`\)/);
  assert.doesNotMatch(src, /--enable-automation|launchPersistentContext/);
  assert.match(src, /Browser\.close/);
  assert.match(src, /Chrome introuvable/);
  assert.match(src, /MAX_PAR_SITE = 12/);
});

// --- Relecture du 06/12 (G1 à G3, points mineurs)
const FACTURES = lire('pc/factures.mjs');

test('G1 : saisie seulement sur une page https du domaine du site ; jamais Google, Apple, Facebook, Microsoft, FranceConnect', () => {
  assert.equal(domaineDe('https://login.orange.fr/'), 'orange.fr');
  const orange = avecDefauts(CONF.sites.find((x) => x.id === 'orange'));
  assert.deepEqual(orange.domaines, ['orange.fr']);
  assert.equal(adressePermise('https://login.orange.fr/x?y=1', orange.domaines), true);
  assert.equal(adressePermise('https://espace-client.orange.fr/', orange.domaines), true);
  assert.equal(adressePermise('http://login.orange.fr/', orange.domaines), false, 'http refusé');
  assert.equal(adressePermise('https://orange.fr.pirate.com/', orange.domaines), false);
  assert.equal(adressePermise('https://faux-orange.fr/', orange.domaines), false);
  assert.equal(adressePermise('https://accounts.google.com/', orange.domaines), false);
  assert.equal(adressePermise('https://app.franceconnect.gouv.fr/', ['gouv.fr']), false, 'SEC3');
  assert.equal(adressePermise('https://cfspart.impots.gouv.fr/', ['gouv.fr']), false, 'SEC3');
  assert.ok(ADRESSES_INTERDITES.test('https://app.franceconnect.gouv.fr/api/v1/authorize'));
  for (const t of ['Continuer avec Facebook', 'Continue with Google', 'Se connecter avec Apple', 'Compte Microsoft', 'S’identifier avec FranceConnect']) {
    assert.equal(boutonPermis(t, false), false, t);
    assert.equal(lienPermis({ texte: t, href: '/x.pdf' }), false, t);
  }
  assert.equal(boutonPermis('Continuer', false), true);
  assert.match(validerConfig({ sites: [{ id: 'a', nom: 'A', type: 'logiciel', connexion: 'https://a.fr/', source: 'x', domaines: ['franceconnect.gouv.fr'] }] }).join(' '), /SEC3/);
  // chaque saisie est précédée du contrôle du domaine, et la navigation vers impots.gouv / FranceConnect est coupée
  const lignes = FACTURES.split('\n');
  lignes.forEach((l, i) => { if (/\.fill\(/.test(l)) assert.match(lignes.slice(Math.max(0, i - 3), i).join('\n'), /horsDomaine\(page, s\)/, `contrôle du domaine avant : ${l.trim()}`); });
  assert.match(FACTURES, /ctx\.route\(ADRESSES_INTERDITES, gardeImpots\)/); assert.match(FACTURES, /ctxFrais\.route\(ADRESSES_INTERDITES, gardeImpots\)/); assert.doesNotMatch(FACTURES, /lectureImpots|LECTURES/); // D227
});

test('G2 : masquage renforcé (insécables, minuscules, compte, cryptogramme visuel, mot de passe à la ligne, jetons) ; code postal, e-mail et téléphone visibles', () => {
  const t = masquer([
    'IBAN FR76 3000 6000 0112 3456 7890 189',
    'iban : fr76 3000 6000 0112 3456 7890 189',
    'Carte 4970 1234 5678 9012',
    'N° de compte : 0001234567A',
    'Cryptogramme visuel : 123',
    'Mot de passe',
    'hunter2',
    'Lien : https://site.fr/paiement?token=abc123&sid=XYZ#frag',
    'Code postal : 13200',
    'E-mail : franck@example.fr',
    'Téléphone : 06 12 34 56 78'
  ].join('\n'));
  assert.doesNotMatch(t, /3000|0112|3456/);
  assert.equal((t.match(/FR •••• 0189/g) || []).length, 2);
  assert.match(t, /•••• •••• •••• 9012/);
  assert.doesNotMatch(t, /4970/);
  assert.doesNotMatch(t, /0001234567A/);
  assert.match(t, /compte : •••• 567A/);
  assert.match(t, /Cryptogramme visuel : •••/);
  assert.doesNotMatch(t, /hunter2/);
  assert.doesNotMatch(t, /token|abc123|XYZ|frag/);
  assert.match(t, /https:\/\/site\.fr\/paiement/);
  assert.match(t, /Code postal : 13200/);
  assert.match(t, /franck@example\.fr/);
  assert.match(t, /06 12 34 56 78/);
  assert.equal(sansRequete('voir https://a.fr/p?x=1 et https://b.fr/q#y'), 'voir https://a.fr/p et https://b.fr/q');
  assert.match(enTetePassage({ site: { id: 'a', nom: 'A' }, url: 'https://a.fr/p?session=123' }), /Adresse : https:\/\/a\.fr\/p\n/);
});

test('G3 : tout le travail après le lancement de Chrome est dans try/finally ; Chrome toujours fermé (arbre de processus sous Windows)', () => {
  const debut = FACTURES.indexOf('const proc = lancerChrome(chrome, { visible: VOIR, port })');
  assert.ok(debut > 0);
  const suite = FACTURES.slice(debut);
  assert.doesNotMatch(suite, /process\.exit\(/, 'aucune sortie brutale qui sauterait la fermeture');
  assert.match(suite, /try \{[\s\S]*connectOverCDP[\s\S]*passerLesSites\(\)[\s\S]*\} finally \{\s*await fermerChrome\(navigateur, proc\);\s*\}/);
  assert.match(FACTURES, /spawnSync\('taskkill', \['\/PID', String\(proc\.pid\), '\/T', '\/F'\]/);
});

test('mineur 1 : liens interdits élargis, liens anglais de facture permis', () => {
  for (const t of ['Confirmer', 'Paiement', 'Recevoir par courrier', 'Activer', 'Désactiver', 'Demander un duplicata', 'Contester', 'Échelonner', "S'inscrire", 'Annuler', 'Enregistrer', 'Pay now', 'Confirm', 'Delete', 'Cancel', 'Submit']) assert.equal(lienPermis({ texte: t, href: '/x.pdf' }), false, t);
  for (const t of ['Download invoice', 'Télécharger', 'télécharger le relevé', 'PDF']) assert.equal(lienPermis({ texte: t, href: '/doc/1' }), true, t);
  assert.equal(lienPermis({ texte: '', href: 'https://espace-client.orange.fr/facture-paiement/123/f.pdf' }), true, 'le mot paiement dans le chemin ne bloque pas un PDF');
});

test('mineur 3 : champ de code jamais un code postal ; code par SMS = jamais de TOTP', () => {
  assert.match(CHAMP_CODE, /:not\(\[name\*=postal i\]\)/);
  assert.match(CHAMP_CODE, /:not\(\[name\*=zip i\]\)/);
  assert.equal(codeParSms('Saisissez le code reçu par SMS'), true);
  assert.equal(codeParSms('Code envoyé au téléphone 06 •• •• •• 12'), true);
  assert.equal(codeParSms('Saisissez le code de votre appli d’authentification'), false);
  assert.equal(codeParSms('Code de l’appli\nMot de passe oublié ? Recevez un code par SMS'), false);
});

test('mineur 4 : « mot de passe oublié ? code par SMS » et « protégé par reCAPTCHA » ne bloquent pas ; captcha visible seulement', () => {
  assert.equal(blocage('Identifiant\nMot de passe oublié ? Recevez un code par SMS\nSe connecter'), null);
  assert.equal(blocage('Ce site est protégé par reCAPTCHA et les règles de confidentialité de Google'), null);
  assert.equal(blocage('This site is protected by reCAPTCHA and the Google Privacy Policy'), null);
  assert.equal(blocage('Saisissez le code reçu par SMS'), 'code');
  assert.match(CAPTCHA_VISIBLE, /:not\(\[src\*="size=invisible"\]\)/);
  // avant l'envoi, seul un captcha visible arrête ; le texte n'est lu qu'après l'envoi
  const conn = FACTURES.slice(FACTURES.indexOf('async function connecterSeul'), FACTURES.indexOf('const RESULTATS'));
  assert.match(conn, /if \(await visiblePremier\(page, CAPTCHA_VISIBLE\)\) return \{ resultat: 'captcha'/);
  assert.doesNotMatch(conn.slice(0, conn.indexOf('champMdp.fill')), /blocage\(await texteDe/);
});

test('mineur 5 : resté sur la page de connexion = « mot de passe refusé ? », plus d’essai jusqu’au nouveau rangement', () => {
  const d = prochaineDemande({ free: { nom: 'Free (box)', depuis: '2026-12-06T10:00:00Z', raison: 'refuse' } });
  assert.match(d.texte, /^Franck : Free \(box\) mot de passe refusé \?/);
  assert.match(FACTURES, /if \(s\.deconnecte\.test\(page\.url\(\)\) && \(await visiblePremier\(page, s\.selecteurs\.motDePasse\)\)\) return \{ resultat: 'refuse'/);
  assert.match(FACTURES, /if \(demandes\[s\.id\] && !\(s\.clavierVirtuel && demandes\[s\.id\]\.raison === 'code'\)\) return/); // D94 : seule exception, validation téléphone du pavé
});

test('mineurs 6 et 7 : ranger un mot de passe efface la demande et l’essai du jour ; réponse du coffre illisible = message fixe', () => {
  const c = lire('pc/coffre.mjs');
  assert.match(c, /\['demandes-franck\.json', 'essais-connexion\.json'\]/);
  assert.match(c, /try \{ d = JSON\.parse\(sortie\); \} catch \{ throw new Error\(`coffre de Windows : réponse illisible pour \$\{idSite\}`\); \}/);
});

test('mineurs 8 et 9 : journal sans requête et limité à 20 éléments ; délai global par site, onglets en plus fermés', () => {
  const PRISE = readFileSync(new URL('../pc/telecharger.mjs', import.meta.url), 'utf8'); // D206 : sorti de factures.mjs
  assert.match(PRISE, /page \$\{o\.cleFixe \? new URL\(liste\)\.hostname : sansRequete\(liste\)\}/);
  assert.match(PRISE, /els\.slice\(0, 20\)/);
  assert.match(FACTURES, /const fin = Date\.now\(\) \+ TEMPS_MAX_SITE;/);
  assert.match(FACTURES, /await connecterSeul\(page, s, fin\)/);
  assert.ok((FACTURES.match(/if \(Date\.now\(\) > fin\) return TEMPS;/g) || []).length >= 3);
  assert.match(FACTURES, /for \(const p of ctx\.pages\(\)\) if \(!avant\.has\(p\)\) await p\.close\(\)/);
});

test('mineur 11 : OneDrive seulement si « 00 - Claude » existe (QG_ONEDRIVE, OneDriveCommercial, puis OneDrive), sinon message dans le bilan', () => {
  const existe = (d) => d.replace(/\\/g, '/') === '/od-perso/00 - Claude';
  assert.equal(dossierOneDrive({ OneDriveCommercial: '/od-pro', OneDrive: '/od-perso' }, existe).replace(/\\/g, '/'), '/od-perso/00 - Claude');
  assert.equal(dossierOneDrive({ OneDriveCommercial: '/od-pro' }, existe), null);
  assert.equal(dossierOneDrive({}, existe), null);
  assert.match(FACTURES, /dossier OneDrive « 00 - Claude » introuvable/);
  assert.match(FACTURES, /onedrive \? \{ onedrive \} : \{\}/);
});

// --- Contre-relecture du 06/12
test('contre-relecture 1 : compte sous son titre, RIB en tableau, séparateurs quelconques, IBAN sur deux lignes, ;jsessionid, affichage propre', () => {
  const t = masquer([
    'Numéro de compte',
    '12345678901',
    'Banque\tGuichet\tCompte\tClé',
    '30006\t00001\t12345678901\t89',
    'IBAN : FR76  3000.6000  0112',
    '3456 7890 189',
    'Clé RIB 89',
    'Carte 4970..1234',
    '5678 9012',
    'Adresse https://a.fr/compte;jsessionid=ABC123?x=1',
    'Mot de passe ••••••••',
    'Mot de passe oublié ?',
    'Tél : 06 12 34 56 78 - 01 23 45 67 89'
  ].join('\n'));
  assert.doesNotMatch(t, /12345678901|30006|00001|3000|0112|3456|4970|1234\n5678|ABC123|jsessionid/);
  assert.match(t, /Numéro de compte\n•••• 8901/);
  assert.match(t, /Banque\tGuichet\tCompte\tClé\nRIB •••• 8901/);
  assert.match(t, /IBAN : FR •••• 0189\nClé RIB 89/, 'le mot « Clé » n’est pas avalé');
  assert.doesNotMatch(t, /\d{2}Clé|•••• 01Clé/);
  assert.match(t, /Carte •••• •••• •••• 9012/);
  assert.match(t, /https:\/\/a\.fr\/compte\n/);
  assert.match(t, /Mot de passe ••••••\n/);
  assert.doesNotMatch(t, /•••••• ••••••/);
  assert.match(t, /Mot de passe oublié \?/);
  assert.match(t, /06 12 34 56 78 - 01 23 45 67 89/, 'deux téléphones qui se suivent restent visibles');
  assert.equal(sansRequete('https://a.fr/p;jsessionid=1'), 'https://a.fr/p');
});

test('contre-relecture 2 : liste blanche des liens (télécharger, download, PDF ou fichier .pdf seulement)', () => {
  for (const [t, h] of [['Facture de novembre', '/factures/123'], ['Relevé de compte', ''], ['Invoice', '/doc/1'], ['Receipt', '/r/2'], ['Voir le détail', '/detail']]) assert.equal(lienPermis({ texte: t, href: h }), false, t);
  assert.equal(lienPermis({ texte: 'Voir', href: '/doc/f.PDF?v=2' }), true);
  assert.equal(lienPermis({ texte: 'Télécharger et payer', href: '/x.pdf' }), false, 'mots interdits toujours refusés');
});

test('contre-relecture 4 : « mot de passe refusé » seulement sur la page de connexion ET avec un champ mot de passe visible', () => {
  assert.doesNotMatch(FACTURES, /deconnecte\.test\(page\.url\(\)\) \|\| \(await visiblePremier/);
});

test('D198 : Free veut l’identifiant « fbx… » : le robot écarte une fiche du coffre dont l’identifiant n’a pas la forme demandée', () => {
  const free = CONF.sites.find((s) => s.id === 'free');
  const motif = new RegExp(free.identifiantMotif, 'i');
  assert.ok(motif.test('fbx12345678') && !motif.test('nom@exemple.invalid'), 'adresse mail refusée, fbx accepté');
  for (const s of CONF.sites) if (s.identifiantMotif) assert.doesNotThrow(() => new RegExp(s.identifiantMotif), s.id);
  const src = lire('pc/factures.mjs');
  assert.match(src, /const numero = caseNumero\(s, Object\.keys\(SITES\)\);[^\n]*\n\s*let acces = bon\(lireCoffre\(s\.id\)\) \|\| \(numero \? bon\(lireCoffre\(numero\)\) : null\)/, 'les deux fiches du coffre passent par le même contrôle');
  assert.match(src, /mds-button/, 'Crédit Agricole : bouton <mds-button> cherché par son texte');
});

// D207 (15/12/2026) : RED a répondu « Compte bloqué » ; chaque nouvel essai prolonge le blocage
test('D207 : RED en pause partout (robot du PC, passage en fenêtre neuve, robot GitHub)', () => {
  const red = JSON.parse(lire('pc/sites-factures.json')).sites.find((s) => s.id === 'redsfr');
  assert.equal(red.connexionSeule, false);
  assert.match(red.remarque, /D207/);
  assert.doesNotMatch(lire('pc/passage-sites.bat'), /redsfr/);
  const robot = lire('robots/sites.mjs');
  assert.match(robot, /redsfr: \{ login: '[^']+', enPause: /);
  const moteur = lire('robots/passage-sites.mjs'); // D482 : moteur sorti de sites.mjs
  assert.ok(moteur.indexOf('if (fiche.enPause)') > 0 && moteur.indexOf('if (fiche.enPause)') < moteur.indexOf('await comptesDuCoffre(site)'), 'pause lue avant les accès');
});

test('D283 : ordre des sites figé : les demandes « À toi de faire » disent « tape 27 » dans ranger-mot-de-passe ; un nouveau site se met à la fin', () => {
  const ordre = 'redsfr orange free saur cleerz airbnb abritel booking etcgestion axa ag2r urssaf francetravail infogreffe openai microsoft ovh hostinger notion canalplus cragr cragrperso cragrchelsy lcl bred sg paypal n26 bunq traderepublic binance impotspart airbnbarles'.split(' ');
  assert.deepEqual(CONF.sites.slice(0, ordre.length).map((s) => s.id), ordre);
});
