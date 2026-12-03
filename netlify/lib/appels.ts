// Séjours Orion : enregistrement d'une demande d'appel découverte (15 minutes, gratuit).
import type { SupabaseClient } from "@supabase/supabase-js";
import { dateLongue, heureAppel, inscriptionsCloses, jourAppel, phaseInscriptions } from "../../src/lib/sejours";
import { appelConfirmationEmail, appelNotificationEmail, type AppelResume, type Mailer } from "./email";

export interface DemandeAppel {
  sejourId: string;
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  message: string;
  creneauId: string | null;
  disponibilites: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

/** Vérifie et nettoie le formulaire. Renvoie un message d'erreur lisible, ou la demande. */
export const validerDemande = (body: Record<string, unknown>): { error: string } | { demande: DemandeAppel } => {
  // Champ invisible pour les humains : rempli, c'est un robot.
  if (clean(body.site, 200)) return { error: "Demande refusée." };
  const prenom = clean(body.prenom, 80);
  const nom = clean(body.nom, 80);
  const email = clean(body.email, 200).toLowerCase();
  const telephone = clean(body.telephone, 30);
  if (!prenom || !nom) return { error: "Indiquez votre prénom et votre nom." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Adresse e-mail invalide." };
  if (!/^\+?[\d\s.()-]+$/.test(telephone) || telephone.replace(/\D/g, "").length < 9)
    return { error: "Numéro de téléphone invalide." };
  if (body.consentement !== true) return { error: "Merci d'accepter que vos coordonnées servent à organiser l'appel." };
  const creneauId = typeof body.creneauId === "string" && UUID.test(body.creneauId) ? body.creneauId : null;
  const disponibilites = clean(body.disponibilites, 500);
  if (!creneauId && !disponibilites) return { error: "Choisissez un créneau, ou indiquez vos disponibilités." };
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 2000) : "";
  const sejourId = typeof body.sejourId === "string" && /^[a-z0-9-]{1,60}$/.test(body.sejourId) ? body.sejourId : null;
  if (!sejourId) return { error: "Séjour introuvable." };
  return { demande: { sejourId, prenom, nom, email, telephone, message, creneauId, disponibilites: creneauId ? "" : disponibilites } };
};

/** « samedi 5 décembre à 18 h 00 (heure de Paris) » */
export const formatAppel = (iso: string) => {
  const d = new Date(iso);
  const jour = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" }).format(d);
  const heure = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" }).format(d).replace(":", " h ");
  return `${jour} à ${heure} (heure de Paris)`;
};

export class DemandeRefusee extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

/** Enregistre la demande, puis prévient la personne et l'administratrice. */
export const enregistrerDemande = async (db: SupabaseClient, mailer: Mailer, demande: DemandeAppel, site: string) => {
  // Seuls les séjours aux inscriptions ouvertes acceptent des demandes d'appel.
  const { data: sejour } = await db.from("sejours").select("titre, statut, publie, date_limite_inscription, ouverture_inscriptions").eq("id", demande.sejourId).maybeSingle();
  if (!sejour?.publie || sejour.statut !== "ouvert") throw new DemandeRefusee("Les inscriptions à ce séjour ne sont pas ouvertes.", 403);
  if (inscriptionsCloses(sejour.date_limite_inscription))
    throw new DemandeRefusee(`Les inscriptions à ce séjour sont closes depuis le ${dateLongue(sejour.date_limite_inscription)}.`, 403);
  // Ouverture : d'abord 48 h pour la liste prioritaire, puis pour tout le monde.
  const { phase, ouvertATous } = phaseInscriptions(sejour.ouverture_inscriptions);
  if (phase === "avant")
    throw new DemandeRefusee(`Les inscriptions à ce séjour ouvrent le ${jourAppel(sejour.ouverture_inscriptions)} à ${heureAppel(sejour.ouverture_inscriptions)}.`, 403);
  if (phase === "prioritaire") {
    const { data: prioritaire } = await db.from("liste_prioritaire").select("email").eq("email", demande.email.toLowerCase()).maybeSingle();
    if (!prioritaire)
      throw new DemandeRefusee(
        `Pendant 48 h, les inscriptions sont réservées à la liste prioritaire. Elles ouvrent à tous le ${jourAppel(ouvertATous!)} à ${heureAppel(ouvertATous!)}.`,
        403,
      );
  }
  const sejourTitre: string = sejour.titre;

  let appelLe: string | null = null;
  if (demande.creneauId) {
    const { data: libres, error } = await db.rpc("creneaux_libres");
    if (error) throw new Error(error.message);
    const creneau = (libres as { id: string; debut: string }[]).find((c) => c.id === demande.creneauId);
    if (!creneau) throw new DemandeRefusee("Ce créneau vient d'être réservé. Choisissez-en un autre.", 409);
    appelLe = creneau.debut;
  }

  const { error } = await db.from("appel_demandes").insert({
    sejour_id: demande.sejourId,
    prenom: demande.prenom,
    nom: demande.nom,
    email: demande.email,
    telephone: demande.telephone,
    message: demande.message,
    creneau_id: demande.creneauId,
    appel_le: appelLe,
    disponibilites: demande.disponibilites,
  });
  // Deux personnes sur le même créneau au même instant : la base n'en accepte qu'une.
  if (error?.code === "23505") throw new DemandeRefusee("Ce créneau vient d'être réservé. Choisissez-en un autre.", 409);
  if (error) throw new Error(error.message);

  const resume: AppelResume = { ...demande, sejourTitre, quand: appelLe ? formatAppel(appelLe) : null };
  // La demande est enregistrée : un e-mail qui échoue ne doit pas la faire échouer.
  const { data: admins } = await db.from("profiles").select("email").eq("is_admin", true);
  const envois = [appelConfirmationEmail(resume, site), ...(admins ?? []).map((a) => appelNotificationEmail(a.email, resume, site))];
  const results = await Promise.allSettled(envois.map((m) => mailer(m)));
  results.forEach((r) => r.status === "rejected" && console.error("appel e-mail", r.reason));

  return { quand: resume.quand };
};
