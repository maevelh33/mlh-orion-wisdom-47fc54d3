// POST /api/appel : demande d'appel découverte pour un Séjour Orion (sans compte).
import type { Config } from "@netlify/functions";
import { DemandeRefusee, enregistrerDemande, validerDemande } from "../lib/appels";
import { getSupabaseAdmin } from "../lib/clients";
import { brevoMailer } from "../lib/email";
import { describeConfigError, siteUrl } from "../lib/env";
import { fail, json } from "../lib/http";

export default async (req: Request) => {
  if (req.method !== "POST") return fail("Méthode non autorisée", 405);
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail("Requête invalide");
  }
  const result = validerDemande(body);
  if ("error" in result) return fail(result.error);
  try {
    return json(await enregistrerDemande(getSupabaseAdmin(), brevoMailer, result.demande, siteUrl()));
  } catch (error) {
    if (error instanceof DemandeRefusee) return fail(error.message, error.status);
    console.error("appel", describeConfigError(error) ?? error);
    return fail("La demande n'a pas pu être enregistrée. Réessayez dans quelques minutes.", 500);
  }
};

export const config: Config = { path: "/api/appel" };
