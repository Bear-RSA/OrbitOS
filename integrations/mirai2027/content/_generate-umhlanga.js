'use strict';
/**
 * Generates the per-prospect content packs for the Umhlanga restaurant run.
 *
 * Design briefs come from research into the sector (Sept 2026): Hawksmoor and
 * Dishoom were studied directly, plus the trade consensus that fine dining uses
 * restrained serif typography, whitespace and muted palettes, while casual and
 * vibrant venues use bolder colour and energetic layouts. Both exemplars put
 * "Book a table" and "View menus" above the fold and repeat booking throughout
 * — which the mock-up already does.
 *
 * RULE: only verified facts go in. Headlines describe what the business
 * actually is; no testimonials, awards, statistics or claims are invented.
 * Anything unverified is left out so it cannot reach a prospect as fact.
 */

const fs = require('fs');
const path = require('path');

const FONTS = {
  // Serif display + clean sans body — the Hawksmoor pattern for premium grills
  // and fine dining. Characterful without being decorative.
  fineSerif: {
    fontHeading: "'Fraunces',Georgia,'Times New Roman',serif",
    fontBody: "'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif",
    googleFonts: 'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Inter:wght@400;500;600;700&display=swap',
    headingWeight: 600,
    headingTracking: '-.012em',
    radius: '3px',
  },
  // High-contrast elegant serif for tasting-menu fine dining.
  elegantSerif: {
    fontHeading: "'Cormorant Garamond',Garamond,Georgia,serif",
    fontBody: "'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif",
    googleFonts: 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Inter:wght@400;500;600&display=swap',
    headingWeight: 600,
    headingTracking: '0em',
    radius: '0px',
  },
  // Warm geometric sans — approachable family restaurants.
  warmSans: {
    fontHeading: "'Outfit',-apple-system,'Segoe UI',Roboto,sans-serif",
    fontBody: "'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif",
    googleFonts: 'https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700;800&family=Inter:wght@400;500;600&display=swap',
    headingWeight: 700,
    headingTracking: '-.02em',
    radius: '16px',
  },
  // Clean geometric — coastal and contemporary.
  coastalSans: {
    fontHeading: "'Jost',-apple-system,'Segoe UI',Roboto,sans-serif",
    fontBody: "'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif",
    googleFonts: 'https://fonts.googleapis.com/css2?family=Jost:wght@500;600;700&family=Inter:wght@400;500;600&display=swap',
    headingWeight: 600,
    headingTracking: '-.01em',
    radius: '10px',
  },
};

