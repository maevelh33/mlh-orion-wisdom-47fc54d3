// @vitest-environment node
// Séjours Orion : le public ne voit que ce qui est confirmé ; les demandes d'appel restent privées.
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { startDatabase } from "./database";

const ADMIN = "00000000-0000-0000-0000-00000000000a";
const CLIENT = "00000000-0000-0000-0000-0000000000c1";

let db: PGlite;
let asUser: Awaited<ReturnType<typeof startDatabase>>["asUser"];

type Detail = {
  lieu: string | null;
  dates: string | null;
  photos: { path: string; confirmee: boolean; legende: string | null }[];
  chambres: { nom: string; vip: boolean; complete: boolean; confirmee: boolean; prix_cents: number | null; prix_duo_cents: number | null; description: string | null }[];
  activites: { moment: string; titre: string | null; confirmee: boolean }[];
};

const detail = async (uid: string | null, id: string) =>
  ((await asUser<{ d: Detail | null }>(uid, "select public.sejour_detail($1) as d", [id]))[0]).d;

beforeAll(async () => {
  ({ db, asUser } = await startDatabase());
  await db.query(`insert into auth.users (id, email) values ($1, 'admin@mlhorion.com'), ($2, 'client@example.com')`, [ADMIN, CLIENT]);
  await db.query(`update public.profiles set is_admin = true where id = $1`, [ADMIN]);
});

