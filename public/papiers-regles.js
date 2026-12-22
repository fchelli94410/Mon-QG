// Écran « Papiers à valider » (action 14, lot scans-2b ; maquette validée le 22/12/2026) : règles pures, sans page ni réseau.
// Testées par tests/papiers-a-valider.test.js. Montants en centimes, dates AAAA-MM-JJ.
(function (racine) {
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const AVANT_J = 10, APRES_J = 60; // même fenêtre que le lien papier ↔ banque (compta/preuves/joindre.js)
  const jour = (d) => Date.parse(`${d}T12:00:00Z`) / 864e5;
  const eur = (c) => `${String(Math.floor(c / 100)).replace(/\B(?=(\d{3})+$)/g, '\u202f')},${String(c % 100).padStart(2, '0')}\u00a0€`;
  const dateFr = (d) => { const [a, m, j] = d.split('-').map(Number); return `${j === 1 ? '1er' : j} ${MOIS[m - 1]} ${a}`; };
  const texte = (champ, v) => (champ === 'montant' ? eur(v) : dateFr(v));
  const avecLe = (champ, v) => (champ === 'montant' ? eur(v) : `le ${dateFr(v)}`);

  /** première question encore sans réponse d'un papier, ou null */
  const question = (p) => (p.reponse && (p.reponse.inconnu || p.reponse.complete) ? null : p.questions.find((q) => !p.reponse || p.reponse[q.champ] === undefined) || null);
  /** valeur connue d'un champ : réponse, sinon seule valeur proposée ; champ sans question : valeur notée, prouvée par un lecteur */
  const connue = (p, champ) => {
    if (p.reponse && p.reponse[champ] !== undefined) return p.reponse[champ];
    if (p.gardee && p.gardee[champ] !== undefined) return p.gardee[champ]; // papier rouvert : la réponse gardée
    const q = p.questions.find((x) => x.champ === champ);
    return q ? (q.choix.length === 1 ? q.choix[0].valeur : null) : p.note ? p.note[champ] : null;
  };

  /** paiement de ce montant : { date, libelle, nomme } ; d'abord une ligne qui nomme le vendeur, puis la plus proche du papier */
  function paiement(p, banque, montant, date) {
    const nommees = new Set(p.nommees), but = (p.avoir ? 1 : -1) * montant;
    const l = banque.map((x, i) => ({ date: x[0], montant: x[1], libelle: x[2], nomme: nommees.has(i), ecart: date ? jour(x[0]) - jour(date) : 0 }))
      .filter((x) => x.montant === but && (!date || (x.ecart >= -AVANT_J && x.ecart <= APRES_J)))
      .sort((a, b) => Number(b.nomme) - Number(a.nomme) || Math.abs(a.ecart) - Math.abs(b.ecart))[0];
    return l ? { date: l.date, libelle: l.libelle, nomme: l.nomme } : null;
  }

  const verbe = (p, x) => `La banque a ${p.avoir ? 'remboursé' : 'payé'} avant, le ${dateFr(x)}.`;
  /** ce que dit la banque d'un total : { ton: 'oui' | 'info' | 'alerte', gras, texte } */
  function noteMontant(p, banque, montant) {
    const x = paiement(p, banque, montant, connue(p, 'date'));
    if (!x) {
      // paiement peut-être passé après la dernière ligne lue : jusqu'où la banque est connue est dit
      const date = connue(p, 'date'), fin = banque.reduce((m, l) => (l[0] > m ? l[0] : m), '');
      if (!fin) return { ton: 'alerte', gras: 'Banque pas encore lue pour cette année.', texte: 'Relis bien le papier.' };
      return { ton: 'alerte', gras: `Pas de ${p.avoir ? 'remboursement' : 'paiement'} de ${eur(montant)} à la banque${date && jour(date) + APRES_J > jour(fin) ? ` jusqu’au ${dateFr(fin)}` : ''}.`, texte: 'Relis bien le papier.' };
    }
    return { ton: x.nomme ? 'oui' : 'info', gras: '', texte: `À la banque : ${eur(montant)} le ${dateFr(x.date)}, «\u00a0${x.libelle}\u00a0».` };
  }

  /** date du dernier paiement passé AVANT cette date de papier, si aucun paiement n'est passé après ; sinon null. Vendeur nommé seulement */
  function payeAvant(p, banque, date) {
    const montant = connue(p, 'montant');
    if (montant === null) return null;
    const nommees = new Set(p.nommees), but = (p.avoir ? 1 : -1) * montant;
    const ds = banque.filter((x, i) => nommees.has(i) && x[1] === but && Math.abs(jour(x[0]) - jour(date)) <= APRES_J).map((x) => x[0]).sort();
    return ds.length && !ds.some((d) => d >= date) ? ds[ds.length - 1] : null;
  }

  const ou = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} ou ${l[l.length - 1]}`);
  /** note sous une valeur choisie ou écrite ; `ecrite` = tapée à la main */
  function note(p, banque, q, valeur, ecrite) {
    const lues = q.choix.filter((c) => !c.toi).map((c) => c.valeur), hors = ecrite && lues.length > 0 && !lues.includes(valeur);
    const lu = hors ? `Lu sur le papier : ${ou(lues.map((v) => avecLe(q.champ, v)))}.` : '';
    if (q.champ === 'montant') {
      const n = noteMontant(p, banque, valeur);
      return hors ? { ton: 'alerte', gras: lu, texte: n.ton === 'alerte' ? n.gras : n.texte } : n;
    }
    // chiffre de l'année mal imprimé ou mal lu : une date d'une autre année n'est jamais proposée sans le dire
    if (p.an && !valeur.startsWith(`${p.an}-`)) return { ton: 'alerte', gras: `Cette date n’est pas de ${p.an}.`, texte: lu || 'Relis bien le papier.' };
    const av = payeAvant(p, banque, valeur);
    if (av || hors) return { ton: 'alerte', gras: lu || verbe(p, av), texte: av ? (lu ? verbe(p, av) : 'Relis bien le papier.') : 'Relis bien le papier.' };
    return { ton: 'info', gras: '', texte: 'La banque ne dit pas la date d’achat : regarde le papier.' };
  }

  /** papier rouvert, tel que le serveur vient de le rendre : la réponse gardée est montrée en premier et déjà choisie ; ne rien toucher = ne
   * rien changer. toi = valeur écrite par l'utilisateur, qu'aucun lecteur n'a lue */
  function rouvrir(p) {
    const g = p.reponse || {}, tout = p.questions.every((q) => g[q.champ] !== undefined);
    // « je ne sais pas » avec une partie des réponses : seule la question sans réponse est redemandée
    const reponse = tout ? null : Object.fromEntries(p.questions.filter((q) => g[q.champ] !== undefined).map((q) => [q.champ, g[q.champ]]));
    return { ...p, gardee: g, reponse, questions: p.questions.map((q) => {
      if (g[q.champ] === undefined) return q;
      const lu = q.choix.find((c) => c.valeur === g[q.champ]);
      return { ...q, choix: [{ ...(lu || { valeur: g[q.champ], cadre: null, toi: true }), intitule: 'ta réponse' }, ...q.choix.filter((c) => c !== lu)] };
    }) };
  }

  /** montant tapé (« 85 », « 85,00 ») → centimes ; incomplet ou nul → null */
  const lireMontant = (s) => { const m = /^(\d{1,7})(?:,(\d\d))?$/.exec(s), c = m ? Number(m[1]) * 100 + Number(m[2] || 0) : 0; return c > 0 && c <= 1e8 ? c : null; };
  /** touche du pavé sur un montant : trop de chiffres = touche sans effet */
  const taperMontant = (s, t) => {
    if (t === 'effacer') return s.slice(0, -1);
    const n = s + (t === ',' && !s ? '0,' : t);
    return /^(?:0|[1-9]\d{0,6})(?:,\d{0,2})?$/.test(n) ? n : s;
  };
  /** date tapée { j, m, a } → { valeur } ou { erreur } si elle est complète et impossible, ou {} si elle n'est pas finie */
  function lireDate(x, aujourdhui) {
    if (x.j.length < 2 || x.m.length < 2 || x.a.length < 4) return {};
    const d = `${x.a}-${x.m}-${x.j}`, t = new Date(`${d}T12:00:00Z`);
    if (!Number.isFinite(t.getTime()) || t.toISOString().slice(0, 10) !== d || d < '2000-01-01') return { erreur: 'Cette date n’existe pas.' };
    return d > aujourdhui ? { erreur: 'Cette date n’est pas encore passée.' } : { valeur: d };
  }
  /** touche du pavé sur une date : passe seule à la case suivante ; rend { x, sur } */
  function taperDate(x, sur, t) {
    const L = { j: 2, m: 2, a: 4 }, ordre = ['j', 'm', 'a'], i = ordre.indexOf(sur);
    if (t === ',') return { x, sur };
    if (t === 'effacer') { const c = x[sur] || !i ? sur : ordre[i - 1]; return { x: { ...x, [c]: x[c].slice(0, -1) }, sur: c }; }
    if (x[sur].length >= L[sur]) return { x, sur };
    const n = { ...x, [sur]: x[sur] + t };
    return { x: n, sur: n[sur].length === L[sur] && i < 2 ? ordre[i + 1] : sur };
  }

  /**
   * Bords gauche et droit de ce qui est écrit sur la page (parts de la largeur) : les marges blanches ne prennent pas la place du texte.
   * points = pixels RVBA d'une petite copie de la page ; un gris très pâle compte (ce qui est hors des bords ne se voit plus). Fond gris, bord sombre ou page vide : toute la largeur.
   */
  function bords(points, l, h) {
    const ecrite = (x) => { for (let y = 0; y < h; y++) { const i = 4 * (y * l + x); if (points[i] + points[i + 1] + points[i + 2] < 735) return true; } return false; };
    let g = 0, d = l - 1;
    while (g < l && !ecrite(g)) g++;
    while (d > g && !ecrite(d)) d--;
    return g >= d ? [0, 1] : [Math.max(0, g / l - 0.02), Math.min(1, (d + 1) / l + 0.02)];
  }

  /**
   * Cadrage de la photo, sans ligne à encadrer : le texte prend toute la largeur, depuis le haut (page entière si couper ses marges ne le
   * grossit pas d'un dixième). Sinon, la ligne encadrée est entière, lisible et au milieu ; aucun bord de texte n'est coupé si un quart
   * d'agrandissement en moins suffit. boite = place du papier, image = taille naturelle, cadre = parts de l'image ou null, ecrit = bords()
   * de la page (moitie : un ticket sur deux, montré seul). tout = tout le texte tient en largeur : pas de barre horizontale
   */
  function cadrage(boite, image, cadre, ecrit = [0, 1], moitie = false) {
    const base = boite.l / image.l, texteL = (ecrit[1] - ecrit[0]) * image.l;
    if (!cadre) { const gain = Math.min(moitie ? 3 : 1.5, 1 / (ecrit[1] - ecrit[0])), k = gain < 1.1 ? base : base * gain, reste = image.l * k - boite.l; return { k, x: -Math.min(reste, Math.max(0, ((ecrit[0] + ecrit[1]) / 2) * image.l * k - boite.l / 2)), y: 0, tout: true }; }
    const [x0, y0, x1, y1] = cadre, large = (x1 - x0) * image.l, haut = (y1 - y0) * image.h;
    let k = Math.max(Math.min(base * 3, (boite.l * 0.92) / large, (boite.h * 0.5) / haut), Math.min(base, (boite.l * 0.92) / large));
    // un peu trop grand pour que tout le texte tienne : un peu moins agrandi, plutôt qu'un bord coupé ; un ticket sur deux est toujours vu en entier
    if (k * texteL > boite.l && (moitie || k * texteL <= boite.l * 1.25)) k = boite.l / texteL;
    const place = (dispo, taille, centre) => (taille <= dispo ? (dispo - taille) / 2 : Math.min(0, Math.max(dispo - taille, dispo / 2 - centre)));
    const w = image.l * k, tout = k * texteL <= boite.l + 0.5, gauche = -ecrit[0] * w;
    let x = place(boite.l, w, ((x0 + x1) / 2) * w);
    // tout le texte tient : seules des marges sortent ; sinon le début des lignes reste visible tant que la ligne encadrée l'est aussi
    if (w > boite.l) { if (tout) x = Math.min(0, boite.l - ecrit[1] * w, Math.max(boite.l - w, gauche, x)); else if (x < gauche && x1 * w + gauche <= boite.l) x = gauche; }
    return { k, x, y: place(boite.h, image.h * k, ((y0 + y1) / 2) * image.h * k), tout };
  }

  /** part de la largeur à montrer : la moitié de ce papier quand deux tickets sont côte à côte, sans ses marges blanches */
  const partie = (cote, ecrit) => { const g = Math.max(cote[0], ecrit[0]), d = Math.min(cote[1], ecrit[1]); return d - g > 0.1 ? [g, d] : cote; };

  /** ce qui dit de quel papier il s'agit, au-dessus de l'image : place sur la page, vendeur, numéro (sinon date notée) */
  function legende(p) {
    const n = String(p.numero || '').replace(/\s*\(.*$/, '').trim(), ou = p.cote ? (p.cote[0] > 0 ? 'Ticket de droite' : 'Ticket de gauche') : p.tickets === 2 ? 'Un des deux tickets de la page' : '';
    return [ou, p.vendeur || p.nom || 'Papier', n ? `n°\u00a0${n}` : p.note && p.note.date ? `noté le ${dateFr(p.note.date)}` : ''].filter(Boolean);
  }

  racine.PapiersRegles = { AVANT_J, APRES_J, eur, dateFr, texte, avecLe, question, connue, paiement, note, rouvrir, noteMontant, payeAvant, lireMontant, taperMontant, lireDate, taperDate, bords, cadrage, partie, legende };
})(typeof window !== 'undefined' ? window : globalThis);
