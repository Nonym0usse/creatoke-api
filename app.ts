import "dotenv/config";
import express, { type NextFunction, type Request, type Response } from "express";
import fs from "node:fs";
import path from "node:path";
import cookieParser from "cookie-parser";
import cors from "cors";

import indexRouter from "./routes/index.ts";
import adminRouter from "./routes/admin/index.ts";
import contactRouter from "./routes/admin/contact.ts";
import categoryRouter from "./routes/admin/category.ts";
import licenceRouter from "./routes/admin/licence.ts";
import paymentRouter from "./routes/admin/payment.ts";
import commentRouter from "./routes/admin/comment.ts";
import authRouter from "./routes/admin/auth.ts";
import videoPublishRouter from "./routes/admin/videoPublish.ts";
import siteVisitsRouter from "./routes/siteVisits.ts";
import prospectRouter from "./routes/admin/prospect.ts";
import uploadRouter from "./routes/admin/upload.ts";
import sectionsRouter from "./routes/admin/sections.ts";
import mcpRouter from "./routes/mcp.ts";
import { verifyToken } from "./services/auth.ts";
import { UPLOAD_DIR, downloadHeader } from "./services/storage.ts";

const app = express();
app.disable("x-powered-by");

// Protections du navigateur : https obligatoire, pas d'affichage dans la page d'un autre
// site, type de fichier jamais deviné.
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.set({
    "Strict-Transport-Security": "max-age=15552000",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  });
  next();
});

// Connecteur MCP (assistants IA) : avant le CORS et les lecteurs de corps
// globaux, car il a ses propres règles (en-têtes MCP, OAuth à la racine).
app.use(mcpRouter);

// CORS (consolidé : remplace l'ancien header manuel + cors() en double)
app.use(
  cors({
    origin: "*",
    allowedHeaders: ["Content-Type", "Authorization"],
    exposedHeaders: ["Content-Type"],
  }),
);

// Un visiteur n'envoie que de petits textes ; seul un administrateur connecté peut envoyer
// plus (paroles, contrats). Les fichiers passent par multer, pas par ici.
const visitorBody = express.json({ limit: "200kb" });
const adminBody = express.json({ limit: "20mb" });
function hasAdminToken(req: Request): boolean {
  try {
    verifyToken(req.headers.authorization?.split(" ")[1] ?? "");
    return true;
  } catch {
    return false;
  }
}
app.use((req: Request, res: Response, next: NextFunction) => {
  (hasAdminToken(req) ? adminBody : visitorBody)(req, res, next);
});
app.use(express.urlencoded({ extended: true, limit: "200kb" }));
app.use(cookieParser());

// Derrière le proxy d'o2switch (Passenger se connecte depuis 127.0.0.1) : on ne fait
// confiance qu'à lui pour X-Forwarded-For, qu'il réécrit avec l'IP réelle du visiteur.
// Avec `true`, n'importe qui joignant l'API autrement pourrait choisir son IP.
app.set("trust proxy", "loopback");
app.use(
  "/uploads",
  express.static(UPLOAD_DIR, {
    maxAge: "7d",
    // Une image SVG ou une page ouverte directement ne peut exécuter aucun script
    setHeaders: (res, file) => {
      if (/\.(svg|html?|xml|xhtml)$/i.test(file)) {
        res.setHeader("Content-Security-Policy", "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:");
      }
    },
  }),
);

// Téléchargement d'une musique : URL du fichier avec l'extension doublée (voir downloadUrl).
// L'hébergeur sert lui-même les fichiers de /uploads, sans CORS et en les ouvrant dans un
// lecteur ; cette adresse n'existe pas sur le disque, donc la demande arrive ici et le
// fichier est enregistré. Utilisé par le site, l'e-mail d'achat et d'anciens e-mails.
app.get(/^\/uploads\/.+\.(mp3|wav)$/i, (req: Request, res: Response, next) => {
  let requested: string;
  try {
    requested = decodeURIComponent(req.path.slice("/uploads/".length));
  } catch {
    return next();
  }
  const original = path.resolve(UPLOAD_DIR, requested.replace(/\.(mp3|wav)$/i, ""));
  if (!original.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(original)) return next();
  res.sendFile(original, {
    maxAge: "7d",
    headers: { "Content-Disposition": downloadHeader(original, req.query.titre) },
  });
});

app.use("/", indexRouter);
app.use("/admin", adminRouter);
app.use("/contact", contactRouter);
app.use("/category", categoryRouter);
app.use("/licence", licenceRouter);
app.use("/payment", paymentRouter);
app.use("/comment", commentRouter);
app.use("/auth", authRouter);
app.use("/video", videoPublishRouter);
app.use("/stats", siteVisitsRouter);
app.use("/prospect", prospectRouter);
app.use("/upload", uploadRouter);
app.use("/sections", sectionsRouter);

app.use(express.static(path.join(import.meta.dirname, "public")));

// 404
app.use((_req: Request, res: Response) => {
  res.status(404).sendFile(path.join(import.meta.dirname, "public", "404.html"));
});

// Erreur non prévue (texte mal formé, envoi trop gros…) : jamais de détail technique au visiteur.
app.use((error: Error & { status?: number }, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) return next(error);
  const status = error.status && error.status >= 400 && error.status < 500 ? error.status : 500;
  if (status === 500) console.error("[api]", error.stack ?? error);
  res.status(status).json({ error: status === 413 ? "TOO_LARGE" : status === 500 ? "SERVER_ERROR" : "INVALID_REQUEST" });
});

export default app;
