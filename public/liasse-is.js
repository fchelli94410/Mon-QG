// Onglet « Déclaration » de FCI et Chelsy (05/12, failles A02 et A04) : chaque case de la liasse 2033 et de la 2065,
// à recopier soi-même sur impots.gouv (régime simplifié). Calcul côté serveur (api/_liasse_is.js), ici seulement l'affichage.
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = (n) => (n == null ? '<small>à compléter</small>' : Math.round(n).toLocaleString('fr-FR') + ' €');
  const A_ACTIF = [['010', '012', 'Fonds commercial'], ['014', '016', 'Autres immobilisations incorporelles'], ['028', '030', 'Immobilisations corporelles'], ['040', '042', 'Immobilisations financières'],
    ['044', '048', 'Total I'], ['050', '052', 'Matières premières, en-cours'], ['060', '062', 'Marchandises'], ['064', '066', 'Avances et acomptes versés'], ['068', '070', 'Clients'],
    ['072', '074', 'Autres créances'], ['092', '094', 'Charges constatées d’avance'], ['080', '082', 'Valeurs mobilières de placement'], ['084', '086', 'Disponibilités'], ['096', '098', 'Total II'], ['110', '112', 'Total général (I + II)']];
  const A_PASSIF = [['120', 'Capital social'], ['124', 'Écarts de réévaluation'], ['126', 'Réserve légale'], ['130', 'Réserves réglementées'], ['132', 'Autres réserves'], ['134', 'Report à nouveau'],
    ['136', 'Résultat de l’exercice'], ['137', 'Subventions d’investissement'], ['140', 'Provisions réglementées'], ['142', 'Total I'], ['154', 'Provisions pour risques et charges (Total II)'],
    ['156', 'Emprunts et dettes assimilées'], ['164', 'Avances et acomptes reçus'], ['166', 'Fournisseurs'], ['172', 'Dettes fiscales et sociales'], ['169', 'dont TVA'], ['173', 'Comptes courants d’associés'],
    ['175', 'Autres dettes'], ['174', 'Produits constatés d’avance'], ['176', 'Total III'], ['180', 'Total général (I + II + III)'], ['199', 'Renvoi (3) : dont comptes courants d’associés débiteurs'], ['182', 'Renvoi (5) : immobilisations acquises dans l’année']];
  const B = [['210', 'Ventes de marchandises'], ['214', 'Production vendue (biens)'], ['218', 'Production vendue (services)'], ['222', 'Production stockée'], ['224', 'Production immobilisée'], ['226', 'Subventions d’exploitation'],
    ['230', 'Autres produits'], ['232', 'Total des produits d’exploitation (I)'], ['234', 'Achats de marchandises'], ['236', 'Variation de stock (marchandises)'], ['238', 'Achats de matières premières'], ['240', 'Variation de stock (matières)'],
    ['242', 'Autres charges externes'], ['244', 'Impôts, taxes'], ['243', 'dont CFE'], ['250', 'Rémunérations du personnel'], ['252', 'Cotisations sociales'], ['254', 'Dotations aux amortissements'], ['256', 'Dotations aux dépréciations'],
    ['262', 'Autres charges'], ['264', 'Total des charges d’exploitation (II)'], ['270', 'Résultat d’exploitation (I − II)'], ['280', 'Produits financiers'], ['290', 'Produits exceptionnels'], ['294', 'Charges financières'],
    ['300', 'Charges exceptionnelles'], ['306', 'Impôt sur les bénéfices'], ['310', 'Bénéfice ou perte'], ['312', 'Bénéfice comptable'], ['314', 'Déficit comptable'], ['316', 'Rémunérations non déductibles'], ['318', 'Amortissements non déductibles'],
    ['322', 'Provisions non déductibles'], ['324', 'Impôts et taxes non déductibles (dont impôt sur les sociétés)'], ['330', 'Divers à réintégrer'], ['342', 'Exonérations (entreprises nouvelles…)'], ['350', 'Divers à déduire'],
    ['352', 'Résultat fiscal avant pertes d’avant : bénéfice'], ['354', 'Résultat fiscal avant pertes d’avant : déficit'], ['360', 'Pertes d’avant reportables'], ['360_imputes', 'dont imputées sur le résultat'], ['370', 'Résultat fiscal : bénéfice'], ['372', 'Résultat fiscal : déficit']];
  const C_LIGNES = [['Fonds commercial', '400'], ['Autres incorporelles', '410'], ['Terrains', '420'], ['Constructions', '430'], ['Installations techniques', '440'], ['Agencements, aménagements', '450'], ['Matériel de transport', '460'], ['Autres corporelles', '470'], ['Financières', '480'], ['Total', '490']];
  const C_AMORT = [['Fonds commercial', ['495', '497', '498', '499']], ['Autres incorporelles', '500'], ['Terrains', '510'], ['Constructions', '520'], ['Installations techniques', '530'], ['Agencements, aménagements', '540'], ['Matériel de transport', '550'], ['Autres corporelles', '560'], ['Total', '570']];
  const D_PROV = [['Amortissements dérogatoires', '600'], ['Autres provisions réglementées', '610'], ['Risques et charges', '620'], ['Dépréciation des immobilisations', '630'], ['Dépréciation des stocks', '640'], ['Dépréciation des clients', '650'], ['Autres dépréciations', '660'], ['Total', '680']];
  const codes4 = (c) => (Array.isArray(c) ? c : [0, 2, 4, 6].map((i) => String(Number(c) + i).padStart(3, '0')));
  const vide = (o, cles) => cles.every((k) => !o[k]);

  const ligne = (n, lib, v, cls = '') => `<tr class="${cls}"><td class="num">${esc(n)}</td><td class="txt">${esc(lib)}</td><td>${eur(v)}${n === '182' ? verif(n) : ''}</td></tr>`;
  // 05/12 (audit 10) : cases calculées depuis une balance (variations nettes) marquées « à vérifier »
  let aVerifier = [];
  const verif = (k) => (aVerifier.includes(String(k)) ? ' <small class="a-verifier">à vérifier</small>' : '');
  const quatre = (lib, cs, o) => `<tr><td class="txt">${esc(lib)}</td>${cs.map((k) => `<td><span class="num">${k}</span> ${eur(o[k])}${verif(k)}</td>`).join('')}</tr>`;
  // 05/12 (audit 10, M2) : FEC non lu (OneDrive en panne ou hors ligne) → bandeau orange, jamais « pas de FEC » ni « ✅ »
  const bandeau = (x) => (x.nonLu || x.horsLigne ? `<div class="bloc" style="border-left:4px solid var(--orange);background:var(--orange-doux)"><p><b>⚠ ${esc(x.titreAlerte || 'FEC non lu (OneDrive en panne) — rien n’est sûr')}</b><br><span class="sous">${esc(x.alerte || 'OneDrive ne répond pas. Réessaie dans une minute.')}</span></p></div>` : '');

  function html(x, nom) {
    if (!x) return '<p class="charge">Lecture du FEC…</p>';
    if (x.erreur) return `<div class="bloc"><p class="erreur">${esc(x.erreur)}</p></div>`;
    const choix = `<p><label class="champ">Exercice <select id="liasse-an">${[0, 1, 2].map((i) => { const a = new Date().getFullYear() - i; return `<option ${a === x.an ? 'selected' : ''}>${a}</option>`; }).join('')}</select></label></p>`;
    if (x.absent) return `${bandeau(x)}<section class="bloc"><h2>Déclaration ${esc(x.an)}</h2>${choix}${x.nonLu ? '' : `<p class="erreur">${esc(x.raison)}</p>`}</section>`;
    aVerifier = (x.aVerifier || []).map(String);
    const a = x.a.cases, n = x.a.net, b = x.b.cases;
    const ko = x.controles.filter((c) => !c.ok);
    const controles = `<ul class="afaire">${x.controles.map((c) => `<li><span>${c.ok ? '•' : '❌'}</span><span>${esc(c.nom)}${c.detail ? ` : ${esc(c.detail)}` : ''}</span></li>`).join('')}</ul>`;
    const erreurs = x.erreurs.length ? `<div class="bloc"><p class="erreur">${x.erreurs.map(esc).join('<br>')}</p></div>` : '';
    const points = x.points.map((p) => `<div class="point"><b>${esc(p.titre)}</b><br><span class="sous">${esc(p.detail)}</span></div>`).join('');
    const corr = (l) => (l.length ? `<ul>${l.map((r) => `<li>${esc(r.libelle || '')} : ${eur(r.montant)} (case ${esc(r.case)})</li>`).join('')}</ul>` : '<p class="sous">Aucune.</p>');
    const f = x.f, g = x.g;
    return `${bandeau(x)}<section class="bloc"><h2>Déclaration ${esc(x.an)} de ${esc(nom)}</h2>${choix}
      <p class="sous">Cases du formulaire impots.gouv (espace professionnel, déclarer le résultat, régime simplifié : 2065 et 2033-A à G ; la 2033-E n’est pas exigée sous ${Number.isFinite(x.seuil2033E) ? `${x.seuil2033E.toLocaleString('fr-FR').replace(/[\u00a0\u202f]/g, ' ')} €` : 'un seuil'} de chiffre d’affaires). Source : ${x.source.type === 'fec' ? 'FEC' : x.source.type === 'tenue' ? 'écritures passées par Mon QG' : 'soldes du grand livre'} (${esc(x.source.nom)}).${x.fecTexte ? ` <a download="${esc((x.annuel && x.annuel.fec && x.annuel.fec.nomFichier) || `FEC-${x.an}-MonQG.txt`)}" href="data:text/plain;charset=utf-8,${encodeURIComponent(x.fecTexte)}">Télécharger le FEC</a>` : ''}</p>
      <p class="phrase">${x.provisoire ? '⚠ Provisoire (année en cours, estimation) : ne pas déclarer avec ces chiffres.' : x.nonLu || x.horsLigne ? '⚠ FEC non lu : rien n’est sûr, ne déclare pas avant de l’avoir relu.' : ko.length || x.erreurs.length ? '❌ Un contrôle ne passe pas : corrige avant de déclarer.' : '⚠ Aucun écart entre ces chiffres, mais ils ne sont pas prouvés par la banque et les pièces : ne pas déclarer avec.'}</p>${controles}</section>${erreurs}
      <section class="bloc"><h2>2065 : impôt sur les sociétés</h2><table class="calcul"><tbody>
        ${ligne('2065', 'Bénéfice imposable à 15 %', x.d2065.beneficeTauxReduit)}${ligne('2065', 'Bénéfice imposable au taux normal', x.d2065.beneficeTauxNormal)}${ligne('2065', 'Déficit', x.d2065.deficit)}
        ${ligne('', 'Impôt sur les sociétés', x.d2065.impot, 'tot')}${ligne('2572', 'Réductions d’impôt imputées', x.d2572.reductionsImputees)}${x.d2572.reductionsReportees ? ligne('2572', 'Réductions reportées sur les années suivantes', x.d2572.reductionsReportees) : ''}
        ${ligne('2572', 'Acomptes déjà versés', x.d2572.acomptes)}${ligne('2572', x.d2572.solde != null && x.d2572.solde < 0 ? 'Excédent à se faire rembourser' : 'Solde à payer (relevé 2572, au 15 mai)', x.d2572.solde == null ? null : Math.abs(x.d2572.solde), 'tot')}</tbody></table></section>
      <section class="bloc"><h2>2065 bis : associés et dividendes</h2><table class="calcul"><tbody>${x.d2065bis.H.map((h) => `<tr><td class="txt">${esc(h.nom)}</td><td>${esc(h.parts)} parts</td><td>${eur(h.remuneration)} versés</td></tr>`).join('')}
        ${ligne('G', 'Dividendes distribués dans l’année', x.d2065bis.distributions)}</tbody></table></section>
      <section class="bloc"><h2>2033-A : bilan (actif)</h2><table class="calcul"><thead><tr><th></th><th>Brut</th><th>Amortissements</th><th>Net</th></tr></thead><tbody>
        ${A_ACTIF.filter(([b1, a1]) => a[b1] || a[a1] || ['110'].includes(b1)).map(([b1, a1, lib]) => `<tr${/^Total/.test(lib) ? ' class="tot"' : ''}><td class="txt">${esc(lib)}</td><td><span class="num">${b1}</span> ${eur(a[b1])}</td><td><span class="num">${a1}</span> ${eur(a[a1])}</td><td>${eur(n[b1])}</td></tr>`).join('')}</tbody></table>
        <h3>Passif</h3><table class="calcul"><tbody>${A_PASSIF.filter(([k]) => a[k] || ['136', '142', '176', '180'].includes(k)).map(([k, lib]) => ligne(k, lib, a[k], /^Total/.test(lib) ? 'tot' : '')).join('')}</tbody></table></section>
      <section class="bloc"><h2>2033-B : compte de résultat et résultat fiscal</h2><table class="calcul"><tbody>${B.filter(([k]) => b[k] || ['232', '264', '270', '310', '370', '372'].includes(k)).map(([k, lib]) => ligne(k === '360_imputes' ? '360' : k, lib, b[k], /^(Total|Résultat|Bénéfice ou)/.test(lib) ? 'tot' : '')).join('')}</tbody></table>
        <h3>Détail des divers à réintégrer (330) et à déduire (350)</h3>${corr(x.corrections.reintegrations)}${corr(x.corrections.deductions)}
        ${x.corrections.automatiques[324] ? `<p class="sous">Case 324 : impôt sur les sociétés de l’année (${eur(x.corrections.automatiques[324])}), pris dans les comptes 695.</p>` : ''}${x.corrections.automatiques[350] ? `<p class="sous">Case 350 : ${eur(x.corrections.automatiques[350])} de réductions d’impôt passées en produit (compte 699), ajoutées aux divers à déduire.</p>` : ''}</section>
      <section class="bloc"><h2>2033-C : immobilisations et amortissements</h2>${vide(x.c, ['490', '496', '570', '576']) ? '<p class="sous">Néant.</p>' : `<table class="calcul"><thead><tr><th></th><th>Début</th><th>Augmentations</th><th>Diminutions</th><th>Fin</th></tr></thead><tbody>
        ${C_LIGNES.filter(([, c]) => codes4(c).some((k) => x.c[k])).map(([lib, c]) => quatre(lib, codes4(c), x.c)).join('')}</tbody></table>
        <h3>Amortissements</h3><table class="calcul"><thead><tr><th></th><th>Début</th><th>Dotations</th><th>Reprises</th><th>Fin</th></tr></thead><tbody>${C_AMORT.filter(([, c]) => codes4(c).some((k) => x.c[k])).map(([lib, c]) => quatre(lib, codes4(c), x.c)).join('') || '<tr><td>Néant</td></tr>'}</tbody></table>`}</section>
      <section class="bloc"><h2>2033-D : provisions et pertes à reporter</h2>${D_PROV.some(([, c]) => codes4(c).some((k) => x.d[k])) ? `<table class="calcul"><thead><tr><th></th><th>Début</th><th>Dotations</th><th>Reprises</th><th>Fin</th></tr></thead><tbody>${D_PROV.filter(([, c]) => codes4(c).some((k) => x.d[k])).map(([lib, c]) => quatre(lib, codes4(c), x.d)).join('')}</tbody></table>` : '<p class="sous">Provisions : néant.</p>'}
        <table class="calcul"><tbody>${ligne('982', 'Pertes restant à reporter de l’an dernier', x.d[982])}${ligne('983', 'Pertes imputées cette année', x.d[983])}${ligne('984', 'Pertes reportables', x.d[984])}${ligne('860', 'Perte de l’exercice', x.d[860])}${ligne('870', 'Total des pertes restant à reporter', x.d[870], 'tot')}</tbody></table></section>
      <section class="bloc"><h2>2033-F : capital (associés à 10 % ou plus)</h2>${f ? `<table class="calcul"><tbody>${f.associes.map((s) => `<tr><td class="txt">${esc(s.nom)} (${esc(s.type)})</td><td>${esc(s.parts)} parts</td><td>${String(s.pourcentage).replace('.', ',')} %</td></tr>`).join('')}<tr class="tot"><td>Total des parts</td><td>${esc(f.totalParts)}</td><td></td></tr></tbody></table>` : '<p class="sous">À compléter.</p>'}</section>
      <section class="bloc"><h2>2033-G : sociétés détenues</h2>${g ? `<table class="calcul"><tbody>${g.map((s) => `<tr><td class="txt">${esc(s.forme)} ${esc(s.nom)}</td><td>SIREN ${esc(s.siren)}</td><td>${String(s.pourcentage).replace('.', ',')} %</td></tr>`).join('')}</tbody></table>` : '<p class="sous">À compléter.</p>'}</section>
      ${approbation(x)}
      ${greffe(x)}
      ${points ? `<section class="bloc"><h2>À savoir</h2>${points}</section>` : ''}`;
  }

  // 08/12 (S5, rejeu 2025) : approbation des comptes et affectation du résultat : décision lue (document signé) ou à prendre
  function approbation(x) {
    const ap = x.annuel && x.annuel.approbation;
    if (!ap || !ap.affectation) return '';
    const af = ap.affectation;
    const etat = af.erreurs.length ? `❌ ${af.erreurs.map(esc).join(' ; ')}` : af.decidee ? (af.source ? `✅ Décision lue : ${esc(af.source)}` : '✅ Décision notée dans Mon QG') : `⏳ À décider avant le ${esc(String(ap.pretAvant).split('-').reverse().join('/'))}`;
    return `<section class="bloc"><h2>Approbation des comptes et affectation du résultat ${esc(x.an)}</h2>
      <p>Résultat de l’exercice : ${ap.resultat == null ? '<small>non calculé</small>' : eur(ap.resultat)}</p>
      ${af.lignes.length ? `<table class="calcul"><tbody>${af.lignes.map((l) => `<tr><td class="txt">${esc(l.libelle)} (compte ${esc(l.vers)})</td><td>${eur(l.montant)}</td></tr>`).join('')}</tbody></table>` : ''}
      <p class="sous">${etat}</p>${(af.points || []).map((p) => `<p class="sous">• ${esc(p.titre)} : ${esc(p.detail)}</p>`).join('')}</section>`;
  }

  // 08/12 (S6, rejeu 2025) : dépôt des comptes au greffe : preuve lue ou à fournir, pièces, échéances, confidentialité (rien n'est envoyé d'ici)
  function greffe(x) {
    const g = x.suivi && x.suivi.greffe;
    if (!g || !g.obligatoire) return '';
    const date = (d) => esc(String(d).split('-').reverse().join('/'));
    const d = g.depot;
    const etat = d ? `${d.etat === 'indice' ? '⚠️ Dépôt non prouvé, à vérifier. Indice lu' : '✅ Dépôt constaté'}${d.date ? ` le ${date(d.date)}` : ''} : ${esc(d.source)}${d.aVerifier.length ? `<br>⚠️ À vérifier : ${d.aVerifier.map(esc).join(', ')}.` : ''}` : '⏳ Aucune preuve de dépôt lue.';
    return `<section class="bloc"><h2>Dépôt au greffe des comptes ${esc(g.an)}</h2>
      <p class="sous">${etat}</p>
      <h3>Pièces du dossier</h3><ul>${g.pieces.map((p) => `<li>${esc(p.nom)}</li>`).join('')}</ul>
      <h3>Échéances</h3><ul>${g.echeances.map((e) => `<li>${esc(e.cas)} : ${e.depotAvant ? `dépôt avant le ${date(e.depotAvant)}` : `approbation avant le ${date(e.approbationAvant)}, dépôt au plus tard le ${date(e.depotAuPlusTard)} (${date(e.depotAuPlusTardEnLigne)} en ligne)`}</li>`).join('')}</ul>
      <p class="sous">Confidentialité possible : ${esc(g.confidentialite.possible)}. ${esc(g.confidentialite.detail)}</p>
      ${(g.points || []).map((p) => `<p class="sous">• ${esc(p.titre)} : ${esc(p.detail)}</p>`).join('')}</section>`;
  }

  // Brancher le choix de l'exercice : recharger(an) relit la liasse de cette année
  function brancher(app, recharger) {
    const s = app.querySelector('#liasse-an');
    if (s) s.onchange = () => recharger(Number(s.value));
  }
  window.LiasseIS = { html, brancher };
})();