describe("migration séjours", () => {
  it("crée les sept séjours, le chalet ouvert en premier", async () => {
    const liste = await asUser<{ id: string; titre: string; statut: string }>(null, "select id, titre, statut from public.sejours_liste()");
    expect(liste).toHaveLength(7);
    expect(liste[0]).toEqual({ id: "chalet", titre: "Séjour dans un Chalet", statut: "ouvert" });
  });

  it("masque les prix, le lieu et les activités tant qu'ils ne sont pas confirmés", async () => {
    await asUser(ADMIN, "update public.sejours set lieu = 'Megève', dates = '12-15 février 2027' where id = 'chalet'");
    await asUser(ADMIN, "update public.sejour_chambres set prix_cents = 90000, prix_duo_cents = 160000, description = 'Vue sur les pistes' where sejour_id = 'chalet'");
    const avant = await detail(null, "chalet");
    expect(avant!.chambres.every((c) => c.prix_duo_cents === null)).toBe(true);
    expect(avant!.lieu).toBeNull();
    expect(avant!.dates).toBeNull();
    expect(avant!.chambres.map((c) => [c.nom, c.vip, c.prix_cents, c.description])).toEqual([
      ["Chambre partagée", false, null, null],
      ["Chambre privée", false, null, null],
      ["Suite", true, null, null],
    ]);
    expect(avant!.activites[0]).toEqual({ id: expect.any(String), moment: "Jour 1 · soir", titre: null, description: null, confirmee: false });

    await asUser(ADMIN, "update public.sejours set lieu_confirme = true where id = 'chalet'");
    await asUser(ADMIN, "update public.sejour_chambres set confirmee = true where nom = 'Suite'");
    await asUser(ADMIN, "update public.sejour_activites set confirmee = true where moment = 'Jour 1 · soir'");
    const apres = await detail(CLIENT, "chalet");
    expect(apres!.lieu).toBe("Megève");
    await asUser(ADMIN, "update public.sejours set date_limite_inscription = '2027-01-15', participants_min = 6 where id = 'chalet'");
    await asUser(ADMIN, "update public.sejours set whatsapp_url = 'https://chat.whatsapp.com/secret' where id = 'chalet'");
    const public_ = await detail(null, "chalet");
    expect(public_).toMatchObject({ date_limite_inscription: "2027-01-15", participants_min: 6 });
    expect(JSON.stringify(public_)).not.toContain("whatsapp"); // le lien du groupe ne sort jamais au public
    expect(apres!.dates).toBeNull();
    expect(apres!.chambres.find((c) => c.nom === "Suite")).toMatchObject({ prix_cents: 90000, prix_duo_cents: 160000, description: "Vue sur les pistes", confirmee: true });
    expect(apres!.chambres.find((c) => c.nom === "Chambre privée")!.prix_cents).toBeNull();
    expect(apres!.activites[0].titre).toBe("Dîner d'accueil et premier cercle de conversation");
  });

  it("la première photo sert de couverture ; un séjour non publié disparaît", async () => {
    await asUser(ADMIN, "insert into public.sejour_photos (sejour_id, position, path, legende) values ('paris', 2, 'paris/b.jpg', 'Salon'), ('paris', 1, 'paris/a.jpg', 'Façade')");
    const paris = (await asUser<{ couverture: string; couverture_confirmee: boolean }>(null, "select couverture, couverture_confirmee from public.sejours_liste() where id = 'paris'"))[0];
    expect(paris).toEqual({ couverture: "paris/a.jpg", couverture_confirmee: false });
    expect((await detail(ADMIN, "paris"))!.photos.map((p) => [p.path, p.legende])).toEqual([["paris/a.jpg", null], ["paris/b.jpg", null]]);

    // Séjour à venir (inscriptions fermées) : page invisible, sauf en aperçu pour l'administratrice.
    expect(await detail(CLIENT, "chateau")).toBeNull();
    expect((await detail(ADMIN, "chateau")) as unknown as { titre: string }).toMatchObject({ titre: "Séjour au Château" });
    await asUser(ADMIN, "update public.sejours set statut = 'complet' where id = 'chateau'");
    expect(await detail(null, "chateau")).not.toBeNull();

    await asUser(ADMIN, "update public.sejours set publie = false where id = 'lyon'");
    expect(await detail(ADMIN, "lyon")).toBeNull();
    expect(await asUser(null, "select id from public.sejours_liste() where id = 'lyon'")).toEqual([]);
  });

  it("les tables ne se lisent ni ne se modifient directement, sauf par l'administratrice", async () => {
    expect(await asUser(CLIENT, "select id from public.sejour_chambres")).toEqual([]);
    expect(await asUser(null, "select id from public.sejours")).toEqual([]);
    await expect(asUser(CLIENT, "insert into public.sejour_activites (sejour_id, titre) values ('chalet', 'x')")).rejects.toThrow(/row-level security/);
    expect(await asUser(ADMIN, "select id from public.sejour_chambres")).toHaveLength(3);
  });

  it("les créneaux libres ne révèlent rien des demandes, qui restent privées", async () => {
    await db.query(`insert into public.appel_creneaux (debut) values (now() + interval '1 day'), (now() + interval '2 days'), (now() + interval '1 hour'), (now() - interval '1 day')`);
    // Le serveur enregistre une demande sur le créneau de demain.
    const [demain] = (await db.query<{ id: string }>("select id from public.appel_creneaux where debut > now() + interval '20 hours' order by debut limit 1")).rows;
    await db.query(`insert into public.appel_demandes (sejour_id, prenom, nom, email, telephone, creneau_id) values ('chalet', 'Ana', 'Lima', 'ana@example.com', '0600000000', $1)`, [demain.id]);

    const libres = await asUser<{ id: string }>(null, "select id from public.creneaux_libres()");
    expect(libres).toHaveLength(1); // ni le créneau réservé, ni celui dans 1 h, ni le passé
    expect(libres[0].id).not.toBe(demain.id);

    expect(await asUser(CLIENT, "select * from public.appel_demandes")).toEqual([]);
    expect(await asUser(null, "select * from public.appel_creneaux")).toEqual([]);
    expect(await asUser(ADMIN, "select prenom, statut from public.appel_demandes")).toEqual([{ prenom: "Ana", statut: "a_appeler" }]);

    // Un créneau ne peut être pris deux fois ; une demande annulée le libère.
    await expect(
      db.query(`insert into public.appel_demandes (prenom, nom, email, telephone, creneau_id) values ('B', 'C', 'b@example.com', '0600000001', $1)`, [demain.id]),
    ).rejects.toThrow(/duplicate key/);
    await asUser(ADMIN, "update public.appel_demandes set statut = 'annule', creneau_id = null");
    expect(await asUser(null, "select id from public.creneaux_libres()")).toHaveLength(2);
  });
});

