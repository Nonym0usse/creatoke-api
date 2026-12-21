import express, { type Request, type Response } from "express";
import validator from "validator";
import { Payment, UnknownSaleError } from "../../middleware/admin/Payment.ts";
import { rateLimiter } from "../../services/rateLimit.ts";
import verifyTokenMiddleware from "../../database/auth.ts";

const router = express.Router();
const payment = new Payment();

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

// Chaque vente envoie un e-mail : bien au-delà d'un usage normal, on refuse.
const HOUR = 60 * 60 * 1000;
const allowIp = rateLimiter(20, HOUR);
const allowBuyer = rateLimiter(10, HOUR);

router.post("/create", async (req: Request, res: Response) => {
  try {
    const email = String(req.body?.email_client ?? "").trim();
    if (!validator.isEmail(email)) {
      res.status(400).json({ error: "INVALID_EMAIL" });
      return;
    }
    if (!allowIp(req.ip ?? "") || !allowBuyer(email.toLowerCase())) {
      console.warn(`[achat] trop de demandes depuis ${req.ip}`);
      res.status(429).json({ error: "TOO_MANY_REQUESTS" });
      return;
    }

    const createPayment = await payment.createPayment(req.body);
    res.status(200).json({ songUrlDownload: createPayment.songUrlDownload });

    // Facture + email de livraison en arrière-plan : ne doit jamais bloquer
    // ni faire échouer la réponse à l'acheteur.
    payment.processPostPayment(createPayment).catch((error) => {
      console.error("Post-payment processing failed:", errorMessage(error));
    });
  } catch (error) {
    if (error instanceof UnknownSaleError) {
      res.status(400).json({ error: error.message });
      return;
    }
    console.error("Error creating payment:", error);
    res.status(500).json({ error: "PAYMENT_ERROR" });
  }
});

router.get("/list-sell", verifyTokenMiddleware, async (_req: Request, res: Response) => {
  try {
    const data = await payment.getPaymentFromCurrentYear();
    res.status(200).json(data);
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

export default router;
