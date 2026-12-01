// Textes fixes de l'espace « Séjours Orion » (page /sejours et bandeau de l'accueil).
// Les séjours eux-mêmes (titres, photos, chambres, prix, activités) se modifient
// dans l'administration, onglet « Séjours ». La liste ci-dessous ne sert que
// tant que la base de données n'est pas joignable.
import { ANNULATION, type SejourCarte } from "@/lib/sejours";

/** Formulaire Google « liste prioritaire » (bouton du haut et de la fin de page). */
export const LISTE_PRIORITAIRE_URL =
  "https://docs.google.com/forms/d/1vjUoZ9i-QixiClRw4Upn1-vR735kipqAjzWgc26OKSs/viewform";

export const signature = "Séjours, rencontres et conversations dans des lieux d'exception";

const carte = (id: string, titre: string, sous_titre: string, resume: string, ambiance: string[], statut: SejourCarte["statut"] = "envisage"): SejourCarte => ({
  id,
  titre,
  sous_titre,
  resume,
  statut,
  format: "",
  ambiance,
  couverture: null,
  couverture_confirmee: null,
});

export const sejoursParDefaut: SejourCarte[] = [
  carte("chalet", "Séjour dans un Chalet", "La neige, le calme, les conversations au coin du feu", "Un chalet sous la neige, une cheminée, des lectures partagées et des soirées qui s'étirent. Le premier séjour Orion.", ["#dfe7ef", "#7d8fa6", "#4a3326"], "ouvert"),
  carte("chateau", "Séjour au Château", "Les jardins, la bibliothèque, la beauté et l'éphémère", "Quelques jours dans un château, entre jardins, bibliothèque et longues promenades.", ["#e9e1cf", "#8fa27a", "#5b6b4a"]),
  carte("villa", "Séjour dans une Villa", "Le soleil, la mer, la joie de penser", "Une villa face à la mer, des matins lumineux et des conversations jusqu'au coucher du soleil.", ["#f6d9a8", "#e3a46b", "#2f6f8f"]),
  carte("bord-de-mer", "Séjour en bord de mer", "La mémoire, la mélancolie, la lumière d'automne", "Une maison face à la mer, des plages à perte de vue et la douceur de l'arrière-saison.", ["#d9dcd6", "#9aa7a8", "#6b5a4a"]),
  carte("paris", "Séjour à Paris", "Philosophie et littérature, dans l'esprit des salons", "Un appartement d'exception, des cafés littéraires et des maisons d'écrivains.", ["#efe3cc", "#b59a6e", "#4b3a30"]),
  carte("bordeaux", "Séjour à Bordeaux", "L'amitié, le rapport à soi, l'art de vivre", "Sur les pas de Montaigne, pour parler d'amitié et de ce qui nous rend heureux.", ["#eadbc8", "#a8736a", "#5e1f2c"]),
  carte("lyon", "Séjour à Lyon", "La table, le rire, la gourmandise", "Dans la ville de Rabelais, le séjour le plus festif.", ["#f2dcb5", "#c98b4e", "#6a2f22"]),
];

export const concept = [
  "Des week-ends ou des semaines dans de beaux lieux (chalet, château, villa, appartement d'exception), partagés par un petit groupe de 6 à 10 personnes.",
  "Une colocation de vacances, en version premium : on y vient pour la beauté du lieu, pour créer des liens et pour converser vraiment, en ma présence et au milieu de personnes bienveillantes.",
];

export const piliers = [
  { titre: "Un petit groupe", texte: "6 à 10 personnes au plus, pour que chacun ait sa place dans la conversation." },
  { titre: "Des participants choisis", texte: "Chaque participant est accueilli après un échange, pour réunir des personnes qui se correspondent." },
  { titre: "Une charte de bienveillance", texte: "Écoute, respect, discrétion : chacun s'y engage avant de venir." },
];

export const etapes = [
  { titre: "Choisissez votre séjour", texte: "Découvrez le lieu, les chambres, les tarifs et le programme sur la page du séjour." },
  { titre: "Un appel découverte", texte: "15 minutes, entièrement gratuit, pour répondre à toutes vos questions et vérifier ensemble que le séjour vous ressemble." },
  { titre: "Vous réservez votre place", texte: "Vous recevez un lien personnel pour choisir votre chambre et régler un acompte. Si le séjour n'a pas lieu, tout est remboursé." },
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

/** Texte affiché avant la réservation de l'appel, sur la page de chaque séjour. */
export const appelDecouverte = {
  titre: "Un appel découverte avant de réserver",
  texte:
    "Avant toute réservation, je vous propose un appel de 15 minutes, 100 % gratuit et sans engagement. C'est le moment de me poser toutes vos questions (le lieu, les chambres, le déroulé, le groupe) et de vérifier ensemble que ce séjour est fait pour vous.",
};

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
    r: "Des femmes et des hommes curieux et bienveillants, de tous horizons. Les places sont limitées et chacun s'engage à respecter la charte du séjour : écoute, respect, discrétion.",
  },
  {
    q: "Pourquoi un appel avant de réserver ?",
    r: "Pour que vous puissiez poser toutes vos questions de vive voix et vous assurer que le séjour vous convient, avant de vous engager. L'appel dure 15 minutes et il est entièrement gratuit.",
  },
  {
    q: "Combien de personnes par séjour ?",
    r: "De 6 à 10 au plus, selon le lieu : assez pour des rencontres variées, assez peu pour de vraies conversations.",
  },
  {
    q: "Combien ça coûte ?",
    r: "Le prix dépend du lieu et de la chambre : chambre partagée (la plus accessible), chambre privée ou catégorie VIP. Les tarifs apparaissent sur la page de chaque séjour dès qu'ils sont confirmés.",
  },
  {
    q: "Et si je dois annuler ?",
    r: `Jusqu'à ${ANNULATION.joursLongs} jours avant le séjour, tout vous est remboursé sauf la moitié de l'acompte ; entre ${ANNULATION.joursLongs} et ${ANNULATION.joursCourts} jours, l'acompte est conservé ; à moins de ${ANNULATION.joursCourts} jours, rien n'est remboursé. Et à tout moment, vous pouvez céder votre place à une personne de votre choix. Si c'est moi qui annule, tout vous est remboursé.`,
  },
  {
    q: "Et les repas ?",
    r: "Ils ne sont pas compris, pour garder des prix accessibles. Les lieux ont une cuisine équipée : on cuisine souvent ensemble, et c'est l'un des meilleurs moments.",
  },
];
