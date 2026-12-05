# Founding-edition specification alignment

Source: `Academy website bits .pdf`, founding edition, December 2026. Public content is based on pages 2-9; page 10 is developer handover and is not displayed as website copy.

## Implemented locally

| Specification | Implementation |
| --- | --- |
| Eight navigation destinations | `/`, `/about`, `/membership`, `/education`, `/research`, `/faculty`, `/governance`, `/contact` |
| Home | Establishment wording, four pillars, proposed direct-entry membership pathways, community and interest links |
| About | Revised vision, mission, five objectives and supplied founder welcome/attribution |
| Membership | All four grades with full eligibility text, Fellowship indicators, application/renewal and review/appeal wording |
| Education & CPD | Seven proposed course areas; entry criteria, supervision, approval and scope limitations |
| Research | Proposed opportunities, integrity requirements, external approvals and recognition criteria |
| Faculty | Contribution areas, future specialties, independent appointment criteria and clinical-placement/trainer safeguards; no unconfirmed faculty profiles |
| Governance | Proposed structure, professional responsibilities, complete regulatory-independence statement and policy-adoption status |
| Governance handbook | Updated eight-page Governance & Membership Handbook, version 0.4 (November 2026), available to view or download; supplied logo added to the cover and user-requested Draft, committee-review labels and cover discussion/approval sentence removed from the linked copy |
| Contact | Activated general-enquiries address confirmed by user: `info@academyofsurgicalpodiatry.co.uk`; specified form fields, optional message, sensitive-information notice and registration/application distinction |
| Branding | Supplied official logo; navy `#10233F`, gold `#C9A565`, white main backgrounds; existing editorial typography retained |
| Accessibility | Semantic navigation/headings, active-page state, labels, keyboard focus, responsive menu and reduced-motion support; skip link removed at the user's request |
| Footer | Academy name, education/research/professional-development strapline, Privacy, Website terms and Contact; Accessibility added |
| Static hosting | Build generates page directories with route-specific titles, descriptions and canonical `.co.uk` URLs |
| Launch restrictions | No paid applications, bookings, public directory, approved-training claims or unverified faculty names |

## Expression-of-interest form

The user confirmed email activation and authorised enabling the form without a legal-entity confirmation gate. The form now posts directly to a PHP endpoint, which emails info@academyofsurgicalpodiatry.co.uk using PHPMailer. The visitor stays on the website. The fixed sender/recipient cannot be overridden by form input; the visitor's validated address is used as Reply-To. Enquiries include profession, interest, optional message and the explicit optional-updates choice.

The form shows a reference and confirmation only after the mail server accepts the message. Failures preserve entered details and allow retry; pending submissions disable the fields and duplicate clicks. Cloudflare Turnstile is verified server-side before email delivery, requiring the `enquiry` action and exact approved hostname. Missing, invalid or expired tokens and verification outages prevent sending. Widget tokens reset after each attempt. Server validation, header-injection protection, a honeypot and temporary rate limits also protect the endpoint. There is no enquiry database. Optional marketing remains separate and unchecked; explicit opt-ins are submitted to a dedicated SendGrid newsletter list with name, email and consent date/source/wording. Other form fields are excluded. Newsletter provider failure does not fail the already-sent enquiry and is clearly explained in the confirmation. The privacy page describes both services. Account activation and production credentials are documented in `NEWSLETTER_SETUP.md`.

## Hosting and publication work still outstanding

- Standard IONOS Web Hosting is confirmed. Upload the production build with PHP enabled, then configure HTTPS and permanent `.com` to primary `.co.uk` redirects. See `IONOS_DEPLOYMENT.md`. Canonical URLs in the local build do not implement redirects or TLS.
- Confirm committee adoption, regulatory correspondence, policy versions, image permissions and public claims before publication.
- Add verified legal entity/registration information to the footer when supplied.
- No production deployment, DNS or domain changes were made as part of this local alignment.

## Validation

- Production build succeeds and generates 11 page documents (eight main destinations plus Privacy, Website terms and Accessibility).
- Direct main-page URLs return HTTP 200 with route-specific document titles.
- The 36 substantial public-copy passages checked against the PDF match after case and punctuation normalisation; all four pillar descriptions are present.
- Subsequent user-requested clarification expands Operating Department Practitioners (ODPs) and Foot Health Practitioners (FHPs) at first use on the home and membership pages.
- Browser review confirmed every main page renders with one main heading and the correct active-navigation state, without horizontal overflow on desktop or at 375px.
- Contact review covers the activated email, profession field, optional message, unchecked separate marketing choice, usable fields and contextual topic selection.
- IONOS SMTP authentication succeeded and accepted one clearly labelled real delivery test. Isolated TLS SMTP integration checks cover validation, header injection, fixed recipient, Reply-To, consent, rate limits, provider failure and recovery.
- Turnstile tests cover missing, invalid, expired and replayed tokens, mismatched hostname/action, non-boolean success, upstream failure and malformed responses. The real Cloudflare secret was validated, and a real widget token successfully passed through the protected endpoint to a local SMTP receiver.
- A real redeemed token replay was rejected without another email. Mobile browser review at 375px confirmed no horizontal overflow, retained form details after simulated SMTP failure, a fresh verification token on retry and successful resubmission.
- Isolated SendGrid integration tests verify explicit consent, no request when unchecked or Turnstile fails, fixed list ID, complete Unicode names, email/consent-only payloads, asynchronous acceptance, permission/rate/malformed-response failures and preservation of enquiry delivery. Browser review confirms the distinct newsletter signup confirmation.
