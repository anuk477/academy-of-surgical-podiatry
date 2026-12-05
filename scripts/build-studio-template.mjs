import { readFile, writeFile } from "node:fs/promises";
const base = new URL("../", import.meta.url);
let html = await readFile(new URL("newsletter/academy-newsletter.html", base), "utf8");
const replacements = {
  "News, ideas and opportunities from the Academy of Surgical Podiatry.": "__preheader__",
  "[MONTH YEAR]": "__issueDate__",
  "Knowledge shared.": "__headline__",
  "Practice advanced.": "__headlineSecondary__",
  "Welcome to the Academy Brief. A space for news, ideas and opportunities across surgical podiatry and foot and ankle healthcare.": "__intro__",
  "IN FOCUS": "__featureLabel__",
  "A shared commitment.<br>A stronger profession.": "__featureTitle__",
  "The Academy is being established to bring colleagues together through education, scholarship and multidisciplinary collaboration. Discover our vision and the community we are developing.": "__featureBody__",
  "https://academyofsurgicalpodiatry.co.uk/about": "__featureUrl__",
  "Explore the Academy &nbsp;&rarr;": "__featureButton__ &nbsp;&rarr;",
  "EDUCATION &amp; CPD</p>": "__updateOneLabel__</p>",
  "Learning with purpose": "__updateOneTitle__",
  "Explore our proposed course areas and our approach to relevant learning and responsible clinical development.": "__updateOneBody__",
  "https://academyofsurgicalpodiatry.co.uk/education": "__updateOneUrl__",
  "Explore education &nbsp;&rarr;": "__updateOneButton__ &nbsp;&rarr;",
  "RESEARCH &amp; SCHOLARSHIP</p>": "__updateTwoLabel__</p>",
  "Better questions.<br>Shared knowledge.": "__updateTwoTitle__",
  "Find out how research, clinical audit and academic collaboration can contribute to evidence-informed healthcare.": "__updateTwoBody__",
  "https://academyofsurgicalpodiatry.co.uk/research": "__updateTwoUrl__",
  "Explore research &nbsp;&rarr;": "__updateTwoButton__ &nbsp;&rarr;",
  "Find your membership pathway": "__membershipTitle__",
  "CONNECT. CONTRIBUTE. DEVELOP.": "__communityLabel__",
  "Your experience.<br>Our shared future.": "__communityTitle__",
  "Interested in contributing to education, research or our proposed multidisciplinary faculty? We would like to hear from you.": "__communityBody__",
  "https://academyofsurgicalpodiatry.co.uk/contact#interest": "__communityUrl__",
  "Connect with the Academy &nbsp;&rarr;": "__communityButton__ &nbsp;&rarr;",
};
for (const [from,to] of Object.entries(replacements)) { if (!html.includes(from)) throw new Error("Studio template source changed: " + from.slice(0,40)); html = html.replaceAll(from,to); }
html = html.replace('{{#if first_name}}Hello {{first_name}},{{else}}Hello,{{/if}}', '__greeting__');
// Mail Send has no hosted Marketing Campaigns weblink. Keep the Academy link useful instead.
html = html.replace('{{Weblink}}', 'https://academyofsurgicalpodiatry.co.uk/').replace('View in browser', 'Visit the Academy');
// Mark complete table rows/cells so omitted sections leave no empty layout behind.
const marker = (name, edge) => `<!-- ASP_SECTION:${name}:${edge} -->`;
function markBetween(name, start, end) {
  const from = html.indexOf(start);
  const to = html.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw new Error(`Studio section boundaries changed: ${name}`);
  html = html.slice(0, from) + marker(name, 'START') + html.slice(from, to) + marker(name, 'END') + html.slice(to);
}
markBetween('feature', '<!-- FEATURE:', '<!-- TWO UPDATES:');
markBetween('updates', '<!-- TWO UPDATES:', '<!-- MEMBERSHIP STRIP:');
markBetween('membership', '<!-- MEMBERSHIP STRIP:', '<!-- COMMUNITY:');
const communityStart = html.indexOf('<!-- COMMUNITY:');
const communityEnd = html.indexOf('</td></tr>', communityStart) + '</td></tr>'.length;
if (communityStart < 0 || communityEnd < communityStart) throw new Error('Studio community row changed.');
html = html.slice(0, communityStart) + marker('community', 'START') + html.slice(communityStart, communityEnd) + marker('community', 'END') + html.slice(communityEnd);
html = html.replace(/<td class="stack"[\s\S]*?<\/td>/g, cell => {
  const name = cell.includes('__updateOneLabel__') ? 'updateOne' : cell.includes('__updateTwoLabel__') ? 'updateTwo' : null;
  if (!name) throw new Error('Studio update column changed.');
  return marker(name, 'START') + cell + marker(name, 'END');
});
html = html.replace(/<td class="column-gap"[^>]*>[\s\S]*?<\/td>/, cell => marker('updateGap', 'START') + cell + marker('updateGap', 'END'));
const defaults = {
  preheader: "News, ideas and opportunities from the Academy of Surgical Podiatry.",
  issueDate: "", headline: "Knowledge shared.", headlineSecondary: "Practice advanced.",
  intro: "Welcome to the Academy Brief. A space for news, ideas and opportunities across surgical podiatry and foot and ankle healthcare.",
  featureLabel: "IN FOCUS", featureTitle: "A shared commitment.\nA stronger profession.",
  featureBody: "The Academy is being established to bring colleagues together through education, scholarship and multidisciplinary collaboration. Discover our vision and the community we are developing.",
  featureUrl: "https://academyofsurgicalpodiatry.co.uk/about", featureButton: "Explore the Academy",
  updateOneLabel: "EDUCATION & CPD", updateOneTitle: "Learning with purpose", updateOneBody: "Explore our proposed course areas and our approach to relevant learning and responsible clinical development.", updateOneUrl: "https://academyofsurgicalpodiatry.co.uk/education", updateOneButton: "Explore education",
  updateTwoLabel: "RESEARCH & SCHOLARSHIP", updateTwoTitle: "Better questions.\nShared knowledge.", updateTwoBody: "Find out how research, clinical audit and academic collaboration can contribute to evidence-informed healthcare.", updateTwoUrl: "https://academyofsurgicalpodiatry.co.uk/research", updateTwoButton: "Explore research",
  membershipTitle: "Find your membership pathway", communityLabel: "CONNECT. CONTRIBUTE. DEVELOP.", communityTitle: "Your experience.\nOur shared future.", communityBody: "Interested in contributing to education, research or our proposed multidisciplinary faculty? We would like to hear from you.", communityUrl: "https://academyofsurgicalpodiatry.co.uk/contact#interest", communityButton: "Connect with the Academy",
};
await writeFile(new URL("server/php/lib/studio-template.html",base),html);
await writeFile(new URL("server/php/lib/studio-defaults.json",base),JSON.stringify(defaults,null,2)+"\n");
console.log("Prepared the Academy Studio email template and editable defaults.");
