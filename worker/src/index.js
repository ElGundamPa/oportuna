/* Oportuna API (Cloudflare Worker + D1)
   - Cada mañana (cron) guarda la lista "Antes de firmar" de Antioquia: procesos adjudicados en la última
     semana, procesos en evaluación y sus ofertas. La página la lee de aquí y no depende de que datos.gov.co
     responda en ese momento.
   - Seguimiento compartido por equipo (estado y notas de cada prospecto), guardado en D1.
   Rutas:
     GET  /salud
     GET  /lista?depto=Antioquia
     GET  /seguimiento?equipo=CODIGO&espacio=seguros
     POST /seguimiento   { equipo, espacio, id, estado, nota, autor }
     GET  /equipo?codigo=CODIGO   → { nombre } si el código existe
*/
const SECOP = "https://www.datos.gov.co/resource/";
const DEPTOS = ["Antioquia"];
const ESPACIOS = new Set(["seguros", "arl", "prospectos"]);
const MODS = "modalidad_de_contratacion not in ('Contratación directa','Contratación régimen especial','Mínima cuantía')";
const SEL = "id_del_proceso,id_del_portafolio,entidad,ciudad_entidad,departamento_entidad,nombre_del_procedimiento,descripci_n_del_procedimiento,modalidad_de_contratacion,precio_base,fecha_de_recepcion_de,fecha_adjudicacion,valor_total_adjudicacion,nombre_del_proveedor,nit_del_proveedor_adjudicado,estado_del_procedimiento,adjudicado,urlproceso";

async function q(id, p) {
  const r = await fetch(SECOP + id + ".json?" + new URLSearchParams(p), { headers: { accept: "application/json" } });
  if (!r.ok) throw new Error(`${id} ${r.status}`);
  return r.json();
}
const isoCol = (msAtras) => new Date(Date.now() - 5 * 3600e3 - msAtras).toISOString().slice(0, 19); // hora de Colombia

async function armarLista(depto) {
  const ahora = isoCol(0), hace25 = isoCol(25 * 864e5).slice(0, 10) + "T00:00:00", hace8 = isoCol(8 * 864e5).slice(0, 10) + "T00:00:00";
  const D = depto ? ` AND departamento_entidad='${depto}'` : "";
  const [ev, adj] = await Promise.all([
    q("p6dx-8zbt", { $select: SEL, $where: `estado_del_procedimiento='Evaluación' AND adjudicado='No' AND fecha_de_recepcion_de between '${hace25}' and '${ahora}' AND precio_base >= 50000000 AND ${MODS}${D}`, $order: "fecha_de_recepcion_de DESC", $limit: 600 }),
    q("p6dx-8zbt", { $select: SEL, $where: `adjudicado='Si' AND fecha_adjudicacion >= '${hace8}' AND valor_total_adjudicacion >= 50000000 AND ${MODS}${D}`, $order: "fecha_adjudicacion DESC", $limit: 600 }),
  ]);
  const ids = [...new Set([...adj, ...ev].map((p) => p.id_del_portafolio).filter(Boolean))];
  const ofertas = [];
  for (let i = 0; i < ids.length; i += 120) {
    ofertas.push(...(await q("wi7w-2nvm", { $select: "id_del_proceso_de_compra,nit_del_proveedor,nombre_proveedor,valor_de_la_oferta", $where: `id_del_proceso_de_compra in (${ids.slice(i, i + 120).map((x) => `'${x}'`).join(",")})`, $limit: 50000 })));
  }
  // SECOP repite cada oferta por ítem y por código de entidad: dejamos una por proceso y proveedor
  const vistas = new Map();
  for (const o of ofertas) {
    const k = o.id_del_proceso_de_compra + "|" + String(o.nit_del_proveedor || "") + "|" + String(o.nombre_proveedor || "").trim().toUpperCase();
    if (!vistas.has(k)) vistas.set(k, o);
  }
  return { depto, ev, adj, ofertas: [...vistas.values()], creado: new Date().toISOString() };
}

async function refrescar(env) {
  for (const depto of DEPTOS) {
    const l = await armarLista(depto);
    await env.DB.prepare("INSERT INTO listas (clave, json, creado) VALUES (?1, ?2, ?3) ON CONFLICT(clave) DO UPDATE SET json = excluded.json, creado = excluded.creado")
      .bind("antes:" + depto, JSON.stringify(l), l.creado).run();
  }
}

