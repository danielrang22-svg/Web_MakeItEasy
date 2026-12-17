"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Settings, Moon, Sun, Trash2, Download, Database, FileSpreadsheet, Users, Sparkles, Plus, Eye, EyeOff, Check, X, Pencil, Zap, AlertCircle, Lock, ShieldCheck } from "lucide-react";
import { ConfirmDialog, Toast, Modal } from "@/components/ui/SharedUI";
import AiBalanceBanner from "@/components/ajustes/AiBalanceBanner";
import { useLeadsStore } from "@/lib/state/leadsStore";

export default function AjustesPage() {
    const router = useRouter();
    const { leads, loadLeads } = useLeadsStore();
    const [isDark, setIsDark] = useState(true);
    const [showResetConfirm, setShowResetConfirm] = useState(false);
    const [toast, setToast] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);

    // ── AI Connection state ──────────────────────────────────────────
    type AiConnectionRow = {
        id: string; nombre: string; proveedor: string; modelo: string;
        apiKey: string; baseUrl?: string | null; baseUrlEfectiva?: string | null;
        fechaCreacion: string;
    };
    // ── Agent state ──────────────────────────────────────────
    type AgentRow = {
        id: string; nombre: string; descripcion?: string | null; systemPrompt: string;
        proposito: string; activo: boolean; connectionId: string;
        conexion?: AiConnectionRow | null;
        fechaCreacion: string;
    };

    const PROPOSITOS = [
        { value: "cotizaciones", label: "Cotizaciones" },
        { value: "tareas", label: "Tareas" },
        { value: "radar", label: "Radar de clientes" },
        { value: "personalizado", label: "Personalizado" },
    ];

    const PROVEEDORES = [
        { value: "openai",     label: "OpenAI",                        models: ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "gpt-4.1"], baseUrl: "" },
        { value: "deepseek",   label: "DeepSeek",                      models: ["deepseek-chat", "deepseek-reasoner"], baseUrl: "https://api.deepseek.com" },
        { value: "gemini",     label: "Google Gemini",                 models: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"], baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/" },
        { value: "openrouter", label: "OpenRouter",                    models: ["openai/gpt-4o-mini", "google/gemini-2.5-flash", "deepseek/deepseek-chat"], baseUrl: "https://openrouter.ai/api/v1" },
        { value: "custom",     label: "Custom (compatible con OpenAI)", models: [], baseUrl: "" },
        { value: "anthropic",  label: "Anthropic Claude (no disponible)", models: ["claude-3-5-haiku-20241022", "claude-sonnet-4-5"], baseUrl: "" },
    ];
    const PROVEEDOR_COLORS: Record<string, string> = {
        openai:     "bg-emerald-100 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300",
        deepseek:   "bg-blue-100 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300",
        gemini:     "bg-amber-100 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300",
        openrouter: "bg-cyan-100 dark:bg-cyan-900/20 text-cyan-700 dark:text-cyan-300",
        custom:     "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300",
        anthropic:  "bg-orange-100 dark:bg-orange-900/20 text-orange-700 dark:text-orange-300",
    };

    const [aiConfigs, setAiConfigs] = useState<AiConnectionRow[]>([]);
    const [showAiForm, setShowAiForm] = useState(false);
    const [editingAi, setEditingAi] = useState<AiConnectionRow | null>(null);
    const [deletingAi, setDeletingAi] = useState<AiConnectionRow | null>(null);
    const [showApiKey, setShowApiKey] = useState(false);
    const [aiForm, setAiForm] = useState({ nombre: "", proveedor: "openai", modelo: "gpt-4o-mini", apiKey: "", baseUrl: "" });
    const [aiLoading, setAiLoading] = useState(false);
    const [testingAi, setTestingAi] = useState<string | null>(null);
    const [aiStatus, setAiStatus] = useState<Record<string, { ok: boolean; message: string }>>({});

    // Agents state
    const [agents, setAgents] = useState<AgentRow[]>([]);
    const [showAgentForm, setShowAgentForm] = useState(false);
    const [editingAgent, setEditingAgent] = useState<AgentRow | null>(null);
    const [deletingAgent, setDeletingAgent] = useState<AgentRow | null>(null);
    const [agentForm, setAgentForm] = useState({ nombre: "", descripcion: "", proposito: "cotizaciones", systemPrompt: "", connectionId: "", activo: false });
    const [agentLoading, setAgentLoading] = useState(false);

    // Self password change & VPS health
    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [pwLoading, setPwLoading] = useState(false);
    const [health, setHealth] = useState<{
        githubToken: boolean;
        githubWebhookSecret: boolean;
        appUrlConfigured: boolean;
        appUrl: string | null;
        openaiEnvOrDb: boolean;
        pagespeedKey: boolean;
        googlePlacesKey: boolean;
        notifyWebhook: boolean;
        localProjectsDir: boolean;
    } | null>(null);
    // ─────────────────────────────────────────────────────────────

    useEffect(() => {
        loadLeads();
        loadAiConfigs();
        loadAgents();
        fetch("/api/admin/health").then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) setHealth(d); }).catch(() => {});
    }, [loadLeads]);

    async function handleChangeOwnPassword(e: React.FormEvent) {
        e.preventDefault();
        setPwLoading(true);
        try {
            const res = await fetch("/api/auth/password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ currentPassword, newPassword }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setToast({ message: data.error || "Error al cambiar contraseña", type: "error" });
                return;
            }
            setCurrentPassword("");
            setNewPassword("");
            setToast({ message: "Contraseña actualizada correctamente", type: "success" });
        } finally {
            setPwLoading(false);
        }
    }

    async function loadAiConfigs() {
        try {
            const res = await fetch("/api/admin/ai-config");
            if (!res.ok) return;
            const data = await res.json();
            setAiConfigs(Array.isArray(data) ? data : (data.connections ?? []));
        } catch {}
    }

    async function loadAgents() {
        try {
            const res = await fetch("/api/admin/agentes");
            if (res.ok) setAgents(await res.json());
        } catch {}
    }

    function toggleDarkMode() {
        const html = document.documentElement;
        if (html.classList.contains("dark")) {
            html.classList.remove("dark");
            setIsDark(false);
        } else {
            html.classList.add("dark");
            setIsDark(true);
        }
    }

    async function handleResetData() {
        try {
            const res = await fetch("/api/admin/reset", { method: "DELETE" });
            if (res.status === 401) {
                setToast({ message: "Acceso denegado. Solo administradores pueden purgar data.", type: "error" });
                setShowResetConfirm(false);
                return;
            }
            if (!res.ok) throw new Error("API reset error");
            setShowResetConfirm(false);
            setToast({ message: "Base de Datos Purgada. Conservando Usuarios.", type: "info" });
            setTimeout(() => window.location.reload(), 1500);
        } catch (e) {
            setToast({ message: "Error reseteando datos", type: "error" });
        }
    }

    async function fetchAllData() {
        const endpoints = ["leads", "cotizaciones", "proyectos", "ordenes", "productos", "contactos", "empresas", "proveedores"];
        const data: any = {};
        for (const ep of endpoints) {
            try {
                const res = await fetch(`/api/${ep}`);
                if (res.ok) data[ep] = await res.json();
            } catch (e) {
                console.error(`Error fetching ${ep}`, e);
            }
        }
        return data;
    }

    async function handleExportJSON() {
        setToast({ message: "Recopilando datos...", type: "info" });
        const data = await fetchAllData();
        if (Object.keys(data).length === 0) {
            setToast({ message: "No hay datos para exportar", type: "error" });
            return;
        }
        const str = JSON.stringify(data, null, 2);
        const blob = new Blob([str], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `mie-crm-full-backup-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        setToast({ message: "JSON exportado desde BD completa", type: "success" });
    }

    async function handleExportExcel() {
        setToast({ message: "Recopilando datos...", type: "info" });
        const data = await fetchAllData();
        if (Object.keys(data).length === 0) {
            setToast({ message: "No hay datos en BD", type: "error" });
            return;
        }
        
        const XLSX = await import("xlsx");
        const wb = XLSX.utils.book_new();
        
        for (const [key, items] of Object.entries(data)) {
            if (Array.isArray(items) && items.length > 0) {
                const ws = XLSX.utils.json_to_sheet(items);
                XLSX.utils.book_append_sheet(wb, ws, key.charAt(0).toUpperCase() + key.slice(1));
            }
        }
        
        XLSX.writeFile(wb, `mie-crm-full-backup-${new Date().toISOString().slice(0, 10)}.xlsx`);
        setToast({ message: "Excel exportado exitosamente con todas las tablas", type: "success" });
    }

    async function handleSaveAiConfig() {
        setAiLoading(true);
        try {
            if (editingAi) {
                const res = await fetch(`/api/admin/ai-config/${editingAi.id}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(aiForm),
                });
                if (!res.ok) throw new Error("Error al actualizar");
                setToast({ message: "Conexión actualizada", type: "success" });
            } else {
                const res = await fetch("/api/admin/ai-config", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(aiForm),
                });
                if (!res.ok) throw new Error("Error al crear");
                setToast({ message: "Conexión de IA creada", type: "success" });
            }
            setShowAiForm(false);
            setEditingAi(null);
            loadAiConfigs();
            loadAgents(); // Reload agents to get updated connection details
        } catch {
            setToast({ message: "Error guardando conexión", type: "error" });
        } finally {
            setAiLoading(false);
        }
    }

    async function handleDeleteAiConfig() {
        if (!deletingAi) return;
        try {
            await fetch(`/api/admin/ai-config/${deletingAi.id}`, { method: "DELETE" });
            setDeletingAi(null);
            loadAiConfigs();
            loadAgents(); // Reload agents as deleting connection affects them
            setToast({ message: "Conexión eliminada", type: "info" });
        } catch {
            setToast({ message: "Error al eliminar conexión", type: "error" });
        }
    }

    function openCreateAi() {
        setEditingAi(null);
        setAiForm({ nombre: "", proveedor: "openai", modelo: "gpt-4o-mini", apiKey: "", baseUrl: "" });
        setShowAiForm(true);
    }

    function openEditAi(c: AiConnectionRow) {
        setEditingAi(c);
        setAiForm({ nombre: c.nombre, proveedor: c.proveedor, modelo: c.modelo, apiKey: "", baseUrl: c.baseUrl || "" });
        setShowAiForm(true);
    }

    function handleProviderChange(value: string) {
        const provider = PROVEEDORES.find(p => p.value === value);
        setAiForm(f => ({
            ...f,
            proveedor: value,
            modelo: provider?.models[0] ?? f.modelo,
            baseUrl: provider?.baseUrl ?? "",
        }));
    }

    async function handleSaveAgent() {
        setAgentLoading(true);
        try {
            if (editingAgent) {
                const res = await fetch(`/api/admin/agentes/${editingAgent.id}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(agentForm),
                });
                if (!res.ok) throw new Error("Error al actualizar");
                setToast({ message: "Agente actualizado", type: "success" });
            } else {
                const res = await fetch("/api/admin/agentes", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(agentForm),
                });
                if (!res.ok) throw new Error("Error al crear");
                setToast({ message: "Agente de IA creado", type: "success" });
            }
            setShowAgentForm(false);
            setEditingAgent(null);
            loadAgents();
        } catch {
            setToast({ message: "Error guardando agente", type: "error" });
        } finally {
            setAgentLoading(false);
        }
    }

    async function handleActivateAgent(id: string) {
        try {
            const res = await fetch(`/api/admin/agentes/${id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ activo: true }),
            });
            if (!res.ok) throw new Error("Error al activar");
            loadAgents();
            setToast({ message: "Agente activado para su propósito", type: "success" });
        } catch {
            setToast({ message: "Error al activar agente", type: "error" });
        }
    }

    /** Cambia la API de un agente al instante (sin reiniciar nada). */
    async function handleChangeAgentConnection(agentId: string, connectionId: string) {
        const previous = agents;
        const connection = aiConfigs.find(c => c.id === connectionId) ?? null;

        setAgents(prev => prev.map(a =>
            a.id === agentId ? { ...a, connectionId, conexion: connection } : a
        ));

        try {
            const res = await fetch(`/api/admin/agentes/${agentId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ connectionId }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Error al cambiar la API");

            setAgents(prev => prev.map(a => a.id === agentId ? data : a));
            setToast({
                message: `Agente actualizado: ahora usa ${connection?.nombre ?? "otra API"}${connection ? ` (${connection.proveedor}/${connection.modelo})` : ""}`,
                type: "success",
            });
        } catch (err) {
            setAgents(previous);
            setToast({ message: err instanceof Error ? err.message : "Error al cambiar la API", type: "error" });
        }
    }

    async function handleTestConnection(config: AiConnectionRow) {
        setTestingAi(config.id);
        try {
            const res = await fetch(`/api/admin/ai-config/${config.id}/test`, { method: "POST" });
            const data = await res.json().catch(() => ({}));
            if (data.ok) {
                const message = `OK · ${data.latencyMs} ms · ${data.model}`;
                setAiStatus(s => ({ ...s, [config.id]: { ok: true, message } }));
                setToast({ message: `Conexión "${config.nombre}" responde bien (${data.latencyMs} ms)`, type: "success" });
            } else {
                const message = data.error || "La conexión no respondió";
                setAiStatus(s => ({ ...s, [config.id]: { ok: false, message } }));
                setToast({ message: `Error en "${config.nombre}": ${message}`, type: "error" });
            }
        } catch {
            setAiStatus(s => ({ ...s, [config.id]: { ok: false, message: "No se pudo probar la conexión" } }));
            setToast({ message: "No se pudo probar la conexión", type: "error" });
        } finally {
            setTestingAi(null);
        }
    }

    async function handleDeleteAgent() {
        if (!deletingAgent) return;
        try {
            await fetch(`/api/admin/agentes/${deletingAgent.id}`, { method: "DELETE" });
            setDeletingAgent(null);
            loadAgents();
            setToast({ message: "Agente de IA eliminado", type: "info" });
        } catch {
            setToast({ message: "Error al eliminar agente", type: "error" });
        }
    }

    function openCreateAgent() {
        setEditingAgent(null);
        const defaultConn = aiConfigs.length > 0 ? aiConfigs[0].id : "";
        setAgentForm({ nombre: "", descripcion: "", proposito: "cotizaciones", systemPrompt: "", connectionId: defaultConn, activo: false });
        setShowAgentForm(true);
    }

    function openEditAgent(a: AgentRow) {
        setEditingAgent(a);
        setAgentForm({
            nombre: a.nombre,
            descripcion: a.descripcion || "",
            proposito: a.proposito || "personalizado",
            systemPrompt: a.systemPrompt,
            connectionId: a.connectionId,
            activo: a.activo
        });
        setShowAgentForm(true);
    }

    const selectedProveedor = PROVEEDORES.find(p => p.value === aiForm.proveedor);

    return (
        <div className="px-5 pb-32">
            <div className="mt-4 mb-6">
                <h2 className="text-2xl font-bold flex items-center gap-2">
                    <Settings size={24} className="text-mie-secondary" />
                    Ajustes
                </h2>
                <p className="text-muted-foreground text-sm mt-1">
                    Configuración de la aplicación
                </p>
            </div>

            {/* Settings Groups */}
            <div className="space-y-4">
                {/* Appearance */}
                <div className="bg-card ring-1 ring-border rounded-2xl overflow-hidden">
                    <h3 className="px-5 pt-4 pb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Apariencia
                    </h3>
                    <button
                        onClick={toggleDarkMode}
                        className="w-full flex items-center justify-between px-5 py-4 hover:bg-muted/50 transition-colors"
                    >
                        <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center">
                                {isDark ? <Moon size={18} /> : <Sun size={18} />}
                            </div>
                            <div className="text-left">
                                <p className="font-medium text-sm">Modo Oscuro</p>
                                <p className="text-xs text-muted-foreground">
                                    {isDark ? "Activado" : "Desactivado"}
                                </p>
                            </div>
                        </div>
                        <div
                            className={`w-12 h-7 rounded-full p-1 transition-colors ${isDark ? "bg-mie-primary" : "bg-muted"
                                }`}
                        >
                            <div
                                className={`w-5 h-5 rounded-full bg-white transition-transform ${isDark ? "translate-x-5" : "translate-x-0"
                                    }`}
                            />
                        </div>
                    </button>
                </div>

                {/* Personal */}
                <div className="bg-card ring-1 ring-border rounded-2xl overflow-hidden">
                    <h3 className="px-5 pt-4 pb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Personal y Accesos
                    </h3>
                    <button
                        onClick={() => router.push("/ajustes/usuarios")}
                        className="w-full flex items-center gap-3 px-5 py-4 hover:bg-muted/50 transition-colors"
                    >
                        <div className="w-9 h-9 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                            <Users size={18} className="text-mie-primary" />
                        </div>
                        <div className="text-left">
                            <p className="font-medium text-sm">Gestión de Personal</p>
                            <p className="text-xs text-muted-foreground">
                                Administrar perfiles de equipo y niveles de acceso
                            </p>
                        </div>
                    </button>
                </div>

                {/* Data */}
                <div className="bg-card ring-1 ring-border rounded-2xl overflow-hidden">
                    <h3 className="px-5 pt-4 pb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Datos
                    </h3>
                    <button
                        onClick={handleExportJSON}
                        className="w-full flex items-center gap-3 px-5 py-4 hover:bg-muted/50 transition-colors"
                    >
                        <div className="w-9 h-9 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
                            <Download size={18} className="text-green-600 dark:text-green-400" />
                        </div>
                        <div className="text-left">
                            <p className="font-medium text-sm">Copia de Seguridad RAW</p>
                            <p className="text-xs text-muted-foreground">
                                Descargar backup JSON de toda la base de datos
                            </p>
                        </div>
                    </button>
                    <div className="border-t border-border" />
                    <button
                        onClick={handleExportExcel}
                        className="w-full flex items-center gap-3 px-5 py-4 hover:bg-muted/50 transition-colors"
                    >
                        <div className="w-9 h-9 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center">
                            <FileSpreadsheet size={18} className="text-emerald-600 dark:text-emerald-400" />
                        </div>
                        <div className="text-left">
                            <p className="font-medium text-sm">Exportar a Excel Completo</p>
                            <p className="text-xs text-muted-foreground">
                                Descargar archivo .xlsx con todas las tablas
                            </p>
                        </div>
                    </button>
                    <div className="border-t border-border" />
                    <button
                        onClick={() => setShowResetConfirm(true)}
                        className="w-full flex items-center gap-3 px-5 py-4 hover:bg-red-50 dark:hover:bg-red-900/10 transition-colors"
                    >
                        <div className="w-9 h-9 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
                            <Trash2 size={18} className="text-red-600 dark:text-red-400" />
                        </div>
                        <div className="text-left">
                            <p className="font-medium text-sm text-red-600 dark:text-red-400">
                                Purgar Base de Datos
                            </p>
                            <p className="text-xs text-muted-foreground">
                                Borrar todos los leads, cotizaciones e históricos (Conservando Personal)
                            </p>
                        </div>
                    </button>
                </div>

                {/* Cambiar mi contraseña */}
                <div className="bg-card ring-1 ring-border rounded-2xl overflow-hidden">
                    <h3 className="px-5 pt-4 pb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Lock size={12} className="text-mie-primary" /> Cambiar mi Contraseña
                    </h3>
                    <form onSubmit={handleChangeOwnPassword} className="px-5 py-4 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <input
                                type="password"
                                required
                                value={currentPassword}
                                onChange={(e) => setCurrentPassword(e.target.value)}
                                placeholder="Contraseña actual"
                                className="px-3 py-2.5 rounded-xl bg-muted/40 border border-border text-sm outline-none focus:ring-2 focus:ring-mie-primary"
                            />
                            <input
                                type="password"
                                required
                                minLength={8}
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                placeholder="Nueva contraseña (mín. 8 chars)"
                                className="px-3 py-2.5 rounded-xl bg-muted/40 border border-border text-sm outline-none focus:ring-2 focus:ring-mie-primary"
                            />
                        </div>
                        <button
                            type="submit"
                            disabled={pwLoading}
                            className="px-4 py-2 rounded-xl bg-mie-primary text-white text-xs font-bold hover:bg-mie-primary/90 disabled:opacity-60"
                        >
                            {pwLoading ? "Actualizando..." : "Actualizar contraseña"}
                        </button>
                    </form>
                </div>

                {/* Estado de Integraciones (VPS) */}
                {health && (
                    <div className="bg-card ring-1 ring-border rounded-2xl overflow-hidden">
                        <h3 className="px-5 pt-4 pb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                            <ShieldCheck size={12} className="text-emerald-500" /> Estado de Integraciones (Servidor)
                        </h3>
                        <div className="px-5 py-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                            {[
                                { label: "GitHub Token (repos y sync)", ok: health.githubToken },
                                { label: "GitHub Webhook Secret (HMAC)", ok: health.githubWebhookSecret },
                                { label: `URL Pública (${health.appUrl || "sin definir"})`, ok: health.appUrlConfigured },
                                { label: "IA (OpenAI env o Conexiones)", ok: health.openaiEnvOrDb },
                                { label: "PageSpeed Insights (Radar)", ok: health.pagespeedKey },
                                { label: "Google Places (Teléfonos)", ok: health.googlePlacesKey },
                                { label: "Alertas n8n (NOTIFY_WEBHOOK_URL)", ok: health.notifyWebhook },
                                { label: "Clonado local (LOCAL_PROJECTS_DIR)", ok: health.localProjectsDir },
                            ].map((item) => (
                                <div
                                    key={item.label}
                                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-muted/30 border border-border"
                                >
                                    <span className="text-muted-foreground truncate pr-2">{item.label}</span>
                                    <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                            item.ok
                                                ? "bg-emerald-500/15 text-emerald-500"
                                                : "bg-amber-500/15 text-amber-500"
                                        }`}
                                    >
                                        {item.ok ? "Activo" : "Pendiente"}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Info */}
                <div className="bg-card ring-1 ring-border rounded-2xl overflow-hidden">
                    <h3 className="px-5 pt-4 pb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Información
                    </h3>
                    <div className="px-5 py-4 space-y-3">
                        <div className="flex justify-between">
                            <span className="text-sm text-muted-foreground">Versión</span>
                            <span className="text-sm font-medium">1.0.0 MVP</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-sm text-muted-foreground">Almacenamiento</span>
                            <span className="text-sm font-bold flex items-center gap-1 text-mie-primary">
                                <Database size={12} /> SQLite / Base de Datos
                            </span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-sm text-muted-foreground">Framework</span>
                            <span className="text-sm font-medium">Next.js + Tailwind</span>
                        </div>
                    </div>
                </div>

                {/* ── Conexiones de API ── */}
                <div className="bg-card ring-1 ring-border rounded-2xl overflow-hidden">
                    <div className="px-5 pt-4 pb-3 flex items-center justify-between">
                        <div>
                            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                <Database size={12} className="text-cyan-500" /> Conexiones de API
                            </h3>
                            <p className="text-[11px] text-muted-foreground mt-0.5">Credenciales y modelos para servicios de IA (OpenAI, DeepSeek, Gemini, Claude).</p>
                        </div>
                        <button
                            onClick={openCreateAi}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-cyan-600 to-blue-600 text-white text-xs font-bold rounded-xl shadow-sm hover:opacity-90 transition-all"
                        >
                            <Plus size={12} /> Nueva Conexión
                        </button>
                    </div>
                    <AiBalanceBanner />

                    {aiConfigs.length === 0 && (
                        <div className="px-5 pb-5 flex items-start gap-3 p-3 bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800/30 rounded-xl mx-5 mb-4 text-xs">
                            <AlertCircle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                            <div className="text-amber-700 dark:text-amber-400">
                                <strong>No hay conexiones configuradas.</strong> Agrega credenciales de API para que los agentes puedan realizar tareas.
                            </div>
                        </div>
                    )}

                    <div className="divide-y divide-border">
                        {aiConfigs.map((config) => (
                            <div key={config.id} className="px-5 py-4 flex items-center gap-3 hover:bg-muted/30 transition-colors">
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-semibold text-sm">{config.nombre}</span>
                                    </div>
                                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${PROVEEDOR_COLORS[config.proveedor] ?? "bg-gray-100 text-gray-600"}`}>
                                            {config.proveedor.toUpperCase()}
                                        </span>
                                        <span className="text-xs text-muted-foreground font-mono">{config.modelo}</span>
                                        <span className="text-xs text-muted-foreground font-mono">{config.apiKey}</span>
                                        {(config.baseUrlEfectiva || config.baseUrl) && (
                                            <span className="text-[10px] bg-muted px-2 py-0.5 rounded text-muted-foreground font-mono truncate max-w-[220px]" title={config.baseUrlEfectiva || config.baseUrl || ""}>
                                                {config.baseUrlEfectiva || config.baseUrl}
                                            </span>
                                        )}
                                        {aiStatus[config.id] && (
                                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${aiStatus[config.id].ok ? "bg-emerald-100 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300" : "bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-300"}`}>
                                                {aiStatus[config.id].message}
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                        onClick={() => handleTestConnection(config)}
                                        disabled={testingAi === config.id}
                                        title="Probar conexión"
                                        className="p-1.5 text-cyan-600 hover:bg-cyan-50 dark:hover:bg-cyan-900/20 rounded-lg transition-colors disabled:opacity-40"
                                    >
                                        <Zap size={14} className={testingAi === config.id ? "animate-pulse" : ""} />
                                    </button>
                                    <button
                                        onClick={() => openEditAi(config)}
                                        title="Editar"
                                        className="p-1.5 text-muted-foreground hover:bg-muted rounded-lg transition-colors"
                                    >
                                        <Pencil size={14} />
                                    </button>
                                    <button
                                        onClick={() => setDeletingAi(config)}
                                        title="Eliminar"
                                        className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 rounded-lg transition-colors"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* ── Agentes de IA ── */}
                <div className="bg-card ring-1 ring-border rounded-2xl overflow-hidden">
                    <div className="px-5 pt-4 pb-3 flex items-center justify-between">
                        <div>
                            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                <Sparkles size={12} className="text-violet-500" /> Agentes de IA
                            </h3>
                            <p className="text-[11px] text-muted-foreground mt-0.5">Define el prompt de cada agente y cámbiale la API cuando quieras: el cambio se aplica en la siguiente llamada.</p>
                        </div>
                        <button
                            onClick={openCreateAgent}
                            disabled={aiConfigs.length === 0}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-violet-600 to-cyan-600 text-white text-xs font-bold rounded-xl shadow-sm hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                            title={aiConfigs.length === 0 ? "Primero crea una Conexión de API" : "Nuevo Agente"}
                        >
                            <Plus size={12} /> Nuevo Agente
                        </button>
                    </div>

                    {agents.length === 0 && (
                        <div className="px-5 pb-5 flex items-start gap-3 p-3 bg-violet-50/50 dark:bg-violet-900/5 border border-violet-200 dark:border-violet-800/30 rounded-xl mx-5 mb-4 text-xs">
                            <AlertCircle size={14} className="text-violet-600 dark:text-violet-400 shrink-0 mt-0.5" />
                            <div className="text-violet-700 dark:text-violet-400">
                                <strong>No hay agentes configurados.</strong> Crea un agente de IA, configúrale un prompt de sistema, y asócialo a una conexión de API activa.
                            </div>
                        </div>
                    )}

                    <div className="divide-y divide-border">
                        {agents.map((agent) => (
                            <div key={agent.id} className={`px-5 py-4 flex items-center gap-3 ${agent.activo ? "bg-violet-50/50 dark:bg-violet-900/5" : ""}`}>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-semibold text-sm">{agent.nombre}</span>
                                        {agent.activo && (
                                            <span className="flex items-center gap-1 px-2 py-0.5 bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 text-[10px] font-bold rounded-full uppercase">
                                                <Zap size={9} /> Activo
                                            </span>
                                        )}
                                    </div>
                                    {agent.descripcion && (
                                        <p className="text-xs text-muted-foreground mt-1 line-clamp-1">{agent.descripcion}</p>
                                    )}
                                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                                        <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded bg-muted text-muted-foreground">
                                            {PROPOSITOS.find(p => p.value === agent.proposito)?.label ?? "Personalizado"}
                                        </span>
                                        <label className="text-[10px] text-muted-foreground">API:</label>
                                        <select
                                            value={agent.connectionId}
                                            onChange={(e) => handleChangeAgentConnection(agent.id, e.target.value)}
                                            title="Cambiar la API de este agente (se aplica al instante)"
                                            className="text-[11px] px-2 py-1 bg-muted rounded-lg ring-1 ring-border outline-none focus:ring-2 focus:ring-cyan-500 max-w-[260px]"
                                        >
                                            {aiConfigs.map(c => (
                                                <option key={c.id} value={c.id}>
                                                    {c.nombre} · {c.proveedor}/{c.modelo}
                                                </option>
                                            ))}
                                            {!aiConfigs.some(c => c.id === agent.connectionId) && (
                                                <option value={agent.connectionId}>
                                                    {agent.conexion?.nombre ?? "Conexión eliminada"}
                                                </option>
                                            )}
                                        </select>
                                        {agent.conexion && (
                                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${PROVEEDOR_COLORS[agent.conexion.proveedor] ?? "bg-muted text-muted-foreground"}`}>
                                                {agent.conexion.proveedor.toUpperCase()} · {agent.conexion.modelo}
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                    {!agent.activo && (
                                        <button
                                            onClick={() => handleActivateAgent(agent.id)}
                                            title="Activar este agente"
                                            className="p-1.5 text-violet-600 hover:bg-violet-100 dark:hover:bg-violet-900/20 rounded-lg transition-colors"
                                        >
                                            <Check size={14} />
                                        </button>
                                    )}
                                    <button
                                        onClick={() => openEditAgent(agent)}
                                        title="Editar"
                                        className="p-1.5 text-muted-foreground hover:bg-muted rounded-lg transition-colors"
                                    >
                                        <Pencil size={14} />
                                    </button>
                                    <button
                                        onClick={() => setDeletingAgent(agent)}
                                        title="Eliminar"
                                        className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 rounded-lg transition-colors"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* ── AI Connection Modal ── */}
            <Modal isOpen={showAiForm} onClose={() => setShowAiForm(false)} title={editingAi ? "Editar Conexión de API" : "Nueva Conexión de API"}>
                <div className="p-1 space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                        <div className="col-span-2">
                            <label className="text-xs font-bold uppercase text-muted-foreground mb-1 block">Nombre de la Conexión *</label>
                            <input
                                value={aiForm.nombre}
                                onChange={e => setAiForm(f => ({ ...f, nombre: e.target.value }))}
                                placeholder="Ej: OpenAI Principal, DeepSeek Pro..."
                                className="w-full px-3 py-2.5 bg-muted rounded-xl ring-1 ring-border focus:ring-2 focus:ring-violet-500 outline-none text-sm"
                            />
                        </div>
                        <div>
                            <label className="text-xs font-bold uppercase text-muted-foreground mb-1 block">Proveedor *</label>
                            <select
                                value={aiForm.proveedor}
                                onChange={e => handleProviderChange(e.target.value)}
                                className="w-full px-3 py-2.5 bg-muted rounded-xl ring-1 ring-border focus:ring-2 focus:ring-violet-500 outline-none text-sm"
                            >
                                {PROVEEDORES.map(p => (
                                    <option key={p.value} value={p.value} disabled={p.value === "anthropic"}>
                                        {p.label}
                                    </option>
                                ))}
                            </select>
                            {aiForm.proveedor === "anthropic" && (
                                <p className="text-[10px] text-red-500 mt-1">Anthropic no es compatible con el formato actual. Usa OpenAI, DeepSeek, Gemini u OpenRouter.</p>
                            )}
                        </div>
                        <div>
                            <label className="text-xs font-bold uppercase text-muted-foreground mb-1 block">Modelo *</label>
                            <input
                                list="model-options"
                                value={aiForm.modelo}
                                onChange={e => setAiForm(f => ({ ...f, modelo: e.target.value }))}
                                placeholder="Escribe o elige un modelo"
                                className="w-full px-3 py-2.5 bg-muted rounded-xl ring-1 ring-border focus:ring-2 focus:ring-violet-500 outline-none text-sm font-mono"
                            />
                            <datalist id="model-options">
                                {selectedProveedor?.models.map(m => <option key={m} value={m} />)}
                            </datalist>
                        </div>
                        <div className="col-span-2">
                            <label className="text-xs font-bold uppercase text-muted-foreground mb-1 block">
                                API Key {editingAi && <span className="text-muted-foreground normal-case">(dejar vacío para no cambiar)</span>}
                            </label>
                            <div className="relative">
                                <input
                                    type={showApiKey ? "text" : "password"}
                                    value={aiForm.apiKey}
                                    onChange={e => setAiForm(f => ({ ...f, apiKey: e.target.value }))}
                                    placeholder={editingAi ? "•••••••••••••• (sin cambios)" : "sk-... o tu API key"}
                                    className="w-full px-3 py-2.5 pr-10 bg-muted rounded-xl ring-1 ring-border focus:ring-2 focus:ring-violet-500 outline-none text-sm font-mono"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowApiKey(v => !v)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                >
                                    {showApiKey ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                            </div>
                        </div>
                        {aiForm.proveedor !== "openai" && aiForm.proveedor !== "anthropic" && (
                            <div className="col-span-2">
                                <label className="text-xs font-bold uppercase text-muted-foreground mb-1 block">
                                    Base URL {aiForm.proveedor === "custom" ? "*" : "(opcional)"}
                                </label>
                                <input
                                    value={aiForm.baseUrl}
                                    onChange={e => setAiForm(f => ({ ...f, baseUrl: e.target.value }))}
                                    placeholder={selectedProveedor?.baseUrl || "https://tu-proveedor.com/v1"}
                                    className="w-full px-3 py-2.5 bg-muted rounded-xl ring-1 ring-border focus:ring-2 focus:ring-violet-500 outline-none text-sm font-mono"
                                />
                                <p className="text-[10px] text-muted-foreground mt-1">
                                    Se rellena automáticamente según el proveedor y puedes sobrescribirla.
                                </p>
                            </div>
                        )}
                    </div>

                    <div className="flex gap-3 pt-2">
                        <button
                            onClick={handleSaveAiConfig}
                            disabled={aiLoading || aiForm.proveedor === "anthropic" || !aiForm.nombre || !aiForm.proveedor || !aiForm.modelo || (!editingAi && !aiForm.apiKey) || (aiForm.proveedor === "custom" && !aiForm.baseUrl)}
                            className="flex-1 py-3 bg-gradient-to-r from-violet-600 to-cyan-600 text-white font-bold rounded-xl disabled:opacity-40 disabled:cursor-not-allowed hover:opacity-90 transition-all"
                        >
                            {aiLoading ? "Guardando..." : editingAi ? "Guardar Cambios" : "Crear Conexión"}
                        </button>
                        <button onClick={() => setShowAiForm(false)} className="px-5 py-3 rounded-xl ring-1 ring-border font-bold text-muted-foreground hover:bg-muted transition-all">
                            Cancelar
                        </button>
                    </div>
                </div>
            </Modal>

            {/* ── AI Agent Modal ── */}
            <Modal isOpen={showAgentForm} onClose={() => setShowAgentForm(false)} title={editingAgent ? "Editar Agente de IA" : "Nuevo Agente de IA"}>
                <div className="p-1 space-y-4">
                    <div className="space-y-3">
                        <div>
                            <label className="text-xs font-bold uppercase text-muted-foreground mb-1 block">Nombre del Agente *</label>
                            <input
                                value={agentForm.nombre}
                                onChange={e => setAgentForm(f => ({ ...f, nombre: e.target.value }))}
                                placeholder="Ej: Agente de Cotizaciones, Asistente de Email..."
                                className="w-full px-3 py-2.5 bg-muted rounded-xl ring-1 ring-border focus:ring-2 focus:ring-violet-500 outline-none text-sm"
                            />
                        </div>
                        <div>
                            <label className="text-xs font-bold uppercase text-muted-foreground mb-1 block">Descripción (opcional)</label>
                            <input
                                value={agentForm.descripcion}
                                onChange={e => setAgentForm(f => ({ ...f, descripcion: e.target.value }))}
                                placeholder="Ej: Agente entrenado para cotizar productos de imprenta..."
                                className="w-full px-3 py-2.5 bg-muted rounded-xl ring-1 ring-border focus:ring-2 focus:ring-violet-500 outline-none text-sm"
                            />
                        </div>
                        <div>
                            <label className="text-xs font-bold uppercase text-muted-foreground mb-1 block">Propósito *</label>
                            <select
                                value={agentForm.proposito}
                                onChange={e => setAgentForm(f => ({ ...f, proposito: e.target.value }))}
                                className="w-full px-3 py-2.5 bg-muted rounded-xl ring-1 ring-border focus:ring-2 focus:ring-violet-500 outline-none text-sm"
                            >
                                {PROPOSITOS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                            </select>
                            <p className="text-[10px] text-muted-foreground mt-1">Solo puede haber un agente activo por propósito.</p>
                        </div>
                        <div>
                            <label className="text-xs font-bold uppercase text-muted-foreground mb-1 block">Conexión de API Asociada *</label>
                            <select
                                value={agentForm.connectionId}
                                onChange={e => setAgentForm(f => ({ ...f, connectionId: e.target.value }))}
                                className="w-full px-3 py-2.5 bg-muted rounded-xl ring-1 ring-border focus:ring-2 focus:ring-violet-500 outline-none text-sm"
                            >
                                <option value="" disabled>Selecciona una conexión...</option>
                                {aiConfigs.map(c => (
                                    <option key={c.id} value={c.id}>
                                        {c.nombre} ({c.proveedor.toUpperCase()} - {c.modelo})
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="text-xs font-bold uppercase text-muted-foreground mb-1 block">Prompt del Sistema (Instrucciones) *</label>
                            <textarea
                                value={agentForm.systemPrompt}
                                onChange={e => setAgentForm(f => ({ ...f, systemPrompt: e.target.value }))}
                                placeholder="Escribe aquí las instrucciones de comportamiento, reglas de negocio y restricciones del agente..."
                                rows={6}
                                className="w-full px-3 py-2.5 bg-muted rounded-xl ring-1 ring-border focus:ring-2 focus:ring-violet-500 outline-none text-xs resize-none text-foreground font-mono"
                            />
                        </div>
                        <div className="flex items-center gap-3 pt-2">
                            <button
                                type="button"
                                onClick={() => setAgentForm(f => ({ ...f, activo: !f.activo }))}
                                className={`w-12 h-7 rounded-full p-1 transition-colors ${agentForm.activo ? "bg-violet-600" : "bg-muted"}`}
                            >
                                <div className={`w-5 h-5 rounded-full bg-white transition-transform ${agentForm.activo ? "translate-x-5" : "translate-x-0"}`} />
                            </button>
                            <label className="text-sm font-medium">Activar como principal</label>
                        </div>
                    </div>

                    <div className="flex gap-3 pt-2">
                        <button
                            onClick={handleSaveAgent}
                            disabled={agentLoading || !agentForm.nombre || !agentForm.systemPrompt || !agentForm.connectionId}
                            className="flex-1 py-3 bg-gradient-to-r from-violet-600 to-cyan-600 text-white font-bold rounded-xl disabled:opacity-40 disabled:cursor-not-allowed hover:opacity-90 transition-all"
                        >
                            {agentLoading ? "Guardando..." : editingAgent ? "Guardar Cambios" : "Crear Agente"}
                        </button>
                        <button onClick={() => setShowAgentForm(false)} className="px-5 py-3 rounded-xl ring-1 ring-border font-bold text-muted-foreground hover:bg-muted transition-all">
                            Cancelar
                        </button>
                    </div>
                </div>
            </Modal>

            {/* Reset Confirm */}
            <ConfirmDialog
                isOpen={showResetConfirm}
                title="Peligro: Borrado Masivo"
                message="¿Estás seguro de purgar TODA la base de datos? Se destruirán las cotizaciones, proyectos y leads permanentemente. El administrador actual quedará intacto."
                onConfirm={handleResetData}
                onCancel={() => setShowResetConfirm(false)}
            />

            {/* Delete AI Config Confirm */}
            <ConfirmDialog
                isOpen={!!deletingAi}
                title="Eliminar Conexión de API"
                message={`¿Eliminar "${deletingAi?.nombre}"? Todos los agentes que usen esta conexión dejarán de funcionar.`}
                onConfirm={handleDeleteAiConfig}
                onCancel={() => setDeletingAi(null)}
            />

            {/* Delete Agent Confirm */}
            <ConfirmDialog
                isOpen={!!deletingAgent}
                title="Eliminar Agente de IA"
                message={`¿Eliminar al agente "${deletingAgent?.nombre}"? Esta acción no se puede deshacer.`}
                onConfirm={handleDeleteAgent}
                onCancel={() => setDeletingAgent(null)}
            />

            {/* Toast */}
            {toast && (
                <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />
            )}
        </div>
    );
}

