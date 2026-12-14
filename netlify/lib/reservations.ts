// Séjours Orion : réservation et paiement par les personnes retenues après l'appel.
// Lien personnel /sejours/reserver/<token> → choix de la chambre → acompte (Stripe) → solde.
import { randomBytes } from "node:crypto";
import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  acompteDe,
  capaciteChambre,
  dateLimiteSolde,
  dateLongue,
  inscriptionsCloses,
  participantsInscrits,
  sejourConfirme,
  chambreReservee,
  paiementIntegral,
  placesPrises,
  prixSejour,
  VALIDITE_INVITATION_HEURES,
  type ReservationRow,
} from "../../src/lib/sejours";
import {
  sejourAcompteEmail,
  sejourAnnuleEmail,
  sejourGroupeEmail,
  sejourInvitationEmail,
  sejourPaiementAdminEmail,
  sejourPayeEmail,
  sejourRemboursementEmail,
  sejourSoldeDemandeEmail,
  type Mailer,
  type ReservationResume,
} from "./email";

export class ReservationRefusee extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

interface SejourInfos {
  id: string;
  titre: string;
  sous_titre: string;
  statut: string;
  lieu: string;
  lieu_confirme: boolean;
  dates: string;
  dates_confirmees: boolean;
  acompte_pourcent: number;
  date_debut: string | null;
  date_limite_inscription: string | null;
  participants_min: number | null;
  annule_le: string | null;
  whatsapp_url: string | null;
}

interface ChambreInfos {
  id: string;
  sejour_id: string;
  nom: string;
  vip: boolean;
  couchage: string;
  description: string;
  avantages: string;
  photo_path: string | null;
  prix_cents: number | null;
  prix_duo_cents: number | null;
  places: number | null;
  confirmee: boolean;
  /** Marquée complète dans l'administration (absente tant que la migration n'est pas passée). */
  complete?: boolean;
  position: number;
}

const one = async <T>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>) => {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data as T;
};

export const lienReservation = (site: string, token: string) => `${site}/sejours/reserver/${token}`;
const nouveauToken = () => randomBytes(24).toString("base64url");

const sejourDe = (db: SupabaseClient, id: string) => one<SejourInfos | null>(db.from("sejours").select("*").eq("id", id).maybeSingle());

const reservationParToken = async (db: SupabaseClient, token: string) => {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) throw new ReservationRefusee("Lien de réservation invalide.", 404);
  const r = await one<ReservationRow | null>(db.from("sejour_reservations").select("*").eq("token", token).maybeSingle());
  if (!r) throw new ReservationRefusee("Lien de réservation introuvable.", 404);
  return r;
};

const reservationsDe = (db: SupabaseClient, sejourId: string) =>
  one<ReservationRow[]>(db.from("sejour_reservations").select("chambre_id, statut, duo").eq("sejour_id", sejourId));

/** Chambres confirmées et tarifées, avec les places restantes. */
const chambresDisponibles = async (db: SupabaseClient, sejour: SejourInfos) => {
  const chambres = await one<ChambreInfos[]>(db.from("sejour_chambres").select("*").eq("sejour_id", sejour.id).order("position"));
  const reservations = await reservationsDe(db, sejour.id);
  const prises = placesPrises(reservations);
  // Moins de 30 jours avant le début : la totalité se règle à la réservation.
  const integral = paiementIntegral(sejour.date_debut);
  const premierPaiement = (prix: number) => (integral ? prix : acompteDe(prix, sejour.acompte_pourcent));
  return chambres
    .filter((c) => c.confirmee && c.prix_cents != null)
    .map((c) => ({
      id: c.id,
      nom: c.nom,
      vip: c.vip,
      couchage: c.couchage,
      description: c.description,
      avantages: c.avantages,
      photo_path: c.photo_path,
      prix_cents: c.prix_cents!,
      acompte_cents: premierPaiement(c.prix_cents!),
      // Offre Duo : prix total pour deux personnes, qui occupent deux places.
      prix_duo_cents: c.prix_duo_cents,
      acompte_duo_cents: c.prix_duo_cents != null ? premierPaiement(c.prix_duo_cents) : null,
      // Une chambre marquée complète n'est plus proposée, même s'il reste des places.
      places_restantes: c.complete ? 0 : Math.max(0, capaciteChambre(c) - (prises.get(c.id) ?? 0)),
    }));
};

