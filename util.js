/* Utilidades de texto compartidas por todas las páginas (una sola forma de poner mayúsculas). */
const SIGLAS = new Set(("SAS S.A.S S.A.S. SA S.A. S.A ESE E.S.E E.S.E. IPS EPS SOAT SENA ICBF UT CVS ITRC INVIAS FONAM CGR DADI DIAN EPM UNE IDRD IDU ARL " +
  "SGSST NIT TIC PAE II III IV VI VII VIII IX XI XII D.C D.C. BS LP SAMC SASI CM MC CPS ESAP UNGRD INPEC CAR CRA CORPOAMAZONIA SAE ANI ANH ADRES " +
  "ESAL LTDA CIA E.U EU ONG JAC IE I.E I.E. IED CTP SPA S.A.S.BIC BIC AXA RC TRDM SVE").split(" "));
const MENORES = new Set("de del la las el los y e en para por a al o u con sin su sus que como".split(" "));

function _restaurar(palabra) {
  const limpio = palabra.replace(/[,;:()]+$/g, "").replace(/^[(]+/, "");
  return SIGLAS.has(limpio.toUpperCase()) ? palabra.toUpperCase() : null;
}
function _esMayus(s) {
  const l = String(s || "").replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, "");
  return l.length > 0 && l.replace(/[^A-ZÁÉÍÓÚÑ]/g, "").length / l.length >= 0.7;
}
/** Títulos de procesos: tipo oración, conservando siglas. Agrega «…» si SECOP lo cortó. */
function oracion(s) {
  s = String(s || "").replace(/\s+/g, " ").trim();
  if (_esMayus(s)) {
    s = s.toLocaleLowerCase("es-CO").split(" ").map((w) => _restaurar(w) || w).join(" ");
    s = s.charAt(0).toLocaleUpperCase("es-CO") + s.slice(1);
  }
  return s;
}
/** Nombres de entidades y empresas: mayúscula por palabra, partículas en minúscula y siglas intactas. */
function nombrePropio(s) {
  s = String(s || "").replace(/\s+/g, " ").replace(/\*+$/, "").trim();
  if (!_esMayus(s)) return s;
  return s.toLocaleLowerCase("es-CO").split(" ").map((w, i) => {
    const sig = _restaurar(w);
    if (sig) return sig;
    if (i > 0 && MENORES.has(w)) return w;
    return w.replace(/^([(¿"«]?)(\p{L})/u, (m, a, b) => a + b.toLocaleUpperCase("es-CO"));
  }).join(" ");
}
/** SECOP corta los nombres en ~200 caracteres: marcarlo con «…». */
function tituloProceso(s) {
  const t = oracion(s);
  return String(s || "").length >= 198 && !/[.…)]$/.test(t) ? t.replace(/[\s;,]+$/, "") + "…" : t;
}
/** Clave para detectar el mismo proceso publicado en varias fases. */
function claveProceso(x) {
  const t = String(x.nombre_del_procedimiento || "").toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/\((PRESENTACION DE OFERTA|MANIFESTACION DE INTERES[^)]*)\)?\)?\s*$/g, "").replace(/\(.*?\)\s*$/g, "").replace(/\W+/g, " ").trim().slice(0, 90);
  return (x.nit_entidad || x.entidad) + "|" + t;
}
/** «24 día(s)» → «24 días»; ceros o vacíos → «Sin dato». */
function duracionTxt(d, u) {
  const n = Number(d);
  if (!n) return "Sin dato";
  const un = String(u || "").toLowerCase();
  const base = un.startsWith("mes") ? "mes" : un.startsWith("a") ? "año" : un.startsWith("sem") ? "semana" : "día";
  const plural = n === 1 ? base : base === "mes" ? "meses" : base + "s";
  return `${n} ${plural}`;
}

