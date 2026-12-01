import test from "node:test";
import assert from "node:assert/strict";
import { haversineMeters, nameSimilarity, pickBestMatch, type GooglePlace } from "../places";
import { normalizePhoneCO, prettyPhone } from "../phone";

function place(overrides: Partial<GooglePlace>): GooglePlace {
  return {
    placeId: "p1",
    name: "Dentales Estudio",
    address: "Cl. 46 #13-26, Bogotá",
    phone: "+573103229348",
    website: "",
    rating: 4.8,
    reviews: 12,
    lat: 4.6333251,
    lng: -74.0664938,
    ...overrides,
  };
}

test("normaliza teléfonos colombianos a +57", () => {
  assert.equal(normalizePhoneCO("310 3229348"), "+573103229348");
  assert.equal(normalizePhoneCO("+57 310 322 9348"), "+573103229348");
  assert.equal(normalizePhoneCO("573103229348"), "+573103229348");
  assert.equal(normalizePhoneCO("601 555 1234"), "+576015551234");
  assert.equal(normalizePhoneCO("(601) 555-1234"), "+576015551234");
  assert.equal(normalizePhoneCO(""), "");
});

test("formatea el teléfono para mostrarlo", () => {
  assert.equal(prettyPhone("+573103229348"), "+57 310 322 9348");
  assert.equal(prettyPhone("texto"), "texto");
});

test("distancia Haversine razonable", () => {
  const meters = haversineMeters(4.6333251, -74.0664938, 4.6333251, -74.0664938);
  assert.equal(meters, 0);
  const block = haversineMeters(4.6333, -74.0665, 4.6334, -74.0665);
  assert.ok(block > 5 && block < 20, `esperaba ~11 m, llegó ${block}`);
});

test("similitud de nombres", () => {
  assert.ok(nameSimilarity("Dentales Estudio", "Dentales Estudio") === 1);
  assert.ok(nameSimilarity("Dentales Estudio", "Clínica Dental Estudio") >= 0.4);
  assert.ok(nameSimilarity("Dentales Estudio", "Panadería La Espiga") < 0.2);
});

test("acepta el negocio correcto a menos de 50 m", () => {
  const match = pickBestMatch(
    { name: "Dentales Estudio", lat: 4.6333251, lng: -74.0664938 },
    [
      place({}),
      place({ placeId: "p2", name: "Panadería La Espiga", lat: 4.6334, lng: -74.0665 }),
    ]
  );
  assert.equal(match.status, "matched");
  assert.equal(match.place?.placeId, "p1");
});

test("descarta un homónimo lejano", () => {
  const match = pickBestMatch(
    { name: "Dentales Estudio", lat: 4.6333251, lng: -74.0664938 },
    [place({ lat: 4.65, lng: -74.08 })]
  );
  assert.equal(match.status, "none");
  assert.equal(match.place, null);
});

test("marca ambiguo cuando dos candidatos empatan", () => {
  const match = pickBestMatch(
    { name: "Dentales Estudio", lat: 4.6333251, lng: -74.0664938 },
    [
      place({ placeId: "a" }),
      place({ placeId: "b", lat: 4.63333, lng: -74.0665 }),
    ]
  );
  assert.equal(match.status, "ambiguous");
  assert.equal(match.place, null);
});

test("sin coordenadas exige nombre muy parecido", () => {
  const good = pickBestMatch({ name: "Dentales Estudio", lat: null, lng: null }, [place({})]);
  assert.equal(good.status, "matched");

  const bad = pickBestMatch({ name: "Dentales Estudio", lat: null, lng: null }, [
    place({ name: "Dental Supply Store" }),
  ]);
  assert.equal(bad.status, "none");
});

test("caso real: razón social larga de Google a 8 m", () => {
  const match = pickBestMatch(
    { name: "Dentales Estudio", lat: 4.6333251, lng: -74.0664938 },
    [
      place({
        placeId: "ChIJRzkeB2-bP44RK9U1TD1jfFs",
        name: "DENTALES ESTUDIO TATIANA SIMANCA ROA KOMET BRASSELER",
        address: "Cl. 46 # 13 - 26, Bogotá, Colombia",
        phone: "+573103229348",
        lat: 4.6333953,
        lng: -74.0665133,
      }),
    ]
  );
  assert.equal(match.status, "matched");
  assert.equal(match.place?.phone, "+573103229348");
  assert.ok(match.nameScore >= 0.6);
});
