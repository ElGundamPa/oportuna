/* Oportuna · "Antes de firmar": procesos adjudicados en los últimos días y procesos en evaluación con sus oferentes.
   Medido en SECOP II (Antioquia, 2026): del cierre de ofertas a la adjudicación pasan ~12 días (mediana) y de la
   adjudicación a la firma ~2; la póliza de cumplimiento se expide ~3 días después de la firma. Esta es la ventana útil.
   Fuentes: Procesos (p6dx-8zbt) y Ofertas por proceso (wi7w-2nvm). La página define window.ANTES_CFG:
   { modo: "seguros" | "arl", key, keyf, lista, mas, riesgo(fn), etiquetaRiesgo(fn), polizas(fn opcional) } */
(() => {
  const C = new Proxy({}, { get: (_, k) => window.ANTES_CFG[k] });
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = new Intl.NumberFormat("es-CO");
  const NB = " ";
  const pesos = (n) => !n ? "Sin dato" : n >= 1e9 ? "$" + NB + (n / 1e9).toLocaleString("es-CO", { maximumFractionDigits: 1 }) + NB + "mil" + NB + "M" : n >= 1e6 ? "$" + NB + (n / 1e6).toLocaleString("es-CO", { maximumFractionDigits: 1 }) + NB + "M" : "$" + NB + fmt.format(n);
  const fecha = (d) => d ? new Date(d).toLocaleDateString("es-CO", { day: "numeric", month: "short" }) : "";
  const hace = (d) => { const n = Math.floor((Date.now() - new Date(d)) / 864e5); return n <= 0 ? "hoy" : n === 1 ? "ayer" : `hace ${n} días`; };
  const q = async (id, p) => { const r = await fetch(`https://www.datos.gov.co/resource/${id}.json?${new URLSearchParams(p)}`); if (!r.ok) throw new Error("SECOP respondió " + r.status); return r.json(); };
  const leer = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
  const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const tels = (t) => String(t || "").split(/[\/,;]+/).map((x) => x.replace(/\D/g, "")).filter((x) => x.length >= 7 && !/^0+$/.test(x)).slice(0, 2);
  const correo = (m) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(String(m || "").trim()) && !/no ?(provisto|definido)/i.test(m);
  const GRUPO = /^(consorcio|uni[oó]n temporal|ut\b|u\.t\.)/i;
  const SOC = /\b(s\.?\s?a\.?\s?s|s\.?a|ltda|sas|e\.?s\.?p|asociaci[oó]n|fundaci[oó]n|corporaci[oó]n|cooperativa|bic|limitada)\b\.?/i;
  const PUBLICA = /(municipio|alcald|gobernaci|departamento de|distrito|empresa de desarrollo|empresas p[uú]blicas|\be\.?s\.?e\.?\b|hospital|universidad|instituci[oó]n universitaria|polit[eé]cnico|instituto|secretar[ií]a|ministerio|agencia|polic[ií]a|ej[eé]rcito|personer[ií]a|contralor[ií]a|renting de antioquia|\bfondo\b|empresa de vivienda|\bedu\b|\bedur\b|\bidea\b|teleantioquia|savia salud|empresas varias|aguas de|acueducto de|terminal(es)? de transporte|[aá]rea metropolitana|corporaci[oó]n aut[oó]noma|asociaci[oó]n de municipios|metroparques|\bmetro de\b|plaza mayor|telemedell[ií]n|seguridad y soluciones urbanas|aguas y aseo|empresas? de servicios p[uú]blicos|\besu\b|fiscal[ií]a)/i;
  // Solo empresas y consorcios: a las personas naturales no se les ofrece por aquí (Ley 1581).
  const esEmpresa = (nombre, nit) => !PUBLICA.test(nombre || "") && (GRUPO.test(String(nombre || "").trim()) || SOC.test(nombre || "") || /^[89]\d{8,9}$/.test(String(nit || "").replace(/\D/g, "")));
  const MODS = "modalidad_de_contratacion not in ('Contratación directa','Contratación régimen especial','Mínima cuantía')";
  const PAG = 10;

  let datos = [], ver = PAG, cargando = false, fuente = "vivo", creada = "";
  const contactos = new Map();
  const seg = () => leer(C.key, {});

  let unido = false;
  function unir() {
    if (unido) return; unido = true;
    const L = $(C.lista);
    L.addEventListener("change", (e) => {
      const li = e.target.closest("[data-id]"); if (!li || !e.target.dataset.k) return;
      const s = seg(), id = li.dataset.id;
      s[id] = { ...(s[id] || { estado: "Por contactar", nota: "" }), [e.target.dataset.k]: e.target.value, actualizado: new Date().toISOString() };
      guardar(C.key, s);
      window.Equipo?.enviar(C.espacio, id, s[id]);
      if (e.target.dataset.k === "estado") { const p = li.querySelector(".estado-pill"); p.textContent = e.target.value; p.dataset.e = e.target.value; C.alCambiar?.(); }
    });
    let tn; L.addEventListener("input", (e) => { if (e.target.dataset.k !== "nota") return; clearTimeout(tn); tn = setTimeout(() => e.target.dispatchEvent(new Event("change", { bubbles: true })), 400); });
    L.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-copiar]"); if (!b) return;
      const t = b.closest("details").querySelector(".guion").textContent;
      try { await navigator.clipboard.writeText(t); b.textContent = "Copiado ✓"; } catch { b.textContent = "Selecciona y copia"; }
      setTimeout(() => (b.textContent = "Copiar guion"), 2000);
    });
  }
  async function cargar(depto) {
    unir();
    cargando = true; datos = []; ver = PAG;
    $(C.lista).innerHTML = '<li class="skel"></li><li class="skel"></li>';
    const ahora = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 19);
    const hace25 = new Date(Date.now() - 25 * 864e5).toISOString().slice(0, 10) + "T00:00:00";
    const hace5 = new Date(Date.now() - 8 * 864e5).toISOString().slice(0, 10) + "T00:00:00";
    const D = depto ? ` AND departamento_entidad='${depto}'` : "";
    const sel = "id_del_proceso,id_del_portafolio,entidad,ciudad_entidad,departamento_entidad,nombre_del_procedimiento,descripci_n_del_procedimiento,modalidad_de_contratacion,precio_base,fecha_de_recepcion_de,fecha_adjudicacion,valor_total_adjudicacion,nombre_del_proveedor,nit_del_proveedor_adjudicado,estado_del_procedimiento,adjudicado,urlproceso";
    // 1) Lista preparada por el servidor a las 6:30 a. m. y 1 p. m.; 2) si no hay, consulta en vivo.
    const snap = await (window.Equipo?.lista(depto) || Promise.resolve(null)).catch(() => null);
    fuente = snap ? "lista" : "vivo"; creada = snap?.creado || "";
    const [ev, adj] = snap ? [snap.ev, snap.adj] : await Promise.all([
      q("p6dx-8zbt", { $select: sel, $where: `estado_del_procedimiento='Evaluación' AND adjudicado='No' AND fecha_de_recepcion_de between '${hace25}' and '${ahora}' AND precio_base >= 50000000 AND ${MODS}${D}`, $order: "fecha_de_recepcion_de DESC", $limit: 600 }),
      q("p6dx-8zbt", { $select: sel, $where: `adjudicado='Si' AND fecha_adjudicacion >= '${hace5}' AND valor_total_adjudicacion >= 50000000 AND ${MODS}${D}`, $order: "fecha_adjudicacion DESC", $limit: 600 }),
    ]);
    const vistos = new Set(), procesos = [];
    for (const x of [...adj, ...ev]) { const k = x.id_del_portafolio || x.id_del_proceso; if (vistos.has(k)) continue; vistos.add(k); procesos.push(x); }
    // Oferentes de cada proceso
    const ids = procesos.map((p) => p.id_del_portafolio).filter(Boolean);
    const ofertas = snap ? snap.ofertas : [];
    if (!snap) for (let i = 0; i < ids.length; i += 120) ofertas.push(...(await q("wi7w-2nvm", { $select: "id_del_proceso_de_compra,nit_del_proveedor,nombre_proveedor,valor_de_la_oferta", $where: `id_del_proceso_de_compra in (${ids.slice(i, i + 120).map((x) => `'${x}'`).join(",")})`, $limit: 50000 })));
    const por = {};
    for (const o of ofertas) {
      const m = (por[o.id_del_proceso_de_compra] ||= new Map());
      const k = (String(o.nit_del_proveedor).replace(/\D/g, "") || "") + "|" + String(o.nombre_proveedor).trim().toUpperCase();
      if (!m.has(k)) m.set(k, { nombre: String(o.nombre_proveedor).trim(), nit: String(o.nit_del_proveedor || ""), valor: Number(o.valor_de_la_oferta) || 0 });
    }
    datos = procesos.map((p) => {
      const adjudicado = p.adjudicado === "Si";
      let of = [...(por[p.id_del_portafolio]?.values() || [])].filter((o) => !window.Equipo?.excluido(o.nombre, o.nit) && esEmpresa(o.nombre, o.nit) && (!C.soloGrupos || GRUPO.test(o.nombre.trim())));
      const ganN = String(p.nombre_del_proveedor || "").trim().toUpperCase();
      if (adjudicado && !window.Equipo?.excluido(p.nombre_del_proveedor, p.nit_del_proveedor_adjudicado) && esEmpresa(p.nombre_del_proveedor, p.nit_del_proveedor_adjudicado) && (!C.soloGrupos || GRUPO.test(String(p.nombre_del_proveedor || "").trim()))) {
        if (!of.some((o) => o.nombre.toUpperCase() === ganN)) of.unshift({ nombre: p.nombre_del_proveedor, nit: p.nit_del_proveedor_adjudicado, valor: Number(p.valor_total_adjudicacion) || 0 });
        of = of.map((o) => ({ ...o, gano: o.nombre.toUpperCase() === ganN })).sort((a, b) => b.gano - a.gano);
      } else if (adjudicado) of = [];
      const valor = Number(adjudicado ? p.valor_total_adjudicacion : p.precio_base) || 0;
      const nom = String(p.nombre_del_procedimiento || "").trim(), des = String(p.descripci_n_del_procedimiento || "").trim();
      p.nombre_del_procedimiento = nom.length < 30 && des.length > nom.length ? des : nom;
      const r = C.riesgo(nom + " " + des);
      const diasEval = p.fecha_de_recepcion_de ? (Date.now() - new Date(p.fecha_de_recepcion_de)) / 864e5 : 0;
      const prio = (adjudicado ? 10 : 0) + { alto: 1.6, medio: 1.3, bajo: 1 }[r] + (valor >= 5e9 ? 4 : valor >= 1e9 ? 3.2 : valor >= 3e8 ? 2.5 : valor >= 1e8 ? 1.8 : 1) * 1.2 + (adjudicado ? 0 : diasEval >= 7 && diasEval <= 18 ? 1.5 : diasEval < 7 ? 1 : 0.5);
      return { ...p, id: "ev:" + (p.id_del_portafolio || p.id_del_proceso), adjudicado, oferentes: of, valor, riesgo: r, prio, url: p.urlproceso?.url || "" };
    }).filter((p) => p.oferentes.length).sort((a, b) => b.prio - a.prio);
    cargando = false;
    return { fuente, creada, evaluacion: ev.length, conOferentes: datos.filter((x) => !x.adjudicado).length, adjudicados: datos.filter((x) => x.adjudicado).length, oferentes: new Set(datos.flatMap((x) => x.oferentes.map((o) => o.nombre.toUpperCase()))).size };
  }

  function filtrados(r, e) { const s = seg(); return datos.filter((x) => (!r || x.riesgo === r) && (!e || (s[x.id]?.estado || "Por contactar") === e)); }

  function guion(x, o) {
    const f = leer(C.keyf, {});
    const yo = f.nombre || "[tu nombre]", emp = f.empresa || "[tu empresa]";
    const obj = tituloProceso(x.nombre_del_procedimiento || "").replace(/[.…]+$/, "");
    const corto = obj.length > 100 ? obj.slice(0, 100).replace(/\s+\S*$/, "") + "…" : obj;
    const quien = o ? nombrePropio(o.nombre) : "la empresa";
    const ent = nombrePropio(String(x.entidad || "").replace(/[\/\s]+$/, ""));
    const hola = `Buenos días, ¿hablo con el área de licitaciones de ${quien}? Mi nombre es ${yo}, de ${emp}.`;
    if (C.modo === "arl") return x.adjudicado && o?.gano
      ? `${hola}\n\nVimos que ${ent} les adjudicó el proceso para ${corto.charAt(0).toLowerCase() + corto.slice(1)}. ¡Felicitaciones!\n\nAntes del acta de inicio tienen que afiliar a la ARL al personal que va a trabajar en el contrato. Les podemos dejar la afiliación lista esta semana para que no se les retrase el inicio. ¿Con quién coordino?`
      : `${hola}\n\nVimos que presentaron oferta en ${ent} para ${corto.charAt(0).toLowerCase() + corto.slice(1)}.\n\nSi resultan adjudicados, antes del inicio van a tener que afiliar a la ARL al personal del contrato. Les podemos dejar todo listo desde ya para que el día que ganen no pierdan tiempo. ¿Con quién coordino?`;
    const pol = (C.polizas ? C.polizas({ riesgo: x.riesgo }) : ["Cumplimiento"]).slice(0, 3).join(", ").toLowerCase();
    return x.adjudicado && o?.gano
      ? `${hola}\n\nVimos que ${ent} les adjudicó el proceso para ${corto.charAt(0).toLowerCase() + corto.slice(1)}. ¡Felicitaciones!\n\nPara firmar y arrancar les van a pedir las garantías (${pol}). Podemos cotizárselas hoy con varias aseguradoras y tramitar el cupo para que no se les retrase la firma. ¿Con quién coordino?`
      : `${hola}\n\nVimos que presentaron oferta en ${ent} para ${corto.charAt(0).toLowerCase() + corto.slice(1)}.\n\nSi resultan adjudicados, en pocos días les van a pedir las garantías (${pol}). Podemos dejarles la cotización y el cupo listos desde ya, con varias aseguradoras. Y para sus próximas ofertas, la póliza de seriedad. ¿Con quién coordino?`;
  }

  function filaOferente(x, o) {
    const c = contactos.get(o.nombre.toUpperCase());
    const t = c ? tels(c.telefono) : [];
    const movil = t.find((n) => /^3\d{9}$/.test(n));
    const links = [
      ...t.map((n) => `<a href="tel:+57${n}">${IC_TEL}${(n.length === 7 ? n.replace(/(\d{3})(\d{4})/, "$1 $2") : n.replace(/(\d{3})(\d{3})(\d+)/, "$1 $2 $3"))}</a>`),
      c && correo(c.correo) ? `<a href="mailto:${esc(c.correo.trim())}">${IC_MAIL}${esc(c.correo.trim().toLowerCase())}</a>` : "",
      movil ? `<a href="https://wa.me/57${movil}?text=${encodeURIComponent(guion(x, o))}" target="_blank" rel="noopener">${IC_WA}WhatsApp</a>` : "",
      c === undefined ? '<span class="sin">Buscando contacto…</span>' : !t.length && !(c && correo(c.correo)) ? `<span class="sin">Sin contacto en SECOP</span><a href="https://www.google.com/search?q=${encodeURIComponent(`"${o.nombre}" teléfono`)}" target="_blank" rel="noopener">${IC_LUPA}Buscar</a>` : "",
    ].join("");
    return `<li class="oferente${o.gano ? " oferente--gano" : ""}">
      <p class="oferente__n">${esc(nombrePropio(o.nombre))}${o.gano ? ' <span class="gano">Ganó</span>' : ""}${o.valor ? `<span class="oferente__v">ofertó ${pesos(o.valor)}</span>` : ""}</p>
      <div class="contacto">${links}</div>${c?.via ? `<p class="fuente">Contacto de ${esc(c.via)} (${esc(c.viaRol || "")})</p>` : ""}${integrantesHTML(c)}
    </li>`;
  }

  function pintar(r, e) {
    const s = seg(), l = filtrados(r, e);
    if (cargando) return;
    $(C.lista).innerHTML = l.length ? l.slice(0, ver).map((x) => {
      const sg = s[x.id] || { estado: "Por contactar", nota: "" };
      const est = x.adjudicado
        ? `<span class="tag tag--ok">Adjudicado ${hace(x.fecha_adjudicacion)} · firma en pocos días</span>`
        : `<span class="tag">En evaluación · cerró ${hace(x.fecha_de_recepcion_de)}</span>`;
      const extra = C.modo === "arl" ? `<span class="riesgo riesgo--${x.riesgo}">${C.etiquetaRiesgo(x.riesgo)}</span>` : "";
      const pol = C.polizas ? `<p class="polizas">${C.polizas({ riesgo: x.riesgo }).map((p) => `<span class="tag">${p}</span>`).join("")}</p>` : "";
      const base = C.modo === "seguros" && x.valor ? ` · cumplimiento por al menos <strong>${pesos(x.valor * 0.1)}</strong>` : "";
      const gan = x.oferentes.find((o) => o.gano);
      return `<li class="pcard" data-id="${esc(x.id)}">
        <div class="pcard__top">${est}${extra}<span class="estado-pill" data-e="${esc(sg.estado)}">${esc(sg.estado)}</span><span class="fecha">${esc(x.modalidad_de_contratacion || "")}</span></div>
        <p class="pcard__nombre">${esc(tituloProceso(x.nombre_del_procedimiento || "").slice(0, 160))}${String(x.nombre_del_procedimiento || "").length > 160 ? "…" : ""}</p>
        <p class="porque">${esc(nombrePropio(String(x.entidad || "").replace(/[\/\s]+$/, "")))}${x.ciudad_entidad && !/no definido/i.test(x.ciudad_entidad) ? " · " + esc(x.ciudad_entidad) : ""} · <strong>${pesos(x.valor)}</strong>${base}</p>
        ${pol}
        <p class="oferentes__h">${x.adjudicado ? "Ganador y demás oferentes" : `${x.oferentes.length} ${x.oferentes.length === 1 ? "empresa ofertó" : "empresas ofertaron"}: una de ellas va a ganar`}</p>
        <ul class="oferentes">${x.oferentes.slice(0, 8).map((o) => filaOferente(x, o)).join("")}</ul>
        <div class="seg">
          <label class="field"><span>Estado</span><select data-k="estado">${C.estados.map((o) => `<option${o === sg.estado ? " selected" : ""}>${o}</option>`).join("")}</select></label>
          <label class="field"><span>Notas</span><textarea data-k="nota" rows="2" placeholder="Ej: llamar al líder del consorcio el lunes">${esc(sg.nota || "")}</textarea></label>
        </div>
        <details class="g"><summary>Guion de llamada</summary>
          <p class="guion">${esc(guion(x, gan || null))}</p>
          <div class="guion-acc"><button type="button" class="btn btn--secondary btn--sm" data-copiar>Copiar guion</button>${x.url ? `<a class="btn btn--quiet btn--sm" href="${esc(x.url)}" target="_blank" rel="noopener">Ver el proceso en SECOP</a>` : ""}</div>
        </details>
      </li>`;
    }).join("") : '<li class="empty">No hay procesos con oferentes visibles con esos filtros. SECOP publica las ofertas con unos días de retraso; revisen mañana o amplíen la zona.</li>';
    $(C.mas).hidden = l.length <= ver;
    buscarContactos(l.slice(0, ver), r, e);
  }

  let buscando = false;
  async function buscarContactos(lista, r, e) {
    if (buscando) return;
    const pend = lista.flatMap((x) => x.oferentes.slice(0, 8)).filter((o) => !contactos.has(o.nombre.toUpperCase()));
    if (!pend.length) return;
    buscando = true;
    const unicos = [...new Map(pend.map((o) => [o.nombre.toUpperCase(), o])).values()];
    for (let i = 0; i < unicos.length; i += 10) {
      await Promise.all(unicos.slice(i, i + 10).map(async (o) => {
        const c = await contactoSECOP({ documento_proveedor: o.nit, proveedor_adjudicado: o.nombre, es_grupo: GRUPO.test(o.nombre.trim()) ? "Si" : "No" });
        contactos.set(o.nombre.toUpperCase(), c);
      }));
    }
    buscando = false;
    pintar(r, e);
  }

  const IC_TEL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>';
  const IC_MAIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v12H4zM4 7l8 6 8-6"/></svg>';
  const IC_WA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 19.3L4 20z"/></svg>';
  const IC_LUPA = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg>';

  window.Antes = { cargar, pintar, filtrados, masUno: () => { ver += PAG; }, reiniciar: () => { ver = PAG; }, csv: (r, e) => { const s = seg(); return filtrados(r, e).flatMap((x) => x.oferentes.map((o) => { const c = contactos.get(o.nombre.toUpperCase()); return [x.adjudicado ? "Adjudicado" : "En evaluación", s[x.id]?.estado || "Por contactar", s[x.id]?.nota || "", o.nombre, o.gano ? "Sí" : "", o.valor || "", c ? tels(c.telefono).join(" / ") : "", c && correo(c.correo) ? c.correo : "", x.entidad, x.ciudad_entidad, x.nombre_del_procedimiento, x.valor, x.url]; })); } };
})();
