// @vitest-environment node
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { DemandeRefusee, enregistrerDemande, formatAppel, validerDemande, type DemandeAppel } from "./appels";
import type { Email } from "./email";

const CRENEAU = "11111111-2222-4333-8444-555555555555";
const valide = {
  sejourId: "chalet",
  prenom: "  Ana ",
  nom: "Lima",
  email: "Ana@Example.com",
  telephone: "06 12 34 56 78",
  message: "Y a-t-il une cheminée ?",
  creneauId: CRENEAU,
  consentement: true,
};

describe("validerDemande", () => {
  it("nettoie une demande valide", () => {
    expect(validerDemande(valide)).toEqual({
      demande: { sejourId: "chalet", prenom: "Ana", nom: "Lima", email: "ana@example.com", telephone: "06 12 34 56 78", message: "Y a-t-il une cheminée ?", creneauId: CRENEAU, disponibilites: "" },
    });
  });

  it("refuse les demandes incomplètes ou suspectes", () => {
    const err = (patch: Record<string, unknown>) => (validerDemande({ ...valide, ...patch }) as { error?: string }).error;
    expect(err({ nom: "" })).toMatch(/prénom et votre nom/);
    expect(err({ email: "ana@" })).toMatch(/e-mail/);
    expect(err({ telephone: "0612" })).toMatch(/téléphone/);
    expect(err({ telephone: "06 12 ab 56 78" })).toMatch(/téléphone/);
    expect(err({ consentement: false })).toMatch(/accepter/);
    expect(err({ creneauId: null })).toMatch(/créneau/);
    expect(err({ site: "http://spam" })).toBe("Demande refusée.");
    expect(err({ sejourId: undefined })).toBe("Séjour introuvable.");
    expect(err({ creneauId: null, disponibilites: "En semaine après 18 h" })).toBeUndefined();
  });
});

it("formatAppel affiche l'heure de Paris", () => {
  expect(formatAppel("2026-12-05T17:00:00Z")).toBe("samedi 5 décembre à 18 h 00 (heure de Paris)");
});

/** Imitation minimale de Supabase pour les tables utilisées. */
const fakeDb = (opts: { libres: { id: string; debut: string }[]; insertError?: { code: string; message: string }; statut?: string; dateLimite?: string; ouverture?: string; prioritaires?: string[] }) => {
  const inserted: Record<string, unknown>[] = [];
  const db = {
    rpc: async () => ({ data: opts.libres, error: null }),
    from: (table: string) => {
      let email = "";
      const q = {
        select: () => q,
        eq: (_col: string, v: string) => ((email = v), q),
        maybeSingle: async () => ({
          data:
            table === "sejours"
              ? { titre: "Séjour dans un Chalet", statut: opts.statut ?? "ouvert", publie: true, date_limite_inscription: opts.dateLimite ?? null, ouverture_inscriptions: opts.ouverture ?? null }
              : table === "liste_prioritaire" && opts.prioritaires?.includes(email)
                ? { email }
                : null,
        }),
        insert: async (row: Record<string, unknown>) => {
          if (opts.insertError) return { error: opts.insertError };
          inserted.push(row);
          return { error: null };
        },
        then: (resolve: (v: unknown) => void) => resolve({ data: table === "profiles" ? [{ email: "maeve@mlhorion.com" }] : [] }),
      };
      return q;
    },
  } as unknown as SupabaseClient;
  return { db, inserted };
};

