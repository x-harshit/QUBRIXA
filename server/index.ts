import "dotenv/config";
import express from "express";
import path from "node:path";
import fs from "node:fs";
import { execFileSync } from "node:child_process";

const rootDir = process.cwd();

function parseCliArg(flag: string): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === flag && args[i + 1] && !args[i + 1].startsWith("-")) {
      return args[i + 1];
    }
    if (args[i].startsWith(`${flag}=`)) {
      return args[i].slice(flag.length + 1);
    }
  }
  return undefined;
}

function ensureCartHostBuilt(): void {
  const hostHtmlPath = path.join(rootDir, "public", "cart", "host.html");
  const buildCartScript = path.join(rootDir, "scripts", "build-cart.mjs");
  if (!fs.existsSync(hostHtmlPath) && fs.existsSync(buildCartScript)) {
    try {
      execFileSync(process.execPath, [buildCartScript], { cwd: rootDir, stdio: "inherit" });
    } catch (err: any) {
      console.warn("[qubrixa-server] build-cart warning:", err?.message || err);
    }
  }
}

async function startServer(): Promise<void> {
  ensureCartHostBuilt();

  const app = express();
  app.set("trust proxy", 2);

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/api/healthz", (_req, res) => {
    res.json({ ok: true });
  });




  const distDir = path.join(rootDir, "dist");
  const distIndexHtml = path.join(distDir, "index.html");
  const isBundledServer = Boolean(process.argv[1]?.endsWith("server.cjs"));
  const hasViteSource = fs.existsSync(path.join(rootDir, "src", "main.tsx"));
  const useStaticDist =
    (process.env.NODE_ENV === "production" ||
      process.env.USE_DIST === "1" ||
      isBundledServer ||
      !hasViteSource) &&
    fs.existsSync(distIndexHtml);

  if (useStaticDist) {
    app.use(["/server.cjs", "/server.cjs.map"], (_req: any, res: any) => res.status(404).end());
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(distIndexHtml);
    });
  } else {
    try {
      const { createServer: createViteServer } = await import("vite");
      const vite = await createViteServer({
        root: rootDir,
        server: { middlewareMode: true },
        appType: "spa",
      });
      app.use(vite.middlewares);
    } catch (err: any) {
      if (fs.existsSync(distIndexHtml)) {
        app.use(express.static(distDir));
        app.use((_req, res) => {
          res.sendFile(distIndexHtml);
        });
      } else {
        console.error("[qubrixa-server] Failed to initialize Vite middleware:", err?.message || err);
      }
    }
  }

  const cliPort = parseCliArg("--port");
  const cliHost = parseCliArg("--host");
  const port = Number(cliPort || process.env.PORT || process.env.API_PORT || 8787);
  const listenHost = cliHost || process.env.HOST || "0.0.0.0";

  app.listen(port, listenHost, () => {
    console.log(`[qubrixa-server] listening on http://${listenHost}:${port}`);
  });
}

startServer().catch((err) => {
  console.error("[qubrixa-server] Fatal startup error:", err);
  process.exit(1);
});
