import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_DRIVE_PARENT_FOLDER_ID,
  PROJECT_DRIVE_SUBFOLDERS,
  buildDriveFolderUrl,
  createProjectDriveStructure,
  extractDriveFolderId,
} from "../googleDrive";

test("usa el parent folder ID esperado y las 9 subcarpetas estándar", () => {
  assert.equal(DEFAULT_DRIVE_PARENT_FOLDER_ID, "1EVgQQhWkD2lTA5IZBjmTWNaGAWXvUzYP");
  for (const required of ["Brief", "Contrato", "Cotizacion", "Disenos", "Imagenes de Referencia"] as const) {
    assert.ok(PROJECT_DRIVE_SUBFOLDERS.includes(required));
  }
  assert.equal(PROJECT_DRIVE_SUBFOLDERS.length, 9);
});

test("extractDriveFolderId extrae IDs desde URLs o IDs directos", () => {
  assert.equal(
    extractDriveFolderId("https://drive.google.com/drive/folders/1EVgQQhWkD2lTA5IZBjmTWNaGAWXvUzYP?usp=sharing"),
    "1EVgQQhWkD2lTA5IZBjmTWNaGAWXvUzYP"
  );
  assert.equal(
    extractDriveFolderId("https://drive.google.com/drive/u/1/folders/abcDEF1234567890"),
    "abcDEF1234567890"
  );
  assert.equal(
    extractDriveFolderId("1EVgQQhWkD2lTA5IZBjmTWNaGAWXvUzYP"),
    "1EVgQQhWkD2lTA5IZBjmTWNaGAWXvUzYP"
  );
  assert.equal(extractDriveFolderId("https://example.com/foo"), null);
  assert.equal(buildDriveFolderUrl("abc123"), "https://drive.google.com/drive/folders/abc123");
});

test("createProjectDriveStructure crea carpeta raíz y subcarpetas vía Drive API", async () => {
  const calls: Array<{ name: string; parents: string[] }> = [];
  const originalFetch = globalThis.fetch;
  let seq = 0;

  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    seq += 1;
    const body = JSON.parse(String(init?.body || "{}")) as { name: string; parents: string[] };
    calls.push(body);
    return new Response(
      JSON.stringify({ id: seq === 1 ? "root_folder_1" : `sub_${seq}`, name: body.name }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;

  try {
    const result = await createProjectDriveStructure("PROY-01 - Demo", {
      accessToken: "test-token",
    });

    assert.equal(result.folderId, "root_folder_1");
    assert.equal(result.folderUrl, "https://drive.google.com/drive/folders/root_folder_1");
    assert.equal(result.subfolders.length, 9);
    assert.deepEqual(calls[0], {
      name: "PROY-01 - Demo",
      mimeType: "application/vnd.google-apps.folder",
      parents: ["1EVgQQhWkD2lTA5IZBjmTWNaGAWXvUzYP"],
    });
    for (let i = 1; i < calls.length; i++) {
      assert.deepEqual(calls[i].parents, ["root_folder_1"]);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});
