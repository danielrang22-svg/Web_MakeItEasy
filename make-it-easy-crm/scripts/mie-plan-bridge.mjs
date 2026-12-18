#!/usr/bin/env node
/**
 * Make It Easy CRM — Local Blueprint & Project Folder Bridge (Windows Loopback Daemon)
 * Escucha exclusivamente en 127.0.0.1:43115.
 * Fuente única de verdad: <carpeta_proyecto>\_BLUEPRINT\PLAN_DE_TRABAJO.md
 * Sincroniza con CRM + GitHub al clic de "Actualizar Plan", al "Iniciar Proyecto" y cada 5 minutos en background.
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const HOST = "127.0.0.1";
const PORT = Number(process.env.MIE_BRIDGE_PORT || 43115);
const USER_HOME = os.homedir();
const DEFAULT_PROJECTS_ROOT =
  process.env.MIE_PROJECTS_ROOT ||
  path.win32.join(USER_HOME, "OneDrive", "Documentos", "PROYECTOS");
const CONFIG_PATH = path.join(USER_HOME, ".agents", "mie-plan-bridge.json");
const STATE_PATH = path.join(USER_HOME, ".agents", "mie-plan-bridge-state.json");
const SYNC_INTERVAL_MS = 5 * 60 * 1000;

const ALLOWED_ORIGINS = new Set([
  "https://crm.makeiteasycol.com",
  "http://localhost:3000",
  "http://localhost:3005",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:3005",
  "http://127.0.0.1:3011",
]);

const FORBIDDEN_SEGMENTS = new Set([
  ".ssh",
  ".agents",
  ".gemini",
  ".engram",
  ".aws",
  ".gnupg",
  "appdata",
  "ntuser.dat",
]);

let lastAutoSyncAt = null;
let syncInProgress = false;

function normalizeWinPath(p) {
  return path.win32.resolve(p.replace(/\//g, "\\"));
}

export function extractCleanLocalPath(rawInput, githubRepo) {
  let raw = typeof rawInput === "string" ? rawInput.trim() : "";
  if (raw) {
    const winDriveMatch = raw.match(/([A-Za-z]:\\[^"'\r\n<>|?*]+)/);
    if (winDriveMatch && winDriveMatch[1]) {
      raw = winDriveMatch[1].trim();
    } else {
      raw = raw.replace(/^["']+|["']+$/g, "").trim();
    }
  }

  if (!raw && typeof githubRepo === "string" && githubRepo.includes("/")) {
    const repoName = githubRepo.split("/").pop()?.replace(/\.git$/i, "").trim();
    if (repoName) {
      return normalizeWinPath(path.win32.join(DEFAULT_PROJECTS_ROOT, repoName));
    }
  }

  if (!raw) return null;

  if (/^[A-Za-z]:\\/.test(raw) || /^[A-Za-z]:\//.test(raw)) {
    return normalizeWinPath(raw);
  }

  // Nombre de carpeta relativo -> bajo DEFAULT_PROJECTS_ROOT
  const cleanRel = raw.replace(/^[\\/]+/, "");
  if (!cleanRel) return null;
  return normalizeWinPath(path.win32.join(DEFAULT_PROJECTS_ROOT, cleanRel));
}

function assertConfinedProjectPath(resolvedPath) {
  if (!resolvedPath) {
    throw new Error("No se pudo determinar la ruta de la carpeta local del proyecto.");
  }
  const norm = normalizeWinPath(resolvedPath);
  const homeNorm = normalizeWinPath(USER_HOME);
  const rootNorm = normalizeWinPath(DEFAULT_PROJECTS_ROOT);

  const lowerNorm = norm.toLowerCase();
  const lowerHome = homeNorm.toLowerCase();
  const lowerRoot = rootNorm.toLowerCase();

  const insideProjectsRoot =
    lowerNorm === lowerRoot || lowerNorm.startsWith(lowerRoot + "\\");
  const insideUserHome = lowerNorm.startsWith(lowerHome + "\\");

  if (!insideProjectsRoot && !insideUserHome) {
    throw new Error(`Ruta fuera del directorio de usuario permitido: ${norm}`);
  }

  const relFromHome = lowerNorm.slice(lowerHome.length + 1);
  const segments = relFromHome.split("\\").filter(Boolean);
  if (segments.length === 0) {
    throw new Error("No se puede usar la raíz del perfil de usuario como carpeta de proyecto.");
  }
  for (const seg of segments) {
    if (FORBIDDEN_SEGMENTS.has(seg)) {
      throw new Error(`Ruta restringida por seguridad: ${norm}`);
    }
  }
  return norm;
}

async function getGitBranch(dirPath) {
  try {
    if (!fs.existsSync(path.join(dirPath, ".git"))) return undefined;
    const { stdout } = await execFileAsync(
      "git",
      ["-C", dirPath, "rev-parse", "--abbrev-ref", "HEAD"],
      { timeout: 5000, windowsHide: true }
    );
    const branch = stdout.trim();
    if (!branch || branch === "HEAD") return undefined;
    return branch;
  } catch {
    return undefined;
  }
}

function buildFallbackPlanMarkdown(projectTitle = "Nuevo Proyecto") {
  const today = new Date().toISOString().slice(0, 16).replace("T", " ");
  return [
    `# Plan de Trabajo — ${projectTitle}`,
    `Actualizado: ${today} | Sesión: init`,
    "",
    "## FASE 1: Configuración e Inicio",
    "**Objetivo:** Inicializar arquitectura base, entorno y entregables del proyecto.",
    "",
    "| | ID Tarea | Título | Descripción | Módulo | Puntos | Prioridad | Fecha | Estado |",
    "|---|---|---|---|---|---|---|---|---|",
    "| | 1.1 | Configuración inicial | Preparar repositorio, carpeta local y estructura base | Development | 3 | Alta | - | ⬜ Pendiente |",
    "",
    "## Bitácora de cambios",
    `| Fecha | Sesión | Resumen |`,
    `|---|---|---|`,
    `| ${today} | init | Creación inicial de _BLUEPRINT/PLAN_DE_TRABAJO.md |`,
    "",
  ].join("\n");
}

function findPlanFileInDir(dirPath) {
  const blueprintPlan = path.join(dirPath, "_BLUEPRINT", "PLAN_DE_TRABAJO.md");
  if (fs.existsSync(blueprintPlan)) return blueprintPlan;
  const rootPlan = path.join(dirPath, "PLAN_DE_TRABAJO.md");
  if (fs.existsSync(rootPlan)) return rootPlan;
  return null;
}

async function readLocalPlan({ localPath, githubRepo, initialPlanMarkdown, createIfMissing, projectTitle }) {
  const clean = extractCleanLocalPath(localPath, githubRepo);
  let dirPath = assertConfinedProjectPath(clean);

  if (!fs.existsSync(dirPath)) {
    if (!createIfMissing) {
      // Fallback multi-PC: si la ruta guardada pertenece a otro usuario (ej. C:\Users\Daniel\...),
      // buscar automáticamente en el directorio PROYECTOS del equipo actual.
      const candidates = [];
      const baseName = path.win32.basename(dirPath);
      if (baseName) {
        candidates.push(normalizeWinPath(path.win32.join(DEFAULT_PROJECTS_ROOT, baseName)));
      }
      if (typeof githubRepo === "string" && githubRepo.includes("/")) {
        const repoName = githubRepo.split("/").pop()?.replace(/\.git$/i, "").trim();
        if (repoName) {
          candidates.push(normalizeWinPath(path.win32.join(DEFAULT_PROJECTS_ROOT, repoName)));
        }
      }
      const matched = candidates.find((c) => fs.existsSync(c));
      if (matched) {
        dirPath = assertConfinedProjectPath(matched);
      } else {
        const err = new Error(`La carpeta local no existe todavía: ${dirPath}`);
        err.statusCode = 404;
        err.localPath = dirPath;
        throw err;
      }
    } else {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  }

  let planFile = findPlanFileInDir(dirPath);
  let createdPlan = false;

  if (!planFile && createIfMissing) {
    const blueprintDir = path.join(dirPath, "_BLUEPRINT");
    fs.mkdirSync(blueprintDir, { recursive: true });
    planFile = path.join(blueprintDir, "PLAN_DE_TRABAJO.md");
    const content =
      typeof initialPlanMarkdown === "string" && initialPlanMarkdown.trim()
        ? initialPlanMarkdown
        : buildFallbackPlanMarkdown(projectTitle);
    fs.writeFileSync(planFile, content, "utf-8");
    createdPlan = true;
  }

  if (!planFile) {
    const err = new Error(`No se encontró _BLUEPRINT\\PLAN_DE_TRABAJO.md en ${dirPath}`);
    err.statusCode = 404;
    err.localPath = dirPath;
    throw err;
  }

  // Si solo existía PLAN_DE_TRABAJO.md en raíz, asegurar copia canónica en _BLUEPRINT\PLAN_DE_TRABAJO.md
  const canonicalBlueprint = path.join(dirPath, "_BLUEPRINT", "PLAN_DE_TRABAJO.md");
  if (planFile !== canonicalBlueprint && !fs.existsSync(canonicalBlueprint)) {
    fs.mkdirSync(path.dirname(canonicalBlueprint), { recursive: true });
    fs.copyFileSync(planFile, canonicalBlueprint);
    planFile = canonicalBlueprint;
  }

  const markdown = fs.readFileSync(planFile, "utf-8");
  const branch = await getGitBranch(dirPath);

  return {
    ok: true,
    localPath: dirPath,
    planPath: planFile,
    markdown,
    branch,
    createdPlan,
  };
}

async function initProjectFolder({ localPath, githubRepo, initialPlanMarkdown, projectTitle }) {
  const clean = extractCleanLocalPath(localPath, githubRepo);
  const dirPath = assertConfinedProjectPath(clean);

  const validRepo =
    typeof githubRepo === "string" && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(githubRepo.trim())
      ? githubRepo.trim()
      : null;

  let cloned = false;
  const dirExists = fs.existsSync(dirPath);
  const dirEmpty = dirExists ? fs.readdirSync(dirPath).length === 0 : true;

  if ((!dirExists || dirEmpty) && validRepo) {
    fs.mkdirSync(path.dirname(dirPath), { recursive: true });
    try {
      await execFileAsync(
        "git",
        ["clone", `https://github.com/${validRepo}.git`, dirPath],
        { timeout: 45000, windowsHide: true }
      );
      cloned = true;
    } catch {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  } else if (!dirExists) {
    fs.mkdirSync(dirPath, { recursive: true });
  }

  const planResult = await readLocalPlan({
    localPath: dirPath,
    githubRepo: validRepo || undefined,
    initialPlanMarkdown,
    createIfMissing: true,
    projectTitle,
  });

  return {
    ...planResult,
    cloned,
  };
}

async function pickFolderDialog(initialPath) {
  let startDir = DEFAULT_PROJECTS_ROOT;
  if (typeof initialPath === "string" && initialPath.trim()) {
    const candidate = extractCleanLocalPath(initialPath);
    if (candidate) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
        startDir = candidate;
      } else if (fs.existsSync(path.dirname(candidate))) {
        startDir = path.dirname(candidate);
      }
    }
  }
  if (!fs.existsSync(startDir)) {
    fs.mkdirSync(DEFAULT_PROJECTS_ROOT, { recursive: true });
    startDir = DEFAULT_PROJECTS_ROOT;
  }

  const psScript = `
Add-Type -AssemblyName System.Windows.Forms
[System.Windows.Forms.Application]::EnableVisualStyles()
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
$owner.WindowState = [System.Windows.Forms.FormWindowState]::Minimized
$dlg = New-Object System.Windows.Forms.FolderBrowserDialog
$dlg.Description = "Selecciona o crea la carpeta local del proyecto (Make It Easy CRM)"
$dlg.ShowNewFolderButton = $true
$dlg.SelectedPath = $env:MIE_PICKER_START
$res = $dlg.ShowDialog($owner)
$owner.Dispose()
if ($res -eq [System.Windows.Forms.DialogResult]::OK) {
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
  Write-Output $dlg.SelectedPath
}
`;

  const { stdout } = await execFileAsync(
    "powershell.exe",
    ["-NoProfile", "-STA", "-WindowStyle", "Hidden", "-Command", psScript],
    {
      timeout: 180000,
      windowsHide: true,
      env: { ...process.env, MIE_PICKER_START: startDir },
    }
  );

  const picked = stdout.trim();
  if (!picked) {
    return { ok: true, cancelled: true, path: null };
  }
  const confined = assertConfinedProjectPath(picked);
  return { ok: true, cancelled: false, path: confined };
}

function loadBridgeConfig() {
  try {
    if (!fs.existsSync(CONFIG_PATH)) return null;
    const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8"));
    if (!raw?.crmUrl || !raw?.secret) return null;
    return {
      crmUrl: String(raw.crmUrl).replace(/\/+$/, ""),
      secret: String(raw.secret),
    };
  } catch {
    return null;
  }
}

function loadSyncState() {
  try {
    if (!fs.existsSync(STATE_PATH)) return { hashes: {} };
    const parsed = JSON.parse(fs.readFileSync(STATE_PATH, "utf-8"));
    return { hashes: parsed?.hashes && typeof parsed.hashes === "object" ? parsed.hashes : {} };
  } catch {
    return { hashes: {} };
  }
}

function saveSyncState(state) {
  try {
    fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
    fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), "utf-8");
  } catch {
    // ignore state write errors
  }
}

function signHmac(secret, payload) {
  return "sha256=" + crypto.createHmac("sha256", secret).update(payload, "utf-8").digest("hex");
}

function hashContent(markdown, branch) {
  const normalized = markdown.replace(/\r\n/g, "\n");
  return crypto
    .createHash("sha256")
    .update(`${branch || "default"}::${normalized}`, "utf-8")
    .digest("hex");
}

async function syncAllProjectsWithCrm({ force = false } = {}) {
  if (syncInProgress) return { skipped: true, reason: "sync_in_progress" };
  const cfg = loadBridgeConfig();
  if (!cfg) return { skipped: true, reason: "missing_config" };

  syncInProgress = true;
  const results = [];
  try {
    const ts = String(Date.now());
    const listRes = await fetch(`${cfg.crmUrl}/api/proyectos/local-sync`, {
      method: "GET",
      headers: {
        "x-bridge-timestamp": ts,
        "x-bridge-signature": signHmac(cfg.secret, `GET:${ts}`),
      },
    });
    if (!listRes.ok) {
      return { skipped: true, reason: `list_http_${listRes.status}` };
    }
    const listJson = await listRes.json();
    const proyectos = Array.isArray(listJson?.proyectos) ? listJson.proyectos : [];
    const state = loadSyncState();
    let stateChanged = false;

    for (const p of proyectos) {
      if (!p?.id || (!p.localPath && !p.githubRepo)) continue;
      try {
        const localPlan = await readLocalPlan({
          localPath: p.localPath,
          githubRepo: p.githubRepo,
          createIfMissing: false,
        });
        const digest = hashContent(localPlan.markdown, localPlan.branch);
        if (!force && state.hashes[p.id] === digest) {
          continue;
        }

        const payload = JSON.stringify({
          proyectoId: p.id,
          markdown: localPlan.markdown,
          branch: localPlan.branch,
          localPath: localPlan.localPath,
        });

        const postRes = await fetch(`${cfg.crmUrl}/api/proyectos/local-sync`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-bridge-signature": signHmac(cfg.secret, payload),
          },
          body: payload,
        });

        if (postRes.ok) {
          const postData = await postRes.json().catch(() => ({}));
          state.hashes[p.id] = digest;
          stateChanged = true;
          results.push({
            proyectoId: p.id,
            titulo: p.titulo,
            branch: localPlan.branch,
            phasesSynced: postData.phasesSynced,
            tasksSynced: postData.tasksSynced,
            githubSynced: postData.githubSynced,
          });
        }
      } catch {
        // Proyecto sin carpeta en este equipo o sin PLAN_DE_TRABAJO.md local -> ignorar
      }
    }

    if (stateChanged) saveSyncState(state);
    lastAutoSyncAt = new Date().toISOString();
    return { ok: true, syncedCount: results.length, results, lastAutoSyncAt };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "sync_error" };
  } finally {
    syncInProgress = false;
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > 2 * 1024 * 1024) {
        reject(new Error("Payload demasiado grande"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf-8").trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("JSON inválido"));
      }
    });
    req.on("error", reject);
  });
}

function applyCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin) {
    if (!ALLOWED_ORIGINS.has(origin)) {
      return false;
    }
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Private-Network", "true");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  return true;
}

function sendJson(res, statusCode, data) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  if (!applyCorsHeaders(req, res)) {
    sendJson(res, 403, { ok: false, error: "Origen no autorizado" });
    return;
  }

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }

  const url = new URL(req.url || "/", `http://${HOST}:${PORT}`);

  try {
    if (req.method === "GET" && url.pathname === "/health") {
      sendJson(res, 200, {
        ok: true,
        version: "1.0.0",
        projectsRoot: DEFAULT_PROJECTS_ROOT,
        autoSyncIntervalMinutes: 5,
        lastAutoSyncAt,
      });
      return;
    }

    if (req.method === "POST" && url.pathname === "/pick-folder") {
      const body = await readJsonBody(req);
      const picked = await pickFolderDialog(body.initialPath);
      sendJson(res, 200, picked);
      return;
    }

    if (req.method === "POST" && url.pathname === "/read-plan") {
      const body = await readJsonBody(req);
      const result = await readLocalPlan({
        localPath: body.localPath,
        githubRepo: body.githubRepo,
        initialPlanMarkdown: body.initialPlanMarkdown,
        createIfMissing: Boolean(body.createIfMissing),
        projectTitle: body.projectTitle,
      });
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "POST" && url.pathname === "/init-project") {
      const body = await readJsonBody(req);
      const result = await initProjectFolder({
        localPath: body.localPath,
        githubRepo: body.githubRepo,
        initialPlanMarkdown: body.initialPlanMarkdown,
        projectTitle: body.projectTitle,
      });
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "POST" && url.pathname === "/sync-now") {
      const body = await readJsonBody(req);
      const result = await syncAllProjectsWithCrm({ force: Boolean(body.force) });
      sendJson(res, 200, result);
      return;
    }

    sendJson(res, 404, { ok: false, error: "Ruta no encontrada" });
  } catch (err) {
    const statusCode =
      err && typeof err === "object" && typeof err.statusCode === "number" ? err.statusCode : 400;
    sendJson(res, statusCode, {
      ok: false,
      error: err instanceof Error ? err.message : "Error en puente local",
      localPath: err && typeof err === "object" ? err.localPath : undefined,
    });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[mie-plan-bridge] Activo en http://${HOST}:${PORT} (raíz: ${DEFAULT_PROJECTS_ROOT})`);
  setTimeout(() => void syncAllProjectsWithCrm({ force: false }), 3000);
  setInterval(() => void syncAllProjectsWithCrm({ force: false }), SYNC_INTERVAL_MS);
});
