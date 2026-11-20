// 20/11 : onglet « Collecte » commun aux outils Perso et Chelsy, même présentation que l'onglet documents du LMNP (public/lmnp.js, vueDocuments).
// Chaque document du catalogue (api/_gestion.js) : quand, comment il arrive (mail / comptable / toi), reçus.
// Pas de coffre à mots de passe ici : ces sites (banques, impots.gouv, AG2R, LCL…) demandent un code SMS, un robot ne peut pas s'y connecter.
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const QUAND = { mois: 'Chaque mois', trimestre: 'Chaque trimestre', an: 'Chaque année', 'an+1': "Chaque année (reçu l'année suivante)", 'an-1': 'Chaque année (exercice précédent)', unique: 'Une fois' };
  function collecte(doc) {
    if (doc.collecte === 'mail') return { auto: 'oui', texte: `Arrive par mail, rangé tout seul (${doc.ou})` };
    if (doc.collecte === 'comptable') return { auto: 'comptable', texte: `Envoyé par le comptable, rangé tout seul (${doc.ou})` };
    return { auto: 'non', texte: `À télécharger par toi : ${doc.ou}` };
  }
  function html(donnees, nom) {
    const d = donnees;
    if (!d) return '<p class="charge">Lecture de OneDrive…</p>';
    if (d.erreur) return `<div class="bloc"><p class="erreur">${esc(d.erreur)}</p></div>`;
    let nAuto = 0, nCompta = 0, nToi = 0, nUne = 0;
    const sections = (d.groupes || []).map((g) => {
      const docs = (g.docs || []).filter((doc) => doc.id !== 'sansClasser');
      if (!docs.length) return '';
      const lignes = docs.map((doc) => {
        const c = collecte(doc);
        if (c.auto === 'oui') nAuto++; else if (c.auto === 'comptable') nCompta++; else if (doc.freq === 'unique') nUne++; else nToi++;
        const att = (doc.cases || []).filter((x) => x.etat !== 'a_venir'); const ok = att.filter((x) => x.etat === 'ok').length;
        const badge = c.auto === 'oui' ? '<span class="pastille ok">automatique</span>' : c.auto === 'comptable' ? '<span class="pastille robot">comptable</span>' : '<span class="pastille toi">toi</span>';
        return `<tr><td class="doc">${esc(doc.nom)}</td><td>${QUAND[doc.freq] || ''}</td><td class="txt">${badge} ${esc(c.texte)}</td><td>${att.length ? `${ok}/${att.length}` : '—'}</td></tr>`;
      }).join('');
      return `<section class="bloc"><h2>${esc(g.nom)}</h2><div class="defile"><table class="chiffres docs"><thead><tr><th class="doc">Document</th><th>Quand</th><th class="txt">Comment il arrive</th><th>Reçus ${esc(d.an || '')}</th></tr></thead><tbody>${lignes}</tbody></table></div></section>`;
    }).join('');
    return `<section class="bloc"><h2>Tous les documents ${esc(nom)}</h2><p class="phrase">${nAuto + nCompta + nToi + nUne} documents suivis : <b>${nAuto}</b> arrivent tout seuls par mail, <b>${nCompta}</b> sont envoyés par le comptable, <b>${nToi}</b> restent à télécharger par toi chaque mois ou chaque année, et <b>${nUne}</b> sont à fournir une seule fois.</p>
      <p class="sous">Pas de mots de passe à saisir ici : ces sites (Crédit Agricole, impots.gouv, LCL, AG2R…) demandent un code SMS, aucun robot ne peut s’y connecter. Télécharge le fichier, puis envoie-le-moi ou dépose-le dans OneDrive : je le range et le renomme.</p></section>${sections}`;
  }
  window.OuTrouver = { html };
})();
