// D200 (15/12/2026) : code de connexion envoyé PAR MAIL (Abritel : « Votre code de sécurité est NNNNNN », de
// abritel@eg.abritel.fr, vu dans la boîte Outlook le 14/12 à 23 h 44) lu par le robot du PC dans Outlook du PC lui-même
// (même lecture qu'Outlook dans pc/pj-outlook.ps1, objet COM Outlook.Application), sans aucun geste de Franck.
// Le robot lit SEULEMENT : les mails de l'expéditeur attendu (motif « de »), arrivés après sa propre demande de code.
// Le code n'est jamais écrit dans un journal, un bilan ou un fichier ; rien ne quitte le PC ; rien n'est déplacé dans Outlook.
import { execFile } from 'node:child_process';
import { codeDans } from './sms-pc.mjs';

// Parmi des mails { de, recu (ms), sujet, corps }, le code le plus récent de l'expéditeur attendu, reçu après « depuis ».
// Le code se cherche dans le sujet puis le corps, près du mot « code » (codeDans de pc/sms-pc.mjs, on ne devine pas).
export function codeDansMails(mails, motifDe, depuis) {
  const bons = (mails || []).filter((m) => motifDe.test(m.de || '') && m.recu >= depuis).sort((a, b) => b.recu - a.recu);
  for (const m of bons) {
    const c = codeDans(`${m.de}\n${m.sujet || ''}\n${m.corps || ''}`, /./);
    if (c) return c;
  }
  return null;
}

// Script PowerShell : 40 derniers mails de la boîte de réception de chaque compte Outlook, en JSON (corps coupé à 1500 signes).
export const PS = `$ErrorActionPreference='SilentlyContinue'
try { $ol = [Runtime.InteropServices.Marshal]::GetActiveObject('Outlook.Application') } catch { $ol = New-Object -ComObject Outlook.Application }
$ns = [System.__ComObject].InvokeMember('GetNamespace', [Reflection.BindingFlags]::InvokeMethod, $null, $ol, @('MAPI')) # D484 : jamais l'appel direct (assembly d'Office)
if (-not $ns) { exit 1 }; $r = @()
foreach ($st in $ns.Stores) { $in = $null; try { $in = $st.GetDefaultFolder(6) } catch {}; if (-not $in) { continue }
  $it = $in.Items; $it.Sort('[ReceivedTime]', $true); $i = 0
  foreach ($m in $it) { if ($i -ge 40) { break }; $i++; if ($m.Class -ne 43) { continue }
    $de = [string]$m.SenderEmailAddress; $b = [string]$m.Body; if ($b.Length -gt 1500) { $b = $b.Substring(0,1500) }
    $r += [pscustomobject]@{ de = $de; recu = [int64](($m.ReceivedTime.ToUniversalTime() - [datetime]'1970-01-01').TotalMilliseconds); sujet = [string]$m.Subject; corps = $b } } }
[Console]::OutputEncoding = [Text.Encoding]::UTF8; ConvertTo-Json -InputObject @($r) -Compress`;

let muetDit = false; // D484 : Outlook muet dit une fois, jamais pris pour « code pas reçu »
export function lireMailsOutlook() {
  if (process.platform !== 'win32') return Promise.resolve([]);
  return new Promise((ok) => execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', PS], { timeout: 60000, maxBuffer: 8e6 }, (err, out) => {
    if (err) { if (!muetDit) console.log('Outlook ne répond pas : code envoyé par mail pas lu'); muetDit = true; return ok([]); }
    try { ok(JSON.parse(String(out).trim() || '[]')); } catch { ok([]); }
  }));
}

// Attend le mail du code (toutes les 10 s, au plus « attente » ms). Renvoie le code ou null.
export async function attendreCodeMail(motifDe, { depuis, attente = 120000, lire = lireMailsOutlook, pause = 10000 } = {}) {
  const fin = Date.now() + attente;
  do {
    const c = codeDansMails(await lire(), motifDe, depuis - 60000); // 1 min de marge (horloge du serveur de mail)
    if (c) return c;
    if (Date.now() + pause > fin) break;
    await new Promise((r) => setTimeout(r, pause));
  } while (Date.now() < fin);
  return null;
}