describe("réservations de séjour", () => {
  it("chacun ne voit que ses réservations ; rattachées au compte créé avec le même e-mail", async () => {
    const NOUVEAU = "00000000-0000-0000-0000-0000000000d1";
    await db.query(
      `insert into public.sejour_reservations (sejour_id, email, prenom, nom, token, expire_le) values
        ('chalet', 'Nouvelle@Example.com', 'Nina', 'N', 'tok-nina-0000000000000000000', now() + interval '3 days'),
        ('chalet', 'autre@example.com', 'Paul', 'P', 'tok-paul-0000000000000000000', now() + interval '3 days')`,
    );
    await db.query(`insert into auth.users (id, email) values ($1, 'nouvelle@example.com')`, [NOUVEAU]);
    expect(await asUser(NOUVEAU, "select prenom from public.sejour_reservations")).toEqual([{ prenom: "Nina" }]);
    expect(await asUser(CLIENT, "select prenom from public.sejour_reservations")).toEqual([]);
    expect(await asUser(ADMIN, "select prenom from public.sejour_reservations")).toHaveLength(2);
    await expect(asUser(NOUVEAU, "update public.sejour_reservations set statut = 'payee'")).resolves.toEqual([]);
    expect((await db.query<{ statut: string }>("select statut from public.sejour_reservations where prenom = 'Nina'")).rows[0].statut).toBe("invitee");
  });

  it("une chambre est complète si elle est cochée, ou si toutes ses places sont réservées", async () => {
    const chambre = async (nom: string) => (await detail(null, "chalet"))!.chambres.find((c) => c.nom === nom)!;
    const [{ id }] = (
      await db.query<{ id: string }>(
        `insert into public.sejour_chambres (sejour_id, position, nom, places, prix_cents, confirmee) values ('chalet', 9, 'Chambre test', 2, 100000, true) returning id`,
      )
    ).rows;
    expect((await chambre("Chambre test")).complete).toBe(false);

    // Seule l'administratrice peut la marquer complète.
    await asUser(CLIENT, `update public.sejour_chambres set complete = true where id = $1`, [id]);
    expect((await chambre("Chambre test")).complete).toBe(false);
    await asUser(ADMIN, `update public.sejour_chambres set complete = true where id = $1`, [id]);
    expect((await chambre("Chambre test")).complete).toBe(true);

    // Sans la case : complète dès que ses deux places sont payées (un duo compte pour deux).
    await db.query(`update public.sejour_chambres set complete = false where id = $1`, [id]);
    await db.query(
      `insert into public.sejour_reservations (sejour_id, email, prenom, nom, token, expire_le, chambre_id, statut, duo)
       values ('chalet', 'duo@example.com', 'Duo', 'D', 'tok-duo-00000000000000000000', now() + interval '3 days', $1, 'invitee', true)`,
      [id],
    );
    expect((await chambre("Chambre test")).complete).toBe(false);
    await db.query(`update public.sejour_reservations set statut = 'acompte' where email = 'duo@example.com'`);
    expect((await chambre("Chambre test")).complete).toBe(true);

    await db.query(`delete from public.sejour_reservations where email = 'duo@example.com'`);
    await db.query(`delete from public.sejour_chambres where id = $1`, [id]);
  });

  it("acompte de 30 % par défaut, réglable entre 1 et 100 %", async () => {
    expect((await db.query<{ acompte_pourcent: number }>("select acompte_pourcent from public.sejours where id = 'chalet'")).rows[0].acompte_pourcent).toBe(30);
    await expect(db.query("update public.sejours set acompte_pourcent = 0 where id = 'chalet'")).rejects.toThrow(/check/);
  });
});