function cors(req, env) {
  const o = req.headers.get("origin") || "";
  const ok = (env.ORIGENES || "").split(",").map((s) => s.trim()).includes(o);
  return { "access-control-allow-origin": ok ? o : "null", "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type", "vary": "origin" };
}
const json = (data, h, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...h, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
async function equipoValido(env, codigo) {
  if (!codigo || codigo.length > 64) return null;
  return env.DB.prepare("SELECT codigo, nombre FROM equipos WHERE codigo = ?1").bind(codigo).first();
}

export default {
  async scheduled(_ev, env, ctx) { ctx.waitUntil(refrescar(env)); },

  async fetch(req, env, ctx) {
    const h = cors(req, env);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
    const u = new URL(req.url);
    try {
      if (u.pathname === "/salud") return json({ ok: true }, h);

      if (u.pathname === "/lista" && req.method === "GET") {
        const depto = u.searchParams.get("depto") || "";
        const row = await env.DB.prepare("SELECT json, creado FROM listas WHERE clave = ?1").bind("antes:" + depto).first();
        if (!row) return json({ error: "sin lista para ese departamento" }, h, 404);
        return new Response(row.json, { headers: { ...h, "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300" } });
      }

      if (u.pathname === "/equipo" && req.method === "GET") {
        const e = await equipoValido(env, u.searchParams.get("codigo"));
        return e ? json({ nombre: e.nombre }, h) : json({ error: "código no válido" }, h, 404);
      }

      if (u.pathname === "/seguimiento" && req.method === "GET") {
        const e = await equipoValido(env, u.searchParams.get("equipo"));
        const espacio = u.searchParams.get("espacio");
        if (!e || !ESPACIOS.has(espacio)) return json({ error: "código o espacio no válido" }, h, 403);
        const { results } = await env.DB.prepare("SELECT id, estado, nota, autor, actualizado FROM seguimiento WHERE equipo = ?1 AND espacio = ?2").bind(e.codigo, espacio).all();
        return json({ filas: results }, h);
      }

      if (u.pathname === "/seguimiento" && req.method === "POST") {
        const b = await req.json().catch(() => ({}));
        const e = await equipoValido(env, b.equipo);
        if (!e || !ESPACIOS.has(b.espacio) || !b.id || String(b.id).length > 200) return json({ error: "datos no válidos" }, h, 400);
        const actualizado = new Date().toISOString();
        await env.DB.prepare(`INSERT INTO seguimiento (equipo, espacio, id, estado, nota, autor, actualizado) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
          ON CONFLICT(equipo, espacio, id) DO UPDATE SET estado = excluded.estado, nota = excluded.nota, autor = excluded.autor, actualizado = excluded.actualizado`)
          .bind(e.codigo, b.espacio, String(b.id), String(b.estado || "Por contactar").slice(0, 40), String(b.nota || "").slice(0, 2000), String(b.autor || "").slice(0, 80), actualizado).run();
        return json({ ok: true, actualizado }, h);
      }

      // Uso del piloto: una fila por día, página y equipo. Sin IP, sin cookies, sin datos de la persona.
      if (u.pathname === "/visita" && req.method === "POST") {
        const b = JSON.parse((await req.text().catch(() => "")) || "{}");
        const pagina = String(b.pagina || "").replace(/[^a-z0-9._/-]/gi, "").slice(0, 60) || "desconocida";
        const equipo = String(b.equipo || "").slice(0, 64);
        const dia = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
        await env.DB.prepare("INSERT INTO visitas (dia, pagina, equipo, n) VALUES (?1, ?2, ?3, 1) ON CONFLICT(dia, pagina, equipo) DO UPDATE SET n = n + 1").bind(dia, pagina, equipo).run();
        return new Response(null, { status: 204, headers: h });
      }
      if (u.pathname === "/uso" && req.method === "GET") {
        if (!env.CLAVE_ADMIN || req.headers.get("x-clave") !== env.CLAVE_ADMIN) return json({ error: "no autorizado" }, h, 401);
        const { results: visitas } = await env.DB.prepare("SELECT dia, pagina, equipo, n FROM visitas WHERE dia >= date('now', '-30 day') ORDER BY dia DESC").all();
        const { results: seguimiento } = await env.DB.prepare("SELECT equipo, espacio, estado, count(*) AS n FROM seguimiento GROUP BY equipo, espacio, estado").all();
        const { results: retiros } = await env.DB.prepare("SELECT nombre, nit, motivo, creado FROM retiros ORDER BY creado DESC LIMIT 100").all();
        return json({ visitas, seguimiento, retiros }, h);
      }

      // Retiro de la lista (Ley 1581): se aplica de inmediato y queda registrado.
      if (u.pathname === "/retiro" && req.method === "POST") {
        const b = await req.json().catch(() => ({}));
        const nombre = String(b.nombre || "").trim().slice(0, 200);
        const nit = String(b.nit || "").replace(/\D/g, "").slice(0, 15);
        if (nombre.length < 3 && nit.length < 6) return json({ error: "Escribe el nombre de la empresa o su NIT." }, h, 400);
        await env.DB.prepare("INSERT INTO retiros (nombre, nit, motivo, contacto, creado) VALUES (?1, ?2, ?3, ?4, ?5)")
          .bind(nombre, nit, String(b.motivo || "").slice(0, 300), String(b.contacto || "").slice(0, 120), new Date().toISOString()).run();
        return json({ ok: true }, h);
      }
      if (u.pathname === "/excluidos" && req.method === "GET") {
        const { results } = await env.DB.prepare("SELECT DISTINCT nombre, nit FROM retiros").all();
        return new Response(JSON.stringify({ excluidos: results }), { headers: { ...h, "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300" } });
      }

      if (u.pathname === "/refrescar" && req.method === "POST") {
        if (!env.CLAVE_ADMIN || req.headers.get("x-clave") !== env.CLAVE_ADMIN) return json({ error: "no autorizado" }, h, 401);
        await refrescar(env);
        return json({ ok: true }, h);
      }
      return json({ error: "no encontrado" }, h, 404);
    } catch (err) {
      return json({ error: String(err.message || err) }, h, 500);
    }
  },
};
