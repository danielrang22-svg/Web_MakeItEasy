"use client";

import { useEffect, useState } from "react";
import {
  Github,
  GitPullRequest,
  GitBranch,
  GitCommit,
  ExternalLink,
  Loader2,
  RefreshCw,
  Terminal,
  Copy,
  Check,
  FolderPlus,
  FolderOpen,
  Download,
  Link2,
  Plus,
} from "lucide-react";

interface GitHubPanelProps {
  githubRepo: string | null;
  proyectoId?: string;
  localPath?: string | null;
  projectTitle?: string;
  clienteNombre?: string;
  fasesJson?: string | null;
  tituloPropuesta?: string | null;
  onProjectUpdated?: (patch: { githubRepo?: string | null; localPath?: string | null }) => void;
}

export default function GitHubPanel({
  githubRepo,
  proyectoId,
  localPath,
  clienteNombre,
  fasesJson,
  tituloPropuesta,
  onProjectUpdated,
}: GitHubPanelProps) {
  const [activeTab, setActiveTab] = useState<"prs" | "branches" | "commits">("prs");
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [webhookStatus, setWebhookStatus] = useState<{
    active: boolean;
    webhookUrl?: string;
    canManage?: boolean;
    recentEvents?: Array<{ id: string; autorNombre: string; entrada: string; createdAt: string }>;
  } | null>(null);
  const [activatingWebhook, setActivatingWebhook] = useState(false);
  const [webhookMsg, setWebhookMsg] = useState<string | null>(null);

  // Local folder state
  const [localInfo, setLocalInfo] = useState<{
    cloneCommand: string;
    canCreateLocal: boolean;
    localPath: string | null;
  } | null>(null);
  const [copiedClone, setCopiedClone] = useState(false);
  const [copiedPath, setCopiedPath] = useState(false);
  const [cloningLocal, setCloningLocal] = useState(false);
  const [localResult, setLocalResult] = useState<string | null>(null);
  const [showLocalInput, setShowLocalInput] = useState(false);
  const [manualLocalPath, setManualLocalPath] = useState("");
  const [savingLocalPath, setSavingLocalPath] = useState(false);

  // Link / Create GitHub repo state (when !githubRepo)
  const [repoMode, setRepoMode] = useState<"choose" | "link" | "create">("choose");
  const [reposList, setReposList] = useState<Array<{ full_name: string; private: boolean }>>([]);
  const [repoInput, setRepoInput] = useState("");
  const [newRepoPrivate, setNewRepoPrivate] = useState(true);
  const [repoBusy, setRepoBusy] = useState(false);
  const [repoError, setRepoError] = useState<string | null>(null);

  const effectiveLocalPath = localPath || localInfo?.localPath || null;

  const fetchWebhookStatus = async () => {
    if (!proyectoId) return;
    try {
      const res = await fetch(`/api/proyectos/${proyectoId}/github-webhook`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setWebhookStatus(json);
      }
    } catch {
      // ignore transient errors
    }
  };

  const fetchData = async (silent = false) => {
    if (!githubRepo) return;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/github?repo=${githubRepo}&type=${activeTab}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error fetching GitHub");
      setData(json);
      setLastUpdated(new Date().toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    } catch (e: unknown) {
      if (!silent) setError(e instanceof Error ? e.message : "Error cargando GitHub");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void fetchData();
    void fetchWebhookStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [githubRepo, activeTab, proyectoId]);

  useEffect(() => {
    if (!githubRepo) return;
    const tick = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      void fetchData(true);
      void fetchWebhookStatus();
    };
    const interval = setInterval(tick, 15000);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [githubRepo, activeTab, proyectoId]);

  const handleActivateWebhook = async () => {
    if (!proyectoId) return;
    setActivatingWebhook(true);
    setWebhookMsg(null);
    try {
      const res = await fetch(`/api/proyectos/${proyectoId}/github-webhook`, { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "No se pudo activar el webhook");
      setWebhookMsg(json.alreadyExists ? "Webhook ya estaba activo." : "Webhook activado correctamente.");
      await fetchWebhookStatus();
    } catch (e: unknown) {
      setWebhookMsg(e instanceof Error ? e.message : "Error activando webhook");
    } finally {
      setActivatingWebhook(false);
    }
  };

  useEffect(() => {
    if (!proyectoId) return;
    fetch(`/api/proyectos/${proyectoId}/local-init`)
      .then((r) => (r.ok ? r.json() : null))
      .then((info) => {
        if (info) {
          setLocalInfo({
            cloneCommand: info.cloneCommand || "",
            canCreateLocal: Boolean(info.canCreateLocal),
            localPath: info.localPath || null,
          });
        }
      })
      .catch(() => {});
  }, [proyectoId, githubRepo, localPath]);

  const loadUserRepos = () => {
    fetch("/api/github/repos")
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        if (Array.isArray(list)) setReposList(list);
      })
      .catch(() => {});
  };

  const handleCopyClone = () => {
    if (!localInfo?.cloneCommand) return;
    navigator.clipboard.writeText(localInfo.cloneCommand);
    setCopiedClone(true);
    setTimeout(() => setCopiedClone(false), 2000);
  };

  const handleCopyPath = () => {
    if (!effectiveLocalPath) return;
    navigator.clipboard.writeText(effectiveLocalPath);
    setCopiedPath(true);
    setTimeout(() => setCopiedPath(false), 2000);
  };

  const handleCreateLocalFolder = async () => {
    if (!proyectoId) return;
    setCloningLocal(true);
    setLocalResult(null);
    try {
      const res = await fetch(`/api/proyectos/${proyectoId}/local-init`, { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Error al clonar");
      setLocalResult(json.alreadyExists ? `Ya existe en ${json.localPath}` : `Clonado en ${json.localPath}`);
      onProjectUpdated?.({ localPath: json.localPath });
    } catch (e: unknown) {
      setLocalResult(e instanceof Error ? e.message : "Error al clonar");
    } finally {
      setCloningLocal(false);
    }
  };

  const handleSaveManualLocalPath = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proyectoId || !manualLocalPath.trim()) return;
    setSavingLocalPath(true);
    try {
      const res = await fetch(`/api/proyectos/${proyectoId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ localPath: manualLocalPath.trim() }),
      });
      if (!res.ok) throw new Error("No se pudo guardar la ruta");
      onProjectUpdated?.({ localPath: manualLocalPath.trim() });
      setShowLocalInput(false);
      setManualLocalPath("");
    } catch (e: unknown) {
      setLocalResult(e instanceof Error ? e.message : "Error guardando ruta");
    } finally {
      setSavingLocalPath(false);
    }
  };

  const handleLinkOrCreateRepo = async (mode: "link" | "create") => {
    if (!proyectoId) return;
    setRepoBusy(true);
    setRepoError(null);
    try {
      let body: Record<string, unknown>;
      if (mode === "link") {
        let fullName = repoInput.trim();
        const urlMatch = fullName.match(/github\.com\/([^/]+)\/([^/\s#?.]+)/i);
        const sshMatch = fullName.match(/github\.com:([^/]+)\/([^/\s#?.]+)/i);
        if (urlMatch) fullName = `${urlMatch[1]}/${urlMatch[2]}`;
        else if (sshMatch) fullName = `${sshMatch[1]}/${sshMatch[2]}`;
        fullName = fullName.replace(/\.git$/i, "");
        if (!fullName.includes("/")) {
          throw new Error("Ingresa el repo como usuario/repositorio o URL de GitHub.");
        }
        body = { action: "link", fullName };
      } else {
        const base = (clienteNombre || "proyecto").toLowerCase().replace(/[^a-z0-9]+/g, "-");
        body = {
          nombre: `mie-${base}`,
          descripcion: `Make It Easy CRM: ${tituloPropuesta || clienteNombre || "Proyecto"}`,
          privado: newRepoPrivate,
          fasesJson,
          tituloPropuesta,
        };
      }

      const res = await fetch("/api/github/repos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.full_name) {
        throw new Error(json.error || "Error configurando repositorio en GitHub.");
      }

      await fetch(`/api/proyectos/${proyectoId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ githubRepo: json.full_name }),
      });

      await fetch(`/api/proyectos/${proyectoId}/sync-plan`, { method: "POST" }).catch(() => {});
      onProjectUpdated?.({ githubRepo: json.full_name });
      setRepoMode("choose");
    } catch (e: unknown) {
      setRepoError(e instanceof Error ? e.message : "Error configurando GitHub");
    } finally {
      setRepoBusy(false);
    }
  };

  const renderLocalSection = () => (
    <div className="p-4 border-b border-border bg-muted/10 space-y-2.5 text-xs">
      {effectiveLocalPath ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FolderOpen size={14} className="text-emerald-500 shrink-0" />
            <span className="font-bold text-foreground shrink-0">Carpeta local:</span>
            <code className="text-[11px] text-muted-foreground break-all">{effectiveLocalPath}</code>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyPath}
              className="px-2.5 py-1 rounded-lg bg-card border border-border hover:bg-muted text-[11px] font-bold flex items-center gap-1"
            >
              {copiedPath ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
              {copiedPath ? "Copiada" : "Copiar ruta"}
            </button>
            <a
              href={`vscode://file/${effectiveLocalPath.replace(/\\/g, "/")}`}
              className="px-2.5 py-1 rounded-lg bg-mie-primary/15 text-mie-primary hover:bg-mie-primary/25 text-[11px] font-bold flex items-center gap-1"
            >
              <ExternalLink size={12} /> Abrir en VS Code
            </a>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-muted-foreground font-medium">
              ¿Ya existe la carpeta en local o deseas crearla?
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowLocalInput((v) => !v)}
                className="px-2.5 py-1 rounded-lg bg-card border border-border hover:bg-muted text-[11px] font-bold flex items-center gap-1"
              >
                <FolderOpen size={12} /> Ya existe (pegar ruta)
              </button>
              {githubRepo && localInfo?.canCreateLocal && (
                <button
                  type="button"
                  onClick={() => void handleCreateLocalFolder()}
                  disabled={cloningLocal}
                  className="px-2.5 py-1 rounded-lg bg-mie-primary text-white hover:bg-mie-primary/90 text-[11px] font-bold flex items-center gap-1"
                >
                  {cloningLocal ? <Loader2 size={12} className="animate-spin" /> : <FolderPlus size={12} />}
                  Crear carpeta local
                </button>
              )}
              {githubRepo && proyectoId && (
                <a
                  href={`/api/proyectos/${proyectoId}/local-init?format=bat`}
                  className="px-2.5 py-1 rounded-lg bg-card border border-border hover:bg-muted text-[11px] font-bold flex items-center gap-1"
                >
                  <Download size={12} /> Descargar .bat
                </a>
              )}
            </div>
          </div>

          {showLocalInput && (
            <form onSubmit={handleSaveManualLocalPath} className="flex flex-col sm:flex-row gap-2 pt-1">
              <input
                type="text"
                required
                value={manualLocalPath}
                onChange={(e) => setManualLocalPath(e.target.value)}
                placeholder="Ej: C:\Users\USUARIO\OneDrive\Documentos\PROYECTOS\MiProyecto"
                className="flex-1 px-3 py-1.5 rounded-lg bg-background border border-border text-xs outline-none focus:ring-1 focus:ring-mie-primary"
              />
              <button
                type="submit"
                disabled={savingLocalPath}
                className="px-3 py-1.5 rounded-lg bg-mie-primary text-white text-xs font-bold hover:bg-mie-primary/90"
              >
                {savingLocalPath ? "Guardando..." : "Guardar ruta"}
              </button>
            </form>
          )}
        </div>
      )}

      {githubRepo && localInfo?.cloneCommand && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/50">
          <div className="flex items-center gap-2 min-w-0">
            <Terminal size={12} className="text-muted-foreground shrink-0" />
            <code className="text-[11px] text-muted-foreground truncate">{localInfo.cloneCommand}</code>
          </div>
          <button
            type="button"
            onClick={handleCopyClone}
            className="px-2.5 py-1 rounded-lg bg-card border border-border hover:bg-muted text-[11px] font-bold flex items-center gap-1 shrink-0"
          >
            {copiedClone ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
            {copiedClone ? "Copiado" : "Copiar clone"}
          </button>
        </div>
      )}

      {localResult && <p className="text-[11px] text-muted-foreground">{localResult}</p>}
    </div>
  );

  if (!githubRepo) {
    return (
      <div className="bg-card ring-1 ring-border rounded-2xl overflow-hidden shadow-sm">
        {renderLocalSection()}
        <div className="p-6 text-center space-y-4">
          <Github size={40} className="mx-auto text-muted-foreground opacity-40" />
          <div>
            <p className="font-bold text-foreground text-sm">¿Ya existe repositorio en GitHub para este proyecto?</p>
            <p className="text-xs text-muted-foreground mt-1">
              Elige si deseas vincular un repositorio existente o crear uno nuevo.
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRepoMode("link");
                loadUserRepos();
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${
                repoMode === "link"
                  ? "bg-mie-primary/15 border-mie-primary text-mie-primary"
                  : "border-border hover:bg-muted"
              }`}
            >
              <Link2 size={14} /> Ya existe (Vincular)
            </button>
            <button
              type="button"
              onClick={() => setRepoMode("create")}
              className={`px-4 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${
                repoMode === "create"
                  ? "bg-mie-primary/15 border-mie-primary text-mie-primary"
                  : "border-border hover:bg-muted"
              }`}
            >
              <Plus size={14} /> Crear Repo Nuevo
            </button>
          </div>

          {repoMode === "link" && (
            <div className="max-w-md mx-auto text-left space-y-3 pt-2 border-t border-border">
              {reposList.length > 0 && (
                <div>
                  <label className="block text-[11px] font-bold uppercase text-muted-foreground mb-1">
                    Tus repositorios en GitHub
                  </label>
                  <select
                    value={reposList.some((r) => r.full_name === repoInput) ? repoInput : ""}
                    onChange={(e) => setRepoInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-background border border-border text-xs outline-none"
                  >
                    <option value="">Selecciona un repositorio...</option>
                    {reposList.map((r) => (
                      <option key={r.full_name} value={r.full_name}>
                        {r.full_name} {r.private ? "🔒" : "🌐"}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-[11px] font-bold uppercase text-muted-foreground mb-1">
                  O ingresa usuario/repositorio o URL
                </label>
                <input
                  type="text"
                  value={repoInput}
                  onChange={(e) => setRepoInput(e.target.value)}
                  placeholder="Ej: danielrang22-svg/MiProyecto"
                  className="w-full px-3 py-2 rounded-xl bg-background border border-border text-xs outline-none"
                />
              </div>
              <button
                type="button"
                disabled={repoBusy || !repoInput.trim()}
                onClick={() => void handleLinkOrCreateRepo("link")}
                className="w-full py-2 rounded-xl bg-mie-primary text-white text-xs font-bold hover:bg-mie-primary/90 disabled:opacity-50"
              >
                {repoBusy ? "Vinculando..." : "Vincular Repositorio y Webhook"}
              </button>
            </div>
          )}

          {repoMode === "create" && (
            <div className="max-w-md mx-auto text-left space-y-3 pt-2 border-t border-border">
              <div className="text-xs text-muted-foreground">
                Se creará{" "}
                <strong className="text-foreground">
                  mie-{(clienteNombre || "proyecto").toLowerCase().replace(/[^a-z0-9]+/g, "-")}
                </strong>{" "}
                con webhook y <code className="text-foreground">_BLUEPRINT/PLAN_DE_TRABAJO.md</code>.
              </div>
              <select
                value={newRepoPrivate ? "private" : "public"}
                onChange={(e) => setNewRepoPrivate(e.target.value === "private")}
                className="w-full px-3 py-2 rounded-xl bg-background border border-border text-xs outline-none"
              >
                <option value="private">🔒 Privado</option>
                <option value="public">🌐 Público</option>
              </select>
              <button
                type="button"
                disabled={repoBusy}
                onClick={() => void handleLinkOrCreateRepo("create")}
                className="w-full py-2 rounded-xl bg-mie-primary text-white text-xs font-bold hover:bg-mie-primary/90 disabled:opacity-50"
              >
                {repoBusy ? "Creando..." : "Crear Repositorio en GitHub"}
              </button>
            </div>
          )}

          {repoError && <p className="text-xs text-rose-500">{repoError}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-card ring-1 ring-border rounded-2xl overflow-hidden shadow-sm h-full flex flex-col">
      <div className="p-4 border-b border-border flex items-center justify-between bg-muted/20">
        <div className="flex items-center gap-2 min-w-0">
          <Github size={18} className="shrink-0" />
          <a
            href={`https://github.com/${githubRepo}`}
            target="_blank"
            rel="noreferrer"
            className="font-bold text-sm hover:text-mie-primary truncate flex items-center gap-1.5"
          >
            <span className="truncate">{githubRepo}</span>
            <ExternalLink size={12} className="shrink-0" />
          </a>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 text-[10px] font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            En vivo{lastUpdated ? ` • ${lastUpdated}` : ""}
          </span>
          <button
            onClick={() => {
              void fetchData();
              void fetchWebhookStatus();
            }}
            className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground transition-colors"
            title="Refrescar ahora"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {webhookStatus && (
        <div className="px-4 py-2.5 border-b border-border bg-muted/10 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                webhookStatus.active ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
            <span className="font-semibold text-foreground">
              {webhookStatus.active
                ? "Webhook GitHub → CRM activo (push, PRs y PLAN_DE_TRABAJO.md)"
                : "Webhook GitHub → CRM pendiente de activar"}
            </span>
          </div>
          {!webhookStatus.active && (
            <button
              type="button"
              disabled={activatingWebhook}
              onClick={() => void handleActivateWebhook()}
              className="px-3 py-1 rounded-lg bg-mie-primary text-white text-[11px] font-bold hover:bg-mie-primary/90 disabled:opacity-50"
            >
              {activatingWebhook ? "Activando..." : "Activar Webhook"}
            </button>
          )}
          {webhookMsg && <span className="text-[11px] text-muted-foreground w-full">{webhookMsg}</span>}
          {webhookStatus.recentEvents && webhookStatus.recentEvents.length > 0 && (
            <div className="w-full pt-1.5 mt-1 border-t border-border/50 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Última actividad recibida
              </p>
              {webhookStatus.recentEvents.slice(0, 3).map((ev) => (
                <div key={ev.id} className="text-[11px] text-muted-foreground truncate">
                  <span className="font-semibold text-foreground">{ev.autorNombre}:</span> {ev.entrada}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {renderLocalSection()}

      <div className="flex px-2 pt-2 border-b border-border bg-muted/10 gap-2">
        <button
          onClick={() => setActiveTab("prs")}
          className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold border-b-2 transition-colors ${
            activeTab === "prs"
              ? "border-mie-primary text-mie-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <GitPullRequest size={14} /> Pull Requests
        </button>
        <button
          onClick={() => setActiveTab("branches")}
          className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold border-b-2 transition-colors ${
            activeTab === "branches"
              ? "border-mie-primary text-mie-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <GitBranch size={14} /> Ramas
        </button>
        <button
          onClick={() => setActiveTab("commits")}
          className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold border-b-2 transition-colors ${
            activeTab === "commits"
              ? "border-mie-primary text-mie-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <GitCommit size={14} /> Commits
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
        {loading && data.length === 0 ? (
          <div className="flex items-center justify-center h-full text-muted-foreground">
            <Loader2 size={24} className="animate-spin" />
          </div>
        ) : error ? (
          <div className="text-xs text-red-500 bg-red-50 p-3 rounded-lg text-center">{error}</div>
        ) : data.length === 0 ? (
          <div className="text-center text-xs text-muted-foreground py-8">
            No se encontraron {activeTab}
          </div>
        ) : (
          <div className="space-y-2">
            {activeTab === "prs" &&
              data.map((pr: any) => (
                <a
                  key={pr.id}
                  href={pr.html_url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-start gap-3 p-3 bg-muted/30 hover:bg-muted/50 rounded-xl border border-border transition-colors group"
                >
                  <GitPullRequest
                    size={16}
                    className={
                      pr.state === "open"
                        ? "text-green-500"
                        : pr.merged_at
                        ? "text-purple-500"
                        : "text-red-500"
                    }
                  />
                  <div>
                    <p className="text-xs font-bold text-foreground group-hover:text-mie-primary transition-colors line-clamp-1">
                      {pr.title}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      #{pr.number} by {pr.user?.login} • {pr.state}
                    </p>
                  </div>
                </a>
              ))}

            {activeTab === "branches" &&
              data.map((branch: any) => (
                <div
                  key={branch.name}
                  className="flex items-center gap-3 p-3 bg-muted/30 rounded-xl border border-border"
                >
                  <GitBranch size={14} className="text-muted-foreground" />
                  <div>
                    <p className="text-xs font-bold text-foreground">{branch.name}</p>
                  </div>
                </div>
              ))}

            {activeTab === "commits" &&
              data.map((commit: any) => (
                <a
                  key={commit.sha}
                  href={commit.html_url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-start gap-3 p-3 bg-muted/30 hover:bg-muted/50 rounded-xl border border-border transition-colors group"
                >
                  <div className="w-6 h-6 rounded-full bg-mie-primary/10 flex items-center justify-center flex-shrink-0">
                    <GitCommit size={12} className="text-mie-primary" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-foreground line-clamp-1">
                      {commit.commit?.message}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      {commit.commit?.author?.name} • {commit.sha?.substring(0, 7)}
                    </p>
                  </div>
                </a>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
