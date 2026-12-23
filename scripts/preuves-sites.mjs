// Preuves des sites pour le tableau Excel (scripts/tableau-sites-excel.py) : les MÊMES fonctions que l'écran
// (api/_sites.js listeDeDepart, api/_sites_preuves.js casesSures, controlerMail, masquerLibelle, api/_verite.js) ;
// aucune copie des règles en Python (3e relecture du 07/12 : la copie divergeait).
// Entrée (stdin, JSON) : { "payeurs": { "<n°>": "texte du payeur à afficher" } }.
// Sortie (stdout, JSON) : { "sites": { "<n°>": { "valeurs": {...}, "surete": {...}, "mail": "..." | null, "boite": bool, "mailVide": "...", "description": "..." | null } },
//   "payeurs": { "<n°>": "texte masqué" } }. Aucun mot de passe : la liste n'en contient pas.
import { listeDeDepart } from '../api/_sites.js';
import { departLu } from '../api/_sites_depart.js';
import { casesSures, masquerLibelle, boiteLue, CASES_COMPTEES } from '../api/_sites_preuves.js';

const depart = departLu(); // réglages privés posés ; sans eux, arrêt avec le message, rien n'est écrit
const nfc = (t) => String(t || '').normalize('NFC').trim();

let brut = '';
for await (const morceau of process.stdin) brut += morceau;
const entree = brut.trim() ? JSON.parse(brut) : {};

const { liste } = listeDeDepart(depart);
const parNom = new Map(liste.map((s) => [nfc(s.site), s]));
const sites = {};
for (const x of depart.sites || []) {
  const s = parNom.get(nfc(x.fiche && x.fiche.site));
  if (!s) throw new Error(`site n° ${x.n} absent de la liste de départ (fiche refusée)`);
  sites[x.n] = {
    valeurs: Object.fromEntries(CASES_COMPTEES.filter((k) => k !== 'mail').map((k) => [k, k === 'paiement' ? masquerLibelle(s[k] || '') : String(s[k] || '')])),
    surete: casesSures(s, null),
    mail: s.mail ? s.mail.valeur : null,
    boite: s.mail ? boiteLue(s.mail.valeur).lue === true : false,
    mailVide: s.mail ? null : String(s.mail_vide || 'aucun mail trouvé'),
    description: x.description || null
  };
}
const payeurs = Object.fromEntries(Object.entries(entree.payeurs || {}).map(([n, t]) => [n, masquerLibelle(t)]));
process.stdout.write(JSON.stringify({ sites, payeurs }));
