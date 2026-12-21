// services/songPlays.ts — compteur d'écoutes des chansons, sans cookie
//
// Une écoute = une personne par chanson et par jour (heure de Paris), signalée par le site
// après quelques secondes réellement écoutées. Même principe que les visites
// (services/siteVisits.ts) : l'IP n'est jamais enregistrée, seul le total par mois est gardé.
import { execute, selectRows } from "../database/mysql.ts";
import { dailyHash, parisDay } from "./siteVisits.ts";

export const VERSIONS = ["chanson", "creatoke"] as const;
export type SongVersion = (typeof VERSIONS)[number];

export interface SongPlays {
  id: string;
  slug: string;
  category: string;
  title: string;
  image: string | null;
  highlighted: boolean; // « coup de cœur », affichée sur l'accueil
  chanson: number[]; // 12 mois, janvier à décembre
  creatoke: number[];
}

/** Compte l'écoute si cette personne n'a pas déjà écouté cette chanson aujourd'hui. */
export async function recordPlay(songId: string, version: SongVersion, ip: string, userAgent: string): Promise<boolean> {
  const day = parisDay();
  // L'empreinte dépend de la chanson : impossible de relier deux écoutes d'une même personne
  const listener = dailyHash(day, `play:${songId}:${version}|${ip}|${userAgent}`);
  // SELECT … FROM musics : rien n'est enregistré pour une chanson inconnue
  const result = await execute(
    "INSERT IGNORE INTO song_play_days (day, song_id, version, listener) SELECT ?, id, ?, ? FROM musics WHERE id = ?",
    [day, version, listener, songId],
  );
  if (result.affectedRows !== 1) return false;
  await execute(
    "INSERT INTO song_play_months (month, song_id, version, plays) VALUES (?, ?, ?, 1) ON DUPLICATE KEY UPDATE plays = plays + 1",
    [day.slice(0, 7), songId, version],
  );
  await execute("DELETE FROM song_play_days WHERE day < ? - INTERVAL 1 DAY", [day]);
  return true;
}

/** Écoutes de chaque chanson du catalogue, mois par mois (0 pour celles jamais écoutées). */
export async function playsBySong(year: number): Promise<SongPlays[]> {
  const [songs, plays] = await Promise.all([
    selectRows<{ id: string; slug: string; category: string; title: string; image: string | null; isHeartStroke: string }>(
      "SELECT id, slug, category, title, image, isHeartStroke FROM musics ORDER BY title",
    ),
    selectRows<{ month: string; song_id: string; version: SongVersion; plays: number }>(
      "SELECT month, song_id, version, plays FROM song_play_months WHERE month LIKE ?",
      [`${year}-%`],
    ),
  ]);
  const list = new Map<string, SongPlays>();
  for (const { isHeartStroke, ...song } of songs) {
    list.set(song.id, {
      ...song,
      highlighted: isHeartStroke === "oui",
      chanson: new Array(12).fill(0),
      creatoke: new Array(12).fill(0),
    });
  }
  for (const row of plays) {
    const months = list.get(row.song_id)?.[row.version];
    const index = Number(row.month.slice(5, 7)) - 1;
    if (months && index >= 0 && index < 12) months[index] = Number(row.plays) || 0;
  }
  return [...list.values()];
}
