import { insertRow, newId, selectOne, selectRows, type DbRecord } from "../../database/mysql.ts";
import {
  nextInvoiceNumber,
  generateInvoicePdf,
  storeInvoice,
  updateInvoiceEmailStatus,
  type InvoiceData,
} from "../../services/invoice.ts";
import {
  transporter,
  mailOptions,
  renderEmailTemplate,
  logoBase64,
} from "../../services/mailer.ts";
import { parisDay } from "../../services/siteVisits.ts";
import { downloadUrl } from "../../services/storage.ts";

// Fichier livré pour chaque licence (le nom de la licence est aussi la colonne de son prix).
const SOLD_FILES: Record<string, string> = {
  price_base: "chanson_mp3",
  price_premium: "chanson_wav",
  price_base_creatoke: "creatoke_mp3",
  price_premium_creatoke: "creatoke_wav",
};

// Le nom vient du navigateur et figure dans l'e-mail : ni lien, ni adresse, ni mise en forme.
function cleanName(value: unknown): string {
  return String(value ?? "")
    .replace(/[^\p{L}\p{M}\s'’.-]/gu, " ")
    .replace(/\.(?=\S)/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

export class UnknownSaleError extends Error {}

export class Payment {
  // Le navigateur n'indique que la chanson, la licence et l'acheteur. Titre, prix et fichier
  // livré sont relus en base : sinon n'importe qui pourrait faire envoyer, au nom de
  // Créatoké, un e-mail contenant le lien de son choix.
  async createPayment(data: Record<string, unknown>): Promise<DbRecord> {
    const licence = String(data.licence_name ?? "");
    const fileColumn = Object.hasOwn(SOLD_FILES, licence) ? SOLD_FILES[licence] : undefined;
    const song = fileColumn ? await selectOne("SELECT * FROM musics WHERE id = ?", [String(data.id_song ?? "")]) : null;
    const file = song && fileColumn ? song[fileColumn] : null;
    if (!song || typeof file !== "string" || !file) throw new UnknownSaleError("UNKNOWN_SALE");

    const [year, month, day] = parisDay().split("-");
    const id = newId();
    await insertRow("selling", {
      id,
      date: `${day}/${month}/${year}`,
      month,
      year: Number(year),
      email_client: String(data.email_client).trim(),
      nom_client: cleanName(data.nom_client),
      id_song: song.id,
      titre_chanson: song.title,
      licence_name: licence,
      price: Number(song[licence]) || 0,
      songUrlDownload: file,
    });
    const created = await selectOne("SELECT * FROM selling WHERE id = ?", [id]);
    if (created) return created;
    throw new Error("Failed to retrieve newly created payment.");
  }

  async getPaymentFromCurrentYear(): Promise<DbRecord[]> {
    const currentYear = new Date().getFullYear();
    return selectRows("SELECT * FROM selling WHERE year = ?", [currentYear]);
  }

  // Post-traitement d'une vente : facture PDF + email de livraison à l'acheteur.
  // Appelé en fire-and-forget après la réponse HTTP : un échec ici ne doit
  // jamais faire échouer l'achat ni bloquer le téléchargement.
  async processPostPayment(selling: DbRecord): Promise<void> {
    const email_client = String(selling.email_client ?? "");
    if (!email_client) {
      console.error(`processPostPayment: vente ${selling.id} sans email_client, facture ignorée.`);
      return;
    }

    const invoiceData: InvoiceData = {
      invoiceNumber: await nextInvoiceNumber(),
      date: String(selling.date ?? new Date().toLocaleDateString("fr-FR")),
      nom_client: String(selling.nom_client ?? ""),
      email_client,
      titre_chanson: String(selling.titre_chanson ?? ""),
      licence_name: String(selling.licence_name ?? ""),
      price: Number(selling.price ?? 0),
    };

    const pdf = await generateInvoicePdf(invoiceData);
    await storeInvoice(pdf, invoiceData, selling.id, {
      id_song: selling.id_song ?? "",
      year: selling.year ?? null,
      month: selling.month ?? null,
      emailStatus: "pending",
    });

    try {
      const emailHtml = await renderEmailTemplate("templates/delivery.ejs", {
        image: await logoBase64(),
        nom_client: invoiceData.nom_client,
        titre_chanson: invoiceData.titre_chanson,
        songUrlDownload: downloadUrl(
          String(selling.songUrlDownload ?? ""),
          invoiceData.titre_chanson + (invoiceData.licence_name.endsWith("_creatoke") ? " (créatoké)" : ""),
        ),
        invoiceNumber: invoiceData.invoiceNumber,
      });

      await transporter.sendMail(
        mailOptions(email_client, "CREATOKE : 🎵 Votre musique et votre facture", emailHtml, [
          {
            filename: `${invoiceData.invoiceNumber}.pdf`,
            content: pdf,
            contentType: "application/pdf",
          },
        ]),
      );
      await updateInvoiceEmailStatus(invoiceData.invoiceNumber, "sent");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`processPostPayment: échec envoi email facture ${invoiceData.invoiceNumber}:`, message);
      await updateInvoiceEmailStatus(invoiceData.invoiceNumber, "failed", message);
    }
  }
}
