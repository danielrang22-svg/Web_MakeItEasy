import { formatCurrency } from "@/lib/constants";
import { SIGNATURE_ASSETS } from "./signatureAssets";

export type TipoDocumentoLegal = "CONTRATO_Y_NDA" | "CONTRATO" | "NDA" | "OTROSI";
export type EntidadFirmante = "VIBRAND" | "MAKE_IT_EASY";

export interface EntidadLegalConfig {
  id: EntidadFirmante;
  razonSocial: string;
  marcaComercial: string;
  nit: string;
  representante: string;
  cedula: string;
  cargo: string;
  firmaImg: string;
  etiqueta: string;
}

export const ENTIDADES_LEGALES: Record<EntidadFirmante, EntidadLegalConfig> = {
  VIBRAND: {
    id: "VIBRAND",
    razonSocial: "VIBRAND COL S.A.S.",
    marcaComercial: "MAKE IT EASY · VIBRAND COL S.A.S.",
    nit: "901.954.463",
    representante: "Aleida López",
    cedula: "37.695.799",
    cargo: "Representante Legal",
    firmaImg: SIGNATURE_ASSETS.aleida,
    etiqueta: "Make It Easy / Vibrand Col S.A.S. (Aleida López · C.C. 37.695.799)",
  },
  MAKE_IT_EASY: {
    id: "MAKE_IT_EASY",
    razonSocial: "MAKE IT EASY S.A.S.",
    marcaComercial: "MAKE IT EASY S.A.S.",
    nit: "901.452.731-2",
    representante: "Daniel Rangel",
    cedula: "",
    cargo: "Representante Legal",
    firmaImg: SIGNATURE_ASSETS.daniel,
    etiqueta: "Solo Make It Easy S.A.S. (Daniel Rangel)",
  },
};

export interface ContractTemplateData {
  codigo: string;
  empresaNombre: string;
  contactoNombre: string;
  tituloPropuesta: string;
  totalProyectoCore: number;
  feeMensual: number;
  feeMensualIncluye?: string | null;
  moneda: string;
  trmAplicada: number;
  condicionesPago?: string | null;
  fasesJson?: string | null;
  tipo?: TipoDocumentoLegal;
  entidadFirmante?: EntidadFirmante;
}

function getProviderPartyClause(entidad: EntidadLegalConfig): string {
  const cedulaText = entidad.cedula ? `, identificada con C.C. **${entidad.cedula}**` : "";
  if (entidad.id === "VIBRAND") {
    return `**${entidad.razonSocial}**, sociedad comercial legalmente constituida e identificada con NIT **${entidad.nit}**, operando comercialmente bajo la marca **MAKE IT EASY**, representada legalmente por **${entidad.representante}**${cedulaText}`;
  }
  return `**${entidad.razonSocial}**, sociedad comercial legalmente constituida e identificada con NIT **${entidad.nit}**, representada legalmente por **${entidad.representante}**${cedulaText}`;
}

