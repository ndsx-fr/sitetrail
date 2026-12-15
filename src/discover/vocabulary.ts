import type { FlowKind } from "../core/types";

/** French/English intent vocabulary for calls to action. */
export const CTA_VOCABULARY: ReadonlyArray<{ kind: FlowKind; pattern: RegExp }> = [
  {
    kind: "booking",
    pattern:
      /(r[ée]server|r[ée]servation|prendre (un )?rendez-vous|rdv|book( now| a| an)?\b|booking|appointment|schedule a)/i,
  },
  {
    kind: "quote",
    pattern: /(devis|demande de prix|estimation|get a quote|request a quote|quote|estimate)/i,
  },
  {
    kind: "checkout",
    pattern:
      /(ajouter au panier|add to (cart|bag|basket)|panier|\bcart\b|checkout|commander|passer commande|buy now|acheter)/i,
  },
  {
    kind: "signup",
    pattern:
      /(s'inscrire|inscription|cr[ée]er (un |mon )?compte|sign ?up|register|create (an )?account|get started)/i,
  },
  { kind: "login", pattern: /(se connecter|connexion|mon compte|log ?in|sign ?in)/i },
  { kind: "contact", pattern: /(contact|nous [ée]crire|write to us|get in touch)/i },
];

/** "Add to cart" buttons: the action that makes a page a product page. Reversible, safe to click. */
export const ADD_TO_CART =
  /(ajouter au panier|ajouter [àa] mon panier|add to (cart|bag|basket)|in den warenkorb|a[ñn]adir al carrito)/i;
/** Links and buttons that move from the cart to the checkout form (not the payment itself). */
export const GO_TO_CHECKOUT =
  /(passer (la |ma )?commande|valider (mon |le )?panier|proc[ée]der au paiement|commander|checkout|check out|proceed to checkout|go to checkout)/i;
export const VIEW_CART =
  /(voir (le |mon )?panier|mon panier|\bpanier\b|view (my )?(cart|bag|basket)|\bcart\b|\bbasket\b)/i;

export const QUOTE_WORDS = /(devis|quote|estimate|estimation|budget)/i;
export const BOOKING_WORDS = /(r[ée]serv|book|rendez-vous|appointment|cr[ée]neau|slot)/i;
export const SIGNUP_WORDS = /(inscri|cr[ée]er|sign ?up|register|create)/i;

/** Final actions that must never be performed by default. */
export const IRREVERSIBLE =
  /(envoyer|send|submit|valider|confirmer|confirm|payer|pay|commander|order|acheter|buy|r[ée]server|book|s'inscrire|sign ?up|register|cr[ée]er|create|subscribe|s'abonner|delete|supprimer)/i;

export const GOALS: Record<FlowKind, string> = {
  contact: "Send a message to the business",
  quote: "Request a quote",
  booking: "Book an appointment or reservation",
  newsletter: "Subscribe to the newsletter",
  search: "Search the site",
  login: "Log in to an account",
  signup: "Create an account",
  checkout: "Add a product to the cart and check out",
};
