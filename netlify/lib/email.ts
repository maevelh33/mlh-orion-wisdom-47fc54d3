import type { Course, Enrollment } from "../../src/lib/course";
import { bookPath, de, formatLabel, formatPrice, type Order, type Product } from "../../src/lib/shop";
import { PALIERS_ANNULATION, SOLDE_JOURS_AVANT } from "../../src/lib/sejours";
import { requireEnv } from "./env";

export interface Email {
  to: string;
  toName?: string | null;
  subject: string;
  html: string;
}

export type Mailer = (email: Email) => Promise<void>;

/** Envoi par l'API transactionnelle de Brevo. */
export const brevoMailer: Mailer = async ({ to, toName, subject, html }) => {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": requireEnv("BREVO_API_KEY"), "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { email: requireEnv("MAIL_FROM_EMAIL"), name: process.env.MAIL_FROM_NAME || "Maëve Orion" },
      replyTo: process.env.MAIL_REPLY_TO ? { email: process.env.MAIL_REPLY_TO } : undefined,
      to: [{ email: to, name: toName || undefined }],
      subject,
      htmlContent: html,
    }),
  });
  if (!res.ok) throw new Error(`Brevo ${res.status} : ${await res.text()}`);
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Couleurs du site (src/index.css) : crème, bordeaux, encre.
const C = { cream: "#f6f1ea", paper: "#fbf8f4", ink: "#2b2522", muted: "#7a6f68", bordeaux: "#6f2934", line: "#e6ddd2" };

const button = (href: string, label: string) =>
  `<a href="${esc(href)}" style="display:inline-block;background:${C.bordeaux};color:${C.paper};text-decoration:none;font-family:Arial,sans-serif;font-size:13px;letter-spacing:3px;text-transform:uppercase;padding:14px 28px">${esc(label)}</a>`;

/** Mise en page commune : logo, contenu, pied de page. */
export const layout = (title: string, body: string, site: string, note = "Vous recevez cet e-mail suite à votre commande.") => `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title></head>
<body style="margin:0;background:${C.cream};padding:32px 16px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${C.paper};border:1px solid ${C.line}">
      <tr><td style="padding:32px 40px 8px;text-align:center;font-family:Georgia,'Cormorant Garamond',serif;font-size:22px;letter-spacing:2px;color:${C.ink}">
        MLH.<span style="color:${C.bordeaux}">ORION</span>
      </td></tr>
      <tr><td style="padding:0 40px"><div style="width:48px;height:1px;background:${C.bordeaux};margin:16px auto 24px"></div></td></tr>
      <tr><td style="padding:0 40px 32px;font-family:Arial,sans-serif;font-size:15px;line-height:1.7;color:${C.muted}">
        <h1 style="font-family:Georgia,'Cormorant Garamond',serif;font-weight:normal;font-size:26px;color:${C.ink};margin:0 0 16px">${esc(title)}</h1>
        ${body}
      </td></tr>
      <tr><td style="padding:20px 40px;border-top:1px solid ${C.line};font-family:Arial,sans-serif;font-size:12px;color:${C.muted};text-align:center">
        Maëve Orion — <a href="${esc(site)}" style="color:${C.muted}">mlhorion.com</a><br>
        ${esc(note)}
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;

const p = (text: string) => `<p style="margin:0 0 16px">${text}</p>`;

const summary = (order: Order, product: Product) => {
  const rows = [
    [`${esc(product.title)} — ${formatLabel(order.format)}`, formatPrice(order.amount_total_cents - order.shipping_cents, order.currency)],
    ...(order.shipping_cents ? [["Livraison", formatPrice(order.shipping_cents, order.currency)]] : []),
    ["<strong>Total</strong>", `<strong>${formatPrice(order.amount_total_cents, order.currency)}</strong>`],
  ];
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${C.line};margin:8px 0 24px">${rows
    .map(([a, b]) => `<tr><td style="padding:10px 0;border-bottom:1px solid ${C.line};color:${C.ink}">${a}</td><td style="padding:10px 0;border-bottom:1px solid ${C.line};text-align:right;color:${C.ink}">${b}</td></tr>`)
    .join("")}</table>`;
};

