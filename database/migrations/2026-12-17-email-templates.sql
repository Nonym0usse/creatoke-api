-- Modèles d'e-mails personnels des contacts éditeurs (page « Contacts ») : autant que
-- voulu, avec un nom. Les 4 e-mails de la séquence restent dans prospect_templates.
CREATE TABLE IF NOT EXISTS email_templates (
  id        VARCHAR(64)  NOT NULL PRIMARY KEY,
  name      VARCHAR(120) NOT NULL,
  subject   TEXT         NOT NULL,
  body      MEDIUMTEXT   NOT NULL,
  createdAt DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
