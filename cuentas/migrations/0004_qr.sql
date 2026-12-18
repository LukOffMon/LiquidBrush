-- Liquid · v114: entrar con un QR desde el teléfono
-- El dispositivo sin sesión pide un QR (id público + secreto que solo él conoce). El teléfono con sesión
-- escanea el QR, ve el nombre del dispositivo y un número de 2 cifras, y aprueba. El dispositivo, que
-- pregunta cada pocos segundos con su secreto, recibe entonces una sesión nueva. Cada QR sirve una vez.

CREATE TABLE qr_entradas (
  id           BLOB    PRIMARY KEY,            -- 16 bytes aleatorios (va dentro del QR)
  secreto_hash BLOB    NOT NULL,               -- SHA-256 del secreto que guarda el dispositivo que pidió el QR
  verif        TEXT    NOT NULL,               -- número de 2 cifras que se ve en las dos pantallas
  dispositivo  TEXT,                           -- 'Windows · Chrome' (el que quiere entrar)
  usuario      BLOB    REFERENCES usuarios(id) ON DELETE CASCADE,  -- quien lo aprobó (NULL = pendiente)
  creada       INTEGER NOT NULL,
  caduca       INTEGER NOT NULL,
  aprobada     INTEGER
) STRICT, WITHOUT ROWID;
CREATE INDEX qr_entradas_caduca ON qr_entradas(caduca);
