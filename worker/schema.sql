-- Esquema de la base D1 de Oportuna. Se aplica con: npx wrangler d1 execute oportuna --remote --file schema.sql
CREATE TABLE IF NOT EXISTS equipos (
  codigo TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  creado TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS seguimiento (
  equipo TEXT NOT NULL,
  espacio TEXT NOT NULL,
  id TEXT NOT NULL,
  estado TEXT NOT NULL,
  nota TEXT,
  autor TEXT,
  actualizado TEXT NOT NULL,
  PRIMARY KEY (equipo, espacio, id)
);
CREATE TABLE IF NOT EXISTS listas (
  clave TEXT PRIMARY KEY,
  json TEXT NOT NULL,
  creado TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS visitas (
  dia TEXT NOT NULL,
  pagina TEXT NOT NULL,
  equipo TEXT NOT NULL DEFAULT '',
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (dia, pagina, equipo)
);
CREATE TABLE IF NOT EXISTS retiros (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT,
  nit TEXT,
  motivo TEXT,
  contacto TEXT,
  creado TEXT NOT NULL
);
