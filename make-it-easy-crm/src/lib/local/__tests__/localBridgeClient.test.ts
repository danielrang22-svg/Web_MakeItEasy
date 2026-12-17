import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_LOCAL_PROJECTS_ROOT,
  extractCleanLocalPath,
} from "../localBridgeClient";

describe("extractCleanLocalPath", () => {
  it("keeps a clean Windows folder path unchanged", () => {
    const p = "C:\\Users\\USUARIO\\OneDrive\\Documentos\\PROYECTOS\\mie-carnes-mg";
    assert.equal(extractCleanLocalPath(p), p);
  });

  it("extracts Windows path when user pasted a full git clone command", () => {
    const raw =
      'git clone https://github.com/danielmakeiteasy-cyber/mie-carnes-mg.git "C:\\Users\\USUARIO\\OneDrive\\Documentos\\PROYECTOS\\mie-carnes-mg"';
    assert.equal(
      extractCleanLocalPath(raw),
      "C:\\Users\\USUARIO\\OneDrive\\Documentos\\PROYECTOS\\mie-carnes-mg"
    );
  });

  it("strips quotes and trailing slashes from pasted folder paths", () => {
    const raw = '"C:/Users/USUARIO/OneDrive/Documentos/PROYECTOS/mie-carnes-mg/"';
    assert.equal(
      extractCleanLocalPath(raw),
      "C:\\Users\\USUARIO\\OneDrive\\Documentos\\PROYECTOS\\mie-carnes-mg"
    );
  });

  it("infers local project folder from githubRepo when localPath is empty", () => {
    assert.equal(
      extractCleanLocalPath(null, "danielmakeiteasy-cyber/mie-carnes-mg"),
      `${DEFAULT_LOCAL_PROJECTS_ROOT}\\mie-carnes-mg`
    );
  });

  it("resolves bare folder name under DEFAULT_LOCAL_PROJECTS_ROOT", () => {
    assert.equal(
      extractCleanLocalPath("mie-nuevo-cliente"),
      `${DEFAULT_LOCAL_PROJECTS_ROOT}\\mie-nuevo-cliente`
    );
  });
});
