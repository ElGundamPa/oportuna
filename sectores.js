/* Sectores con panorama propio. Cada uno define cómo encontrar sus procesos en SECOP II.
   - unspsc: prefijos de codigo_principal_de_categoria (ej. "V1.8413" = servicios de seguros)
   - titulo: patrones (MAYÚSCULAS) que deben aparecer en el nombre del proceso
   - modo: "unspsc_o_titulo" (cualquiera de los dos) | "titulo" (solo por título)
   - renovacionMeses: ciclo típico de recompra, para estimar renovaciones */
window.SECTORES = {
  seguros: {
    nombre: "Seguros y pólizas",
    corto: "seguros",
    descripcion: "Programas de seguros, pólizas de bienes, responsabilidad civil, vida, SOAT y afines.",
    unspsc: ["V1.8413"],
    // Patrones fuertes: evitan contratos de logística o eventos que solo mencionan "póliza"
    titulo: ["PROGRAMA DE SEGUROS", "POLIZAS DE SEGURO", "PÓLIZAS DE SEGURO", "POLIZA DE SEGURO", "PÓLIZA DE SEGURO", "SEGUROS QUE AMPAREN", "SEGURO OBLIGATORIO", "SOAT", "SEGURO DE VIDA", "SEGUROS DE VIDA", "POLIZAS QUE AMPAREN", "PÓLIZAS QUE AMPAREN", "INTERMEDIARIO DE SEGUROS", "CORREDOR DE SEGUROS"],
    excluir: ["LOGISTIC", "LOGÍSTIC"],
    modo: "unspsc_o_titulo",
    renovacionMeses: 12,
    kwRadar: "seguro, poliza, polizas",
  },
  temporales: {
    nombre: "Servicios temporales y suministro de personal",
    corto: "servicios temporales",
    descripcion: "Suministro de personal en misión a través de empresas de servicios temporales.",
    unspsc: [],
    titulo: ["SERVICIOS TEMPORALES", "SUMINISTRO DE PERSONAL", "PERSONAL EN MISION", "PERSONAL EN MISIÓN", "TRABAJADORES EN MISION", "TRABAJADORES EN MISIÓN", "EMPRESA TEMPORAL"],
    modo: "titulo",
    renovacionMeses: 12,
    kwRadar: "servicios temporales, suministro de personal, mision",
  },
};
// Modalidades competitivas, incluidas las de régimen especial "con ofertas" (hospitales, universidades, etc.)
window.MODALIDADES_SECTOR = [
  "Mínima cuantía", "Selección Abreviada de Menor Cuantía", "Seleccion Abreviada Menor Cuantia Sin Manifestacion Interes",
  "Selección abreviada subasta inversa", "Licitación pública", "Licitación pública Obra Publica", "Concurso de méritos abierto",
  "Contratación régimen especial (con ofertas)", "Contratación Directa (con ofertas)",
];
