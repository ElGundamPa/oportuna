/* Espacio ARL: contratistas nuevos priorizados para afiliación, seguimiento y guion de llamada. */
const $ = (s) => document.querySelector(s);
const fmt = new Intl.NumberFormat("es-CO");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const q = async (id, p) => { const r = await fetch(`https://www.datos.gov.co/resource/${id}.json?${new URLSearchParams(p)}`); if (!r.ok) throw new Error("SECOP respondió " + r.status); return r.json(); };
const PAGINA = 20;
const ESTADOS = ["Por contactar", "Contactado", "Interesado", "Afiliado", "Descartado"];
const KEY = "oportuna-arl-seguimiento-v1", KEYF = "oportuna-arl-firma-v1";
const GRUPO = "(es_grupo='Si' OR upper(proveedor_adjudicado) like 'CONSORCIO%' OR upper(proveedor_adjudicado) like 'UNION TEMPORAL%' OR upper(proveedor_adjudicado) like 'UNIÓN TEMPORAL%' OR upper(proveedor_adjudicado) like 'UT %' OR upper(proveedor_adjudicado) like 'U.T.%')";
const pesos = (n) => !n ? "Sin dato" : n >= 1e9 ? "$ " + (n / 1e9).toLocaleString("es-CO", { maximumFractionDigits: 1 }) + " mil M" : n >= 1e6 ? "$ " + (n / 1e6).toLocaleString("es-CO", { maximumFractionDigits: 1 }) + " M" : "$ " + fmt.format(n);
const fecha = (d) => d ? new Date(d).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" }) : "";
const valido = (v) => v && !/^(no definido|no provisto|n\/a|na|0+|\*+|-)$/i.test(String(v).trim());
const telefonos = (t) => String(t || "").split(/[\/,;y-]+/).map((x) => x.replace(/\D/g, "")).filter((x) => x.length >= 7 && !/^0+$/.test(x)).slice(0, 2);
const leer = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

const IC = {
  tel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
  mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v12H4zM4 7l8 6 8-6"/></svg>',
  lupa: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg>',
};

/* ---------- riesgo probable por tipo de actividad ---------- */
const R_ALTO = /(obra|construcci|pavimenta|placa huella|\bvia(s|l)?\b|puente|acueducto|alcantarill|edificaci|demolici|excavaci|redes? electric|electrifica|alumbrado|muro|canaliza|cubierta|\bestructura|urbanismo|espacio publico|parque|escenario deportivo|cancha|vivienda|movimiento de tierra|remodelaci|adecuaci|mejoramiento)/;
const R_MEDIO = /(vigilancia|seguridad privada|aseo|limpieza|cafeteria|transporte|conduc|mantenimiento|operaci|suministro e instalaci|instalaci|fumigaci|poda|jardiner|alimentaci|restaurante|logistic|eventos|recoleccion|residuos)/;
const R_BAJO = /(consultor|interventor|asesor|estudios|disen|capacitaci|auditor|software|plataforma|licencia|seguro|poliza|apoyo a la gestion|profesional)/;
function riesgo(obj) {
  const t = norm(obj);
  if (R_BAJO.test(t) && !/(obra|construcci)/.test(t) && /interventor|consultor|estudios|disen/.test(t)) return "bajo";
  if (/^(adquisici|adquirir|compra|suministro de|dotaci|arrendamiento)/.test(t) && !/(obra|construcci|pavimenta|instalaci)/.test(t)) return "bajo";
  if (R_ALTO.test(t)) return "alto";
  if (R_MEDIO.test(t)) return "medio";
  if (R_BAJO.test(t)) return "bajo";
  return "medio";
}
const RIESGO_TXT = { alto: "Riesgo alto (obra)", medio: "Riesgo medio (operación)", bajo: "Riesgo bajo (profesional)" };
function puntuar(x) {
  const r = { alto: 3, medio: 2, bajo: 1 }[x.riesgo];
  const v = x.valor >= 5e9 ? 3 : x.valor >= 1e9 ? 2.5 : x.valor >= 3e8 ? 2 : x.valor >= 1e8 ? 1.5 : 1;
  const f = (Date.now() - new Date(x.fecha_de_firma)) / 864e5;
  const u = f <= 3 ? 3 : f <= 7 ? 2 : f <= 15 ? 1 : 0.5;
  return r * 2 + v + u;
}
function porque(x) {
  const p = [];
  p.push(`<strong>${RIESGO_TXT[x.riesgo]}</strong>`);
  if (x.valor >= 1e9) p.push(`contrato grande (${pesos(x.valor)}), probablemente con mucho personal`);
  else if (x.valor) p.push(`contrato de ${pesos(x.valor)}`);
  if (x.fecha_de_inicio_del_contrato) {
    const d = Math.round((new Date(x.fecha_de_inicio_del_contrato) - new Date()) / 864e5);
    p.push(d > 0 ? `inicia en ${d} día${d === 1 ? "" : "s"}` : d >= -15 ? `inició hace ${-d} día${d === -1 ? "" : "s"}` : `inició el ${fecha(x.fecha_de_inicio_del_contrato)}`);
  }
  return p.join(" · ");
}

