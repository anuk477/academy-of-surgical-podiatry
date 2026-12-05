# Academy Newsletter Studio

The client app is at `/studio/`. Locally, open http://localhost:5173/studio/ while `npm run dev` is running. Sign in with the password entered beside `ASP_STUDIO_PASSWORD` in the private `.env.local` file.

## Client workflow

1. Choose **New newsletter**, or open a saved draft.
2. Edit the subject, inbox preview, headings, main text and button links. Tick or untick Featured story, Education update, Research update, Membership, and Community & closing to include or omit them. Omitted sections retain their text for reuse; the preview, test emails and final delivery follow the saved choices. New drafts include all sections and use the current London month in the subject, for example **December Newsletter**. The existing Academy layout and smaller logo are built in.
3. Add attachments. These are attached files, not download links. Supported: PDF, DOC, DOCX, XLSX, PPTX, TXT, PNG and JPG. Maximum 5 MB per file, 10 files and 10 MB total.
4. In **Delivery**, choose the SendGrid mailing lists and/or saved segments, verified sender, reply-to address and unsubscribe setting. Open and click tracking start enabled for new newsletters; either can be unticked. Other optional settings include reporting categories and available IP pools.
5. Send a test to one to five explicitly entered addresses. Test messages use the `Test —` subject prefix and include the attachments. They are real emails and count toward the account's sending allowance.
6. Choose **Review & send**. Wait for the audience to be prepared. Review the subject, recipient count, sender, timing and files; then confirm the delivery in the confirmation dialog.

Save drafts with **Save draft** or Ctrl/Cmd+S. Content is saved privately on the server, not in the client's browser. Changes are not saved automatically. The client does not need a SendGrid login or API key.

To delete a saved draft, open it and select the bin icon beside **Save draft**, then confirm. Deleted drafts disappear from the active list and can be restored using **Deleted drafts** at the bottom of the sidebar. Unsaved edits to that draft are discarded. Deleting a draft keeps its attachments and delivery history, and does not cancel scheduled newsletters; cancel those separately from their delivery review page. Deleted drafts remain in private storage until an administrator applies the Academy's retention policy.

## Sending behaviour

This app uses the **SendGrid Mail Send API**, because Marketing Campaigns Single Sends does not support ordinary attachments. Recipients are exported from the selected SendGrid Marketing lists/segments. Duplicate email addresses are removed and each recipient has a separate personalization, so their email addresses are not exposed to other recipients.

Every message includes the verified sender's postal address and a SendGrid unsubscribe link. Global unsubscribe is the default; existing unsubscribe groups are available when the account permits reading them. Suppression rules are not bypassed. Audience counts are valid unique exported addresses before SendGrid applies its suppressions, bounces and unsubscribe rules.

Messages submitted here appear in **SendGrid Email Activity**, not the Marketing Single Sends dashboard. “Accepted by SendGrid” means the API accepted the messages, not that they reached an inbox. Delivery/open/click reporting remains in SendGrid; this app does not ingest Event Webhooks or report final delivery status.

The studio supports up to 50,000 unique addresses per delivery and submits them in batches of 200. Keep the page open until submission finishes. If interrupted between batches, reopen the delivery under **Recent deliveries** and continue the remaining messages. If a provider response is uncertain, the app stops: an administrator must check SendGrid Email Activity before any retry, because some messages may already have been accepted. Do not start another copy of the same newsletter to bypass that stop.

Scheduled sending uses SendGrid's native `send_at` setting, up to 72 hours ahead. All batches must be submitted before the selected time. Times in the client app use the browser's time zone. Scheduled batches can be cancelled from their review page at least ten minutes before their send time. The app cannot recall messages already sent. Once scheduled, SendGrid holds the accepted messages; the browser does not need to stay open after all batches are accepted.

Mail Send uses the account's **Email API sending quota**, which may be separate from its Marketing Campaigns subscription. Check the account's Email API allowance before a large delivery.

## Standard IONOS Web Hosting deployment

