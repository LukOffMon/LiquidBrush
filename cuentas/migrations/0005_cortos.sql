-- Liquid · v122: enlaces cortos de playlists (…/s/l?Ab3dE7xQ)
-- Solo el nombre y los códigos de las canciones: ni quién la hizo ni desde dónde. El id sale del contenido,
-- así que compartir dos veces la misma lista da el mismo enlace y no ocupa más.

CREATE TABLE cortos (
  id        TEXT    PRIMARY KEY,   -- 8 letras: principio del SHA-256 (base64url) del nombre y la lista
  nombre    TEXT    NOT NULL,
  canciones TEXT    NOT NULL,      -- JSON: ["p445d14", …]
  creado    INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
