// Mon QG — dictée qui ne coupe pas (ORA1, spec É6 et É9, plan de tests § 4.1).
// Le micro écoute jusqu'à ce que l'on touche « Fini » : une pause ne coupe pas. Quand Safari arrête seul la
// reconnaissance (après quelques secondes de silence), l'écoute est relancée seule et le texte déjà dicté est gardé.
// Une frappe au clavier arrête la dictée et garde le champ tel quel : le texte tapé n'est jamais effacé.
// Module pur : aucune page, aucun document ; le navigateur fournit la reconnaissance (Reco) et le champ, les tests des faux.

const FATALES = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported']);
const RELANCES_VIDES_MAX = 5; // relances de suite sans un mot et sans écoute réelle : on s'arrête (pas de boucle folle)
const ECOUTE_MINIMALE_MS = 1000; // une écoute plus courte, sans un mot, compte comme une relance vide
const ATTENTE_FIN_MS = 1500; // après « Fini », si la reconnaissance ne s'arrête pas, on termine quand même
export const SILENCE_MAX_MS = 2 * 60 * 1000; // 2 min sans un mot : arrêt propre, texte gardé, rien n'est validé

export const joindre = (a, b) => [String(a || '').trim(), String(b || '').trim()].filter(Boolean).join(' ');

// Entrée ne valide pas pendant une dictée (spec É9) ; hors dictée, Entrée (sans Maj) valide comme avant.
export const entreeValide = (e, dicteeEnCours) => e.key === 'Enter' && !e.shiftKey && !e.isComposing && !dicteeEnCours;

/**
 * @param {object} o
 * @param {any} o.Reco constructeur de reconnaissance (SpeechRecognition ou webkitSpeechRecognition)
 * @param {(texte: string) => void} [o.quandTexte] texte complet à afficher (déjà dit + en cours)
 * @param {(ecoute: boolean) => void} [o.quandEcoute] le micro écoute ou non (pour l'affichage)
 * @param {(texte: string, aDicte: boolean) => void} [o.quandFini] « Fini » touché : texte complet ; aDicte = au moins un mot dicté
 * @param {(code: string) => void} [o.quandErreur] la dictée est impossible (micro refusé…) ; « reprise-refusee » = relance refusée
 * @param {() => boolean} [o.continuer] faux = l'écran a été fermé : ne plus relancer
 * @param {string} [o.langue]
 * @param {() => number} [o.maintenant]
 * @param {(f: () => void, ms: number) => any} [o.minuterie]
 */
export function creerDictee({ Reco, quandTexte = () => {}, quandEcoute = () => {}, quandFini = () => {}, quandErreur = () => {},
  continuer = () => true, langue = 'fr-FR', maintenant = () => Date.now(), minuterie = (f, ms) => setTimeout(f, ms) }) {
  let acquis = ''; // texte gardé : ce qui était déjà dans le champ + les écoutes précédentes
  let enCours = ''; // texte de l'écoute en cours (mots définitifs et provisoires)
  let reco = null;
  let actif = false;
  let finiDemande = false;
  let debut = 0;
  let relancesVides = 0;
  let motsCetteEcoute = false;
  let aDicte = false;
  let ecoutes = 0;
  let dernierMot = 0;

  const texte = () => joindre(acquis, enCours);

  function terminer(code) {
    if (!actif) return;
    actif = false;
    acquis = texte();
    enCours = '';
    const r = reco;
    reco = null;
    if (r) { r.onresult = null; r.onend = null; r.onerror = null; try { r.abort?.(); } catch { /* déjà arrêtée */ } }
    quandEcoute(false);
    if (code) quandErreur(code === 'not-allowed' && ecoutes > 1 ? 'reprise-refusee' : code);
    else if (finiDemande) quandFini(acquis, aDicte);
  }

  function surveillerSilence() {
    const repere = dernierMot;
    minuterie(() => { if (actif && dernierMot === repere) { finiDemande = false; terminer(); } }, SILENCE_MAX_MS);
  }

  function ecouter() {
    const r = new Reco();
    reco = r;
    ecoutes++;
    r.lang = langue;
    r.interimResults = true;
    r.continuous = true; // Chrome et Edge : ne coupe pas à la première pause ; Safari coupe quand même, d'où la relance
    debut = maintenant();
    motsCetteEcoute = false;
    r.onresult = (e) => {
      if (reco !== r) return;
      const morceaux = [];
      for (let i = 0; i < e.results.length; i++) morceaux.push(e.results[i][0].transcript);
      const avant = enCours;
      enCours = morceaux.join('');
      if (enCours.trim()) { motsCetteEcoute = true; aDicte = true; relancesVides = 0; }
      if (enCours !== avant) { dernierMot = maintenant(); surveillerSilence(); }
      quandTexte(texte());
    };
    r.onerror = (e) => {
      if (reco !== r) return;
      if (FATALES.has(e?.error)) terminer(e.error);
      // « no-speech », « aborted », « network » : la fin arrive juste après, et l'écoute est relancée
    };
    r.onend = () => {
      if (reco !== r) return;
      acquis = texte(); // 0 mot perdu : même un mot encore provisoire est gardé
      enCours = '';
      reco = null;
      if (finiDemande || !continuer()) { finiDemande = finiDemande && continuer(); terminer(); return; }
      if (!motsCetteEcoute && maintenant() - debut < ECOUTE_MINIMALE_MS) relancesVides++;
      if (relancesVides >= RELANCES_VIDES_MAX) { terminer('relances'); return; }
      try { ecouter(); } catch (err) { terminer(err?.name === 'NotAllowedError' ? 'not-allowed' : 'relance-impossible'); }
    };
    r.start();
  }

  return {
    get enCours() { return actif; },
    get texte() { return texte(); },
    /** Démarre l'écoute ; texteDeDepart = ce qui est déjà écrit dans le champ (gardé). */
    demarrer(texteDeDepart = '') {
      if (actif) return;
      acquis = String(texteDeDepart || '').trim();
      enCours = '';
      finiDemande = false;
      relancesVides = 0;
      aDicte = false;
      ecoutes = 0;
      actif = true;
      dernierMot = maintenant();
      quandEcoute(true);
      surveillerSilence();
      try { ecouter(); } catch { terminer('demarrage-impossible'); }
    },
    /** « Fini » touché : on arrête d'écouter, le texte complet part à quandFini. */
    fini() {
      if (!actif) return;
      finiDemande = true;
      const r = reco;
      if (!r) { terminer(); return; }
      try { r.stop(); } catch { terminer(); return; }
      minuterie(() => { if (actif && reco === r) terminer(); }, ATTENTE_FIN_MS);
    },
    /** Arrêt sans valider (écran fermé, frappe au clavier) : plus aucun résultat n'est écrit. */
    arreter() { finiDemande = false; terminer(); },
  };
}

