import * as db from './stockage.js';
import { NIVEAUX, OBLIGATOIRES, niveau, cleFiche } from './parcours.js';
import { rendu } from './rendu.js';

const $app = document.getElementById('app');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const jour = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const aller = (h) => { location.hash = h; };
const AC = '[À COMPLÉTER]';

// ---------- État d'une mission ----------
const fait = (m, code) => !!m.etapes[code]?.valideeLe;
const niveauEnCours = (m) => OBLIGATOIRES.find((n) => !fait(m, n.code)) || null;
const terminee = (m) => !niveauEnCours(m);
function etatNiveau(m, n) {
  if (fait(m, n.code)) return 'fait';
  if (n.bonus) return 'libre';
  return niveauEnCours(m) === n ? 'actuel' : 'ferme';
}

// Valeur d'une case de la fiche : ce qui a été enregistré, sinon la réponse du client à la question liée.
function valeurCase(m, n, c) {
  const r = m.etapes[n.code].reponses[cleFiche(n.code, c.id)];
  if (r) return r.texte;
  if (c.depuis) {
    const q = m.etapes[n.code].reponses[c.depuis];
    if (q && !q.inconnue) return q.texte;
  }
  return '';
}
const casesRemplies = (m, n) => n.fiche.filter((c) => valeurCase(m, n, c).trim()).length;

function etoiles(m, n) {
  if (!n.fiche.length) return 3;
  const t = casesRemplies(m, n) / n.fiche.length;
  return t === 1 ? 3 : t >= 0.5 ? 2 : 1;
}
const dessinEtoiles = (k) => '<span class="etoiles" aria-label="' + k + ' étoiles sur 3">' + '★'.repeat(k) + '<span class="eteinte">' + '★'.repeat(3 - k) + '</span></span>';

// La fiche finale (gardée comme document de l'étape) : uniquement ce que le client a dit et ce que tu as écrit.
function ficheTexte(m, n) {
  const out = [`# ${n.emoji} ${n.nom} — ${m.client} / ${m.projet}`, ''];
  if (n.code === 'A') {
    out.push('| Niveau | Où on en est |', '|---|---|');
    for (const x of NIVEAUX) out.push(`| ${x.emoji} ${x.nom}${x.bonus ? ' (bonus)' : ''} | ${fait(m, x.code) || x.code === 'A' ? 'Terminé' : 'À faire'} |`);
    return out.join('\n');
  }
  out.push('## Ma fiche', '');
  for (const c of n.fiche) out.push(`### ${c.titre}`, '', valeurCase(m, n, c).trim() || AC, '');
  if (n.verifs.length) {
    out.push('## Vérifications', '');
    n.verifs.forEach((v, i) => out.push(`- ${m.etapes[n.code].coches['v' + i] ? 'Oui' : 'Pas encore'} : ${v}`));
    out.push('');
  }
  out.push('## Ce que le client a dit', '');
  for (const q of n.questions) {
    const r = m.etapes[n.code].reponses[q.id];
    out.push(`- **${q.texte}**`, `  ${!r || r.inconnue || !r.texte ? AC : r.texte}`);
  }
  return out.join('\n');
}

const coach = (texte) => `<div class="coach"><span class="avatar" aria-hidden="true">🧑‍🏫</span><p>${texte}</p></div>`;

function etapesNiveau(n, actif) {
  const morceaux = n.code === 'A' ? ['Le plan'] : ['Questions', 'Ma fiche', 'Bravo'];
  return `<ol class="marches">${morceaux.map((t, i) => `<li class="${i === actif ? 'actif' : i < actif ? 'passe' : ''}"><span>${i + 1}</span>${t}</li>`).join('')}</ol>`;
}

function entete(retour, titre, droite = '') {
  return `<header class="barre">${retour ? `<a href="${retour}" class="retour" aria-label="Retour">‹</a>` : ''}<h1>${titre}</h1>${droite}</header>`;
}

