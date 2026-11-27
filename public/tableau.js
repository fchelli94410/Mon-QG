// Tableau façon Trello (demande de Franck du 27/11) : des colonnes dans l'ordre du temps, des cartes avec étiquettes
// de couleur, et on déplace une carte en la faisant glisser d'une colonne à l'autre (rester appuyé, puis glisser).

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const JOURS_C = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const jourCourt = (j) => { const d = new Date(j + 'T12:00:00'); return `${JOURS_C[d.getDay()]} ${d.getDate()}/${String(d.getMonth() + 1).padStart(2, '0')}`; };
const heure = (iso) => { if (!iso || iso.length <= 10) return 'Journée'; const [h, m] = iso.slice(11, 16).split(':'); return `${Number(h)} h${m !== '00' ? ' ' + m : ''}`; };
const AIDE = {
  aujourdhui: 'Objectif : zéro ce soir',
  demain: '',
  semaine: '',
  plus_tard: '',
  un_jour: 'Sans date, hors de ta journée',
  attente: 'Tu attends une réponse'
};

function etiquettes(c) {
  const l = [];
  if (c.retard > 0) l.push(`<span class="lab rouge">En retard · ${c.retard} j</span>`);
  if (c.genre === 'relance') l.push('<span class="lab bleu">Relance</span>');
  if (c.genre === 'echeance') l.push('<span class="lab orange">Date limite</span>');
  if (c.nb > 1) l.push(`<span class="lab gris">${c.nb} éléments</span>`);
  return l.length ? `<div class="labs">${l.join('')}</div>` : '';
}

function carte(c, col) {
  const titre = c.genre === 'relance' ? (c.contact || 'Relance') : c.titre;
  const sous = c.genre === 'relance' ? c.objet : c.detail;
  const meta = [];
  if (c.genre === 'relance' && c.attente_jours != null) meta.push(c.attente_jours === 0 ? 'envoyé aujourd’hui' : `sans réponse depuis ${c.attente_jours} j`);
  if (c.genre === 'relance' && col === 'attente' && c.prochaine) meta.push(`relance ${jourCourt(c.prochaine)}`);
  if (c.genre === 'echeance' && c.prochaine) meta.push(`avant le ${jourCourt(c.prochaine)}`);
  if (c.genre === 'tache' && c.date && (col === 'semaine' || col === 'plus_tard')) meta.push(jourCourt(c.date));
  const rond = c.genre === 'tache' ? '<button class="rond" aria-label="Fait"></button>' : '';
  const boutons = c.genre === 'relance' && col === 'aujourdhui'
    ? '<div class="btns"><button class="b1" data-r="relance_faite">J’ai relancé</button><button class="b2" data-r="relance_reponse">Réponse reçue</button></div>' : '';
  return `<li class="carte ${c.genre}${c.retard > 0 ? ' en-retard' : ''}" data-id="${esc(c.id)}" data-genre="${c.genre}">
    ${etiquettes(c)}<div class="cl">${rond}<div class="cc"><div class="ct">${esc(titre)}</div>${sous ? `<div class="cs">${esc(sous)}</div>` : ''}${meta.length ? `<div class="cm">${esc(meta.join(' · '))}</div>` : ''}</div></div>${boutons}</li>`;
}

const rdvCarte = (e) => `<div class="rdv-c"><span class="rh">${e.journee ? 'Journée' : esc(heure(e.debut))}</span><span class="rt">${esc(e.titre)}</span></div>`;

export function rendreTableau(d) {
  const total = d.reste + d.fait;
  const pct = total ? Math.round((d.fait / total) * 100) : 100;
  const nq = (d.questions || []).length;
  const tete = `<div class="t-resume"><div class="barre"><i style="width:${pct}%"></i></div><p><b>${d.fait}</b> fait · <b>${d.reste}</b> reste aujourd’hui${nq ? ` · <a href="#col-questions" class="lien-q">${nq} question${nq > 1 ? 's' : ''}</a>` : ''}</p></div>`;
  const cols = d.colonnes.map((col) => {
    const rdv = col.rendez_vous && col.rendez_vous.length ? `<div class="rdvs-c">${col.rendez_vous.map(rdvCarte).join('')}</div>` : '';
    const n = col.cartes.length + (col.rendez_vous ? col.rendez_vous.length : 0);
    const vide = !col.cartes.length ? `<li class="vide-c">${col.cle === 'aujourdhui' ? 'Rien d’autre aujourd’hui 🎉' : 'Glisse une carte ici'}</li>` : '';
    return `<section class="col c-${col.cle}" data-col="${col.cle}"><header class="col-t"><h2>${esc(col.titre)}</h2><span class="nb">${n}</span></header>
      ${AIDE[col.cle] ? `<p class="col-aide">${AIDE[col.cle]}</p>` : ''}${rdv}<ul class="cartes" data-col="${col.cle}">${col.cartes.map((c) => carte(c, col.cle)).join('')}${vide}</ul></section>`;
  }).join('');
  const q = nq ? `<section class="col c-questions" id="col-questions"><header class="col-t"><h2>À confirmer</h2><span class="nb">${nq}</span></header><p class="col-aide">Réponds d’un mot</p>
    ${d.questions.map((x) => `<div class="question" data-q="${esc(x.id)}"><p>${esc(x.texte)}</p><div class="choix">${(x.choix || ['Oui', 'Non']).map((c) => `<button data-choix="${esc(c)}">${esc(c)}</button>`).join('')}</div></div>`).join('')}</section>` : '';
  const agenda = d.agenda === 'absent' ? '<p class="t-info">Agenda Outlook pas branché sur cette version de test.</p>' : '';
  return `${tete}${agenda}<div class="board" id="board">${cols}${q}</div>`;
}

