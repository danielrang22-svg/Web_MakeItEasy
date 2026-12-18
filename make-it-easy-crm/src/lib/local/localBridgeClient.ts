export const LOCAL_BRIDGE_BASE_URL = "http://127.0.0.1:43115";
export const DEFAULT_LOCAL_PROJECTS_ROOT =
  "C:\\Users\\USUARIO\\OneDrive\\Documentos\\PROYECTOS";

export interface LocalBridgePlanResult {
  ok: true;
  localPath: string;
  planPath: string;
  markdown: string;
  branch?: string;
  createdPlan?: boolean;
  cloned?: boolean;
}

export interface LocalBridgePickFolderResult {
  ok: true;
  cancelled: boolean;
  path: string | null;
}

/**
 * Normaliza cualquier texto guardado en `proyecto.localPath` (incluyendo comandos
 * `git clone ... "C:\Users\..."` o comillas) y, si está vacío, infiere la carpeta
 * dentro de `C:\Users\USUARIO\OneDrive\Documentos\PROYECTOS\<repo>`.
 */
export function extractCleanLocalPath(
  rawInput?: string | null,
  githubRepo?: string | null,
  projectsRoot: string = DEFAULT_LOCAL_PROJECTS_ROOT
): string | null {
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
    const repoName = githubRepo
      .split("/")
      .pop()
      ?.replace(/\.git$/i, "")
      .trim();
    if (repoName) {
      return `${projectsRoot.replace(/[\\/]+$/, "")}\\${repoName}`;
    }
  }

  if (!raw) return null;

  const normalizedSlashes = raw.replace(/\//g, "\\").replace(/\\+$/, "");
  if (/^[A-Za-z]:\\/.test(normalizedSlashes)) {
    return normalizedSlashes;
  }

  return `${projectsRoot.replace(/[\\/]+$/, "")}\\${normalizedSlashes.replace(/^\\+/, "")}`;
}

export async function getLocalBridgeStatus(
  timeoutMs = 1500
): Promise<{ connected: boolean; projectsRoot?: string }> {
  if (typeof window === "undefined") return { connected: false };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${LOCAL_BRIDGE_BASE_URL}/health`, {
      method: "GET",
      signal: controller.signal,
    });
    if (!res.ok) return { connected: false };
    const data = (await res.json()) as { ok?: boolean; projectsRoot?: string };
    return {
      connected: Boolean(data?.ok),
      projectsRoot: typeof data?.projectsRoot === "string" ? data.projectsRoot : undefined,
    };
  } catch {
    return { connected: false };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkLocalBridgeHealth(timeoutMs = 1500): Promise<boolean> {
  const status = await getLocalBridgeStatus(timeoutMs);
  return status.connected;
}

export async function readLocalBlueprintViaBridge(params: {
  localPath?: string | null;
  githubRepo?: string | null;
  initialPlanMarkdown?: string;
  createIfMissing?: boolean;
  projectTitle?: string;
}): Promise<LocalBridgePlanResult | null> {
  if (typeof window === "undefined") return null;
  const resolvedLocalPath = extractCleanLocalPath(params.localPath, params.githubRepo);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${LOCAL_BRIDGE_BASE_URL}/read-plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        localPath: resolvedLocalPath,
        githubRepo: params.githubRepo || undefined,
        initialPlanMarkdown: params.initialPlanMarkdown,
        createIfMissing: Boolean(params.createIfMissing),
        projectTitle: params.projectTitle,
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as LocalBridgePlanResult;
    if (!data?.ok || typeof data.markdown !== "string") return null;
    return data;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function initLocalProjectViaBridge(params: {
  localPath?: string | null;
  githubRepo?: string | null;
  initialPlanMarkdown: string;
  projectTitle?: string;
}): Promise<LocalBridgePlanResult | null> {
  if (typeof window === "undefined") return null;
  const resolvedLocalPath = extractCleanLocalPath(params.localPath, params.githubRepo);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 50000);
  try {
    const res = await fetch(`${LOCAL_BRIDGE_BASE_URL}/init-project`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        localPath: resolvedLocalPath,
        githubRepo: params.githubRepo || undefined,
        initialPlanMarkdown: params.initialPlanMarkdown,
        projectTitle: params.projectTitle,
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as LocalBridgePlanResult;
    if (!data?.ok || typeof data.markdown !== "string") return null;
    return data;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function pickLocalFolderViaBridge(
  initialPath?: string | null
): Promise<LocalBridgePickFolderResult | null> {
  if (typeof window === "undefined") return null;
  const cleanInitial = extractCleanLocalPath(initialPath);
  try {
    const res = await fetch(`${LOCAL_BRIDGE_BASE_URL}/pick-folder`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ initialPath: cleanInitial }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as LocalBridgePickFolderResult;
    if (!data?.ok) return null;
    return data;
  } catch {
    return null;
  }
}
