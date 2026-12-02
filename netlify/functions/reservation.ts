// POST /api/reservation : page personnelle de réservation d'un Séjour Orion (lien envoyé après l'appel).
//   { action: "voir", token }                 → séjour, chambres disponibles ou état de la réservation
//   { action: "payer", token, chambreId?, duo?, accompagnant?, cgv }
//        → session Stripe pour l'acompte (avec la chambre, seul·e ou en duo) ou le solde
import type { Config } from "@netlify/functions";
import { getStripe, getSupabaseAdmin } from "../lib/clients";
import { describeConfigError, requestSiteUrl } from "../lib/env";
import { fail, json } from "../lib/http";
import { payerReservation, ReservationRefusee, voirReservation } from "../lib/reservations";

export default async (req: Request) => {
  if (req.method !== "POST") return fail("Méthode non autorisée", 405);
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail("Requête invalide");
  }
  const token = typeof body.token === "string" ? body.token : "";
  try {
    const db = getSupabaseAdmin();
    if (body.action === "voir") return json(await voirReservation(db, token));
    if (body.action === "payer") {
      if (body.cgv !== true) return fail("Merci d'accepter les conditions générales de vente.");
      const chambreId = typeof body.chambreId === "string" ? body.chambreId : null;
      const choix = { duo: body.duo === true, accompagnant: typeof body.accompagnant === "string" ? body.accompagnant : "" };
      return json(await payerReservation(db, getStripe(), token, chambreId, requestSiteUrl(req), choix));
    }
    return fail("Action inconnue");
  } catch (error) {
    if (error instanceof ReservationRefusee) return fail(error.message, error.status);
    console.error("reservation", describeConfigError(error) ?? error);
    return fail("Une erreur est survenue. Réessayez dans quelques minutes.", 500);
  }
};

export const config: Config = { path: "/api/reservation" };
