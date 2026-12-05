# Publishing to Standard IONOS Web Hosting

The local form uses server-verified Cloudflare Turnstile and authenticated IONOS SMTP. A labelled email test was previously accepted by IONOS. The protected form has also passed real Cloudflare verification with a local mail receiver. The website has not yet been uploaded to hosting.

## Upload

1. Run `npm run build`.
2. In IONOS, connect the primary `academyofsurgicalpodiatry.co.uk` domain to the intended webspace directory and enable PHP 8.2 or later.
3. Configure the private Turnstile secret as described below and the SendGrid settings in `NEWSLETTER_SETUP.md`, then upload the **contents** of `dist/` into that directory, including `api/`, `api/_lib/`, its `.htaccess`, `assets/`, `documents/` and all generated page directories. Node.js is not required on the host.
4. Enable HTTPS and configure the desired redirects for alternate domains. The endpoint accepts the Academy's `.co.uk` and `.com` HTTPS origins, with or without `www`.
5. Submit a clearly labelled test enquiry on the published site, confirm it reaches the Academy mailbox and reply to it to check Reply-To. Also visit `/governance` and check the handbook download.

Do not upload `.env.local`, the source `server/` directory, `tests/`, `tmp/`, or any private mail configuration. Keep `api/_lib/.htaccess` in place to deny public access to library files.

## Mail transport

The deployed endpoint defaults to the IONOS Linux Web Hosting PHP mail transport. Its From, envelope sender and recipient are fixed to `info@academyofsurgicalpodiatry.co.uk`. The domain/mailbox must be associated with the hosting contract. Visitor details are included in the message; Reply-To is the visitor's validated email. Native mail does not require publishing a mailbox password.

If authenticated SMTP is preferred or native mail is unavailable, copy `server/asp-mail-config.example.php` to `asp-mail-config.php` **one directory above the public web root**, fill it privately and restrict its filesystem permissions. Set `transport` to `smtp`. The default endpoint looks in that location, or an absolute `ASP_MAIL_CONFIG` environment setting can select another private location. IONOS settings are `smtp.ionos.co.uk`, port 465, `ssl`, the full mailbox username and its mailbox password. TLS certificate and hostname verification remain enabled. Never place this config in the public directory.

Provider guidance: [IONOS sender requirements and PHPMailer](https://www.ionos.co.uk/help/hosting/no-sending-of-emails-with-a-different-sender-address/) and [IONOS SMTP settings](https://www.ionos.co.uk/help/index.php?id=2490).

## Turnstile verification

The managed Cloudflare widget is **Academy of Surgical Podiatry Enquiries**, sitekey `0x4AAAAAAGg784aduc2OkKal`, in the connected account. It allows `academyofsurgicalpodiatry.co.uk`, `academyofsurgicalpodiatry.com` (including their subdomains), `localhost` and `127.0.0.1`. The frontend uses the stable action `enquiry`.

For IONOS, copy `server/asp-turnstile-config.example.php` to `asp-turnstile-config.php` **one directory above the public web root**, copy the widget's secret privately into `secret`, and retain only the exact production hostnames in `hostnames`. Restrict file permissions. Alternatively configure the private server environment variables `TURNSTILE_SECRET` and `TURNSTILE_HOSTNAMES`, or point `ASP_TURNSTILE_CONFIG` at a private absolute config path. The backend refuses submissions without a secret; it never silently disables verification. No secret is included in `dist/`.

Local development reads `TURNSTILE_SECRET` and `TURNSTILE_HOSTNAMES=localhost,127.0.0.1` from ignored `.env.local`. The deployed PHP endpoint removes loopback names from its expected-hostname list. Public Cloudflare dummy secrets are rejected. Hosting must support outbound HTTPS with certificate verification (PHP OpenSSL and `allow_url_fopen` enabled) to Cloudflare Siteverify.

Each submission requires a non-empty token of at most 2048 bytes, `success === true`, action `enquiry`, and an exact approved hostname. Verification errors and provider/network failures prevent mail from being sent. The frontend clears and resets verification after every server submission attempt so retries obtain fresh tokens, and retains enquiry details on failure. Expiry, loading and retry messages are displayed alongside the widget. The privacy page explains Cloudflare's involvement.

Cloudflare guidance: [server validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/), [widget rendering](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/).

## Newsletter list

See `NEWSLETTER_SETUP.md`. Private `SENDGRID_API_KEY`, list ID and consent field IDs are read from local `.env.local` or `asp-newsletter-config.php` outside the production public web root. The endpoint contacts SendGrid only for a checked optional-updates box and only after Turnstile and enquiry mail acceptance. No marketing campaigns are sent by this endpoint. Configure the Academy's verified sender and unsubscribe settings in SendGrid before sending newsletters.

## Local development and verification

Run `npm run dev`; Vite starts a PHP endpoint on loopback and proxies `/api`. PHP 8.2+ must be available via `PHP_BINARY`, PATH or the workspace's ignored `tmp/php/php.exe`. Local SMTP settings are read privately from `.env.local`; only `VITE_` variables are exposed by Vite to browser code, and these mail settings use `ASP_`.

Run `npm run build` followed by `python tests/test_enquiries.py` for integration tests using temporary trusted TLS certificates and loopback Siteverify, SendGrid and SMTP servers. Tests replace provider URLs only in a disposable copy; published endpoints use fixed official HTTPS URLs. They cover missing/invalid/expired/replayed tokens, action/hostname mismatches, malformed/upstream responses, consent-only newsletter payloads, queued imports, signup failures and existing enquiry safeguards. Requires Python's `cryptography` package.

`node tests/check-real-turnstile.mjs` validates the private secret with a rejected dummy token. `node tests/real-turnstile-browser.mjs` retains a browser test site on port 8765 using real Cloudflare verification and loopback SMTP. Commands `reject`, `count`, `replay`, `reset` and `quit` simulate mail failure, inspect local capture count and test real token replay rejection. No external email is sent. The temporary test request containing the token is deleted on exit. The normal `--serve` fixture is for API tests; use the real verification harness for the live widget.

The endpoint validates and limits input, rejects email-header injection, fixes the destination, checks the request origin, and applies a honeypot plus five attempts per ten minutes per network address and 100 per hour globally. Rate records contain hashed network identifiers and timestamps in the private system temporary directory. No enquiry database is used. Hosting and mailbox logs remain provider-managed.

Success means the configured mail transport accepted the message; it cannot guarantee inbox placement. Errors show a retry message and keep the visitor's details. Review PHP/server mail logs if the endpoint returns 503; public errors never include credentials or provider diagnostics. Keep credentials and private logs out of screenshots and support messages.
