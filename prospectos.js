/* Prospectos: consorcios y uniones temporales recién creados en SECOP II y los que firmaron contrato.
   Fuentes (datos abiertos): Proveedores registrados (qmzu-gj57) y Contratos electrónicos (jbjy-vk9h). */
const $ = (s) => document.querySelector(s);
const fmt = new Intl.NumberFormat("es-CO");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const API = (id) => `https://www.datos.gov.co/resource/${id}.json`;
const q = async (id, p) => { const r = await fetch(`${API(id)}?${new URLSearchParams(p)}`); if (!r.ok) throw new Error("SECOP respondió " + r.status); return r.json(); };
const PAGINA = 25;
const GRUPO_PROV = "(upper(nombre) like 'CONSORCIO%' OR upper(nombre) like 'UNION TEMPORAL%' OR upper(nombre) like 'UNIÓN TEMPORAL%' OR upper(nombre) like 'UT %' OR upper(nombre) like 'U.T.%' OR upper(nombre) like 'U.T %')";
const GRUPO_CONTR = "(es_grupo='Si' OR upper(proveedor_adjudicado) like 'CONSORCIO%' OR upper(proveedor_adjudicado) like 'UNION TEMPORAL%' OR upper(proveedor_adjudicado) like 'UNIÓN TEMPORAL%' OR upper(proveedor_adjudicado) like 'UT %' OR upper(proveedor_adjudicado) like 'U.T.%')";
function pesos(n) {
  if (!n) return "Sin dato";
  if (n >= 1e9) return "$ " + (n / 1e9).toLocaleString("es-CO", { maximumFractionDigits: 1 }) + " mil M";
  if (n >= 1e6) return "$ " + (n / 1e6).toLocaleString("es-CO", { maximumFractionDigits: 1 }) + " M";
  return "$ " + fmt.format(n);
}
const fecha = (d) => d ? new Date(d).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" }) : "";
const valido = (v) => v && !/^(no definido|n\/a|na|0+|\*+|-)$/i.test(String(v).trim()) && !/^0{5,}/.test(String(v).trim());
function telefonos(t) {
  return String(t || "").split(/[\/,;y-]+/).map((x) => x.replace(/\D/g, "")).filter((x) => x.length >= 7 && !/^0+$/.test(x)).slice(0, 2);
}
const ICO = {
  tel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
  wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 19.3L4 20z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v12H4zM4 7l8 6 8-6"/></svg>',
  lupa: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg>',
};
const buscar = (nombre, lugar) => `<a href="https://www.google.com/search?q=${encodeURIComponent(`"${nombre}" ${lugar || ""} teléfono`)}" target="_blank" rel="noopener">${ICO.lupa}Buscar contacto</a>`;
function htmlContacto(c, nombre, lugar) {
  if (!c) return `<div class="contacto"><span class="sin">Sin contacto en SECOP</span>${buscar(nombre, lugar)}</div>`;
  const out = [];
  for (const t of telefonos(c.telefono)) {
    const movil = /^3\d{9}$/.test(t);
    out.push(`<a href="tel:+57${t}">${ICO.tel}${(t.length === 7 ? t.replace(/(\d{3})(\d{4})/, "$1 $2") : t.replace(/(\d{3})(\d{3})(\d+)/, "$1 $2 $3"))}</a>`);
    if (movil) out.push(`<a href="https://wa.me/57${t}" target="_blank" rel="noopener">${ICO.wa}WhatsApp</a>`);
  }
  if (valido(c.correo) && /@/.test(c.correo)) out.push(`<a href="mailto:${esc(c.correo.trim())}">${ICO.mail}${esc(c.correo.trim().toLowerCase())}</a>`);
  const via = c.via ? `<span class="sin">Contacto de ${esc(c.via)} (${c.viaRol || "representante"})</span>` : "";
  return `<div class="contacto">${via}${out.length ? out.join("") : '<span class="sin">Sin contacto en SECOP</span>'}${buscar(nombre, lugar)}</div>`;
}

/* ---------- estado ---------- */
let nuevos = [], firmaron = [], verN = PAGINA, verF = PAGINA;
const filtros = () => ({ depto: $("#pDepto").value, texto: norm($("#pBuscar").value.trim()) });

