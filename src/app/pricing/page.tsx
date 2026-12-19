import Link from 'next/link';
import { CheckCircle2, Shield, Zap, Target, Layers, Wallet, MessageCircle } from 'lucide-react';
import type { Metadata } from 'next';
import { ScrollReveal } from "@/components/ui/scroll-reveal";
import { InteractiveCard } from "@/components/ui/interactive-card";
import { MarketingNav } from "@/components/marketing/marketing-nav";
import { MarketingFooter } from "@/components/marketing/marketing-footer";
import { Eyebrow } from "@/components/marketing/brand";
import { SELF_SERVE_CHECKOUT, CHECKOUT_PAUSED_NOTE } from "@/lib/billing/checkout";
import { TIER_DEFINITIONS, formatRand, type SubscriptionTier } from "@/types/subscription";

export const metadata: Metadata = {
  title: "Pricing · OrbitOS",
  description: "One workspace for sales, invoicing, accounting, payroll and your team. Priced in rand.",
};

/* ------------------------------------------------------------------ */
/*  Prices come from TIER_DEFINITIONS, so this page, the billing panel */
/*  and the Payfast webhook can never disagree about what a plan costs. */
/*  Partner and the add-ons are sold through sales, so they live here. */
/* ------------------------------------------------------------------ */

const PARTNER_PRICE = 4199;
const PARTNER_EXTRA_CLIENT = 299;

type Card = {
  tier: SubscriptionTier;
  audience: string;
  blurb: string;
  features: string[];
  featured?: boolean;
};

const CARDS: Card[] = [
  {
    tier: "exploration",
    audience: "Trying it out",
    blurb: "For one or two people getting started.",
    features: [
      '1 owner + 2 members',
      '3 active projects',
      'Sales desk with pipelines for your industry',
      'Leads, clients and invoices',
      'Invoices paid by bank transfer',
      'Calls with 2 people, 500 video minutes a month',
      '100 MB vault',
    ],
  },
  {
    tier: "foundational",
    audience: "Small teams",
    blurb: "Invoice, get paid online and run payroll.",
    features: [
      '1 owner + 5 members',
      '10 active projects',
      'Clients pay invoices online (PayFast or Yoco)',
      'Accounting, payment reminders, client portal',
      'Payroll and HR for up to 5 employees',
      'Calls with 4 people, 2,000 video minutes a month',
      '20 AI meeting recaps a month',
      '1 GB vault',
    ],
  },
  {
    tier: "studio_core",
    audience: "Growing teams",
    blurb: "Everything Orbit does, for a team of up to 18.",
    featured: true,
    features: [
      '3 owners + 15 members',
      '50 active projects',
      'Payroll for 15, salaries paid out by Stitch',
      'WhatsApp shared inbox on 1 business number',
      'Calls with 10 people + 5 outside guests, 5,000 video minutes a month',
      '100 transcripts and AI recaps a month',
      'Departments, managers and executives',
      '5 GB vault',
    ],
  },
  {
    tier: "business",
    audience: "Established companies",
    blurb: "More people, more payroll, more room.",
    features: [
      '5 owners + 40 members',
      'Unlimited projects',
      'Payroll for 50, salaries paid out by Stitch',
      'WhatsApp shared inbox on 3 business numbers',
      'Calls with 12 people + 10 outside guests, 15,000 video minutes a month',
      '300 transcripts and AI recaps a month',
      '1,000 recording minutes a month',
      '20 GB vault',
      'Priority support and an onboarding call',
    ],
  },
];

const ADD_ONS: [string, string][] = [
  ["Extra user", "R79 a month on Starter, R59 on Growth and Business"],
  ["Extra payroll employee", "R30 a month each"],
  ["Extra 50 AI meeting recaps", "R49"],
  ["Extra 300 recording minutes", "R149"],
  ["Extra 5,000 video minutes", "R499 a month"],
  ["Extra 10 GB vault storage", "R99 a month"],
  ["WhatsApp inbox on Starter, or an extra number", "R299 a month per number"],
];

const yearly = (tier: SubscriptionTier) => {
  const d = TIER_DEFINITIONS[tier];
  return d.annualPriceZAR > 0 ? `${formatRand(d.annualPriceZAR)} a year` : null;
};

