// Preview only: substitutes sample values. The email and preview use the hosted SendGrid logo.
import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
const directory = new URL("./", import.meta.url);
await mkdir(new URL("assets/", directory), { recursive: true });
await copyFile(new URL("../public/images/academy-logo.png", directory), new URL("assets/academy-logo.png", directory));
const source = await readFile(new URL("academy-newsletter.html", directory), "utf8");
const values = {
  "[MONTH YEAR]": "DECEMBER 2026",
  "{{#if first_name}}Hello {{first_name}},{{else}}Hello,{{/if}}": "Hello Alex,",
  "{{Weblink}}": "#preview-note",
  "{{{unsubscribe}}}": "#preview-note",
  "{{{unsubscribe_preferences}}}": "#preview-note",
  "{{Sender_Name}}": "Academy of Surgical Podiatry",
  "{{Sender_Address}}": "Your verified sender postal address",
  "{{Sender_City}}": "Town / city",
  "{{Sender_State}}": "",
  "{{Sender_Zip}}": "Postcode",
  "{{Sender_Country}}": "United Kingdom",
};
let preview = source;
for (const [key, value] of Object.entries(values)) preview = preview.replaceAll(key, value);
preview = preview.replace("<body ", '<body id="preview-note" ');
await writeFile(new URL("preview.html", directory), preview);
console.log("Created newsletter/preview.html and copied the original Academy logo.");