/* ---------- contacto (registro de proveedores de SECOP) ---------- */
const SUFIJOS = /\b(s\s?a\s?s|s\s?a|ltda|bic|e\s?s\s?p|y\s?cia|cia|limitada)\b/g;
const nucleo = (s) => norm(s).replace(/[.,'"()]/g, " ").replace(SUFIJOS, " ").replace(/\s+/g, " ").trim();
const EMPRESA = /\b(s\.?\s?a\.?\s?s|s\.?a|ltda|sas|e\.?s\.?p|asociaci[oó]n|fundaci[oó]n|corporaci[oó]n|cooperativa|ingenier[ií]a|constructora|consultor[ií]a|bic)\b/i;
const tieneDatos = (r) => telefonos(r.telefono).length || (valido(r.correo) && /@/.test(r.correo));
async function buscarRegistro(nombre, lugar) {
  const core = nucleo(nombre);
  if (core.length < 3) return null;
  const pref = core.split(" ").slice(0, 3).join(" ").toUpperCase().replace(/'/g, "''");
  try {
    const rs = await q("qmzu-gj57", { $select: "nombre,telefono,correo,municipio,fecha_creacion", $where: `upper(nombre) = '${pref}' OR upper(nombre) like '${pref} %' OR upper(nombre) like '${pref}.%' OR upper(nombre) like '${pref},%'`, $order: "fecha_creacion DESC", $limit: 25 });
    const ex = norm(nombre).replace(/[^a-z0-9ñ]/g, ""), L = norm(lugar);
    return rs.filter((r) => nucleo(r.nombre) === core && tieneDatos(r))
      .sort((a, b) => (norm(b.nombre).replace(/[^a-z0-9ñ]/g, "") === ex) - (norm(a.nombre).replace(/[^a-z0-9ñ]/g, "") === ex) || (L.includes(norm(b.municipio)) - L.includes(norm(a.municipio))))[0] || null;
  } catch { return null; }
}
let enriqueciendo = false;
async function enriquecer(lista) {
  const pend = lista.filter((c) => !c.buscado);
  if (enriqueciendo || !pend.length) return;
  enriqueciendo = true;
  await Promise.all(pend.map(async (c) => {
    c.buscado = true;
    const lugar = `${c.ciudad || ""} ${c.departamento || ""}`;
    let r = await contactoSECOP(c);
    if (!r) r = await buscarRegistro(c.proveedor_adjudicado, lugar);
    if (!r && EMPRESA.test(c.nombre_representante_legal || "")) { const rr = await buscarRegistro(c.nombre_representante_legal, lugar); if (rr) r = { ...rr, via: nombrePropio(rr.nombre) }; }
    c.contacto = r;
  }));
  enriqueciendo = false;
  pintar();
}

/* ---------- guion de llamada ---------- */
function guion(x) {
  const f = leer(KEYF, {});
  const yo = f.nombre || "[tu nombre]", emp = f.empresa || "[tu empresa]";
  const obj = tituloProceso(x.objeto_del_contrato).replace(/[.…]+$/, "");
  const corto = obj.length > 110 ? obj.slice(0, 110).replace(/\s+\S*$/, "") + "…" : obj;
  const ini = x.fecha_de_inicio_del_contrato ? `, que inicia el ${fecha(x.fecha_de_inicio_del_contrato)}` : "";
  return `Buenos días, ¿hablo con el área administrativa del ${nombrePropio(x.proveedor_adjudicado)}? Mi nombre es ${yo}, de ${emp}.

Vimos que firmaron con ${nombrePropio(x.nombre_entidad)} el contrato para ${corto.charAt(0).toLowerCase() + corto.slice(1)}${ini}.

Para ejecutarlo van a necesitar afiliar a su personal a riesgos laborales. Queremos acompañarlos con la afiliación, la clasificación del riesgo y la prevención durante la obra. ¿Con quién podemos coordinar una reunión corta esta semana?`;
}

/* ---------- antes de arrancar (antes.js) ---------- */
window.ANTES_CFG = { espacio: "arl", modo: "arl", soloGrupos: true, key: KEY, keyf: KEYF, lista: "#eLista", mas: "#eMas", riesgo, etiquetaRiesgo: (r) => RIESGO_TXT[r], estados: ["Por contactar", "Contactado", "Interesado", "Afiliado", "Descartado"], alCambiar: () => pintarKpis() };
let est = null, sufijoFuente = "";

/* ---------- datos y pintura ---------- */
let todos = [], ver = PAGINA;
const seguimiento = () => leer(KEY, {});
async function cargar() {
  const depto = $("#aDepto").value;
  await Promise.all([Equipo.traer("arl", KEY).catch(() => false), Equipo.cargarExcluidos()]);
  $("#aKpis").innerHTML = '<div class="skel-kpi"></div>'.repeat(4);
  est = null;
  Antes.cargar(depto).then((r) => { est = r; sufijoFuente = r.fuente === "lista" ? ` · ganadores y evaluación preparados a las ${new Date(r.creada).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" })}` : ""; if (sufijoFuente && !$("#aFuente").textContent.includes("preparados")) $("#aFuente").textContent += sufijoFuente; Antes.pintar($("#aRiesgo").value, $("#aEstado").value); $("#eCsv").disabled = false; pintarKpis(); }).catch(() => { $("#eLista").innerHTML = '<li class="empty">No pudimos consultar los procesos en evaluación. Recarga en unos minutos.</li>'; });
  cargarViene(depto).catch(() => ($("#aViene").innerHTML = ""));
  await cargarFirmados();
}
async function cargarFirmados() {
  const dias = Number($("#aDias").value);
  const desde = new Date(Date.now() - dias * 864e5).toISOString().slice(0, 10) + "T00:00:00";
  const depto = $("#aDepto").value;
  $("#aFuente").textContent = "Consultando SECOP II…";
  $("#aLista").innerHTML = '<li class="skel"></li><li class="skel"></li>';
  const rows = await q("jbjy-vk9h", {
    $select: "id_contrato,nombre_entidad,departamento,ciudad,proveedor_adjudicado,documento_proveedor,es_grupo,nombre_representante_legal,valor_del_contrato,fecha_de_firma,fecha_de_inicio_del_contrato,objeto_del_contrato,urlproceso",
    $where: `${GRUPO} AND fecha_de_firma >= '${desde}'${depto ? ` AND departamento='${depto}'` : ""}`, $order: "fecha_de_firma DESC", $limit: 3000,
  });
  const m = new Map();
  rows.forEach((x) => { const k = x.id_contrato || x.proveedor_adjudicado + x.fecha_de_firma; if (!m.has(k)) m.set(k, x); });
  todos = [...m.values()].filter((x) => !Equipo.excluido(x.proveedor_adjudicado, x.documento_proveedor)).map((x) => {
    const y = { ...x, id: x.id_contrato || norm(x.proveedor_adjudicado) + x.fecha_de_firma, valor: Number(x.valor_del_contrato) || 0, url: x.urlproceso?.url || "", contacto: null, buscado: false };
    y.riesgo = riesgo(x.objeto_del_contrato); y.score = puntuar(y);
    return y;
  }).sort((a, b) => b.score - a.score);
  ver = PAGINA;
  $("#aFuente").textContent = `Datos en vivo de SECOP II · procesos y contratos con consorcios y uniones temporales · consultado a las ${new Date().toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" })}` + sufijoFuente;
  pintar();
}
function pintarKpis() {
  const vals = Object.values(seguimiento());
  const af = vals.filter((x) => x.estado === "Afiliado").length, cont = vals.filter((x) => x.estado && x.estado !== "Por contactar").length;
  const e = est ? [String(est.adjudicados), "consorcios adjudicados en la última semana"] : ["…", "consultando"];
  const v = est ? [String(est.conOferentes), `en evaluación · ${est.oferentes} consorcios compitiendo`] : ["…", "consultando"];
  $("#aKpis").innerHTML = [
    ["Ganadores por arrancar", ...e],
    ["Procesos en evaluación", ...v],
    [`Firmaron (${$("#aDias").value} días)`, fmt.format(todos.length), "consorcios y uniones temporales"],
    ["Seguimiento del equipo", `${fmt.format(cont)} / ${fmt.format(af)}`, "contactados / afiliados"],
  ].map(([t, v, d]) => `<div><dt>${t}</dt><dd>${v}</dd><dd class="kpis__sub">${d}</dd></div>`).join("");
  $("#nAntes").textContent = est ? String(est.adjudicados + est.conOferentes) : "…";
  $("#nFirmados").textContent = fmt.format(todos.length);
}
function filtrados() {
  const s = seguimiento(), r = $("#aRiesgo").value, e = $("#aEstado").value;
  return todos.filter((x) => (!r || x.riesgo === r) && (!e || (s[x.id]?.estado || "Por contactar") === e));
}
function pintar() {
  const s = seguimiento(), l = filtrados();
  pintarKpis();
  $("#aCsv").disabled = !l.length;
  $("#aLista").innerHTML = l.length ? l.slice(0, ver).map((x, i) => {
    const seg = s[x.id] || { estado: "Por contactar", nota: "" };
    const c = x.contacto;
    const tels = c ? telefonos(c.telefono) : [];
    const movil = tels.find((t) => /^3\d{9}$/.test(t));
    const busca = `https://www.google.com/search?q=${encodeURIComponent(`"${x.proveedor_adjudicado}" ${x.ciudad || ""} teléfono`)}`;
    const contacto = [
      c?.via ? `<span class="sin">Contacto de ${esc(c.via)} (${c.viaRol || "representante"})</span>` : "",
      ...tels.map((t) => `<a href="tel:+57${t}">${IC.tel}${(t.length === 7 ? t.replace(/(\d{3})(\d{4})/, "$1 $2") : t.replace(/(\d{3})(\d{3})(\d+)/, "$1 $2 $3"))}</a>`),
      c && valido(c.correo) && /@/.test(c.correo) ? `<a href="mailto:${esc(c.correo.trim())}">${IC.mail}${esc(c.correo.trim().toLowerCase())}</a>` : "",
      !c ? '<span class="sin">Sin contacto en SECOP</span>' : "",
      `<a href="${busca}" target="_blank" rel="noopener">${IC.lupa}Buscar contacto</a>`,
    ].join("");
    const wa = movil ? `<a class="btn btn--primary btn--sm" href="https://wa.me/57${movil}?text=${encodeURIComponent(guion(x))}" target="_blank" rel="noopener">Enviar por WhatsApp</a>` : "";
    return `<li class="pcard" data-id="${esc(x.id)}">
      <div class="pcard__top"><span class="prio">#${i + 1}</span><span class="riesgo riesgo--${x.riesgo}">${RIESGO_TXT[x.riesgo]}</span><span class="estado-pill" data-e="${esc(seg.estado)}">${esc(seg.estado)}</span><span class="fecha">Firmó el ${fecha(x.fecha_de_firma)}</span></div>
      <p class="pcard__nombre">${esc(nombrePropio(x.proveedor_adjudicado))}</p>
      <p class="porque">${porque(x)}</p>
      <p class="pcard__obj">${esc(tituloProceso(x.objeto_del_contrato).slice(0, 200))}${String(x.objeto_del_contrato || "").length > 200 ? "…" : ""}</p>
      <dl class="pcard__datos">
        <div><dt>Entidad</dt><dd>${esc(nombrePropio(x.nombre_entidad))}</dd></div>
        <div><dt>Lugar</dt><dd>${esc([x.ciudad, x.departamento].filter(valido).join(", ") || "Sin dato")}</dd></div>
        ${valido(x.nombre_representante_legal) ? `<div><dt>Representante legal</dt><dd>${esc(nombrePropio(x.nombre_representante_legal))}</dd></div>` : ""}
        ${valido(x.documento_proveedor) ? `<div><dt>NIT</dt><dd>${esc(x.documento_proveedor)}</dd></div>` : ""}
      </dl>
      <div class="contacto">${contacto}</div>${integrantesHTML(c)}
      <div class="seg">
        <label class="field"><span>Estado</span><select data-k="estado">${ESTADOS.map((e) => `<option${e === seg.estado ? " selected" : ""}>${e}</option>`).join("")}</select></label>
        <label class="field"><span>Notas</span><textarea data-k="nota" rows="2" placeholder="Ej: hablar con la directora de obra el jueves">${esc(seg.nota || "")}</textarea></label>
      </div>
      <details class="g"><summary>Guion de llamada</summary>
        <p class="guion">${esc(guion(x))}</p>
        <div class="guion-acc"><button type="button" class="btn btn--secondary btn--sm" data-copiar>Copiar guion</button>${wa}${x.url ? `<a class="btn btn--quiet btn--sm" href="${esc(x.url)}" target="_blank" rel="noopener">Ver el contrato en SECOP</a>` : ""}</div>
      </details>
    </li>`;
  }).join("") : '<li class="empty">No hay prospectos con esos filtros.</li>';
  $("#aMas").hidden = l.length <= ver;
  enriquecer(l.slice(0, ver));
}

/* ---------- lo que viene: obras abiertas ---------- */
async function cargarViene(depto) {
  const ahora = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 19);
  const obra = ["CONSTRUCCI", "OBRA", "PAVIMENT", "PLACA HUELLA", "MEJORAMIENTO DE V", "ADECUACI", "PUENTE", "ACUEDUCTO", "ALCANTARILL"].map((p) => `upper(nombre_del_procedimiento) like '%${p}%'`).join(" OR ");
  const rs = await q("p6dx-8zbt", {
    $select: "id_del_proceso,entidad,ciudad_entidad,nombre_del_procedimiento,modalidad_de_contratacion,precio_base,fecha_de_recepcion_de,urlproceso",
    $where: `(${obra}) AND fecha_de_recepcion_de > '${ahora}' AND estado_del_procedimiento not in ('Cancelado','Suspendido','Borrador') AND modalidad_de_contratacion in ('Licitación pública Obra Publica','Licitación pública','Selección Abreviada de Menor Cuantía','Mínima cuantía','Concurso de méritos abierto')${depto ? ` AND departamento_entidad='${depto}'` : ""}`,
    $order: "precio_base DESC", $limit: 60,
  });
  const vistos = new Set(), l = [];
  for (const x of rs) { const k = claveProceso(x); if (vistos.has(k) || Number(x.precio_base) >= 1e12) continue; vistos.add(k); l.push(x); if (l.length === 6) break; }
  $("#aViene").innerHTML = l.length ? l.map((x) => `<li class="card">
      <div class="card__top"><span class="tag">${esc(x.modalidad_de_contratacion)}</span><span class="due">Cierra ${fecha(x.fecha_de_recepcion_de)}</span></div>
      <h3 class="card__title"><a href="${esc(x.urlproceso?.url || "")}" target="_blank" rel="noopener">${esc(tituloProceso(x.nombre_del_procedimiento))}</a></h3>
      <p class="card__ent">${esc(nombrePropio(x.entidad))}${valido(x.ciudad_entidad) ? " · " + esc(x.ciudad_entidad) : ""} · <strong>${pesos(Number(x.precio_base))}</strong></p>
    </li>`).join("") : '<li class="empty">No hay licitaciones de obra abiertas en esta zona hoy.</li>';
  $("#aVieneMas").href = `app.html?kw=${encodeURIComponent("obra, construccion, pavimentacion")}${depto ? "&depto=" + encodeURIComponent(depto) : ""}`;
}

/* ---------- eventos ---------- */
$("#aLista").addEventListener("change", (e) => {
  const li = e.target.closest("[data-id]"); if (!li) return;
  const s = seguimiento(), id = li.dataset.id;
  s[id] = { ...(s[id] || { estado: "Por contactar", nota: "" }), [e.target.dataset.k]: e.target.value, actualizado: new Date().toISOString() };
  guardar(KEY, s);
  Equipo.enviar("arl", id, s[id]);
  if (e.target.dataset.k === "estado") { li.querySelector(".estado-pill").textContent = e.target.value; li.querySelector(".estado-pill").dataset.e = e.target.value; }
});
let tn; $("#aLista").addEventListener("input", (e) => {
  if (e.target.dataset.k !== "nota") return;
  clearTimeout(tn); tn = setTimeout(() => e.target.dispatchEvent(new Event("change", { bubbles: true })), 400);
});
$("#aLista").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-copiar]"); if (!b) return;
  const t = b.closest("details").querySelector(".guion").textContent;
  try { await navigator.clipboard.writeText(t); b.textContent = "Copiado ✓"; } catch { b.textContent = "Selecciona y copia"; }
  setTimeout(() => (b.textContent = "Copiar guion"), 2000);
});
["#aRiesgo", "#aEstado"].forEach((s) => $(s).addEventListener("change", () => { ver = PAGINA; pintar(); Antes.reiniciar(); Antes.pintar($("#aRiesgo").value, $("#aEstado").value); }));
$("#eMas").addEventListener("click", () => { Antes.masUno(); Antes.pintar($("#aRiesgo").value, $("#aEstado").value); });
$("#eCsv").addEventListener("click", () => {
  const c = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["momento", "estado", "notas", "empresa", "gano", "valor_ofertado", "telefono", "correo", "entidad", "ciudad", "proceso", "valor_proceso", "enlace"];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + [head.join(","), ...Antes.csv($("#aRiesgo").value, $("#aEstado").value).map((f) => f.map(c).join(","))].join("\n")], { type: "text/csv" }));
  a.download = `arl-antes-de-arrancar-${($("#aDepto").value || "colombia").toLowerCase()}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
});
const tabs = [$("#t-antes"), $("#t-firmados")];
function verTab(t, foco) { tabs.forEach((x) => { const on = x === t; x.setAttribute("aria-selected", on); x.tabIndex = on ? 0 : -1; $("#" + x.getAttribute("aria-controls")).hidden = !on; }); if (foco) t.focus(); }
tabs.forEach((t, i) => { t.addEventListener("click", () => verTab(t)); t.addEventListener("keydown", (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); verTab(tabs[(i + 1) % 2], true); } }); });
if (new URLSearchParams(location.search).get("v") === "firmados") verTab(tabs[1]);
$("#aDepto").addEventListener("change", () => cargar().catch(fallo));
$("#aDias").addEventListener("change", () => cargarFirmados().catch(fallo));
$("#aMas").addEventListener("click", () => { ver += PAGINA; pintar(); });
$("#aConfig").addEventListener("click", (e) => { const p = $("#aFirma"); p.hidden = !p.hidden; e.currentTarget.setAttribute("aria-expanded", !p.hidden); });
const eq = Equipo.estado();
$("#fEquipo").value = eq.codigo || "";
if (eq.nombre) $("#fEquipoEstado").textContent = `Conectado al equipo «${eq.nombre}»: el seguimiento se comparte.`;
$("#fEquipo").addEventListener("change", async () => {
  const out = $("#fEquipoEstado");
  out.textContent = "Verificando el código…";
  const r = await Equipo.conectar($("#fEquipo").value).catch(() => ({ ok: false }));
  if (!r.ok) { out.textContent = "Ese código no existe. Revísalo con quien coordina el equipo."; return; }
  out.textContent = r.nombre ? `Conectado al equipo «${r.nombre}»: el seguimiento se comparte.` : "Sin equipo: el seguimiento se guarda solo en este dispositivo.";
  await Equipo.traer("arl", KEY).catch(() => false);
  pintar(); Antes.pintar($("#aRiesgo").value, $("#aEstado").value); pintarKpis();
});
const firma = leer(KEYF, {}); $("#fNombre").value = firma.nombre || ""; $("#fEmpresa").value = firma.empresa || "";
["#fNombre", "#fEmpresa"].forEach((s) => $(s).addEventListener("input", () => { guardar(KEYF, { nombre: $("#fNombre").value.trim(), empresa: $("#fEmpresa").value.trim() }); pintar(); Antes.pintar($("#aRiesgo").value, $("#aEstado").value); }));
$("#aCsv").addEventListener("click", () => {
  const s = seguimiento(), c = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["prioridad", "contratista", "riesgo_probable", "estado", "notas", "telefono", "correo", "entidad", "ciudad", "departamento", "valor_cop", "fecha_firma", "fecha_inicio", "representante_legal", "nit", "objeto", "enlace"];
  const filas = filtrados().map((x, i) => [i + 1, x.proveedor_adjudicado, RIESGO_TXT[x.riesgo], s[x.id]?.estado || "Por contactar", s[x.id]?.nota || "", x.contacto ? telefonos(x.contacto.telefono).join(" / ") : "", x.contacto && valido(x.contacto.correo) ? x.contacto.correo : "", x.nombre_entidad, x.ciudad, x.departamento, Math.round(x.valor), String(x.fecha_de_firma || "").slice(0, 10), String(x.fecha_de_inicio_del_contrato || "").slice(0, 10), x.nombre_representante_legal, valido(x.documento_proveedor) ? x.documento_proveedor : "", x.objeto_del_contrato, x.url]);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + [head.join(","), ...filas.map((f) => f.map(c).join(","))].join("\n")], { type: "text/csv" }));
  a.download = `prospectos-arl-${($("#aDepto").value || "colombia").toLowerCase()}-${$("#aDias").value}d.csv`;
  document.body.appendChild(a); a.click(); a.remove();
});
const qs = new URLSearchParams(location.search); if (qs.has("depto")) $("#aDepto").value = qs.get("depto");
function fallo(e) { $("#aFuente").textContent = `No pudimos consultar SECOP II (${e.message}). Recarga en unos minutos.`; $("#aLista").innerHTML = ""; $("#aKpis").innerHTML = ""; }
cargar().catch(fallo);