const greeting = (order: Pick<Order, "customer_name">) => p(order.customer_name ? `Bonjour ${esc(order.customer_name.split(" ")[0])},` : "Bonjour,");

export const orderConfirmationEmail = (order: Order, product: Product, site: string): Email => {
  const ready = order.format === "ebook" && product.ebook_status === "available";
  const next =
    order.format === "paper"
      ? `Votre exemplaire vous sera expédié à la sortie du livre${product.release_label ? ` (${esc(product.release_label.toLowerCase())})` : ""}.${order.dedication ? ` Il sera dédicacé pour <strong>${esc(order.dedication)}</strong>.` : ""}`
      : ready
        ? "Votre ebook est disponible dès maintenant dans votre espace."
        : `Votre ebook sera disponible dans votre espace à sa sortie${product.release_label ? ` (${esc(product.release_label.toLowerCase())})` : ""}. Je vous préviendrai par e-mail ce jour-là.`;
  return {
    to: order.email,
    toName: order.customer_name,
    subject: ready ? `Votre ebook ${product.title} est prêt` : `Votre précommande ${de(product.title)} est confirmée`,
    html: layout(
      ready ? "Merci pour votre achat" : "Merci pour votre précommande",
      greeting(order) +
        p(`Votre paiement est confirmé. ${next}`) +
        summary(order, product) +
        p("Retrouvez vos achats, leur statut et vos livres dans votre espace, en vous connectant avec cette adresse e-mail.") +
        `<p style="text-align:center;margin:28px 0 8px">${button(`${site}/compte`, "Mon espace")}</p>`,
      site,
    ),
  };
};

export const paymentFailedEmail = (order: Order, product: Product, site: string): Email => ({
  to: order.email,
  toName: order.customer_name,
  subject: `Votre paiement pour ${product.title} n'a pas abouti`,
  html: layout(
    "Le paiement n'a pas abouti",
    greeting(order) +
      p(`Votre banque a refusé le paiement de votre commande ${de(`<strong>${esc(product.title)}</strong>`)} (${formatLabel(order.format).toLowerCase()}). Aucune somme n'a été prélevée.`) +
      p("Vous pouvez recommencer quand vous le souhaitez :") +
      `<p style="text-align:center;margin:28px 0 8px">${button(`${site}${bookPath(product.id)}/precommander`, "Réessayer")}</p>`,
    site,
  ),
});

export const refundEmail = (order: Order, product: Product, site: string): Email => {
  const full = order.status === "refunded";
  return {
    to: order.email,
    toName: order.customer_name,
    subject: `Remboursement de votre commande ${de(product.title)}`,
    html: layout(
      full ? "Votre commande a été remboursée" : "Remboursement partiel effectué",
      greeting(order) +
        p(`Un remboursement de <strong>${formatPrice(order.amount_refunded_cents, order.currency)}</strong> a été effectué pour votre commande ${de(esc(product.title))} (${formatLabel(order.format).toLowerCase()}).`) +
        p("Il apparaîtra sur votre compte bancaire sous 5 à 10 jours ouvrés, selon votre banque.") +
        (full && order.format === "ebook" ? p("L'accès à cet ebook a été retiré de votre espace.") : ""),
      site,
    ),
  };
};

export const bookAvailableEmail = (order: Order, product: Product, site: string): Email => ({
  to: order.email,
  toName: order.customer_name,
  subject: `${product.title} est disponible`,
  html: layout(
    `${product.title} est enfin là`,
    greeting(order) +
      p(`Le jour est venu : votre ebook <strong>${esc(product.title)}</strong> est disponible. Merci de l'avoir attendu.`) +
      p("Vous pouvez le lire en ligne ou le télécharger depuis votre espace. Connectez-vous avec cette adresse e-mail : un lien de connexion vous sera envoyé.") +
      `<p style="text-align:center;margin:28px 0 8px">${button(`${site}/compte`, "Lire mon livre")}</p>`,
    site,
  ),
});

