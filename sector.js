/* Panorama del sector: abiertos hoy, quién gana, quién compra y renovaciones estimadas. */
const API = "https://www.datos.gov.co/resource/p6dx-8zbt.json";
const $ = (s) => document.querySelector(s);
const fmt = new Intl.NumberFormat("es-CO");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const localISO = (d) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 19);
const q = async (p) => { const r = await fetch(`${API}?${new URLSearchParams(p)}`); if (!r.ok) throw new Error("SECOP respondió " + r.status); return r.json(); };
async function todo(p) { const out = []; for (let off = 0; off < 40000; off += 5000) { const l = await q({ ...p, $limit: 5000, $offset: off }); out.push(...l); if (l.length < 5000) break; } return out; }
function pesos(n) {
  if (!n) return "$ 0";
  if (n >= 1e12) return "$ " + (n / 1e12).toLocaleString("es-CO", { maximumFractionDigits: 1 }) + " billones";
  if (n >= 1e9) return "$ " + (n / 1e9).toLocaleString("es-CO", { maximumFractionDigits: 1 }) + " mil M";
  if (n >= 1e6) return "$ " + (n / 1e6).toLocaleString("es-CO", { maximumFractionDigits: 1 }) + " M";
  return "$ " + fmt.format(n);
}
const fechaCorta = (d) => new Date(d).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" });
const VALOR_MAX = 1e12; // valores mayores suelen ser errores de registro; se excluyen de las sumas

const sectores = window.SECTORES;
const qs = new URLSearchParams(location.search);
let clave = sectores[qs.get("s")] ? qs.get("s") : "seguros";
let datos = { abiertos: [], adj: [] };

function whereSector(S) {
  const t = S.titulo.map((p) => `upper(nombre_del_procedimiento) like '%${p}%'`);
  const u = S.unspsc.map((c) => `codigo_principal_de_categoria like '${c}%'`);
  const excl = (S.excluir || []).map((p) => ` AND upper(nombre_del_procedimiento) not like '%${p}%'`).join("");
  return "((" + (S.modo === "titulo" ? t : [...u, ...t]).join(" OR ") + ")" + excl + ")";
}
const MODS = `modalidad_de_contratacion in (${window.MODALIDADES_SECTOR.map((m) => `'${m}'`).join(",")})`;

async function cargar() {
  const S = sectores[clave];
  $("#sNombre").textContent = S.nombre;
  $("#sDesc").textContent = S.descripcion;
  document.title = `${S.nombre} · Panorama del sector · Oportuna`;
  $("#sEstado").textContent = "Consultando SECOP II…";
  ["#abiertos", "#renov", "#ganan", "#compran"].forEach((id) => ($(id).innerHTML = ""));
  $("#kpis").innerHTML = '<div class="skel-kpi"></div>'.repeat(4);
  renovLimite = 10;
  $("#abiertos").innerHTML = '<li class="skel"></li><li class="skel"></li>';
  const ahora = new Date();
  const hace15 = new Date(ahora); hace15.setMonth(hace15.getMonth() - 15);
  const [abiertos, adj] = await Promise.all([
    todo({
      $select: "id_del_proceso,entidad,nit_entidad,departamento_entidad,ciudad_entidad,nombre_del_procedimiento,modalidad_de_contratacion,precio_base,fecha_de_recepcion_de,urlproceso",
      $where: `${S.todasModalidades ? "" : MODS + " AND "}${whereSector(S)} AND fecha_de_recepcion_de > '${localISO(ahora)}' AND estado_del_procedimiento not in ('Cancelado','Suspendido','Borrador')`,
      $order: "fecha_de_recepcion_de ASC",
    }),
    todo({
      $select: "id_del_proceso,entidad,nit_entidad,departamento_entidad,ciudad_entidad,nombre_del_procedimiento,nombre_del_proveedor,nit_del_proveedor_adjudicado,valor_total_adjudicacion,fecha_adjudicacion,duracion,unidad_de_duracion,urlproceso",
      $where: `adjudicado='Si' AND ${S.todasModalidades ? "" : MODS + " AND "}${whereSector(S)} AND fecha_adjudicacion >= '${localISO(hace15)}'`,
      $order: "fecha_adjudicacion DESC",
    }),
  ]);
  const uniq = (arr) => { const m = new Map(); arr.forEach((x) => m.has(x.id_del_proceso) || m.set(x.id_del_proceso, x)); return [...m.values()]; };
  datos = {
    abiertos: (() => { const m = new Map(); uniq(abiertos).forEach((x) => m.has(claveProceso(x)) || m.set(claveProceso(x), x)); return [...m.values()]; })().map((x) => ({ ...x, valor: Number(x.precio_base) || 0, url: x.urlproceso?.url || "" })),
    adj: uniq(adj).map((x) => ({ ...x, valor: Number(x.valor_total_adjudicacion) || 0, url: x.urlproceso?.url || "" })),
  };
  const deptos = [...new Set([...datos.abiertos, ...datos.adj].map((x) => x.departamento_entidad).filter((d) => d && !/no definido/i.test(d)))].sort((a, b) => a.localeCompare(b, "es"));
  const sel = $("#sDepto"), prev = sel.value || qs.get("depto") || "";
  sel.innerHTML = '<option value="">Todo el país</option>' + deptos.map((d) => `<option${d === prev ? " selected" : ""}>${esc(d)}</option>`).join("");
  $("#sEstado").textContent = `Datos en vivo de SECOP II · consultados a las ${new Date().toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" })}`;
  pintar();
}

