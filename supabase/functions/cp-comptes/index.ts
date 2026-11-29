import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

// Comptes de l'appli Commerce Pro.
// "inscription" : nouveau propriétaire + premier commerce (sans connexion).
// "admin_creer_client" : le fournisseur (am_admins) crée un client avec un mot de passe provisoire.
// "admin_supprimer_client" : le fournisseur supprime un client (commerces, vendeurs, abonnement) ;
//   le compte de connexion n'est supprimé que s'il n'a plus rien dans Agence mobile Pro.
// "creer_vendeur", "mot_de_passe", "activer" : réservées au propriétaire du commerce (jeton requis).

const DOMAINE = "vendeurs.example.com";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const rep = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { ...cors, "Content-Type": "application/json" } });
const erreur = (message: string, status = 400) => rep({ erreur: message }, status);
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const texte = (v: unknown, max = 80) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const identOk = (s: string) => /^[a-z0-9][a-z0-9._-]{2,31}$/.test(s);
const emailOk = (s: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s) && !s.endsWith(".example.com");
// Mot de passe provisoire lisible (sans 0/O, 1/l/I), 10 caractères
function provisoire(): string {
  const a = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const r = crypto.getRandomValues(new Uint32Array(10));
  return Array.from(r, (x) => a[x % a.length]).join("");
}