/** Lien de connexion avec l'adresse pré-remplie (dans le fragment #, qui n'est jamais envoyé au serveur). */
export const loginLink = (site: string, email: string, next?: string) =>
  `${site}/connexion${next ? `?suite=${encodeURIComponent(next)}` : ""}#email=${encodeURIComponent(email)}`;

/** Invitation des acheteurs des anciennes précommandes (importées) à découvrir leur espace. */
export const welcomeEmail = (order: Order, product: Product, site: string): Email => {
  const link = loginLink(site, order.email);
  const li = (text: string) => `<li style="margin:0 0 8px">${text}</li>`;
  return {
    to: order.email,
    toName: order.customer_name,
    subject: "Votre espace vous attend sur mlhorion.com",
    html: layout(
      "Votre espace vous attend",
      greeting(order) +
        p(
          `Vous avez fait partie des tout premiers à précommander <strong>${esc(product.title)}</strong>, avant même que la boutique n'existe. Merci : votre confiance compte énormément pour moi.`,
        ) +
        p("Pour vous accueillir comme il se doit, j'ai ouvert sur mon site un espace rien qu'à vous. Vous y retrouverez :") +
        `<ul style="margin:0 0 20px;padding-left:20px">${[
          `votre précommande ${de(esc(product.title))} et son suivi, jusqu'à l'expédition de votre exemplaire ;`,
          "les nouvelles de la sortie, dès qu'elles tombent ;",
          "bientôt, mes livres numériques à lire directement en ligne.",
        ]
          .map(li)
          .join("")}</ul>` +
        p(`Pas de mot de passe à retenir : connectez-vous simplement avec cette adresse e-mail (<strong>${esc(order.email)}</strong>), et un lien de connexion vous sera envoyé.`) +
        `<p style="text-align:center;margin:28px 0 12px">${button(link, "Découvrir mon espace")}</p>` +
        `<p style="margin:0 0 24px;text-align:center;font-size:12px">Ou copiez ce lien : <a href="${esc(link)}" style="color:${C.bordeaux};word-break:break-all">${esc(link)}</a></p>` +
        p(`À très bientôt dans les pages ${de(esc(product.title))},`) +
        `<p style="margin:0;font-family:Georgia,'Cormorant Garamond',serif;font-size:20px;color:${C.ink}">Maëve</p>`,
      site,
    ),
  };
};

// ---------------------------------------------------------------------------
// Formation
// ---------------------------------------------------------------------------

export const courseWelcomeEmail = (enrollment: Enrollment, course: Course, site: string): Email => ({
  to: enrollment.email,
  toName: enrollment.customer_name,
  subject: `Bienvenue dans la formation « ${course.title} »`,
  html: layout(
    "Bienvenue dans la formation",
    greeting(enrollment) +
      p(`Votre paiement de <strong>${formatPrice(enrollment.amount_total_cents, enrollment.currency)}</strong> est confirmé : la formation <strong>${esc(course.title)}</strong> est à vous, à vie.`) +
      p("Toutes les leçons vous attendent dans votre espace. Vous y suivez votre avancement, reprenez là où vous vous êtes arrêté et prenez vos notes, leçon après leçon.") +
      p(`Connectez-vous avec cette adresse e-mail (<strong>${esc(enrollment.email)}</strong>) : un lien de connexion vous sera envoyé.`) +
      `<p style="text-align:center;margin:28px 0 8px">${button(loginLink(site, enrollment.email, "/compte/formation"), "Commencer la formation")}</p>`,
    site,
  ),
});

export const coursePaymentFailedEmail = (enrollment: Enrollment, course: Course, site: string): Email => ({
  to: enrollment.email,
  toName: enrollment.customer_name,
  subject: "Votre paiement pour la formation n'a pas abouti",
  html: layout(
    "Le paiement n'a pas abouti",
    greeting(enrollment) +
      p(`Votre banque a refusé le paiement de la formation <strong>${esc(course.title)}</strong>. Aucune somme n'a été prélevée.`) +
      p("Vous pouvez recommencer quand vous le souhaitez :") +
      `<p style="text-align:center;margin:28px 0 8px">${button(`${site}/formation`, "Réessayer")}</p>`,
    site,
  ),
});