function renovacionEstimada(x) {
  const base = new Date(x.fecha_adjudicacion);
  const d = Number(x.duracion), u = String(x.unidad_de_duracion || "").toLowerCase();
  let meses = null;
  if (d > 0 && u.startsWith("mes")) meses = d;
  else if (d > 0 && u.startsWith("d")) meses = d / 30;
  else if (d > 0 && u.startsWith("a")) meses = d * 12;
  if (!meses || meses < 4 || meses > 24) meses = sectores[clave].renovacionMeses;
  const est = new Date(base);
  est.setDate(est.getDate() + Math.round(meses * 30.4));
  return est;
}

let renovRows = [];
let renovLimite = 10;
function pintar() {
  const depto = $("#sDepto").value;
  const f = (x) => !depto || x.departamento_entidad === depto;
  const ab = datos.abiertos.filter(f);
  const hace12 = new Date(); hace12.setMonth(hace12.getMonth() - 12);
  const adj = datos.adj.filter(f);
  const adj12 = adj.filter((x) => new Date(x.fecha_adjudicacion) >= hace12);
  const valido = (x) => x.valor > 0 && x.valor < VALOR_MAX;

  // KPIs
  const total12 = adj12.filter(valido).reduce((s, x) => s + x.valor, 0);
  const prov = new Set(adj12.map((x) => (/^\d{6,}$/.test(String(x.nit_del_proveedor_adjudicado).trim()) ? x.nit_del_proveedor_adjudicado : String(x.nombre_del_proveedor).trim().toUpperCase()))).size;
  const ents = new Set(adj12.map((x) => x.nit_entidad)).size;
  $("#kpis").innerHTML = [
    ["Abiertos hoy", fmt.format(ab.length), pesos(ab.filter(valido).reduce((s, x) => s + x.valor, 0)) + " en juego"],
    ["Adjudicados en 12 meses", fmt.format(adj12.length), pesos(total12)],
    ["Proveedores que ganaron", fmt.format(prov), "en 12 meses"],
    ["Entidades que compraron", fmt.format(ents), "en 12 meses"],
  ].map(([t, v, s]) => `<div><dt>${t}</dt><dd>${v}</dd><dd class="kpis__sub">${s}</dd></div>`).join("");

  // Último ganador por entidad
  const ultimo = new Map();
  adj.forEach((x) => { if (!ultimo.has(x.nit_entidad)) ultimo.set(x.nit_entidad, x); }); // adj viene ordenado DESC

  // Abiertos hoy
  $("#abiertos").innerHTML = ab.length ? ab.slice(0, 12).map((x) => {
    const u = ultimo.get(x.nit_entidad);
    const h = (new Date(x.fecha_de_recepcion_de) - new Date()) / 36e5;
    const fc = new Date(x.fecha_de_recepcion_de);
    const cierre = h < 24 ? `Cierra hoy · ${fc.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" })}` : `Cierra en ${Math.ceil(h / 24)} días · ${fc.toLocaleDateString("es-CO", { day: "numeric", month: "short" })}`;
    return `<li class="card">
      <div class="card__top"><span class="tag">${esc(x.modalidad_de_contratacion)}</span><span class="due${h < 24 ? " due--urgente" : h < 72 ? " due--pronto" : ""}">${cierre}</span></div>
      <h3 class="card__title"><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(tituloProceso(x.nombre_del_procedimiento))}</a></h3>
      <p class="card__ent">${esc(nombrePropio(x.entidad))} · ${esc(x.departamento_entidad)} · <strong>${pesos(x.valor)}</strong></p>
      <p class="ultimo">${u ? `Última vez ganó <strong>${esc(nombrePropio(u.nombre_del_proveedor))}</strong> por ${pesos(u.valor)} (${fechaCorta(u.fecha_adjudicacion)})` : "Sin adjudicaciones recientes de este sector en la entidad"}</p>
    </li>`;
  }).join("") + (ab.length > 12 ? `<li class="mas"><a class="btn btn--secondary btn--sm" href="app.html?kw=${encodeURIComponent(sectores[clave].kwRadar)}${depto ? "&depto=" + encodeURIComponent(depto) : ""}">Ver los ${ab.length} en el radar</a></li>` : "")
    : `<li class="empty">No hay procesos de este sector abiertos hoy${depto ? " en " + esc(depto) : ""}.</li>`;

  // Renovaciones próximas
  const hoy = new Date(), lim = new Date(); lim.setDate(lim.getDate() + 90);
  const desde = new Date(); desde.setDate(desde.getDate() - 15);
  const abiertasEnt = new Set(ab.map((x) => x.nit_entidad));
  renovRows = [...ultimo.values()]
    .map((x) => ({ x, est: renovacionEstimada(x) }))
    .filter((r) => r.est >= desde && r.est <= lim)
    .sort((a, b) => a.est - b.est);
  $("#renov").innerHTML = renovRows.length
    ? `<thead><tr><th scope="col">Entidad · contrato anterior</th><th scope="col">Departamento</th><th scope="col">Ganó la última vez</th><th scope="col">Valor anterior</th><th scope="col">Adjudicado</th><th scope="col">Renovación estimada</th></tr></thead><tbody>` +
      renovRows.slice(0, renovLimite).map(({ x, est }) => `<tr>
        <td><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(nombrePropio(x.entidad))}</a>${abiertasEnt.has(x.nit_entidad) ? ' <span class="tag tag--pyme">Ya publicó</span>' : ""}</td>
        <td>${esc(x.departamento_entidad)}</td><td>${esc(nombrePropio(x.nombre_del_proveedor))}</td>
        <td class="num">${pesos(x.valor)}</td><td>${fechaCorta(x.fecha_adjudicacion)}</td>
        <td><strong>${est < hoy ? "Ya debería salir" : est.toLocaleDateString("es-CO", { month: "long", year: "numeric" })}</strong></td></tr>`).join("") + "</tbody>"
    : `<tbody><tr><td class="empty">No hay renovaciones estimadas en los próximos 90 días${depto ? " en " + esc(depto) : ""}.</td></tr></tbody>`;
  $("#masRenov").hidden = renovRows.length <= renovLimite;
  $("#masRenov").textContent = `Ver ${Math.min(20, renovRows.length - renovLimite)} más de ${renovRows.length}`;
  $("#csvRenov").disabled = !renovRows.length;
  $("#csvRenov").textContent = renovRows.length ? `Descargar lista (${renovRows.length} entidades, CSV)` : "Descargar lista (CSV)";

  // Barras
  const barras = (sel, grupos, etiqueta) => {
    // Si la mayoría de contratos no registra valor (ej. corredores que cobran comisión), se mide por número de contratos
    const porN = adj12.filter((x) => x.valor > 0).length < adj12.length / 2;
    const m = (g) => (porN ? g.n : g.v);
    const lista = [...grupos.values()].sort((a, b) => m(b) - m(a) || b.n - a.n).slice(0, 8);
    const tot = [...grupos.values()].reduce((s, g) => s + m(g), 0) || 1;
    $(sel).innerHTML = lista.length ? lista.map((g) => `<li>
      <div class="barras__fila"><span>${esc(nombrePropio(g.nombre))}</span><span class="num">${Math.round((m(g) / tot) * 100)} %</span></div>
      <div class="barras__bar"><i style="width:${Math.max(2, (m(g) / (m(lista[0]) || 1)) * 100)}%"></i></div>
      <p class="barras__sub">${porN ? "" : pesos(g.v) + " · "}${g.n} ${etiqueta}${g.n === 1 ? "" : "s"}</p></li>`).join("") : '<li class="empty">Sin datos.</li>';
  };
  const idValido = (v) => v && !/no definido|^0$/i.test(String(v).trim());
  const agrupar = (key, nombre) => { const m = new Map(); adj12.filter((x) => x.valor < VALOR_MAX && !/^no definido$/i.test(String(x[nombre] || "").trim())).forEach((x) => { const k = idValido(x[key]) ? x[key] : "n:" + String(x[nombre]).trim().toUpperCase(); const g = m.get(k) || { nombre: x[nombre], v: 0, n: 0 }; g.v += x.valor; g.n++; m.set(k, g); }); return m; };
  barras("#ganan", agrupar("nit_del_proveedor_adjudicado", "nombre_del_proveedor"), "contrato");
  barras("#compran", agrupar("nit_entidad", "entidad"), "contrato");
}

