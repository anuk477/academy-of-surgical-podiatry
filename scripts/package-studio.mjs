// Prepare an IONOS handover with separate public/private directories.
// The private config contains a one-way password hash, never the plaintext password or API key.
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadEnv } from 'vite';
const root = fileURLToPath(new URL('../', import.meta.url));
const env = { ...process.env, ...loadEnv('development', root, ['ASP_']) };
if (!env.ASP_STUDIO_PASSWORD) throw new Error('Set the studio password privately before packaging.');
if (!existsSync(path.join(root, 'dist/studio/index.html'))) throw new Error('Run npm run build first.');
const php = process.env.PHP_BINARY || (existsSync(path.join(root,'tmp/php/php.exe')) ? path.join(root,'tmp/php/php.exe') : 'php');
const hashResult = spawnSync(php, ['-r','echo password_hash(stream_get_contents(STDIN), PASSWORD_DEFAULT);'], { input: env.ASP_STUDIO_PASSWORD, encoding:'utf8',windowsHide:true });
if (hashResult.status !== 0 || !hashResult.stdout.startsWith('$2')) throw new Error('The private password hash could not be generated.');
// Every invocation gets a fresh destination, avoiding stale files from older builds.
const stamp = new Date().toISOString().replace(/[:.]/g,'-');
const target = path.join(root,'tmp','studio-handover',stamp);
await mkdir(path.join(target,'private'),{recursive:true});
await cp(path.join(root,'dist'),path.join(target,'public-web-root'),{recursive:true});
const example = await readFile(path.join(root,'server/asp-studio-config.example.php'),'utf8');
await writeFile(path.join(target,'private/asp-studio-config.php'),example.replace("'passwordHash' => ''",`'passwordHash' => '${hashResult.stdout.trim()}'`));
await cp(path.join(root,'server/asp-newsletter-config.example.php'),path.join(target,'private/asp-newsletter-config.example.php'));
await cp(path.join(root,'STUDIO_DEPLOYMENT.md'),path.join(target,'READ-ME.md'));
await cp(path.join(root,'NEWSLETTER_SETUP.md'),path.join(target,'NEWSLETTER_SETUP.md'));
console.log(`Prepared IONOS handover: ${target}`);
console.log('Upload public-web-root contents publicly; keep private configuration one directory above the public web root.');
console.log('The SendGrid API key is not included. Reuse the existing private newsletter configuration.');
