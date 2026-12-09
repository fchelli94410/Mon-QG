// Écran Compta v4 (09/12/2026, maquettes validées par Franck, D47) : petites briques d'affichage communes aux 5 onglets.
// Pures (testées sans navigateur). Montants reçus en euros (comme etat_lmnp / etat_gestion), affichés tels quels.
(function (racine) {
  const P = {"home": "<path d=\"M3 11l9-7 9 7v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z\"/>", "bank": "<path d=\"M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18\"/>", "doc": "<path d=\"M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z\"/><path d=\"M14 3v5h5\"/>", "cal": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M3 10h18M8 3v4M16 3v4\"/>", "chart": "<path d=\"M4 20V10M10 20V4M16 20v-7M22 20H2\"/>", "cam": "<path d=\"M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z\"/><circle cx=\"12\" cy=\"13.5\" r=\"3.5\"/>", "up": "<path d=\"M12 16V4M7 9l5-5 5 5M4 20h16\"/>", "mail": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"M3 7l9 6 9-6\"/>", "search": "<circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M20 20l-3.5-3.5\"/>", "dl": "<path d=\"M12 4v12M7 11l5 5 5-5M4 20h16\"/>", "tag": "<path d=\"M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z\"/><circle cx=\"8\" cy=\"8\" r=\"1.5\"/>", "box": "<path d=\"M3 7l9-4 9 4v10l-9 4-9-4z\"/><path d=\"M3 7l9 4 9-4M12 11v10\"/>", "down": "<path d=\"M6 9l6 6 6-6\"/>"};
  const GEAR = "<svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z\"/></svg>";
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = (n) => (n == null || isNaN(Number(n)) ? '—' : Number(n).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\u202f/g, ' ') + ' €');
  const ic = (k, sz = 16, sw = 2) => `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${P[k] || ''}</svg>`;
  const CH = '<svg style="margin-left:auto;flex:none" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#B9BDC6" stroke-width="2.2" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg>';
  const row = (bg, fg, k, t, s, attrs = '') => `<div class="row"${attrs}><span class="ti" style="background:${bg};color:${fg}">${ic(k)}</span><div><div class="t">${t}</div><div class="s">${s}</div></div>${/data-(onglet|action|ent)/.test(attrs) ? CH : ''}</div>`; // chevron seulement si la ligne mène quelque part
  const H = (t, a = '') => `<div class="h"><span>${t}</span><small style="font-size:12px;font-weight:600;color:#6B7280">${a}</small></div>`;
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const dateFr = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');
  const jm = (d) => (d ? `${String(d).slice(8, 10)}/${String(d).slice(5, 7)}` : '');
  const somme = (l) => (l || []).reduce((a, x) => a + (Number(x.montant) || 0), 0);
  const COUL = { vert: ['#E6F4EE', '#2E9E62'], rouge: ['#FDECEA', '#B3442B'], ambre: ['#FFF4E0', '#9A6212'], bleu: ['#EAF1FD', '#2463CF'], violet: ['#F1ECFB', '#6D5BD0'], gris: ['#EEF0F3', '#3B3F47'] };
  const TABS = [['home', 'Accueil'], ['bank', 'Comptes'], ['doc', 'Papiers'], ['cal', 'Agenda'], ['chart', 'Résultats']];
  const tabs = (on) => '<div class="tabs">' + TABS.map(([k, t], i) => `<div class="${i === on ? 'on' : ''}" data-onglet="${i}">${ic(k, 22, 1.8)}${t}</div>`).join('') + '</div>';
  const stat = (a) => `<div class="card"><div class="stat5" style="grid-template-columns:repeat(${a.length},1fr)">` + a.map(([n, l, c]) => `<div><b style="color:${c}">${esc(n)}</b><span>${esc(l)}</span></div>`).join('') + '</div></div>';
  const pills = () => `<div class="pills" style="margin-top:16px"><span class="pill dark" data-action="deposer">${ic('up', 14)}Ajouter un justificatif</span><span class="pill" data-action="scanner">${ic('cam', 14)}Scanner</span></div>`;
  const ui = { P, GEAR, esc, eur, ic, CH, row, H, MOIS, dateFr, jm, somme, COUL, TABS, tabs, stat, pills };
  racine.ComptaUI = ui;
  racine.ComptaVues = racine.ComptaVues || {};
  if (typeof module !== 'undefined') module.exports = ui;
})(typeof window !== 'undefined' ? window : globalThis);
