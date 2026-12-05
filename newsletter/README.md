# The Academy Brief — HTML newsletter

`academy-newsletter.html` is the reusable email source. `preview.html` displays sample values; both use the hosted Academy logo in SendGrid's image library. A copy of the original supplied logo is included at `assets/academy-logo.png`. Use the preview to review the design, not as the email source.

The template has also been saved to the SendGrid Design Library as **The Academy Brief | ASP Newsletter**, design ID `1b3f4c2f-dcdb-4a64-ba5e-6c781a44dde2`. Its saved HTML was read back and matched the local source exactly. A matching plain-text version is included as `academy-newsletter.txt` and in the saved design. No campaign was sent or scheduled. `sendgrid-design.json` records the saved design and verification results; it contains no credentials.

The design uses the website's navy `#10233f`, gold `#c9a565`, gold text `#80602c`, white and warm pale panels, with Manrope headings and DM Sans body text. Arial/Helvetica fallbacks keep it readable when an email client blocks web fonts. Layout uses presentation tables, inline styles, explicit logo dimensions, Outlook fallbacks and responsive stacked columns. It does not require JavaScript, CSS grid, flexbox or background images.

## Use in SendGrid

1. For an automatically dated subject, create a draft using **New Newsletter Draft.cmd** or `npm run newsletter:draft` as described below. Open the resulting Single Send and edit it with the **Code Editor**. Alternatively, manually choose **The Academy Brief | ASP Newsletter** in the SendGrid Design Library; manual UI creation requires setting the subject yourself. This source is not a drag-and-drop module template.
2. The logo is already linked to the supplied SendGrid image-library URL using HTTPS, and that URL returned a valid PNG during verification. Keep this hosted URL unless you replace the logo in SendGrid. Do not use a local file path, `localhost`, a data URL or a private sharing link in sent email.
3. Edit `[MONTH YEAR]`, inbox preview text, the main feature, the two update columns and their links. Keep the plain-text version aligned when changing the HTML. Optional sections have HTML comments marking their start. The supplied copy is an evergreen example based on the Academy website; it does not announce course dates or claim programmes are approved or available to book.
4. Set the subject and a verified From/Reply-To sender in SendGrid. Choose **Academy news and programme updates** as the recipient list. The HTML does not select recipients, change subscriptions or send a campaign by itself.
5. Select an unsubscribe group or Global Unsubscribe in the Single Send settings. Keep `{{{unsubscribe}}}` and `{{{unsubscribe_preferences}}}` unchanged. The sender's postal details populate from the selected sender via the `{{Sender_*}}` tags; complete the real sender address in SendGrid rather than leaving preview values in the email.
6. Use SendGrid Preview with sample data, then send a test to yourself and inspect it on mobile and in your usual email app. Confirm the logo, links, sender address and unsubscribe footer before sending or scheduling a campaign. Website links will require the Academy site to be published.

`{{#if first_name}}` personalises the greeting when a contact has a first name and falls back to “Hello,” when absent. Use SendGrid's Show Test Data feature with `{"first_name":"Alex"}` to inspect personalisation. The browser preview shows a sample greeting; it does not evaluate SendGrid tags or exercise unsubscribe behaviour.

Suggested subject: **The Academy Brief | News, learning and collaboration**.

## Create a draft with the current month automatically

Double-click **New Newsletter Draft.cmd** in this folder, or run this command from the project directory:

```sh
npm run newsletter:draft
```

Each invocation creates a new, unsent Single Send in the connected SendGrid account. Its subject is the current month followed by **Newsletter**, for example **December Newsletter** or **January Newsletter**. The date is calculated using **Europe/London** time, including daylight-saving changes. The internal draft name includes month and year, and `[MONTH YEAR]` in the HTML and plain-text body is filled with the matching edition date.

The helper copies the latest saved Academy design, including its hosted logo, and selects the Academy newsletter list, the verified `info@academyofsurgicalpodiatry.co.uk` sender and Global Unsubscribe. It prints the draft's review link and saves it to `latest-draft.json`. Open that draft to edit content, test and send when ready. Each run creates another draft, so use the printed link to continue editing the same one.

The helper reads the existing private SendGrid settings from `.env.local`. No keys are included in the command file, receipts or template. Draft creation is on demand; it does not install a recurring schedule or send/schedule campaigns. Single Sends created manually in the SendGrid interface do not run this helper.

To inspect the subject and validate account settings without creating a draft:

```sh
npm run newsletter:draft -- --preview
```

Validation: `node --test tests/newsletter-draft.test.mjs` covers month/year boundaries in London time, fixed list/sender settings, draft-only operations, provider-added tracking markup, preview behaviour, unverified senders and failure handling. A real **December Newsletter** draft was created and read back as `draft` with no scheduled date; its settings and copied content were verified.

## Editing and preview

Edit only `academy-newsletter.html`, then run `node newsletter/build-preview.mjs` to regenerate the browser preview. The preview is available through the existing local development server at `http://127.0.0.1:5173/newsletter/preview.html`, or open `preview.html` locally with the assets folder beside it.

The HTML is visually reviewed in a browser at desktop and mobile sizes. That review is not a substitute for inbox rendering tests in Outlook, Gmail and Apple Mail. Email clients may substitute fonts, restyle colours or strip CSS.

Provider references: [Code Editor and sender tags](https://www.twilio.com/docs/sendgrid/ui/sending-email/code-editor), [Marketing Campaigns substitution tags](https://www.twilio.com/docs/sendgrid/ui/sending-email/editor), [unsubscribe settings](https://www.twilio.com/docs/sendgrid/ui/sending-email/create-and-manage-unsubscribe-groups).
