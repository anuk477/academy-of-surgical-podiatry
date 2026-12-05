export const ACADEMY_NEWSLETTER_LIST_NAME = "Academy news and programme updates";
export const ACADEMY_NEWSLETTER_DESIGN_NAME = "The Academy Brief | ASP Newsletter";
export const ACADEMY_SENDER_EMAIL = "info@academyofsurgicalpodiatry.co.uk";

export function newsletterEdition(date = new Date()) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) throw new Error("Invalid newsletter date.");
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", month: "long", year: "numeric" }).formatToParts(date);
  const month = parts.find(part => part.type === "month").value;
  const year = parts.find(part => part.type === "year").value;
  return { month, year, subject: `${month} Newsletter`, name: `ASP | ${month} ${year} Newsletter`, dateLabel: `${month} ${year}`.toUpperCase() };
}

export function draftPayload({ edition, design, listId, senderId }) {
  if (typeof design.html_content !== "string" || !design.html_content.includes("{{{unsubscribe}}}")) throw new Error("The Academy design is missing HTML or its unsubscribe link.");
  return {
    name: edition.name,
    send_to: { list_ids: [listId], all: false },
    email_config: {
      subject: edition.subject,
      html_content: design.html_content.replaceAll("[MONTH YEAR]", edition.dateLabel),
      ...(design.plain_content ? { plain_content: design.plain_content.replaceAll("[MONTH YEAR]", edition.dateLabel) } : {}),
      generate_plain_content: !design.plain_content,
      editor: "code",
      sender_id: senderId,
      suppression_group_id: -1, // SendGrid's Global Unsubscribe setting, matching the Academy's existing draft.
    },
  };
}

export function verifySavedDraft(saved, payload) {
  // Single Sends may insert the account's standard open-tracking placeholder into the HTML.
  // Ignore only that known insertion when checking that the Academy design was preserved.
  const normalize = html => typeof html === "string" ? html.replace("{{#unless sg_open_track_disabled}}%sg_open_track%{{/unless}}", "") : null;
  return saved.status === "draft" && saved.send_at == null && saved.name === payload.name
    && saved.email_config?.subject === payload.email_config.subject
    && normalize(saved.email_config?.html_content) === normalize(payload.email_config.html_content)
    && saved.email_config?.sender_id === payload.email_config.sender_id
    && saved.email_config?.suppression_group_id === -1 && saved.send_to?.all === false
    && saved.send_to?.list_ids?.length === 1 && saved.send_to.list_ids[0] === payload.send_to.list_ids[0]
    && (saved.send_to.segment_ids || []).length === 0;
}

export async function createNewsletterDraft({ apiKey, designId, listId, date = new Date(), preview = false, fetcher = fetch }) {
  if (!apiKey?.trim()) throw new Error("Save SENDGRID_API_KEY in the private .env.local file first.");
  const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
  if (!uuid.test(designId || "") || !uuid.test(listId || "")) throw new Error("The Academy design or newsletter list ID is missing or invalid.");
  async function api(path, method = "GET", body) {
    // This helper can read configuration and create drafts. It has no scheduling/sending operation.
    const read = method === "GET" && (/^\/v3\/designs\/[a-f0-9-]+$/i.test(path) || /^\/v3\/marketing\/lists\/[a-f0-9-]+$/i.test(path) || path === "/v3/verified_senders" || /^\/v3\/marketing\/singlesends\/[a-f0-9-]+$/i.test(path));
    const create = method === "POST" && path === "/v3/marketing/singlesends";
    if (!read && !create) throw new Error("Unexpected newsletter draft operation.");
    const response = await fetcher("https://api.sendgrid.com" + path, {
      method, redirect: "error", signal: AbortSignal.timeout(20000),
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) throw new Error(`SendGrid returned HTTP ${response.status} for the newsletter draft request.`);
    return response.json();
  }
  const [design, list, senders] = await Promise.all([
    api(`/v3/designs/${designId}`), api(`/v3/marketing/lists/${listId}`), api("/v3/verified_senders"),
  ]);
  if (design.name !== ACADEMY_NEWSLETTER_DESIGN_NAME || list.name !== ACADEMY_NEWSLETTER_LIST_NAME || list.id !== listId) throw new Error("The configured list or design does not match the Academy newsletter.");
  const sender = (senders.results || []).find(sender => sender.from_email?.toLowerCase() === ACADEMY_SENDER_EMAIL && sender.verified === true && Number.isInteger(sender.id));
  if (!sender) throw new Error("Verify the Academy's info@ sender in SendGrid before creating this draft.");
  const edition = newsletterEdition(date);
  const payload = draftPayload({ edition, design, listId, senderId: sender.id });
  if (preview) return { preview: true, subject: edition.subject, name: edition.name, dateLabel: edition.dateLabel, sender: ACADEMY_SENDER_EMAIL, list: list.name };
  const created = await api("/v3/marketing/singlesends", "POST", payload);
  if (!uuid.test(created.id || "")) throw new Error("SendGrid did not return a valid draft ID. Check Single Sends before retrying to avoid duplicates.");
  const saved = await api(`/v3/marketing/singlesends/${created.id}`);
  if (!verifySavedDraft(saved, payload)) {
    throw new Error(`The draft was created but its settings could not be confirmed. Review Single Send ${created.id} before retrying.`);
  }
  return { id: saved.id, name: saved.name, subject: saved.email_config.subject, status: saved.status, month: edition.month, year: edition.year,
    timezone: "Europe/London", url: `https://mc.sendgrid.com/single-sends/${saved.id}/review`, createdAt: date.toISOString() };
}