// ---------- Accueil ----------
async function ecranAccueil() {
  const [missions, moi] = await Promise.all([db.listerMissions(), db.utilisateur()]);
  $app.innerHTML = `
    ${entete('', '🚀 Mes missions', '<button class="btn petit" id="sortir">Se déconnecter</button>')}
    <main class="contenu">
      ${coach(missions.length
        ? 'Choisis une mission pour continuer, ou crée-en une nouvelle.'
        : 'Bienvenue ! Une mission, c’est un client et son projet. Je te guide pas à pas, niveau par niveau. Commence par créer ta première mission.')}
      ${db.aUnMotDePasse(moi) ? "" : carteMotDePasse()}
      <button class="btn principal plein gros" id="nouvelle">＋ Nouvelle mission</button>
      <form id="form" class="carte cache" autocomplete="off">
        <label>Nom du client<input name="client" required maxlength="80" placeholder="Par exemple : Boulangerie Martin"></label>
        <label>Nom du projet<input name="projet" required maxlength="120" placeholder="Par exemple : Suivi des commandes"></label>
        <div class="rang"><button type="button" class="btn" id="annuler">Annuler</button><button class="btn principal">Créer</button></div>
      </form>
      <ul class="liste">
        ${missions.map((m) => {
          const n = niveauEnCours(m);
          return `<li><a class="carte lien mission" href="#/m/${m.id}">
            <span class="titre">${esc(m.client)}</span>
            <span class="sous">${esc(m.projet)}</span>
            <span class="mini-chemin">${OBLIGATOIRES.map((x) => `<span class="${fait(m, x.code) ? 'ok' : x === n ? 'ici' : ''}" title="${esc(x.nom)}">${fait(m, x.code) ? '✓' : x.emoji}</span>`).join('')}</span>
            <span class="pastille ${n ? '' : 'ok'}">${n ? `Prochain niveau : ${esc(n.nom)}` : '🏆 Mission terminée'}</span>
          </a></li>`;
        }).join('')}
      </ul>
    </main>`;
  document.getElementById('sortir').onclick = async () => { await db.deconnecter(); aller('#/'); route(); };
  brancherMotDePasse(moi);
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
      aller(`#/m/${m.id}/n/A`);
    } catch (err) {
      btn.disabled = false; btn.textContent = 'Créer';
      form.insertAdjacentHTML('beforeend', '<p class="bandeau err">La mission n’a pas pu être créée. Vérifie ta connexion Internet puis réessaie.</p>');
    }
  };
}

// ---------- Carte de la mission ----------
async function ecranCarte(id) {
  const m = await db.lireMission(id);
  if (!m) return introuvable();
  const n = niveauEnCours(m);
  const bouton = (x) => {
    const e = etatNiveau(m, x);
    const sous = e === 'fait' ? `Terminé ${dessinEtoiles(etoiles(m, x))}` : e === 'actuel' ? 'À toi de jouer !' : e === 'libre' ? 'Facultatif' : '🔒 Termine d’abord le niveau d’avant';
    const corps = `<span class="rond">${e === 'fait' ? '✓' : x.emoji}</span><span class="nom"><b>${esc(x.nom)}</b><small>${sous}</small></span>`;
    return `<li class="${e}">${e === 'ferme' ? `<span class="case-niveau">${corps}</span>` : `<a class="case-niveau" href="#/m/${m.id}/n/${x.code}">${corps}</a>`}</li>`;
  };
  $app.innerHTML = `
    ${entete('#/', esc(m.client))}
    <main class="contenu">
      <p class="sous">${esc(m.projet)}</p>
      ${n ? coach(`Tu en es au niveau <b>${esc(n.emoji)} ${esc(n.nom)}</b>. Clique dessus pour continuer.`) : '<div class="trophee">🏆<b>Mission terminée !</b><span>Tous les niveaux sont faits. Bravo !</span></div>'}
      <ol class="chemin">${OBLIGATOIRES.map(bouton).join('')}</ol>
      <h2 class="intertitre">En plus, si tu veux</h2>
      <ol class="chemin">${NIVEAUX.filter((x) => x.bonus).map(bouton).join('')}</ol>
    </main>`;
}

// ---------- Un niveau ----------
async function ecranNiveau(id, code, qp) {
  const m = await db.lireMission(id);
  if (!m) return introuvable();
  const n = niveau(code);
  if (!n) return aller(`#/m/${id}`);
  const e = etatNiveau(m, n);
  if (e === 'ferme') return aller(`#/m/${id}`);
  const page = qp.get('p');
  if (page === 'bravo') return pageBravo(m, n);
  if (e === 'fait' && page !== 'modifier') return pageFicheTerminee(m, n);
  if (n.code === 'A') return pagePlan(m, n);
  const premiereSansReponse = n.questions.findIndex((q) => !m.etapes[code].reponses[q.id]);
  if (page === 'fiche' || page === 'modifier' || (page !== 'q' && premiereSansReponse === -1)) return pageFiche(m, n);
  const i = page === 'q' ? Math.min(Number(qp.get('i')) || 0, n.questions.length - 1) : premiereSansReponse;
  return pageQuestion(m, n, i);
}

