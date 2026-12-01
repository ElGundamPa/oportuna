/* Landing: estadísticas en vivo, demo y precios. Datos: SECOP II (datos.gov.co). */
const API = "https://www.datos.gov.co/resource/p6dx-8zbt.json";
const MODS = ["Mínima cuantía", "Selección Abreviada de Menor Cuantía", "Seleccion Abreviada Menor Cuantia Sin Manifestacion Interes", "Selección abreviada subasta inversa", "Licitación pública", "Licitación pública Obra Publica", "Concurso de méritos abierto"];
const C = window.OPORTUNA;
const $ = (s) => document.querySelector(s);
const fmt = new Intl.NumberFormat("es-CO");
const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ahora = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 19); };
const q = async (p) => { const r = await fetch(`${API}?${new URLSearchParams(p)}`); if (!r.ok) throw new Error(r.status); return r.json(); };
function pesos(n) {
  if (n >= 1e12) return "$ " + (n / 1e12).toLocaleString("es-CO", { maximumFractionDigits: 1 }) + " billones";
  if (n >= 1e9) return "$ " + (n / 1e9).toLocaleString("es-CO", { maximumFractionDigits: 1 }) + " mil M";
  if (n >= 1e6) return "$ " + (n / 1e6).toLocaleString("es-CO", { maximumFractionDigits: 1 }) + " M";
  return "$ " + fmt.format(n);
}
const WHERE_ABIERTOS = () => `modalidad_de_contratacion in (${MODS.map((m) => `'${m}'`).join(",")}) AND fecha_de_recepcion_de > '${ahora()}' AND estado_del_procedimiento not in ('Cancelado','Suspendido','Borrador')`;

/* ---------- configuración: contacto y precios ---------- */
(function () {
  // Sin número de WhatsApp configurado, los botones de contacto se ocultan (nada de botones que no llevan a ningún lado)
  document.querySelectorAll("[data-wa]").forEach((a) => {
    const link = C.waLink(a.dataset.wa);
    if (link) { a.href = link; a.target = "_blank"; a.rel = "noopener"; } else a.hidden = true;
  });
  if (!C.waLink("")) $("#contactoAviso").textContent = "";
  $("#pruebaTxt").textContent = `Prueba el plan Pyme ${C.diasPrueba} días gratis, sin tarjeta. Cancela cuando quieras.`;
  const check = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  $("#planes").innerHTML = C.planes.map((p) => {
    const precio = p.precio === 0 ? "$ 0" : p.precio ? "$ " + fmt.format(p.precio) : "—";
    const wa = p.proximamente ? C.waLink("Hola, quiero que me avisen cuando salga el plan Pro de Oportuna.") : C.waLink(`Hola, quiero probar ${C.diasPrueba} días el plan ${p.nombre} de Oportuna.`);
    const cta = p.precio === 0
      ? `<a class="btn btn--secondary" href="app.html">Usar gratis</a>`
      : p.proximamente
        ? (wa ? `<a class="btn btn--secondary" href="${wa}">Avísame cuando salga</a>` : `<p class="plan__pronto">Disponible pronto</p>`)
        : (wa ? `<a class="btn btn--primary" href="${wa}">Probar ${C.diasPrueba} días gratis</a>` : `<a class="btn btn--primary" href="app.html">Empezar gratis</a>`);
    return `<article class="plan${p.destacado ? " plan--dest" : ""}">
      <div class="plan__name"><h3>${esc(p.nombre)}</h3>${p.destacado ? '<span class="tag tag--pyme">Recomendado</span>' : ""}</div>
      <p class="plan__price">${p.proximamente ? "Pronto" : precio} <small>${esc(p.proximamente ? "precio por definir" : p.sufijo || "al mes")}</small></p>
      <p class="muted">${esc(p.nota)}</p>
      <ul>${p.incluye.map((i) => `<li>${check}<span>${esc(i)}</span></li>`).join("")}</ul>
      ${cta}
    </article>`;
  }).join("");
  document.querySelectorAll('#planes a[href^="https://wa.me"]').forEach((a) => { a.target = "_blank"; a.rel = "noopener"; });
})();

