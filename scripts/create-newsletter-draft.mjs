import { loadEnv } from "vite";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createNewsletterDraft } from "./lib/newsletter-draft.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const flags = process.argv.slice(2);
if (flags.some(flag => flag !== "--preview")) throw new Error("Usage: npm run newsletter:draft [-- --preview]");
try {
  const settings = { ...process.env, ...loadEnv("development", root, "SENDGRID_") };
  const design = JSON.parse(await readFile(new URL("../newsletter/sendgrid-design.json", import.meta.url), "utf8"));
  const result = await createNewsletterDraft({ apiKey: settings.SENDGRID_API_KEY, listId: settings.SENDGRID_NEWSLETTER_LIST_ID,
    designId: design.id, preview: flags.includes("--preview") });
  if (!result.preview) await writeFile(new URL("../newsletter/latest-draft.json", import.meta.url), JSON.stringify(result, null, 2) + "\n");
  console.log(result.preview ? "Preview only — no draft created." : "Created an unsent Academy newsletter draft.");
  console.log(`Subject: ${result.subject}`);
  if (result.url) console.log(`Open in SendGrid: ${result.url}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Could not create the newsletter draft.");
  process.exitCode = 1;
}
