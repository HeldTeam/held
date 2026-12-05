# Launch country

[← Index](README.md)

**Decision 2:** find the best country to try HELD in. It should be friendly to both crypto and mental health.

**Recommendation: Australia.** The UK is the runner-up.

This was researched on 2 December 2026. Laws in both areas are changing fast, so confirm with Australian counsel before launch.

## What we looked for

| Criterion | What counts as "friendly" |
|---|---|
| **Crypto** | Using and accepting crypto is legal. There's a clear licensing path, now or soon. Licensed partners exist to handle payments and payouts in crypto. |
| **Mental health** | A 24/7 national crisis line. Services that understand complex trauma. No laws that ban AI tools near mental health. A clear line between wellness tools and medical devices. |
| **Fit for HELD** | English-speaking. People already hire help for everyday tasks through apps, which suits the HELD marketplace. Good digital payments. |
| **Cost** | Reasonable cost to operate and to reach users |

**What "crypto-friendly" turned out to mean (decisions 19–23):** users keep funds in their own wallet. HELD moves the funds for a task into an escrow smart contract it doesn't own, and helpers are paid in stablecoins for paying fiat bills and running errands.

## Update: the escrow model

**Australia is still the pick, but the bar is higher.**

| | Effect of the escrow model |
|---|---|
| **Australia** | From 31 March 2026, the expanded AML/CTF law covers more virtual-asset services (FATF-aligned), and escrow and swaps for users are likely in scope. Expect AUSTRAC enrolment, identity checks and monitoring. The Digital Assets Framework Act (from 9 April 2027) may apply if HELD's role counts as holding assets for others. **Get a crypto lawyer's opinion before building escrow.** |
| **UAE** | Worse. Paying helpers in non-dirham tokens is paying for a service, which onshore rules limit to licensed dirham payment tokens. |
| **UK** | Unchanged: strong, but the crypto regime only starts on 25 October 2027 |
| **Switzerland** | Clear custody and crypto rules, but still a small, expensive market |

See [privacy-and-compliance.md](privacy-and-compliance.md) for the full Australian picture.

## The shortlist

| | Crypto | Mental health | Fit for HELD | Main drawback |
|---|---|---|---|---|
| **Australia** | **Good.** Using and accepting crypto is legal. The Digital Assets Framework Act passed in April 2026 and takes effect on 9 April 2027, when crypto platforms will need a financial services licence. Stablecoins are being brought into a wider payments-licensing reform, which is still in draft. | **Strong.** Lifeline (13 11 14) runs 24/7. The Blue Knot Foundation, which calls itself the National Centre of Excellence for Complex Trauma, runs a helpline for adult survivors. No AI-therapy bans. | **Strong.** English-speaking, and booking help for tasks through an app is normal (Airtasker started in Sydney). | Crypto payment rules are still being finished. High operating costs. |
| **United Kingdom** | **Fair now, good from late 2027.** A new FCA crypto regime goes live on 25 October 2027, and firms can already apply for authorisation. Rules on promoting crypto are strict today. | **Strong.** Samaritans (116 123), the Shout text line (85258), high public awareness. No AI-therapy bans. | **Strong.** A large English-speaking market where task apps are common. | The crypto regime won't be live until late 2027 |
| **UAE** | **Strong for trading, weak for payments.** Dubai's VARA regime is mature, but the Central Bank only allows licensed dirham payment tokens to be used to pay for goods and services onshore. Dollar stablecoins can't be used at an ordinary checkout. | **Fair.** A modern federal Mental Health Law (in force 2024). The 800 HOPE support line (hours vary by source) and Abu Dhabi's 24/7 800-SAKINA line. | **Good.** English is widely used, and on-demand home services are common and cheap. | Crypto can't easily pay for services, which removes the main reason to choose it. Health data must generally stay in the country. |
| **Switzerland** | **Excellent.** A long-standing crypto hub, with new crypto and stablecoin licences expected from 2027 at the earliest. | **Good.** Die Dargebotene Hand (143). | **Weak.** A small, very expensive market with three main languages and fewer task marketplaces. | Cost and language |

**Ruled out early:**

- **United States:** crypto is increasingly welcome at federal level, but a growing patchwork of state laws bans or restricts AI near mental health (Illinois, Nevada, Tennessee, Maine, Rhode Island and others), and California and New York regulate companion chatbots. That's the biggest legal surface for HELD, and the most expensive market to reach.
- **Singapore:** restrictive towards retail crypto.
- **India:** 30% tax on crypto gains, 1% tax deducted at source on transfers, and mandatory FIU-IND registration. India also ranks first for crypto adoption, so it's worth revisiting later.
- **Ireland and the EU:** MiCA makes crypto rules clear across the EU, but GDPR's rules on health data and the EU AI Act add the most compliance work for a health-adjacent AI product. A good second-wave option.

## Why Australia

1. **Its mental-health fit is the best of the crypto-open countries.** Complex trauma has a dedicated national organisation and helpline (Blue Knot). The 24/7 crisis line (Lifeline) also offers a text service. The crisis pathway in [safety.md](safety.md) can be built around both.
2. **Crypto is legal and getting clearer.** The law on crypto platforms has passed, the AML/CTF law was expanded to cover more crypto services in March 2026, and stablecoin rules are moving into payments licensing. Users hold their own funds, and escrow is a contract HELD doesn't own (decision 21).
3. **The marketplace already matches local habits.** Paying someone through an app to do a chore is ordinary in Australia.
4. **There are no AI-therapy bans, and the device boundary is clear.** The TGA doesn't regulate software that doesn't diagnose, monitor or treat. HELD makes none of those claims (decision 4).
5. **It's English-speaking**, so the safety wording, testing and user research can start without translation.

