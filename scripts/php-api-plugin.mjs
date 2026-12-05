import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { loadEnv } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));

async function availablePort() {
  const probe = createServer();
  await new Promise((resolve, reject) => { probe.once("error", reject); probe.listen(0, "127.0.0.1", resolve); });
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  return port;
}

export function phpApiPlugin() {
  let port;
  let mode;
  let child;
  function start(server) {
    const env = { ...process.env, ...loadEnv(mode, root, ["ASP_", "TURNSTILE_", "SENDGRID_"]) };
    const portable = path.join(root, "tmp", "php", "php.exe");
    const binary = process.env.PHP_BINARY || (existsSync(portable) ? portable : "php");
    const args = ["-d", "display_errors=0", "-d", "log_errors=1"];
    if (process.platform === "win32" && existsSync(portable) && binary === portable) {
      args.push("-d", `extension_dir=${path.join(root, "tmp", "php", "ext")}`, "-d", "extension=openssl", "-d", "extension=fileinfo");
    }
    args.push("-d", "upload_max_filesize=6M", "-d", "post_max_size=8M", "-S", `127.0.0.1:${port}`, "-t", path.join(root, "server", "php"));
    child = spawn(binary, args, { cwd: root, env, windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
    child.on("error", () => server.config.logger.error("The enquiry API needs PHP 8.2+. Set PHP_BINARY to your PHP executable."));
    child.stderr.on("data", () => {}); // PHP development access logs may include sensitive query strings.
    server.httpServer?.once("close", () => { if (child && !child.killed) child.kill(); });
  }
  return {
    name: "asp-php-enquiries",
    async config(_, environment) {
      if (environment.command !== "serve") return;
      mode = environment.mode;
      port = await availablePort();
      const proxy = { "/api": { target: `http://127.0.0.1:${port}` } };
      return { server: { proxy }, preview: { proxy } };
    },
    configureServer: start,
    configurePreviewServer: start,
  };
}