export type EtatReservation = "choisir" | "expiree" | "acompte" | "payee" | "annulee";

export const etatDe = (r: Pick<ReservationRow, "statut" | "expire_le">, maintenant = new Date()): EtatReservation => {
  if (r.statut === "invitee") return new Date(r.expire_le) < maintenant ? "expiree" : "choisir";
  return r.statut;
};

/** Ce que la page personnelle affiche (rien d'autre ne sort du serveur). */
export const voirReservation = async (db: SupabaseClient, token: string) => {
  const r = await reservationParToken(db, token);
  const sejour = await sejourDe(db, r.sejour_id);
  if (!sejour) throw new ReservationRefusee("Ce séjour n'existe plus.", 404);
  const etat = etatDe(r);
  const paye = r.montant_paye_cents;
  const inscrit = etat === "acompte" || etat === "payee";
  // Le lien du groupe WhatsApp n'est donné qu'aux participants qui ont payé, une fois le séjour confirmé.
  const confirme = inscrit && sejourConfirme(sejour, participantsInscrits(await reservationsDe(db, sejour.id)));
  return {
    etat,
    prenom: r.prenom,
    expire_le: r.expire_le,
    sejour: {
      id: sejour.id,
      titre: sejour.titre,
      sous_titre: sejour.sous_titre,
      lieu: sejour.lieu_confirme && sejour.lieu ? sejour.lieu : null,
      dates: sejour.dates_confirmees && sejour.dates ? sejour.dates : null,
      acompte_pourcent: sejour.acompte_pourcent,
      date_limite_inscription: sejour.date_limite_inscription,
      participants_min: sejour.participants_min,
      inscriptions_closes: inscriptionsCloses(sejour.date_limite_inscription) || !!sejour.annule_le,
      date_limite_solde: dateLimiteSolde(sejour.date_debut),
      paiement_integral: paiementIntegral(sejour.date_debut),
    },
    chambres: etat === "choisir" ? await chambresDisponibles(db, sejour) : [],
    reservation:
      etat === "acompte" || etat === "payee"
        ? {
            groupe: confirme ? (sejour.whatsapp_url ?? null) : null,
            confirme,
            chambre: chambreReservee(r),
            duo: r.duo,
            prix_cents: r.prix_cents, acompte_cents: r.acompte_cents, paye_cents: paye, solde_cents: Math.max(0, (r.prix_cents ?? 0) - paye) }
        : null,
  };
};

/** Paramètres Stripe Checkout pour l'acompte ou le solde (montants calculés ici, jamais par le navigateur). */
export const buildSejourCheckoutParams = (opts: {
  reservation: Pick<ReservationRow, "id" | "email" | "token">;
  sejourTitre: string;
  part: "acompte" | "solde";
  chambre: { id: string; nom: string };
  duo?: boolean;
  montant: number;
  prix: number;
  acompte: number;
  site: string;
}): Stripe.Checkout.SessionCreateParams => {
  const { reservation, sejourTitre, part, chambre, duo, montant, prix, acompte, site } = opts;
  const metadata: Record<string, string> = {
    kind: "sejour",
    reservation_id: reservation.id,
    part,
    chambre_id: chambre.id,
    chambre_nom: chambre.nom.slice(0, 200),
    prix_cents: String(prix),
    acompte_cents: String(acompte),
    ...(duo ? { duo: "1" } : {}),
  };
  return {
    mode: "payment",
    locale: "fr",
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "eur",
          unit_amount: montant,
          product_data: {
            name: `${part === "solde" ? "Solde" : montant >= prix ? "Paiement intégral" : "Acompte"} — ${sejourTitre}`,
            description: duo
              ? `${chambre.nom} · Duo · prix total ${prixSejour(prix)} pour deux personnes`
              : `${chambre.nom} · prix total ${prixSejour(prix)} par personne`,
          },
        },
      },
    ],
    metadata,
    payment_intent_data: { metadata },
    customer_email: reservation.email,
    // Le lien de paiement ne reste ouvert qu'une heure : la place n'est pas bloquée sans paiement.
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    success_url: `${lienReservation(site, reservation.token)}?paiement=ok`,
    cancel_url: lienReservation(site, reservation.token),
    custom_text: {
      submit: {
        message: `En validant, vous acceptez les conditions générales de vente (${site}/cgv), dont les conditions d'annulation des séjours. Un séjour à date fixe n'ouvre pas de droit de rétractation.`,
      },
    },
  };
};

