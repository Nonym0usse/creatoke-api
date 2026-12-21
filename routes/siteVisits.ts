// routes/siteVisits.ts — compteurs de visites et d'écoutes (signaux du site, lecture par la page Statistiques)
import express, { type Request, type Response } from "express";
import verifyTokenMiddleware from "../database/auth.ts";
import { isBot, recordVisit, visitsByMonth } from "../services/siteVisits.ts";
import { playsBySong, recordPlay, type SongVersion } from "../services/songPlays.ts";

const router = express.Router();

// Derrière Passenger, l'IP du visiteur peut n'arriver que dans X-Forwarded-For
function visitorIp(req: Request): string {
  const forwarded = String(req.get("x-forwarded-for") ?? "").split(",")[0].trim();
  return forwarded || req.get("x-real-ip") || req.ip || req.socket.remoteAddress || "";
}

// Signal envoyé par le site au chargement (public, sans cookie). Répond toujours 204 :
// un robot ou une erreur ne doivent rien changer pour le visiteur.
router.post("/visit", (req: Request, res: Response) => {
  res.status(204).end();
  const userAgent = String(req.get("user-agent") ?? "");
  if (isBot(userAgent)) return;
  void recordVisit(visitorIp(req), userAgent).catch((error) =>
    console.error("[visites] :", error instanceof Error ? error.message : error),
  );
});

// Signal envoyé par le lecteur après quelques secondes d'écoute (public, sans cookie).
// ?version=creatoke pour la version créatoké. Répond toujours 204, comme les visites.
router.post("/play/:songId", (req: Request, res: Response) => {
  res.status(204).end();
  const userAgent = String(req.get("user-agent") ?? "");
  const songId = String(req.params.songId);
  if (isBot(userAgent) || songId.length > 64) return;
  const version: SongVersion = req.query.version === "creatoke" ? "creatoke" : "chanson";
  void recordPlay(songId, version, visitorIp(req), userAgent).catch((error) =>
    console.error("[écoutes] :", error instanceof Error ? error.message : error),
  );
});

// Écoutes par chanson et par mois d'une année (administrateurs)
router.get("/plays", verifyTokenMiddleware, async (req: Request, res: Response) => {
  const year = Number(req.query.year) || new Date().getFullYear();
  try {
    res.json({ year, songs: await playsBySong(year) });
  } catch (error) {
    console.error("[écoutes] lecture :", error instanceof Error ? error.message : error);
    res.status(500).json({ error: "PLAYS_UNAVAILABLE" });
  }
});

// Visites par mois d'une année (administrateurs)
router.get("/visits", verifyTokenMiddleware, async (req: Request, res: Response) => {
  const year = Number(req.query.year) || new Date().getFullYear();
  try {
    res.json({ year, months: await visitsByMonth(year) });
  } catch (error) {
    console.error("[visites] lecture :", error instanceof Error ? error.message : error);
    res.status(500).json({ error: "VISITS_UNAVAILABLE" });
  }
});

export default router;
