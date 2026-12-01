// Contenu de l'espace « Séjours Orion » (page /sejours et bandeau de l'accueil).
// Pour ajouter, retirer ou modifier un séjour, il suffit de changer la liste `sejours`.
// Aucun prix ici : les tarifs sont réservés aux inscrits de la liste prioritaire.

/** Formulaire Google « liste prioritaire » : chaque bouton « Ça m'intéresse » y mène. */
export const LISTE_PRIORITAIRE_URL =
  "https://docs.google.com/forms/d/1vjUoZ9i-QixiClRw4Upn1-vR735kipqAjzWgc26OKSs/viewform";

export const signature = "Séjours, rencontres et conversations dans des lieux d'exception";

export type Sejour = {
  /** Identifiant court, sans espace. */
  slug: string;
  lieu: string;
  titre: string;
  format: string;
  saison: string;
  theme: string;
  description: string;
  /** « ouvert » met le séjour en avant comme prochain départ. */
  statut: "ouvert" | "envisage";
  /** Couleurs de l'image floutée (en attendant les photos du lieu). */
  ambiance: [string, string, string];
};

export const sejours: Sejour[] = [
  {
    slug: "chalet",
    lieu: "Montagne",
    titre: "La Montagne magique",
    format: "Long week-end ou semaine",
    saison: "Hiver 2027",
    theme: "Le temps, le silence, les grandes conversations au coin du feu",
    description:
      "Un chalet sous la neige, une cheminée, des lectures partagées et des soirées qui s'étirent. Le premier séjour Orion.",
    statut: "ouvert",
    ambiance: ["#dfe7ef", "#7d8fa6", "#4a3326"],
  },
  {
    slug: "chateau",
    lieu: "Val de Loire",
    titre: "Le Printemps des poètes",
    format: "Semaine",
    saison: "Printemps",
    theme: "La Renaissance, Ronsard, la beauté et l'éphémère",
    description: "Quelques jours dans un château, entre jardins, bibliothèque et longues promenades.",
    statut: "envisage",
    ambiance: ["#e9e1cf", "#8fa27a", "#5b6b4a"],
  },
  {
    slug: "cote-azur",
    lieu: "Côte d'Azur",
    titre: "Le Chemin de Nietzsche",
    format: "Semaine",
    saison: "Été",
    theme: "Le soleil, la volonté, la joie de penser",
    description: "Une villa face à la Méditerranée et le sentier d'Èze, là où Nietzsche a écrit une partie de Zarathoustra.",
    statut: "envisage",
    ambiance: ["#f6d9a8", "#e3a46b", "#2f6f8f"],
  },
  {
    slug: "normandie",
    lieu: "Normandie",
    titre: "Le Temps retrouvé",
    format: "Semaine",
    saison: "Automne",
    theme: "Proust, la mémoire, la mélancolie",
    description: "Une maison de bord de mer, les plages de Cabourg et la lumière de l'automne normand.",
    statut: "envisage",
    ambiance: ["#d9dcd6", "#9aa7a8", "#6b5a4a"],
  },
  {
    slug: "paris",
    lieu: "Paris",
    titre: "Le Salon",
    format: "Week-end",
    saison: "Toute l'année",
    theme: "Philosophie et littérature, dans l'esprit des salons",
    description: "Un appartement d'exception, des cafés littéraires et des maisons d'écrivains.",
    statut: "envisage",
    ambiance: ["#efe3cc", "#b59a6e", "#4b3a30"],
  },
  {
    slug: "bordeaux",
    lieu: "Bordeaux",
    titre: "De l'amitié",
    format: "Week-end",
    saison: "Toute l'année",
    theme: "Montaigne et La Boétie : littérature et psychologie",
    description: "Sur les pas de Montaigne, maire de Bordeaux, pour parler d'amitié et du rapport à soi.",
    statut: "envisage",
    ambiance: ["#eadbc8", "#a8736a", "#5e1f2c"],
  },
  {
    slug: "lyon",
    lieu: "Lyon",
    titre: "Le Banquet",
    format: "Week-end",
    saison: "Toute l'année",
    theme: "Rabelais, la table et le rire",
    description: "Dans la ville où Rabelais publia Pantagruel, le séjour le plus festif.",
    statut: "envisage",
    ambiance: ["#f2dcb5", "#c98b4e", "#6a2f22"],
  },
];