/* ---------- estadísticas en vivo ---------- */
function pintarDato(solo, total, anio) {
  const pct = Math.round((solo / total) * 100);
  $("#sSolo").textContent = pct + " %";
  $("#dSolo").textContent = `el ${pct} %`;
  $("#dNum").textContent = pct + " %";
  $("#dSrc").textContent = `${fmt.format(solo)} de ${fmt.format(total)} procesos de mínima cuantía adjudicados en ${anio} tuvieron un solo oferente.`;
}
if (C.datoMinima) pintarDato(C.datoMinima.solo, C.datoMinima.total, C.datoMinima.anio);
(async function () {
  try {
    const anio = new Date().getFullYear();
    const W = `adjudicado='Si' AND modalidad_de_contratacion='Mínima cuantía' AND fecha_de_publicacion_del >= '${anio}-01-01T00:00:00'`;
    Promise.all([
      q({ $select: "count(*) as n", $where: W + " AND proveedores_unicos_con > 0" }),
      q({ $select: "count(*) as n", $where: W + " AND proveedores_unicos_con = 1" }),
    ]).then(([tot, solo]) => pintarDato(Number(solo[0].n), Number(tot[0].n), anio)).catch(() => {});
    const [ab] = await Promise.all([q({ $select: "count(*) as n, count(distinct nit_entidad) as v", $where: WHERE_ABIERTOS() })]);
    $("#sAbiertos").textContent = fmt.format(Number(ab[0].n));
    $("#sValor").textContent = fmt.format(Number(ab[0].v));
    $("#sFuente").textContent = `Datos en vivo de SECOP II (datos.gov.co), consultados a las ${new Date().toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" })}`;
  } catch {
    $("#sFuente").textContent = "No pudimos consultar SECOP II en este momento. Recarga la página en unos minutos.";
  }
})();

