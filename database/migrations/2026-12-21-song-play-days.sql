-- Compteur d'écoutes des chansons, sans cookie (page Statistiques).
-- Une écoute = une personne par chanson et par jour. L'empreinte anonyme est différente
-- pour chaque chanson et chaque jour, et gardée deux jours au plus : elle évite de compter
-- deux fois, sans permettre de savoir ce qu'une même personne a écouté.
CREATE TABLE IF NOT EXISTS song_play_days (
  day         DATE         NOT NULL,
  song_id     VARCHAR(64)  NOT NULL,
  version     VARCHAR(16)  NOT NULL, -- chanson | creatoke
  listener    CHAR(64)     NOT NULL,
  PRIMARY KEY (day, song_id, version, listener)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
