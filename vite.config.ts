import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { IncomingMessage, ServerResponse } from "node:http";
import { defineConfig, loadEnv, type Plugin } from "vite";

import { handleApi, type ProxyEnv } from "./functions/_lib/proxy.ts";

/**
 * Dev/preview stand-in for the Pages Function: `/api/*` runs through the same proxy code
 * (functions/_lib/proxy.ts), reading BACKEND_TARGET / BACKEND_KIND from `.env.local`.
 */
function apiDoor(mode: string): Plugin {
  const fileEnv = loadEnv(mode, process.cwd(), "");
  const env: ProxyEnv = {
    BACKEND_TARGET: process.env.BACKEND_TARGET ?? fileEnv.BACKEND_TARGET ?? "http://localhost:8000",
    BACKEND_KIND: process.env.BACKEND_KIND ?? fileEnv.BACKEND_KIND ?? "prod",
  };

  const middleware = async (req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void) => {
    if (!req.url?.startsWith("/api/")) return next();
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : (chunk as Buffer));
      const headers = new Headers();
      for (const [name, value] of Object.entries(req.headers)) {
        if (Array.isArray(value)) value.forEach((v) => headers.append(name, v));
        else if (value !== undefined) headers.set(name, value);
      }
      const method = req.method ?? "GET";
      const request = new Request(`http://${req.headers.host}${req.url}`, {
        method,
        headers,
        body: ["GET", "HEAD"].includes(method) ? undefined : Buffer.concat(chunks),
      });
      const response = await handleApi(request, env);
      res.statusCode = response.status;
      response.headers.forEach((value, name) => {
        if (name !== "set-cookie" && name !== "content-encoding" && name !== "content-length") res.setHeader(name, value);
      });
      // Dev runs on plain http: drop `Secure` so the browser keeps the backend's cookies.
      const cookies = response.headers.getSetCookie().map((c) => c.replace(/;\s*Secure/gi, ""));
      if (cookies.length) res.setHeader("set-cookie", cookies);
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      next(error);
    }
  };

  return {
    name: "b2b-admin-api-door",
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [apiDoor(mode), react(), tailwindcss()],
  server: { port: 5180 },
  resolve: {
    alias: { "@": "/src" },
    dedupe: ["react", "react-dom"],
  },
}));