export function generateNdaSection(data: ContractTemplateData, asStandalone = false): string {
  const entidad = ENTIDADES_LEGALES[data.entidadFirmante || "VIBRAND"];
  const providerClause = getProviderPartyClause(entidad);
  const title = asStandalone
    ? "# ACUERDO DE CONFIDENCIALIDAD Y NO DIVULGACIÓN (NDA)"
    : "# ANEXO 1: ACUERDO DE CONFIDENCIALIDAD Y NO DIVULGACIÓN (NDA)";

  const intro = asStandalone
    ? `Entre los suscritos a saber, por una parte ${providerClause}, en adelante denominada **EL PROVEEDOR**, y por la otra parte la empresa **${data.empresaNombre.toUpperCase()}**, representada por **${data.contactoNombre}**, en adelante denominada **EL CLIENTE**, han convenido celebrar el presente Acuerdo de Confidencialidad y No Divulgación vinculado a la propuesta **${data.codigo}** ("${data.tituloPropuesta}"), el cual se regirá por las siguientes cláusulas:`
    : `Como parte integral del contrato vinculado a la propuesta **${data.codigo}** ("${data.tituloPropuesta}"), **${entidad.razonSocial}** (**EL PROVEEDOR**) y **${data.empresaNombre.toUpperCase()}** (**EL CLIENTE**) suscriben el presente Acuerdo de Confidencialidad y No Divulgación bajo las siguientes cláusulas:`;

  return `
${title}

${intro}

---

### CLÁUSULA NDA-1: OBJETO Y ALCANCE DE LA INFORMACIÓN CONFIDENCIAL
Se considera **Información Confidencial** toda información técnica, comercial, financiera, operativa, estratégica, código fuente, arquitecturas de software, automatizaciones, prompts, flujos de trabajo, credenciales de acceso, API keys, bases de datos y datos personales de clientes o usuarios que cualquiera de las partes revele o ponga a disposición de la otra de forma escrita, digital o verbal con ocasión de la evaluación o ejecución del proyecto.

### CLÁUSULA NDA-2: OBLIGACIONES DE RESERVA Y SEGURIDAD
1. **No divulgación:** Las partes se obligan a mantener en estricta reserva la Información Confidencial y a no divulgarla, cederla, comercializarla o compartirla con terceros sin autorización previa y por escrito de la parte reveladora.
2. **Uso limitado:** La Información Confidencial solo podrá utilizarse para el análisis, desarrollo, implementación y soporte del proyecto objeto de la propuesta **${data.codigo}**.
3. **Protección de accesos y datos:** Ambas partes aplicarán medidas razonables de seguridad digital para proteger credenciales, tokens y bases de datos, cumpliendo con la Ley 1581 de 2012 de Protección de Datos Personales de Colombia.

### CLÁUSULA NDA-3: EXCEPCIONES
No será considerada Información Confidencial aquella que: (a) sea o llegue a ser de dominio público sin incumplimiento de este acuerdo; (b) hubiera sido conocida legítimamente por la parte receptora antes de su entrega; o (c) deba ser revelada por orden judicial o autoridad competente, caso en el cual se notificará previamente a la otra parte en la medida en que la ley lo permita.

### CLÁUSULA NDA-4: VIGENCIA, DEVOLUCIÓN Y LEY APLICABLE
Las obligaciones de confidencialidad permanecerán vigentes durante toda la relación comercial y por un término adicional de **tres (3) años** contados a partir de la terminación del proyecto o de la última entrega de información. A solicitud escrita de cualquiera de las partes, la parte receptora devolverá o destruirá las copias y credenciales compartidas. Este acuerdo se rige por las leyes de la República de Colombia y se perfecciona mediante firma electrónica en pantalla conforme a la Ley 527 de 1999 y el Decreto 2364 de 2012.
`.trim();
}

export function generateOtrosiSection(data: ContractTemplateData): string {
  const entidad = ENTIDADES_LEGALES[data.entidadFirmante || "VIBRAND"];
  const providerClause = getProviderPartyClause(entidad);
  const totalFormatted = formatCurrency(data.totalProyectoCore, data.moneda);

  return `
# OTROSÍ MODIFICATORIO / ADICIONAL AL CONTRATO

Entre los suscritos, por una parte ${providerClause}, en adelante **EL PROVEEDOR**, y por la otra parte **${data.empresaNombre.toUpperCase()}**, representada por **${data.contactoNombre}**, en adelante **EL CLIENTE**, acuerdan suscribir el presente **OTROSÍ** al contrato vinculado a la propuesta **${data.codigo}** ("${data.tituloPropuesta}"), el cual se regirá por las siguientes modificaciones y/o adiciones:

---

### CLÁUSULA 1: ALCANCE Y MODIFICACIONES ACORDADAS
Se adicionan o ajustan las siguientes condiciones al contrato principal previamente suscrito:

${data.condicionesPago?.trim() || "1. Alcance adicional / ajustes definidos entre las partes para la ejecución del proyecto."}

### CLÁUSULA 2: VALOR DE REFERENCIA Y VIGENCIA
- Valor base de referencia del proyecto: **${totalFormatted} ${data.moneda}**.
- Las demás cláusulas, términos, confidencialidad (NDA) y condiciones del contrato principal permanecen vigentes e inalteradas en todo lo que no haya sido expresamente modificado por este Otrosí.
- Este documento se perfecciona mediante firma electrónica conforme a la Ley 527 de 1999 y el Decreto 2364 de 2012.
`.trim();
}

