import test from "node:test";
import assert from "node:assert/strict";
import { getProjectAccess, parseDevEmails } from "../proyectoAccess";

test("parseDevEmails normaliza uno o varios correos separados por coma", () => {
  assert.deepEqual(parseDevEmails(null), []);
  assert.deepEqual(parseDevEmails("daniel.makeiteasy@gmail.com"), ["daniel.makeiteasy@gmail.com"]);
  assert.deepEqual(
    parseDevEmails(" Daniel.makeiteasy@gmail.com , cristian.makeiteasy@gmail.com "),
    ["daniel.makeiteasy@gmail.com", "cristian.makeiteasy@gmail.com"]
  );
});

test("CEO/admin siempre tiene acceso editor y ve proyectos propios, de Cristian y compartidos", () => {
  const res = getProjectAccess({
    userEmail: "daniel.makeiteasy@gmail.com",
    userRole: "admin",
    desarrolladorEmail: "cristian.makeiteasy@gmail.com",
  });
  assert.equal(res.canView, true);
  assert.equal(res.canEdit, true);
  assert.equal(res.accessMode, "admin");
  assert.equal(res.isShared, false);
});

test("Cristian ve proyecto de Daniel en solo lectura cuando no está asignado ni delegado", () => {
  const res = getProjectAccess({
    userEmail: "cristian.makeiteasy@gmail.com",
    userRole: "desarrollador",
    desarrolladorEmail: "daniel.makeiteasy@gmail.com",
    activeGrantorEmails: [],
  });
  assert.equal(res.canView, true);
  assert.equal(res.canEdit, false);
  assert.equal(res.accessMode, "readonly");
});

test("Cristian es editor en proyectos compartidos (Daniel + Cristian)", () => {
  const res = getProjectAccess({
    userEmail: "cristian.makeiteasy@gmail.com",
    userRole: "desarrollador",
    desarrolladorEmail: "daniel.makeiteasy@gmail.com, cristian.makeiteasy@gmail.com",
    activeGrantorEmails: [],
  });
  assert.equal(res.canView, true);
  assert.equal(res.canEdit, true);
  assert.equal(res.accessMode, "editor");
  assert.equal(res.isShared, true);
});

test("Cristian pasa a editor delegado en proyectos de Daniel cuando hay delegación por vacaciones", () => {
  const res = getProjectAccess({
    userEmail: "cristian.makeiteasy@gmail.com",
    userRole: "desarrollador",
    desarrolladorEmail: "daniel.makeiteasy@gmail.com",
    activeGrantorEmails: ["daniel.makeiteasy@gmail.com"],
  });
  assert.equal(res.canView, true);
  assert.equal(res.canEdit, true);
  assert.equal(res.accessMode, "delegated");
});
