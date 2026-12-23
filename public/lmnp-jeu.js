// Outil LMNP — mode « On en est où ? » : les documents qui manquent, les paiements sans justificatif et les questions,
// une carte à la fois, avec de gros boutons. Écran de victoire (confettis) quand tout est réglé.
// Appelé par lmnp.js : window.LMNPJeu.ouvrir({ donnees, an, recharger })
// 04/12 (test écran) : jamais de message technique en anglais (« Cannot read properties… », « Invalid Date ») ni de
// « Lecture de OneDrive… » sans fin : une panne d'affichage montre un message clair et un bouton « Réessayer ».
window.QG_lisible = (m) => (/cannot read|undefined|null|is not (iterable|a function|defined)|unexpected (token|end)|json|failed to fetch|networkerror|load failed|invalid date/i.test(String(m || ''))
  ? 'Mon QG n’a pas reçu une réponse complète. Réessaie dans un instant.' : String(m || 'Problème inconnu, réessaie.'));
(function () {
  const secours = () => {
    const app = document.getElementById('app');
    if (!app || app.querySelector('.qg-secours')) return;
    app.querySelectorAll('.charge').forEach((x) => x.remove());
    app.insertAdjacentHTML('afterbegin', '<div class="bloc qg-secours"><p class="erreur">Une partie de l’écran n’a pas pu s’afficher. Réessaie dans un instant.</p><button class="btn" onclick="location.reload()">Réessayer</button></div>');
  };
  if (typeof window.addEventListener === 'function') { window.addEventListener('error', secours); window.addEventListener('unhandledrejection', secours); }
})();
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const calme = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const auj = () => new Date().toISOString().slice(0, 10);
  const plusJours = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const lire = () => { try { return JSON.parse(localStorage.getItem('lmnp_tard') || '{}'); } catch { return {}; } };
  const remettre = (cle) => { try { const t = lire(); t[cle] = plusJours(2); localStorage.setItem('lmnp_tard', JSON.stringify(t)); } catch { /* rien */ } };
  const remis = (cle) => { const d = lire()[cle]; return d && d > auj(); };
  const eur = (n) => Number(n).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  // Couleur de chaque bien : config/lmnp.json (champ couleur), envoyée avec les données
  const ENCOURAGE = ['Bien joué !', 'Et une de moins !', 'Ça avance !', 'Super !', 'Parfait !', 'Tu gères !'];

  // Les cartes à passer, dans l'ordre : documents, paiements, questions
  function cartes(d, pref = '') {
    const out = [];
    const gestion = !d.biens && !!d.groupes;
    if (gestion) d = { ...d, biens: d.groupes };
    for (const b of d.biens || []) for (const doc of b.docs || []) {
      if (doc.id === 'depenses') continue; // remplacé par les paiements un par un
      const cs = (doc.cases || []).filter((c) => c.etat === 'manque' && !c.depose);
      if (!cs.length) continue;
      const cle = pref + `doc|${b.id}|${doc.id}|${cs.map((c) => c.periode).join(',')}`;
      if (remis(cle)) continue;
      out.push({ type: 'doc', cle, coul: b.couleur, bien: b.id === 'banques' ? 'Banques' : b.id === 'fiscal' ? 'Impôts' : b.nom, titre: doc.nom,
        quand: cs.map((c) => c.libelle).join(', '), ou: doc.ou, collecte: doc.collecte || doc.source, decisions: cs.map((c) => `doc|${b.id}|${doc.id}|${c.periode}`) });
    }
    // Fichiers rangés que l'outil ne reconnaît pas : Franck dit quel document c'est
    for (const b of d.biens || []) for (const f of b.aClasser || []) {
      const cle = pref + 'fic|' + f.id;
      if (remis(cle)) continue;
      // 20/11 (audit) : FCI, Chelsy, Perso : le fichier peut être n'importe quel document de la société (tous les groupes)
      const groupes = gestion ? [b, ...d.biens.filter((x) => x !== b)] : [b];
      const options = groupes.flatMap((g) => (g.docs || []).filter((x) => x.id !== 'depenses').map((x) => ({ v: `${g.id}|${x.id}`, t: g === b ? x.nom : `${g.nom} · ${x.nom}` })));
      out.push({ type: 'fichier', cle, fic: 'fic|' + f.id, bien: b.nom, titre: f.nom, lien: f.lien, options });
    }
    for (const l of ((d.pointage && d.pointage.aJustifier) || [])) {
      const cle = pref + 'pay|' + l.cle;
      if (remis(cle)) continue;
      out.push({ type: 'paiement', cle, src: l, bien: l.bien && l.bien !== 'Tous les biens' ? l.bien : l.compte, titre: `${eur(l.montant)} — ${String(l.libelle).slice(0, 70)}`, quand: l.date.split('-').reverse().join('/') });
    }
    for (const q of (d.questions || [])) {
      const cle = pref + 'q|' + q.rowId;
      if (remis(cle)) continue;
      out.push({ type: 'question', cle, src: q, bien: 'Question', titre: q.texte, detail: q.detail });
    }
    return out;
  }

  const aide = (c) => {
    const k = String(c.collecte || '');
    if (k === 'mail') return "D'habitude il arrive tout seul par mail. S'il est dans ta boîte, mets la pièce jointe dans A TRAITER.";
    if (k.startsWith('robot')) return 'Le robot du 8 du mois le récupère. Sinon, télécharge-le et mets-le dans A TRAITER.';
    return 'Télécharge-le (ou prends-le en photo) et mets-le dans le dossier A TRAITER du Bureau : il sera rangé ce soir.';
  };

  // 23/12/2026 (lot ecrans-phrases-prouvees) : une lecture en erreur ou incomplète ne vaut jamais « tout est là ». Même règle que public/comptes.js › doute.
  function incomplet(d) {
    return !d || !!d.erreur || !Array.isArray(d.biens || d.groupes) || (d.erreursLecture || []).length > 0 || !!(d.verifPartout && d.verifPartout.erreur) || (d.sourcesNonLues || []).length > 0 || d.fiable === false;
  }
  const nombre = (d, e) => ((d && (d.biens || d.groupes)) || []).reduce((s, b) => s + (b.docs || []).reduce((t, doc) => t + (doc.cases || []).filter((c) => c.etat === e).length, 0), 0);
  const docs = (n, quoi) => `${n} document${n > 1 ? 's' : ''} ${quoi}`;
  // Phrase affichée quand la liste des manquants est vide : ce qui est lu, rien de plus.
  function phraseVide(d) {
    if (incomplet(d)) return 'Lecture incomplète : impossible de dire s’il manque un document.';
    const v = nombre(d, 'a_verifier'), i = nombre(d, 'introuvable'), a = d.close ? 0 : (d.attendus || []).length, l = (d.impotsNonLus || []).length;
    const reste = [v ? docs(v, 'à vérifier') : '', i ? docs(i, `introuvable${i > 1 ? 's' : ''}`) : '', a ? docs(a, `attendu${a > 1 ? 's' : ''} par Mon QG`) : '',
      l ? docs(l, `rangé${l > 1 ? 's' : ''} mais pas encore lu${l > 1 ? 's' : ''}`) : '', d.chiffresNonLus ? 'chiffres déjà notés illisibles' : ''].filter(Boolean).join(', ');
    return reste ? `Rien à récupérer pour le moment, mais ${reste}.` : 'Tout est là. Rien à récupérer pour le moment.';
  }

  // Ce que les cartes ne montrent pas : cartes remises à plus tard, documents à vérifier, introuvables. lus : [{ donnees, pref }]
  function horsCartes(lus) {
    const somme = (f) => lus.reduce((s, x) => s + f(x), 0);
    return { remis: somme((x) => cartes(x.donnees, '~').length - cartes(x.donnees, x.pref).length), averif: somme((x) => nombre(x.donnees, 'a_verifier')), introuvables: somme((x) => nombre(x.donnees, 'introuvable')) };
  }

  let etat = null;
  // 20/11 : aussi pour « Mes comptes perso » et Chelsy Invest : decider(cle, decision) enregistre la réponse
  // (par défaut l'outil LMNP) ; nom = ce qui est à jour dans l'écran de fin (« ton LMNP »).
  // 20/11 (audit) : pref = préfixe des clés « plus tard » propre à la page (ex. 'fci|') : « plus tard » sur FCI ne masque pas Chelsy ;
  // erreurs = noms des outils qui n'ont pas pu être lus : jamais de « Tu es à jour » dans ce cas
  function ouvrir({ donnees, an, recharger, decider, nom = 'LMNP', file: pret, pref = '', lus = donnees ? [{ donnees, pref }] : [], erreurs = pret || !incomplet(donnees) ? [] : [nom] }) {
    const file = pret || cartes(donnees, pref);
    etat = { file, i: 0, faits: 0, tard: 0, an, recharger, total: file.length, nom, ...horsCartes(lus), erreurs: (erreurs || []).filter(Boolean),
      decider: decider || ((cle, decision) => envoyer('/api/lmnp-decision', { an, cle, decision })) };
    let ov = document.getElementById('jeu');
    if (!ov) { ov = document.createElement('div'); ov.id = 'jeu'; document.body.appendChild(ov); }
    ov.className = 'jeu ouvert';
    document.body.style.overflow = 'hidden';
    if (!file.length) return victoire(true);
    afficher();
  }
  function fermer() {
    const ov = document.getElementById('jeu');
    if (ov) { ov.className = 'jeu'; ov.innerHTML = ''; }
    document.body.style.overflow = '';
    if (etat && (etat.faits || etat.tard) && etat.recharger) etat.recharger();
    etat = null;
  }

  function barre() {
    const fait = etat.faits + etat.tard;
    const pct = etat.total ? Math.round(fait / etat.total * 100) : 100;
    return `<div class="jeu-haut"><button class="jeu-x" data-j="fermer" aria-label="Fermer">✕</button>
      <div class="jeu-barre"><i style="width:${pct}%"></i></div><span class="jeu-compte">${Math.min(fait + 1, etat.total)} / ${etat.total}</span></div>`;
  }
  function boutons(c) {
    if (c.type === 'question') return `<button class="jeu-b oui" data-j="oui">Oui</button><button class="jeu-b non" data-j="non">Non</button><button class="jeu-b doux" data-j="tard">Plus tard</button>`;
    if (c.type === 'paiement') return `<button class="jeu-b oui" data-j="depose">📥 Je mets la facture dans A TRAITER</button><button class="jeu-b non" data-j="perso">🏠 C'était perso</button><button class="jeu-b doux" data-j="tard">Plus tard</button>`;
    if (c.type === 'fichier') return `<select class="jeu-choix" aria-label="Quel document ?"><option value="">Choisis le document…</option>${c.options.map((o) => `<option value="${esc(o.v)}">${esc(o.t)}</option>`).join('')}<option value="ignore">Facture d’achat / dépense (fournitures, travaux, ticket)</option><option value="ignore">Pas un document à suivre</option><option value="doublon">Doublon d’un papier déjà rangé</option><option value="suivre">Nouveau papier à suivre (une case à ajouter)</option></select>
      <button class="jeu-b oui" data-j="classer">✓ C'est ça</button><button class="jeu-b doux" data-j="tard">Plus tard</button>`;
    return `<button class="jeu-b oui" data-j="depose">📥 C'est fait, il est dans A TRAITER</button><button class="jeu-b non" data-j="sansobjet">🚫 Pas besoin cette fois</button><button class="jeu-b non" data-j="introuvable">🔍 Je ne l'ai pas (introuvable)</button><button class="jeu-b doux" data-j="tard">Plus tard</button>`;
  }
  function afficher(msg) {
    const ov = document.getElementById('jeu');
    const c = etat.file[etat.i];
    if (!c) return victoire(false);
    const ico = c.type === 'question' ? '❓' : c.type === 'paiement' ? '💳' : c.type === 'fichier' ? '🗂️' : '📄';
    const reste = etat.total - etat.faits - etat.tard;
    const motiv = reste === 1 ? 'Dernière carte !' : reste <= 3 ? `Plus que ${reste} !` : '';
    ov.innerHTML = barre() + `<div class="jeu-scene"><article class="jeu-carte ${calme() ? '' : 'entre'}" style="--b:${c.coul || '#14532D'}">
      <div class="jeu-tete"><span class="jeu-ico">${ico}</span><span class="jeu-bien">${esc(c.bien)}</span>${motiv ? `<span class="jeu-motiv">${motiv}</span>` : ''}</div>
      <h2>${esc(c.titre)}</h2>
      ${c.type === 'doc' ? `<p class="jeu-quand">Manque : <b>${esc(c.quand)}</b></p><p class="jeu-ou">Où le trouver : ${esc(c.ou)}</p><p class="jeu-aide">${esc(aide(c))}</p>` : ''}
      ${c.type === 'paiement' ? `<p class="jeu-quand">Payé le <b>${esc(c.quand)}</b> sans justificatif trouvé.</p><p class="jeu-aide">Une facture, un ticket ou une note : mets-le dans A TRAITER. Si c'était une dépense perso, dis-le.</p>` : ''}
      ${c.type === 'question' && c.detail ? `<p class="jeu-aide">${esc(c.detail)}</p>` : ''}
      ${c.type === 'fichier' ? `<p class="jeu-quand">Je ne reconnais pas ce fichier. <b>C'est quel document ?</b></p><p class="jeu-ou"><a href="${esc(c.lien)}" target="_blank" rel="noopener">Ouvrir le fichier</a></p>` : ''}
      <div class="jeu-actions">${boutons(c)}</div><p class="jeu-err" role="alert"></p></article></div>`;
    ov.querySelectorAll('[data-j]').forEach((b) => { b.onclick = () => agir(b.dataset.j, b); });
    if (msg) { const p = document.createElement('div'); p.className = 'jeu-pop'; p.textContent = msg; ov.appendChild(p); setTimeout(() => p.remove(), 1400); }
  }

  async function envoyer(url, corps, methode = 'POST') {
    const r = await fetch(url, { method: methode, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
    if (r.status === 401) throw new Error('Reconnecte-toi (mot de passe Mon QG), puis réessaie.');
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.erreur) throw new Error(d.erreur || d.message || 'Erreur ' + r.status);
    return d;
  }
  async function agir(a, bouton) {
    if (a === 'fermer') return fermer();
    const c = etat.file[etat.i];
    const carte = document.querySelector('.jeu-carte');
    if (a === 'tard') { remettre(c.cle); etat.tard++; return suivante(carte, 'gauche', '⏳ Je te la redemande dans 2 jours'); }
    const choix = c.type === 'fichier' ? (document.querySelector('.jeu-choix') || {}).value : null;
    if (c.type === 'fichier' && !choix) { const z = document.querySelector('.jeu-err'); if (z) z.textContent = 'Choisis d’abord le document dans la liste.'; return; }
    document.querySelectorAll('.jeu-b').forEach((b) => { b.disabled = true; });
    bouton.classList.add('attente');
    try {
      if (c.type === 'question') await envoyer('/api/journal?id=' + encodeURIComponent(c.src.rowId), { statut: 'Traité', reponse: a === 'oui' ? 'Oui' : 'Non' }, 'PATCH');
      else if (c.type === 'paiement') { if (a === 'perso') await (c.dec || etat.decider)(c.src.cle, 'perso'); else remettre(c.cle); }
      else if (c.type === 'fichier') await (c.dec || etat.decider)(c.fic || c.cle, choix);
      else for (const k of c.decisions) await (c.dec || etat.decider)(k, a);
      etat.faits++;
      suivante(carte, 'droite', ENCOURAGE[etat.faits % ENCOURAGE.length]);
    } catch (e) {
      document.querySelectorAll('.jeu-b').forEach((b) => { b.disabled = false; });
      bouton.classList.remove('attente');
      const z = document.querySelector('.jeu-err'); if (z) z.textContent = e.message;
    }
  }
  function suivante(carte, sens, msg) {
    etat.i++;
    if (calme() || !carte) return afficher(msg);
    carte.classList.add(sens === 'gauche' ? 'sort-g' : 'sort-d');
    const i = document.querySelector('.jeu-barre i');
    if (i) i.style.width = Math.round((etat.faits + etat.tard) / etat.total * 100) + '%';
    setTimeout(() => afficher(msg), 320);
  }

  function victoire(rienAFaire) {
    const ov = document.getElementById('jeu');
    const manquants = etat.erreurs || [];
    const reste = [etat.remis ? `${etat.remis} carte${etat.remis > 1 ? 's' : ''} déjà remise${etat.remis > 1 ? 's' : ''} à plus tard` : '', etat.averif ? docs(etat.averif, 'à vérifier') : ''].filter(Boolean).join(', ');
    const complet = (rienAFaire || etat.tard === 0) && !manquants.length && !reste;
    const pasLu = manquants.length ? `Je n'ai pas pu lire : ${manquants.join(', ')}. ${manquants.length > 1 ? 'Leurs' : 'Ses'} documents ne sont pas vérifiés, réessaie dans un moment.` : '';
    const titre = complet ? 'Tu es à jour !' : manquants.length ? (rienAFaire || etat.tard === 0 ? 'Pas tout vérifié' : 'Bravo !') : rienAFaire ? 'Rien de nouveau' : 'Bravo !';
    const phrase = manquants.length ? (rienAFaire ? pasLu : `${etat.faits} carte${etat.faits > 1 ? 's' : ''} réglée${etat.faits > 1 ? 's' : ''}${etat.tard ? `, ${etat.tard} remise${etat.tard > 1 ? 's' : ''} à plus tard` : ''}. ${pasLu}`)
      : rienAFaire && reste ? `Pas de nouvelle carte, mais il reste : ${reste}.`
      : rienAFaire && etat.introuvables ? `Rien à te demander : ${docs(etat.introuvables, `introuvable${etat.introuvables > 1 ? 's' : ''}`)}, le reste est là.`
      : rienAFaire ? `Rien ne manque : tous tes documents ${etat.nom} sont là.`
      : complet ? `${etat.faits} carte${etat.faits > 1 ? 's' : ''} réglée${etat.faits > 1 ? 's' : ''}. ${etat.nom === 'de tes comptes' ? 'Tes comptes sont à jour.' : 'Ton ' + etat.nom + ' est à jour.'}`
        : `${etat.faits} réglée${etat.faits > 1 ? 's' : ''}${etat.tard ? `, ${etat.tard} remise${etat.tard > 1 ? 's' : ''} à plus tard` : ''}.${etat.tard ? ' Je te les redemande dans 2 jours.' : ''}${reste ? ` Il reste aussi : ${reste}.` : ''}`;
    ov.innerHTML = `<div class="jeu-haut"><button class="jeu-x" data-j="fermer" aria-label="Fermer">✕</button><div class="jeu-barre"><i style="width:100%"></i></div></div>
      <div class="jeu-scene"><div class="jeu-fin"><div class="jeu-trophee ${calme() ? '' : 'saute'}">${complet ? '🏆' : '💪'}</div><h2>${titre}</h2><p>${esc(phrase)}</p>
      <button class="jeu-b oui" data-j="fermer">Retour</button></div></div><canvas class="jeu-confettis"></canvas>`;
    ov.querySelectorAll('[data-j]').forEach((b) => { b.onclick = fermer; });
    if (!calme()) confettis(ov.querySelector('canvas'), complet ? 220 : 90);
  }
  function confettis(cv, n) {
    const ctx = cv.getContext('2d'); const W = cv.width = innerWidth; const H = cv.height = innerHeight;
    const cols = ['#1F7A45', '#4ADE80', '#FBBF24', '#C2255C', '#1D5FD8', '#C2410C', '#6741D9'];
    const p = Array.from({ length: n }, () => ({ x: W / 2 + (Math.random() - .5) * W * .3, y: H * .35, vx: (Math.random() - .5) * 14, vy: -Math.random() * 16 - 4,
      r: Math.random() * 6 + 4, c: cols[(Math.random() * cols.length) | 0], a: Math.random() * 6, va: (Math.random() - .5) * .3 }));
    const t0 = performance.now();
    (function pas(t) {
      if (!document.body.contains(cv)) return;
      ctx.clearRect(0, 0, W, H);
      for (const q of p) { q.vy += .35; q.vx *= .99; q.x += q.vx; q.y += q.vy; q.a += q.va; ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.a); ctx.fillStyle = q.c; ctx.fillRect(-q.r / 2, -q.r / 4, q.r, q.r / 2); ctx.restore(); }
      if (t - t0 < 4500) requestAnimationFrame(pas); else ctx.clearRect(0, 0, W, H);
    })(t0);
  }

  // 20/11 (Franck) : un seul « On en est où ? » pour LMNP, Perso, Chelsy et FCI, page « Mes comptes ».
  // sources = [{ ent, nom, donnees, decider }] ; les cartes sont regroupées par site (même site = à la suite).
  const site = (c) => String(c.ou || c.bien || '').split(/[(:,]/)[0].trim().toLowerCase() || 'zzz';
  function ouvrirTout({ sources, an, recharger, erreurs = [] }) {
    const file = [];
    for (const src of sources) for (const c of cartes(src.donnees, src.ent + '|')) {
      file.push({ ...c, dec: src.decider, bien: `${src.nom} · ${c.bien}` });
    }
    const ordre = new Map();
    for (const c of file) { const k = site(c); ordre.set(k, (ordre.get(k) || 0) + 1); }
    const rang = (c) => (c.type === 'doc' ? 0 : 1);
    file.sort((x, y) => rang(x) - rang(y) || (ordre.get(site(y)) - ordre.get(site(x))) || site(x).localeCompare(site(y)));
    return ouvrir({ file, an, recharger, nom: 'de tes comptes', erreurs, lus: sources.map((s) => ({ donnees: s.donnees, pref: s.ent + '|' })) });
  }

  // Nombre de documents à récupérer, compté comme les cartes du jeu (un par document, hors déposés et hors « plus tard » ignoré)
  function compter(d) {
    if (!d || d.erreur) return 0;
    const lst = d.biens || d.groupes || [];
    let n = 0;
    for (const b of lst) for (const doc of b.docs || []) if (doc.id !== 'depenses' && (doc.cases || []).some((c) => c.etat === 'manque' && !c.depose)) n++;
    return n;
  }

  // 03/12 : alerte rouge commune (FCI, Chelsy, perso, gestion) : lecture incomplète ou anomalie d'autocontrôle = résultat à ne pas croire.
  function alerte(d) {
    if (!d || d.erreur) return '';
    const e = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const out = [];
    const lect = [...(d.erreursLecture || []), d.verifPartout && d.verifPartout.erreur].filter(Boolean);
    if (lect.length) out.push(`<span style="color:#c0392b;font-weight:600" title="${e(lect.join(' | '))}">⚠ Lecture incomplète : résultat à ne pas croire</span>`);
    const a = d.autocontrole;
    if (a && !a.ok) out.push(`<span style="color:#c0392b;font-weight:600" title="${e((a.anomalies || []).map((x) => (x.code || '') + ' ' + (x.detail || '')).join(' | '))}">⚠ Autocontrôle : ${(a.anomalies || []).length} anomalie(s)</span>`);
    return out.join(' ');
  }

  window.LMNPJeu = { ouvrir, ouvrirTout, cartes, compter, alerte, incomplet, phraseVide };
})();
