// services/social/history.ts — historique des vidéos publiées (table video_posts)
//
// Chaque publication (page « Publier une vidéo » ou assistant IA) y est
// enregistrée avec le résultat de chaque réseau.
import { execute, selectRows } from "../../database/mysql.ts";
import fs from "node:fs";
import path from "node:path";
import { VIDEO_DIR } from "../storage.ts";
import type { PublishResult } from "./common.ts";

export type VideoSource = "site" | "assistant";

export interface VideoPostRow {
  id: number;
  title: string;
  description: string | null;
  video_url: string | null;
  source: VideoSource;
  status: "running" | "done" | "failed";
  results: string | null;
  error: string | null;
  created_at: Date;
  finished_at: Date | null;
}

export async function startVideoPost(post: { title: string; description: string; source: VideoSource }): Promise<number> {
  const result = await execute("INSERT INTO video_posts (title, description, source, status) VALUES (?, ?, ?, 'running')", [
    post.title,
    post.description,
    post.source,
  ]);
  return result.insertId;
}

export async function finishVideoPost(id: number, outcome: { results?: PublishResult[]; error?: string }) {
  await execute(
    "UPDATE video_posts SET status = ?, results = ?, error = ?, finished_at = UTC_TIMESTAMP() WHERE id = ?",
    [
      outcome.error ? "failed" : "done",
      outcome.results ? JSON.stringify(outcome.results) : null,
      outcome.error ?? null,
      id,
    ],
  );
}

// Fichier gardé sur le serveur pour cette publication (uploads/videos/…), ou null : les
// vidéos publiées avant le 17/12/2026 étaient supprimées après l'envoi.
export function keptVideoPath(post: Pick<VideoPostRow, "video_url">): string | null {
  if (!post.video_url) return null;
  const file = path.join(VIDEO_DIR, path.basename(post.video_url));
  return fs.existsSync(file) ? file : null;
}

export async function setVideoFile(id: number, filePath: string): Promise<void> {
  await execute("UPDATE video_posts SET video_url = ? WHERE id = ?", [`videos/${path.basename(filePath)}`, id]);
}

export async function listVideoPosts(limit = 20): Promise<VideoPostRow[]> {
  return selectRows<VideoPostRow & { id: string }>("SELECT * FROM video_posts ORDER BY id DESC LIMIT ?", [limit]) as unknown as Promise<
    VideoPostRow[]
  >;
}

export async function getVideoPost(id: number): Promise<VideoPostRow | null> {
  const rows = (await selectRows("SELECT * FROM video_posts WHERE id = ?", [id])) as unknown as VideoPostRow[];
  return rows[0] ?? null;
}
