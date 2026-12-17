import express, { type Request, type Response } from "express";
import { Prospect } from "../../middleware/admin/Prospect.ts";
import { ProspectTemplates } from "../../middleware/admin/ProspectTemplates.ts";
import verifyTokenMiddleware from "../../database/auth.ts";

const router = express.Router();
const prospect = new Prospect();
const templates = new ProspectTemplates();

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

router.get("/list", verifyTokenMiddleware, async (_req: Request, res: Response) => {
  try {
    const data = await prospect.listProspects();
    res.status(200).json(data);
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

router.post("/create", verifyTokenMiddleware, async (req: Request, res: Response) => {
  try {
    const data = await prospect.createProspect(req.body);
    res.status(200).json(data);
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

router.put("/update", verifyTokenMiddleware, async (req: Request, res: Response) => {
  try {
    await prospect.updateProspect(req.body);
    res.status(200).json({ success: "OK" });
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

router.delete("/delete/:id", verifyTokenMiddleware, async (req: Request, res: Response) => {
  try {
    await prospect.deleteProspect(req.params.id);
    res.status(200).json({ success: "OK" });
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

router.post("/send-presentation/:id", verifyTokenMiddleware, async (req: Request, res: Response) => {
  try {
    await prospect.sendPresentation(req.params.id);
    res.status(200).json({ success: "OK" });
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

router.post("/mark-replied/:id", verifyTokenMiddleware, async (req: Request, res: Response) => {
  try {
    await prospect.markReplied(req.params.id);
    res.status(200).json({ success: "OK" });
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

// Modèles des emails de la séquence (sujet + corps), éditables depuis l'admin.
router.get("/templates", verifyTokenMiddleware, async (_req: Request, res: Response) => {
  try {
    const data = await templates.listTemplates();
    res.status(200).json(data);
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

router.put("/templates/:key", verifyTokenMiddleware, async (req: Request, res: Response) => {
  try {
    await templates.updateTemplate(req.params.key, req.body?.subject, req.body?.body);
    res.status(200).json({ success: "OK" });
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

router.delete("/templates/:key", verifyTokenMiddleware, async (req: Request, res: Response) => {
  try {
    const data = await templates.resetTemplate(req.params.key);
    res.status(200).json(data);
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

// Modèles personnels (e-mails personnalisés) : créer, modifier, supprimer.
router.get("/saved-templates", verifyTokenMiddleware, async (_req: Request, res: Response) => {
  try {
    res.status(200).json(await templates.listSaved());
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

router.post("/saved-templates", verifyTokenMiddleware, async (req: Request, res: Response) => {
  try {
    res.status(200).json(await templates.createSaved(req.body?.name, req.body?.subject, req.body?.body));
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

router.put("/saved-templates/:id", verifyTokenMiddleware, async (req: Request, res: Response) => {
  try {
    res.status(200).json(await templates.updateSaved(req.params.id, req.body?.name, req.body?.subject, req.body?.body));
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

router.delete("/saved-templates/:id", verifyTokenMiddleware, async (req: Request, res: Response) => {
  try {
    await templates.deleteSaved(req.params.id);
    res.status(200).json({ success: "OK" });
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

// E-mail personnalisé à un contact (sans effet sur ses relances).
router.post("/send-email/:id", verifyTokenMiddleware, async (req: Request, res: Response) => {
  try {
    await prospect.sendCustomEmail(req.params.id, req.body?.subject, req.body?.body);
    res.status(200).json({ success: "OK" });
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

// Déclenchement manuel du job de relances (tests / rattrapage).
router.post("/run-sequence", verifyTokenMiddleware, async (_req: Request, res: Response) => {
  try {
    const result = await prospect.runSequence();
    res.status(200).json(result);
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

export default router;