export const courseRefundEmail = (enrollment: Enrollment, course: Course, site: string): Email => {
  const full = enrollment.status === "refunded";
  return {
    to: enrollment.email,
    toName: enrollment.customer_name,
    subject: "Remboursement de votre formation",
    html: layout(
      full ? "Votre formation a été remboursée" : "Remboursement partiel effectué",
      greeting(enrollment) +
        p(`Un remboursement de <strong>${formatPrice(enrollment.amount_refunded_cents, enrollment.currency)}</strong> a été effectué pour la formation <strong>${esc(course.title)}</strong>.`) +
        p("Il apparaîtra sur votre compte bancaire sous 5 à 10 jours ouvrés, selon votre banque.") +
        (full ? p("L'accès à la formation a été retiré de votre espace.") : ""),
      site,
    ),
  };
};

/** Invitation des personnes qui avaient acheté la formation avant le site (ancien lien Stripe, accès offert). */
export const courseInvitationEmail = (enrollment: Pick<Enrollment, "email" | "customer_name">, course: Course, site: string): Email => {
  const link = loginLink(site, enrollment.email, "/compte/formation");
  return {
    to: enrollment.email,
    toName: enrollment.customer_name,
    subject: "Votre formation a un nouveau chez-elle",
    html: layout(
      "Votre formation vous attend",
      greeting(enrollment) +
        p(`Merci encore d'avoir rejoint la formation <strong>${esc(course.title)}</strong>.`) +
        p("Elle a désormais sa place sur mon site, dans un espace rien qu'à vous : toutes les leçons au même endroit, votre avancement, la reprise là où vous vous êtes arrêté, et vos notes personnelles pour chaque leçon.") +
        p(`Connectez-vous simplement avec cette adresse e-mail (<strong>${esc(enrollment.email)}</strong>) : un lien de connexion vous sera envoyé, et votre accès est déjà ouvert.`) +
        `<p style="text-align:center;margin:28px 0 12px">${button(link, "Accéder à ma formation")}</p>` +
        `<p style="margin:0 0 24px;text-align:center;font-size:12px">Ou copiez ce lien : <a href="${esc(link)}" style="color:${C.bordeaux};word-break:break-all">${esc(link)}</a></p>` +
        p("Belle écriture,") +
        `<p style="margin:0;font-family:Georgia,'Cormorant Garamond',serif;font-size:20px;color:${C.ink}">Maëve</p>`,
      site,
    ),
  };
};

// ---------------------------------------------------------------------------
// Séjours Orion : appel découverte
// ---------------------------------------------------------------------------
export interface AppelResume {
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  message: string;
  sejourTitre: string | null;
  /** « samedi 5 décembre à 18 h 00 (heure de Paris) », ou null si aucun créneau choisi. */
  quand: string | null;
  disponibilites: string;
}

const SEJOURS_NOTE = "Vous recevez cet e-mail suite à votre demande d'appel découverte pour les Séjours Orion.";

export const appelConfirmationEmail = (a: AppelResume, site: string): Email => {
  const sujet = a.sejourTitre ? `le ${esc(a.sejourTitre.charAt(0).toLowerCase() + a.sejourTitre.slice(1))}` : "les Séjours Orion";
  const body = [
    p(`Bonjour ${esc(a.prenom)},`),
    p(`Merci pour votre intérêt pour ${sujet}. Votre appel découverte est bien noté.`),
    a.quand
      ? p(`<strong style="color:${C.ink}">Je vous appellerai ${esc(a.quand)}</strong>, au ${esc(a.telephone)}. L'appel dure environ 15 minutes et il est entièrement gratuit.`)
      : p(`Je vous recontacte très vite au ${esc(a.telephone)} pour fixer ensemble le moment de notre appel (15 minutes, entièrement gratuit).`),
    p("Ce sera l'occasion de répondre à toutes vos questions sur le lieu, les chambres et le déroulé du séjour, et de vérifier ensemble qu'il vous ressemble. Rien à préparer : venez simplement comme vous êtes."),
    p("Un empêchement ? Répondez simplement à cet e-mail."),
    `<p style="margin:24px 0 0">${button(`${site}/sejours`, "Revoir les séjours")}</p>`,
  ].join("");
  return { to: a.email, toName: `${a.prenom} ${a.nom}`, subject: "Votre appel découverte — Séjours Orion", html: layout("Votre appel est réservé", body, site, SEJOURS_NOTE) };
};