/** Crée la session de paiement : acompte (avec choix de la chambre) ou solde. */
export const payerReservation = async (
  db: SupabaseClient,
  stripe: Stripe,
  token: string,
  chambreId: string | null,
  site: string,
  duo = false,
) => {
  const r = await reservationParToken(db, token);
  const sejour = await sejourDe(db, r.sejour_id);
  if (!sejour) throw new ReservationRefusee("Ce séjour n'existe plus.", 404);
  const etat = etatDe(r);

  if (etat === "choisir") {
    if (sejour.annule_le) throw new ReservationRefusee("Ce séjour a été annulé.", 410);
    if (inscriptionsCloses(sejour.date_limite_inscription))
      throw new ReservationRefusee(`Les inscriptions sont closes depuis le ${dateLongue(sejour.date_limite_inscription!)}.`, 410);
    const chambre = (await chambresDisponibles(db, sejour)).find((c) => c.id === chambreId);
    if (!chambre) throw new ReservationRefusee("Choisissez une chambre.");
    if (chambre.places_restantes < 1) throw new ReservationRefusee("Cette chambre vient d'être réservée. Choisissez-en une autre.", 409);
    let prix = chambre.prix_cents;
    let acompte = chambre.acompte_cents;
    if (duo) {
      if (chambre.prix_duo_cents == null || chambre.acompte_duo_cents == null) throw new ReservationRefusee("Cette chambre ne propose pas l'offre Duo.");
      if (chambre.places_restantes < 2) throw new ReservationRefusee("Il ne reste qu'une place dans cette chambre : l'offre Duo n'est plus possible.", 409);
      prix = chambre.prix_duo_cents;
      acompte = chambre.acompte_duo_cents;
    }
    const session = await stripe.checkout.sessions.create(
      buildSejourCheckoutParams({ reservation: r, sejourTitre: sejour.titre, part: "acompte", chambre, duo, montant: acompte, prix, acompte, site }),
    );
    return { url: session.url! };
  }
  if (etat === "acompte") {
    const solde = (r.prix_cents ?? 0) - r.montant_paye_cents;
    if (solde <= 0 || !r.chambre_id) throw new ReservationRefusee("Il n'y a plus rien à régler.");
    const session = await stripe.checkout.sessions.create(
      buildSejourCheckoutParams({ reservation: r, sejourTitre: sejour.titre, part: "solde", chambre: { id: r.chambre_id, nom: r.chambre_nom ?? "" }, duo: r.duo, montant: solde, prix: r.prix_cents!, acompte: r.acompte_cents ?? 0, site }),
    );
    return { url: session.url! };
  }
  throw new ReservationRefusee(
    etat === "expiree" ? "Ce lien a expiré. Écrivez-moi pour en recevoir un nouveau." : etat === "payee" ? "Votre séjour est déjà entièrement réglé." : "Cette réservation a été annulée.",
    410,
  );
};

const adminEmails = async (db: SupabaseClient) =>
  ((await one<{ email: string }[]>(db.from("profiles").select("email").eq("is_admin", true))) ?? []).map((a) => a.email);

type SejourResume = Pick<SejourInfos, "titre" | "date_debut">;

const resume = (r: ReservationRow, sejour: SejourResume, site: string): ReservationResume => {
  const limite = dateLimiteSolde(sejour.date_debut);
  return {
  prenom: r.prenom,
  email: r.email,
  sejourTitre: sejour.titre,
  lien: lienReservation(site, r.token),
  chambre: chambreReservee(r),
  acompte: r.acompte_cents != null ? prixSejour(r.acompte_cents) : undefined,
  solde: r.prix_cents != null ? prixSejour(Math.max(0, r.prix_cents - r.montant_paye_cents)) : undefined,
  total: r.prix_cents != null ? prixSejour(r.prix_cents) : undefined,
  soldeAvant: limite ? dateLongue(limite) : undefined,
  paiementIntegral: paiementIntegral(sejour.date_debut),
  };
};