/* ---------- demo en vivo ---------- */
let abiertos = [];
async function cargarAbiertos() {
  try {
    const c = JSON.parse(localStorage.getItem("oportuna-cache-v1") || "null");
    if (c && Date.now() - c.t < 6 * 36e5) {
      const K = ["id_del_proceso", "entidad", "departamento_entidad", "ciudad_entidad", "nombre_del_procedimiento", "modalidad_de_contratacion", "valor", "fecha_de_recepcion_de", "url", "interesados", "duracion", "unidad_de_duracion", "nit_entidad"];
      const ahora = new Date();
      const l = c.d.map((r) => Object.fromEntries(K.map((k, i) => [k, r[i]]))).filter((x) => new Date(x.fecha_de_recepcion_de) > ahora)
        .map((x) => ({ ...x, _t: norm(x.nombre_del_procedimiento), _d: "" }));
      if (l.length) return l;
    }
  } catch {}
  const out = [];
  for (let off = 0; off < 30000; off += 5000) {
    const lote = await q({ $select: "id_del_proceso,entidad,nit_entidad,departamento_entidad,ciudad_entidad,nombre_del_procedimiento,descripci_n_del_procedimiento,modalidad_de_contratacion,precio_base,fecha_de_recepcion_de,urlproceso", $where: WHERE_ABIERTOS(), $limit: 5000, $offset: off, $order: "fecha_de_recepcion_de ASC" });
    out.push(...lote);
    if (lote.length < 5000) break;
  }
  const m = new Map();
  out.forEach((x) => m.has(claveProceso(x)) || m.set(claveProceso(x), { ...x, valor: Number(x.precio_base) || 0, url: x.urlproceso?.url || "", _t: norm(x.nombre_del_procedimiento), _d: norm(x.descripci_n_del_procedimiento) }));
  return [...m.values()];
}
async function intel(x) {
  const desde = new Date(Date.now() - 730 * 864e5).toISOString().slice(0, 10);
  const filas = await q({ $select: "proveedores_unicos_con", $where: `nit_entidad='${String(x.nit_entidad).replace(/'/g, "")}' AND modalidad_de_contratacion='${x.modalidad_de_contratacion}' AND adjudicado='Si' AND fecha_de_publicacion_del > '${desde}T00:00:00'`, $limit: 500 });
  const of = filas.map((f) => Number(f.proveedores_unicos_con)).filter((v) => v > 0);
  if (of.length < 5) return { cls: "v--gris", txt: "Entidad con poco historial" };
  const p = of.filter((v) => v === 1).length / of.length;
  return p >= 0.4 ? { cls: "v--verde", txt: `Poca competencia: ${Math.round(p * 100)} % con un solo oferente` } : { cls: "v--ambar", txt: `Competida: ${Math.round(p * 100)} % con un solo oferente` };
}
function cierreTxt(f) {
  const h = (new Date(f) - new Date()) / 36e5;
  if (h < 24) return "Cierra hoy";
  const d = Math.ceil(h / 24); return `Cierra en ${d} día${d > 1 ? "s" : ""}`;
}
async function buscar(e) {
  e?.preventDefault();
  const kws = norm($("#dKw").value).split(",").map((s) => s.trim()).filter(Boolean);
  const depto = $("#dDepto").value;
  if (!abiertos.length) { $("#dEstado").textContent = "Cargando procesos de SECOP II… tu búsqueda sale en un momento."; pendiente = $("#dDepto").value; return; }
  if (!kws.length) { $("#dEstado").textContent = "Escribe al menos una palabra, por ejemplo «aseo» o «papelería»."; $("#dKw").focus(); return; }
  const res = abiertos
    .filter((x) => !depto || x.departamento_entidad === depto)
    .map((x) => ({ x, s: kws.reduce((a, k) => a + (x._t.includes(k) ? 3 : 0) + (x._d.includes(k) ? 1 : 0), 0) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || new Date(a.x.fecha_de_recepcion_de) - new Date(b.x.fecha_de_recepcion_de));
  const total = res.reduce((a, r) => a + r.x.valor, 0);
  $("#dEstado").innerHTML = res.length
    ? `Hoy hay <strong>${fmt.format(res.length)} procesos abiertos</strong> para «${esc($("#dKw").value)}»${depto ? " en " + esc(depto) : ""}, por <strong>${pesos(total)}</strong>. Estos son los primeros:`
    : "No hay procesos abiertos con esas palabras hoy. Prueba con sinónimos o quita el departamento.";
  const top = res.slice(0, 4).map((r) => r.x);
  $("#dLista").innerHTML = top.map((x, i) => `<li class="card">
      <div class="card__top"><span class="tag">${esc(x.modalidad_de_contratacion)}</span>${x.modalidad_de_contratacion === "Mínima cuantía" ? '<span class="tag tag--pyme">Ideal para pymes</span>' : ""}<span class="due">${cierreTxt(x.fecha_de_recepcion_de)}</span></div>
      <h3 class="card__title"><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(tituloProceso(x.nombre_del_procedimiento))}</a></h3>
      <p class="card__ent">${esc(nombrePropio(x.entidad))} · ${esc(x.departamento_entidad)} · <strong>${pesos(x.valor)}</strong></p>
      <p class="mini-v v" id="mv${i}">Analizando competencia…</p>
    </li>`).join("");
  const p = new URLSearchParams({ kw: $("#dKw").value }); if (depto) p.set("depto", depto);
  $("#dAbrir").href = "app.html?" + p;
  $("#dMas").hidden = !res.length;
  top.forEach(async (x, i) => {
    const el = document.getElementById("mv" + i);
    try { const v = await intel(x); el.className = "mini-v v " + v.cls; el.textContent = v.txt; } catch { el.textContent = ""; }
  });
}
$("#demoForm").addEventListener("submit", buscar);
let pendiente = null;
document.querySelectorAll(".chips button").forEach((b) => b.addEventListener("click", () => {
  $("#dKw").value = b.dataset.q;
  if (!abiertos.length) { pendiente = b.dataset.d || ""; $("#dEstado").textContent = "Cargando procesos de SECOP II… tu búsqueda sale en un momento."; return; }
  $("#dDepto").value = b.dataset.d || "";
  buscar();
}));
// La lista completa (~2 MB) solo se descarga cuando el visitante se acerca a la demo o la usa
let demoIniciada = false;
function iniciarDemo() {
  if (demoIniciada) return;
  demoIniciada = true;
  $("#dEstado").textContent = "Cargando procesos abiertos de SECOP II…";
  cargarDemo();
}
const obs = "IntersectionObserver" in window ? new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { iniciarDemo(); obs.disconnect(); } }, { rootMargin: "800px" }) : null;
if (obs) obs.observe($("#demo")); else iniciarDemo();
["focus", "pointerdown"].forEach((ev) => $("#demoForm").addEventListener(ev, iniciarDemo, { once: true, capture: true }));
document.querySelectorAll(".chips button").forEach((b) => b.addEventListener("pointerdown", iniciarDemo, { once: true }));
async function cargarDemo() {
  try {
    abiertos = await cargarAbiertos();
    [...new Set(abiertos.map((x) => x.departamento_entidad).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es")).forEach((d) => {
      const o = document.createElement("option"); o.value = o.textContent = d; $("#dDepto").appendChild(o);
    });
    $("#dEstado").textContent = `Listo: ${fmt.format(abiertos.length)} procesos abiertos cargados. Escribe tu sector y presiona Buscar.`;
    if (pendiente !== null) { $("#dDepto").value = pendiente; pendiente = null; buscar(); }
    else if ($("#dKw").value.trim()) buscar();
  } catch {
    $("#dEstado").textContent = "No pudimos cargar SECOP II en este momento. Puedes intentar en el radar.";
  }
}

/* Menú de celular: se cierra al elegir una opción o tocar fuera */
(function () {
  const m = document.querySelector(".menu-movil");
  if (!m) return;
  m.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => (m.open = false)));
  document.addEventListener("click", (e) => { if (m.open && !m.contains(e.target)) m.open = false; });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && m.open) { m.open = false; m.querySelector("summary").focus(); } });
})();
