import test from "node:test";
import assert from "node:assert/strict";
import { generatePortalToken } from "../token";
import {
  mapEstadoCliente,
  parseEvidencias,
  validateReportePayload,
  validateComentarioPayload,
  checkPortalRateLimit,
} from "../portal";

test("generatePortalToken generates 48-char unique hex tokens", () => {
  const a = generatePortalToken();
  const b = generatePortalToken();
  assert.equal(a.length, 48);
  assert.match(a, /^[a-f0-9]{48}$/);
  assert.notEqual(a, b);
});

test("mapEstadoCliente maps CRM task statuses to client-friendly labels", () => {
  assert.deepEqual(mapEstadoCliente("PENDIENTE"), { label: "Recibido", tone: "pending" });
  assert.deepEqual(mapEstadoCliente("BACKLOG"), { label: "Recibido", tone: "pending" });
  assert.deepEqual(mapEstadoCliente("EN_PROGRESO"), { label: "En proceso", tone: "progress" });
  assert.deepEqual(mapEstadoCliente("REVISION"), { label: "En revisión", tone: "review" });
  assert.deepEqual(mapEstadoCliente("QA"), { label: "En revisión", tone: "review" });
  assert.deepEqual(mapEstadoCliente("COMPLETADO"), { label: "Resuelto", tone: "done" });
});

test("parseEvidencias keeps only safe local upload URLs", () => {
  const json = JSON.stringify([
    "/api/uploads/reportes/abc-123.png",
    "https://evil.example/xss.png",
    "/api/uploads/reportes/../../etc/passwd",
    "/api/uploads/reportes/doc_1.pdf",
  ]);
  assert.deepEqual(parseEvidencias(json), [
    "/api/uploads/reportes/abc-123.png",
    "/api/uploads/reportes/doc_1.pdf",
  ]);
  assert.deepEqual(parseEvidencias("invalid-json"), []);
});

test("validateReportePayload validates bug/ajuste payloads and filters unsafe evidencias", () => {
  const ok = validateReportePayload(
    {
      titulo: "Ajustar botón de WhatsApp en móvil",
      descripcion: "Se corta en pantallas de 360px",
      tipo: "ajuste",
      prioridad: 3,
      reportadoPorNombre: "Laura Pérez",
      reportadoPorEmail: "laura@cliente.co",
      urlReferencia: "/contacto",
      evidencias: ["/api/uploads/reportes/shot1.png", "http://bad.url/a.png"],
    },
    { requireReporterName: true }
  );
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.data.tipo, "ajuste");
    assert.equal(ok.data.prioridad, 3);
    assert.deepEqual(ok.data.evidencias, ["/api/uploads/reportes/shot1.png"]);
  }

  const badTitle = validateReportePayload(
    { titulo: "ab", tipo: "bug", reportadoPorNombre: "Laura" },
    { requireReporterName: true }
  );
  assert.equal(badTitle.ok, false);

  const badEmail = validateReportePayload(
    {
      titulo: "Error en login",
      tipo: "bug",
      reportadoPorNombre: "Laura",
      reportadoPorEmail: "no-es-email",
    },
    { requireReporterName: true }
  );
  assert.equal(badEmail.ok, false);
});

test("validateComentarioPayload validates comment body and author", () => {
  const ok = validateComentarioPayload({
    cuerpo: "Ya probamos y quedó resuelto, gracias.",
    autorNombre: "Carlos Ruiz",
    autorEmail: "carlos@cliente.co",
  });
  assert.equal(ok.ok, true);

  const empty = validateComentarioPayload({ cuerpo: "   ", autorNombre: "Carlos" });
  assert.equal(empty.ok, false);
});

test("checkPortalRateLimit enforces max requests per key", () => {
  const key = `test-key-${Date.now()}`;
  assert.equal(checkPortalRateLimit(key, 2, 60_000), true);
  assert.equal(checkPortalRateLimit(key, 2, 60_000), true);
  assert.equal(checkPortalRateLimit(key, 2, 60_000), false);
});
