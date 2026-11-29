# Commerce Pro : notes pour Claude

Appli de gestion pour tous les commerces, du petit au grand (Côte d'Ivoire / Afrique francophone). Interface et textes en **français**. Appli sœur d'« Agence mobile Pro » (dossier `agence-mobile-pr`), séparée mais sur le même projet Supabase.

## Ce que c'est
- Appli web sans framework ni build : `index.html` (HTML + CSS), `app.js` (configuration, synchronisation, vente, journal), `app2.js` (stock, clients, dépenses, rapports, réglages, administration, démarrage).
- PWA : `manifest.webmanifest`, `sw.js` (cache `commerce-pro-vN`, réseau d'abord ; incrémenter N à chaque changement).
- Bibliothèques locales : `supabase.js` (supabase-js 2.49.4 UMD), `xlsx.full.min.js` (SheetJS 0.18.5).
- En ligne : GitHub Pages, https://agre9279.github.io/commerce-pro/ (dépôt AGRE9279/commerce-pro, branche main, racine). Un push sur main met le site à jour.
- En local : `lancer.bat` ou `node serveur.js` (port 8082). Python n'est pas installé sur ce PC.

## Serveur : Supabase, projet « agence-mobile-pro » (ref hpnunfiytwhwbipyihls)
- Tout est préfixé `cp_` (schéma public) ; fonctions d'aide dans le schéma `cp_priv`.
- Tables : `cp_formules` (petit / moyen / grand : prix, max_commerces, max_vendeurs ; null = illimité), `cp_commerces`, `cp_membres` (proprietaire | vendeur), `cp_abonnements` (un par propriétaire, formule essai|petit|moyen|grand), `cp_paiements`, `cp_produits` (prix, achat, stock et alerte en numeric pour kg/litres, code-barres), `cp_clients`, `cp_ventes` (lignes jsonb `[{p,q,pu,pa,n}]`, remise, mode especes|mobile|credit, paye), `cp_entrees` (réappro, ou perte si q < 0 ; de_caisse), `cp_depenses`, `cp_reglements` (remboursements de crédit).
- Triggers : `cp_apres_commerce` (le créateur devient propriétaire + essai de 7 jours), `cp_avant_vente` (recalcule prix, total, coût depuis le catalogue ; le total envoyé est ignoré), `cp_stock_vente` / `cp_stock_entree` (stock, y compris à la suppression ; une entrée met à jour le prix d'achat), `cp_auteur` (vendeur_id / vendeur_nom).
- Droits : catalogue réservé au propriétaire ; saisies = membre + abonnement valide (`cp_priv.abo_ok` : jour <= fin et aujourd'hui <= fin + 2) ; suppression = propriétaire, ou l'auteur le jour même. Pas de clôture de journée.
- Le prix d'achat est masqué aux vendeurs dans l'interface seulement (lisible par l'API).
- RPC : `cp_nouveau_commerce(nom)` (limite de la formule), `cp_abo_statut(c)`, admin : `cp_admin_clients()`, `cp_admin_prolonger(p, formule, mois, montant, moyen, reference)`, `cp_admin_suspendre(p, s)`. Les admins sont ceux de `am_admins` (même fournisseur).
- Edge function `cp-comptes` (verify_jwt false) : inscription, creer_vendeur (vérifie max_vendeurs), mot_de_passe, activer. Vendeurs : pseudo-e-mail `<identifiant>@vendeurs.example.com`.
- Création de comptes, comme dans Agence mobile Pro : le client peut s'inscrire seul (« Créer mon commerce »), ou le fournisseur le crée depuis l'onglet Administration (action `admin_creer_client`, réservée aux comptes de `am_admins`). Mot de passe provisoire de 10 caractères, `user_metadata.doit_changer = true` ; à la connexion, `startApp` affiche l'écran `#vPw`, qui oblige à choisir un mot de passe (`sb.auth.updateUser`, puis `doit_changer` passe à false). Un admin sans commerce arrive directement sur l'onglet Administration.
- Supprimer un client : action `admin_supprimer_client` de `cp-comptes` (version 3, admins seulement, refuse un compte admin) : efface ses commerces (cascade), paiements, abonnement et vendeurs ; le compte auth n'est supprimé que s'il n'a plus rien dans les deux applis (`supprimerSiVide`). Bouton « 🗑️ Supprimer » dans le tableau Administration (`data-del`, confirmation en tapant SUPPRIMER).
- Sources serveur gardées dans le dépôt : `supabase/functions/cp-comptes/index.ts`, `supabase/migrations/`.
- Changer les prix des formules : `update cp_formules set prix = ... where code = 'petit'` (l'appli lit la table).

## Hors ligne
Instantané serveur en localStorage (`cp-snap:<commerce>`, `cp-day:<commerce>:<date>`) + file `cp-outbox` (`{t,row,loc}` ou `{t,del,loc}`, UUID côté client). L'affichage = instantané + file rejouée (`rebuild()`). Envoi à l'événement `online` et toutes les 20 s.

## Limite du connecteur Supabase
DELETE / DROP refusés par execute_sql / apply_migration : préférer `create or replace` ; suppression de données par l'éditeur SQL de Supabase.

## Documents
- Logo : `logo.jpg` (complet, écran de connexion), `symbole.png` (en-tête), `icon-192.png` / `icon-512.png` (symbole seul).
- `Guide-fournisseur.pdf` : manuel interne de l'administrateur (source `docs/guide-fournisseur.html`, même méthode d'impression). `logo-hd.png` : logo original 2048 px. Tous sont téléchargeables depuis l'onglet Administration (encadré « Documents à télécharger ») ; le guide des clients aussi depuis l'écran de connexion et les Réglages.
- `Guide-utilisateurs.pdf` : mode d'emploi des clients (propriétaires et vendeurs). Source : `docs/guide.html` ; régénérer avec Edge : `msedge --headless=new --no-pdf-header-footer --print-to-pdf=Guide-utilisateurs.pdf docs/guide.html`. Le mettre à jour quand l'appli change.
