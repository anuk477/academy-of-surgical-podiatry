import { readFile, writeFile, mkdir, cp } from "node:fs/promises";
import { academy, pages } from "../src/academy-content.js";
import { siteConfig } from "../src/site-config.js";

const githubPages = process.argv.includes("--github-pages");
const template = await readFile(new URL("../dist/index.html", import.meta.url), "utf8");
const escape = text => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
for (const [path, page] of Object.entries({ "/": { title: "Advancing excellence", intro: academy.welcome }, ...pages })) {
  const title = path === "/" ? `${academy.title} | ${page.title}` : `${page.title} | ${academy.title}`;
  const description = page.intro?.[0] || academy.welcome[0];
  const canonical = `https://${siteConfig.primaryDomain}${path === "/" ? "/" : path}`;
  const html = template
    .replace(/<title>[^<]*<\/title>/, `<title>${escape(title)}</title>`)
    .replace(/(<meta\s+name="description"\s+content=")[^"]*("\s*\/?>)/, `$1${escape(description)}$2`)
    .replace("</head>", `    <link rel="canonical" href="${canonical}" />\n  </head>`);
  const directory = new URL(`../dist/${path === "/" ? "" : path.slice(1) + "/"}`, import.meta.url);
  await mkdir(directory, { recursive: true });
  await writeFile(new URL("index.html", directory), html);
  // Also support hosts (including Vite preview) that resolve clean URLs to .html.
  if (!githubPages && path !== "/") await writeFile(new URL(`../dist/${path.slice(1)}.html`, import.meta.url), html);
}
console.log(`Prepared ${Object.keys(pages).length + 1} directly addressable pages with titles and canonical URLs.`);
if (!githubPages) {
  await cp(new URL("../server/php/api/", import.meta.url), new URL("../dist/api/", import.meta.url), { recursive: true });
  await cp(new URL("../server/php/lib/", import.meta.url), new URL("../dist/api/_lib/", import.meta.url), { recursive: true });
  console.log("Included the PHP enquiry endpoint and mail library for IONOS Web Hosting.");
}
