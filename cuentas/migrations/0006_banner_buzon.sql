-- Liquid · v128: banner del perfil (foto o video), estado y buzón de canciones entre amigos
-- El banner vive en R2 (cuentas/<id>/banner-*): se va con la cuenta, como el resto de sus archivos.
ALTER TABLE perfiles ADD COLUMN banner TEXT;    -- JSON: { "f": versión de la foto, "v": versión del video }
ALTER TABLE perfiles ADD COLUMN estado TEXT;    -- frase corta, hasta 60 letras

CREATE TABLE envios (
  id           TEXT    PRIMARY KEY,            -- 16 bytes al azar en base64url
  de           BLOB    NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  para         BLOB    NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  cancion      TEXT    NOT NULL,               -- JSON: { "i", "ti", "ar", "c" }
  nota         TEXT,                           -- hasta 140 letras
  reaccion     TEXT,                           -- una de la lista cerrada
  visto        INTEGER,
  creado       INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE INDEX envios_para ON envios(para, creado);
CREATE INDEX envios_de ON envios(de, creado);