/**
 * Invitation après l'appel (action de l'administratrice) : crée la réservation, ou renouvelle
 * le lien (72 h de plus) si la personne n'a pas encore payé.
 */
export const inviterAReserver = async (db: SupabaseClient, mailer: Mailer, demandeId: string, site: string) => {
  const demande = await one<{ id: string; sejour_id: string | null; prenom: string; nom: string; email: string } | null>(
    db.from("appel_demandes").select("id, sejour_id, prenom, nom, email").eq("id", demandeId).maybeSingle(),
  );
  if (!demande?.sejour_id) throw new ReservationRefusee("Demande introuvable, ou sans séjour.", 404);
  const sejour = await sejourDe(db, demande.sejour_id);
  if (!sejour) throw new ReservationRefusee("Ce séjour n'existe plus.", 404);

  const existante = await one<ReservationRow | null>(
    db.from("sejour_reservations").select("*").eq("demande_id", demande.id).neq("statut", "annulee").maybeSingle(),
  );
  if (existante && existante.statut !== "invitee") throw new ReservationRefusee("Cette personne a déjà réservé sa place.", 409);

  const expire_le = new Date(Date.now() + VALIDITE_INVITATION_HEURES * 3600_000).toISOString();
  const token = nouveauToken();
  let reservation: ReservationRow;
  if (existante) {
    reservation = await one<ReservationRow>(db.from("sejour_reservations").update({ token, expire_le }).eq("id", existante.id).select("*").single());
  } else {
    const profil = await one<{ id: string } | null>(db.from("profiles").select("id").eq("email", demande.email.toLowerCase()).maybeSingle());
    reservation = await one<ReservationRow>(
      db
        .from("sejour_reservations")
        .insert({ sejour_id: sejour.id, demande_id: demande.id, user_id: profil?.id ?? null, email: demande.email, prenom: demande.prenom, nom: demande.nom, token, expire_le })
        .select("*")
        .single(),
    );
  }
  await mailer(sejourInvitationEmail(resume(reservation, sejour, site), site));
  return { lien: lienReservation(site, token), expire_le };
};

/** Rappel « solde à régler » (action de l'administratrice). */
export const demanderSolde = async (db: SupabaseClient, mailer: Mailer, reservationId: string, site: string) => {
  const r = await one<ReservationRow | null>(db.from("sejour_reservations").select("*").eq("id", reservationId).maybeSingle());
  if (!r || r.statut !== "acompte") throw new ReservationRefusee("Aucun solde à demander pour cette réservation.");
  const sejour = await sejourDe(db, r.sejour_id);
  await mailer(sejourSoldeDemandeEmail(resume(r, sejour ?? { titre: "Séjour Orion", date_debut: null }, site), site));
  await one(db.from("sejour_reservations").update({ solde_demande_le: new Date().toISOString() }).eq("id", r.id));
  return { envoye: r.email };
};

/** Envoie le lien du groupe WhatsApp à chaque participant (action de l'administratrice, séjour confirmé). */
export const envoyerGroupe = async (db: SupabaseClient, mailer: Mailer, sejourId: string, site: string) => {
  const sejour = await sejourDe(db, sejourId);
  if (!sejour) throw new ReservationRefusee("Séjour introuvable.", 404);
  if (!sejour.whatsapp_url) throw new ReservationRefusee("Ajoutez d'abord le lien du groupe WhatsApp dans les infos du séjour.");
  const reservations = await one<ReservationRow[]>(db.from("sejour_reservations").select("*").eq("sejour_id", sejourId).in("statut", ["acompte", "payee"]));
  if (!sejourConfirme(sejour, participantsInscrits(reservations))) throw new ReservationRefusee("Le séjour n'est pas encore confirmé (minimum de participants non atteint).");
  const results = await Promise.allSettled(reservations.map((r) => mailer(sejourGroupeEmail({ ...resume(r, sejour, site), whatsapp: sejour.whatsapp_url! }, site))));
  return { envoyes: results.filter((x) => x.status === "fulfilled").length, total: reservations.length };
};

