export const site = {
  name: "ElVIORA Studios",
  shortName: "ElVIORA",
  tagline: "Facial aesthetics planning, elevated.",
  description:
    "AI-powered facial aesthetics planning for clinics — 2D consultation analysis and interactive 3D treatment visualization. For professional consultation only; simulations are not guaranteed clinical outcomes.",
  /** Clinical planning app (production: https://app.elviora.cosmetic). */
  appUrl: process.env.NEXT_PUBLIC_APP_URL || "https://app.elviora.cosmetic",
  /** Public marketing site (production: https://elviora.cosmetic). */
  marketingUrl:
    process.env.NEXT_PUBLIC_MARKETING_URL || "https://elviora.cosmetic",
  email: "studios@elviora.com",
  phone: "+1 (800) 555-0148",
  domains: {
    marketing: "elviora.cosmetic",
    www: "www.elviora.cosmetic",
    app: "app.elviora.cosmetic"
  }
} as const;

export const navPrimary = [
  { href: "/product", label: "Product" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/use-cases", label: "Use cases" },
  { href: "/pricing", label: "Pricing" },
  { href: "/about", label: "About" }
] as const;

export const pricingTiers = [
  {
    id: "atelier",
    name: "Atelier",
    price: 149,
    cadence: "mo",
    blurb: "For solo practitioners who need polished 2D consultations.",
    features: [
      "2D consultation workspace",
      "AI facial analysis & measurements",
      "Before / after planning views",
      "Treatment report export",
      "1 practitioner seat",
      "Email support"
    ],
    cta: "Start Atelier",
    highlighted: false,
    seats: 1
  },
  {
    id: "studio",
    name: "Studio",
    price: 349,
    cadence: "mo",
    blurb: "The complete hybrid workflow — 2D speed with 3D planning depth.",
    features: [
      "Everything in Atelier",
      "Interactive 3D facial reconstruction",
      "Procedure simulation on mesh",
      "Clinic branding on reports",
      "Up to 5 practitioner seats",
      "Priority onboarding & training"
    ],
    cta: "Start Studio",
    highlighted: true,
    seats: 5
  },
  {
    id: "maison",
    name: "Maison",
    price: 799,
    cadence: "mo",
    blurb: "Multi-location clinics that need governance, scale, and white-glove support.",
    features: [
      "Everything in Studio",
      "Unlimited seats (fair use)",
      "SSO & role-based access (roadmap)",
      "Dedicated success manager",
      "Custom workflows & API access",
      "Security review package"
    ],
    cta: "Talk to sales",
    highlighted: false,
    seats: 25
  }
] as const;

export type PlanId = (typeof pricingTiers)[number]["id"];

export const faqs = [
  {
    q: "Is ElVIORA a medical device or diagnostic tool?",
    a: "No. ElVIORA Studios is a professional consultation and visualization platform. Simulations and measurements support planning conversations — they are not diagnoses and do not guarantee clinical outcomes."
  },
  {
    q: "What is the difference between 2D and 3D modes?",
    a: "2D Consultation Mode is built for fast appointments: upload, analyze, plan, and communicate in seconds. 3D Planning Mode reconstructs a textured facial mesh for advanced orbit, region editing, and photorealistic visualization."
  },
  {
    q: "Can we try before we subscribe?",
    a: "Yes. Request a demo and we will walk your team through the hybrid workflow with your clinic’s consultation style in mind. Monthly plans can start after a guided evaluation."
  },
  {
    q: "Where does the Studio app run?",
    a: `The clinical workspace lives at ${site.domains.app}. This marketing site handles registration, billing, and support. After you subscribe, open the Studio from your account dashboard.`
  },
  {
    q: "How is patient imagery handled?",
    a: "Imagery is used for planning within your clinical session. See our Security page for the current privacy posture and the roadmap for clinic-controlled retention policies."
  },
  {
    q: "Who is ElVIORA built for?",
    a: "Aesthetic physicians, dermatology and plastic surgery clinics, injectors, and consultation-led practices that want clearer patient communication and more precise treatment planning."
  }
] as const;