async function cargar() {
  const dias = Number($("#pDias").value);
  const desde = new Date(Date.now() - dias * 864e5).toISOString().slice(0, 10) + "T00:00:00";
  $("#eNuevos").textContent = $("#eFirmaron").textContent = "Consultando SECOP II…";
  $("#lNuevos").innerHTML = $("#lFirmaron").innerHTML = '<li class="skel"></li><li class="skel"></li>';
  $("#nNuevos").textContent = $("#nFirmaron").textContent = "…";
  const [, reg, con] = await Promise.all([
    Equipo.cargarExcluidos().then(() => 0),
    q("qmzu-gj57", { $select: "nombre,nit,telefono,correo,municipio,departamento,fecha_creacion,descripcion_categoria_principal", $where: `${GRUPO_PROV} AND fecha_creacion >= '${desde}'`, $order: "fecha_creacion DESC", $limit: 5000 }),
    q("jbjy-vk9h", { $select: "nombre_entidad,departamento,ciudad,proveedor_adjudicado,documento_proveedor,es_grupo,nombre_representante_legal,valor_del_contrato,fecha_de_firma,fecha_de_inicio_del_contrato,objeto_del_contrato,modalidad_de_contratacion,urlproceso,duraci_n_del_contrato", $where: `${GRUPO_CONTR} AND fecha_de_firma >= '${desde}'`, $order: "fecha_de_firma DESC", $limit: 5000 }),
  ]);
  // Proveedores: uno por nombre (algunos se registran varias veces)
  const vistos = new Map();
  for (const r of reg) { const k = norm(r.nombre).replace(/\s+/g, " ").trim(); if (!vistos.has(k)) vistos.set(k, r); }
  nuevos = [...vistos.values()].filter((r) => !Equipo.excluido(r.nombre, r.nit));
  firmaron = con.filter((c) => !Equipo.excluido(c.proveedor_adjudicado, c.documento_proveedor)).map((c) => ({ ...c, valor: Number(c.valor_del_contrato) || 0, url: c.urlproceso?.url || "" }));
  firmaron.forEach((c) => (c.contacto = null, c.buscado = false));
  // Departamentos disponibles
  const deptos = [...new Set([...nuevos.map((x) => x.departamento), ...firmaron.map((x) => x.departamento)].filter((d) => d && !/no definido/i.test(d)))].sort((a, b) => a.localeCompare(b, "es"));
  const sel = $("#pDepto"), prev = sel.value || new URLSearchParams(location.search).get("depto") || "";
  sel.innerHTML = '<option value="">Todo el país</option>' + deptos.map((d) => `<option${d === prev ? " selected" : ""}>${esc(d)}</option>`).join("");
  verN = verF = PAGINA;
  pintar();
}

function filtrarNuevos() {
  const f = filtros();
  return nuevos.filter((x) => (!f.depto || x.departamento === f.depto) && (!f.texto || norm(`${x.nombre} ${x.municipio} ${x.descripcion_categoria_principal}`).includes(f.texto)));
}
function filtrarFirmaron() {
  const f = filtros();
  return firmaron.filter((x) => (!f.depto || x.departamento === f.depto) && (!f.texto || norm(`${x.proveedor_adjudicado} ${x.objeto_del_contrato} ${x.nombre_entidad} ${x.ciudad}`).includes(f.texto)));
}

