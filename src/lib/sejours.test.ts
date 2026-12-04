import { describe, expect, it } from "vitest";
import { creneauxParJour, heureAppel, lignes, paragraphes, parsePrix, prixSejour, slugify } from "./sejours";

describe("séjours", () => {
  it("regroupe les créneaux par jour, à l'heure de Paris", () => {
    const groupes = creneauxParJour([
      { id: "b", debut: "2026-12-05T18:00:00Z", duree_minutes: 15 },
      { id: "a", debut: "2026-12-05T17:00:00Z", duree_minutes: 15 },
      { id: "c", debut: "2026-12-05T23:30:00Z", duree_minutes: 15 }, // 0 h 30 le dimanche à Paris
    ]);
    expect(groupes.map((g) => [g.jour, g.creneaux.map((c) => c.id)])).toEqual([
      ["samedi 5 décembre", ["a", "b"]],
      ["dimanche 6 décembre", ["c"]],
    ]);
    expect(heureAppel("2026-12-05T17:00:00Z")).toBe("18 h 00");
  });

  it("lit les prix saisis à la française", () => {
    expect(parsePrix("1 250")).toBe(125000);
    expect(parsePrix("890,50 €")).toBe(89050);
    expect(parsePrix("")).toBeNull();
    expect(parsePrix("abc")).toBeNaN();
    expect(prixSejour(69000).replace(/\s/g, " ")).toBe("690 €");
    expect(prixSejour(125050).replace(/\s/g, " ")).toBe("1 250,50 €");
  });

  it("découpe lignes et paragraphes, fabrique les adresses", () => {
    expect(lignes("- Petit-déjeuner servi\n\n• Navette")).toEqual(["Petit-déjeuner servi", "Navette"]);
    expect(paragraphes("Un.\n\nDeux.\n  \n")).toEqual(["Un.", "Deux."]);
    expect(slugify("Séjour à Paris !")).toBe("sejour-a-paris");
  });
});

