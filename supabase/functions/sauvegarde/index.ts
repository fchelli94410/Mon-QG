// Fonction Supabase « sauvegarde » (lot sauvegarde-directe) : déposée SANS le contrôle de jeton de Supabase (verify_jwt = false),
// parce que le jeton est celui de GitHub ; relais.js le contrôle lui-même, en entier. Mode d'emploi : relais.js.
import reglages from './reglages.json' with { type: 'json' };
import { relais } from './relais.js';

Deno.serve(relais({ reglages, env: (nom: string) => Deno.env.get(nom) }));