$("#csvRenov").addEventListener("click", () => {
  const c = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const head = ["entidad", "nit_entidad", "departamento", "ciudad", "gano_ultima_vez", "nit_ganador", "valor_anterior_cop", "fecha_adjudicacion", "renovacion_estimada", "proceso_anterior"];
  const lines = [head.join(",")].concat(renovRows.map(({ x, est }) => [x.entidad, x.nit_entidad, x.departamento_entidad, x.ciudad_entidad, x.nombre_del_proveedor, x.nit_del_proveedor_adjudicado, Math.round(x.valor), String(x.fecha_adjudicacion).slice(0, 10), est.toISOString().slice(0, 10), x.url].map(c).join(",")));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + lines.join("\n")], { type: "text/csv" }));
  a.download = `renovaciones-${clave}-${$("#sDepto").value || "colombia"}.csv`.toLowerCase().replace(/\s+/g, "-");
  document.body.appendChild(a); a.click(); a.remove();
});

$("#masRenov").addEventListener("click", () => { renovLimite += 20; pintar(); });

// Selector de sector
const sSel = $("#sSector");
sSel.innerHTML = Object.entries(sectores).map(([k, S]) => `<option value="${k}"${k === clave ? " selected" : ""}>${esc(S.nombre)}</option>`).join("");
sSel.addEventListener("change", () => {
  clave = sSel.value;
  const p = new URLSearchParams(location.search); p.set("s", clave); history.replaceState(null, "", "?" + p);
  cargar().catch(err);
});
$("#sDepto").addEventListener("change", () => {
  const p = new URLSearchParams(location.search); p.set("s", clave);
  if ($("#sDepto").value) p.set("depto", $("#sDepto").value); else p.delete("depto");
  history.replaceState(null, "", "?" + p);
  pintar();
});
const err = (e) => { $("#sEstado").textContent = "No pudimos consultar SECOP II (" + e.message + "). Recarga en unos minutos."; $("#abiertos").innerHTML = ""; };
cargar().catch(err);