describe("espace personnel : mes séjours", () => {
  type Mes = {
    prioritaire: boolean;
    reservations: { statut: string; token: string | null; paye_cents: number; sejour: { titre: string; confirme: boolean; whatsapp: string | null } }[];
    appels: Record<string, unknown>[];
  };
  const mes = async (uid: string | null) => ((await asUser<{ m: Mes }>(uid, "select public.mes_sejours() as m"))[0]).m;

  it("montre ses réservations et ses appels, jamais le suivi privé ni le groupe avant confirmation", async () => {
    const LOU = "00000000-0000-0000-0000-0000000000e1";
    await db.query(`insert into auth.users (id, email) values ($1, 'lou@example.com')`, [LOU]);
    await db.query("update public.sejours set participants_min = 3, whatsapp_url = 'https://chat.whatsapp.com/groupe', date_debut = '2027-03-01' where id = 'chalet'");
    await db.query(
      `insert into public.appel_demandes (sejour_id, prenom, nom, email, telephone, statut, notes, appel_le) values
        ('chalet', 'Lou', 'L', 'LOU@example.com', '0600000002', 'non_retenu', 'note privée', now() - interval '1 day'),
        ('lyon', 'Lou', 'L', 'lou@example.com', '0600000002', 'a_appeler', '', now() + interval '2 days')`,
    );
    await db.query(
      `insert into public.sejour_reservations (sejour_id, email, prenom, nom, token, expire_le, statut, duo, montant_paye_cents)
        values ('chalet', 'lou@example.com', 'Lou', 'L', 'tok-lou-00000000000000000000', now(), 'acompte', false, 20700)`,
    );

    const avant = await mes(LOU);
    expect(avant.reservations).toHaveLength(1);
    expect(avant.reservations[0]).toMatchObject({ statut: "acompte", paye_cents: 20700, sejour: { titre: "Séjour dans un Chalet", date_debut: "2027-03-01", confirme: false, whatsapp: null } });
    expect(avant.appels).toEqual([expect.objectContaining({ sejour_id: "lyon", etat: "prevu" })]);
    expect(JSON.stringify(avant)).not.toMatch(/non_retenu|note privée|0600000002/);

    // Un duo de plus : 3 inscrits, le séjour est confirmé et le groupe apparaît.
    await db.query(
      `insert into public.sejour_reservations (sejour_id, email, prenom, nom, token, expire_le, statut, duo)
        values ('chalet', 'duo@example.com', 'D', 'D', 'tok-duo-00000000000000000000', now(), 'payee', true)`,
    );
    expect((await mes(LOU)).reservations[0].sejour).toMatchObject({ confirme: true, whatsapp: "https://chat.whatsapp.com/groupe" });

    expect(await mes(CLIENT)).toEqual({ prioritaire: false, reservations: [], appels: [] });
    expect(await mes(null)).toEqual({ prioritaire: false, reservations: [], appels: [] });
  });

  it("liste prioritaire : visible de l'administratrice seule, signalée à la personne dans son espace", async () => {
    await asUser(ADMIN, "insert into public.liste_prioritaire (email) values ('client@example.com')");
    expect((await mes(CLIENT)).prioritaire).toBe(true);
    expect(await asUser(CLIENT, "select email from public.liste_prioritaire")).toEqual([]);
    await expect(asUser(CLIENT, "insert into public.liste_prioritaire (email) values ('moi@example.com')")).rejects.toThrow(/row-level security/);
    await expect(db.query("insert into public.liste_prioritaire (email) values ('Majuscule@Example.com')")).rejects.toThrow(/check/);
  });
});