/**
 * Annule le séjour (action de l'administratrice, minimum non atteint) : rembourse intégralement
 * chaque paiement, annule toutes les réservations, retire le séjour du site et prévient chacun.
 */
export const annulerSejour = async (db: SupabaseClient, stripe: Stripe, mailer: Mailer, sejourId: string, site: string) => {
  const sejour = await sejourDe(db, sejourId);
  if (!sejour) throw new ReservationRefusee("Séjour introuvable.", 404);
  const reservations = await one<ReservationRow[]>(db.from("sejour_reservations").select("*").eq("sejour_id", sejourId).neq("statut", "annulee"));
  const erreurs: string[] = [];
  let rembourses = 0;
  for (const r of reservations) {
    let rembourse = 0;
    try {
      for (const pi of [r.acompte_payment_intent_id, r.solde_payment_intent_id]) {
        if (!pi) continue;
        // Sans montant : Stripe rembourse tout ce qui ne l'a pas encore été sur ce paiement.
        const paiement = await stripe.paymentIntents.retrieve(pi, { expand: ["latest_charge"] });
        const charge = paiement.latest_charge as Stripe.Charge | null;
        const reste = charge ? charge.amount - charge.amount_refunded : 0;
        if (reste <= 0) continue;
        await stripe.refunds.create({ payment_intent: pi, reason: "requested_by_customer" }, { idempotencyKey: `annulation-sejour-${r.id}-${pi}` });
        rembourse += reste;
      }
    } catch (e) {
      erreurs.push(`${r.prenom} ${r.nom} : ${e instanceof Error ? e.message : String(e)}`);
      continue; // Réservation laissée telle quelle : relancer l'annulation la reprendra.
    }
    await one(db.from("sejour_reservations").update({ statut: "annulee" }).eq("id", r.id));
    if (r.statut !== "invitee") {
      rembourses++;
      await mailer(sejourAnnuleEmail({ ...resume(r, sejour, site), rembourse: rembourse > 0 ? prixSejour(rembourse) : undefined }, site)).catch(
        (e) => erreurs.push(`e-mail à ${r.email} non envoyé : ${e instanceof Error ? e.message : String(e)}`),
      );
    }
  }
  if (erreurs.length === 0) await one(db.from("sejours").update({ annule_le: new Date().toISOString(), publie: false }).eq("id", sejourId));
  return { rembourses, erreurs };
};

// ---------------------------------------------------------------------------
// Webhook Stripe
// ---------------------------------------------------------------------------
export interface SejourRepo {
  getReservation: (id: string) => Promise<ReservationRow | null>;
  findByPaymentIntent: (pi: string) => Promise<ReservationRow | null>;
  update: (id: string, patch: Partial<ReservationRow>) => Promise<ReservationRow>;
  getSejour: (id: string) => Promise<SejourResume>;
  adminEmails: () => Promise<string[]>;
}

export interface SejourDeps {
  repo: SejourRepo;
  mailer: Mailer;
  site: string;
  log: (message: string, extra?: unknown) => void;
}

export const isSejourSession = (session: Stripe.Checkout.Session) => session.metadata?.kind === "sejour";

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : (v?.id ?? null));

