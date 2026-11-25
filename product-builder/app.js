import { ETAPES, COCHE_COMMUNE, AIDE_COMMUNE, etape } from './etapes.js';
import * as db from './stockage.js';
import { brouillon, reponseDe, aCompleter, documentVide } from './livrables.js';
import { rendu } from './rendu.js';

const $app = document.getElementById('app');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const date = (iso) => new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const coches = (e) => [...e.coches, COCHE_COMMUNE];
const aidesDe = (e) => [...(e.aides || []), AIDE_COMMUNE];
const aller = (h) => { location.hash = h; };

function nbRepondues(m, e) {
  return e.questions.filter((q) => m.etapes[e.code].reponses[q.id]).length;
}

// La mission est terminée quand les étapes obligatoires (A à F) sont validées.
const terminee = (m) => ETAPES.filter((e) => !e.facultative).every((e) => m.etapes[e.code].valideeLe);

function resumeEtape(m) {
  if (terminee(m)) return 'Mission terminée';
  const e = etape(m.etapeCourante) || ETAPES.find((x) => !x.facultative && !m.etapes[x.code].valideeLe);
  const n = e.questions.length;
  const suite = n ? ` · ${nbRepondues(m, e)}/${n} questions` : '';
  return `${e.code}. ${e.titre}${suite}`;
}

function etatEtape(m, code) {
  if (m.etapes[code].valideeLe) return 'valide';
  if (etape(code).facultative) return 'option';
  if (m.etapeCourante === code) return 'cours';
  return 'avenir';
}

const LIBELLES = { valide: 'Validée', cours: 'En cours', avenir: 'À venir', option: 'Facultative' };

function ligneEtape(m, e) {
  const etat = etatEtape(m, e.code);
  const corps = `<span class="code">${e.code}</span><span class="nom">${esc(e.titre)}</span><span class="etat ${etat}">${LIBELLES[etat]}</span>`;
  return `<li>${etat === 'avenir' ? `<span class="carte ligne grise">${corps}</span>` : `<a class="carte ligne lien" href="#/m/${m.id}/e/${e.code}">${corps}</a>`}</li>`;
}

// ---------- Accueil ----------
async function ecranAccueil() {
  const missions = await db.listerMissions();
  $app.innerHTML = `
    <header class="barre"><h1>Missions clients</h1><button class="btn petit" id="sortir">Se déconnecter</button></header>
    <main class="contenu">
      <button class="btn principal plein" id="nouvelle">+ Nouvelle mission</button>
      <form id="form" class="carte cache" autocomplete="off">
        <label>Client<input name="client" required maxlength="80" placeholder="Nom du client"></label>
        <label>Projet<input name="projet" required maxlength="120" placeholder="Nom du projet"></label>
        <div class="rang"><button type="button" class="btn" id="annuler">Annuler</button><button class="btn principal">Créer</button></div>
      </form>
      ${missions.length ? '' : '<p class="vide">Aucune mission pour l’instant.</p>'}
      <ul class="liste">
        ${missions.map((m) => `
          <li><a class="carte lien" href="#/m/${m.id}">
            <span class="titre">${esc(m.client)}</span>
            <span class="sous">${esc(m.projet)}</span>
            <span class="pastille ${terminee(m) ? 'ok' : ''}">${esc(resumeEtape(m))}</span>
            <span class="points">${ETAPES.filter((e) => !e.facultative).map((e) =>`<i class="${etatEtape(m, e.code)}" title="${e.code}"></i>`).join('')}</span>
          </a></li>`).join('')}
      </ul>
    </main>`;
  document.getElementById('sortir').onclick = async () => { await db.deconnecter(); aller('#/'); route(); };
  const form = document.getElementById('form');
  document.getElementById('nouvelle').onclick = () => { form.classList.remove('cache'); form.client.focus(); };
  document.getElementById('annuler').onclick = () => form.classList.add('cache');
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const btn = form.querySelector('button.principal');
    if (btn.disabled) return; // évite une mission en double sur un double clic
    btn.disabled = true; btn.textContent = 'Création…';
    try {
      const m = await db.creerMission({ client: form.client.value, projet: form.projet.value });
      aller(`#/m/${m.id}/e/${m.etapeCourante}`);
    } catch (err) {
      btn.disabled = false; btn.textContent = 'Créer';
      form.insertAdjacentHTML('beforeend', '<p class="bandeau err">La mission n’a pas pu être créée. Vérifie ta connexion Internet puis réessaie.</p>');
    }
  };
}

