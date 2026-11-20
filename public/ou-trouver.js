// 20/11 : onglet « Où trouver » commun aux outils Perso et Chelsy (même idée que l'onglet Collecte du LMNP).
// Chaque document du catalogue (api/_gestion.js) est classé : arrive seul par mail, envoyé par le comptable, ou à aller chercher par Franck.
// Pas de coffre à mots de passe ici : ces sites (banques, impots.gouv, AG2R, LCL…) demandent un code SMS, un robot ne peut pas s'y connecter.
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SMS = /cr[ée]dit agricole|impots\.gouv|lcl|ag2r|banque|courtier|binance|bunq|francetravail|code sms/i;
  const FREQ = { mois: 'chaque mois', trimestre: 'chaque trimestre', an: 'chaque année', 'an-1': 'chaque année (année d’avant)', 'an+1': 'chaque année (début d’année suivante)', unique: 'une fois' };
  function etat(doc) {
    const c = doc.cases || [];
    const att = c.filter((x) => x.etat !== 'a_venir');
    const ok = att.filter((x) => x.etat === 'ok' || x.etat === 'sansobjet').length;
    return att.length ? `${ok}/${att.length}` : '—';
  }
  function html(donnees) {
    if (!donnees) return '<p class="charge">Lecture de OneDrive…</p>';
    if (donnees.erreur) return `<div class="bloc"><p class="erreur">${esc(donnees.erreur)}</p></div>`;
    const paquets = { mail: [], comptable: [], toi: [] };
    for (const gr of donnees.groupes || []) for (const doc of gr.docs || []) {
      if (doc.id === 'sansClasser') continue;
      const k = paquets[doc.collecte] ? doc.collecte : 'toi';
      paquets[k].push({ gr: gr.nom, doc });
    }
    const ligne = ({ gr, doc }, avecSms) => `<tr><td class="doc">${esc(doc.nom)}<small>${esc(gr)} · ${esc(FREQ[doc.freq] || '')}</small></td>
      <td class="txt">${esc(doc.ou || '—')}${avecSms && SMS.test(doc.ou || '') ? ' <span class="pastille">code SMS</span>' : ''}</td><td>${etat(doc)}</td></tr>`;
    const table = (liste, avecSms) => liste.length ? `<div class="defile"><table class="calcul"><thead><tr><th>Document</th><th>Où / qui</th><th>Reçus</th></tr></thead><tbody>${liste.map((x) => ligne(x, avecSms)).join('')}</tbody></table></div>` : '<p class="vide">Aucun.</p>';
    const nSms = paquets.toi.filter(({ doc }) => SMS.test(doc.ou || '')).length;
    return `<div class="resume">
      <div class="tuile" style="--c:var(--ok)"><div class="nb">${paquets.mail.length}</div><div class="nom">Arrivent seuls par mail</div></div>
      <div class="tuile" style="--c:var(--venir)"><div class="nb">${paquets.comptable.length}</div><div class="nom">Envoyés par le comptable</div></div>
      <div class="tuile" style="--c:var(--manque)"><div class="nb">${paquets.toi.length}</div><div class="nom">À aller chercher par toi</div></div></div>
      <section class="bloc"><h2>1. À aller chercher par toi</h2><p class="phrase">${nSms} de ces sites demandent un code SMS : aucun robot ne peut s’y connecter, même avec le mot de passe. Télécharge le fichier, puis envoie-le-moi ou dépose-le dans OneDrive : je le range et le renomme.</p>${table(paquets.toi, true)}</section>
      <section class="bloc"><h2>2. Envoyés par le comptable (Fideliance)</h2><p class="sous">Rangés tout seuls quand le mail arrive. S’ils tardent, je prépare la relance en brouillon.</p>${table(paquets.comptable)}</section>
      <section class="bloc"><h2>3. Arrivent seuls par mail</h2><p class="sous">Rien à faire : la pièce jointe est rangée dans OneDrive avec un nom clair.</p>${table(paquets.mail)}</section>`;
  }
  window.OuTrouver = { html };
})();
