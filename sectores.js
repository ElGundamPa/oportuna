/* Sectores con panorama propio. Cada uno define cómo encontrar sus procesos en SECOP II.
   - unspsc: prefijos de codigo_principal_de_categoria (ej. "V1.8413" = servicios de seguros)
   - titulo: patrones (MAYÚSCULAS) que deben aparecer en el nombre del proceso
   - modo: "unspsc_o_titulo" (cualquiera de los dos) | "titulo" (solo por título)
   - renovacionMeses: ciclo típico de recompra, para estimar renovaciones */
window.SECTORES = {
  seguros: {
    nombre: "Seguros y pólizas (programa de seguros)",
    corto: "seguros",
    descripcion: "Programas de seguros de las entidades: pólizas de bienes, responsabilidad civil, vida, SOAT y afines. Es lo que buscan aseguradoras e intermediarios.",
    unspsc: ["V1.8413"],
    // Patrones fuertes: evitan contratos de logística o eventos que solo mencionan "póliza"
    titulo: ["PROGRAMA DE SEGUROS", "POLIZAS DE SEGURO", "PÓLIZAS DE SEGURO", "POLIZA DE SEGURO", "PÓLIZA DE SEGURO", "SEGUROS QUE AMPAREN", "SEGURO OBLIGATORIO", "SOAT", "SEGURO DE VIDA", "SEGUROS DE VIDA", "POLIZAS QUE AMPAREN", "PÓLIZAS QUE AMPAREN", "INTERMEDIARIO DE SEGUROS", "CORREDOR DE SEGUROS"],
    excluir: ["LOGISTIC", "LOGÍSTIC"],
    modo: "unspsc_o_titulo",
    renovacionMeses: 12,
    kwRadar: "seguro, poliza, polizas",
  },
  arl: {
    nombre: "ARL · Riesgos laborales",
    corto: "ARL",
    descripcion: "Procesos en los que las entidades seleccionan la Administradora de Riesgos Laborales (ARL) para sus servidores, trabajadores y contratistas.",
    unspsc: [],
    titulo: ["ADMINISTRADORA DE RIESGOS", "(ARL)", " ARL ", " ARL,", " ARL;", "A.R.L", "AFILIACION A RIESGOS", "AFILIACIÓN A RIESGOS", "SISTEMA GENERAL DE RIESGOS LABORALES"],
    excluir: ["ELEMENTOS", "SUMINISTRO", "DOTACION", "DOTACIÓN", "EXAMENES", "EXÁMENES", "CAPACITACION", "CAPACITACIÓN", "BOTIQUIN", "BOTIQUÍN"],
    modo: "titulo",
    todasModalidades: true,
    renovacionMeses: 12,
    kwRadar: "riesgos laborales, arl",
  },
  intermediarios: {
    nombre: "Intermediarios y corredores de seguros",
    corto: "intermediarios de seguros",
    descripcion: "Procesos para elegir el corredor o intermediario que maneja el programa de seguros de la entidad. Suelen anticipar la licitación de las pólizas.",
    unspsc: [],
    titulo: ["INTERMEDIARIO DE SEGUROS", "INTERMEDIARIOS DE SEGUROS", "CORREDOR DE SEGUROS", "CORREDORES DE SEGUROS", "INTERMEDIACION DE SEGUROS", "INTERMEDIACIÓN DE SEGUROS", "INTERMEDIARIO DEL PROGRAMA DE SEGUROS", "CORREDOR DEL PROGRAMA DE SEGUROS"],
    modo: "titulo",
    todasModalidades: true,
    renovacionMeses: 24,
    kwRadar: "intermediario de seguros, corredor de seguros",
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
