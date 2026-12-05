import { loadEnv } from "vite";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
const env = { ...process.env, ...loadEnv("development", process.cwd(), ["ASP_", "TURNSTILE_"]) };
const portable = "tmp/php/php.exe";
const binary = process.env.PHP_BINARY || (existsSync(portable) ? portable : "php");
const args = process.platform === "win32" && binary === portable ? ["-d", "extension_dir=tmp/php/ext", "-d", "extension=openssl"] : [];
const result = spawnSync(binary, [...args, "server/verify-turnstile.php"], { env, stdio: "inherit", windowsHide: true });
process.exitCode = result.status ?? 1;
