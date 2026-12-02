# Oportuna API: cómo mudarla a la cuenta definitiva

Hoy corre en una cuenta temporal de Cloudflare:
- Worker `oportuna-api` → https://oportuna-api.gundampa490.workers.dev
- Base D1 `oportuna` (tablas `equipos`, `seguimiento`, `listas`)
- Tarea programada: 6:30 a. m. y 1:00 p. m. (hora de Colombia) arma la lista "Antes de firmar" de Antioquia.

Archivos locales que **no** se suben a GitHub: `.clave-admin` (clave para forzar la actualización) y `.codigo-piloto` (código del equipo del piloto).

## Pasos (unos 30 minutos)

1. **Exportar la base actual** (desde esta carpeta, con la cuenta vieja conectada):
   ```
   npx wrangler d1 export oportuna --remote --output respaldo-oportuna.sql
   ```
2. **Cambiar de cuenta:**
   ```
   npx wrangler logout
   npx wrangler login        (aprobar con la cuenta nueva)
   ```
3. **Crear la base en la cuenta nueva e importar:**
   ```
   npx wrangler d1 create oportuna
   ```
   Copiar el `database_id` que aparece en `wrangler.toml` y luego:
   ```
   npx wrangler d1 execute oportuna --remote --file respaldo-oportuna.sql
   ```
4. **Desplegar el Worker y su clave:**
   ```
   npx wrangler deploy
   npx wrangler secret put CLAVE_ADMIN
   ```
5. **Dominio propio (opcional):** en Cloudflare, Workers → oportuna-api → Settings → Domains & Routes → agregar, por ejemplo, `api.tudominio.com`. Agregar el dominio del sitio a `ORIGENES` en `wrangler.toml` y volver a desplegar.
6. **Apuntar el sitio a la nueva dirección:** cambiar la primera línea de `equipo.js` (`window.OPORTUNA_API = ...`), subir la versión `equipo.js?v=` en `seguros.html` y `arl.html`, y publicar.
7. **Comprobar:** abrir `https://<nueva-dirección>/salud` → `{"ok":true}`, y en el Espacio Seguros el aviso "preparados a las…".
8. **Apagar lo viejo:** cuando todo funcione, borrar el Worker y la base de la cuenta temporal.

El código del equipo sigue siendo el mismo porque viaja en el respaldo de la base.