export const handleSejourSession = async (event: Stripe.Event, deps: SejourDeps): Promise<string> => {
  const session = event.data.object as Stripe.Checkout.Session;
  const m = session.metadata!;
  const paid = event.type === "checkout.session.async_payment_succeeded" || (event.type === "checkout.session.completed" && session.payment_status === "paid");
  if (!paid) return `séjour : paiement non abouti (${event.type})`;

  const r = await deps.repo.getReservation(m.reservation_id);
  if (!r) throw new Error(`Réservation inconnue : ${m.reservation_id}`);
  const part = m.part === "solde" ? "solde" : "acompte";
  if ((part === "acompte" && r.acompte_session_id === session.id) || (part === "solde" && r.solde_session_id === session.id)) return "déjà enregistré";

  const montant = session.amount_total ?? 0;
  const maintenant = new Date().toISOString();
  const pi = idOf(session.payment_intent as string | Stripe.PaymentIntent | null);
  const patch: Partial<ReservationRow> & Record<string, unknown> =
    part === "acompte"
      ? {
          statut: Number(m.acompte_cents) >= Number(m.prix_cents) ? "payee" : "acompte",
          chambre_id: m.chambre_id,
          chambre_nom: m.chambre_nom,
          duo: m.duo === "1",
          prix_cents: Number(m.prix_cents),
          acompte_cents: Number(m.acompte_cents),
          montant_paye_cents: r.montant_paye_cents + montant,
          acompte_session_id: session.id,
          acompte_payment_intent_id: pi,
          acompte_paye_le: maintenant,
        }
      : {
          statut: "payee",
          montant_paye_cents: r.montant_paye_cents + montant,
          solde_session_id: session.id,
          solde_payment_intent_id: pi,
          solde_paye_le: maintenant,
        };
  const updated = await deps.repo.update(r.id, patch as Partial<ReservationRow>);

  const infos = resume(updated, await deps.repo.getSejour(updated.sejour_id), deps.site);
  // Paiement d'une réservation annulée entre-temps : on prévient l'administratrice.
  const alerte = r.statut === "annulee" ? "Attention : cette réservation était annulée. Vérifiez-la, et remboursez si besoin." : undefined;
  const envois = [
    part === "acompte" && updated.statut === "acompte" ? sejourAcompteEmail(infos, deps.site) : sejourPayeEmail(infos, deps.site),
    ...(await deps.repo.adminEmails()).map((to) =>
      sejourPaiementAdminEmail(to, { ...infos, nom: updated.nom, part, montant: prixSejour(montant), alerte }, deps.site),
    ),
  ];
  const results = await Promise.allSettled(envois.map((mail) => deps.mailer(mail)));
  results.forEach((x) => x.status === "rejected" && deps.log("e-mail séjour non envoyé", x.reason));
  return `réservation ${updated.id} : ${updated.statut}`;
};

/** Remboursement fait depuis Stripe. Renvoie null si le paiement n'est pas une réservation de séjour. */
export const handleSejourRefund = async (charge: Stripe.Charge, deps: SejourDeps): Promise<string | null> => {
  const pi = idOf(charge.payment_intent as string | Stripe.PaymentIntent | null);
  if (!pi) return null;
  const r = await deps.repo.findByPaymentIntent(pi);
  if (!r) return null;
  const champ = r.acompte_payment_intent_id === pi ? "acompte_rembourse_cents" : "solde_rembourse_cents";
  const avant = r[champ];
  if (avant === charge.amount_refunded) return "déjà enregistré";
  const updated = await deps.repo.update(r.id, { [champ]: charge.amount_refunded } as Partial<ReservationRow>);
  const sejour = await deps.repo.getSejour(updated.sejour_id);
  await deps
    .mailer(sejourRemboursementEmail({ ...resume(updated, sejour, deps.site), rembourse: prixSejour(charge.amount_refunded - avant) }, deps.site))
    .catch((e) => deps.log("e-mail de remboursement (séjour) non envoyé", e));
  return `réservation ${updated.id} : remboursement enregistré`;
};

export const supabaseSejourRepo = (db: SupabaseClient): SejourRepo => ({
  getReservation: (id) => one(db.from("sejour_reservations").select("*").eq("id", id).maybeSingle()),
  findByPaymentIntent: (pi) =>
    one(db.from("sejour_reservations").select("*").or(`acompte_payment_intent_id.eq.${pi},solde_payment_intent_id.eq.${pi}`).maybeSingle()),
  update: (id, patch) => one(db.from("sejour_reservations").update(patch).eq("id", id).select("*").single()),
  getSejour: async (id) =>
    (await one<SejourResume | null>(db.from("sejours").select("titre, date_debut").eq("id", id).maybeSingle())) ?? { titre: "Séjour Orion", date_debut: null },
  adminEmails: () => adminEmails(db),
});
