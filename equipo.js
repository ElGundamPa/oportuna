/* Oportuna · conexión con la API (Cloudflare Worker + D1).
   - API: dirección del Worker. Para mudar a otra cuenta o dominio, se cambia solo esta línea.
   - Seguimiento compartido: si la persona escribe el código de su equipo, el estado y las notas
     se guardan también en el servidor y los ve todo el equipo. Sin código, todo sigue igual (solo en el dispositivo). */
window.OPORTUNA_API = "https://oportuna-api.gundampa490.workers.dev";

window.Equipo = (() => {
  const API = window.OPORTUNA_API;
  const K = "oportuna-equipo-v1";
  const leer = () => { try { return JSON.parse(localStorage.getItem(K) || "null") || {}; } catch { return {}; } };
  const escribir = (v) => { try { localStorage.setItem(K, JSON.stringify(v)); } catch {} };
  const pend = [];
  let enviando = false;

  async function validar(codigo) {
    const r = await fetch(`${API}/equipo?codigo=${encodeURIComponent(codigo)}`);
    if (!r.ok) return null;
    return (await r.json()).nombre;
  }
  async function conectar(codigo) {
    codigo = String(codigo || "").trim();
    if (!codigo) { escribir({}); return { ok: true, nombre: "" }; }
    const nombre = await validar(codigo).catch(() => null);
    if (!nombre) return { ok: false };
    escribir({ codigo, nombre });
    return { ok: true, nombre };
  }
  // Trae el seguimiento del equipo y lo mezcla con el del dispositivo (gana el más reciente).
  async function traer(espacio, key) {
    const e = leer(); if (!e.codigo) return false;
    const r = await fetch(`${API}/seguimiento?equipo=${encodeURIComponent(e.codigo)}&espacio=${espacio}`);
    if (!r.ok) return false;
    const { filas } = await r.json();
    let s = {}; try { s = JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch {}
    for (const f of filas) {
      const loc = s[f.id];
      if (!loc || !loc.actualizado || loc.actualizado <= f.actualizado) s[f.id] = { estado: f.estado, nota: f.nota || "", autor: f.autor || "", actualizado: f.actualizado };
    }
    try { localStorage.setItem(key, JSON.stringify(s)); } catch {}
    return true;
  }
  function enviar(espacio, id, fila) {
    const e = leer(); if (!e.codigo) return;
    let autor = ""; try { autor = (JSON.parse(localStorage.getItem("oportuna-arl-firma-v1") || "{}").nombre) || ""; } catch {}
    pend.push({ equipo: e.codigo, espacio, id, estado: fila.estado, nota: fila.nota || "", autor });
    vaciar();
  }
  async function vaciar() {
    if (enviando) return; enviando = true;
    while (pend.length) {
      const b = pend[0];
      try {
        const r = await fetch(`${API}/seguimiento`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
        if (!r.ok && r.status !== 400 && r.status !== 403) throw new Error(r.status);
        pend.shift();
      } catch { await new Promise((ok) => setTimeout(ok, 5000)); }
    }
    enviando = false;
  }
  async function lista(depto) {
    if (!depto) return null;
    const r = await fetch(`${API}/lista?depto=${encodeURIComponent(depto)}`);
    if (!r.ok) return null;
    const j = await r.json();
    // Se usa si es de las últimas 30 horas; si no, la página consulta SECOP en vivo.
    return Date.now() - new Date(j.creado) < 30 * 3600e3 ? j : null;
  }
  // Empresas que pidieron no ser contactadas (Ley 1581): se quitan de todas las listas.
  const normal = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  let excl = { nits: new Set(), nombres: new Set() };
  async function cargarExcluidos() {
    try {
      const r = await fetch(`${API}/excluidos`);
      if (!r.ok) return;
      const { excluidos } = await r.json();
      excl = { nits: new Set(excluidos.map((x) => String(x.nit || "")).filter((n) => n.length >= 6)), nombres: new Set(excluidos.map((x) => normal(x.nombre)).filter((n) => n.length >= 3)) };
    } catch {}
  }
  const excluido = (nombre, nit) => {
    const n = String(nit || "").replace(/\D/g, "");
    return (n.length >= 6 && (excl.nits.has(n) || excl.nits.has(n.slice(0, 9)))) || excl.nombres.has(normal(nombre));
  };

  // Uso del piloto: cuenta la visita por página y equipo. Sin cookies ni datos de la persona.
  try {
    const cuerpo = JSON.stringify({ pagina: location.pathname.split("/").pop() || "index.html", equipo: leer().codigo || "" });
    navigator.sendBeacon?.(`${API}/visita`, new Blob([cuerpo], { type: "text/plain" }));
  } catch {}

  return { estado: leer, conectar, traer, enviar, lista, cargarExcluidos, excluido };
})();