function pagePlan(m, n) {
  $app.innerHTML = `
    ${entete(`#/m/${m.id}`, `${n.emoji} ${n.nom}`)}
    <main class="contenu">
      ${coach(esc(n.pourquoi))}
      <ol class="plan">${OBLIGATOIRES.filter((x) => x.code !== 'A').map((x, i) => `<li><span class="rond">${x.emoji}</span><span><b>Niveau ${i + 1} : ${esc(x.nom)}</b><small>${esc(x.pourquoi)}</small></span></li>`).join('')}</ol>
      <button class="btn principal plein gros" id="go">C’est parti ! 🚀</button>
    </main>`;
  document.getElementById('go').onclick = async (ev) => {
    ev.target.disabled = true;
    await db.enregistrerLivrable(m.id, 'A', ficheTexte(m, n));
    await db.validerEtape(m.id, 'A', 'B');
    aller(`#/m/${m.id}/n/B`);
  };
}

function pageQuestion(m, n, i) {
  const q = n.questions[i];
  const r = m.etapes[n.code].reponses[q.id];
  const total = n.questions.length;
  $app.innerHTML = `
    ${entete(`#/m/${m.id}`, `${n.emoji} ${n.nom}`)}
    <main class="contenu">
      ${etapesNiveau(n, 0)}
      ${i === 0 ? coach(`${esc(n.pourquoi)} Pose ces ${total} questions au client et note ses réponses.`) : ''}
      <div class="progression" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${i + 1}"><span style="width:${((i + 1) / total) * 100}%"></span></div>
      <p class="compteur">Question ${i + 1} sur ${total}</p>
      <form id="fq" class="carte">
        <p class="question">${esc(q.texte)}</p>
        <p class="exemple">💬 Exemple de réponse : ${esc(q.exemple)}</p>
        ${r && r.inconnue ? '<p class="bandeau info">Le client ne savait pas. Tu peux écrire sa réponse s’il l’a maintenant.</p>' : ''}
        <label class="discret">Réponse du client<textarea name="r" rows="4" placeholder="Écris ici ce que le client répond">${esc(r && !r.inconnue ? r.texte : '')}</textarea></label>
        <button class="btn principal plein gros">Suivant →</button>
        <div class="rang">
          <button type="button" class="btn" id="avant">← Précédente</button>
          <button type="button" class="btn" id="inconnu">Le client ne sait pas</button>
        </div>
      </form>
    </main>`;
  const f = document.getElementById('fq');
  const suite = () => aller(i + 1 < total ? `#/m/${m.id}/n/${n.code}?p=q&i=${i + 1}` : `#/m/${m.id}/n/${n.code}?p=fiche`);
  const occupe = (oui) => f.querySelectorAll('button').forEach((b) => { b.disabled = oui; });
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const t = f.r.value.trim();
    if (!t) { f.r.focus(); f.r.placeholder = 'Écris la réponse, ou clique sur « Le client ne sait pas »'; return; }
    occupe(true);
    await db.enregistrerReponse(m.id, n.code, q.id, t);
    suite();
  };
  document.getElementById('inconnu').onclick = async () => {
    occupe(true);
    await db.enregistrerReponse(m.id, n.code, q.id, '', { inconnue: true });
    suite();
  };
  document.getElementById('avant').onclick = () => aller(i ? `#/m/${m.id}/n/${n.code}?p=q&i=${i - 1}` : `#/m/${m.id}`);
}