// ---------- Glisser une carte (rester appuyé ~0,35 s, puis glisser) ----------
export function glisser(board, { deplacer, ordonner }) {
  let prise = null; // { carte, fantome, place, dx, dy, colDepart }
  let minuterie = null;
  let x0 = 0, y0 = 0, xs = 0, ys = 0;
  let defile = null;

  const colSous = (x, y) => {
    const el = document.elementFromPoint(x, y);
    return el && el.closest('.col[data-col]');
  };

  const lancer = (carteEl, x, y) => {
    const r = carteEl.getBoundingClientRect();
    const fantome = carteEl.cloneNode(true);
    fantome.classList.add('fantome');
    Object.assign(fantome.style, { width: r.width + 'px', left: r.left + 'px', top: r.top + 'px' });
    document.body.appendChild(fantome);
    const place = document.createElement('li');
    place.className = 'place';
    place.style.height = r.height + 'px';
    carteEl.after(place);
    carteEl.classList.add('cachee');
    const colDepart = carteEl.closest('.col').dataset.col;
    // Sur le téléphone, les autres colonnes sont hors de l'écran : une barre de destinations apparaît en bas
    const cibles = document.createElement('div');
    cibles.className = 'cibles';
    cibles.innerHTML = [...board.querySelectorAll('.col[data-col]')]
      .filter((c) => c.dataset.col !== colDepart && !(carteEl.dataset.genre === 'tache' && c.dataset.col === 'attente') && !(carteEl.dataset.genre !== 'tache' && c.dataset.col === 'un_jour'))
      .map((c) => `<div class="cible" data-col="${c.dataset.col}">${c.querySelector('h2').textContent}</div>`).join('');
    document.body.appendChild(cibles);
    board.style.scrollSnapType = 'none';
    prise = { carte: carteEl, fantome, place, cibles, cible: null, dx: x - r.left, dy: y - r.top, colDepart };
    if (navigator.vibrate) navigator.vibrate(12);
  };

  const bouger = (x, y) => {
    xs = x; ys = y;
    // la carte flotte au-dessus du doigt : on voit toujours où on la pose
    prise.fantome.style.left = x - prise.dx * 0.7 + 'px';
    prise.fantome.style.top = y - prise.fantome.offsetHeight * 0.7 - 24 + 'px';
    const sous = document.elementFromPoint(x, y);
    const cible = sous && sous.closest('.cible');
    prise.cibles.querySelectorAll('.cible').forEach((c) => c.classList.toggle('dessus', c === cible));
    prise.cible = cible ? cible.dataset.col : null;
    if (cible) return;
    const col = colSous(x, y);
    if (col) {
      const ul = col.querySelector('.cartes');
      const autres = [...ul.querySelectorAll('.carte:not(.cachee)')];
      const avant = autres.find((c) => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; });
      const vide = ul.querySelector('.vide-c');
      if (vide) vide.hidden = true;
      if (avant) ul.insertBefore(prise.place, avant); else ul.appendChild(prise.place);
    }
    // défilement automatique près des bords
    const bord = 36;
    const vx = x < bord ? -14 : x > innerWidth - bord ? 14 : 0;
    const vy = y < 90 ? -10 : y > innerHeight - 90 ? 10 : 0;
    clearInterval(defile);
    if (vx || vy) defile = setInterval(() => { board.scrollLeft += vx; window.scrollBy(0, vy); if (prise) bouger(xs, ys); }, 30);
  };

  const finir = async () => {
    clearTimeout(minuterie);
    clearInterval(defile);
    if (!prise) return;
    const { carte, fantome, place, colDepart, cibles, cible } = prise;
    prise = null;
    cibles.remove();
    board.style.scrollSnapType = '';
    const colEl = place.closest('.col');
    const colArrivee = cible || (colEl ? colEl.dataset.col : colDepart);
    place.replaceWith(carte);
    carte.classList.remove('cachee');
    fantome.remove();
    board.querySelectorAll('.vide-c').forEach((v) => { v.hidden = false; });
    if (colArrivee !== colDepart) await deplacer(carte, colArrivee);
    else await ordonner(colEl);
  };

  board.addEventListener('pointerdown', (e) => {
    const c = e.target.closest('.carte');
    if (!c || e.target.closest('button')) return;
    x0 = e.clientX; y0 = e.clientY;
    clearTimeout(minuterie);
    minuterie = setTimeout(() => lancer(c, x0, y0), 350);
  });
  window.addEventListener('pointermove', (e) => {
    if (!prise) { if (Math.hypot(e.clientX - x0, e.clientY - y0) > 8) clearTimeout(minuterie); return; }
    bouger(e.clientX, e.clientY);
  });
  window.addEventListener('pointerup', finir);
  window.addEventListener('pointercancel', () => { if (!prise) clearTimeout(minuterie); });
  // iPhone : une fois la carte prise, le doigt la déplace au lieu de faire défiler la page
  board.addEventListener('touchmove', (e) => { if (prise) e.preventDefault(); }, { passive: false });
  window.addEventListener('touchmove', (e) => { if (prise) { e.preventDefault(); const t = e.touches[0]; bouger(t.clientX, t.clientY); } }, { passive: false });
  window.addEventListener('touchend', () => { if (prise) finir(); });
  board.addEventListener('contextmenu', (e) => e.preventDefault());
  return () => !!prise;
}