describe("réservation", () => {
  it("acompte arrondi à l'euro, places prises", async () => {
    const { acompteDe, placesPrises } = await import("./sejours");
    expect(acompteDe(159000, 30)).toBe(47700);
    expect(acompteDe(99050, 30)).toBe(29700);
    const prises = placesPrises([
      { chambre_id: "a", statut: "acompte" },
      { chambre_id: "a", statut: "payee" },
      { chambre_id: "a", statut: "annulee" },
      { chambre_id: "b", statut: "invitee" },
    ]);
    expect([...prises]).toEqual([["a", 2]]);
  });

  it("date limite et minimum de participants", async () => {
    const { bilanInscriptions, dateLongue, inscriptionsCloses, participantsInscrits } = await import("./sejours");
    expect(dateLongue("2027-01-15")).toBe("15 janvier 2027");
    // Ouvertes jusqu'au soir de la date limite, heure de Paris.
    expect(inscriptionsCloses(null)).toBe(false);
    expect(inscriptionsCloses("2027-01-15", new Date("2027-01-15T22:30:00Z"))).toBe(false); // 23 h 30 à Paris
    expect(inscriptionsCloses("2027-01-15", new Date("2027-01-15T23:30:00Z"))).toBe(true); // 0 h 30 le 16
    const resas = [
      { statut: "acompte" as const, duo: true },
      { statut: "payee" as const },
      { statut: "invitee" as const },
      { statut: "annulee" as const },
    ];
    expect(participantsInscrits(resas)).toBe(3);
    const apres = new Date("2027-01-20T12:00:00Z");
    expect(bilanInscriptions({ date_limite_inscription: "2027-01-15", participants_min: 6, annule_le: null }, resas, apres)).toEqual({
      inscrits: 3,
      closes: true,
      atteint: false,
      aAnnuler: true,
    });
    expect(bilanInscriptions({ date_limite_inscription: "2027-01-15", participants_min: 3, annule_le: null }, resas, apres).aAnnuler).toBe(false);
    expect(bilanInscriptions({ date_limite_inscription: "2027-01-15", participants_min: 6, annule_le: "2027-01-16" }, resas, apres).aAnnuler).toBe(false);
  });

  it("séjour confirmé : minimum atteint et pas annulé", async () => {
    const { sejourConfirme } = await import("./sejours");
    expect(sejourConfirme({ participants_min: null, annule_le: null }, 1)).toBe(true);
    expect(sejourConfirme({ participants_min: 6, annule_le: null }, 5)).toBe(false);
    expect(sejourConfirme({ participants_min: 6, annule_le: null }, 6)).toBe(true);
    expect(sejourConfirme({ participants_min: 6, annule_le: "2027-01-16" }, 8)).toBe(false);
  });

  it("liste prioritaire : 48 h d'avance, adresses nettoyées", async () => {
    const { emailListe, phaseInscriptions } = await import("./sejours");
    const ouverture = "2027-01-10T18:00:00Z";
    expect(phaseInscriptions(null).phase).toBe("tous");
    expect(phaseInscriptions(ouverture, new Date("2027-01-10T17:00:00Z")).phase).toBe("avant");
    expect(phaseInscriptions(ouverture, new Date("2027-01-12T17:59:00Z")).phase).toBe("prioritaire");
    expect(phaseInscriptions(ouverture, new Date("2027-01-12T18:00:00Z"))).toEqual({ phase: "tous", ouvertATous: "2027-01-12T18:00:00.000Z" });
    expect(emailListe(" Ana@Example.com\nleo@example.com, ana@example.com ; pas-une-adresse")).toEqual(["ana@example.com", "leo@example.com"]);
  });

  it("offre Duo : deux places prises, capacité par défaut de deux", async () => {
    const { capaciteChambre, chambreReservee, placesPrises } = await import("./sejours");
    const prises = placesPrises([
      { chambre_id: "a", statut: "acompte", duo: true },
      { chambre_id: "a", statut: "payee" },
    ]);
    expect(prises.get("a")).toBe(3);
    expect(capaciteChambre({ places: null, prix_duo_cents: null })).toBe(1);
    expect(capaciteChambre({ places: null, prix_duo_cents: 160000 })).toBe(2);
    expect(capaciteChambre({ places: 4, prix_duo_cents: 160000 })).toBe(4);
    expect(chambreReservee({ chambre_nom: "Suite", duo: true })).toBe("Suite · Duo");
    expect(chambreReservee({ chambre_nom: "Suite", duo: false })).toBe("Suite");
  });

  it("règle d'annulation : 4 paliers (45 / 30 / 23 jours)", async () => {
    const { remboursementAnnulation, PALIERS_ANNULATION } = await import("./sejours");
    const debut = "2027-03-01";
    // `n` jours entiers avant le premier jour du séjour.
    const avant = (n: number) => new Date(new Date(`${debut}T00:00:00`).getTime() - n * 86_400_000 - 3600_000);
    const r = { acompte_cents: 30000, montant_paye_cents: 100000, acompte_rembourse_cents: 0, solde_rembourse_cents: 0 };
    const montant = (n: number, x = r) => remboursementAnnulation(x, debut, avant(n))!.montant;

    expect(remboursementAnnulation(r, null)).toBeNull();
    expect(remboursementAnnulation(r, debut, avant(46))).toEqual({ jours: 46, montant: 100000 }); // plus de 45 jours : tout
    expect(montant(45)).toBe(85000); // de 45 à 30 jours : tout sauf la moitié de l'acompte
    expect(montant(30)).toBe(85000);
    expect(montant(29)).toBe(70000); // de 29 à 23 jours : l'acompte est conservé
    expect(montant(23)).toBe(70000);
    expect(montant(22)).toBe(0); // 22 jours ou moins : rien
    expect(montant(0)).toBe(0);
    // Seul l'acompte payé : la moitié revient entre 45 et 30 jours, rien ensuite.
    const acompteSeul = { ...r, montant_paye_cents: 30000 };
    expect(montant(40, acompteSeul)).toBe(15000);
    expect(montant(25, acompteSeul)).toBe(0);
    // Ce qui a déjà été remboursé est déduit.
    expect(montant(46, { ...r, solde_rembourse_cents: 70000 })).toBe(30000);

    expect(PALIERS_ANNULATION).toEqual([
      "Plus de 45 jours avant le début du séjour : remboursement intégral.",
      "Entre 45 et 30 jours avant : tout est remboursé, sauf la moitié de l'acompte.",
      "Entre 29 et 23 jours avant : l'acompte est conservé, le solde déjà versé est remboursé.",
      "22 jours avant ou moins : aucun remboursement (la cession de votre place reste possible).",
    ]);
  });

  it("solde 30 jours avant ; paiement intégral en deçà", async () => {
    const { dateLimiteSolde, paiementIntegral } = await import("./sejours");
    expect(dateLimiteSolde(null)).toBeNull();
    expect(dateLimiteSolde("2027-03-01")).toBe("2027-01-30");
    expect(dateLimiteSolde("2027-02-12")).toBe("2027-01-13");
    expect(paiementIntegral(null)).toBe(false);
    expect(paiementIntegral("2027-03-01", new Date("2027-01-29T12:00:00"))).toBe(false); // 30 jours avant
    expect(paiementIntegral("2027-03-01", new Date("2027-01-30T12:00:00"))).toBe(true); // 29 jours avant
  });
});
