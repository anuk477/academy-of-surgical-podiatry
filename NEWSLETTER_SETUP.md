# Academy newsletter via Twilio SendGrid

The form is integrated with SendGrid Marketing Campaigns. The live **Academy news and programme updates** list has been created with ID `109f891b-8679-4ca7-b080-2d9cf826bdb1`. The new dedicated key has working Marketing access; list and consent field IDs are saved privately in `.env.local`. No existing or synthetic people have been imported and no campaigns have been sent. A full Email API key alone may not have Marketing access.

## Activate the list

1. Confirm Marketing → Contacts is available in the intended SendGrid account.
2. Use a dedicated API key with current **Marketing → Marketing** access (the documented `marketing.read` scope provides both read and write access to Email Marketing). The separate **Marketing Campaigns** permission applies to the legacy product. Never paste the key in chat or publish it. Store it as `SENDGRID_API_KEY` in private `.env.local`.
3. Run `node scripts/setup-newsletter.mjs`. It creates or reuses exactly **Academy news and programme updates** and Text custom fields `asp_full_name`, `asp_consented_at`, `asp_consent_source`, `asp_consent_text`. Their IDs are saved privately as `SENDGRID_NEWSLETTER_LIST_ID` and `SENDGRID_NEWSLETTER_FIELDS`. The script does not import people or send any campaigns.
4. Once access is working, verify the list and fields in SendGrid Marketing → Contacts. A real subscriber should submit the form with the optional-updates box selected; confirm their contact appears with the consent details. This last check involves that person's actual consent, rather than silently adding synthetic contacts to the live mailing list.

Configured and read back from SendGrid: `asp_full_name` → `e4_T`, `asp_consented_at` → `w1_T`, `asp_consent_source` → `w2_T`, `asp_consent_text` → `w3_T` (all Text fields).

The setup script is safe to rerun: it reuses the named list and matching Text fields. If duplicate list names or conflicting field types exist, it stops for review. It never modifies other contacts, suppressions, keys or campaigns.

## What is stored and when

Only a checked, boolean consent choice causes an import. The website sends a single-contact PUT to SendGrid with the fixed Academy list ID, email, first/last name for personalisation, and the full original name plus server-recorded UTC consent date, consent source URL and exact checkbox wording. Unicode names are preserved in the full-name field. A repeated email is submitted as an upsert rather than a new list entry. Profession and enquiry message are not shared with SendGrid.

Turnstile, origin/input validation and rate limits run first. The enquiry email is accepted before a newsletter request is made. Unchecked submissions make no SendGrid request and do not unsubscribe or alter an existing subscription. The endpoint never removes SendGrid unsubscribe suppressions.

SendGrid HTTP 202 means the import is **queued**, not completed. The site says the signup was submitted and asks visitors to allow a few minutes for processing. PHP logs record only the enquiry reference and import job ID so staff can check the job status; no names, addresses or keys are logged by this integration. Use SendGrid's `GET /v3/marketing/contacts/imports/{id}` if processing needs investigating. The original enquiry email contains the consent wording, UTC date, source and reference for follow-up. A real user submission has been verified in the Academy list with its name, email and all four consent fields populated.

If SendGrid rejects the request or is unavailable, the enquiry remains successful. The visitor is told automatic newsletter signup did not complete and their consent request is in the Academy email for follow-up. Staff should reconcile these requests rather than assuming every submitted request completed. The subscription list stays in SendGrid; a small private welcome ledger prevents duplicate welcome emails. There is no background retry queue.

## Automatic welcome email

New visitors who explicitly tick the optional email-updates checkbox receive **Welcome to the newsletter** from **Academy of Surgical Podiatry <info@academyofsurgicalpodiatry.co.uk>** after SendGrid accepts their contact import. The email uses the Academy logo, navy/gold design, a first-name greeting, a short explanation of the Academy Brief, a website button, the verified sender's postal address and a SendGrid unsubscribe link. Its HTML is in `server/php/lib/welcome-template.html`; the plain-text version is in `newsletter_welcome_payload()` in `server/php/lib/newsletter.php`.

This welcome acknowledges the signup request. Contact imports remain asynchronous: an accepted import is not proof of final processing or inbox delivery. Welcome messages use the SendGrid Mail Send API and appear in Email Activity with category `newsletter-welcome` and the enquiry reference in `asp_welcome_reference`. They use the Email API sending allowance. Open and click tracking are enabled, matching the newsletter defaults.