describe("enregistrerDemande", () => {
  const demande = (validerDemande(valide) as { demande: DemandeAppel }).demande;

  it("enregistre la demande avec la date de l'appel et envoie les deux e-mails", async () => {
    const { db, inserted } = fakeDb({ libres: [{ id: CRENEAU, debut: "2026-12-05T17:00:00Z" }] });
    const sent: Email[] = [];
    const res = await enregistrerDemande(db, async (m) => void sent.push(m), demande, "https://mlhorion.com");
    expect(res.quand).toBe("samedi 5 décembre à 18 h 00 (heure de Paris)");
    expect(inserted[0]).toMatchObject({ sejour_id: "chalet", email: "ana@example.com", creneau_id: CRENEAU, appel_le: "2026-12-05T17:00:00Z" });
    expect(sent.map((m) => m.to)).toEqual(["ana@example.com", "maeve@mlhorion.com"]);
    expect(sent[0].html).toContain("Je vous appellerai samedi 5 décembre à 18 h 00");
    expect(sent[0].html).toContain("séjour dans un Chalet");
    expect(sent[1].subject).toBe("Nouvel appel découverte : Ana Lima");
  });

  it("refuse un créneau déjà pris, avant ou pendant l'enregistrement", async () => {
    const pris = fakeDb({ libres: [] });
    await expect(enregistrerDemande(pris.db, async () => {}, demande, "")).rejects.toBeInstanceOf(DemandeRefusee);
    const course = fakeDb({ libres: [{ id: CRENEAU, debut: "2026-12-05T17:00:00Z" }], insertError: { code: "23505", message: "duplicate" } });
    await expect(enregistrerDemande(course.db, async () => {}, demande, "")).rejects.toMatchObject({ status: 409 });
  });

  it("refuse un séjour dont les inscriptions ne sont pas ouvertes", async () => {
    const { db, inserted } = fakeDb({ libres: [{ id: CRENEAU, debut: "2026-12-05T17:00:00Z" }], statut: "envisage" });
    await expect(enregistrerDemande(db, async () => {}, demande, "")).rejects.toMatchObject({ status: 403 });
    expect(inserted).toHaveLength(0);
  });

  it("refuse après la date limite d'inscription", async () => {
    const { db, inserted } = fakeDb({ libres: [{ id: CRENEAU, debut: "2026-12-05T17:00:00Z" }], dateLimite: "2020-01-15" });
    await expect(enregistrerDemande(db, async () => {}, demande, "https://mlhorion.com")).rejects.toThrow("closes depuis le 15 janvier 2020");
    expect(inserted).toHaveLength(0);
  });

  it("pendant 48 h après l'ouverture, seule la liste prioritaire peut réserver son appel", async () => {
    const ouverture = new Date(Date.now() - 3600_000).toISOString();
    const libres = [{ id: CRENEAU, debut: "2026-12-05T17:00:00Z" }];
    const refus = fakeDb({ libres, ouverture, prioritaires: [] });
    await expect(enregistrerDemande(refus.db, async () => {}, demande, "")).rejects.toThrow("réservées à la liste prioritaire");
    expect(refus.inserted).toHaveLength(0);

    const ok = fakeDb({ libres, ouverture, prioritaires: ["ana@example.com"] });
    await enregistrerDemande(ok.db, async () => {}, demande, "");
    expect(ok.inserted).toHaveLength(1);

    // Avant l'ouverture : personne ; 48 h après : tout le monde.
    const avant = fakeDb({ libres, ouverture: new Date(Date.now() + 3600_000).toISOString(), prioritaires: ["ana@example.com"] });
    await expect(enregistrerDemande(avant.db, async () => {}, demande, "")).rejects.toThrow("ouvrent le");
    const apres = fakeDb({ libres, ouverture: new Date(Date.now() - 49 * 3600_000).toISOString() });
    await enregistrerDemande(apres.db, async () => {}, demande, "");
    expect(apres.inserted).toHaveLength(1);
  });

  it("un e-mail qui échoue ne fait pas échouer la demande", async () => {
    const { db, inserted } = fakeDb({ libres: [{ id: CRENEAU, debut: "2026-12-05T17:00:00Z" }] });
    await expect(enregistrerDemande(db, async () => { throw new Error("Brevo 401"); }, demande, "")).resolves.toBeDefined();
    expect(inserted).toHaveLength(1);
  });
});