const PACKS = [
  {
    slug: 'signature-umhlanga', name: 'Signature Umhlanga', location: 'Umhlanga',
    sector: 'Restaurant — fine dining', design: FONTS.elegantSerif,
    contactName: 'Desmond Mabuza', contactRole: 'Founder & Proprietor, Signature Restaurant Group',
    contactRoute: 'Group founder — verify the Umhlanga branch decision-maker before sending',
    headline: 'Fine dining at Oceans Mall, Umhlanga.',
    subhead: 'The Signature Restaurant Group’s Umhlanga room. See the menu, check availability and reserve a table in under a minute.',
    services: ['À la carte', 'Private dining', 'Wine list', 'Lunch service'],
    note: 'Signature Restaurant Group, founded 2009 in Morningside, Sandton; Umhlanga opened 2023. Founders Desmond and Bilala Mabuza.',
  },
  {
    slug: 'the-chefs-table', name: "The Chefs' Table", location: 'Umhlanga',
    sector: 'Restaurant — fine dining', design: FONTS.elegantSerif,
    contactName: 'Soti Sonitis', contactRole: 'Co-owner',
    contactRoute: 'Co-owners Soti Sonitis and Sean Gray — approach either',
    headline: 'Fine dining in Umhlanga Village.',
    subhead: 'An open kitchen at the heart of the room. See the menu, check the hours and reserve a table.',
    services: ['Tasting menu', 'À la carte', 'Open kitchen counter', 'Private dining'],
    note: "Opened 2016. Co-owners Soti Sonitis and Sean Gray; head chef Kayla-Ann Osborn (Eat Out Rising Star 2017). Do NOT print awards without confirming they are current.",
  },
  {
    slug: 'steak-and-ale', name: 'Steak & Ale', location: 'Umhlanga Rocks',
    sector: 'Restaurant — steakhouse & pub', design: FONTS.fineSerif,
    contactRoute: 'No owner named publicly — info@steakandale.co.za / 031 561 7234. Phone first and ask who handles the website.',
    headline: 'Steakhouse and pub on Chartwell Drive.',
    subhead: 'Grills, a proper bar and a rustic room in Umhlanga Rocks. See the menu, check the hours and book a table.',
    services: ['Steaks & grills', 'Pub menu', 'Bar & taps', 'Lunch service'],
    note: 'Their own site describes warm, earthy, wood-grain branding — the extracted green #76ae26 is their button colour, not necessarily their brand. A supplied logo should decide this.',
  },
  {
    slug: 'lord-prawn-umhlanga', name: 'Lord Prawn Umhlanga', location: 'Umhlanga',
    sector: 'Restaurant — seafood', design: FONTS.warmSans,
    contactName: 'John Chemaly', contactRole: 'Owner',
    contactRoute: 'lordprawnumh@gmail.com · 031 561 1133 — owner-operator, ask for John',
    headline: 'Durban seafood since 1975.',
    subhead: 'Family-run, in the same Umhlanga premises since 1989. See the menu, check the hours and book a table.',
    services: ['Prawns & shellfish', 'Line fish', 'Grills', 'Takeaways'],
    note: 'Opened 2 May 1975 by the Chemaly brothers; John moved it to Umhlanga in 1989 and still runs it. Heritage is the strongest asset and appears nowhere prominent on the current site.',
  },
  {
    slug: 'marco-s-italian-umhlanga', name: "Marco's Italian Umhlanga", location: 'Umhlanga',
    sector: 'Restaurant — Italian & wood-fired pizza', design: FONTS.warmSans,
    contactName: 'Marco', contactRole: 'Owner',
    contactRoute: '031 561 1926 — family business; ask for Marco. Surname not published, confirm on the call.',
    headline: 'Wood-fired pizza and Italian cooking since 1999.',
    subhead: 'Started in Morningside by Marco and his mother, Luciana. Now in Umhlanga Village. See the menu and book a table.',
    services: ['Wood-fired pizza', 'Pasta', 'Antipasti', 'Family platters'],
    note: 'Founded 1999 in Morningside by Marco and Mamma Luciana. Logo is a white wordmark — supply a colour version if one exists.',
  },
  {
    slug: 'swaadisht-foods-royale', name: 'Swaadisht Foods Royale', location: 'Umhlanga',
    sector: 'Restaurant — Indian', design: FONTS.warmSans,
    contactRoute: 'No owner named publicly — group has stores across KZN and Randburg. Ask for the Umhlanga Royale manager.',
    headline: 'Durban Indian cooking in Umhlanga.',
    subhead: 'Curries, biryani and tandoor from the Swaadisht kitchen. See the menu, order ahead or book a table.',
    services: ['Curries', 'Biryani', 'Tandoor', 'Chinese', 'Takeaways'],
    note: 'Swaadisht = "delicious" in Hindi. Group is Halaal except the Umhlanga Royale store, which is licensed — worth stating clearly on the site. Current page is 23.9 MB.',
  },
  {
    slug: 'grimaldi-s-umhlanga', name: "Grimaldi's Umhlanga", location: 'Umhlanga',
    sector: 'Restaurant — Italian, Amalfi coast', design: FONTS.coastalSans,
    contactName: 'Steve Christodoulou', contactRole: 'Co-founder',
    contactRoute: 'Founders Steve Christodoulou, Jason Roberts and Tim Lander — also trades at Durban Country Club',
    headline: 'Amalfi-coast Italian at The Pearls.',
    subhead: '6 Lagoon Drive, with a terrace over the Umhlanga coastline. See the menu, check the hours and book a table.',
    services: ['Pasta', 'Seafood', 'Wood-fired pizza', 'Terrace dining'],
    note: 'NO brand colour is establishable from their site — it is genuinely monochrome. Mock-up will stay monochrome unless a logo supplies one. Multi-site operator, so confirm who owns the website decision.',
  },
  {
    slug: 'the-village-table', name: 'The Village Table', location: 'Umhlanga',
    sector: 'Restaurant — Afro-Portuguese & Mediterranean', design: FONTS.coastalSans,
    contactRoute: 'No owner named publicly — The Pearls Shopping Centre. Ask at the restaurant for the owner.',
    headline: 'Afro-Portuguese and Mediterranean at The Pearls.',
    subhead: 'Sharing plates, peri-peri and a Mediterranean table in the heart of Umhlanga. See the menu and book.',
    services: ['Sharing plates', 'Peri-peri chicken', 'Mezze', 'Seafood'],
    note: 'NO brand colour establishable from their site — monochrome unless a logo supplies one.',
  },
];

const OUT = __dirname;
for (const p of PACKS) {
  const pack = {
    _comment: `${p.name}. Design brief from Sept 2026 sector research. ${p.note}`,
    preparedBy: 'MiraiStack — web design & hosting',
    business: {
      name: p.name, location: p.location, sector: p.sector,
      ...(p.contactName ? { contactName: p.contactName } : {}),
      ...(p.contactRole ? { contactRole: p.contactRole } : {}),
      ...(p.contactRoute ? { contactRoute: p.contactRoute } : {}),
    },
    _design_note: 'Typography and treatment chosen for this restaurant tier, not a shared template. Fine dining = restrained serif, tight radius; family = warm sans, rounded; coastal = geometric sans.',
    design: p.design,
    headline: p.headline,
    subhead: p.subhead,
    cta: 'Book a table',
    cta2: 'See the menu',
    _services_note: 'Menu categories, not invented dishes.',
    services: p.services.map(s => ({ name: s })),
    _omitted: 'proofPoints, testimonial, award and caseStudies are deliberately absent — nothing is asserted that has not been confirmed with the client.',
  };
  const file = path.join(OUT, p.slug + '.json');
  fs.writeFileSync(file, JSON.stringify(pack, null, 2) + '\n');
  console.log('wrote', path.relative(process.cwd(), file));
}