export default function PricingPage() {
  const enterprise = TIER_DEFINITIONS.total_visibility;
  return (
    <main className="theme-dark min-h-screen bg-transparent text-ink font-sans selection:bg-orbit-amber/25">
      <MarketingNav active="pricing" />

      {/* Hero Section */}
      <section className="pt-48 pb-24 px-8 max-w-7xl mx-auto">
        <ScrollReveal className="flex flex-col items-center text-center">
          <Eyebrow className="mb-8">Operational Scale</Eyebrow>
          <h1 className="text-5xl md:text-[5.5rem] font-light tracking-tighter leading-[0.95] mb-8 max-w-4xl text-ink">
            Pricing
          </h1>
          <p className="text-xl md:text-2xl text-ink-muted mx-auto max-w-2xl leading-relaxed font-light mb-6">
            Sales, invoicing, accounting, payroll and your team in one workspace. One price per workspace, billed in rand.
          </p>
          <p className="text-sm text-ink-dim font-light mb-12">
            Prices are per month, excluding VAT. Pay yearly and get two months free. New workspaces try Growth free for 14 days.
          </p>
          <div className="w-24 h-px bg-gradient-to-r from-transparent via-white/[0.2] to-transparent"></div>
        </ScrollReveal>
      </section>

      {/* Pricing Tiers */}
      <section className="py-12 px-6 md:px-8 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
          {CARDS.map((card, i) => {
            const def = TIER_DEFINITIONS[card.tier];
            const year = yearly(card.tier);
            return (
              <ScrollReveal key={card.tier} delay={100 * (i + 1)}>
                <InteractiveCard
                  className={cn(
                    "p-8 h-full flex flex-col border",
                    card.featured ? "ring-1 ring-white/[0.1] bg-surface-card relative border-white/[0.05]" : "border-white/[0.02]",
                  )}
                >
                  <div className="mb-8">
                    {/* Inline with the tier label rather than pinned to the card
                        edge: the card clips its own corners, so a pinned badge
                        landed on top of the label instead of above the card. */}
                    <div className="flex items-center justify-between gap-3">
                      <span className={cn("text-[12px]", card.featured ? "text-ink" : "text-ink-dim")}>{card.audience}</span>
                      {card.featured && (
                        <span className="bg-ink text-on-ink text-[12px] px-3 py-1 rounded-full font-semibold">Recommended</span>
                      )}
                    </div>
                    <h3 className="text-2xl font-light text-ink mt-2 mb-4 tracking-tight">{def.name}</h3>
                    <div className="flex items-baseline gap-1">
                      <span className="text-4xl font-light text-ink">{formatRand(def.priceZAR)}</span>
                      <span className="text-ink-dim font-light text-sm">/mo</span>
                    </div>
                    <p className="text-ink-dim text-[12px] mt-2 font-light h-4">{year ? `or ${year}` : ""}</p>
                    <p className="text-ink-muted text-sm mt-3 font-light leading-relaxed">{card.blurb}</p>
                  </div>
                  <ul className="space-y-4 mb-12 flex-grow">
                    {card.features.map((feature) => (
                      <li key={feature} className={cn("flex items-start gap-3 text-sm font-light", card.featured ? "text-ink" : "text-ink/70")}>
                        <CheckCircle2 className={cn("w-4 h-4 mt-0.5 flex-none", card.featured ? "text-ink/60" : "text-ink/30")} />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={def.priceZAR === 0 ? "/signup" : SELF_SERVE_CHECKOUT ? "/signup" : "/contact-sales"}
                    className={cn(
                      "block w-full py-4 rounded-xl text-center text-sm font-medium transition-all duration-300",
                      card.featured
                        ? "bg-ink text-on-ink hover:bg-white hover:-translate-y-[2px] shadow-[0_0_40px_rgba(255,255,255,0.05)]"
                        : "border border-white/[0.04] bg-surface-raised text-ink hover:bg-surface-control",
                    )}
                  >
                    {def.priceZAR === 0 || SELF_SERVE_CHECKOUT ? "Get Started" : "Choose " + def.name}
                  </Link>
                </InteractiveCard>
              </ScrollReveal>
            );
          })}
        </div>

        {/* Enterprise and Partner */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
          <ScrollReveal delay={100}>
            <InteractiveCard className="p-8 h-full flex flex-col border border-white/[0.02]">
              <span className="text-[12px] text-ink-dim">Larger companies</span>
              <h3 className="text-2xl font-light text-ink mt-2 mb-4 tracking-tight">{enterprise.name}</h3>
              <div className="flex items-baseline gap-1 mb-4">
                <span className="text-ink-dim font-light text-sm mr-1">From</span>
                <span className="text-4xl font-light text-ink">{formatRand(enterprise.fromPriceZAR)}</span>
                <span className="text-ink-dim font-light text-sm">/mo</span>
              </div>
              <p className="text-ink-muted text-sm font-light leading-relaxed mb-8 flex-grow">
                For 46 or more people. Members, projects, calls, storage and payroll set by agreement,
                with an annual invoice paid by EFT and a named contact at MiraiStack.
              </p>
              <Link href="/contact-sales" className="block w-full py-4 rounded-xl border border-white/[0.04] bg-surface-raised text-ink text-center text-sm font-medium hover:bg-surface-control transition-all duration-300">
                Contact Sales
              </Link>
            </InteractiveCard>
          </ScrollReveal>
          <ScrollReveal delay={200}>
            <InteractiveCard className="p-8 h-full flex flex-col border border-white/[0.02]">
              <span className="text-[12px] text-ink-dim">Agencies</span>
              <h3 className="text-2xl font-light text-ink mt-2 mb-4 tracking-tight">Partner</h3>
              <div className="flex items-baseline gap-1 mb-4">
                <span className="text-4xl font-light text-ink">{formatRand(PARTNER_PRICE)}</span>
                <span className="text-ink-dim font-light text-sm">/mo</span>
              </div>
              <p className="text-ink-muted text-sm font-light leading-relaxed mb-8 flex-grow">
                Run Orbit for your clients. Includes your own Growth workspace and 5 client workspaces on Starter.
                Each extra client workspace is {formatRand(PARTNER_EXTRA_CLIENT)} a month, and you set the price your clients pay.
              </p>
              <Link href="/contact-sales" className="block w-full py-4 rounded-xl border border-white/[0.04] bg-surface-raised text-ink text-center text-sm font-medium hover:bg-surface-control transition-all duration-300">
                Become a partner
              </Link>
            </InteractiveCard>
          </ScrollReveal>
        </div>

        {!SELF_SERVE_CHECKOUT && (
          <p className="mt-10 mx-auto max-w-2xl text-center text-sm text-ink-muted font-light leading-relaxed">
            {CHECKOUT_PAUSED_NOTE}{" "}
            <Link href="/contact-sales" className="text-ink underline underline-offset-4 decoration-white/20 hover:decoration-white/60 transition-colors">
              Contact sales
            </Link>
          </p>
        )}
      </section>

      {/* What you don't pay for */}
      <section className="py-24 px-8 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
          <ScrollReveal>
            <div className="flex gap-6">
              <Wallet className="w-6 h-6 text-ink/40 flex-none mt-1" />
              <div>
                <h4 className="text-lg font-light text-ink mb-2">Your payment accounts, your fees</h4>
                <p className="text-ink-muted text-sm leading-relaxed font-light">
                  Connect your own PayFast or Yoco account to get invoices paid online, and your own Stitch account to pay salaries.
                  Their fees go straight to them, and Orbit adds nothing on top.
                </p>
              </div>
            </div>
          </ScrollReveal>
          <ScrollReveal delay={100}>
            <div className="flex gap-6">
              <MessageCircle className="w-6 h-6 text-ink/40 flex-none mt-1" />
              <div>
                <h4 className="text-lg font-light text-ink mb-2">Add-ons, when you need more</h4>
                <ul className="text-ink-muted text-sm leading-relaxed font-light space-y-1">
                  {ADD_ONS.map(([what, price]) => (
                    <li key={what}><span className="text-ink/80">{what}:</span> {price}</li>
                  ))}
                </ul>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* Included Capabilities Section */}
      <section className="py-40 px-8 bg-surface-card/30 border-y border-white/[0.04]">
        <div className="max-w-7xl mx-auto">
          <ScrollReveal>
            <div className="mb-20 text-center">
              <Eyebrow index="01">Operational Unlock</Eyebrow>
              <h2 className="text-4xl md:text-5xl font-light tracking-tight mt-4 text-ink">What OrbitOS pricing unlocks</h2>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-12">
            {[
              { icon: Target, title: "Project Control", desc: "Granular oversight of every active workstream without the overhead of manual tracking." },
              { icon: Shield, title: "Member Visibility", desc: "Know who is carrying the load and where the friction points are in real-time." },
              { icon: Zap, title: "Delivery Rhythm", desc: "Automated triggers keep your delivery cadence consistent, preventing project drift." },
              { icon: Layers, title: "Execution Structure", desc: "A deterministic framework for how work moves from concept to delivery." },
              { icon: Wallet, title: "Getting Paid", desc: "Invoices with a Pay online link, automatic reminders, and payments recorded in your books the moment they land." },
              { icon: Shield, title: "Payroll Done", desc: "Payslips, leave and salary payouts in the same place as the rest of your business." }
            ].map((item, i) => (
              <ScrollReveal key={i} delay={i * 50}>
                <div className="flex gap-6">
                  <div className="flex-none pt-1">
                    <item.icon className="w-6 h-6 text-ink/40" />
                  </div>
                  <div>
                    <h4 className="text-lg font-light text-ink mb-2">{item.title}</h4>
                    <p className="text-ink-muted text-sm leading-relaxed font-light">{item.desc}</p>
                  </div>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* Comparison Section */}
      <section className="py-40 px-8 max-w-7xl mx-auto">
        <ScrollReveal>
          <div className="mb-16">
            <h2 className="text-4xl font-light tracking-tight text-ink">Plan Comparison</h2>
          </div>
        </ScrollReveal>
        <ScrollReveal delay={100}>
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead>
                <tr className="border-b border-white/[0.04]">
                  <th className="py-6 text-[12px] text-ink-dim">Capabilities</th>
                  <th className="py-6 text-[12px] text-ink-dim w-[15%]">Free</th>
                  <th className="py-6 text-[12px] text-ink-dim w-[15%]">Starter</th>
                  <th className="py-6 text-[12px] w-[15%] text-ink">Growth</th>
                  <th className="py-6 text-[12px] text-ink-dim w-[15%]">Business</th>
                  <th className="py-6 text-[12px] text-ink-dim w-[15%]">Enterprise</th>
                </tr>
              </thead>
              <tbody className="text-sm font-light text-ink-muted">
                {[
                  { label: "Price a month", values: ["R0", formatRand(TIER_DEFINITIONS.foundational.priceZAR), formatRand(TIER_DEFINITIONS.studio_core.priceZAR), formatRand(TIER_DEFINITIONS.business.priceZAR), "From " + formatRand(enterprise.fromPriceZAR)] },
                  { label: "Price a year", values: ["R0", formatRand(TIER_DEFINITIONS.foundational.annualPriceZAR), formatRand(TIER_DEFINITIONS.studio_core.annualPriceZAR), formatRand(TIER_DEFINITIONS.business.annualPriceZAR), "Agreed"] },
                  { label: "Owners", values: ["1", "1", "3", "5", "5"] },
                  { label: "Members", values: ["2", "5", "15", "40", "41+"] },
                  { label: "Active projects", values: ["3", "10", "50", "Unlimited", "Unlimited"] },
                  { label: "Clients pay invoices online", values: ["Bank transfer", "Yes", "Yes", "Yes", "Yes"] },
                  { label: "Payroll employees", values: ["None", "5", "15", "50", "Agreed"] },
                  { label: "Salary payouts by Stitch", values: ["None", "None", "Yes", "Yes", "Yes"] },
                  { label: "People per call", values: ["2", "4", "10", "12", "Up to 12"] },
                  { label: "Video minutes a month, per person in a call", values: ["500", "2,000", "5,000", "15,000", "Agreed"] },
                  { label: "Outside guests per call", values: ["None", "2", "5", "10", "Agreed"] },
                  { label: "Client guests per meeting", values: ["None", "3", "10", "20", "Agreed"] },
                  { label: "Transcripts and AI recaps a month", values: ["None", "20", "100", "300", "Up to 500"] },
                  { label: "Recording minutes a month", values: ["None", "120", "600", "1,000", "Agreed"] },
                  { label: "Vault storage", values: ["100 MB", "1 GB", "5 GB", "20 GB", "Up to 20 GB"] },
                  { label: "Vault documents", values: ["25", "200", "1,000", "2,000", "Up to 2,000"] },
                  { label: "Chat images a month", values: ["100", "1,000", "3,000", "3,000", "3,000"] },
                  { label: "Departments", values: ["None", "None", "10", "50", "Agreed"] },
                  { label: "API tokens per person", values: ["None", "2", "5", "10", "Up to 10"] },
                  { label: "Monthly health report", values: ["None", "1 owner", "All 3 owners", "All 5 owners", "All 5 owners"] },
                  { label: "Support", values: ["Guides", "Email", "Email and WhatsApp", "Priority", "Named contact"] }
                ].map((row, i) => (
                  <tr key={i} className="border-b border-white/[0.04] group hover:bg-white/[0.01] transition-colors">
                    <td className="py-6 text-ink/70">{row.label}</td>
                    {row.values.map((val, j) => (
                      <td key={j} className={cn("py-6", j === 2 && "text-ink font-medium")}>{val}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ScrollReveal>
      </section>

      {/* FAQ Section */}
      <section className="py-32 px-8 bg-surface-card/50 border-y border-white/[0.04]">
        <div className="max-w-3xl mx-auto">
          <ScrollReveal>
            <h2 className="text-3xl font-light tracking-tight text-ink mb-12 text-center">Frequently Asked Questions</h2>
          </ScrollReveal>
          <div className="space-y-12">
            {[
              { q: "Do you charge per user?", a: "No. Each plan is one price for the whole workspace, up to its number of people. If you need one or two more people without moving up a plan, add them as extra users." },
              { q: "Are prices including VAT?", a: "Prices are shown excluding VAT, per month, in rand." },
              { q: "What do online payments and payouts cost?", a: "You connect your own PayFast, Yoco or Stitch account, and their fees are charged by them directly. Orbit adds nothing to them." },
              { q: "Can I move between plans?", a: "Yes. Move up as your team grows, or down at the end of a month. Nothing you've made is deleted when you move down; you just can't add more past the new plan's limits." },
              { q: "I'm already on Standard or Pro. Does my price change?", a: "Standard is now Starter and Pro is now Growth, with more room on both. If you're already subscribed, you keep paying R299 or R699 a month for now. We'll give you 30 days' notice before that changes." },
              { q: "Is there a long-term commitment?", a: "No. Monthly plans are month to month. Paying yearly gets you two months free." },
              { q: "How do I pay for a plan right now?", a: "We're choosing the best payment gateway for South African businesses. Until it's connected, contact sales or request an upgrade from Settings, Billing, and we'll move your workspace across and invoice you directly." }
            ].map((faq, i) => (
              <ScrollReveal key={i} delay={i * 50}>
                <div>
                  <h4 className="text-lg font-light text-ink mb-3">{faq.q}</h4>
                  <p className="text-ink-muted text-sm leading-relaxed font-light">{faq.a}</p>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-32 px-8">
        <ScrollReveal>
          <div className="max-w-5xl mx-auto rounded-[32px] bg-surface-card p-16 md:p-24 text-center ring-1 ring-white/[0.04] shadow-[inset_0_1px_0_rgba(255,255,255,0.02)] relative overflow-hidden">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-px h-32 bg-gradient-to-b from-ink/30 to-transparent"></div>
            <h2 className="text-4xl md:text-6xl font-light tracking-tight mb-8 text-ink">Ready to exit the chaos?</h2>
            <p className="text-lg text-ink-muted font-light mb-12 max-w-xl mx-auto">
              Free for teams of three. No card needed, billed in rand when you grow.
            </p>
            <div className="flex flex-col md:flex-row items-center justify-center gap-6">
              <Link href="/signup" className="inline-block bg-ink text-on-ink px-10 py-4 rounded-xl font-medium text-[15px] hover:bg-white hover:-translate-y-[2px] transition-all duration-300">
                Get Started
              </Link>
            </div>
          </div>
        </ScrollReveal>
      </section>

      <MarketingFooter />
    </main>
  );
}

// Minimal utility function for conditional classes
function cn(...classes: (string | boolean | undefined)[]) {
  return classes.filter(Boolean).join(' ');
}
