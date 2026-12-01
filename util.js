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
