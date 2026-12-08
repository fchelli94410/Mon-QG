// Outil LMNP, onglet « Nuits » (point 19, L17) : nuits courte durée par bien et par mois, tirées des réservations lues
// (api/_lmnp_nuits.js). Mois qu'une source ne couvre pas encore = « incomplet », jamais 0 ; plateforme sans source = « au moins ».
// Appelés par lmnp.js : window.LMNPNuitsCharger(an) (lecture), window.LMNPNuits(d, esc) (écran).
window.LMNPNuitsCharger = async function (an) {
  const r = await fetch('/api/lmnp?vue=nuits&an=' + an, { credentials: 'same-origin' });
  if (r.status === 401) throw Object.assign(new Error('connexion'), { connexion: true });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.message || 'Erreur ' + r.status);
  return d;
};
window.LMNPNuits = function (d, esc) {
  if (!d || d.charge) return '<p class="charge">Lecture des réservations…</p>';
  if (d.erreur) return `<p class="erreur">${esc(d.erreur)}</p>`;
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const TON = { ok: 'ok', 'a-verifier': 'verif', incomplet: 'venir', rouge: 'manque' };
  const date = (s) => (s ? s.split('-').reverse().join('/') : '');
  const carte = (b) => {
    const premierIncomplet = b.mois.findIndex((m) => m.incomplet), dernier = premierIncomplet > 0 ? MOIS[premierIncomplet - 1].replace(/\.$/, '') : null;
    const titre = `${b.total} nuit${b.total > 1 ? 's' : ''}${b.auMoins ? ' au moins' : ''}`;
    const plafond = b.residencePrincipale && b.nuitsMax ? `<p class="phrase">Résidence principale : ${b.nuitsMax} nuits par an au plus${b.nuitsMaxConfirme ? '' : ' (limite de la commune à vérifier)'} ; reste ${Math.max(0, b.nuitsMax - b.total)} au plus.</p>` : '';
    const etat = b.rouge ? 'manque' : b.complet && !b.auMoins ? 'ok' : 'verif';
    const sous = b.rouge ? 'Contrôle du calendrier en rouge : voir plus bas.' : !b.complet ? `Incomplet : ${dernier ? `mois couverts par les relevés jusqu'à ${dernier}` : 'des mois ne sont pas encore couverts par les relevés'}.` : b.auMoins ? 'À vérifier : une plateforme n’a pas de source lue.' : 'Tous les mois sont couverts par les relevés.';
    const tuiles = b.mois.map((m) => `<div class="c ${TON[m.etat]}" title="${esc(m.incomplet ? 'Pas encore couvert. À fournir : ' + m.aFournir.join(' ; ') : m.reservations.map((r) => `${r.plateforme} ${r.code} ${date(r.arrivee)} → ${date(r.depart)}`).join(' | ') || 'aucune réservation lue')}">
      <b>${MOIS[m.mois - 1]}</b><span>${m.nuits}${m.incomplet ? ' ?' : ''}</span>${m.aVerifier ? `<small>+${m.aVerifier} à vérifier</small>` : ''}${m.nuitsMoyenneDuree ? `<small>+${m.nuitsMoyenneDuree} moy.</small>` : ''}</div>`).join('');
    const alertes = b.alertes.length ? `<ul class="points">${b.alertes.map((a) => `<li>${esc(a.detail)}</li>`).join('')}</ul>` : '';
    const resas = [...new Map(b.mois.flatMap((m) => m.reservations).map((r) => [r.plateforme + r.code, r])).values()];
    const liste = resas.length ? `<details><summary>${resas.length} réservation(s) lues</summary><div class="defile"><table class="chiffres liste"><thead><tr><th class="txt">Plateforme</th><th class="txt">Code</th><th>Arrivée</th><th>Départ</th><th>Nuits</th><th class="txt">Source</th></tr></thead><tbody>
      ${resas.map((r) => `<tr><td class="txt">${esc(r.plateforme)}</td><td class="txt">${esc(r.code)}</td><td>${date(r.arrivee)}</td><td>${date(r.depart)}</td><td>${r.nuits}${r.moyenneDuree ? ' (moyenne durée, hors compteur)' : ''}${r.douteux ? ' (à vérifier)' : ''}</td><td class="txt">${esc(r.sources.join(' ; '))}</td></tr>`).join('')}</tbody></table></div></details>` : '';
    return `<section class="etat-carte ${etat}"><div class="etat-sur">${esc(b.nom)} · ${d.an}</div><div class="etat-titre">${titre}</div><p class="etat-texte">${sous}</p>${plafond}</section>
      <section class="bloc"><div class="grille-nuits">${tuiles}</div>
      ${b.manque.length ? `<p class="sous">Sans source lue : ${b.manque.map(esc).join(', ')}. Le total est un minimum.</p>` : ''}
      ${b.aVerifier.length ? `<p class="sous">À vérifier : ${b.aVerifier.map(esc).join(' ; ')}.</p>` : ''}
      ${b.aFournir.length ? `<p class="sous">Pour compléter, à fournir : ${b.aFournir.map(esc).join(' ; ')}.</p>` : ''}${alertes}
      <p class="sous">Sources : ${b.sources.map((s) => esc(s.nom + (s.exportLe ? ` (export du ${date(s.exportLe)})` : ''))).join(' ; ') || 'aucune'}</p>${liste}</section>`;
  };
  return `${(d.erreursLecture || []).length ? `<p style="color:#c0392b;font-weight:600">⚠ Lecture incomplète : ${d.erreursLecture.map(esc).join(' | ')}</p>` : ''}
    <p class="sous">Une nuit compte de l’arrivée incluse au départ exclu ; annulation = 0 ; plus de 30 nuits = moyenne durée, hors compteur. « ? » = mois pas encore couvert par les relevés : le chiffre est un minimum.</p>
    ${d.biens.map(carte).join('')}`;
};