function pintar() {
  const hora = new Date().toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });
  // Recién creados
  const n = filtrarNuevos();
  const conContacto = n.filter((x) => telefonos(x.telefono).length || (valido(x.correo) && /@/.test(x.correo))).length;
  $("#nNuevos").textContent = fmt.format(n.length);
  $("#eNuevos").textContent = `${fmt.format(n.length)} consorcios y uniones temporales nuevos · ${fmt.format(conContacto)} con teléfono o correo · consultado a las ${hora}`;
  $("#lNuevos").innerHTML = n.length ? n.slice(0, verN).map((x) => `<li class="pcard">
      <div class="pcard__top"><span class="tag">${/^u/i.test(x.nombre.trim()) ? "Unión temporal" : "Consorcio"}</span><span class="fecha">Registrado el ${fecha(x.fecha_creacion)}</span></div>
      <p class="pcard__nombre">${esc(nombrePropio(x.nombre))}</p>
      <p class="pcard__sub">${esc([x.municipio, x.departamento].filter((v) => valido(v)).join(", "))}${valido(x.descripcion_categoria_principal) ? " · " + esc(oracion(x.descripcion_categoria_principal)) : ""}</p>
      ${htmlContacto(x, x.nombre, x.municipio)}
    </li>`).join("") : '<li class="empty">No hay consorcios ni uniones temporales nuevos con esos filtros.</li>';
  $("#masNuevos").hidden = n.length <= verN;
  $("#csvNuevos").disabled = !n.length;
  // Firmaron contrato
  const fr = filtrarFirmaron();
  $("#nFirmaron").textContent = fmt.format(fr.length);
  const valorTot = fr.reduce((s, x) => s + (x.valor < 1e12 ? x.valor : 0), 0);
  const conC = fr.filter((x) => x.contacto).length;
  $("#eFirmaron").textContent = `${fmt.format(fr.length)} contratos firmados por consorcios y uniones temporales · ${pesos(valorTot)} · ${fmt.format(conC)} con contacto encontrado · consultado a las ${hora}`;
  $("#lFirmaron").innerHTML = fr.length ? fr.slice(0, verF).map((x) => `<li class="pcard">
      <div class="pcard__top"><span class="tag">${esc(x.modalidad_de_contratacion || "Contrato")}</span><span class="fecha">Firmó el ${fecha(x.fecha_de_firma)}</span></div>
      <p class="pcard__nombre">${esc(nombrePropio(x.proveedor_adjudicado))}</p>
      <p class="pcard__obj">${esc(tituloProceso(x.objeto_del_contrato).slice(0, 220))}${String(x.objeto_del_contrato || "").length > 220 ? "…" : ""}</p>
      <dl class="pcard__datos">
        <div><dt>Entidad</dt><dd>${esc(nombrePropio(x.nombre_entidad))}</dd></div>
        <div><dt>Lugar</dt><dd>${esc([x.ciudad, x.departamento].filter((v) => valido(v)).join(", ") || "Sin dato")}</dd></div>
        <div><dt>Valor</dt><dd>${pesos(x.valor)}</dd></div>
        ${valido(x.documento_proveedor) ? `<div><dt>NIT</dt><dd>${esc(x.documento_proveedor)}</dd></div>` : ""}
        ${valido(x.nombre_representante_legal) ? `<div><dt>Representante legal</dt><dd>${esc(nombrePropio(x.nombre_representante_legal))}</dd></div>` : ""}
        ${x.fecha_de_inicio_del_contrato ? `<div><dt>Inicia</dt><dd>${fecha(x.fecha_de_inicio_del_contrato)}</dd></div>` : ""}
      </dl>
      ${htmlContacto(x.contacto, x.proveedor_adjudicado, x.ciudad)}${integrantesHTML(x.contacto)}
      ${x.url ? `<a class="btn btn--quiet btn--sm" href="${esc(x.url)}" target="_blank" rel="noopener">Ver el contrato en SECOP</a>` : ""}
    </li>`).join("") : '<li class="empty">No hay contratos firmados por consorcios o uniones temporales con esos filtros.</li>';
  $("#masFirmaron").hidden = fr.length <= verF;
  enriquecer(fr.slice(0, verF));
  $("#csvFirmaron").disabled = !fr.length;
}


