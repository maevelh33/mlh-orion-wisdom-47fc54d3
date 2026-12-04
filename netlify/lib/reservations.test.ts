// @vitest-environment node
import type Stripe from "stripe";
import { describe, expect, it } from "vitest";
import type { ReservationRow } from "../../src/lib/sejours";
import type { Email } from "./email";
import type { SupabaseClient } from "@supabase/supabase-js";
import { annulerSejour, buildSejourCheckoutParams, etatDe, handleSejourRefund, handleSejourSession, type SejourDeps } from "./reservations";

const base: ReservationRow = {
  id: "res-1",
  sejour_id: "chalet",
  demande_id: "d1",
  user_id: null,
  email: "ana@example.com",
  prenom: "Ana",
  nom: "Lima",
  token: "t".repeat(32),
  expire_le: "2026-12-10T00:00:00Z",
  statut: "invitee",
  chambre_id: null,
  chambre_nom: null,
  prix_cents: null,
  duo: false,
  acompte_cents: null,
  montant_paye_cents: 0,
  acompte_rembourse_cents: 0,
  solde_rembourse_cents: 0,
  acompte_session_id: null,
  acompte_payment_intent_id: null,
  solde_session_id: null,
  solde_payment_intent_id: null,
  acompte_paye_le: null,
  solde_paye_le: null,
  solde_demande_le: null,
  created_at: "2026-12-01T00:00:00Z",
};

const deps = (row: ReservationRow) => {
  const sent: Email[] = [];
  const state = { row: { ...row } };
  const d: SejourDeps = {
    repo: {
      getReservation: async () => state.row,
      findByPaymentIntent: async (pi) => (pi === state.row.acompte_payment_intent_id || pi === state.row.solde_payment_intent_id ? state.row : null),
      update: async (_id, patch) => (state.row = { ...state.row, ...patch }),
      getSejour: async () => ({ titre: "Séjour dans un Chalet", date_debut: "2027-03-01" }),
      adminEmails: async () => ["maeve@mlhorion.com"],
    },
    mailer: async (m) => void sent.push(m),
    site: "https://mlhorion.com",
    log: () => {},
  };
  return { d, sent, state };
};

const sessionEvent = (id: string, part: "acompte" | "solde", amount: number, extra: Record<string, string> = {}) =>
  ({
    type: "checkout.session.completed",
    data: {
      object: {
        id,
        payment_status: "paid",
        amount_total: amount,
        payment_intent: `pi_${id}`,
        metadata: { kind: "sejour", reservation_id: "res-1", part, chambre_id: "suite", chambre_nom: "Suite", prix_cents: "159000", acompte_cents: "47700", ...extra },
      },
    },
  }) as unknown as Stripe.Event;

describe("réservation de séjour", () => {
  it("l'invitation expire après sa date limite", () => {
    expect(etatDe(base, new Date("2026-12-09T00:00:00Z"))).toBe("choisir");
    expect(etatDe(base, new Date("2026-12-11T00:00:00Z"))).toBe("expiree");
    expect(etatDe({ ...base, statut: "acompte" }, new Date("2027-01-01"))).toBe("acompte");
  });

  it("paramètres Stripe : montant serveur, retour sur la page personnelle, métadonnées", () => {
    const p = buildSejourCheckoutParams({
      reservation: base,
      sejourTitre: "Séjour dans un Chalet",
      part: "acompte",
      chambre: { id: "suite", nom: "Suite" },
      montant: 47700,
      prix: 159000,
      acompte: 47700,
      site: "https://mlhorion.com",
    });
    expect(p.line_items![0].price_data!.unit_amount).toBe(47700);
    expect(p.line_items![0].price_data!.product_data!.name).toBe("Acompte — Séjour dans un Chalet");
    expect(p.customer_email).toBe("ana@example.com");
    expect(p.success_url).toBe(`https://mlhorion.com/sejours/reserver/${base.token}?paiement=ok`);
    expect(p.metadata).toMatchObject({ kind: "sejour", reservation_id: "res-1", part: "acompte", prix_cents: "159000" });
  });

  it("acompte puis solde : statuts, montants et e-mails, sans doublon", async () => {
    const { d, sent, state } = deps(base);
    expect(await handleSejourSession(sessionEvent("cs_1", "acompte", 47700), d)).toBe("réservation res-1 : acompte");
    expect(state.row).toMatchObject({ statut: "acompte", chambre_nom: "Suite", prix_cents: 159000, montant_paye_cents: 47700, acompte_payment_intent_id: "pi_cs_1" });
    expect(sent.map((m) => m.subject)).toEqual(["Votre place est réservée — Séjour dans un Chalet", "Acompte reçu : Ana Lima — Séjour dans un Chalet"]);
    expect(sent[0].html).toContain("Il restera un solde de");
    // Date limite du solde (séjour le 1er mars 2027 → 30 jours avant) et paliers d'annulation.
    expect(sent[0].html).toContain("30 janvier 2027");
    expect(sent[0].html).toContain("Plus de 45 jours avant le début du séjour : remboursement intégral.");
    expect(sent[0].html.replace(/\s/g, " ")).toContain("1 113 €");

    // Stripe renvoie le même événement : rien ne change, aucun e-mail.
    expect(await handleSejourSession(sessionEvent("cs_1", "acompte", 47700), d)).toBe("déjà enregistré");
    expect(sent).toHaveLength(2);

    expect(await handleSejourSession(sessionEvent("cs_2", "solde", 111300), d)).toBe("réservation res-1 : payee");
    expect(state.row).toMatchObject({ statut: "payee", montant_paye_cents: 159000 });
    expect(sent[2].subject).toBe("Tout est réglé — Séjour dans un Chalet");
  });

  it("ignore un paiement non abouti, enregistre un remboursement partiel", async () => {
    const { d, state } = deps({ ...base, statut: "acompte", acompte_payment_intent_id: "pi_a", montant_paye_cents: 47700, prix_cents: 159000, acompte_cents: 47700 });
    const pending = sessionEvent("cs_3", "solde", 111300);
    (pending.data.object as { payment_status: string }).payment_status = "unpaid";
    expect(await handleSejourSession(pending, d)).toMatch(/non abouti/);

    const charge = { payment_intent: "pi_a", amount_refunded: 23850, amount: 47700 } as unknown as Stripe.Charge;
    expect(await handleSejourRefund(charge, d)).toBe("réservation res-1 : remboursement enregistré");
    expect(state.row.acompte_rembourse_cents).toBe(23850);
    expect(await handleSejourRefund(charge, d)).toBe("déjà enregistré");
    expect(await handleSejourRefund({ payment_intent: "pi_autre" } as unknown as Stripe.Charge, d)).toBeNull();
  });
});

