-- Liquid · v106: amigos, «escuchando ahora» y perfil con privacidad por módulo
-- Cada persona elige un alias (su @nombre). Con él la añaden sus amigos y se abre su perfil (?perfil=alias).
-- Privacidad por módulo: 'nadie' | 'amigos' | 'todos'. «Escuchando ahora» empieza en 'nadie' (hay que encenderlo).
-- Al borrar una cuenta se van su perfil y sus amistades (ON DELETE CASCADE).

CREATE TABLE perfiles (
  usuario      BLOB    PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
  alias        TEXT    NOT NULL,               -- minúsculas, [a-z0-9_.], 3 a 24
  privacidad   TEXT    NOT NULL DEFAULT '{}', -- JSON: { "escuchando": "nadie", "gusto": "amigos", "hitos": "amigos" }
  escaparate   TEXT    NOT NULL DEFAULT '{}', -- JSON que publica la app: { "a": [artistas], "t": [canciones], "h": hitos, "m": minutos }
  escucha      TEXT,                           -- JSON: { "i", "ti", "ar", "c", "s" } (lo último que sonó)
  escucha_fecha INTEGER,
  actualizado  INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE UNIQUE INDEX perfiles_alias ON perfiles(alias);

CREATE TABLE amistades (
  de           BLOB    NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,  -- quien la pidió
  para         BLOB    NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  aceptada     INTEGER,                        -- fecha, o NULL mientras está pendiente
  creada       INTEGER NOT NULL,
  PRIMARY KEY (de, para)
) STRICT, WITHOUT ROWID;
CREATE INDEX amistades_para ON amistades(para);