/* ---------- contacto bajo demanda (solo para los prospectos visibles) ---------- */
const SUFIJOS = /\b(s\s?a\s?s|s\s?a|ltda|bic|e\s?s\s?p|y\s?cia|cia|limitada|sociedad por acciones simplificada)\b/g;
const nucleo = (s) => norm(s).replace(/[.,'"()]/g, " ").replace(SUFIJOS, " ").replace(/\s+/g, " ").trim();
const EMPRESA = /\b(s\.?\s?a\.?\s?s|s\.?a|ltda|sas|e\.?s\.?p|asociaci[oó]n|fundaci[oó]n|corporaci[oó]n|cooperativa|ingenier[ií]a|constructora|consultor[ií]a|bic)\b/i;
const tieneDatos = (r) => telefonos(r.telefono).length || (valido(r.correo) && /@/.test(r.correo) && !/no provisto/i.test(r.correo));
async function buscarRegistro(nombre, lugar) {
  const core = nucleo(nombre);
  if (core.length < 3) return null;
  const pref = core.split(" ").slice(0, 3).join(" ").toUpperCase().replace(/'/g, "''");
  try {
    const rs = await q("qmzu-gj57", { $select: "nombre,telefono,correo,municipio,fecha_creacion", $where: `upper(nombre) = '${pref}' OR upper(nombre) like '${pref} %' OR upper(nombre) like '${pref}.%' OR upper(nombre) like '${pref},%'`, $order: "fecha_creacion DESC", $limit: 25 });
    const exacto = norm(nombre).replace(/[^a-z0-9ñ]/g, "");
    const L = norm(lugar || "");
    const iguales = rs.filter((r) => nucleo(r.nombre) === core && tieneDatos(r))
      .sort((x, y) => (norm(y.nombre).replace(/[^a-z0-9ñ]/g, "") === exacto) - (norm(x.nombre).replace(/[^a-z0-9ñ]/g, "") === exacto)
        || (L && norm(y.municipio) && L.includes(norm(y.municipio))) - (L && norm(x.municipio) && L.includes(norm(x.municipio))));
    return iguales[0] || null;
  } catch { return null; }
}
let enriqueciendo = false;
async function enriquecer(lista) {
  if (enriqueciendo) return;
  const pendientes = lista.filter((c) => !c.buscado);
  if (!pendientes.length) return;
  enriqueciendo = true;
  await Promise.all(pendientes.map(async (c) => {
    c.buscado = true;
    const lugar = `${c.ciudad || ""} ${c.departamento || ""}`;
    let r = await contactoSECOP(c);
    if (!r) r = await buscarRegistro(c.proveedor_adjudicado, lugar);
    if (!r && EMPRESA.test(c.nombre_representante_legal || "")) {
      const rr = await buscarRegistro(c.nombre_representante_legal, lugar);
      if (rr) r = { ...rr, via: nombrePropio(rr.nombre) };
    }
    c.contacto = r;
  }));
  enriqueciendo = false;
  pintar();
}

/* ---------- CSV ---------- */
function descargar(nombre, cabecera, filas) {
  const c = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const txt = "﻿" + [cabecera.join(","), ...filas.map((f) => f.map(c).join(","))].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([txt], { type: "text/csv" }));
  a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const sufijo = () => `${($("#pDepto").value || "colombia").toLowerCase().replace(/\s+/g, "-")}-${$("#pDias").value}d`;
$("#csvNuevos").addEventListener("click", () => descargar(`consorcios-nuevos-${sufijo()}.csv`,
  ["nombre", "nit", "telefono", "correo", "municipio", "departamento", "fecha_registro", "actividad"],
  filtrarNuevos().map((x) => [x.nombre, x.nit, telefonos(x.telefono).join(" / "), valido(x.correo) ? x.correo : "", x.municipio, x.departamento, String(x.fecha_creacion || "").slice(0, 10), x.descripcion_categoria_principal])));
$("#csvFirmaron").addEventListener("click", () => descargar(`contratos-firmados-consorcios-${sufijo()}.csv`,
  ["contratista", "nit", "representante_legal", "telefono", "correo", "entidad", "ciudad", "departamento", "valor_cop", "fecha_firma", "fecha_inicio", "objeto", "enlace"],
  filtrarFirmaron().map((x) => [x.proveedor_adjudicado, valido(x.documento_proveedor) ? x.documento_proveedor : "", x.nombre_representante_legal, x.contacto ? telefonos(x.contacto.telefono).join(" / ") : "", x.contacto && valido(x.contacto.correo) ? x.contacto.correo : "", x.nombre_entidad, x.ciudad, x.departamento, Math.round(x.valor), String(x.fecha_de_firma || "").slice(0, 10), String(x.fecha_de_inicio_del_contrato || "").slice(0, 10), x.objeto_del_contrato, x.url])));

/* ---------- controles ---------- */
$("#masNuevos").addEventListener("click", () => { verN += PAGINA; pintar(); });
$("#masFirmaron").addEventListener("click", () => { verF += PAGINA; pintar(); });
$("#pDepto").addEventListener("change", () => { verN = verF = PAGINA; pintar(); });
let tb; $("#pBuscar").addEventListener("input", () => { clearTimeout(tb); tb = setTimeout(() => { verN = verF = PAGINA; pintar(); }, 200); });
$("#pDias").addEventListener("change", () => cargar().catch(fallo));
const tabs = [$("#t-firmaron"), $("#t-nuevos")];
function ver(tab, foco) {
  tabs.forEach((t) => { const on = t === tab; t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1; $("#" + t.getAttribute("aria-controls")).hidden = !on; });
  if (foco) tab.focus();
}
tabs.forEach((t, i) => {
  t.addEventListener("click", () => ver(t));
  t.addEventListener("keydown", (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); ver(tabs[(i + 1) % 2], true); } });
});
if (new URLSearchParams(location.search).get("v") === "nuevos") ver(tabs[1]);
function fallo(e) {
  $("#eNuevos").textContent = $("#eFirmaron").textContent = `No pudimos consultar SECOP II (${e.message}). Recarga en unos minutos.`;
  $("#lNuevos").innerHTML = $("#lFirmaron").innerHTML = "";
}
cargar().catch(fallo);
