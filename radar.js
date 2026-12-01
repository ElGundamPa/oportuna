/* Oportuna: radar de licitaciones abiertas de SECOP II.
   Descarga los procesos competitivos que aún reciben ofertas (datos abiertos, sin clave)
   y los filtra en el navegador. El perfil se guarda en localStorage. */

const API = "https://www.datos.gov.co/resource/p6dx-8zbt.json";
const MODALIDADES = [
  "Mínima cuantía",
  "Selección Abreviada de Menor Cuantía",
  "Seleccion Abreviada Menor Cuantia Sin Manifestacion Interes",
  "Selección abreviada subasta inversa",
  "Licitación pública",
  "Licitación pública Obra Publica",
  "Concurso de méritos abierto",
];
const CAMPOS = [
  "id_del_proceso", "entidad", "departamento_entidad", "ciudad_entidad", "nombre_del_procedimiento",
  "descripci_n_del_procedimiento", "modalidad_de_contratacion", "precio_base", "fecha_de_recepcion_de",
  "urlproceso", "proveedores_que_manifestaron", "duracion", "unidad_de_duracion",
  "nit_entidad", "codigo_principal_de_categoria",
];
const KEY = "oportuna-perfil-v1";
const PAGINA = 30;

const $ = (s) => document.querySelector(s);
const form = $("#filtros");
let todos = [];
let mostrados = PAGINA;

