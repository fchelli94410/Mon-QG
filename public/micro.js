// Mon QG — dictée qui ne coupe pas (ORA1, spec É6 et É9, plan de tests § 4.1).
// Le micro écoute jusqu'à ce que l'on touche « Fini » : une pause ne coupe pas. Quand Safari arrête seul la
// reconnaissance (après quelques secondes de silence), l'écoute est relancée seule et le texte déjà dicté est gardé.
// Module pur : aucune page, aucun document ; le navigateur fournit la reconnaissance (Reco), les tests un faux.

const FATALES = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported']);
const RELANCES_VIDES_MAX = 5; // relances de suite sans un mot et sans écoute réelle : on s'arrête (pas de boucle folle)
const ECOUTE_MINIMALE_MS = 1000; // une écoute plus courte, sans un mot, compte comme une relance vide
const ATTENTE_FIN_MS = 1500; // après « Fini », si la reconnaissance ne s'arrête pas, on termine quand même

export const joindre = (a, b) => [String(a || '').trim(), String(b || '').trim()].filter(Boolean).join(' ');

// Entrée ne valide pas pendant une dictée (spec É9) ; hors dictée, Entrée (sans Maj) valide comme avant.
export const entreeValide = (e, dicteeEnCours) => e.key === 'Enter' && !e.shiftKey && !e.isComposing && !dicteeEnCours;

/**
 * @param {object} o
 * @param {any} o.Reco constructeur de reconnaissance (SpeechRecognition ou webkitSpeechRecognition)
 * @param {(texte: string) => void} [o.quandTexte] texte complet à afficher (déjà dit + en cours)
 * @param {(ecoute: boolean) => void} [o.quandEcoute] le micro écoute ou non (pour l'affichage)
 * @param {(texte: string) => void} [o.quandFini] « Fini » touché : texte complet
 * @param {(code: string) => void} [o.quandErreur] la dictée est impossible (micro refusé…)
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
    if (code) quandErreur(code);
    else if (finiDemande) quandFini(acquis);
  }

  function ecouter() {
    const r = new Reco();
    reco = r;
    r.lang = langue;
    r.interimResults = true;
    r.continuous = true; // Chrome et Edge : ne coupe pas à la première pause ; Safari coupe quand même, d'où la relance
    debut = maintenant();
    motsCetteEcoute = false;
    r.onresult = (e) => {
      if (reco !== r) return;
      const morceaux = [];
      for (let i = 0; i < e.results.length; i++) morceaux.push(e.results[i][0].transcript);
      enCours = morceaux.join('');
      if (enCours.trim()) { motsCetteEcoute = true; relancesVides = 0; }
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
      try { ecouter(); } catch { terminer('relance-impossible'); }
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
      actif = true;
      quandEcoute(true);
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
    /** Arrêt sans valider (écran fermé). */
    arreter() { finiDemande = false; terminer(); },
  };
}