/** Prévient l'administratrice d'une nouvelle demande d'appel. */
export const appelNotificationEmail = (to: string, a: AppelResume, site: string): Email => {
  const row = (label: string, value: string) =>
    `<tr><td style="padding:8px 0;border-bottom:1px solid ${C.line};width:38%">${label}</td><td style="padding:8px 0;border-bottom:1px solid ${C.line};color:${C.ink}">${value}</td></tr>`;
  const body = [
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px">`,
    row("Séjour", esc(a.sejourTitre ?? "Non précisé")),
    row("Nom", esc(`${a.prenom} ${a.nom}`)),
    row("E-mail", `<a href="mailto:${esc(a.email)}" style="color:${C.bordeaux}">${esc(a.email)}</a>`),
    row("Téléphone", `<a href="tel:${esc(a.telephone.replace(/[^\d+]/g, ""))}" style="color:${C.bordeaux}">${esc(a.telephone)}</a>`),
    row("Appel", esc(a.quand ?? `À fixer — disponibilités : ${a.disponibilites || "non précisées"}`)),
    a.message ? row("Message", esc(a.message).replace(/\n/g, "<br>")) : "",
    `</table>`,
    `<p style="margin:0">${button(`${site}/admin`, "Ouvrir l'administration")}</p>`,
  ].join("");
  return { to, subject: `Nouvel appel découverte : ${a.prenom} ${a.nom}`, html: layout("Nouvelle demande d'appel", body, site, "Notification de l'administration des Séjours Orion.") };
};

// ---------------------------------------------------------------------------
// Séjours Orion : réservation et paiement
// ---------------------------------------------------------------------------
export interface ReservationResume {
  prenom: string;
  email: string;
  sejourTitre: string;
  lien: string;
  chambre?: string | null;
  /** Montants déjà formatés (« 450 € »). */
  acompte?: string;
  solde?: string;
  total?: string;
  rembourse?: string;
  /** Date limite du solde, en toutes lettres (30 jours avant le début du séjour). */
  soldeAvant?: string;
  /** Réservation à moins de 30 jours du début : tout se règle en une fois. */
  paiementIntegral?: boolean;
}

const RESERVATION_NOTE = "Vous recevez cet e-mail au sujet de votre réservation pour un Séjour Orion.";
const minuscule = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const fort = (t: string) => `<strong style="color:${C.ink}">${esc(t)}</strong>`;
const echeanceSolde = (r: ReservationResume) =>
  r.soldeAvant ? `au plus tard le ${fort(r.soldeAvant)} (${SOLDE_JOURS_AVANT} jours avant le début du séjour)` : `au plus tard ${SOLDE_JOURS_AVANT} jours avant le début du séjour`;
/** Conditions d'annulation, générées depuis ANNULATION (identiques aux CGV et à la FAQ). */
const conditionsAnnulation = (site: string) =>
  p(`<strong style="color:${C.ink}">Conditions d'annulation</strong>`) +
  `<ul style="margin:-8px 0 16px;padding-left:20px">${PALIERS_ANNULATION.map((l) => `<li style="margin:0 0 4px">${esc(l)}</li>`).join("")}</ul>` +
  p(`Si c'est moi qui annule le séjour, tout vous est remboursé. Détails dans les <a href="${site}/cgv" style="color:${C.bordeaux}">conditions générales de vente</a>.`);

