import express, { type Request, type Response } from "express";
import { Contact } from "../../middleware/admin/Contact.ts";
import { isCaptchaValid } from "../../services/recaptcha.ts";

const router = express.Router();
const contact = new Contact();

router.post("/send-email", async (req: Request, res: Response) => {
  try {
    if (!(await isCaptchaValid(req.body?.captcha, "contact", req.ip))) throw new Error("INVALID_CAPTCHA");
    await contact.sendEmail(req.body);
    res.status(200).json({ success: "OK" });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : String(error) });
  }
});

export default router;
