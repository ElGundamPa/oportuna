/* ⚙️ Configuración del negocio: cambia aquí y se actualiza en todo el sitio. */
window.OPORTUNA = {
  marca: "Oportuna",
  // WhatsApp de ventas y soporte: código de país + número, sin + ni espacios. Ej: "573001234567".
  // Mientras esté vacío, los botones de contacto llevan a la sección de contacto con un aviso.
  whatsapp: "",
  correo: "", // correo de soporte, opcional
  diasPrueba: 14,
  // Precios propuestos (COP/mes). Ajusta cuando valides con clientes.
  planes: [
    {
      id: "gratis", nombre: "Gratis", precio: 0, nota: "Para explorar",
      incluye: ["Buscador de procesos abiertos en SECOP II", "Filtros por sector, departamento, modalidad y valor", "Enlace directo a cada proceso"],
    },
    {
      id: "pyme", nombre: "Pyme", precio: 49900, nota: "Para empresas que licitan cada mes", destacado: true,
      incluye: ["Todo lo del plan Gratis", "Reporte diario de oportunidades por WhatsApp", "«¿Vale la pena presentarse?» con historial de cada entidad", "Precio de referencia y quién gana en cada entidad", "Tablero de seguimiento y recordatorios de cierre", "Checklist de documentos por proceso"],
    },
    {
      id: "equipos", nombre: "Equipos comerciales", precio: 149900, sufijo: "/ usuario al mes", nota: "Para aseguradoras, temporales y empresas con fuerza de ventas",
      incluye: ["Todo lo del plan Pyme", "Panorama de tu sector: quién gana, quién compra y cuota de mercado", "Renovaciones próximas: entidades que volverán a contratar en 90 días", "Descarga de listas de prospección (CSV)", "Usuario y clave por comercial (próximamente)", "Reporte semanal para el gerente (próximamente)"],
    },
    {
      id: "pro", nombre: "Pro", precio: null, nota: "Próximamente", proximamente: true,
      incluye: ["Todo lo del plan Pyme", "Análisis del pliego con IA: requisitos, plazos y causales de rechazo", "Bóveda de documentos de tu empresa"],
    },
  ],
};
window.OPORTUNA.waLink = function (texto) {
  const n = window.OPORTUNA.whatsapp;
  return /^\d{10,15}$/.test(n) ? `https://wa.me/${n}?text=${encodeURIComponent(texto || "")}` : null;
};
