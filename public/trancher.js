// 8e relecture V1 (07/12/2026) : « Deux valeurs prouvées » : Franck choisit d'un clic (un bouton par valeur, avec sa pièce).
// Seul ce clic, avec sa session connectée, lève le conflit (POST /api/home?op=trancher) ; Claude ne fait que proposer.
(function () {
  const zone = document.getElementById('trancher');
  if (!zone) return;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const eur = (m) => `${Number(m).toLocaleString('fr-FR')} €`;
  async function charger() {
    let d;
    try { const r = await fetch('/api/home?op=trancher', { credentials: 'same-origin' }); if (!r.ok) return; d = await r.json(); } catch { return; }
    const l = (d && d.a_trancher) || [];
    if (!l.length) { zone.innerHTML = ''; return; }
    zone.innerHTML = `<section class="bloc"><h2>Deux valeurs prouvées (${l.length})</h2><p class="sous">Deux pièces disent deux montants : choisis le bon, d'un clic. Rien n'est tranché sans toi.</p><ul class="afaire">${l.map((x, i) => `<li><span class="bien">${esc(x.an)}</span><span><b>${esc(x.libelle)}</b>${x.proposition ? `<br><span class="ou">Claude propose ${esc(eur(x.proposition.montant))} : « ${esc(x.proposition.texte)} »</span>` : ''}${x.decision ? `<br><span class="ou">Déjà choisi par ${esc(x.decision.par)} le ${esc(String(x.decision.quand || '').slice(0, 10))} : ${esc(eur(x.decision.montant))}</span>` : ''}
      <span class="choix">${x.valeurs.map((v) => `<button class="btn petit" data-i="${i}" data-m="${esc(v.montant)}" title="${esc(v.piece)}">Garder ${esc(eur(v.montant))}<br><small>${esc(v.piece)}</small></button>`).join('')}</span></span></li>`).join('')}</ul></section>`;
    zone.querySelectorAll('button[data-i]').forEach((b) => b.addEventListener('click', async () => {
      const x = l[Number(b.dataset.i)];
      b.disabled = true;
      const r = await fetch('/api/home?op=trancher', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ an: x.an, cle: x.cle, libelle: x.libelle, montant: Number(b.dataset.m) }) }).catch(() => null);
      const j = r ? await r.json().catch(() => ({})) : {};
      if (!r || !r.ok) { b.disabled = false; alert(j.message || j.erreur || 'Choix pas enregistré, réessaie.'); return; }
      charger();
    }));
  }
  charger();
})();
