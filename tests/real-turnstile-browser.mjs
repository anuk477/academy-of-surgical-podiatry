// Uses private settings without printing them; all outgoing email is captured locally.
import { loadEnv } from "vite";
import { spawnSync } from "node:child_process";
const env = { ...process.env, ...loadEnv("development", process.cwd(), ["ASP_", "TURNSTILE_"]) };
if (!env.TURNSTILE_SECRET?.trim()) throw new Error("Save TURNSTILE_SECRET privately before this check.");
const result = spawnSync("python", ["tests/test_enquiries.py", "--serve", "--real-turnstile"], { env, stdio: "inherit", windowsHide: true });
process.exitCode = result.status ?? 1;