function pageFiche(m, n) {
  const se = m.etapes[n.code];
  $app.innerHTML = `
    ${entete(`#/m/${m.id}`, `${n.emoji} ${n.nom}`)}
    <main class="contenu">
      ${etapesNiveau(n, 1)}
      ${coach('Bravo pour les questions ! Maintenant, résume ce que tu as appris dans ta fiche. J’ai déjà mis les réponses du client dans les cases quand c’était possible : relis et complète. Ce que tu ne sais pas, laisse vide.')}
      <p class="compteur" id="compte"></p>
      <form id="ff" class="cases">
        ${n.fiche.map((c) => `
          <label class="carte case">
            <b>${esc(c.titre)}</b>
            <small>${esc(c.aide)}</small>
            <textarea name="${c.id}" rows="3" placeholder="Écris ici… (ou laisse vide si tu ne sais pas)">${esc(valeurCase(m, n, c))}</textarea>
          </label>`).join('')}
      </form>
      ${n.verifs.length ? `
        <section class="carte">
          <h2>Avant de finir, as-tu fait ces choses ?</h2>
          <ul class="verifs">${n.verifs.map((v, i) => `
            <li><p>${esc(v)}</p>
              <div class="choix" role="group">
                <button type="button" class="btn ${se.coches['v' + i] === true ? 'choisi' : ''}" data-v="${i}" data-oui="1">👍 Oui</button>
                <button type="button" class="btn ${se.coches['v' + i] === false ? 'choisi' : ''}" data-v="${i}" data-oui="0">Pas encore</button>
              </div></li>`).join('')}</ul>
        </section>` : ''}
      <button class="btn principal plein gros" id="finir">Terminer le niveau 🎉</button>
      <p class="aide" id="aide-finir" hidden>Remplis au moins une case pour terminer le niveau.</p>
      <button class="btn plein" id="revoir">← Revoir les questions</button>
    </main>`;
  const ff = document.getElementById('ff');
  const valeurs = () => Object.fromEntries(n.fiche.map((c) => [cleFiche(n.code, c.id), ff[c.id].value]));
  const maj = () => {
    const k = n.fiche.filter((c) => ff[c.id].value.trim()).length;
    document.getElementById('compte').textContent = `✅ ${k} case${k > 1 ? 's' : ''} remplie${k > 1 ? 's' : ''} sur ${n.fiche.length}`;
    document.getElementById('finir').disabled = k === 0;
    document.getElementById('aide-finir').hidden = k !== 0;
  };
  ff.addEventListener('input', maj);
  maj();
  // Sauvegarde quand on quitte une case, pour ne rien perdre.
  ff.addEventListener('focusout', () => { db.enregistrerReponses(m.id, n.code, valeurs()).catch(() => {}); });
  document.querySelectorAll('[data-v]').forEach((b) => {
    b.onclick = async () => {
      const i = b.dataset.v, oui = b.dataset.oui === '1';
      document.querySelectorAll(`[data-v="${i}"]`).forEach((x) => x.classList.toggle('choisi', x === b));
      await db.cocher(m.id, n.code, 'v' + i, oui);
    };
  });
  document.getElementById('revoir').onclick = () => aller(`#/m/${m.id}/n/${n.code}?p=q&i=0`);
  document.getElementById('finir').onclick = async (ev) => {
    ev.target.disabled = true; ev.target.textContent = 'Enregistrement…';
    const m2 = await db.enregistrerReponses(m.id, n.code, valeurs());
    await db.enregistrerLivrable(m.id, n.code, ficheTexte(m2, n));
    const suivant = OBLIGATOIRES.find((x) => x.code !== n.code && !fait(m2, x.code));
    await db.validerEtape(m.id, n.code, n.bonus ? m.etapeCourante : (suivant ? suivant.code : null));
    aller(`#/m/${m.id}/n/${n.code}?p=bravo`);
  };
}