export const sejourInvitationEmail = (r: ReservationResume, site: string): Email => ({
  to: r.email,
  subject: `Votre place pour le ${minuscule(r.sejourTitre)}`,
  html: layout(
    "Votre place vous attend",
    [
      p(`Bonjour ${esc(r.prenom)},`),
      p(`Merci pour notre échange. J'ai le plaisir de vous proposer une place pour le <strong style="color:${C.ink}">${esc(minuscule(r.sejourTitre))}</strong>.`),
      p(
        r.paiementIntegral
          ? `Sur votre page personnelle, vous choisissez votre chambre parmi celles encore disponibles. Le séjour commençant dans moins de ${SOLDE_JOURS_AVANT} jours, la totalité se règle en une fois, à la réservation.`
          : `Sur votre page personnelle, vous choisissez votre chambre parmi celles encore disponibles, puis vous réglez l'acompte qui bloque votre place. Le solde est à régler ${echeanceSolde(r)}, depuis la même page.`,
      ),
      p(`<strong style="color:${C.ink}">Ce lien est réservé à vous et valable 72 heures.</strong> Passé ce délai, la place est proposée à une autre personne.`),
      `<p style="margin:24px 0">${button(r.lien, "Choisir ma chambre")}</p>`,
      conditionsAnnulation(site),
      p("Une question ? Répondez simplement à cet e-mail."),
    ].join(""),
    site,
    RESERVATION_NOTE,
  ),
});

export const sejourAcompteEmail = (r: ReservationResume, site: string): Email => ({
  to: r.email,
  subject: `Votre place est réservée — ${r.sejourTitre}`,
  html: layout(
    "Votre place est réservée",
    [
      p(`Bonjour ${esc(r.prenom)},`),
      p(`J'ai bien reçu votre acompte de <strong style="color:${C.ink}">${esc(r.acompte ?? "")}</strong> : votre place pour le ${esc(minuscule(r.sejourTitre))} est réservée${r.chambre ? `, en <strong style="color:${C.ink}">${esc(r.chambre)}</strong>` : ""}.`),
      p(`Il restera un solde de ${fort(r.solde ?? "")}, à régler ${echeanceSolde(r)}, depuis votre page de réservation. Je vous enverrai un rappel le moment venu.`),
      `<p style="margin:24px 0">${button(r.lien, "Ma réservation")}</p>`,
      p(`Vous retrouvez aussi tout votre séjour (paiements, confirmation, groupe des participants) dans <a href="${site}/compte" style="color:${C.bordeaux}">votre espace</a>, en vous connectant avec cette adresse e-mail.`),
      conditionsAnnulation(site),
      p("Je me réjouis de vous accueillir."),
    ].join(""),
    site,
    RESERVATION_NOTE,
  ),
});

export const sejourSoldeDemandeEmail = (r: ReservationResume, site: string): Email => ({
  to: r.email,
  subject: `Le solde de votre séjour — ${r.sejourTitre}`,
  html: layout(
    "Le solde de votre séjour",
    [
      p(`Bonjour ${esc(r.prenom)},`),
      p(`Le ${esc(minuscule(r.sejourTitre))} approche ! Il reste à régler le solde de ${fort(r.solde ?? "")}, ${echeanceSolde(r)}, pour finaliser votre réservation.`),
      `<p style="margin:24px 0">${button(r.lien, "Régler le solde")}</p>`,
      p("Une question ? Répondez simplement à cet e-mail."),
    ].join(""),
    site,
    RESERVATION_NOTE,
  ),
});

export const sejourPayeEmail = (r: ReservationResume, site: string): Email => ({
  to: r.email,
  subject: `Tout est réglé — ${r.sejourTitre}`,
  html: layout(
    "Tout est réglé",
    [
      p(`Bonjour ${esc(r.prenom)},`),
      p(`J'ai bien reçu votre paiement. Votre réservation${r.chambre ? ` en ${esc(r.chambre)}` : ""} est entièrement réglée (${esc(r.total ?? "")} au total).`),
      p("Vous recevrez avant le départ toutes les informations pratiques et l'accès au groupe privé."),
      `<p style="margin:24px 0">${button(r.lien, "Ma réservation")}</p>`,
      conditionsAnnulation(site),
    ].join(""),
    site,
    RESERVATION_NOTE,
  ),
});