/* ---------- utilidades ---------- */
const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const lista = (s) => norm(s).split(",").map((x) => x.trim()).filter(Boolean);
const digitos = (s) => Number(String(s || "").replace(/\D/g, "")) || 0;
const fmt = new Intl.NumberFormat("es-CO");
function pesosCortos(n) {
  if (!n) return "Sin dato";
  if (n >= 1e12) return "$ " + (n / 1e12).toLocaleString("es-CO", { maximumFractionDigits: 1 }) + " billones";
  if (n >= 1e9) return "$ " + (n / 1e9).toLocaleString("es-CO", { maximumFractionDigits: 1 }) + " mil M";
  if (n >= 1e6) return "$ " + (n / 1e6).toLocaleString("es-CO", { maximumFractionDigits: 1 }) + " M";
  return "$ " + fmt.format(n);
}
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function resaltar(texto, kws) {
  let html = esc(texto);
  if (!kws.length) return html;
  // Resalta sobre el texto original buscando coincidencias sin tildes
  const base = norm(texto);
  const marcas = [];
  kws.forEach((k) => { let i = base.indexOf(k); while (i !== -1) { marcas.push([i, i + k.length]); i = base.indexOf(k, i + k.length); } });
  if (!marcas.length) return html;
  marcas.sort((a, b) => a[0] - b[0]);
  let out = "", last = 0;
  for (const [a, b] of marcas) { if (a < last) continue; out += esc(texto.slice(last, a)) + "<mark>" + esc(texto.slice(a, b)) + "</mark>"; last = b; }
  return out + esc(texto.slice(last));
}
function ahoraLocal() {
  const d = new Date();
  return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 19);
}
function cierre(fecha) {
  const ms = new Date(fecha) - new Date();
  const h = ms / 36e5;
  const d = new Date(fecha);
  const hora = d.toLocaleString("es-CO", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  if (h < 24) return { txt: `Cierra hoy · ${d.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" })}`, cls: "due--urgente" };
  const dias = Math.ceil(h / 24);
  return { txt: `Cierra en ${dias} día${dias > 1 ? "s" : ""} · ${hora}`, cls: dias <= 3 ? "due--pronto" : "" };
}

/* ---------- carga de datos ---------- */
async function cargar() {
  const where = [
    `modalidad_de_contratacion in (${MODALIDADES.map((m) => `'${m}'`).join(",")})`,
    `fecha_de_recepcion_de > '${ahoraLocal()}'`,
    `estado_del_procedimiento not in ('Cancelado','Suspendido','Borrador')`,
  ].join(" AND ");
  const out = [];
  for (let offset = 0; offset < 30000; offset += 5000) {
    const p = new URLSearchParams({ $select: CAMPOS.join(","), $where: where, $order: "fecha_de_recepcion_de ASC", $limit: 5000, $offset: offset });
    const r = await fetch(`${API}?${p}`);
    if (!r.ok) throw new Error("SECOP respondió " + r.status);
    const lote = await r.json();
    out.push(...lote);
    if (lote.length < 5000) break;
  }
  // Un proceso puede venir repetido por lotes; nos quedamos con uno por ID
  const vistos = new Map();
  for (const x of out) { const k = claveProceso(x); if (!vistos.has(k)) vistos.set(k, x); }
  return [...vistos.values()].map((x) => ({
    ...x,
    valor: Number(x.precio_base) || 0,
    interesados: Number(x.proveedores_que_manifestaron) || 0,
    url: x.urlproceso?.url || "",
    _t: norm(x.nombre_del_procedimiento),
    _d: norm(x.descripci_n_del_procedimiento),
    _e: norm(x.entidad),
  }));
}

/* ---------- filtros ---------- */
function leerFiltros() {
  const fd = new FormData(form);
  return {
    kw: fd.get("kw") || "", no: fd.get("no") || "", depto: fd.get("depto") || "",
    mods: fd.getAll("mod"), min: fd.get("min") || "", max: fd.get("max") || "", orden: fd.get("orden") || "relevancia",
  };
}
function aplicar(f) {
  const kws = lista(f.kw), nos = lista(f.no);
  const min = digitos(f.min), max = digitos(f.max) || Infinity;
  const res = [];
  for (const x of todos) {
    if (f.depto && x.departamento_entidad !== f.depto) continue;
    if (f.mods.length && !f.mods.includes(x.modalidad_de_contratacion)) continue;
    if (x.valor < min || x.valor > max) continue;
    if (nos.some((n) => x._t.includes(n) || x._d.includes(n))) continue;
    let score = 0;
    if (kws.length) {
      for (const k of kws) { if (x._t.includes(k)) score += 3; if (x._d.includes(k)) score += 1; if (x._e.includes(k)) score += 0.5; }
      if (!score) continue;
    }
    res.push({ x, score });
  }
  const by = {
    relevancia: (a, b) => b.score - a.score || new Date(a.x.fecha_de_recepcion_de) - new Date(b.x.fecha_de_recepcion_de),
    cierre: (a, b) => new Date(a.x.fecha_de_recepcion_de) - new Date(b.x.fecha_de_recepcion_de),
    valor: (a, b) => b.x.valor - a.x.valor,
    competencia: (a, b) => a.x.interesados - b.x.interesados || b.score - a.score,
  };
  res.sort(by[f.orden] || by.relevancia);
  return { res, kws };
}

/* ---------- inteligencia histórica: ¿vale la pena presentarse? ---------- */
const STOP = new Set("para,con,del,los,las,que,por,una,uno,sus,entre,como,segun,servicio,servicios,prestacion,prestar,adquisicion,adquirir,suministro,contratar,contratacion,municipio,entidad,necesidades,requeridos,requeridas,objeto,demas,todo,todos,marco,vigencia,mantenimiento,preventivo,correctivo,sede,sedes,integral,diferentes,mediante,apoyo,gestion,departamento,institucion,elementos,bienes".split(","));
const tokens = (s) => new Set(norm(s).split(/[^a-z0-9ñ]+/).filter((w) => w.length > 3 && !STOP.has(w)));
const mediana = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const cacheIntel = new Map();

async function historial(x) {
  const clave = x.nit_entidad + "|" + x.modalidad_de_contratacion;
  if (cacheIntel.has(clave)) return cacheIntel.get(clave);
  const desde = new Date(Date.now() - 730 * 864e5).toISOString().slice(0, 10);
  const p = new URLSearchParams({
    $select: "nombre_del_procedimiento,precio_base,valor_total_adjudicacion,proveedores_unicos_con,nombre_del_proveedor,nit_del_proveedor_adjudicado,fecha_adjudicacion,codigo_principal_de_categoria",
    $where: `nit_entidad='${String(x.nit_entidad).replace(/'/g, "")}' AND modalidad_de_contratacion='${x.modalidad_de_contratacion}' AND adjudicado='Si' AND fecha_de_publicacion_del > '${desde}T00:00:00'`,
    $order: "fecha_adjudicacion DESC",
    $limit: 500,
  });
  const r = await fetch(`${API}?${p}`);
  if (!r.ok) throw new Error("SECOP respondió " + r.status);
  const filas = await r.json();
  cacheIntel.set(clave, filas);
  return filas;
}

function analizar(x, filas) {
  const n = filas.length;
  const ofer = filas.map((f) => Number(f.proveedores_unicos_con)).filter((v) => v > 0);
  const solos = ofer.filter((v) => v === 1).length;
  const ratios = filas
    .map((f) => Number(f.valor_total_adjudicacion) / Number(f.precio_base))
    .filter((v) => isFinite(v) && v >= 0.2 && v <= 1.1);
  // Ganadores frecuentes
  const gan = new Map();
  for (const f of filas) {
    const k = f.nit_del_proveedor_adjudicado || f.nombre_del_proveedor;
    if (!k || /no definido/i.test(k)) continue;
    const g = gan.get(k) || { nombre: f.nombre_del_proveedor, n: 0 };
    g.n++; gan.set(k, g);
  }
  const top = [...gan.values()].sort((a, b) => b.n - a.n).slice(0, 3);
  // Contratos parecidos al actual (por palabras en común)
  const tk = tokens(x.nombre_del_procedimiento);
  const parecidos = filas
    .map((f) => ({ f, s: [...tokens(f.nombre_del_procedimiento)].filter((w) => tk.has(w)).length }))
    .filter((o) => o.s >= 2)
    .sort((a, b) => b.s - a.s)
    .slice(0, 3)
    .map((o) => o.f);
  return {
    n,
    pctSolo: ofer.length ? solos / ofer.length : null,
    medOfer: mediana(ofer),
    medRatio: mediana(ratios),
    top,
    concentracion: n && top[0] ? top[0].n / n : 0,
    parecidos,
  };
}

function veredicto(a) {
  if (a.n < 5) return { cls: "v--gris", titulo: "Pocos datos", txt: a.n === 0 ? "Esta entidad no tiene adjudicaciones de este tipo en los últimos 2 años. Decide con el pliego." : `Esta entidad solo tiene ${a.n} ${a.n === 1 ? "adjudicación" : "adjudicaciones"} de este tipo en 2 años. Decide con el pliego.` };
  if (a.concentracion >= 0.5 && a.top[0]?.n >= 4)
    return { cls: "v--rojo", titulo: "Cuidado", txt: `Un mismo proveedor ganó ${a.top[0].n} de ${a.n} procesos. Revisa si los requisitos favorecen a alguien antes de invertir tiempo.` };
  if ((a.pctSolo ?? 0) >= 0.4 || (a.medOfer ?? 9) <= 2)
    return { cls: "v--verde", titulo: "Buena oportunidad", txt: "Poca competencia: aquí muchas veces gana quien simplemente se presenta." };
  return { cls: "v--ambar", titulo: "Competida", txt: "Suele haber varios oferentes. Preséntate si tu precio es competitivo." };
}

function htmlIntel(x, a) {
  const v = veredicto(a);
  const pct = (n) => (n == null ? "—" : Math.round(n * 100) + " %");
  const ofertaSug = a.medRatio && x.valor ? pesosCortos(Math.round(x.valor * a.medRatio)) : null;
  return `
    <div class="v ${v.cls}"><strong>${v.titulo}</strong><span>${esc(v.txt)}</span></div>
    <dl class="intel__grid">
      <div><dt>Procesos adjudicados (2 años)</dt><dd>${a.n}</dd></div>
      <div><dt>Con un solo oferente</dt><dd>${pct(a.pctSolo)}</dd></div>
      <div><dt>Oferentes típicos</dt><dd>${a.medOfer ?? "—"}</dd></div>
      <div><dt>Se adjudica al</dt><dd>${a.medRatio ? pct(a.medRatio) + " del presupuesto" : "—"}</dd></div>
    </dl>
    ${ofertaSug ? `<p class="intel__tip">Aquí los contratos suelen adjudicarse al ${pct(a.medRatio)} del presupuesto. En este proceso eso sería unos <strong>${ofertaSug}</strong>. Es una referencia, no una garantía de ganar.</p>` : ""}
    ${a.top.length ? `<p class="intel__h">Quién gana aquí</p><ol class="intel__list">${a.top.map((g) => `<li>${esc(nombrePropio(g.nombre || "Sin nombre"))} <span>${g.n} ${g.n === 1 ? "vez" : "veces"}</span></li>`).join("")}</ol>` : ""}
    ${a.parecidos.length ? `<p class="intel__h">Contratos parecidos que ya adjudicó</p><ul class="intel__list">${a.parecidos.map((f) => `<li>${esc(oracion(f.nombre_del_procedimiento).slice(0, 110))}… <span>${pesosCortos(Number(f.valor_total_adjudicacion))} · ${esc(nombrePropio(f.nombre_del_proveedor || ""))}</span></li>`).join("")}</ul>` : ""}
    <p class="intel__src">Calculado con adjudicaciones de SECOP II de esta entidad, en esta modalidad, de los últimos 24 meses.</p>`;
}

async function toggleIntel(btn, panel, x) {
  const abrir = btn.getAttribute("aria-expanded") !== "true";
  btn.setAttribute("aria-expanded", abrir);
  panel.hidden = !abrir;
  if (!abrir || panel.dataset.ok) return;
  panel.innerHTML = '<p class="intel__load">Analizando el historial de la entidad…</p>';
  try {
    panel.innerHTML = htmlIntel(x, analizar(x, await historial(x)));
    panel.dataset.ok = "1";
  } catch (e) {
    panel.innerHTML = `<p class="err">No se pudo consultar el historial (${esc(e.message)}). Intenta de nuevo.</p>`;
  }
}

/* ---------- pintar ---------- */
function pintar() {
  const f = leerFiltros();
  const { res, kws } = aplicar(f);
  ultimo = { res, f };
  $("#abrirReporte").disabled = !res.length || !lista(f.kw).length;
  $("#abrirReporte").title = lista(f.kw).length ? "" : "Escribe qué vende tu cliente para armar su reporte";
  const ol = $("#lista");
  ol.innerHTML = "";
  const total = res.reduce((s, r) => s + (r.x.valor < 1e12 ? r.x.valor : 0), 0);
  $("#conteo").innerHTML = res.length
    ? `<strong>${fmt.format(res.length)}</strong> procesos abiertos · ${pesosCortos(total)} en juego`
    : "";
  if (!res.length) {
    ol.innerHTML = `<li class="empty">No hay procesos abiertos con esos filtros. Prueba con otras palabras (por ejemplo, sinónimos) o quita el departamento.</li>`;
    $("#mas").hidden = true;
    return;
  }
  const tpl = $("#tpl");
  for (const { x } of res.slice(0, mostrados)) {
    const li = tpl.content.firstElementChild.cloneNode(true);
    const g = (k) => li.querySelector(`[data-f="${k}"]`);
    g("modalidad").textContent = x.modalidad_de_contratacion.replace("Seleccion Abreviada Menor Cuantia Sin Manifestacion Interes", "Menor cuantía");
    g("pyme").hidden = x.modalidad_de_contratacion !== "Mínima cuantía";
    const c = cierre(x.fecha_de_recepcion_de);
    g("cierre").textContent = c.txt;
    if (c.cls) g("cierre").classList.add(c.cls);
    g("link").innerHTML = resaltar(tituloProceso(x.nombre_del_procedimiento), kws);
    g("link").href = x.url;
    const lugar = [x.ciudad_entidad, x.departamento_entidad].filter((s) => s && !/^no definido$/i.test(s)).map(esc).join(", ");
    g("entidad").innerHTML = `${resaltar(nombrePropio(x.entidad), kws)}${lugar ? " · " + lugar : ""}`;
    g("valor").textContent = pesosCortos(x.valor);
    g("interesados").textContent = x.interesados ? `${x.interesados} empresa${x.interesados > 1 ? "s" : ""}` : "Nadie aún";
    g("duracion").textContent = duracionTxt(x.duracion, x.unidad_de_duracion);
    g("ver").href = x.url;
    g("ver").setAttribute("aria-label", `Ver en SECOP: ${x.nombre_del_procedimiento}`);
    const msg = `Mira esta licitación: ${x.nombre_del_procedimiento}\n${x.entidad} · ${pesosCortos(x.valor)}\n${c.txt}\n${x.url}`;
    g("wa").href = `https://wa.me/?text=${encodeURIComponent(msg)}`;
    marcarBoton(g("guardar"), !!leerTablero()[x.id_del_proceso]);
    g("guardar").addEventListener("click", (e) => alternarGuardado(x, e.currentTarget));
    g("ics").addEventListener("click", () => descargarICS(x));
    const panel = g("intel");
    panel.id = "intel-" + x.id_del_proceso.replace(/\W/g, "");
    g("analizar").setAttribute("aria-controls", panel.id);
    g("analizar").addEventListener("click", (e) => toggleIntel(e.currentTarget, panel, x));
    ol.appendChild(li);
  }
  $("#mas").hidden = res.length <= mostrados;
}

/* ---------- reporte para prospectos ---------- */
let ultimo = { res: [], f: {} };
const dlg = $("#reporte");
const REM = "oportuna-remitente";
const RANGO = { "v--verde": 0, "v--ambar": 1, "v--gris": 2, "v--rojo": 3 };
const EMOJI = { "v--verde": "🟢", "v--ambar": "🟡", "v--gris": "⚪", "v--rojo": "🔴" };
const fechaCorta = (s) => new Date(s).toLocaleString("es-CO", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const corto = (s, n = 90) => { const t = oracion(s); return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t; };

$("#abrirReporte").addEventListener("click", () => {
  $("#repRemitente").value = localStorage.getItem(REM) || "";
  $("#repSalida").hidden = true;
  $("#repEstado").textContent = "";
  dlg.showModal();
  ($("#repRemitente").value ? $("#repEmpresa") : $("#repRemitente")).focus();
});
$("#cerrarReporte").addEventListener("click", () => dlg.close());
dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

$("#generarReporte").addEventListener("click", async (e) => {
  const btn = e.currentTarget;
  const remitente = $("#repRemitente").value.trim();
  const empresa = $("#repEmpresa").value.trim();
  if (remitente) localStorage.setItem(REM, remitente);
  // Preferir coincidencias en el título y quitar duplicados (mismo proceso en dos fases de SECOP)
  const hayKw = lista(ultimo.f.kw || "").length > 0;
  const base = hayKw && ultimo.res.some((r) => r.score >= 3) ? ultimo.res.filter((r) => r.score >= 3) : ultimo.res;
  const vistos = new Set();
  const candidatos = [];
  for (const { x } of base) {
    const clave = norm(x.entidad) + "|" + norm(x.nombre_del_procedimiento).replace(/\(.*?\)\s*$/, "").slice(0, 70);
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    candidatos.push(x);
    if (candidatos.length === 15) break;
  }
  btn.disabled = true;
  const items = [];
  for (let i = 0; i < candidatos.length; i++) {
    $("#repEstado").textContent = `Analizando historial ${i + 1} de ${candidatos.length}…`;
    const x = candidatos[i];
    try { const a = analizar(x, await historial(x)); items.push({ x, a, v: veredicto(a) }); }
    catch { items.push({ x, a: null, v: { cls: "v--gris", titulo: "Sin historial", txt: "" } }); }
  }
  btn.disabled = false;
  const elegidos = items
    .filter((it) => it.v.cls !== "v--rojo")
    .sort((p, q) => RANGO[p.v.cls] - RANGO[q.v.cls] || new Date(p.x.fecha_de_recepcion_de) - new Date(q.x.fecha_de_recepcion_de))
    .slice(0, 5);
  if (!elegidos.length) { $("#repEstado").textContent = "No encontramos oportunidades recomendables con estos filtros. Prueba con otras palabras."; return; }

  const f = ultimo.f;
  const sector = f.kw ? f.kw.split(",").map((s) => s.trim()).filter(Boolean).join(", ") : "lo que ustedes venden";
  const zona = f.depto || "todo el país";
  const total = ultimo.res.reduce((s, r) => s + (r.x.valor < 1e12 ? r.x.valor : 0), 0);
  const pct = (n) => Math.round(n * 100) + " %";
  const razon = (it) => {
    if (!it.a || it.a.n < 5) return "Entidad con poco historial: pocas empresas la tienen en el radar.";
    if (it.a.pctSolo != null && it.a.pctSolo >= 0.4) return `En esta entidad, el ${pct(it.a.pctSolo)} de las veces se presentó una sola empresa.`;
    return `Suelen presentarse ${it.a.medOfer ?? "varias"} empresas; adjudica cerca del ${it.a.medRatio ? pct(it.a.medRatio) : "—"} del presupuesto.`;
  };
  const lineas = [
    `Hola${empresa ? ", equipo de " + empresa : ""} 👋${remitente ? " Soy " + remitente + "." : ""}`,
    ``,
    `Revisé SECOP II para ${sector} en ${zona}: hoy hay ${fmt.format(ultimo.res.length)} procesos abiertos que encajan (${pesosCortos(total)} en total).`,
    ``,
    `Estos son los que más vale la pena mirar:`,
    ...elegidos.flatMap((it, i) => [
      ``,
      `${i + 1}. ${corto(it.x.nombre_del_procedimiento)}`,
      `   ${nombrePropio(it.x.entidad)} · ${pesosCortos(it.x.valor)} · cierra ${fechaCorta(it.x.fecha_de_recepcion_de)}`,
      `   ${EMOJI[it.v.cls]} ${razon(it)}`,
      `   ${it.x.url}`,
    ]),
    ``,
    `¿Te gustaría recibir esta lista cada mañana por WhatsApp? Las primeras 2 semanas son gratis.`,
  ];
  const msg = lineas.join("\n");
  $("#repMensaje").value = msg;
  $("#waReporte").href = `https://wa.me/?text=${encodeURIComponent(msg)}`;
  $("#repDoc").innerHTML = `
    <h3>Oportunidades en SECOP II${empresa ? " para " + esc(empresa) : ""}</h3>
    <p class="muted">${esc(sector)} · ${esc(zona)} · ${fmt.format(ultimo.res.length)} procesos abiertos · generado el ${new Date().toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" })}</p>
    ${elegidos.map((it, i) => `<div class="rep__item">
      <strong>${i + 1}. ${esc(corto(it.x.nombre_del_procedimiento, 140))}</strong>
      <span>${esc(nombrePropio(it.x.entidad))} · ${pesosCortos(it.x.valor)} · cierra ${esc(fechaCorta(it.x.fecha_de_recepcion_de))}</span>
      <span>${EMOJI[it.v.cls]} ${esc(it.v.titulo)}: ${esc(razon(it))}</span>
      <a href="${esc(it.x.url)}" target="_blank" rel="noopener">Ver en SECOP</a>
    </div>`).join("")}
    <p class="muted">Fuente: datos abiertos de SECOP II. El análisis usa el historial de adjudicaciones de cada entidad (24 meses) y no garantiza resultados.${remitente ? " Preparado por " + esc(remitente) + "." : ""}</p>`;
  $("#repEstado").textContent = `Listo: ${elegidos.length} oportunidades seleccionadas de ${candidatos.length} analizadas.`;
  $("#repSalida").hidden = false;
  $("#repMensaje").focus();
});
$("#copiarReporte").addEventListener("click", async (e) => {
  try { await navigator.clipboard.writeText($("#repMensaje").value); e.target.textContent = "Copiado ✓"; }
  catch { $("#repMensaje").select(); e.target.textContent = "Selecciona y copia"; }
  setTimeout(() => (e.target.textContent = "Copiar mensaje"), 2000);
});
$("#imprimirReporte").addEventListener("click", () => window.print());

/* ---------- calendario (.ics) ---------- */
function descargarICS(x) {
  const ini = new Date(x.fecha_de_recepcion_de);
  const z = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const escI = (s) => String(s || "").replace(/[\\;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Oportuna//Radar SECOP//ES", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
    `UID:${String(x.id_del_proceso).replace(/\W/g, "")}@oportuna`, `DTSTAMP:${z(new Date())}`,
    `DTSTART:${z(new Date(ini - 60 * 6e4))}`, `DTEND:${z(ini)}`,
    `SUMMARY:${escI("Cierre SECOP: " + corto(x.nombre_del_procedimiento, 70))}`,
    `DESCRIPTION:${escI(`${x.entidad}\nValor: ${pesosCortos(x.valor)}\nCierre de ofertas: ${fechaCorta(x.fecha_de_recepcion_de)}\n${x.url}`)}`,
    `URL:${x.url}`,
    "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:Mañana cierra la recepción de ofertas", "END:VALARM",
    "BEGIN:VALARM", "TRIGGER:-PT3H", "ACTION:DISPLAY", "DESCRIPTION:Cierra en 3 horas", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = `cierre-${String(x.id_del_proceso).replace(/\W/g, "")}.ics`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- tablero de seguimiento ---------- */
const KEY_T = "oportuna-tablero-v1";
const ETAPAS = ["Me interesa", "Preparando", "Presentada", "Ganada", "Perdida"];
const BASE_DOCS = [
  "RUT actualizado",
  "Certificado de existencia y representación legal (reciente)",
  "Cédula del representante legal",
  "Certificación de pago de seguridad social y parafiscales",
  "Carta de presentación de la oferta firmada",
  "Propuesta económica en el formato del pliego",
  "Experiencia o certificaciones que pida el pliego",
];
function checklist(modalidad) {
  const m = norm(modalidad);
  const docs = [...BASE_DOCS];
  if (!m.includes("minima")) docs.push("RUP vigente y en firme", "Garantía de seriedad de la oferta (póliza)", "Indicadores financieros que exige el pliego");
  if (m.includes("menor cuantia") && !m.includes("sin manifestacion")) docs.unshift("Manifestación de interés (dentro del plazo)");
  if (m.includes("concurso")) docs.push("Hojas de vida y soportes del equipo de trabajo");
  return docs;
}
const leerTablero = () => { try { return JSON.parse(localStorage.getItem(KEY_T) || "{}"); } catch { return {}; } };
const guardarTablero = (t) => { localStorage.setItem(KEY_T, JSON.stringify(t)); $("#nTablero").textContent = Object.keys(t).length; };
const SNAP = ["id_del_proceso", "entidad", "ciudad_entidad", "departamento_entidad", "nombre_del_procedimiento", "modalidad_de_contratacion", "valor", "fecha_de_recepcion_de", "url"];
function alternarGuardado(x, btn) {
  const t = leerTablero();
  if (t[x.id_del_proceso]) delete t[x.id_del_proceso];
  else t[x.id_del_proceso] = { x: Object.fromEntries(SNAP.map((k) => [k, x[k]])), etapa: ETAPAS[0], nota: "", checks: {}, agregado: Date.now() };
  guardarTablero(t);
  marcarBoton(btn, !!t[x.id_del_proceso]);
}
function marcarBoton(btn, on) {
  btn.setAttribute("aria-pressed", on);
  btn.querySelector("span").textContent = on ? "Guardado ✓" : "Guardar";
}
function pintarTablero() {
  const t = leerTablero();
  const box = $("#kanban");
  box.innerHTML = "";
  const items = Object.values(t);
  if (!items.length) {
    box.innerHTML = `<p class="empty">Aún no has guardado procesos. En «Oportunidades», usa «Guardar en tablero» en los que te interesen.</p>`;
    return;
  }
  for (const etapa of ETAPAS) {
    const col = document.createElement("section");
    col.className = "kcol";
    const deEtapa = items.filter((i) => i.etapa === etapa).sort((a, b) => new Date(a.x.fecha_de_recepcion_de) - new Date(b.x.fecha_de_recepcion_de));
    col.innerHTML = `<h3 class="kcol__h">${etapa} <span class="pill">${deEtapa.length}</span></h3><ol class="kcol__list"></ol>`;
    const ol = col.querySelector("ol");
    for (const it of deEtapa) {
      const li = $("#tplTab").content.firstElementChild.cloneNode(true);
      const g = (k) => li.querySelector(`[data-f="${k}"]`);
      const x = it.x;
      g("titulo").textContent = corto(x.nombre_del_procedimiento, 110);
      g("titulo").href = x.url;
      g("meta").textContent = `${nombrePropio(x.entidad)} · ${pesosCortos(x.valor)}`;
      const vencido = new Date(x.fecha_de_recepcion_de) < new Date();
      const c = vencido ? { txt: "Cierre ya pasó · " + fechaCorta(x.fecha_de_recepcion_de), cls: "" } : cierre(x.fecha_de_recepcion_de);
      g("cierre").textContent = c.txt;
      if (c.cls) g("cierre").classList.add(c.cls);
      const sel = g("etapa");
      ETAPAS.forEach((e) => { const o = document.createElement("option"); o.textContent = e; o.selected = e === it.etapa; sel.appendChild(o); });
      sel.addEventListener("change", () => { const tt = leerTablero(); tt[x.id_del_proceso].etapa = sel.value; guardarTablero(tt); pintarTablero(); });
      const docs = checklist(x.modalidad_de_contratacion);
      const ul = g("checks");
      const resumen = () => { const n = docs.filter((d) => leerTablero()[x.id_del_proceso]?.checks?.[d]).length; g("resumenCheck").textContent = `Checklist de documentos (${n}/${docs.length})`; };
      docs.forEach((d, i) => {
        const id = `chk-${x.id_del_proceso.replace(/\W/g, "")}-${i}`;
        const liC = document.createElement("li");
        liC.innerHTML = `<input type="checkbox" id="${id}"><label for="${id}">${esc(d)}</label>`;
        const cb = liC.querySelector("input");
        cb.checked = !!it.checks?.[d];
        cb.addEventListener("change", () => { const tt = leerTablero(); tt[x.id_del_proceso].checks[d] = cb.checked; guardarTablero(tt); resumen(); });
        ul.appendChild(liC);
      });
      resumen();
      const nota = g("nota");
      nota.value = it.nota || "";
      nota.addEventListener("input", () => { const tt = leerTablero(); tt[x.id_del_proceso].nota = nota.value; guardarTablero(tt); });
      g("ics").addEventListener("click", () => descargarICS(x));
      g("quitar").addEventListener("click", () => { const tt = leerTablero(); delete tt[x.id_del_proceso]; guardarTablero(tt); pintarTablero(); $("#v-tablero").focus(); });
      ol.appendChild(li);
    }
    box.appendChild(col);
  }
}
/* Vistas: Oportunidades / Mi tablero */
const vistas = [$("#v-buscar"), $("#v-tablero")];
function verVista(tab, foco) {
  vistas.forEach((t) => {
    const on = t === tab;
    t.setAttribute("aria-selected", on);
    t.tabIndex = on ? 0 : -1;
    $("#" + t.getAttribute("aria-controls")).hidden = !on;
  });
  if (tab.id === "v-tablero") pintarTablero(); else pintar();
  if (foco) tab.focus();
}
vistas.forEach((t, i) => {
  t.addEventListener("click", () => verVista(t));
  t.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); verVista(vistas[(i + 1) % 2], true); }
  });
});
guardarTablero(leerTablero());

/* ---------- perfiles de sector ---------- */
(function () {
  const sel = $("#perfilSector"), link = $("#linkPanorama");
  if (!sel || !window.SECTORES) return;
  Object.entries(window.SECTORES).forEach(([k, S]) => { const o = document.createElement("option"); o.value = k; o.textContent = S.nombre; sel.appendChild(o); });
  const aplicarPerfil = () => {
    const S = window.SECTORES[sel.value];
    link.hidden = !S;
    if (!S) return;
    link.href = `sector.html?s=${sel.value}${form.elements.depto.value ? "&depto=" + encodeURIComponent(form.elements.depto.value) : ""}`;
    form.elements.kw.value = S.kwRadar;
    form.elements.kw.dispatchEvent(new Event("input", { bubbles: true }));
  };
  sel.addEventListener("change", aplicarPerfil);
  form.elements.depto.addEventListener("change", () => { if (sel.value) link.href = `sector.html?s=${sel.value}${form.elements.depto.value ? "&depto=" + encodeURIComponent(form.elements.depto.value) : ""}`; });
})();

/* ---------- controles ---------- */
function construirControles() {
  const deptos = [...new Set(todos.map((x) => x.departamento_entidad).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
  const sel = $("#depto");
  const deptoSel = sel.value;
  const modsSel = [...form.querySelectorAll('[name="mod"]:checked')].map((c) => c.value);
  sel.length = 1;
  $("#modalidades").innerHTML = "";
  for (const d of deptos) { const o = document.createElement("option"); o.value = o.textContent = d; sel.appendChild(o); }
  const cuenta = {};
  todos.forEach((x) => (cuenta[x.modalidad_de_contratacion] = (cuenta[x.modalidad_de_contratacion] || 0) + 1));
  const box = $("#modalidades");
  MODALIDADES.filter((m) => cuenta[m]).forEach((m) => {
    const l = document.createElement("label");
    const nombre = m.replace("Seleccion Abreviada Menor Cuantia Sin Manifestacion Interes", "Menor cuantía (sin manifestación)");
    l.innerHTML = `<input type="checkbox" name="mod" value="${esc(m)}"><span>${esc(nombre)}</span><span class="n">${fmt.format(cuenta[m])}</span>`;
    box.appendChild(l);
  });
  sel.value = deptoSel;
  form.querySelectorAll('[name="mod"]').forEach((c) => (c.checked = modsSel.includes(c.value)));
}
function cargarPerfil() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!p) return false;
    for (const k of ["kw", "no", "depto", "min", "max", "orden"]) if (p[k] != null) form.elements[k].value = p[k];
    form.querySelectorAll('[name="mod"]').forEach((c) => (c.checked = p.mods?.includes(c.value)));
    return true;
  } catch { return false; }
}

