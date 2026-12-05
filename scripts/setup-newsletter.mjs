// Creates/reuses the Academy list and consent fields. Never prints or rewrites the API key.
import { loadEnv } from "vite";
import { readFile, writeFile } from "node:fs/promises";

const settings = { ...process.env, ...loadEnv("development", process.cwd(), "SENDGRID_") };
const apiKey = settings.SENDGRID_API_KEY;
if (!apiKey?.trim()) throw new Error("Enter SENDGRID_API_KEY in the private .env.local file first.");
const origin = "https://api.sendgrid.com";
async function request(path, method = "GET", body) {
  if (!path.startsWith("/v3/marketing/")) throw new Error("Unexpected SendGrid setup endpoint.");
  const response = await fetch(origin + path, {
    method, redirect: "error", signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw new Error(`SendGrid returned HTTP ${response.status} for ${method} ${path.split("?")[0]}. Check Marketing Campaigns access and key permissions.`);
  return response.json();
}

const name = "Academy news and programme updates";
const allLists = [];
let path = "/v3/marketing/lists";
while (path) {
  const page = await request(path);
  if (!Array.isArray(page.result)) throw new Error("Unexpected SendGrid list response.");
  allLists.push(...page.result);
  if (!page._metadata?.next) break;
  const next = new URL(page._metadata.next, origin);
  if (next.origin !== origin || !next.pathname.startsWith("/v3/marketing/lists")) throw new Error("Unexpected pagination destination.");
  if (allLists.length > 1000) throw new Error("Unexpected list count.");
  path = next.pathname + next.search;
}
const matches = allLists.filter(list => list.name === name);
if (matches.length > 1) throw new Error("More than one Academy list has this name. Select the intended list before proceeding.");
const list = matches[0] || await request("/v3/marketing/lists", "POST", { name });
if (!/^[a-f0-9-]{36}$/i.test(list.id || "")) throw new Error("Invalid Academy list ID returned.");
const definitions = await request("/v3/marketing/field_definitions");
const customFields = definitions.custom_fields ?? [];
if (!Array.isArray(customFields) || !Array.isArray(definitions.reserved_fields)) throw new Error("Unexpected SendGrid custom fields response.");
const fields = {};
for (const suffix of ["full_name", "consented_at", "consent_source", "consent_text"]) {
  const name = "asp_" + suffix;
  let field = customFields.find(field => field.name.toLowerCase() === name);
  if (!field) field = await request("/v3/marketing/field_definitions", "POST", { name, field_type: "Text" });
  if (field.field_type !== "Text" || !/^[a-zA-Z0-9_]{1,100}$/.test(field.id || "")) throw new Error(`Check the ${name} custom field type.`);
  fields[suffix] = field.id;
}
const confirmed = await request("/v3/marketing/field_definitions");
if (!Object.entries(fields).every(([suffix, id]) => (confirmed.custom_fields || []).some(field => field.id === id && field.name.toLowerCase() === "asp_" + suffix && field.field_type === "Text"))) {
  throw new Error("SendGrid has not retained all consent fields yet. Rerun setup before enabling signup.");
}
const privatePath = new URL("../.env.local", import.meta.url);
let envText = await readFile(privatePath, "utf8");
for (const [key, value] of Object.entries({ SENDGRID_NEWSLETTER_LIST_ID: list.id, SENDGRID_NEWSLETTER_FIELDS: `'${JSON.stringify(fields)}'` })) {
  const matcher = new RegExp(`^${key}=.*$`, "gm");
  envText = matcher.test(envText) ? envText.replace(matcher, () => `${key}=${value}`) : envText + `\n${key}=${value}\n`;
}
await writeFile(privatePath, envText);
console.log(JSON.stringify({ listName: name, listId: list.id, listCreated: matches.length === 0, consentFields: fields, privateSettingsSaved: true, contactsImported: 0, campaignsSent: 0 }));
