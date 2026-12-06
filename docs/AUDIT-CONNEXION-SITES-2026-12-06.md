# Connexion automatique aux sites : meilleures méthodes (06/12/2026)

Besoin de Franck (DC20) : le robot va lui-même chercher les papiers sur tous les sites. Franck n'intervient que pour un code SMS, une double authentification ou un captcha. Aucun mot de passe dans l'outil, le Word, une note ou le dépôt.

## Ce qui existe

| Méthode | Ce que c'est | Pour Franck |
|---|---|---|
| Facture envoyée par mail | Sur la plupart des sites, on peut cocher « recevoir la facture en pièce jointe ». Les boîtes sont déjà lues par l'outil (COL15). | La plus solide : aucune connexion, aucun risque. À activer site par site, une fois. |
| Vrai Chrome lancé par le robot, puis piloté (« CDP attach ») | Le robot ouvre un Chrome normal avec un profil à lui, puis Playwright s'y branche. Chrome garde ses cookies, son gestionnaire de mots de passe et ses extensions, sans les réglages d'automatisation qui les coupent. | Recommandé pour les sites sans facture par mail. |
| Profil Playwright classique (actuel `pc/factures.mjs`) | `launchPersistentContext` : cookies gardés. Playwright ajoute `--enable-automation` et `--disable-extensions`, ce qui gêne le gestionnaire de mots de passe et les extensions. | Marche pour Orange et SFR, mais l'autoremplissage de Chrome n'y est pas garanti. |
| Coffre de Windows (Gestionnaire d'identification) | Le robot lit le mot de passe dans le coffre chiffré de Windows, sur le PC, et le met dans la page. Claude et l'outil ne le voient jamais. | Plus fiable que l'autoremplissage de Chrome, qui attend souvent un vrai clic humain. |
| Gestionnaire de mots de passe (Bitwarden, 1Password) | Même principe que le coffre Windows, avec une appli dédiée et sa commande en ligne. | Utile si Franck en utilise déjà un ; sinon le coffre Windows suffit. |
| Code d'appli d'authentification (TOTP) à la place du SMS | Si le site le propose, le robot calcule lui-même le code à 6 chiffres. | Supprime le SMS sur ces sites. |
| woob (logiciel libre français, `woob bill`) | Modules déjà écrits pour Orange, Free, Free Mobile, Bouygues, EDF, OVH, Ameli, Amazon, Crédit Agricole, BNP, LCL, Société Générale, Boursorama, Foncia, Trainline… | On reprend leurs chemins (où cliquer, quelle page) au lieu de deviner. |
| invoice-collector (libre, gratuit en auto-hébergé) | Collecteurs Playwright pour Orange, OVH, Uber, OpenAI, PayPal, Microsoft, Amazon… ; gère les liens magiques de connexion. | Même usage : modèle à reprendre site par site. |
| Services payants (GetMyInvoices, Pennylane, Powens) | Ils se connectent à la place du client avec ses mots de passe, sur leurs serveurs. | Écartés : payant, et les mots de passe partent chez un tiers. |

## Limites qui restent

- Banques : la directive DSP2 impose une authentification forte au moins tous les 180 jours. Franck aura donc un code environ 2 fois par an et par banque.
- impots.gouv et FranceConnect : exclus (SEC3).
- Un site peut changer sa page : le robot le signale (« page à régler ») au lieu de se tromper.
- Chaque site se règle une fois au premier passage visible.

## Méthode retenue (proposée)

1. D'abord la facture par mail partout où c'est possible : rien à connecter.
2. Pour les autres sites, le robot du PC lance un vrai Chrome à lui et s'y branche.
3. Les mots de passe sont rangés une fois dans le coffre de Windows, par Franck ou par le robot pendant la première connexion visible. Le robot les remplit lui-même, sans que Claude ni l'outil les voient.
4. Là où le site le permet, une appli d'authentification remplace le SMS.
5. Les chemins des sites viennent de woob et d'invoice-collector, réglés une fois par site.
6. Quand il faut Franck (SMS, captcha) : une seule notification, un site à la fois.

Sources : documentation Playwright (launchPersistentContext, authentification), microsoft/playwright#20025, NousResearch/hermes-agent#11073 (CDP attach), woob.tech/applications/bill, github.com/invoice-collector/invoice-collector.
