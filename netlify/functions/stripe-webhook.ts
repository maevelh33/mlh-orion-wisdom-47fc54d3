// POST /api/stripe-webhook : Stripe y signale paiements, échecs et remboursements.
// Adresse à déclarer dans Stripe : Développeurs > Webhooks (voir docs/BOUTIQUE.md).
import type { Config } from "@netlify/functions";
import type Stripe from "stripe";
import { getStripe, getSupabaseAdmin } from "../lib/clients";
import {
  brevoMailer,
  coursePaymentFailedEmail,
  courseRefundEmail,
  courseWelcomeEmail,
  orderConfirmationEmail,
  paymentFailedEmail,
  refundEmail,
} from "../lib/email";
import { supabaseCourseRepo } from "../lib/enrollments";
import { requireEnv, siteUrl } from "../lib/env";
import { handleStripeEvent, supabaseRepo } from "../lib/orders";
import { supabaseSejourRepo } from "../lib/reservations";

const templates = { confirmation: orderConfirmationEmail, failed: paymentFailedEmail, refund: refundEmail };
const courseTemplates = { confirmation: courseWelcomeEmail, failed: coursePaymentFailedEmail, refund: courseRefundEmail };

export default async (req: Request) => {
  if (req.method !== "POST") return new Response("Méthode non autorisée", { status: 405 });

  const stripe = getStripe();
  let event: Stripe.Event;
  try {
    // La signature se vérifie sur le corps brut, avant toute lecture JSON.
    event = await stripe.webhooks.constructEventAsync(
      await req.text(),
      req.headers.get("stripe-signature") ?? "",
      requireEnv("STRIPE_WEBHOOK_SECRET"),
    );
  } catch (error) {
    console.warn("webhook : signature invalide", error);
    return new Response("Signature invalide", { status: 400 });
  }

  try {
    const db = getSupabaseAdmin();
    const result = await handleStripeEvent(event, {
      repo: supabaseRepo(db),
      course: {
        repo: supabaseCourseRepo(db),
        sendEmail: (kind, enrollment, course) => brevoMailer(courseTemplates[kind](enrollment, course, siteUrl())),
      },
      sendEmail: (kind, order, product) => brevoMailer(templates[kind](order, product, siteUrl())),
      sejour: { repo: supabaseSejourRepo(db), mailer: brevoMailer, site: siteUrl(), log: (message, extra) => console.error(message, extra) },
      getReceiptUrl: async (paymentIntentId) => {
        const pi = await stripe.paymentIntents.retrieve(paymentIntentId, { expand: ["latest_charge"] });
        const charge = pi.latest_charge as Stripe.Charge | null;
        return charge?.receipt_url ?? null;
      },
      log: (message, extra) => console.error(message, extra),
    });
    console.log(`webhook ${event.type} (${event.id}) : ${result}`);
    return new Response(result, { status: 200 });
  } catch (error) {
    // 500 : Stripe réessaiera automatiquement plus tard.
    console.error(`webhook ${event.type} (${event.id}) en erreur`, error);
    return new Response("Erreur de traitement", { status: 500 });
  }
};

export const config: Config = { path: "/api/stripe-webhook" };
