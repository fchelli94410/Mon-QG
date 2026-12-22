// Horaires du tri des mails (D7, 22/12/2026) : fonction PRIVÉE. Son déclencheur « schedule/v1beta » (vercel.json) lui retire toute
// adresse publique : seul l'horaire de Vercel la lance, sans secret à garder. Ne jamais lui donner de réécriture.
import { lancerHoraire } from './_tri_route.js';

/** @param {Request} req */
export async function POST(req) {
  const r = await lancerHoraire(req.headers.get('ce-vssschedulename'));
  return Response.json(r.corps, { status: r.code });
}