Unchecked submissions make no SendGrid requests. Before importing, the integration checks whether the address is already in the Academy list. Existing members are not sent another welcome. Global unsubscribes are checked and never removed automatically; SendGrid's other suppression rules remain active. A private per-address/list record and exclusive file lock prevent repeated form submissions from generating duplicate welcomes. The ledger stores a hash of the normalised email/list combination, status, time and reference, without storing names, email addresses or enquiry text.

Welcomes are enabled by default. Set `SENDGRID_WELCOME_ENABLED=0` locally, or `'welcomeEnabled' => false` in private production configuration, to disable them. The API key needs Marketing contact-read/write access, Mail Send, verified sender read access and global suppression read access. A verified Academy sender with a postal address is required. These capabilities have been checked against the configured account; SendGrid's sandbox accepted the generated welcome without delivering any email.

The default private ledger directory is `.asp-newsletter-data` one directory above the public web root. Production can set `welcomeDataDir` in the private newsletter config (the example uses `asp-newsletter-private` beside that config), or `ASP_NEWSLETTER_DATA_DIR`. PHP must be able to write there. Keep it outside the public website, restrict access, include it in backups and apply the Academy's retention policy. Removing a ledger can remove duplicate protection for pending requests; do not clear it while signup requests are running.

If welcome preparation or delivery fails, the enquiry and accepted list import remain successful. PHP logs record `ASP newsletter welcome needs follow-up` with the enquiry reference. A definite provider rejection may be retried on a later consented form submission. An uncertain sending response is marked `needs_review` and is never automatically retried; check SendGrid Email Activity before any manual resend. Existing subscribers are not welcomed retrospectively.

## Sending as the Academy

The newsletter list is managed in SendGrid; it is separate from the IONOS mailbox. A verified Academy sender with From and Reply-To `info@academyofsurgicalpodiatry.co.uk` and its postal address has been confirmed in SendGrid. Maintain that verified identity and authenticate the domain using SendGrid's supplied DNS records when available.

Use SendGrid's unsubscribe mechanism for newsletters and retain its suppression records. Include the appropriate sender identity/address in campaign settings. This form integration sends the individual welcome described above, without sending a newsletter campaign, editing existing campaigns or enabling a SendGrid list-triggered automation. Newsletter Studio handles normal newsletter delivery separately. Avoid configuring a second welcome automation for this list, which could send duplicate messages.

## IONOS deployment

Copy `server/asp-newsletter-config.example.php` to `asp-newsletter-config.php` **one directory above the public web root**, fill its API key, list ID and field IDs privately, and restrict filesystem permissions. The endpoint looks there by default. Alternatively supply the private environment variables or point `ASP_NEWSLETTER_CONFIG` to a private absolute config path. Do not put private configuration under the public directory or upload `.env.local`.

Rebuild with `npm run build` and upload `dist/` contents, including `api/_lib/newsletter.php` and `api/_lib/welcome-template.html`. PHP needs outbound verified HTTPS access to `api.sendgrid.com` and a writable private welcome ledger directory as described above. The website remains local until the IONOS upload is performed.

## Validation

`npm run build` and `python tests/test_enquiries.py` exercise the real PHP endpoint against isolated TLS Siteverify, SendGrid and SMTP fixtures. They cover opt-in-only imports and welcomes, existing-member/duplicate prevention, suppression handling, welcome failure recovery, uncertain-send protection, safe HTML greetings, fixed recipient/list, Unicode/full-name handling, consent metadata, no message sharing, async acceptance, permission/rate/malformed failures, and existing form protections. No test contacts are sent to the live list or external mailboxes. `python tests/test_enquiries.py --serve` uses a dummy widget only in a disposable test copy for browser review of newsletter confirmations and the captured welcome at `/welcome-preview.html`.

References: [SendGrid contact upsert](https://www.twilio.com/docs/sendgrid/api-reference/contacts/add-or-update-a-contact), [custom fields](https://www.twilio.com/docs/sendgrid/api-reference/custom-fields/create-custom-field-definition), [API permissions](https://www.twilio.com/docs/sendgrid/api-reference/api-key-permissions), [sender verification](https://www.twilio.com/docs/sendgrid/ui/sending-email/sender-verification).