// ---------- Mission ----------
async function ecranMission(id) {
  const m = await db.lireMission(id);
  if (!m) return introuvable();
  $app.innerHTML = `
    <header class="barre"><a href="#/" class="retour" aria-label="Retour">‹</a><h1>${esc(m.client)}</h1></header>
    <main class="contenu">
      <p class="sous">${esc(m.projet)}</p>
      ${!terminee(m)
        ? `<a class="btn principal plein" href="#/m/${m.id}/e/${m.etapeCourante}">Continuer : ${esc(resumeEtape(m))}</a>`
        : '<p class="bandeau ok">Mission terminée : les étapes A à F sont validées.</p>'}
      <p class="aide gauche">Chaque étape suit le même chemin : poser les questions au client, préparer le document, cocher les points à vérifier, puis valider.</p>
      <ol class="etapes">${ETAPES.filter((e) => !e.facultative).map((e) => ligneEtape(m, e)).join('')}</ol>
      <h2 class="intertitre">En plus, si besoin</h2>
      <ol class="etapes">${ETAPES.filter((e) => e.facultative).map((e) => ligneEtape(m, e)).join('')}</ol>
      <details class="journal">
        <summary>Journal (${m.journal.length})</summary>
        <ul>${m.journal.map((j) => `<li><time>${date(j.quand)}</time> ${esc(j.quoi)}</li>`).join('')}</ul>
      </details>
    </main>`;
}

// ---------- Étape ----------
async function ecranEtape(id, code, questionDemandee) {
  const m = await db.lireMission(id);
  if (!m) return introuvable();
  const e = etape(code);
  if (!e || etatEtape(m, code) === 'avenir') return aller(`#/m/${id}`);
  const se = m.etapes[code];
  const validee = !!se.valideeLe;

  const aRepondre = e.questions.filter((q) => !se.reponses[q.id]);
  const q = questionDemandee ? e.questions.find((x) => x.id === questionDemandee) : (!validee && aRepondre[0]);

  let corps;
  if (q) corps = blocQuestion(m, e, q);
  else corps = blocLivrable(m, e, validee);

  $app.innerHTML = `
    <header class="barre"><a href="#/m/${id}" class="retour" aria-label="Retour">‹</a><h1>${e.code}. ${esc(e.titre)}</h1></header>
    <main class="contenu">
      <p class="sous">${esc(m.client)} · ${esc(m.projet)}</p>
      <p class="but">${esc(e.but)}</p>
      ${validee ? `<p class="bandeau ok">Validée le ${date(se.valideeLe)}</p>` : ''}
      ${corps}
    </main>`;
  brancherEtape(m, e, q, validee);
}

function blocQuestion(m, e, q) {
  const se = m.etapes[e.code];
  const deja = se.reponses[q.id];
  const reprise = !deja && (q.reprend || []).map((rid) => [rid, reponseDe(m, rid)]).find(([, r]) => r && r.texte);
  const valeur = deja ? deja.texte : reprise ? reprise[1].texte : '';
  const rang = e.questions.indexOf(q) + 1;
  return `
    <p class="compteur">Question ${rang} / ${e.questions.length}</p>
    <form id="fq" class="carte">
      <p class="question">${esc(q.texte)}</p>
      ${reprise ? `<p class="bandeau info">Déjà répondu en ${reprise[0]} : réponse reprise. Complétez si besoin.</p>` : ''}
      ${deja && deja.inconnue ? '<p class="bandeau info">Marquée [À COMPLÉTER]</p>' : ''}
      <textarea name="r" rows="5" placeholder="Réponse du client">${esc(valeur)}</textarea>
      <div class="rang">
        <button type="button" class="btn" id="inconnu">Je ne sais pas</button>
        <button class="btn principal">Valider la réponse</button>
      </div>
    </form>
    ${listeReponses(m, e, q.id)}`;
}