function pageBravo(m, n) {
  const k = etoiles(m, n);
  const suivant = n.bonus ? null : niveauEnCours(m);
  const vides = n.fiche.length - casesRemplies(m, n);
  $app.innerHTML = `
    ${entete(`#/m/${m.id}`, `${n.emoji} ${n.nom}`)}
    <main class="contenu">
      ${etapesNiveau(n, 2)}
      <div class="bravo" aria-live="polite">
        <div class="confettis" aria-hidden="true">${'🎉✨⭐🎊'.repeat(4).split('').filter((c) => c.trim()).map((c, i) => `<i style="left:${(i * 37) % 100}%;animation-delay:${(i % 6) * 0.15}s">${c}</i>`).join('')}</div>
        <p class="gros-emoji">🎉</p>
        <h2>Bravo !</h2>
        <p>Niveau <b>${esc(n.nom)}</b> terminé.</p>
        ${dessinEtoiles(k)}
        ${vides > 0 ? `<p class="sous">${vides === 1 ? 'Une case est restée vide' : `${vides} cases sont restées vides`} : elles sont notées « à compléter ». Tu pourras les remplir plus tard.</p>` : ''}
      </div>
      ${suivant
        ? `<a class="btn principal plein gros" href="#/m/${m.id}/n/${suivant.code}">Niveau suivant : ${esc(suivant.emoji)} ${esc(suivant.nom)} →</a>`
        : n.bonus ? '' : '<div class="trophee">🏆<b>Mission terminée !</b><span>Tu as fini tous les niveaux.</span></div>'}
      <a class="btn plein" href="#/m/${m.id}/n/${n.code}">Voir ma fiche</a>
      <a class="btn plein" href="#/m/${m.id}">Retour à la carte</a>
    </main>`;
}

function pageFicheTerminee(m, n) {
  const texte = m.etapes[n.code].livrable || ficheTexte(m, n);
  $app.innerHTML = `
    ${entete(`#/m/${m.id}`, `${n.emoji} ${n.nom}`)}
    <main class="contenu">
      <p class="bandeau ok">✓ Niveau terminé le ${jour(m.etapes[n.code].valideeLe)} ${dessinEtoiles(etoiles(m, n))}</p>
      <section class="carte"><div class="doc">${rendu(texte)}</div></section>
      <button class="btn principal plein" id="copier">📋 Copier la fiche</button>
      ${n.code !== 'A' ? '<button class="btn plein" id="modifier">✏️ Modifier ce niveau</button>' : ''}
      <a class="btn plein" href="#/m/${m.id}">Retour à la carte</a>
    </main>`;
  document.getElementById('copier').onclick = async (ev) => {
    const propre = texte.replace(/\*\*/g, '').replace(/^#+\s*/gm, '').replace(/\[À COMPLÉTER\]/g, 'à compléter');
    try { await navigator.clipboard.writeText(propre); ev.target.textContent = '✓ Fiche copiée'; } catch { ev.target.textContent = 'Copie impossible sur cet appareil'; }
  };
  const mod = document.getElementById('modifier');
  if (mod) mod.onclick = async () => {
    await db.rouvrirEtape(m.id, n.code, n.bonus ? m.etapeCourante : n.code);
    aller(`#/m/${m.id}/n/${n.code}?p=modifier`);
  };
}

function introuvable() {
  $app.innerHTML = '<main class="contenu"><p class="vide">Mission introuvable.</p><a class="btn" href="#/">Retour</a></main>';
}

// ---------- Connexion ----------
// Messages de la base traduits en mots simples.
function messageConnexion(err) {
  const m = String((err && err.message) || '');
  if (/invalid login credentials/i.test(m)) return 'Adresse ou mot de passe incorrect. Si tu n’as pas encore de mot de passe, utilise « Recevoir un lien par mail ».';
  if (/email not confirmed/i.test(m)) return 'Cette adresse n’est pas encore confirmée : utilise d’abord « Recevoir un lien par mail ».';
  if (/after \d+ seconds/i.test(m)) return 'Un mail vient déjà de partir. Attends une minute avant d’en demander un autre.';
  if (/rate limit|too many/i.test(m)) return 'Trop de mails envoyés : le service gratuit n’en envoie que quelques-uns par heure. Utilise le dernier mail reçu, ou connecte-toi avec ton mot de passe si tu en as un. Sinon, réessaie dans une heure.';
  if (/password.*(at least|short|6)/i.test(m)) return 'Le mot de passe est trop court : au moins 8 caractères.';
  if (/invalid.*email|email.*invalid/i.test(m)) return 'Cette adresse mail n’est pas valable. Vérifie-la.';
  if (/fetch|network/i.test(m)) return 'Pas de connexion Internet. Vérifie ta connexion puis réessaie.';
  return 'Ça n’a pas marché. Réessaie dans quelques minutes.';
}