/* ---------- Menús accesibles (funcionan igual en Safari/iPhone) ---------- */
(function () {
  // Menú principal de celular
  const btn = document.getElementById("menuBtn"), panel = document.getElementById("menuPanel"), ov = document.getElementById("menuOverlay");
  if (btn && panel) {
    const abrir = (si) => {
      btn.setAttribute("aria-expanded", si);
      btn.setAttribute("aria-label", si ? "Cerrar menú" : "Abrir menú");
      panel.hidden = !si; if (ov) ov.hidden = !si;
      document.documentElement.classList.toggle("menu-abierto", si);
      if (si) panel.querySelector("a")?.focus();
    };
    btn.addEventListener("click", () => abrir(btn.getAttribute("aria-expanded") !== "true"));
    ov?.addEventListener("click", () => abrir(false));
    panel.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => abrir(false)));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && btn.getAttribute("aria-expanded") === "true") { abrir(false); btn.focus(); } });
    matchMedia("(min-width: 760px)").addEventListener?.("change", (m) => m.matches && abrir(false));
  }
  // Menús "Más" de las tarjetas (delegado: las tarjetas se crean dinámicamente)
  const cerrarTodos = (excepto) => document.querySelectorAll("[data-mas][aria-expanded='true']").forEach((b) => {
    if (b === excepto) return; b.setAttribute("aria-expanded", "false"); b.nextElementSibling.hidden = true;
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-mas]");
    if (b) { const abierto = b.getAttribute("aria-expanded") === "true"; cerrarTodos(b); b.setAttribute("aria-expanded", !abierto); b.nextElementSibling.hidden = abierto; return; }
    if (!e.target.closest(".mas__menu")) cerrarTodos();
    else setTimeout(() => cerrarTodos(), 0);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrarTodos(); });
})();

/* ---------- Contacto en datos abiertos de SECOP ----------
   1) Empresa con NIT: Proveedores registrados (qmzu-gj57) y, si falta, Contacto Entidades y Proveedores (4ex9-j3n8).
   2) Consorcio o unión temporal: Grupos de Proveedores (ceth-n4bn) por nombre → contacto del grupo
      y sus empresas integrantes, cada una con su contacto registrado.
   Devuelve { telefono, correo, integrantes: [{ nombre, lider, participacion, telefono, correo }] } o null. */
