-- Nombre d'écoutes par chanson et par mois (voir 2026-12-21-song-play-days.sql)
CREATE TABLE IF NOT EXISTS song_play_months (
  month       CHAR(7)      NOT NULL, -- AAAA-MM
  song_id     VARCHAR(64)  NOT NULL,
  version     VARCHAR(16)  NOT NULL, -- chanson | creatoke
  plays       INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (month, song_id, version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
