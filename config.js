// Contact settings for both pages. Edit here only.
window.SITE = {
  // Client demo: only these rooms open, the rest of the unit is black. Set to null for the full tour
  // (panoramas, model, walkable floor and plan must then be rendered again for the whole unit).
  demo: ['living', 'dining'],
  whatsapp: '',                  // digits only with country code, e.g. '9665XXXXXXXX'. Empty = the button calls `phone` instead.
  phone: '+966133636563',        // from Saken's official letterhead
  email: 'info@saken.sa',        // from Saken's official letterhead
  bookingEndpoint: ''            // URL that accepts a JSON POST (Formspree, Make, a CRM webhook...). Empty = WhatsApp, or email if WhatsApp is empty too.
};