export const sejourRemboursementEmail = (r: ReservationResume, site: string): Email => ({
  to: r.email,
  subject: `Remboursement — ${r.sejourTitre}`,
  html: layout(
    "Remboursement effectué",
    [
      p(`Bonjour ${esc(r.prenom)},`),
      p(`Un remboursement de <strong style="color:${C.ink}">${esc(r.rembourse ?? "")}</strong> vient d'être effectué pour votre réservation au ${esc(minuscule(r.sejourTitre))}. Il apparaîtra sur votre compte sous quelques jours.`),
    ].join(""),
    site,
    RESERVATION_NOTE,
  ),
});

/** Séjour annulé par l'organisatrice (minimum de participants non atteint) : tout est remboursé. */
export const sejourAnnuleEmail = (r: ReservationResume, site: string): Email => ({
  to: r.email,
  subject: `Séjour annulé — ${r.sejourTitre}`,
  html: layout(
    "Le séjour n'aura pas lieu",
    [
      p(`Bonjour ${esc(r.prenom)},`),
      p(`Je suis sincèrement désolée : le ${esc(minuscule(r.sejourTitre))} n'a pas réuni assez de participants à la date limite d'inscription. Il n'aura donc pas lieu.`),
      r.rembourse
        ? p(`Comme prévu dans les conditions, tout vous est remboursé : <strong style="color:${C.ink}">${esc(r.rembourse)}</strong>. Le remboursement apparaîtra sur votre compte sous 5 à 10 jours.`)
        : "",
      p("Merci pour votre confiance. J'espère vous retrouver lors d'un prochain séjour, je vous préviendrai en priorité."),
    ].join(""),
    site,
    RESERVATION_NOTE,
  ),
});

/** Séjour confirmé : lien du groupe WhatsApp privé des participants. */
export const sejourGroupeEmail = (r: ReservationResume & { whatsapp: string }, site: string): Email => ({
  to: r.email,
  subject: `Le séjour est confirmé — ${r.sejourTitre}`,
  html: layout(
    "Le séjour est confirmé",
    [
      p(`Bonjour ${esc(r.prenom)},`),
      p(`Bonne nouvelle : le ${esc(minuscule(r.sejourTitre))} aura bien lieu ! Pour faire connaissance avant le départ et recevoir les informations pratiques, rejoignez le groupe WhatsApp privé des participants.`),
      `<p style="margin:24px 0">${button(r.whatsapp, "Rejoindre le groupe WhatsApp")}</p>`,
      p("Ce lien est personnel au groupe : merci de ne pas le partager."),
    ].join(""),
    site,
    RESERVATION_NOTE,
  ),
});

/** Prévient l'administratrice d'un paiement de séjour. */
export const sejourPaiementAdminEmail = (to: string, r: ReservationResume & { nom: string; part: "acompte" | "solde"; montant: string; alerte?: string }, site: string): Email => ({
  to,
  subject: `${r.part === "acompte" ? "Acompte" : "Solde"} reçu : ${r.prenom} ${r.nom} — ${r.sejourTitre}`,
  html: layout(
    r.part === "acompte" ? "Nouvelle réservation" : "Solde reçu",
    [
      p(`<strong style="color:${C.ink}">${esc(r.prenom)} ${esc(r.nom)}</strong> (${esc(r.email)}) a réglé ${r.part === "acompte" ? "l'acompte" : "le solde"} de <strong style="color:${C.ink}">${esc(r.montant)}</strong> pour le ${esc(minuscule(r.sejourTitre))}${r.chambre ? `, ${esc(r.chambre)}` : ""}.`),
      r.alerte ? p(`<strong style="color:${C.bordeaux}">${esc(r.alerte)}</strong>`) : "",
      `<p style="margin:24px 0 0">${button(`${site}/admin`, "Ouvrir l'administration")}</p>`,
    ].join(""),
    site,
    "Notification de l'administration des Séjours Orion.",
  ),
});
