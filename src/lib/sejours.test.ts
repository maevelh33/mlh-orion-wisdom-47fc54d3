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
