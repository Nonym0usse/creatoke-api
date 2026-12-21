const VERIFY_URL = "https://www.google.com/recaptcha/api/siteverify";
const TIMEOUT_MS = 8_000;
// Score reCAPTCHA v3 : de 0 (robot) à 1 (humain) ; 0,5 est le seuil conseillé par Google.
const MIN_SCORE = 0.5;

interface VerifyResponse {
  success?: boolean;
  score?: number;
  action?: string;
  "error-codes"?: string[];
}

/**
 * Vérifie auprès de Google la réponse reCAPTCHA v3 d'un formulaire.
 * `action` est le nom donné côté site au moment de la vérification.
 *
 * Clé secrète absente du .env ou Google injoignable : on laisse passer en le signalant dans
 * les logs, pour ne pas perdre le message d'un client. En revanche une clé secrète erronée
 * bloque tous les envois : Google répond comme pour un captcha invalide (invalid-input-response).
 */
export async function isCaptchaValid(token: unknown, action: string, ip?: string): Promise<boolean> {
  const secret = process.env.RECAPTCHA_SECRET_KEY?.trim();
  if (!secret) {
    console.warn("[recaptcha] RECAPTCHA_SECRET_KEY absente du .env : captcha non vérifié");
    return true;
  }
  if (typeof token !== "string" || !token) return false;

  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);

  try {
    const response = await fetch(VERIFY_URL, { method: "POST", body, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const result = (await response.json()) as VerifyResponse;
    if (result.success !== true) {
      console.warn("[recaptcha] captcha refusé :", (result["error-codes"] ?? []).join(", ") || "sans motif");
      return false;
    }
    if (result.action !== action || (result.score ?? 0) < MIN_SCORE) {
      console.warn(`[recaptcha] captcha refusé : score ${result.score}, action ${result.action}`);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[recaptcha] Google injoignable :", error instanceof Error ? error.message : error);
    return true;
  }
}