export const concept = [
  "Des week-ends ou des semaines dans de beaux lieux (chalet, château, villa, appartement d'exception), partagés par un petit groupe de 6 à 10 personnes.",
  "Une colocation de vacances, en version premium : on y vient pour la beauté du lieu, pour créer des liens et pour converser vraiment, en ma présence et au milieu de personnes bienveillantes.",
];

export const piliers = [
  { titre: "Un petit groupe", texte: "6 à 10 personnes au plus, pour que chacun ait sa place dans la conversation." },
  { titre: "Des participants choisis", texte: "Chaque inscription est lue avec attention, pour réunir des personnes qui se correspondent." },
  { titre: "Une charte de bienveillance", texte: "Écoute, respect, discrétion : chacun s'y engage avant de venir." },
];

export const etapes = [
  { titre: "Rejoindre la liste prioritaire", texte: "Sans engagement : dites-nous quels séjours vous tentent et quand vous êtes disponible." },
  { titre: "48 h d'accès exclusif", texte: "Avant l'ouverture publique, les inscrits reçoivent les tarifs et réservent leur place en premier." },
  { titre: "Le séjour est confirmé", texte: "Dès que le groupe est complet. Sinon, le remboursement est intégral." },
  { titre: "On se retrouve", texte: "Groupe privé, lectures pour se préparer, programme… puis quelques jours hors du temps." },
];

export const inclus = [
  "Un lieu d'exception, choisi avec soin",
  "Un petit groupe : 6 à 10 personnes au plus",
  "Ma présence tout au long du séjour",
  "Le programme : discussions, lectures, rituels, promenades",
  "Le carnet du séjour et le groupe privé avant le départ",
];

export const nonInclus = ["Les repas (cuisine équipée, courses communes possibles)", "Le transport jusqu'au lieu"];

export const questions = [
  {
    q: "Faut-il être cultivé pour venir ?",
    r: "Non. Aucun prérequis : il suffit d'être curieux. On ne vient pas pour réciter, mais pour échanger. Les lectures sont envoyées avant le séjour, et chacun apporte ce qu'il est.",
  },
  {
    q: "Je ne connais personne : vais-je trouver ma place ?",
    r: "C'est le cas de la plupart des participants. Le groupe se rencontre en ligne avant le départ, et le petit nombre fait que personne ne reste à l'écart.",
  },
  {
    q: "Qui seront les autres participants ?",
    r: "Des femmes et des hommes curieux et bienveillants, de tous horizons. Les places sont limitées, les inscriptions sont lues une à une, et chacun s'engage à respecter la charte du séjour : écoute, respect, discrétion.",
  },
  {
    q: "Combien de personnes par séjour ?",
    r: "De 6 à 10 au plus, selon le lieu : assez pour des rencontres variées, assez peu pour de vraies conversations.",
  },
  {
    q: "Combien ça coûte ?",
    r: "Le prix dépend du lieu et de la formule : chambre partagée (la plus accessible) ou chambre privée. Les tarifs sont communiqués en priorité aux inscrits de la liste.",
  },
  {
    q: "Et les repas ?",
    r: "Ils ne sont pas compris, pour garder des prix accessibles. Les lieux ont une cuisine équipée : on cuisine souvent ensemble, et c'est l'un des meilleurs moments.",
  },
  {
    q: "M'inscrire sur la liste m'engage-t-il ?",
    r: "Non. La liste vous donne seulement les informations et l'accès aux réservations en premier. Vous décidez ensuite, librement.",
  },
];