let t;
form.addEventListener("input", (e) => {
  if (e.target.name === "min" || e.target.name === "max") {
    const n = digitos(e.target.value);
    e.target.value = n ? fmt.format(n) : "";
  }
  clearTimeout(t);
  t = setTimeout(() => { mostrados = PAGINA; pintar(); }, 150);
});
form.addEventListener("submit", (e) => e.preventDefault());
$("#mas").addEventListener("click", () => {
  const antes = mostrados;
  mostrados += PAGINA;
  pintar();
  document.querySelectorAll("#lista .card")[antes]?.querySelector("a")?.focus();
});
$("#guardarPerfil").addEventListener("click", (e) => {
  localStorage.setItem(KEY, JSON.stringify(leerFiltros()));
  e.target.textContent = "Perfil guardado ✓";
  setTimeout(() => (e.target.textContent = "Guardar como mi perfil"), 2000);
});
$("#limpiar").addEventListener("click", () => { form.reset(); mostrados = PAGINA; pintar(); });

/* ---------- inicio ---------- */
/* Caché local: la segunda visita muestra datos al instante y luego actualiza */
const KEY_CACHE = "oportuna-cache-v1";
const CAMPOS_CACHE = ["id_del_proceso", "entidad", "departamento_entidad", "ciudad_entidad", "nombre_del_procedimiento", "modalidad_de_contratacion", "valor", "fecha_de_recepcion_de", "url", "interesados", "duracion", "unidad_de_duracion", "nit_entidad"];
function leerCache() {
  try {
    const c = JSON.parse(localStorage.getItem(KEY_CACHE) || "null");
    if (!c || Date.now() - c.t > 12 * 36e5) return null;
    const ahora = new Date();
    return c.d.map((r) => Object.fromEntries(CAMPOS_CACHE.map((k, i) => [k, r[i]])))
      .filter((x) => new Date(x.fecha_de_recepcion_de) > ahora)
      .map((x) => ({ ...x, descripci_n_del_procedimiento: "", _t: norm(x.nombre_del_procedimiento), _d: "", _e: norm(x.entidad) }));
  } catch { return null; }
}
function guardarCache(lista) {
  try { localStorage.setItem(KEY_CACHE, JSON.stringify({ t: Date.now(), d: lista.map((x) => CAMPOS_CACHE.map((k) => x[k])) })); } catch {}
}
// En celular, los filtros empiezan plegados desde el primer momento
if (matchMedia("(max-width: 959px)").matches && !new URLSearchParams(location.search).get("kw")) $("#filtrosDet").open = false;