// Supprime un compte de connexion seulement s'il n'a plus rien dans aucune des deux applis
// (les comptes sont partagés avec Agence mobile Pro).
async function supprimerSiVide(id: string): Promise<boolean> {
  const liens: [string, string][] = [["am_admins", "user_id"], ["am_agences", "proprietaire"], ["am_membres", "user_id"], ["cp_commerces", "proprietaire"], ["cp_membres", "user_id"]];
  for (const [t, c] of liens) {
    const { count, error } = await admin.from(t).select(c, { count: "exact", head: true }).eq(c, id);
    if (error || (count ?? 0) > 0) return false;
  }
  const { error } = await admin.auth.admin.deleteUser(id);
  return !error;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return erreur("Méthode non autorisée", 405);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return erreur("Requête illisible"); }
  const action = texte(b.action, 30);

  if (action === "inscription") {
    const nom = texte(b.nom), email = texte(b.email, 120).toLowerCase(), mdp = typeof b.motdepasse === "string" ? b.motdepasse : "";
    const commerce = texte(b.commerce) || "Mon commerce";
    if (!nom || !emailOk(email)) return erreur("Nom et adresse e-mail valides obligatoires");
    if (mdp.length < 8) return erreur("Le mot de passe doit avoir au moins 8 caractères");
    const { data: u, error: e1 } = await admin.auth.admin.createUser({ email, password: mdp, email_confirm: true, user_metadata: { nom, app: "commerce-pro" } });
    if (e1 || !u.user) return erreur(/already|exist|registered/i.test(e1?.message ?? "") ? "Cette adresse e-mail a déjà un compte : connectez-vous, puis créez votre commerce." : "Création du compte impossible");
    const { data: c, error: e2 } = await admin.from("cp_commerces").insert({ nom: commerce, proprietaire: u.user.id }).select("id").single();
    if (e2 || !c) { await admin.auth.admin.deleteUser(u.user.id); return erreur("Création du commerce impossible", 500); }
    await admin.from("cp_membres").update({ nom }).eq("user_id", u.user.id).eq("commerce_id", c.id);
    return rep({ ok: true });
  }

  const jeton = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jeton) return erreur("Connexion requise", 401);
  const { data: moi, error: eu } = await admin.auth.getUser(jeton);
  if (eu || !moi.user) return erreur("Connexion requise", 401);

  if (action === "admin_creer_client") {
    const { data: ad } = await admin.from("am_admins").select("user_id").eq("user_id", moi.user.id).maybeSingle();
    if (!ad) return erreur("Réservé au fournisseur de l'appli", 403);
    const nom = texte(b.nom), email = texte(b.email, 120).toLowerCase(), commerce = texte(b.commerce) || "Mon commerce";
    let tel = texte(b.tel, 20).replace(/\D/g, "");
    if (tel.length === 10) tel = "225" + tel;
    if (!nom || !emailOk(email)) return erreur("Nom et adresse e-mail valides obligatoires");
    const mdp = provisoire();
    const { data: u, error: e1 } = await admin.auth.admin.createUser({ email, password: mdp, email_confirm: true, user_metadata: { nom, app: "commerce-pro", doit_changer: true } });
    if (e1 || !u.user) return erreur(/already|exist|registered/i.test(e1?.message ?? "") ? "Cette adresse e-mail a déjà un compte." : "Création du compte impossible");
    const { data: c, error: e2 } = await admin.from("cp_commerces").insert({ nom: commerce, proprietaire: u.user.id, tel: tel || null }).select("id").single();
    if (e2 || !c) { await admin.auth.admin.deleteUser(u.user.id); return erreur("Création du commerce impossible", 500); }
    await admin.from("cp_membres").update({ nom }).eq("user_id", u.user.id).eq("commerce_id", c.id);
    const { data: ab } = await admin.from("cp_abonnements").select("fin").eq("proprietaire", u.user.id).maybeSingle();
    return rep({ ok: true, email, motdepasse: mdp, whatsapp: tel || null, fin: ab?.fin ?? null });
  }

  if (action === "admin_supprimer_client") {
    const { data: ad } = await admin.from("am_admins").select("user_id").eq("user_id", moi.user.id).maybeSingle();
    if (!ad) return erreur("Réservé au fournisseur de l'appli", 403);
    const p = texte(b.proprietaire, 40);
    if (!p) return erreur("Client manquant");
    if (p === moi.user.id) return erreur("Vous ne pouvez pas supprimer votre propre compte");
    const { data: estAdmin } = await admin.from("am_admins").select("user_id").eq("user_id", p).maybeSingle();
    if (estAdmin) return erreur("Impossible de supprimer un compte administrateur");
    const { data: coms, error: ec } = await admin.from("cp_commerces").select("id").eq("proprietaire", p);
    if (ec) return erreur("Lecture impossible", 500);
    const ids = (coms ?? []).map((x) => x.id);
    const { data: abo } = await admin.from("cp_abonnements").select("proprietaire").eq("proprietaire", p).maybeSingle();
    if (!ids.length && !abo) return erreur("Client introuvable dans Commerce Pro", 404);
    let vendeurs: string[] = [];
    if (ids.length) {
      const { data: ms } = await admin.from("cp_membres").select("user_id").in("commerce_id", ids).neq("user_id", p);
      vendeurs = [...new Set((ms ?? []).map((x) => x.user_id))];
      // Le reste (produits, ventes, clients, dépenses, membres…) part en cascade
      const { error } = await admin.from("cp_commerces").delete().eq("proprietaire", p);
      if (error) return erreur("Suppression des commerces impossible", 500);
    }
    await admin.from("cp_paiements").delete().eq("proprietaire", p);
    await admin.from("cp_abonnements").delete().eq("proprietaire", p);
    let vendeursSupprimes = 0;
    for (const v of vendeurs) if (await supprimerSiVide(v)) vendeursSupprimes++;
    const compte = await supprimerSiVide(p);
    return rep({ ok: true, commerces: ids.length, vendeurs: vendeursSupprimes, compte_supprime: compte });
  }

  const cid = texte(b.commerce_id, 40);
  const { data: com } = await admin.from("cp_commerces").select("id").eq("id", cid).eq("proprietaire", moi.user.id).maybeSingle();
  if (!com) return erreur("Réservé au propriétaire du commerce", 403);

  if (action === "creer_vendeur") {
    const nom = texte(b.nom), ident = texte(b.identifiant, 32).toLowerCase(), mdp = typeof b.motdepasse === "string" ? b.motdepasse : "";
    if (!nom) return erreur("Nom du vendeur obligatoire");
    if (!identOk(ident)) return erreur("Identifiant : 3 à 32 caractères, lettres minuscules, chiffres, point ou tiret");
    if (mdp.length < 6) return erreur("Le code d'accès doit avoir au moins 6 caractères");
    const { data: abo } = await admin.from("cp_abonnements").select("formule").eq("proprietaire", moi.user.id).maybeSingle();
    let max: number | null = 10;
    if (abo && abo.formule !== "essai") {
      const { data: f } = await admin.from("cp_formules").select("max_vendeurs").eq("code", abo.formule).maybeSingle();
      max = f ? f.max_vendeurs : 1;
    }
    if (max !== null) {
      const { data: mes } = await admin.from("cp_commerces").select("id").eq("proprietaire", moi.user.id);
      const ids = (mes ?? []).map((x) => x.id);
      const { count } = await admin.from("cp_membres").select("user_id", { count: "exact", head: true }).in("commerce_id", ids).eq("role", "vendeur").eq("actif", true);
      if ((count ?? 0) >= max) return erreur(`Votre formule permet ${max} vendeur(s) actif(s). Désactivez-en un ou passez à la formule supérieure.`);
    }
    const { data: u, error } = await admin.auth.admin.createUser({ email: `${ident}@${DOMAINE}`, password: mdp, email_confirm: true, user_metadata: { nom, app: "commerce-pro", vendeur: true } });
    if (error || !u.user) return erreur(/already|exist|registered/i.test(error?.message ?? "") ? "Cet identifiant est déjà pris, choisissez-en un autre" : "Création du vendeur impossible");
    const { error: e2 } = await admin.from("cp_membres").insert({ user_id: u.user.id, commerce_id: cid, nom, identifiant: ident, role: "vendeur" });
    if (e2) { await admin.auth.admin.deleteUser(u.user.id); return erreur("Ajout du vendeur impossible", 500); }
    return rep({ ok: true });
  }

  const cible = texte(b.user_id, 40);
  const { data: m } = await admin.from("cp_membres").select("user_id").eq("user_id", cible).eq("commerce_id", cid).eq("role", "vendeur").maybeSingle();
  if (!m) return erreur("Vendeur introuvable dans ce commerce", 404);

  if (action === "mot_de_passe") {
    const mdp = typeof b.motdepasse === "string" ? b.motdepasse : "";
    if (mdp.length < 6) return erreur("Le code d'accès doit avoir au moins 6 caractères");
    const { error } = await admin.auth.admin.updateUserById(cible, { password: mdp });
    return error ? erreur("Changement impossible", 500) : rep({ ok: true });
  }
  if (action === "activer") {
    const actif = b.actif === true;
    await admin.from("cp_membres").update({ actif }).eq("user_id", cible).eq("commerce_id", cid);
    const { error } = await admin.auth.admin.updateUserById(cible, { ban_duration: actif ? "none" : "876000h" });
    return error ? erreur("Changement impossible", 500) : rep({ ok: true });
  }
  return erreur("Action inconnue");
});