function listeReponses(m, e, active) {
  const se = m.etapes[e.code];
  const faites = e.questions.filter((x) => se.reponses[x.id]);
  if (!faites.length) return '';
  return `
    <details class="journal">
      <summary>Réponses (${faites.length}/${e.questions.length})</summary>
      <ul>${faites.map((x) => {
        const r = se.reponses[x.id];
        return `<li><a href="#/m/${m.id}/e/${e.code}?q=${x.id}"><b>${esc(x.texte)}</b><br>${r.inconnue || !r.texte ? '[À COMPLÉTER]' : esc(r.texte)}</a></li>`;
      }).join('')}</ul>
    </details>`;
}

function blocLivrable(m, e, validee) {
  const se = m.etapes[e.code];
  const liste = coches(e);
  const motif = motifBlocage(e, se);
  const manques = aCompleter(se.livrable);
  return `
    ${listeReponses(m, e, null)}
    <section class="carte">
      <h2>Document à rendre</h2>
      <p class="sous">${e.livrables.map(esc).join(' · ')}</p>
      ${se.livrable
        ? `${manques ? `<p class="bandeau info">${manques === 1 ? 'Il reste 1 partie' : `Il reste ${manques} parties`} à compléter (en jaune).</p>` : ''}
           <div class="doc" id="vue">${rendu(se.livrable)}</div>
           ${validee ? '' : `
           <textarea id="liv" rows="16" class="cache" aria-label="Texte du document">${esc(se.livrable)}</textarea>
           <p class="aide cache" id="aide-liv">Remplace « [À COMPLÉTER] » par l’information. Un # marque un titre, un - une ligne de liste.</p>
           <div class="rang" id="actions-vue"><button class="btn" id="regen">Refaire le brouillon</button><button class="btn principal" id="modifier">Modifier le texte</button></div>
           <div class="rang cache" id="actions-edition"><button class="btn" id="annuler-liv">Annuler</button><button class="btn principal" id="save">Enregistrer</button></div>`}`
        : `<p class="aide">Le brouillon reprend les réponses du client. Ce qui manque est marqué « à compléter ».</p>
           <button class="btn principal plein" id="produire">Préparer le brouillon</button>`}
    </section>
    <section class="carte">
      <h2>Vérifie le document avant de valider</h2>
      <p class="sous">Relis le document ci-dessus. Sous chaque ligne, en gris : ce qu’il faut trouver dans le document. Si c’est là, coche.</p>
      <ul class="coches">
        ${liste.map((t, i) => `<li><label><input type="checkbox" data-i="${i}" ${se.coches[i] ? 'checked' : ''} ${validee ? 'disabled' : ''}><span>${esc(t)}<small class="comment">${esc(aidesDe(e)[i] || "")}</small></span></label></li>`).join('')}
      </ul>
      ${validee
        ? '<button class="btn plein" id="rouvrir">Rouvrir l’étape</button>'
        : `<button class="btn principal plein" id="valider" ${motif ? 'disabled' : ''}>Valider l’étape</button>
           <p class="aide" id="aide-valider" ${motif ? '' : 'hidden'}>${esc(motif)}</p>`}
    </section>`;
}

// Ce qui empêche encore de valider l'étape (texte vide = rien, on peut valider).
function motifBlocage(e, se) {
  if (!se.livrable) return 'Pour valider : prépare le document, relis-le, puis coche chaque ligne.';
  if (documentVide(e.code, se.livrable)) return 'Le document est encore vide : clique sur « Modifier le texte » et remplis au moins une partie avant de valider.';
  if (!coches(e).every((_, i) => se.coches[i])) return 'Pour valider : relis le document et coche chaque ligne qu’il contient.';
  return '';
}

