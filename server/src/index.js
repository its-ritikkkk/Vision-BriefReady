import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import { fileURLToPath } from "node:url";
import { validateAnalyzeInput } from "./schema.js";
import { extractWithGemini } from "./gemini.js";
import {
  runDeterministicExtraction,
  verifyAndEnrichAnalysis,
} from "./verifier.js";

dotenv.config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });

function createRateLimiter({ windowMs = 60_000, maxRequests = 30 } = {}) {
  const hits = new Map();

  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || "local";
    const recent = (hits.get(key) || []).filter((ts) => now - ts < windowMs);

    if (recent.length >= maxRequests) {
      return res.status(429).json({
        error:
          "Too many analysis requests. Please wait a minute and try again.",
      });
    }

    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

export function createApp() {
  const app = express();

  const allowedOrigins = (process.env.ALLOWED_ORIGIN || "http://localhost:5173")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        // Allow same-origin / curl / local server requests with no Origin header, or whitelisted origins
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error("Origin not allowed by CORS policy."));
      },
      methods: ["GET", "POST"],
    }),
  );

  app.use(express.json({ limit: "32kb" }));

  app.get("/health", (req, res) => {
    res.status(200).json({
      status: "Server is running",
    });
  });
  
  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.post("/api/analyze", createRateLimiter(), async (req, res) => {
    const check = validateAnalyzeInput(req.body);
    if (!check.valid) {
      return res.status(400).json({ error: check.error });
    }

    const { requestText } = check;

    const geminiResult = await extractWithGemini(requestText);
    let rawExtraction;
    let engineLabel;
    let notice = null;

    if (geminiResult.ok) {
      rawExtraction = geminiResult.data;
      engineLabel = `gemini (${geminiResult.model}) + rules`;
    } else {
      rawExtraction = runDeterministicExtraction(requestText);
      engineLabel = "deterministic rules";
      notice = geminiResult.reason;
    }

    const analysis = verifyAndEnrichAnalysis(
      requestText,
      rawExtraction,
      engineLabel,
    );
    if (notice) {
      analysis.metadata.notice = notice;
    }

    return res.json(analysis);
  });

  // Clean JSON error handler (handles malformed JSON & CORS errors)
  app.use((err, _req, res, _next) => {
    const status = err.message?.includes("CORS") ? 403 : 400;
    res.status(status).json({ error: err.message || "Bad request." });
  });

  return app;
}

const isMainModule =
  process.argv[1] &&
  import.meta.url.endsWith(
    process.argv[1].replace(/\\/g, "/").split("/").pop(),
  );

if (isMainModule) {
  const port = Number(process.env.PORT) || 3001;
  const app = createApp();
  app.listen(port, () => {
    console.log(`Vision API listening on http://localhost:${port}`);
  });
}