(async function () {
  $("#lista").innerHTML = '<li class="cargando">Cargando procesos abiertos de SECOP II…</li><li class="skel"></li><li class="skel"></li>';
  const enCache = leerCache();
  if (enCache && enCache.length) {
    todos = enCache;
    construirControles(); cargarPerfil(); pintar();
    $("#estado").textContent = "Actualizando con SECOP II…";
  }
  try {
    todos = await cargar();
    guardarCache(todos);
    construirControles();
    if (!enCache) cargarPerfil();
    // Filtros que llegan desde la landing: app.html?kw=aseo&depto=Antioquia
    const qs = new URLSearchParams(location.search);
    if (qs.get("kw")) form.elements.kw.value = qs.get("kw");
    if (qs.get("depto")) form.elements.depto.value = qs.get("depto");
    const hora = new Date().toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });
    $("#estado").textContent = `${fmt.format(todos.length)} procesos abiertos · actualizado ${hora}`;
    const hoy = new Date().toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" });
    $("#hoy").textContent = `Hoy, ${hoy}`;
    $("#estado").textContent = `SECOP II · actualizado ${hora}`;
    pintar();
  } catch (err) {
    $("#estado").textContent = "No se pudo conectar con SECOP II";
    $("#lista").innerHTML = `<li class="err">No pudimos traer los procesos de SECOP II (${esc(err.message)}). Revisa tu conexión y recarga la página.</li>`;
  }
})();