describe("offre Duo", () => {
  it("le paiement en duo garde le prix pour deux", async () => {
    const p = buildSejourCheckoutParams({
      reservation: base,
      sejourTitre: "Séjour dans un Chalet",
      part: "acompte",
      chambre: { id: "suite", nom: "Suite" },
      duo: true,
      montant: 48000,
      prix: 160000,
      acompte: 48000,
      site: "https://mlhorion.com",
    });
    expect(p.metadata).toMatchObject({ duo: "1", prix_cents: "160000" });
    expect(p.line_items![0].price_data!.product_data!.description).toContain("pour deux personnes");

    const { d, state } = deps(base);
    const event = {
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_duo",
          payment_status: "paid",
          amount_total: 48000,
          payment_intent: "pi_duo",
          metadata: p.metadata,
        },
      },
    } as unknown as Stripe.Event;
    await handleSejourSession(event, d);
    expect(state.row).toMatchObject({ statut: "acompte", duo: true, prix_cents: 160000, montant_paye_cents: 48000 });
  });
});

describe("annulation du séjour (minimum non atteint)", () => {
  it("rembourse tout ce qui reste sur chaque paiement, annule et prévient chacun", async () => {
    const resas: ReservationRow[] = [
      { ...base, id: "r1", statut: "payee", acompte_payment_intent_id: "pi_a1", solde_payment_intent_id: "pi_s1", montant_paye_cents: 159000, acompte_cents: 47700, prix_cents: 159000, chambre_nom: "Suite" },
      { ...base, id: "r2", email: "leo@example.com", statut: "acompte", acompte_payment_intent_id: "pi_a2", montant_paye_cents: 20700, acompte_cents: 20700 },
      { ...base, id: "r3", email: "zoe@example.com", statut: "invitee" },
    ];
    const updates: { table: string; patch: Record<string, unknown> }[] = [];
    const db = {
      from: (table: string) => {
        let patch: Record<string, unknown> | null = null;
        const q = {
          select: () => q,
          eq: () => q,
          neq: () => q,
          update: (p: Record<string, unknown>) => ((patch = p), q),
          maybeSingle: async () => ({ data: { id: "chalet", titre: "Séjour dans un Chalet" }, error: null }),
          then: (resolve: (v: unknown) => void) => {
            if (patch) updates.push({ table, patch });
            resolve({ data: patch ? null : resas, error: null });
          },
        };
        return q;
      },
    } as unknown as SupabaseClient;
    // pi_a1 déjà remboursé en partie (10 000) : seul le reste part.
    const charges: Record<string, { amount: number; amount_refunded: number }> = {
      pi_a1: { amount: 47700, amount_refunded: 10000 },
      pi_s1: { amount: 111300, amount_refunded: 0 },
      pi_a2: { amount: 20700, amount_refunded: 0 },
    };
    const refunds: string[] = [];
    const stripe = {
      paymentIntents: { retrieve: async (pi: string) => ({ latest_charge: charges[pi] }) },
      refunds: { create: async (p: { payment_intent: string }) => void refunds.push(p.payment_intent) },
    } as unknown as Stripe;
    const sent: Email[] = [];

    const res = await annulerSejour(db, stripe, async (m) => void sent.push(m), "chalet", "https://mlhorion.com");

    expect(res).toEqual({ rembourses: 2, erreurs: [] });
    expect(refunds).toEqual(["pi_a1", "pi_s1", "pi_a2"]);
    expect(updates.filter((u) => u.table === "sejour_reservations").map((u) => u.patch)).toEqual([{ statut: "annulee" }, { statut: "annulee" }, { statut: "annulee" }]);
    expect(updates.find((u) => u.table === "sejours")!.patch).toMatchObject({ publie: false, annule_le: expect.any(String) });
    expect(sent.map((m) => m.to)).toEqual(["ana@example.com", "leo@example.com"]);
    expect(sent[0].html.replace(/\s/g, " ")).toContain("1 490 €") // 37 700 + 111 300;
  });
});