function brancherEtape(m, e, q, validee) {
  const id = m.id, code = e.code;
  const recharger = () => route();
  const fq = document.getElementById('fq');
  if (fq) {
    const suivant = () => aller(`#/m/${id}/e/${code}`);
    fq.onsubmit = async (ev) => {
      ev.preventDefault();
      const t = fq.r.value.trim();
      if (!t) { fq.r.focus(); return; }
      await db.enregistrerReponse(id, code, q.id, t);
      location.hash.includes('?q=') ? suivant() : recharger();
    };
    document.getElementById('inconnu').onclick = async () => {
      await db.enregistrerReponse(id, code, q.id, '', { inconnue: true });
      location.hash.includes('?q=') ? suivant() : recharger();
    };
    return;
  }
  const produire = async () => { await db.enregistrerLivrable(id, code, brouillon(m, code)); recharger(); };
  const on = (sel, fn) => { const el = document.getElementById(sel); if (el) el.onclick = fn; };
  on('produire', produire);
  on('regen', () => { if (confirm('Refaire le brouillon ? Ce que tu as écrit dans le document sera remplacé.')) produire(); });
  const edition = (oui) => {
    for (const [sel, montrer] of [['vue', !oui], ['actions-vue', !oui], ['liv', oui], ['aide-liv', oui], ['actions-edition', oui]]) {
      document.getElementById(sel)?.classList.toggle('cache', !montrer);
    }
    if (oui) document.getElementById('liv').focus();
  };
  on('modifier', () => edition(true));
  on('annuler-liv', () => { document.getElementById('liv').value = m.etapes[code].livrable; edition(false); });
  on('save', async () => { await db.enregistrerLivrable(id, code, document.getElementById('liv').value); recharger(); });
  on('valider', async () => {
    const reste = aCompleter(m.etapes[code].livrable);
    const avertir = reste ? `Il reste ${reste === 1 ? '1 partie' : `${reste} parties`} « à compléter » dans le document. ` : '';
    if (!confirm(`${avertir}Valider l’étape ${code} ? Elle sera close (tu pourras la rouvrir).`)) return;
    if (e.facultative) {
      await db.validerEtape(id, code, m.etapeCourante);
      return aller(`#/m/${id}`);
    }
    // Étape suivante : la prochaine étape obligatoire pas encore validée.
    const s = ETAPES.find((x) => !x.facultative && x.code !== code && !m.etapes[x.code].valideeLe);
    await db.validerEtape(id, code, s && s.code);
    aller(s ? `#/m/${id}/e/${s.code}` : `#/m/${id}`);
  });
  on('rouvrir', async () => {
    const texte = e.facultative ? `Rouvrir l’étape ${code} pour la modifier ?` : `Rouvrir l’étape ${code} ? Elle redevient l’étape en cours.`;
    if (!confirm(texte)) return;
    await db.rouvrirEtape(id, code, e.facultative ? m.etapeCourante : code); recharger();
  });
  document.querySelectorAll('.coches input').forEach((cb) => {
    cb.onchange = async () => {
      const maj = await db.cocher(id, code, Number(cb.dataset.i), cb.checked);
      const motif = motifBlocage(e, maj.etapes[code]);
      const btn = document.getElementById('valider');
      if (btn) btn.disabled = !!motif;
      const aide = document.getElementById('aide-valider');
      if (aide) { aide.textContent = motif; aide.hidden = !motif; }
    };
  });
}

function introuvable() {
  $app.innerHTML = '<main class="contenu"><p class="vide">Mission introuvable.</p><a class="btn" href="#/">Retour</a></main>';
}

