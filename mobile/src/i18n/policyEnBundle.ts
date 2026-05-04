/**
 * English-only policy copy merged at runtime into `en` resources in `index.ts`.
 * [DRAFT — LEGAL REVIEW REQUIRED] — not legally binding until counsel approves per jurisdiction.
 * Other locales fall back to these strings via i18next until native legal translations exist.
 */
export const enPolicyBundle: Record<string, unknown> = {
  policies: {
    common: {
      draft_banner:
        "DRAFT — LEGAL REVIEW REQUIRED. This text is a technical placeholder for hospitality booking UX; it is not legal advice and is not guaranteed to comply with GDPR, CCPA, PIPEDA, or local law until reviewed by qualified counsel.",
      last_updated_label: "Last updated",
      operator: "Stayline Luxury Booking",
      contact_email: "info@skylineegypttours.com",
      contact_phone: "+20 122 1232504",
      address_sample:
        "Rock Residence, 8 El Forsen Building — Ankara Street — Sheraton — Heliopolis, Cairo Governorate 1179, Egypt (replace with your registered legal entity address).",
      governing_note:
        "Governing law and dispute resolution clauses below are placeholders only — specify the courts and law your counsel selects.",
    },
    index: {
      meta_title: "Policies & legal | Stayline Luxury Booking",
      meta_description:
        "Privacy, terms, cancellation, payment, cookies, and acceptable use policies for Stayline Luxury Booking.",
      title: "Policies & legal",
      subtitle:
        "Review the documents that apply when you browse, book, or create an account with Stayline Luxury Booking.",
      card_privacy: "Privacy Policy",
      card_privacy_desc: "What we collect, why we process it, retention, and your choices.",
      card_terms: "Terms & Conditions",
      card_terms_desc: "Using our service, accounts, bookings, liability limits, and disputes.",
      card_cancellation: "Cancellation Policy",
      card_cancellation_desc: "Deadlines, refunds, no-shows, and force majeure (summary level).",
      card_payment: "Payment Policy",
      card_payment_desc: "Methods, currencies, security, refunds, and chargebacks (summary level).",
      card_cookies: "Cookie Policy",
      card_cookies_desc: "Cookies and similar technologies on our website and app.",
      card_acceptable: "Acceptable Use",
      card_acceptable_desc: "Prohibited conduct, enforcement, and account restrictions.",
    },
    privacy: {
      meta_title: "Privacy Policy | Stayline Luxury Booking",
      meta_description: "How Stayline Luxury Booking collects, uses, and protects personal data.",
      page_title: "Privacy Policy",
      s1_h: "Who we are",
      s1_p:
        "This Privacy Policy describes how Stayline Luxury Booking (“we”, “us”) processes personal data when you use our website, mobile application, and related booking services operated in connection with Skyline Egypt Tours hospitality offerings. Contact us using the details in the footer of the application.",
      s2_h: "Data we collect",
      s2_p:
        "We may collect identifiers (name, email, phone), reservation and payment-related data you submit, device and usage diagnostics for security and reliability, and communications you send to support. Exact categories depend on features you use (e.g. payments, door access, marketing opt-ins).",
      s3_h: "Purposes and legal bases (high level)",
      s3_p:
        "We process data to provide and improve the booking service, authenticate users, prevent fraud, comply with law, and — where you opt in — send marketing. Where GDPR-style laws apply, we rely on contract necessity, legitimate interests balanced against your rights, consent where required, and legal obligation where applicable.",
      s4_h: "Sharing",
      s4_p:
        "We may share data with payment processors, cloud hosting providers, analytics vendors bound by contract, and professional advisers when required. We do not sell personal data as a business model; any “sale/share” wording required by US state laws should be refined by counsel.",
      s5_h: "International transfers",
      s5_p:
        "Your data may be processed in countries where we or our subprocessors operate. We use appropriate safeguards (e.g. Standard Contractual Clauses) where legally required — confirm with counsel.",
      s6_h: "Retention & security",
      s6_p:
        "We retain booking and account records as needed for legal, tax, and dispute resolution purposes, then delete or anonymise where feasible. We implement technical and organisational measures appropriate to risk; no method is 100% secure.",
      s7_h: "Your rights",
      s7_p:
        "Depending on jurisdiction, you may have rights to access, rectify, erase, restrict, port, or object to certain processing, and to withdraw consent. Contact us to exercise rights; you may also lodge a complaint with a supervisory authority where applicable.",
      s8_h: "Children & updates",
      s8_p:
        "Our services are not directed to children under 16 (or higher age where required). We may update this Policy; material changes should be communicated as your counsel advises.",
    },
    terms: {
      meta_title: "Terms & Conditions | Stayline Luxury Booking",
      meta_description: "Terms governing use of Stayline Luxury Booking services.",
      page_title: "Terms & Conditions",
      s1_h: "Agreement",
      s1_p:
        "By accessing or using Stayline Luxury Booking you agree to these Terms and our Privacy Policy. If you do not agree, do not use the service.",
      s2_h: "Eligibility & accounts",
      s2_p:
        "You must provide accurate registration information and safeguard credentials. You are responsible for activity under your account unless you notify us promptly of compromise.",
      s3_h: "Bookings & pricing",
      s3_p:
        "Room availability, rates, taxes, and fees displayed are informational until a booking is confirmed according to the checkout flow. Currency conversion, bank fees, and OTA-specific rules may apply as disclosed at purchase.",
      s4_h: "Payments",
      s4_p:
        "You authorise us and payment partners to charge selected payment methods for confirmed bookings and authorised extras. Chargebacks and fraud may result in cancellation or account action as permitted by law.",
      s5_h: "Liability",
      s5_p:
        "To the maximum extent permitted by law, we are not liable for indirect, incidental, special, consequential, or punitive damages. Our aggregate liability for claims relating to the service should be capped as your counsel recommends (placeholder: fees paid in the 12 months preceding the claim).",
      s6_h: "Third parties & links",
      s6_p:
        "The service may reference third-party hotels, tours, or integrations. Their terms govern those relationships; we are not responsible for third-party sites or services.",
      s7_h: "Suspension & termination",
      s7_p:
        "We may suspend or terminate access for breach, risk, or legal reasons. You may stop using the service at any time; provisions that by nature survive will continue.",
      s8_h: "Governing law & disputes",
      s8_p:
        "PLACEHOLDER: Specify governing law and exclusive jurisdiction / arbitration as counsel directs. Until then, do not rely on this clause for enforcement.",
    },
    cancellation: {
      meta_title: "Cancellation Policy | Stayline Luxury Booking",
      meta_description: "Cancellation windows, refunds, and no-shows for Stayline bookings.",
      page_title: "Cancellation Policy",
      s1_h: "Scope",
      s1_p:
        "This policy summarises how cancellations and refunds may work for bookings made through Stayline Luxury Booking. Property-specific rules, rate plans, and channel (direct vs OTA) may override — always show the rule set confirmed at checkout.",
      s2_h: "Guest-initiated cancellation",
      s2_p:
        "PLACEHOLDER: Define free-cancellation windows (e.g. 24h / 48h / 7 days before check-in) and partial refund tiers. Tie percentages to local consumer regulations.",
      s3_h: "No-show & early departure",
      s3_p:
        "No-shows may be charged up to the full stay or first night as permitted by law and the rate plan. Early departure may be non-refundable unless required otherwise.",
      s4_h: "Property / force majeure",
      s4_p:
        "If a property cannot honour a booking due to closure, safety, or force majeure events, we will seek commercially reasonable alternatives or refunds as applicable law requires.",
      s5_h: "Chargebacks",
      s5_p:
        "Chargebacks after a valid stay or after agreed cancellation fees may be disputed with evidence; abusive chargeback patterns may lead to account suspension.",
      s6_h: "OTA bookings",
      s6_p:
        "Bookings imported from OTAs follow the OTA’s cancellation policy and contract; our app may display them read-only — reconcile wording with your Booking.com / channel manager agreements.",
      s7_h: "Contact",
      s7_p:
        "For cancellation assistance, contact support using the email or phone shown in the app footer, referencing your booking reference.",
    },
    payment: {
      meta_title: "Payment Policy | Stayline Luxury Booking",
      meta_description: "Payment methods, security, refunds, and chargebacks for Stayline.",
      page_title: "Payment Policy",
      s1_h: "Accepted methods",
      s1_p:
        "We may accept major cards and other methods shown at checkout. Availability depends on your region, processor support, and fraud screening outcomes.",
      s2_h: "Authorisation & capture",
      s2_p:
        "We may authorise or capture funds according to the booking workflow (e.g. deposit now, balance at check-in). Display exact behaviour in checkout copy reviewed by finance/legal.",
      s3_h: "Currency & FX",
      s3_p:
        "Displayed currency may be converted by your bank; FX fees and rounding are governed by your card issuer. Multi-currency presentation should be validated with your payment gateway.",
      s4_h: "Security",
      s4_p:
        "Card data should be tokenised by PCI-DSS compliant providers; we do not store full PAN on application servers. Never share OTPs or passwords with anyone claiming to be support.",
      s5_h: "Refunds",
      s5_p:
        "Refunds, where due, are processed to the original payment method when possible; timing depends on banks (typically 5–10 business days).",
      s6_h: "Chargebacks & fraud monitoring",
      s6_p:
        "We monitor transactions for fraud patterns and may delay or cancel suspicious bookings. Provide requested KYC or card verification when asked to release holds.",
      s7_h: "Invoices & taxes",
      s7_p:
        "Tax invoices or VAT treatment depend on your entity structure — add templates and registration numbers after accounting review.",
    },
    cookies: {
      meta_title: "Cookie Policy | Stayline Luxury Booking",
      meta_description: "How Stayline uses cookies and similar technologies.",
      page_title: "Cookie Policy",
      s1_h: "What are cookies?",
      s1_p:
        "Cookies are small text files stored on your device. We also use similar technologies (local storage, pixels) for session management, preferences, analytics, and security.",
      s2_h: "Categories we use",
      s2_p:
        "Strictly necessary cookies enable login, security, and load balancing. Analytics cookies help us understand usage. Marketing cookies, if any, require consent where mandated.",
      s3_h: "Third-party cookies",
      s3_p:
        "Payment, maps, analytics, or support widgets may set their own cookies governed by those vendors’ policies — list them precisely after vendor audit.",
      s4_h: "Managing preferences",
      s4_p:
        "Use browser controls to block or delete cookies. On web, you may provide a consent banner and preference centre as your privacy counsel requires.",
      s5_h: "Do Not Track & updates",
      s5_p:
        "There is no uniform DNT standard; describe your approach. We may update this Cookie Policy when technologies change.",
    },
    cta: {
      view_terms: "Terms & Conditions",
      view_privacy: "Privacy Policy",
      hub: "Policies & legal",
      checkout_note: "Review:",
      confirmation_note: "Booking policies:",
    },
    acceptable_use: {
      meta_title: "Acceptable Use Policy | Stayline Luxury Booking",
      meta_description: "Rules for acceptable use of Stayline Luxury Booking services.",
      page_title: "Acceptable Use Policy",
      s1_h: "Permitted use",
      s1_p:
        "You may use Stayline Luxury Booking only for lawful hospitality booking and account management in line with these Terms and applicable law.",
      s2_h: "Prohibited conduct",
      s2_p:
        "You must not: (a) attempt unauthorised access to systems or data; (b) scrape or overload the service; (c) submit malware; (d) harass staff or guests; (e) commit fraud or payment abuse; (f) resell access without permission; (g) circumvent technical limits.",
      s3_h: "Content you provide",
      s3_p:
        "You warrant you have rights to any content you upload (e.g. reviews, attachments) and grant us a licence to host and display it for service operation.",
      s4_h: "Monitoring & enforcement",
      s4_p:
        "We may monitor usage for security and compliance, remove content, suspend accounts, and cooperate with law enforcement when legally required.",
      s5_h: "Reporting",
      s5_p:
        "Report abuse to the contact details in the app footer with evidence and booking references where relevant.",
    },
  },
};