const _cQ = async (id, p) => { const r = await fetch(`https://www.datos.gov.co/resource/${id}.json?${new URLSearchParams(p)}`); if (!r.ok) throw new Error(r.status); return r.json(); };
const _cTels = (t) => String(t || "").split(/[\/,;y-]+/).map((x) => x.replace(/\D/g, "")).filter((x) => x.length >= 7 && !/^0+$/.test(x) && !/^(\d)\1+$/.test(x));
const _cMail = (m) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(String(m || "").trim()) && !/no ?(provisto|definido|tiene)|sin ?correo|ejemplo/i.test(m);
const _cLimpia = (t) => String(t || "").split(/[\/,;]+/).map((x) => { let d = x.replace(/\D/g, ""); if (d.length === 12 && d.startsWith("57")) d = d.slice(2); return d; }).filter(Boolean).join(" / ");
const _cUtil = (r) => r && (_cTels(r.telefono).length || _cMail(r.correo));
const _cNit = (d) => { const n = String(d || "").replace(/\D/g, ""); return n.length >= 6 && !/^0+$/.test(n) ? n : ""; };
const _cGrupo = (x) => x.es_grupo === "Si" || /^(consorcio|uni[oó]n temporal|ut |u\.t\.)/i.test(String(x.proveedor_adjudicado || "").trim());
async function _cPorNits(nits) {
  const l = [...new Set(nits.flatMap((n) => n.length === 10 ? [n, n.slice(0, 9)] : [n]))];
  if (!l.length) return {};
  const ins = l.map((n) => `'${n}'`).join(",");
  const out = {};
  const rs = await _cQ("qmzu-gj57", { $select: "nit,nombre,telefono,correo", $where: `nit in (${ins})`, $limit: 200 });
  for (const r of rs) if (_cUtil(r) && !out[r.nit]) out[r.nit] = { telefono: _cLimpia(r.telefono), correo: _cMail(r.correo) ? r.correo : "" };
  const faltan = l.filter((n) => !out[n]);
  if (faltan.length) {
    const ce = await _cQ("4ex9-j3n8", { $select: "nit_entidad,correo_electronico", $where: `nit_entidad in (${faltan.map((n) => `'${n}'`).join(",")})`, $limit: 200 });
    for (const r of ce) if (_cMail(r.correo_electronico) && !out[r.nit_entidad]) out[r.nit_entidad] = { telefono: "", correo: r.correo_electronico };
  }
  const res = {};
  for (const n of nits) res[n] = out[n] || (n.length === 10 ? out[n.slice(0, 9)] : null) || null;
  return res;
}
async function contactoSECOP(x) {
  try {
    const nit = _cNit(x.documento_proveedor);
    if (nit && !_cGrupo(x)) {
      const r = (await _cPorNits([nit]))[nit];
      if (r) return { ...r, integrantes: [] };
    }
    if (!_cGrupo(x)) return null;
    const nom = String(x.proveedor_adjudicado || "").trim().toUpperCase().replace(/'/g, "''");
    if (nom.length < 4) return null;
    const g = await _cQ("ceth-n4bn", { $select: "codigo_grupo,numero_tel_fono_grupo,correo_electronico_grupo,nit_participante,nombre_participante,es_lider_del_grupo,participacion,fecha_creaci_n_grupo", $where: `upper(nombre_grupo) = '${nom}'`, $order: "fecha_creaci_n_grupo DESC", $limit: 30 });
    if (!g.length) return null;
    const filas = g.filter((r) => r.codigo_grupo === g[0].codigo_grupo);
    const nits = filas.map((r) => _cNit(r.nit_participante)).filter(Boolean);
    const cont = await _cPorNits(nits);
    const integrantes = filas.map((r) => {
      const c = cont[_cNit(r.nit_participante)] || {};
      return { nombre: r.nombre_participante, lider: /^s[ií]/i.test(r.es_lider_del_grupo || ""), participacion: r.participacion, telefono: c.telefono || "", correo: c.correo || "" };
    }).sort((a, b) => b.lider - a.lider);
    const propio = { telefono: _cLimpia(filas[0].numero_tel_fono_grupo), correo: _cMail(filas[0].correo_electronico_grupo) ? filas[0].correo_electronico_grupo : "" };
    const lider = integrantes.find((i) => _cUtil(i));
    const base = _cUtil(propio) ? propio : lider ? { telefono: lider.telefono, correo: lider.correo, via: nombrePropio(lider.nombre), viaRol: "empresa del consorcio" } : { telefono: "", correo: "" };
    if (!_cUtil(base) && !integrantes.length) return null;
    return { ...base, integrantes };
  } catch { return null; }
}
/* Lista de integrantes con su contacto (para tarjetas de consorcios y uniones temporales). */
function integrantesHTML(c) {
  if (!c || !c.integrantes || c.integrantes.length < 1) return "";
  const e = (s) => String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const fil = c.integrantes.slice(0, 6).map((i) => {
    const tels = _cTels(i.telefono).slice(0, 1).map((t) => `<a href="tel:+57${t}">${(t.length === 7 ? t.replace(/(\d{3})(\d{4})/, "$1 $2") : t.replace(/(\d{3})(\d{3})(\d+)/, "$1 $2 $3"))}</a>`);
    const mail = _cMail(i.correo) ? [`<a href="mailto:${e(i.correo.trim())}">${e(i.correo.trim().toLowerCase())}</a>`] : [];
    const pc = Number(i.participacion) > 0 ? ` · ${Number(i.participacion)} %` : "";
    return `<li><span class="integ__n">${e(nombrePropio(i.nombre || ""))}${i.lider ? ' <span class="integ__l">Líder</span>' : ""}<span class="integ__p">${pc}</span></span>${[...tels, ...mail].join("") || '<span class="integ__s">sin contacto</span>'}</li>`;
  }).join("");
  return `<details class="integ"${_cTels(c.telefono).length ? "" : " open"}><summary>Empresas que lo forman (${c.integrantes.length})</summary><ul>${fil}</ul></details>`;
}