function ecranConnexion(lienPerime = false) {
  $app.innerHTML = `
    ${entete('', '🚀 Product Builder')}
    <main class="contenu">
      ${coach('Bonjour ! Connecte-toi pour retrouver tes missions.')}
      ${lienPerime ? '<p class="bandeau err">Ce lien ne marche plus : il a déjà servi ou il est trop ancien.</p>' : ''}
      <form id="fp" class="carte" autocomplete="on">
        <p class="question">Avec mon mot de passe</p>
        <label>Ton adresse mail<input name="email" type="email" required autocomplete="email" inputmode="email" placeholder="toi@exemple.fr"></label>
        <label>Ton mot de passe<input name="mdp" type="password" required autocomplete="current-password" minlength="6"></label>
        <button class="btn principal plein gros">Se connecter</button>
      </form>
      <form id="fl" class="carte" autocomplete="on">
        <p class="question">Pas encore de mot de passe, ou oublié ?</p>
        <p class="sous">Tu reçois un mail (en anglais) avec un lien « Log In ». Clique dessus : tu es connecté. Ensuite, l’appli te propose de choisir un mot de passe.</p>
        <label>Ton adresse mail<input name="email" type="email" required autocomplete="email" inputmode="email" placeholder="toi@exemple.fr"></label>
        <button class="btn plein">Recevoir un lien par mail</button>
      </form>
    </main>`;
  const erreur = (f, err) => {
    f.querySelectorAll('.bandeau.err').forEach((el) => el.remove());
    f.insertAdjacentHTML('beforeend', `<p class="bandeau err">${esc(messageConnexion(err))}</p>`);
  };
  const fp = document.getElementById('fp');
  fp.onsubmit = async (ev) => {
    ev.preventDefault();
    const btn = fp.querySelector('button');
    btn.disabled = true; btn.textContent = 'Connexion…';
    try {
      await db.connexionMotDePasse(fp.email.value, fp.mdp.value);
      // la base prévient l'appli, qui affiche les missions
    } catch (err) {
      btn.disabled = false; btn.textContent = 'Se connecter';
      erreur(fp, err);
    }
  };
  const fl = document.getElementById('fl');
  fl.onsubmit = async (ev) => {
    ev.preventDefault();
    const btn = fl.querySelector('button');
    const email = fl.email.value.trim();
    btn.disabled = true; btn.textContent = 'Envoi…';
    try {
      await db.envoyerLien(email);
      fl.innerHTML = `
        <p class="bandeau ok">Mail envoyé à ${esc(email)}.</p>
        <p class="sous">Ouvre-le et clique sur le lien « Log In » (la toute première fois : « Confirm email address »). Il vient de « Supabase Auth ». Pas reçu ? Regarde dans les courriers indésirables.</p>
        <p class="sous">Attention : ne redemande pas de mail tout de suite, le service gratuit n’en envoie que quelques-uns par heure.</p>`;
    } catch (err) {
      btn.disabled = false; btn.textContent = 'Recevoir un lien par mail';
      erreur(fl, err);
    }
  };
}

// Carte « Choisis un mot de passe » sur l'accueil, tant qu'il n'y en a pas.
function carteMotDePasse() {
  return `
    <form id="fm" class="carte" autocomplete="on">
      <p class="question">🔑 Choisis un mot de passe</p>
      <p class="sous">La prochaine fois, tu te connecteras tout de suite, sans attendre de mail.</p>
      <input type="email" name="username" autocomplete="username" hidden>
      <label>Nouveau mot de passe (8 caractères ou plus)<input name="mdp" type="password" required minlength="8" autocomplete="new-password"></label>
      <button class="btn principal plein">Enregistrer mon mot de passe</button>
    </form>`;
}
function brancherMotDePasse(u) {
  const fm = document.getElementById('fm');
  if (!fm) return;
  fm.username.value = u.email || '';
  fm.onsubmit = async (ev) => {
    ev.preventDefault();
    const btn = fm.querySelector('button');
    btn.disabled = true; btn.textContent = 'Enregistrement…';
    try {
      await db.choisirMotDePasse(fm.mdp.value);
      fm.innerHTML = '<p class="bandeau ok">🔑 Mot de passe enregistré. La prochaine fois, connecte-toi avec ton adresse et ce mot de passe.</p>';
    } catch (err) {
      btn.disabled = false; btn.textContent = 'Enregistrer mon mot de passe';
      fm.querySelectorAll('.bandeau.err').forEach((el) => el.remove());
      fm.insertAdjacentHTML('beforeend', `<p class="bandeau err">${esc(messageConnexion(err))}</p>`);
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
    if (p[0] === 'm' && (p[2] === 'n' || p[2] === 'e')) await ecranNiveau(p[1], p[3], qp);
    else if (p[0] === 'm') await ecranCarte(p[1]);
    else await ecranAccueil();
  } catch (err) {
    $app.innerHTML = `<main class="contenu"><p class="bandeau err">Quelque chose n’a pas marché. Vérifie ta connexion Internet, puis réessaie.</p><a class="btn" href="#/">Retour à l’accueil</a></main>`;
    console.error(err);
  }
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);
db.surChangementConnexion((u) => {
  if (u && /access_token=/.test(location.hash)) history.replaceState(null, '', location.pathname + '#/');
  route();
});