/**
 * Branche la dictée sur un champ de l'écran (textarea dans un formulaire), un bouton micro et un bouton « Fini ».
 * - une frappe de l'utilisateur (événement input : la dictée écrit le champ sans en produire) arrête la dictée et garde
 *   le champ tel quel ; Entrée valide ensuite normalement ;
 * - pendant la dictée, Entrée ne valide pas ; le bouton du formulaire vaut « Fini » puis valide ;
 * - à « Fini », le champ n'est réécrit que si quelque chose a été dicté (jamais d'effacement d'un texte tapé).
 * @param {object} o
 * @param {any} o.champ  @param {any} o.micro  @param {any} o.boutonFini  @param {any} o.Reco
 * @param {(() => void) | null} [o.quandFini] action à « Fini » (ex. ajouter) ; sinon le bouton du formulaire touché pendant la dictée valide
 * @param {(texte: string) => void} [o.message]
 * @param {() => boolean} [o.continuer]
 * @param {() => number} [o.maintenant]
 * @param {(f: () => void, ms: number) => any} [o.minuterie]
 */
export function brancherChamp({ champ, micro, boutonFini, Reco, quandFini = null, message = () => {}, continuer, maintenant, minuterie }) {
  let envoyerApres = false;
  const dictee = creerDictee({
    Reco, continuer, maintenant, minuterie,
    quandTexte: (t) => { champ.value = t; },
    quandEcoute: (oui) => { micro.classList.toggle('ecoute', oui); boutonFini.hidden = !oui; },
    quandFini: (t, aDicte) => {
      if (aDicte) champ.value = t;
      const envoyer = envoyerApres || quandFini;
      envoyerApres = false;
      if (envoyer && String(champ.value).trim()) { if (quandFini) quandFini(); else champ.form.requestSubmit(); }
    },
    quandErreur: (code) => message(code === 'reprise-refusee' ? 'Touche le micro pour continuer' : 'Dictée indisponible : utilise le micro du clavier'),
  });
  champ.addEventListener('input', () => { if (dictee.enCours) dictee.arreter(); }); // l'utilisateur tape : son texte gagne
  champ.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey) return;
    e.preventDefault();
    if (entreeValide(e, dictee.enCours)) champ.form.requestSubmit();
  });
  champ.form.addEventListener('submit', (e) => {
    if (!dictee.enCours) return;
    e.preventDefault(); e.stopImmediatePropagation();
    envoyerApres = true;
    dictee.fini();
  });
  boutonFini.onclick = () => dictee.fini();
  micro.onclick = () => { if (dictee.enCours) dictee.fini(); else dictee.demarrer(champ.value); };
  return dictee;
}