## What to watch in Australia

| Area | What to check |
|---|---|
| **AI chatbot rules** | The eSafety industry codes, in force since 9 March 2026, require age assurance and safety measures for AI chatbots that can produce self-harm content. HELD is 18+ and isn't a companion, but confirm how the codes apply. |
| **Privacy** | Under the Privacy Act, health information is "sensitive information" and needs consent. The draft Tranche 2 reforms (exposure draft August 2026) would add a "fair and reasonable" test, 72-hour breach reporting and privacy impact assessments. |
| **Medical devices** | The TGA is reviewing its exclusion for digital mental-health tools (consultation closed December 2025). Avoid any claim that HELD manages mental health. |
| **Crypto timing** | The Digital Assets Framework Act applies from 9 April 2027. Payments-licensing reform (including stablecoins) was still in draft as of late 2026. |
| **Consumer law** | The Australian Consumer Law applies to marketplace claims, pricing and disclosure of the commission |
| **Cost** | Higher than the UAE or India for both operations and reaching users |

## Runner-up: the United Kingdom

The UK has equally strong mental-health support and a bigger market. Its new crypto regime only goes live in October 2027, though. Choose the UK if launch can wait until then, or if crypto turns out to be a minor part of HELD.

## Sources

- Digital Assets Framework Act: [Hall & Wilcox](https://hallandwilcox.com.au/news/digital-assets-reform-passes-18-month-licensing-window-opens-for-platform-operators/), [Gilbert + Tobin](https://www.gtlaw.com.au/insights/key-topics/regulation-in-motion/australia-passes-highly-anticipated-digital-asset-regulation), [ASIC roadmap](https://www.asic.gov.au/about-asic/news-centre/news-items/asics-roadmap-for-digital-assets-law-reform-implementation)
- Australian stablecoins and payments licensing: [Allens](https://www.allens.com.au/insights-news/insights/2025/10/the-rise-of-stablecoins-australian-regulatory-developments-and-their-global-context/), [Chainalysis](https://www.chainalysis.com/blog/australia-crypto-crossroads-2026/)
- Blue Knot helpline: [Blue Knot](https://www.blueknot.org.au/Helpline), [health.gov.au](https://www.health.gov.au/contacts/blue-knot-foundation)
- TGA exclusion for digital mental-health tools: [TGA guidance](https://www.tga.gov.au/resources/guidance/understanding-digital-mental-health-tool-software-conditional-exclusion)
- eSafety codes: [eSafety regulatory guidance, September 2026](https://www.esafety.gov.au/sites/default/files/2026-09/Online-Safety-Codes-and-Standards-Regulatory-Guidance-September2026.pdf)
- Privacy Act Tranche 2: [HSF Kramer](https://www.hsfkramer.com/en_US/insights/2026-09/the-draft-tranche-2-privacy-act-reforms-whats-there-whats-new-and-whats-missing), [MinterEllison](https://www.minterellison.com/articles/draft-tranche-2-privacy-reforms-what-they-mean-for-businesses)
- UK crypto regime: [HSF Kramer](https://www.hsfkramer.com/notes/fsrandcorpcrime/2026-posts/new-uk-cryptoasset-regime-greater-clarity-on-regulatory-perimeter-as-fca-authorisation-application-gateway-opens), [Burges Salmon](https://www.burges-salmon.com/our-thinking/the-uk-cryptoasset-regulatory-regime-where-we-are-now/)
- UAE crypto payments: [Muhami](https://muhami.ae/articles/accepting-crypto-payments-in-the-uae-merchant-sale-or-regulated-activity/), [Neos Legal](https://neoslegal.co/uae-crypto-regulation-h1-2026-cma-vara-dfsa-adgm-cbuae/)
- UAE mental health: [u.ae](https://u.ae/en/information-and-services/health-and-fitness/mental-health), [DLA Piper](https://knowledge.dlapiper.com/dlapiperknowledge/globalemploymentlatestdevelopments/2024/the-UAEs-new-Mental-Health-Law-comes-into-effect-)
- Swiss crypto reform: [Bär & Karrer](https://www.baerkarrer.ch/en/publications/switzerland-blockchain-und-crypto-assets), [Deloitte](https://www.deloitte.com/ch/en/services/tax/blogs/regulatory-update-new-rules-on-payment-tokens.html)
- US state AI mental-health laws: [Orrick](https://www.orrick.com/en/Insights/2026/04/2026-State-Chatbot-Laws-Key-Provisions-and-Regulatory-Trends), [Baker Botts](https://www.bakerbotts.com/thought-leadership/publications/2026/october/new-state-laws-regulating-ai-use-for-mental-healthcare)
- Crypto adoption: [The Block on the Chainalysis 2025 index](https://www.theblock.co/post/369420/india-leads-global-crypto-adoption-chainalysis)
- Australian AML/CTF reforms for virtual assets: [Home Affairs](https://www.homeaffairs.gov.au/about-us/our-portfolios/criminal-justice/anti-money-laundering-and-counter-terrorism-financing/anti-money-laundering-and-counter-terrorism-financing-amendment-act/changes-for-the-digital-or-virtual-assets-sector), [AUSTRAC](https://www.austrac.gov.au/amlctf-reform/about-reforms)