// ---------- Connexion ----------
// Messages de la base traduits en mots simples.
function messageConnexion(err) {
  const m = String((err && err.message) || '');
  if (/after \d+ seconds/i.test(m)) return 'Un mail vient déjà de partir. Attends une minute avant d’en demander un autre.';
  if (/rate limit|too many/i.test(m)) return 'Trop de mails de connexion envoyés ces derniers temps. Utilise le dernier mail reçu, ou réessaie dans une heure.';
  if (/invalid.*email|email.*invalid/i.test(m)) return 'Cette adresse mail n’est pas valable. Vérifie-la.';
  if (/fetch|network/i.test(m)) return 'Pas de connexion Internet. Vérifie ta connexion puis réessaie.';
  return 'Le mail n’a pas pu partir. Réessaie dans quelques minutes.';
}

function ecranConnexion(lienPerime = false) {
  $app.innerHTML = `
    <header class="barre"><h1>Product Builder</h1></header>
    <main class="contenu">
      <form id="fc" class="carte" autocomplete="on">
        <p class="question">Se connecter</p>
        ${lienPerime ? '<p class="bandeau err">Ce lien ne marche plus : il a déjà servi ou il est trop ancien. Demande un nouveau lien ci-dessous.</p>' : ''}
        <label>Ton adresse mail<input name="email" type="email" required autocomplete="email" inputmode="email" placeholder="toi@exemple.fr"></label>
        <button class="btn principal plein">Recevoir le lien de connexion</button>
        <p class="aide">Pas de mot de passe : tu reçois un mail en anglais. Clique sur le lien « Log In » (la toute première fois : « Confirm email address »). L’appli s’ouvre et tu es connecté.</p>
      </form>
    </main>`;
  const f = document.getElementById('fc');
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const btn = f.querySelector('button');
    const email = f.email.value.trim();
    btn.disabled = true; btn.textContent = 'Envoi…';
    f.querySelectorAll('.bandeau.err').forEach((el) => el.remove());
    try {
      await db.envoyerLien(email);
      f.innerHTML = `
        <p class="bandeau ok">Mail envoyé à ${esc(email)}.</p>
        <p class="aide">Ouvre-le et clique sur le lien « Log In » (la toute première fois : « Confirm email address »). Il vient de « Supabase Auth », en anglais.</p>
        <p class="aide">Pas reçu ? Regarde dans les courriers indésirables.</p>
        <button type="button" class="btn plein" id="autre">Renvoyer ou changer d’adresse</button>`;
      document.getElementById('autre').onclick = () => ecranConnexion();
    } catch (err) {
      btn.disabled = false; btn.textContent = 'Recevoir le lien de connexion';
      f.insertAdjacentHTML('beforeend', `<p class="bandeau err">${esc(messageConnexion(err))}</p>`);
    }
  };
}

async function route() {
  if (/error_description=|error_code=/.test(location.hash)) {
    history.replaceState(null, '', location.pathname + '#/');
    if (!(await db.utilisateur())) return ecranConnexion(true);
  }
  if (/access_token=/.test(location.hash)) {
    $app.innerHTML = '<main class="contenu"><p class="vide">Connexion…</p></main>';
    return; // la base finit la connexion puis relance route()
  }
  if (!(await db.utilisateur())) return ecranConnexion();
  const [chemin, requete] = location.hash.replace(/^#/, '').split('?');
  const p = chemin.split('/').filter(Boolean);
  const qp = new URLSearchParams(requete || '');
  try {
    if (p[0] === 'm' && p[2] === 'e') await ecranEtape(p[1], p[3], qp.get('q'));
    else if (p[0] === 'm') await ecranMission(p[1]);
    else await ecranAccueil();
  } catch (err) {
    $app.innerHTML = `<main class="contenu"><p class="bandeau err">Erreur : ${esc(err.message)}</p><a class="btn" href="#/">Accueil</a></main>`;
  }
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);
db.surChangementConnexion((u) => {
  if (u && /access_token=/.test(location.hash)) history.replaceState(null, '', location.pathname + '#/');
  route();
});
