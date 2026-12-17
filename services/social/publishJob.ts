// services/social/publishJob.ts — publication d'une vidéo en arrière-plan
//
// Utilisé par la page « Publier une vidéo » et par l'assistant IA : la ligne video_posts
// est créée tout de suite (status running), puis compression, envoi à Upload-Post et
// résultat de chaque réseau, enregistré dans la même ligne.
// La vidéo compressée est gardée dans uploads/videos pour pouvoir être republiée.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { videoCompress } from "../../utils/videoCompress.ts";
import { VIDEO_DIR } from "../storage.ts";
import { finishVideoPost, setVideoFile, startVideoPost, type VideoSource } from "./history.ts";
import { publishVideo } from "./uploadPost.ts";
import type { NetworkId } from "./common.ts";

interface PublicationText {
  title: string;
  description: string;
  texts?: Partial<Record<NetworkId, string>>;
  link?: string; // lien de chanson déjà vérifié (songLink)
  networks?: NetworkId[];
  source: VideoSource;
}

export type PublicationRequest = PublicationText &
  (
    | { sourcePath: string } // nouvelle vidéo reçue, supprimée après compression
    | { keptPath: string } // vidéo déjà publiée et gardée : renvoyée telle quelle
  );

export async function startPublication(request: PublicationRequest): Promise<number> {
  // L'historique garde le lien avec le texte (visible par l'assistant IA)
  const description = request.link ? `${request.description}\n\n${request.link}` : request.description;
  const postId = await startVideoPost({ title: request.title, description, source: request.source });
  void runPublication(postId, request);
  return postId;
}

// Compresse la vidéo reçue dans uploads/videos (nom non devinable) et supprime l'original
async function compressAndKeep(sourcePath: string): Promise<string> {
  const target = path.join(VIDEO_DIR, `${crypto.randomBytes(16).toString("hex")}.mp4`);
  try {
    await videoCompress(sourcePath, target);
    return target;
  } catch (error) {
    await fs.promises.unlink(target).catch(() => undefined);
    throw new Error(`Compression impossible : ${error instanceof Error ? error.message : "erreur inconnue"}`);
  } finally {
    await fs.promises.unlink(sourcePath).catch(() => undefined);
  }
}

async function runPublication(postId: number, request: PublicationRequest): Promise<void> {
  try {
    const filePath = "keptPath" in request ? request.keptPath : await compressAndKeep(request.sourcePath);
    await setVideoFile(postId, filePath);
    const results = await publishVideo(
      { title: request.title, description: request.description, texts: request.texts, link: request.link, filePath },
      request.networks,
      `video-post-${postId}`,
    );
    await finishVideoPost(postId, { results });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[social] publication ${postId} :`, message);
    await finishVideoPost(postId, { error: message }).catch(() => undefined);
  }
}