Requirements: HTTPS, PHP 8.2 or newer, working PHP sessions, OpenSSL/HTTPS URL access, Fileinfo, and writable private storage. Set PHP memory limit to at least 128 MB, upload limit to 6 MB or greater and POST limit to 8 MB or greater. The PHP endpoint rejects individual files above the app's 5 MB limit. Enable only the extensions needed; no Node.js process or database server is required on IONOS.

1. Run `npm run build`, then `npm run studio:package` locally. The packaging command creates `tmp/studio-handover/`, including the public website build, private configuration examples, and a password hash generated from the locally configured studio password. It never includes the plaintext password or SendGrid API key. Do not upload the whole project or `.env.local`.
2. Upload **the contents of `public-web-root/`** from that handover folder into the IONOS domain's public web root. This includes the existing public Academy site as well as `/studio/` and `/api/studio.php`.
3. Put **`private/asp-studio-config.php` one directory above the public web root**, beside the existing private `asp-newsletter-config.php`. Keep both outside the public website. The latter supplies the existing SendGrid API key and newsletter list ID. If it has not yet been created on IONOS, use `asp-newsletter-config.example.php` as a guide and enter its values privately. Never upload API keys inside a public PHP source/template directory.
4. Edit the studio configuration's `origin` if the public site uses a different origin, such as `https://www.academyofsurgicalpodiatry.co.uk`. The origin must exactly match the site's scheme and hostname.
5. Ensure PHP can create and write `asp-studio-private/` beside these private configuration files. Restrict file access to the hosting account. It must stay outside the public root. The app creates separate `drafts`, `files`, `deliveries` and `security` directories.
6. Open `https://academyofsurgicalpodiatry.co.uk/studio/`, sign in with the chosen password, check the connected lists/senders, and send an intentional test email to the Academy team before the first newsletter.

The API key needs Mail Send; Marketing list/segment/contact export access; verified sender read access; batch creation and scheduled send cancellation. Optional unsubscribe group/IP pool read permissions enable those selectors. The app does not offer arbitrary API requests or expose the API key to the browser.

The public enquiry form also sends an automatic welcome email for new, opted-in newsletter subscribers. Keep its private welcome ledger writable outside the public web root; see [NEWSLETTER_SETUP.md](NEWSLETTER_SETUP.md) for the configuration and duplicate-prevention behaviour.

## Privacy, backups and access

This is a shared-password app for a small trusted Academy team. Logins expire after eight hours; cookies are HttpOnly, SameSite Strict and Secure on HTTPS. Mutations require a session CSRF token and approved origin; failed logins are rate limited. Save the password in a password manager and share it with the client securely.

The private data folder contains drafts, uploaded attachments, exported audience names/emails, delivery snapshots and login-rate-limit records. Back it up securely alongside the private configuration. Set a retention period appropriate to the Academy, and remove old data through your administrator's backup/retention process. There is no automatic deletion or multi-user account management. Avoid editing/removing delivery records while the app is submitting messages.

To rotate the studio password, generate a replacement password hash privately with PHP's `password_hash()` and update `passwordHash` in the private configuration. Existing sessions become invalid on their next request. Keep `.env.local` for local development only. Do not provide the client with SMTP or SendGrid credentials.

## Developer checks

- `npm run build`: creates the website and studio production build.
- `python tests/test_studio.py`: isolated TLS provider fixtures; no real emails or contact changes.
- `python tests/test_studio.py --serve`: disposable browser fixture at http://127.0.0.1:8787/studio/ (test-only password printed by the fixture).
- `npm run studio:check`: checks the saved local login, actual account metadata and Mail Send permission. Never sends an email.
- `python tests/test_enquiries.py` and `node --test tests/newsletter-draft.test.mjs`: existing public enquiry and newsletter draft regressions.

References: [SendGrid Mail Send](https://www.twilio.com/docs/sendgrid/api-reference/mail-send/mail-send), [contact exports](https://www.twilio.com/docs/sendgrid/api-reference/contacts/export-contacts), [scheduling](https://www.twilio.com/docs/sendgrid/for-developers/sending-email/scheduling-parameters), [scheduled send cancellation](https://www.twilio.com/docs/sendgrid/api-reference/cancel-scheduled-sends/create-a-batch-id).
