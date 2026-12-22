// Page d'accueil « Mes comptes » (20/11) : les 4 outils de gestion côte à côte (LMNP, Perso et les sociétés de config/gestion.json).
// Chaque carte se remplit seule dès que son outil répond (une lenteur OneDrive n'en bloque aucune autre).
(function () {
  const app = document.getElementById('app');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = (n) => (n == null || !Number.isFinite(Number(n)) ? '–' : Math.round(n).toLocaleString('fr-FR') + ' €');
  const ICO = {
    maison: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/></svg>',
    perso: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
    holding: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M12 7.5v4M12 11.5 6.5 17M12 11.5l5.5 5.5"/></svg>',
    societe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18"/></svg>'
  };
  const SOC = (window.QG_REGLAGES || { societes: [] }).societes, PRINC = SOC.find((x) => x.principale) || SOC[0] || { court: 'la société' };
  const AN = new Date().getFullYear(); // 20/11 (audit) : l'année en cours, plus 2026 écrit en dur
  const OUTILS = [
    { id: 'lmnp', nom: 'Locations meublées', role: 'Biens en location meublée', ico: 'maison', c: '#1F7A45', url: '/lmnp', manque: '/api/lmnp?an=' + AN, chiffres: '/api/lmnp?vue=chiffres&an=' + AN },
    { id: 'perso', nom: 'Mes impôts perso', role: 'Déclaration, Pinel, PER, revenus fonciers', ico: 'perso', c: '#2563EB', url: '/perso', manque: '/api/gestion?s=perso&an=' + AN, chiffres: '/api/perso' },
    // 07/12 (T13) : sociétés tenues lues dans public/reglages.js (config/gestion.json : nom, rôle, icône, couleur, ordre)
    ...SOC.slice().sort((x, y) => (x.carte.ordre || 99) - (y.carte.ordre || 99)).map((x) => ({ id: x.id, nom: x.nom, role: x.carte.role || '', ico: x.carte.ico || 'societe', c: x.carte.couleur || '#475569', url: '/' + x.id, manque: '/api/gestion?s=' + x.id + '&an=' + AN, chiffres: '/api/home?op=' + x.id, societe: true })),
    // 26/11 (Franck) : sociétés où il a des intérêts, en contrôle seulement (bilan, PV d'AG, compte courant)
    { id: 'participations', nom: 'Sociétés (contrôle)', role: 'Sociétés suivies en contrôle', ico: 'holding', c: '#475569', url: '/gestion?s=participations', manque: '/api/gestion?s=participations&an=' + AN, chiffres: null, controle: true }
  ];
  const etat = {};
  const avant = {}; // 26/11 : ce qui manque encore pour l'année précédente (même lecture, AN - 1)

  // 22/12/2026 (audit É-E3, É-E5) : une lecture en erreur, sans liste ou incomplète ne vaut jamais « rien ne manque ».
  // Rend la raison, ou '' si la lecture est complète. Même règle que l'alerte rouge de public/lmnp-jeu.js, plus les sources non lues.
  const ATTENTE = 120000, TROP_LONG = 'pas de réponse depuis 2 minutes : recharge la page';
  const enRetard = {}; // clé = outil + lecture : réponse pas arrivée après 2 minutes (jamais rangé comme une réponse)
  function doute(m) {
    if (m.erreur) return 'lecture en erreur';
    if (!Array.isArray(m.biens || m.groupes)) return 'réponse illisible';
    return (m.erreursLecture || []).length || (m.verifPartout && m.verifPartout.erreur) || (m.sourcesNonLues || []).length || m.fiable === false ? 'lecture incomplète' : '';
  }

  // 26/11 (Franck) : « À prendre sur chaque site » : toutes les cases rouges des 4 outils (année en cours et précédente),
  // regroupées par site ou personne à qui demander, pour tout prendre en une seule visite.
  const site = (ou) => {
    const t = String(ou || 'Autre').replace(/\s*\(.*$/, '').replace(/,.*$/, '').trim();
    if (/cr[ée]dit agricole pro/i.test(t)) return 'Crédit Agricole Pro (sociétés)';
    if (/cr[ée]dit agricole/i.test(t)) return 'Crédit Agricole (perso)';
    if (/impots\.gouv/i.test(t)) return 'impots.gouv';
    if (/\bcabinet\b|expert-comptable/i.test(t)) return 'cabinet (à demander)'; // 07/12 (T13) : plus le nom du cabinet écrit en dur
    return t || 'Autre';
  };
  function aPrendre() {
    const sites = new Map();
    const ajouter = (src, outil, an) => {
      if (!src || src.erreur || src.close) return; // 04/12 : année close (2025) = rien à prendre
      for (const g of src.biens || src.groupes || []) for (const d of g.docs || []) {
        // 04/12 : « introuvable » = déjà tranché par Franck (ex. contrat Cleerz) : jamais redemandé
        const cs = (d.cases || []).filter((c) => c.etat === 'manque');
        if (!cs.length) continue;
        const k = site(d.ou);
        if (!sites.has(k)) sites.set(k, []);
        sites.get(k).push({ outil, qui: g.nom, doc: d.nom, an, quand: cs.map((c) => c.libelle).join(', ') });
      }
    };
    for (const o of OUTILS) { ajouter(avant[o.id], o.nom, AN - 1); ajouter((etat[o.id] || {}).manque, o.nom, AN); }
    return [...sites.entries()].sort((a, b) => b[1].length - a[1].length);
  }
  function blocSites() {
    const pret = OUTILS.every((o) => avant[o.id] && (etat[o.id] || {}).manque);
    const liste = aPrendre();
    if (!pret) return `<div class="carte2 sites"><h3>À prendre sur chaque site</h3><p>${Object.values(enRetard).some(Boolean) ? 'Lecture trop longue : ' + TROP_LONG : 'Lecture des outils…'}</p></div>`;
    // cases à revérifier et dépenses sans papier : pas dans la liste par site, donc dites ici avec la déclaration et l'année
    const autres = OUTILS.flatMap((o) => [[avant[o.id], AN - 1], [etat[o.id].manque, AN]].map(([m, an]) => [m.close ? 0 : (avancement(m) || {}).reste || 0, `${o.nom} ${an}`])).filter(([n]) => n);
    const malLus = OUTILS.filter((o) => doute(avant[o.id]) || doute(etat[o.id].manque)).map((o) => o.nom);
    const reserve = malLus.length ? `<p class="erreur">Lecture incomplète : ${esc(malLus.join(', '))}. Il peut manquer autre chose.</p>` : '';
    if (!liste.length && reserve) return `<div class="carte2 sites"><h3>À prendre sur chaque site</h3>${reserve}</div>`;
    if (!liste.length) return `<div class="carte2 sites"><h3>À prendre sur chaque site</h3><p>${autres.length ? `Papiers à récupérer ou à revoir : ${esc(autres.map(([n, nom]) => `${nom} (${n})`).join(', '))}.` : 'Rien à récupérer.'}</p></div>`;
    return `<div class="carte2 sites"><h3>À prendre sur chaque site</h3>
      <p>Avant d’aller sur un site, ouvre sa liste : on prend tout en une fois. Dépose les fichiers dans Téléchargements, le robot les range la nuit.</p>${reserve}
      ${liste.map(([k, l]) => `<details class="site"><summary><b>${esc(k)}</b> <span class="etat rouge">${l.length}</span></summary>
        <ul class="feuille">${l.map((x) => `<li><span><b>${esc(x.doc)}</b> — ${esc(x.qui)} (${esc(x.outil)}, ${x.an})</span><span class="etat gris">${esc(x.quand)}</span></li>`).join('')}</ul></details>`).join('')}
    </div>`;
  }

  // Rôle affiché : les noms des biens ou des sociétés lus dans la réponse (config/), sinon le libellé générique
  function roleDe(o) {
    const m = (etat[o.id] || {}).manque || {};
    const noms = (o.id === 'lmnp' ? (m.biens || []).filter((b) => b.couleur) : o.id === 'participations' ? (m.groupes || []) : []).map((b) => b.nom);
    return noms.length ? noms.join(', ') : o.role;
  }
  async function api(url) {
    const r = await fetch(url, { credentials: 'same-origin' });
    if (r.status === 401) { const e = new Error('connexion'); e.connexion = true; throw e; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.message || j.erreur || 'Erreur ' + r.status);
    return j;
  }
  function connexion(msg) {
    app.innerHTML = `<form class="connexion"><h1>Mes comptes</h1><input type="password" autocomplete="current-password" placeholder="Mot de passe Mon QG" required>
      <button class="btn" type="submit">Entrer</button>${msg ? `<p class="erreur">${esc(msg)}</p>` : ''}</form>`;
    const f = app.querySelector('form');
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: f.querySelector('input').value }) });
      if (r.ok) demarrer(); else connexion('Mot de passe incorrect.');
    };
  }

  // Ce que chaque carte montre : un grand chiffre, deux lignes, l'état des documents
  function resume(o) {
    const e = etat[o.id] || {};
    // 20/11 (audit) : chiffres en erreur ou registre absent → la carte le dit (plus de TypeError qui figeait la page)
    const d = e.chiffres && !e.chiffres.erreur && !e.chiffres.absent ? e.chiffres : null;
    if (e.chiffres && !d) return { indispo: e.chiffres.absent ? 'Chiffres indisponibles : registre de l’année absent' : 'Chiffres indisponibles' };
    try { return resumeDe(o, d); } catch { return { indispo: 'Chiffres indisponibles' }; }
  }
  // 26/11 (Franck) : les mêmes lignes, dans le même ordre, sur chaque carte, pour comparer d'un coup d'œil :
  //   grand chiffre = Résultat de l'année ; puis Revenus de l'année, Impôt de l'année, Résultat de l'année d'avant.
  //   Résultat : bénéfice ou perte (LMNP : recettes − charges, avant amortissements ; perso : revenu imposable − impôts).
  // 04/12 (audit M10) : l'année des libellés est celle des CHIFFRES montrés (d.annee pour perso, FCI, Chelsy : estimation 2026
  // même en janvier 2027), plus l'année du calendrier. OneDrive en panne : la carte le dit (chiffres de départ).
  const memes = (an, resultat, libResultat, revenus, impot, avant, plus) => ({
    nb: eur(resultat), lib: `résultat ${an} ${libResultat}`,
    lignes: [[`Revenus ${an}`, eur(revenus)], [`Impôt ${an}`, impot], [`Résultat ${an - 1}`, avant == null ? '–' : eur(avant)], ...(plus || [])]
  });
  // 05/12 (audit 7) : une correction des chiffres communs écartée (ignorees, ex. « 6.392 ») est dite sur la carte, comme sur la page
  const horsLigne = (d) => [...(d.incomplet || d.horsLigne ? [['⚠ OneDrive indisponible', 'chiffres de départ']] : []),
    ...((d.ignorees || []).length ? [['⚠ Correction ignorée (montant illisible)', d.ignorees.map((i) => i.valeur).join(', ')]] : [])];
  // Signaux de doute du moteur LMNP : erreurs ou autocontrôle KO = ne pas déclarer ; écart non expliqué avec la base commune = vérifier
  const doutesLMNP = (c, pre = '') => !c ? [] : (c.erreurs || []).length || (c.autocontrole && !c.autocontrole.ok) ? [[pre + '⚠ Registre en erreur', 'ne pas déclarer']]
    : (c.coherence || []).some((x) => !x.ok) ? [[pre + '⚠ Écart avec la base commune', 'à vérifier']]
    // 05/12 (audit 8) : base commune non lue, correction ignorée ou autre source illisible = vérifier avant de déclarer
    : (c.sourcesNonLues || []).length ? [[pre + (c.sourceCommune ? '⚠ Base commune non lue / correction ignorée' : '⚠ Source non lue'), 'vérifier avant de déclarer']] : [];
  function resumeDe(o, d) {
    if (o.id === 'perso' && d) {
      const s = d.anEstime.sansSalaire;
      // 04/12 (audit B4) : impôt DÛ pour l'année, pas le solde à payer (le prélèvement à la source n'est pas déduit)
      return memes(d.annee || AN, s.revenuImposable - s.totalAPayer, 'prévu (revenu imposable − impôts)', s.revenuImposable, eur(s.totalAPayer) + ' dû (avec prélèvements)',
        d.anClos.revenuImposable - ((d.anClos.avis && d.anClos.avis.impot) || 0), [...horsLigne(d)]);
    }
    if (o.societe && d) return memes(d.annee || AN, d.anEstime.resultat, 'prévu', d.anEstime.totalProduits, eur(d.anEstime.impot) + ' (impôt sur les sociétés)', d.anClos.resultat, horsLigne(d));
    if (o.id === 'lmnp' && d && d.total) { // montants du registre en centimes
      const e = etat[o.id] || {};
      const d25 = e.chiffres25 && e.chiffres25.total ? e.chiffres25.total.avantAmort / 100 : null;
      const imposable = (d.fiscal ? d.fiscal.imposable : 0) / 100;
      return memes(d.an || AN, d.total.avantAmort / 100, 'à ce jour (avant amortissements)', d.total.recettes / 100,
        imposable ? `${eur(imposable)} imposable (dans l’impôt perso)` : '0 € (rien d’imposable)', d25,
        // 04/12 (audit 6) : erreurs du moteur ou autocontrôle KO = la carte le dit, jamais « rien d'imposable » sans réserve
        // 05/12 (audit 7) : la ligne « Résultat » de l'année d'avant porte aussi les erreurs de SON registre
        [...doutesLMNP(d), ...(d25 == null ? [] : doutesLMNP(e.chiffres25, `Résultat ${(d.an || AN) - 1} : `))]);
    }
    return null;
  }
  function pastilleManque(o) {
    const m = (etat[o.id] || {}).manque;
    if (!m) return `<span class="etat gris">${enRetard[o.id + '|manque'] ? 'Documents : ' + TROP_LONG : 'Lecture de OneDrive…'}</span>`;
    if (m.erreur) return '<span class="etat gris">Documents : indisponible</span>';
    const n = aRecuperer(m), d = doute(m);
    if (d) return `<span class="etat gris">Documents : ${d}${n ? `, au moins ${n} manquant${n > 1 ? 's' : ''}` : ''}</span>`;
    if (n) return `<span class="etat rouge">${compter(m) ? `${n} document${n > 1 ? 's' : ''} manquant${n > 1 ? 's' : ''}` : `${n} papier${n > 1 ? 's' : ''} à récupérer ou à revoir`}</span>`;
    // 22/12/2026 : verte seulement si la ligne d'arrivée est prête (banque, contrôle et signature compris) ; sinon grise, avec la raison
    if (!o.controle && (arrivee(o) || {}).pct === 100) return '<span class="etat vert">Tout est là</span>';
    const a = avancement(m);
    return `<span class="etat gris">${a.rienDu ? 'Aucun papier dû pour l’instant' : 'Aucun papier manquant' + (a.verif ? `, ${a.verif} à vérifier` : o.controle ? '' : ', mais pas fini')}</span>`;
  }
  // 20/11 (audit) : compté comme le jeu « On en est où ? » (un par document, hors déposés) pour que les chiffres concordent
  const compter = (m) => (window.LMNPJeu && window.LMNPJeu.compter ? window.LMNPJeu.compter(m) : (m.total && m.total.manque) || 0);
  // 22/12/2026 : une case à revérifier ou une dépense sans papier n'est pas dans ce compteur ; zéro n'est dit que si la ligne dit zéro aussi
  const aRecuperer = (m) => compter(m) || (avancement(m) || {}).reste || 0;
  function carte(o) {
    const r = resume(o);
    const corps = o.controle ? '<p class="role">Contrôle seulement : bilan, PV d’AG et compte courant chaque année, demandés à l’expert-comptable.</p>'
      : r && r.indispo ? `<p class="etat gris">${esc(r.indispo)}</p>`
      : r
      ? `<div class="chiffre"><span class="nb">${esc(r.nb)}</span><span class="lib">${esc(r.lib)}</span></div>
         <div class="lignes">${r.lignes.map(([a, b]) => `<div><span>${esc(a)}</span><span>${esc(b)}</span></div>`).join('')}</div>`
      : enRetard[o.id + '|chiffres'] ? `<p class="etat gris">Chiffres : ${TROP_LONG}</p>`
      : '<div class="squelette" style="width:55%;height:30px"></div><div class="squelette"></div><div class="squelette" style="width:80%"></div>';
    const sep = o.url.includes('?') ? '&' : '?';
    const manque = `${o.url}${sep}o=manque`;
    return `<article class="outil" style="--c:${o.c}">
      <div class="tete"><div class="ico">${ICO[o.ico]}</div><div><h2>${esc(o.nom)}</h2><p class="role">${esc(roleDe(o))}</p></div></div>
      ${corps}
      <div>${pastilleManque(o)}</div>
      <div class="actions"><a class="plein" href="${o.url}">Ouvrir</a><a href="${manque}">Ce qui manque</a>${o.controle ? '' : `<a href="${o.url}${sep}o=collecte">Collecte</a>`}</div>
    </article>`;
  }
  function totalManque() {
    // n'attend que les réponses (une erreur est une réponse) ; « incomplet » si un outil n'a pas pu être lu
    let n = 0, pret = true; const erreurs = [];
    for (const o of OUTILS) { const m = (etat[o.id] || {}).manque; if (!m) { pret = false; continue; } if (doute(m)) erreurs.push(o.nom); if (!m.erreur) n += aRecuperer(m); }
    return { n, pret, erreurs, tous: OUTILS.every((o) => ((etat[o.id] || {}).manque || {}).erreur) };
  }
  // 05/12 (Franck : « qu'est-ce qui fait qu'on arrive au bout ? ») : la ligne d'arrivée, une ligne par déclaration.
  // % = papiers reçus (ou vérifiés) sur papiers dus à ce jour ; « pas encore dus » et « introuvables » (tranchés) ne comptent pas.
  function avancement(m) {
    if (!m || m.erreur) return null;
    if (!Array.isArray(m.biens || m.groupes)) return { pct: 0, ok: 0, du: 0, reste: 0, verif: 0, doute: doute(m) };
    let ok = 0, reste = 0, verif = 0, tranche = !!m.close, aVenir = false;
    for (const g of m.biens || m.groupes || []) for (const d of g.docs || []) for (const c of d.cases || []) {
      if (c.etat === 'ok') ok++; else if (c.etat === 'manque' || c.etat === 'a_reverifier') reste++; else if (c.etat === 'a_verifier') verif++; else if (c.etat === 'introuvable') tranche = true; else if (c.etat === 'a_venir') aVenir = true;
    }
    const du = ok + reste + verif;
    // 22/12/2026 : rien de dû = 100 % seulement si l'année est close ou si tout est tranché « introuvable »
    return { pct: du ? Math.floor((ok * 100) / du) : tranche ? 100 : 0, ok, du, close: !!m.close, reste, verif, doute: doute(m), rienDu: !du && !tranche, aVenir };
  }
  // 22/12/2026 (audit EL-2) : la signature, tant qu'elle n'est pas lue ET confirmée par la feuille du moment, empêche 100 %.
  // op=feuille recalcule les chiffres : demandé une seule fois, et seulement pour une déclaration qui a une signature.
  let feuilles = {};
  function resteSignature(o) {
    if (!feuxEtat) return enRetard.feux ? `signature : ${TROP_LONG}` : 'signature pas encore lue';
    if (feuxEtat.erreur || !feuxEtat.signatures || feuxEtat.signatures[o.id] === undefined) return 'signature illisible';
    if (!feuxEtat.signatures[o.id]) return 'chiffres pas finis : feuille pas signée';
    const f = feuilles[o.id];
    if (!f || f.attente) return enRetard[o.id + '|feuille'] ? `signature : ${TROP_LONG}` : 'signature en cours de vérification';
    return f.etat === 'signée' ? '' : f.etat === 'à resigner' ? 'un chiffre a changé : à resigner' : f.etat === 'non signée' ? 'chiffres pas finis : feuille pas signée' : 'signature à vérifier';
  }
  function verifierFeuilles() {
    for (const o of OUTILS) {
      if (o.controle || feuilles[o.id] || !(feuxEtat && feuxEtat.signatures && feuxEtat.signatures[o.id])) continue;
      const lot = feuilles; lot[o.id] = { attente: true };
      surveiller(o.id + '|feuille', api(`/api/home?op=feuille&decl=${encodeURIComponent(o.id)}&an=${AN}`)).then((j) => { lot[o.id] = { etat: ((j.feuille || {}).signature || {}).etat || 'illisible' }; rendu(); })
        .catch(() => { lot[o.id] = { etat: 'illisible' }; rendu(); });
    }
  }
  // 05/12 (T9) : 100 % seulement si les papiers, la banque (aucun débit bloquant) et la signature de la feuille sont verts
  // (signer n'est possible que si tous les contrôles sont verts) ; sinon 99 % au plus, avec ce qui reste.
  // prec : l'année d'avant (mêmes contrôles, sauf la signature, lue ici pour l'année en cours seulement)
  function arrivee(o, prec = false) {
    const m = prec ? avant[o.id] : (etat[o.id] || {}).manque, a = avancement(m);
    if (!a) return a;
    const juge = m && m.pointage && m.pointage.juge;
    // 06/12 (COL12) : banque d'une société ou du LMNP (pointage.juge) : débits à justifier et entrées d'argent à expliquer dits à part
    const b = m && (m.banque || juge), entrees = b && b.entrees && b.entrees.questions ? b.entrees.questions.length : 0, nonJugees = !!(b && b.entrees && (b.entrees.erreur || b.entrees.absent || b.entrees.alerte));
    // 07/12 (COL21) : débits à confirmer (taux estimé), factures en devise en question ou en manque, fichiers disparus : dits à part, jamais 100 %
    const aConf = b && Array.isArray(b.aConfirmer) ? b.aConfirmer.length : 0, aCtl = b && Array.isArray(b.aVerifierControle) ? b.aVerifierControle.length : 0, fdv = (b && Array.isArray(b.facturesDevise) ? b.facturesDevise : []).filter((x) => x.statut !== 'rapprochée' && x.statut !== 'fermée').length;
    const disp = Array.isArray(m.facturesDisparues) ? m.facturesDisparues.length : 0, dispNj = !!m.facturesDisparuesNonJugees, seulDevise = (aConf || aCtl || fdv) && b && b.etat === 'bloquant' && !(b.enRetard || []).length && !(b.sansStatut || []).length;
    const debits = b && !seulDevise && (b.bloquantDebits !== undefined ? b.bloquantDebits : b.bloquant && !entrees && !nonJugees);
    const paypal = b && b.paypal && b.paypal.du && b.paypal.etat !== 'lu' ? `banque : ${b.paypal.etat === 'à fournir' ? 'relevé PayPal à fournir' : b.paypal.etat === 'partiel' ? 'relevé PayPal partiel' : 'relevé PayPal non vérifié'}` : ''; // 06/12 (COL5 perso) : demandé à partir du 15/01/N+1 seulement (paypal.du)
    // 06/12 (COL12, relecture) : versements de plateforme dont la pièce est attendue (pas encore bloquants) : comptés aussi
    const pieces = b && b.entrees && Array.isArray(b.entrees.piecesAttendues) ? b.entrees.piecesAttendues.length : 0;
    const histo = b && b.entrees ? (Array.isArray(b.entrees.ecarts) ? b.entrees.ecarts.length : 0) + (Array.isArray(b.entrees.historiquesNonLus) ? b.entrees.historiquesNonLus.length : 0) : 0; // 07/12 (COL12) : écart ou historique non lu
    const pl = (n) => (n > 1 ? 's' : '');
    const autres = [debits ? 'banque : débits à justifier' : '', entrees ? 'banque : entrées à expliquer' : '',
      pieces ? `banque : ${pieces} pièce${pl(pieces)} de plateforme attendue${pl(pieces)}` : '', nonJugees ? 'banque : entrées non jugées' : '',
      histo ? `banque : ${histo} historique${pl(histo)} de plateforme à revoir (écart ou non lu)` : '', paypal,
      aConf ? `banque : ${aConf} débit${pl(aConf)} à confirmer (taux estimé)` : '', aCtl ? `banque : ${aCtl} débit${pl(aCtl)} à vérifier (contrôle non lu)` : '',
      fdv ? `banque : ${fdv} facture${pl(fdv)} en devise sans débit sûr` : '', disp ? `${disp} facture${pl(disp)} : fichier disparu` : '',
      dispNj ? 'fichiers disparus non vérifiés' : '', a.doute, a.rienDu ? 'aucun papier dû pour l’instant' : '', prec ? '' : resteSignature(o),
      m.autocontrole && m.autocontrole.ok === false ? 'erreur signalée par l’autocontrôle' : '',
      m.controle && m.controle.nonVerifiables > 0 ? `${m.controle.nonVerifiables} case${pl(m.controle.nonVerifiables)} non vérifiée${pl(m.controle.nonVerifiables)} par le contrôle` : ''].filter(Boolean); // point 34 (V4) : jamais 100 % tant qu'une case n'est pas vérifiée
    return { ...a, pct: autres.length ? Math.min(a.pct, 99) : a.pct, autres };
  }
  // 22/12/2026 (vu en ligne) : « 99 % » se lisait « presque fini » ; une déclaration est prête ou pas prête, avec ce qui reste.
  const papiers = (a) => (a.du ? `${a.ok} papier${a.ok > 1 ? 's' : ''} reçu${a.ok > 1 ? 's' : ''} sur ${a.du}` : '');
  const aFaire = (a) => [a.reste ? `${a.reste} papier${a.reste > 1 ? 's' : ''} à récupérer ou à revoir` : '', a.verif ? `${a.verif} à vérifier` : '', ...a.autres];
  function blocArrivee() {
    const lignes = OUTILS.filter((o) => !o.controle).map((o) => {
      const a = arrivee(o), err = ((etat[o.id] || {}).manque || {}).erreur, prete = !!a && a.pct === 100;
      const txt = !a ? (err ? 'illisible pour l’instant' : enRetard[o.id + '|manque'] ? TROP_LONG : 'lecture…') : prete ? 'tout est là' : [papiers(a), ...aFaire(a)].filter(Boolean).join(', ');
      return `<a class="arr-ligne${prete ? '' : ' sans'}" href="${o.url}${o.url.includes('?') ? '&' : '?'}o=manque"><span class="arr-nom">${esc(o.nom)}</span>
        ${prete ? '<span class="arr-barre"><span style="width:100%;background:var(--ok, #1F7A45)"></span></span>' : ''}
        <span class="arr-pct">${prete ? 'Prête' : a ? 'Pas prête' : '…'}</span><span class="arr-reste">${esc(txt)}</span></a>`;
    }).join('');
    return `<section class="carte2 arrivee"><h3>Ligne d’arrivée ${AN}</h3><p>Une déclaration est prête quand tout est reçu, vérifié et signé. Touche une ligne pour voir ce qui reste.</p>${lignes}</section>`;
  }
  // 22/12/2026 : les papiers de l'année d'avant, déjà lus pour le feu 1 et montrés nulle part. Pas de lien : les pages ouvrent l'année en cours.
  function blocAvant() {
    const lignes = OUTILS.filter((o) => !o.controle).map((o) => {
      const m = avant[o.id], a = arrivee(o, true);
      const txt = !m ? (enRetard[o.id + '|avant'] ? TROP_LONG : 'lecture…') : !a ? 'illisible pour l’instant' : a.close && !a.doute ? 'année close : plus rien à demander'
        : [a.doute, papiers(a), ...aFaire(a).filter((x) => x !== a.doute)].filter(Boolean).join(', ') || (a.aVenir ? 'aucun papier dû pour l’instant' : 'papiers tranchés un par un, rien à demander');
      return `<div class="arr-ligne sans"><span class="arr-nom">${esc(o.nom)}</span><span class="arr-reste">${esc(txt)}</span></div>`;
    }).join('');
    return `<section class="carte2 arrivee avant"><h3>Papiers de ${AN - 1}</h3><p>Ce qui est reçu et ce qui reste. La signature de ${AN - 1} n’est pas contrôlée ici.</p>${lignes}</section>`;
  }

  // 05/12 (SUI4) : les 3 feux de « terminé » en haut de l'écran. Feu 1 = l'année à déclarer (AN - 1) à 100 % pour les
  // 4 déclarations et aucun papier de l'année en cours en manque depuis plus de 30 jours ; feux 2 et 3 lus sur le serveur.
  let feuxEtat = null, feuxDemandes = false;
  function chargerFeux() {
    const dec = OUTILS.filter((o) => !o.controle);
    if (feuxDemandes || !dec.every((o) => avant[o.id] && (etat[o.id] || {}).manque)) return;
    feuxDemandes = true;
    const lim = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    let vieux = 0;
    for (const o of dec) { const m = etat[o.id].manque; if (m.erreur) continue; for (const g of m.biens || m.groupes || []) for (const d of g.docs || []) for (const c of d.cases || []) if (c.etat === 'manque' && c.limite && c.limite < lim) vieux++; }
    const arr = dec.map((o) => { const a = avancement(avant[o.id]); return `${o.nom}:${a && !a.doute && !doute(etat[o.id].manque) ? a.pct : '-'}`; // 22/12 : lecture incomplète d'une des deux années = « non lu », jamais 100 %
      }).join(',');
    surveiller('feux', api(`/api/home?op=feux&arrivee=${encodeURIComponent(arr)}&vieux=${vieux}&an=${AN}`)).then((j) => { feuxEtat = j; verifierFeuilles(); rendu(); }).catch((e) => { feuxEtat = { erreur: window.QG_lisible(e.message) }; rendu(); });
  }
  function blocFeux() {
    if (!feuxEtat) return `<section class="carte2 feux"><h3>Terminé quand les 3 feux sont verts</h3><p>${Object.values(enRetard).some(Boolean) ? 'Lecture trop longue : ' + TROP_LONG : 'Lecture…'}</p></section>`;
    if (feuxEtat.erreur) return `<section class="carte2 feux"><h3>Terminé quand les 3 feux sont verts</h3><p>${esc(feuxEtat.erreur)}</p></section>`;
    return `<section class="carte2 feux"><h3>Terminé quand les 3 feux sont verts</h3>${feuxEtat.feux.map((f) => `<p class="feu"><span class="pastille-g" style="--c:${f.vert ? 'var(--ok, #1F7A45)' : 'var(--manque, #C2410C)'}"><span class="point-c"></span>${f.vert ? 'vert' : 'rouge'}</span> <b>${esc(f.titre)}</b> : ${esc(f.texte)}</p>`).join('')}</section>`;
  }

  function rendu() {
    const auj = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    const tm = totalManque();
    app.innerHTML = `<header class="haut"><div><div class="date">${esc(auj)}</div><h1>Mes comptes</h1>
        <p>Cinq outils, une seule base de chiffres : une correction faite dans l’un se retrouve dans les autres.</p></div>
        <div class="bilan"><button class="jouer" id="jeu-tout" ${tm.pret ? '' : 'disabled'}>🎯 On en est où ?</button><span class="pastille-g" style="--c:var(--manque)"><span class="point-c"></span>${!tm.pret ? (OUTILS.some((o) => enRetard[o.id + '|manque']) ? 'Documents : ' + TROP_LONG : 'Comptage en cours…') : tm.tous ? 'Documents illisibles pour l’instant' : `<b>${tm.n}</b> document${tm.n > 1 ? 's' : ''} à récupérer${tm.erreurs.length ? ' (incomplet)' : ''}`}</span></div></header>
      ${blocFeux()}
      ${blocArrivee()}
      ${blocAvant()}
      <section class="grille">${OUTILS.map(carte).join('')}</section>
      <section class="bas-sites">${blocSites()}</section>
      <section class="bas">
        <div class="carte2"><h3>Tableau d’avancement</h3><p>Les étapes de la méthode, les exigences (Code et Réel), les échéances, les lois et les préalables, tous calculés.</p>
          <a class="lien" href="/suivi">Voir le tableau d’avancement →</a></div>
        <div class="carte2"><h3>Pièces : chercher et compter</h3><p>Toutes les pièces déjà lues, par marchand, bien et mois, avec le nombre et le total lu sur les pièces.</p>
          <a class="lien" href="/pieces">Chercher une pièce →</a></div>
        <div class="carte2"><h3>Sites et sources</h3><p>Une ligne par site (adresse de connexion, identifiant, mode, module, paiement, ta description) et ce qu’on va chercher sur chacun.</p>
          <a class="lien" href="/sites">Voir les sites →</a></div>
        <div class="carte2"><h3>Chiffres communs</h3><p>Loyers, prêts, copropriété, salaire du gérant, PER : écrits une seule fois, partagés par les 4 outils.</p>
          <a class="lien" href="/perso?o=commun">Voir et corriger les chiffres communs →</a></div>
        <div class="carte2"><h3>Bientôt dans ${esc(PRINC.court)}</h3><p>La gestion de ${esc(PRINC.court)} va grandir, dans la même appli et avec les mêmes chiffres.</p>
          <ul class="feuille"><li>Suivi des dépenses et de ce que ${esc(PRINC.court)} te doit<span class="etat gris">en préparation</span></li>
          <li>Pointage bancaire ${esc(SOC.map((x) => x.court).join(' et '))}<span class="etat gris">après tes relevés</span></li>
          <li>Clients, devis et factures<span class="etat gris">à venir</span></li></ul></div>
      </section>`;
    brancherJeu();
    chargerFeux();
  }

  // 20/11 : un seul « On en est où ? » pour les 4 outils, cartes regroupées par site (public/lmnp-jeu.js, ouvrirTout)
  const poster = async (url, corps) => {
    const r = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) throw new Error('Reconnecte-toi (mot de passe Mon QG), puis réessaie.');
    if (!r.ok || j.erreur) throw new Error(j.erreur || j.message || 'Erreur ' + r.status);
  };
  function brancherJeu() {
    const b = document.getElementById('jeu-tout');
    if (!b || !window.LMNPJeu || !window.LMNPJeu.ouvrirTout) return;
    b.onclick = () => {
      const sources = OUTILS.filter((o) => (etat[o.id] || {}).manque && !etat[o.id].manque.erreur).map((o) => ({
        ent: o.id, nom: o.id === 'lmnp' ? 'LMNP' : o.id === 'perso' ? 'Perso' : o.nom, donnees: etat[o.id].manque,
        decider: o.id === 'lmnp' ? (cle, decision) => poster('/api/lmnp-decision', { an: AN, cle, decision })
          : (cle, decision) => poster('/api/gestion-decision', { societe: o.id, an: AN, cle, decision })
      }));
      // 20/11 (audit) : un outil illisible est signalé à la fin du jeu (jamais « Tu es à jour »)
      const erreurs = OUTILS.filter((o) => (etat[o.id] || {}).manque && doute(etat[o.id].manque)).map((o) => o.nom);
      window.LMNPJeu.ouvrirTout({ sources, an: AN, erreurs, recharger: () => { for (const o of OUTILS) { if (etat[o.id]) delete etat[o.id].manque; } feuxEtat = null; feuxDemandes = false; feuilles = {}; demarrer(); } });
    };
  }
  let bloque = false; // écran de connexion affiché : plus de rendu par-dessus
  // Pas de réponse après 2 minutes : l'écran le dit ; la réponse, si elle arrive ensuite, remplace le message.
  const surveiller = (cle, p) => {
    let fini = false; enRetard[cle] = false;
    const t = setTimeout(() => { if (!fini) { enRetard[cle] = true; if (!bloque) rendu(); } }, ATTENTE);
    if (t && t.unref) t.unref(); // hors navigateur (tests) : ce minuteur ne retient pas le programme
    const arrive = () => { fini = true; enRetard[cle] = false; };
    p.then(arrive, arrive);
    return p;
  };
  function demarrer() {
    rendu();
    bloque = false;
    const prendre = (o, cle, url) => surveiller(o.id + '|' + cle, api(url)).then((j) => { etat[o.id] = { ...(etat[o.id] || {}), [cle]: j }; rendu(); })
      .catch((e) => { if (e.connexion) { if (!bloque) { bloque = true; connexion(); } return; } etat[o.id] = { ...(etat[o.id] || {}), [cle]: { erreur: window.QG_lisible(e.message) } }; rendu(); });
    for (const o of OUTILS) { prendre(o, 'manque', o.manque); if (o.chiffres) prendre(o, 'chiffres', o.chiffres); }
    prendre(OUTILS[0], 'chiffres25', '/api/lmnp?vue=chiffres&an=' + (AN - 1)); // résultat de l'année d'avant (LMNP)
    for (const o of OUTILS) surveiller(o.id + '|avant', api(o.manque.replace('an=' + AN, 'an=' + (AN - 1)))).then((j) => { avant[o.id] = j; rendu(); }).catch((e) => { avant[o.id] = { erreur: window.QG_lisible(e.message) }; rendu(); });
  }
  demarrer();
})();
