// Point 34 (07/12/2026) : crée la paire de clés des notifications du téléphone (VAPID). À lancer sur ton poste :
//   node scripts/cles-vapid.mjs
// puis copie les deux lignes dans Vercel (Settings › Environment Variables, Production) : QG_VAPID_PUBLIC et QG_VAPID_PRIVE.
// La clé privée ne doit être écrite nulle part ailleurs (ni dans le dépôt, ni dans un mail).
import { nouvellesCles } from '../api/_push.js';
const { publique, prive } = nouvellesCles();
console.log(`QG_VAPID_PUBLIC=${publique}`);
console.log(`QG_VAPID_PRIVE=${prive}`);
