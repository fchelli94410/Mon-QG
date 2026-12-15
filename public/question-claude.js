// D212 (Franck, 15/12/2026 : « comment faire quand on a une question ? … un petit module mon IA pour que je puisse poser ma
// question ») : bouton « Poser une question » sur chaque page compta. Il ouvre Claude (claude.ai/new?q=…, lien documenté par
// Anthropic : « If you include q, the prompt field is prefilled », support.claude.com, article 14729294) avec une question
// pré-remplie qui donne le contexte de la page (titre, entité, onglet, année) et demande de lire les vrais chiffres avec
// l'outil Mon QG. 0 € : aucune clé API, la réponse passe par l'abonnement Claude. Le texte est aussi copié (secours si le
// pré-remplissage ne marche pas : coller suffit). Aucune valeur propre à l'utilisateur ici : tout est lu sur la page ouverte.
(function (racine) {
  const BASE = 'https://claude.ai/new?q=';

  /** Contexte de la page (pur, testé). Ce qui est affiché passe avant l'adresse : sur /lmnp, /gestion ou /compta, l'année et
   *  l'onglet changent sans toujours changer l'adresse. vu = { an, onglet } lus à l'écran (boutons actifs). Aucune année devinée :
   *  sans année à l'écran ni dans l'adresse, la question n'en donne pas. */
  function contexte(chemin, recherche, titre, visible, vu) {
    const p = new URLSearchParams(recherche || '');
    const v = vu || {};
    const ent = p.get('e') || p.get('s') || '';
    const onglet = String(v.onglet || '').replace(/\s+/g, ' ').trim() || p.get('o') || '';
    const an = Number(v.an) || Number(p.get('an')) || 0;
    return { page: String(titre || '').trim() || String(chemin || '/'), adresse: String(chemin || '/') + (recherche || ''), entite: ent, onglet, an, visible: String(visible || '').replace(/\s+/g, ' ').trim().slice(0, 120) };
  }

  /** Texte de la question pré-remplie (pur, testé). */
  function question(c) {
    const details = [`adresse ${c.adresse}`];
    if (c.visible) details.push(`en-tête « ${c.visible} »`);
    if (c.entite) details.push(`entité ${c.entite}`);
    if (c.onglet) details.push(`onglet ${c.onglet}`);
    if (c.an) details.push(`année ${c.an}`);
    return `Je suis sur la page « ${c.page} » de mon appli Mon QG (${details.join(', ')}). `
      + 'Avant de répondre, utilise l\'outil Mon QG (lire_en_premier, puis etat_lmnp, etat_gestion ou chercher_document selon le sujet) '
      + 'pour lire mes vrais chiffres et papiers ; ne devine rien, cite la source. Ma question : ';
  }

  const lien = (texte) => BASE + encodeURIComponent(texte);

  racine.QuestionClaude = { contexte, question, lien };
  if (typeof module !== 'undefined') module.exports = { contexte, question, lien };
  if (typeof document === 'undefined') return;

  const lu = (sel) => { const el = document.querySelector(sel); return el ? Array.from(el.childNodes).map((n) => n.textContent || '').join(' ').replace(/\s+/g, ' ').trim() : ''; }; // morceaux séparés (« Location meublée Année 2026 »)
  // Écran : nom de l'entité et année de /compta (« Location meublée Année 2026 »), année et onglet actifs de /lmnp, /perso, /gestion.
  const texteVisible = () => lu('.top .nm') || lu('h1');
  const vuAEcran = () => {
    const an = (/\b(20\d\d)\b/.exec(lu('[data-an].actif') || lu('.top .nm small')) || [])[1];
    return { an: an ? Number(an) : 0, onglet: lu('[data-o].actif') || lu('.tabs .on') };
  };
  const texteActuel = () => question(contexte(location.pathname, location.search, document.title, texteVisible(), vuAEcran()));

  function placer(a) {
    // Téléphone : au-dessus de la barre d'onglets de /compta (et à gauche du bouton « Haut de page », en bas à droite) ;
    // ordinateur : en bas à droite (le menu et « Haut de page » sont à gauche).
    const tel = window.innerWidth < 1000;
    const barre = tel && document.querySelector('.tabs');
    a.style.bottom = barre ? 'calc(100px + env(safe-area-inset-bottom))' : 'calc(20px + env(safe-area-inset-bottom))';
    a.style.left = barre ? '16px' : 'auto';
    a.style.right = barre ? 'auto' : (tel ? '16px' : '28px');
  }

  function monter() {
    if (document.getElementById('question-claude')) return;
    const a = document.createElement('a');
    a.id = 'question-claude';
    a.target = '_blank';
    a.rel = 'noopener';
    a.href = lien(texteActuel());
    a.textContent = '? Poser une question';
    a.title = 'Ouvre Claude avec le contexte de cette page';
    a.setAttribute('aria-label', 'Poser une question à Claude sur cette page');
    a.style.cssText = 'position:fixed;z-index:7;display:inline-flex;align-items:center;gap:6px;border-radius:20px;padding:9px 14px;'
      + 'background:#2463CF;color:#fff;font:600 13px system-ui,-apple-system,sans-serif;text-decoration:none;box-shadow:0 4px 14px rgba(0,0,0,.18)';
    placer(a);
    // L'adresse change sans recharger la page (onglets, entité, année) : le lien est refait au moment du clic.
    const maj = () => {
      const t = texteActuel();
      a.href = lien(t);
      try { if (navigator.clipboard) navigator.clipboard.writeText(t).catch(() => {}); } catch { /* copie de secours seulement */ }
    };
    a.addEventListener('pointerdown', maj);
    a.addEventListener('click', maj);
    a.addEventListener('focus', () => { a.href = lien(texteActuel()); });
    window.addEventListener('resize', () => placer(a));
    window.addEventListener('scroll', () => placer(a), { passive: true }); // la barre d'onglets n'apparaît qu'après la lecture des données
    [800, 3000, 8000].forEach((ms) => setTimeout(() => placer(a), ms));
    document.body.appendChild(a);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', monter); else monter();
})(typeof globalThis !== 'undefined' ? globalThis : this);
