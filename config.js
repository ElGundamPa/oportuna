/* ⚙️ Configuración del negocio: cambia aquí y se actualiza en todo el sitio. */
window.OPORTUNA = {
  marca: "Oportuna",
  // WhatsApp de ventas y soporte: código de país + número, sin + ni espacios. Ej: "573001234567".
  // Mientras esté vacío, los botones de contacto llevan a la sección de contacto con un aviso.
  whatsapp: "",
  correo: "", // correo de soporte, opcional
  diasPrueba: 14,
  // Dato histórico precalculado (se muestra al instante y luego se actualiza en vivo)
  datoMinima: { anio: 2026, solo: 17692, total: 40633, fecha: "1 de diciembre de 2026" },
  // Precios propuestos (COP/mes). Ajusta cuando valides con clientes.
  // Planes: solo se promete lo que ya funciona. Lo que está en preparación va marcado como «Próximamente».
  planes: [
    {
      id: "gratis", nombre: "Gratis", precio: 0, sufijo: "para siempre", nota: "Para explorar y decidir",
      incluye: ["Radar de procesos abiertos en SECOP II con filtros", "«¿Vale la pena presentarse?» con historial de cada entidad", "Panorama de sectores: quién gana y quién compra", "Tablero, checklist y recordatorios (en tu dispositivo)"],
    },
    {
      id: "equipos", nombre: "Equipos comerciales", precioTexto: "Piloto", sufijo: "condiciones a convenir", nota: "Para aseguradoras, ARL, temporales y fuerzas de ventas", destacado: true,
      incluye: ["Espacios Seguros y ARL: quién ganó y quién compite, antes de que firmen", "Contacto registrado en SECOP de cada empresa y de los integrantes de cada consorcio", "Guion de llamada y seguimiento compartido por el equipo", "Lista preparada cada mañana y acompañamiento durante el piloto"],
      cta: { texto: "Ver el Espacio Seguros", href: "seguros.html" },
    },
    {
      id: "pyme", nombre: "Pyme", precio: null, nota: "En preparación", proximamente: true,
      incluye: ["Todo lo del plan Gratis", "Reporte diario por WhatsApp o correo armado para tu empresa", "Configuramos contigo tu perfil y palabras clave"],
    },
    {
      id: "pro", nombre: "Pro", precio: null, nota: "En desarrollo", proximamente: true,
      incluye: ["Todo lo del plan Pyme", "Análisis del pliego con IA: requisitos, plazos y causales de rechazo", "Bóveda de documentos de tu empresa"],
    },
  ],
};
window.OPORTUNA.waLink = function (texto) {
  const n = window.OPORTUNA.whatsapp;
  return /^\d{10,15}$/.test(n) ? `https://wa.me/${n}?text=${encodeURIComponent(texto || "")}` : null;
};