export function generateStandardContract(data: ContractTemplateData): string {
  const tipo: TipoDocumentoLegal = data.tipo || "CONTRATO_Y_NDA";
  const entidad = ENTIDADES_LEGALES[data.entidadFirmante || "VIBRAND"];

  if (tipo === "NDA") {
    return generateNdaSection(data, true);
  }
  if (tipo === "OTROSI") {
    return generateOtrosiSection(data);
  }

  let phasesText = "";
  try {
    if (data.fasesJson) {
      const fases = JSON.parse(data.fasesJson);
      if (Array.isArray(fases) && fases.length > 0) {
        phasesText = fases
          .map((f: Record<string, unknown>, idx: number) => {
            const nombre = String(f.nombre || f.titulo || "Fase");
            const descripcion = String(f.descripcion || "Sin descripción");
            const costo = String(f.costo || f.precio || "");
            return `${idx + 1}. **${nombre}**\n   - Descripción: ${descripcion}\n   - Valor/Porcentaje: ${costo}`;
          })
          .join("\n\n");
      }
    }
  } catch (e) {
    console.error("Error parsing fasesJson for contract:", e);
  }

  if (!phasesText) {
    phasesText = "Detalles de fases según propuesta adjunta.";
  }

  const trmText =
    data.moneda === "USD" && data.trmAplicada > 1
      ? `(TRM aplicada de conversión: ${formatCurrency(data.trmAplicada, "COP")} por USD)`
      : "";

  const totalFormatted = formatCurrency(data.totalProyectoCore, data.moneda);
  const supportFormatted = formatCurrency(data.feeMensual, data.moneda);
  const providerClause = getProviderPartyClause(entidad);

  const contratoBase = `
# CONTRATO DE PRESTACIÓN DE SERVICIOS DE DESARROLLO TECNOLÓGICO

Entre los suscritos a saber, por una parte ${providerClause}, en adelante denominada **EL PROVEEDOR**, y por la otra parte la empresa **${data.empresaNombre.toUpperCase()}**, representada por **${data.contactoNombre}**, quien para efectos del presente contrato se denominará **EL CLIENTE**, se ha convenido celebrar el presente contrato de prestación de servicios tecnológicos, el cual se regirá por las siguientes cláusulas:

---

### CLÁUSULA PRIMERA: OBJETO DEL CONTRATO
**EL PROVEEDOR** se obliga a prestar a **EL CLIENTE** los servicios de consultoría, diseño, desarrollo e implementación tecnológica descritos en la propuesta comercial vinculada a la cotización **${data.codigo}**, titulada:
**"${data.tituloPropuesta}"**

#### DESCRIPCIÓN DE LAS FASES DEL PROYECTO:
${phasesText}

---

### CLÁUSULA SEGUNDA: VALOR Y FORMA DE PAGO
El valor total por la ejecución de los servicios core del proyecto es de **${totalFormatted}** ${data.moneda} ${trmText}.

**Condiciones y plazos de pago pactados:**
${data.condicionesPago || "Por definir en el plan de trabajo del proyecto."}

Cualquier servicio adicional, módulo opcional o requerimiento que no esté contemplado explícitamente en el objeto del contrato será facturado por separado previo acuerdo entre las partes.

---

### CLÁUSULA TERCERA: SOPORTE Y MANTENIMIENTO (MENSUALIDAD)
Una vez entregado y puesto en marcha el proyecto core, **EL CLIENTE** pagará un fee mensual de **${supportFormatted}** ${data.moneda} en concepto de soporte y mantenimiento preventivo y correctivo.
Este soporte incluye:
* ${data.feeMensualIncluye || "Soporte preventivo y correctivo según ANS estándar de Make It Easy."}

---

### CLÁUSULA CUARTA: PROPIEDAD INTELECTUAL Y CONFIDENCIALIDAD
1. **Propiedad Intelectual:** Los derechos patrimoniales de propiedad intelectual del software desarrollado se transferirán a **EL CLIENTE** única y exclusivamente cuando se haya liquidado y pagado la totalidad del valor estipulado en la Cláusula Segunda de este contrato.
2. **Confidencialidad:** Ambas partes se comprometen a guardar absoluta reserva y estricta confidencialidad sobre cualquier información comercial, técnica, operativa, estratégica o de datos personales que conozcan en ejecución de este contrato.

---

### CLÁUSULA QUINTA: VIGENCIA Y TERMINACIÓN
La vigencia de este contrato iniciará a partir de la firma digital del mismo y se mantendrá hasta la entrega formal de los entregables acordados y la liquidación del proyecto. Las obligaciones de soporte y mantenimiento se renovarán automáticamente de forma mensual a menos que alguna de las partes notifique su terminación con un preaviso mínimo de treinta (30) días.

---

### CLÁUSULA SEXTA: FIRMAS Y ACEPTACIÓN DIGITAL
Las partes aceptan que el presente contrato se suscribe mediante firma electrónica simple y trazo manuscrito en pantalla a través de la plataforma de Make It Easy, vinculando el trazo de firma, dirección IP, nombre, identificación y fecha como constancia de aceptación del contenido del mismo conforme a la Ley 527 de 1999 y el Decreto 2364 de 2012 de Colombia.
`.trim();

  if (tipo === "CONTRATO_Y_NDA") {
    return `${contratoBase}\n\n---\n\n${generateNdaSection(data, false)}`;
  }

  return contratoBase;
}
