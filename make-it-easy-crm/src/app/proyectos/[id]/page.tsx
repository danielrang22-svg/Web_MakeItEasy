"use client";

import { useEffect, useRef, useState, use } from "react";
import { useRouter } from "next/navigation";
import { useProyectosStore } from "@/lib/state/proyectosStore";
import {
    ensureDirReadPermission,
    getSavedProjectDirHandle,
    pickAndSaveProjectDirHandle,
    readPlanFromDirectoryHandle,
    supportsDirectoryPicker,
} from "@/lib/local/planHandleStore";
import { useTareasStore, Tarea } from "@/lib/state/tareasStore";
import { EstadoProyecto, Proyecto, AutomationFlow } from "@/lib/types";
import { formatCurrency } from "@/lib/constants";
import { Modal, Toast, ConfirmDialog } from "@/components/ui/SharedUI";
import {
    ArrowLeft, Clock, CalendarDays, Eye, CheckCircle, FileText,
    Archive, DollarSign, Ban, Activity, Cpu, Layers, Play, Pause, AlertCircle, Plus, Trash2, Edit2, Wrench,
    LayoutList, Github, Sparkles, BookOpen, List, Kanban, TrendingUp, Loader2, Award, ShieldCheck, ExternalLink, FolderOpen
} from "lucide-react";
import Link from "next/link";

// Components
import TaskBoard from "@/components/proyectos/TaskBoard";
import TaskPanel from "@/components/proyectos/TaskPanel";
import CreateTaskModal from "@/components/proyectos/CreateTaskModal";
import AiTaskGenerator from "@/components/proyectos/AiTaskGenerator";
import GitHubPanel from "@/components/proyectos/GitHubPanel";
import MilestonesView from "@/components/proyectos/MilestonesView";
import TaskListView from "@/components/proyectos/TaskListView";
import BitacoraPanel from "@/components/proyectos/BitacoraPanel";
import GastosPanel from "@/components/proyectos/GastosPanel";
import IngresosPanel from "@/components/proyectos/IngresosPanel";
import InvoiceModal from "@/components/proyectos/InvoiceModal";
import DocumentosPanel from "@/components/proyectos/DocumentosPanel";
import ReportesClientePanel from "@/components/proyectos/ReportesClientePanel";
import LinearPlanView from "@/components/proyectos/LinearPlanView";
import { useGastosStore } from "@/lib/state/gastosStore";

const ESTADO_PROYECTO_STYLES: Record<EstadoProyecto, { bg: string; text: string; label: string }> = {
    [EstadoProyecto.DIAGNOSTICO]: { bg: "bg-blue-100 dark:bg-blue-900/30", text: "text-blue-600 dark:text-blue-400", label: "DIAGNÓSTICO" },
    [EstadoProyecto.DISENO]: { bg: "bg-purple-100 dark:bg-purple-900/30", text: "text-purple-600 dark:text-purple-400", label: "DISEÑO" },
    [EstadoProyecto.IMPLEMENTACION]: { bg: "bg-amber-100 dark:bg-amber-900/30", text: "text-amber-600 dark:text-amber-400", label: "IMPLEMENTACIÓN" },
    [EstadoProyecto.SOPORTE]: { bg: "bg-emerald-100 dark:bg-emerald-900/30", text: "text-emerald-600 dark:text-emerald-400", label: "SOPORTE (Mantenimiento)" },
    [EstadoProyecto.EN_REVISION]: { bg: "bg-orange-100 dark:bg-orange-900/30", text: "text-orange-600 dark:text-orange-400", label: "EN REVISIÓN" },
    [EstadoProyecto.ACEPTADO_CLIENTE]: { bg: "bg-teal-100 dark:bg-teal-900/30", text: "text-teal-600 dark:text-teal-400", label: "ACEPTADO POR CLIENTE" },
    [EstadoProyecto.COMPLETADO]: { bg: "bg-slate-100 dark:bg-slate-800", text: "text-slate-600 dark:text-slate-400", label: "COMPLETADO" },
};


export default function ProyectoDetallePage({ params }: { params: Promise<{ id: string }> }) {
    const router = useRouter();
    const resolvedParams = use(params);
    const id = resolvedParams.id;
    
    const store = useProyectosStore();
    const { proyectos, ordenes, loadProyectos, loadOrdenes, loadCotizaciones, updateProyecto, getProyectoFinancials, getProjectProgress, cotizaciones } = store;
    
    const { loadTareas, loadMilestones, tareas } = useTareasStore();

    const [proyecto, setProyecto] = useState<Proyecto | null>(null);
    const [flows, setFlows] = useState<AutomationFlow[]>([]);
    const [equipo, setEquipo] = useState<Array<{ id: string; nombre: string; email: string; rol: string; cargo?: string }>>([]);
    const [toast, setToast] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    // View tabs
    const [activeTab, setActiveTab] = useState<"tasks" | "reportes" | "flows" | "github" | "bitacora" | "finanzas" | "documentos">("tasks");
    const [taskViewMode, setTaskViewMode] = useState<"linear" | "board" | "list">("linear");
    const [missingPlanInGithub, setMissingPlanInGithub] = useState(false);

    // Gastos store
    const { fetchGastos, gastos } = useGastosStore();

    // Tasks Modals
    const [showCreateTask, setShowCreateTask] = useState(false);
    const [showAiTask, setShowAiTask] = useState(false);
    const [selectedTask, setSelectedTask] = useState<Tarea | null>(null);
    const [isSyncingPlan, setIsSyncingPlan] = useState(false);
    const [lastPlanAutoSync, setLastPlanAutoSync] = useState<string | null>(null);
    const localPlanInputRef = useRef<HTMLInputElement | null>(null);
    const [pendingDevToggle, setPendingDevToggle] = useState<{ email: string; nombre: string; willGrant: boolean } | null>(null);
    const [showInvoiceModal, setShowInvoiceModal] = useState(false);
    const [vpsHealth, setVpsHealth] = useState<{ checking: boolean; ok?: boolean; status?: number; latencyMs?: number } | null>(null);

    // Flow Modals
    const [showFlowModal, setShowFlowModal] = useState(false);
    const [isEditingFlow, setIsEditingFlow] = useState(false);
    const [selectedFlowId, setSelectedFlowId] = useState<string | null>(null);
    const [flowForm, setFlowForm] = useState({
        nombre: "",
        tipo: "WhatsApp AI Agent",
        estado: "PAUSADO" as "ACTIVO" | "PAUSADO" | "ERROR",
        ejecuciones24h: 0,
        tasaExito: 100.0,
        tiempoPromedio: 0.0,
        notas: ""
    });

    useEffect(() => {
        loadProyectos();
        loadOrdenes();
        loadCotizaciones();
        loadTareas(id);
        loadMilestones(id);
        fetchGastos(id);
        fetch("/api/usuarios/equipo")
            .then((r) => (r.ok ? r.json() : []))
            .then((list) => { if (Array.isArray(list)) setEquipo(list); })
            .catch(() => {});
    }, [id, loadProyectos, loadOrdenes, loadCotizaciones, loadTareas, loadMilestones, fetchGastos]);

    // Auto-polling cada 15s y al recuperar foco para reflejar cambios de GitHub/webhook en vivo
    useEffect(() => {
        const refreshTasks = () => {
            if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
            loadTareas(id);
            loadMilestones(id);
        };
        const interval = setInterval(refreshTasks, 15000);
        window.addEventListener("focus", refreshTasks);
        const handleActualizarPlanAuto = async () => {
        if (!proyecto) return;
        if (!supportsDirectoryPicker()) {
            localPlanInputRef.current?.click();
            return;
        }
        setIsSyncingPlan(true);
        try {
            let handle = await getSavedProjectDirHandle(proyecto.id);
            if (!handle || !(await ensureDirReadPermission(handle, true))) {
                handle = await pickAndSaveProjectDirHandle(proyecto.id);
            }
            if (!handle) {
                setIsSyncingPlan(false);
                return;
            }
            const markdown = await readPlanFromDirectoryHandle(handle);
            const res = await fetch(`/api/proyectos/${proyecto.id}/sync-plan`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ markdown }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || "No se pudo actualizar el plan");
            }
            setToast({
                message: `Plan actualizado: ${data.phasesSynced} fases, ${data.tasksSynced} tareas${data.githubSynced ? " (CRM + GitHub)" : ""}`,
                type: "success",
            });
            loadTareas(proyecto.id);
            loadMilestones(proyecto.id);
        } catch (err: unknown) {
            if (err instanceof Error && err.name === "AbortError") {
                setIsSyncingPlan(false);
                return;
            }
            // Chrome/Edge bloquean showDirectoryPicker en carpetas de OneDrive/sistema: usar selector de archivo directo
            setIsSyncingPlan(false);
            localPlanInputRef.current?.click();
            return;
        } finally {
            setIsSyncingPlan(false);
        }
    };

    return () => {
            clearInterval(interval);
            window.removeEventListener("focus", refreshTasks);
        };
    }, [id, loadTareas, loadMilestones]);

    // Auto-sync periódico del PLAN_DE_TRABAJO.md cada 5 minutos (carpeta local si está autorizada, o GitHub)
    useEffect(() => {
        if (!proyecto?.id || proyecto.canEdit === false) return;
        const runAutoPlanSync = async () => {
            if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
            try {
                const savedHandle = await getSavedProjectDirHandle(proyecto.id);
                if (savedHandle && (await ensureDirReadPermission(savedHandle, false))) {
                    const markdown = await readPlanFromDirectoryHandle(savedHandle);
                    if (markdown.trim()) {
                        const res = await fetch(`/api/proyectos/${proyecto.id}/sync-plan`, {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ markdown, silent: true }),
                        });
                        if (res.ok) {
                            loadTareas(proyecto.id);
                            loadMilestones(proyecto.id);
                        }
                        return;
                    }
                }
                if (!proyecto.githubRepo) return;
                const res = await fetch(`/api/proyectos/${proyecto.id}/sync-plan`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ mode: "sync", silent: true }),
                });
                if (res.ok) {
                    setLastPlanAutoSync(new Date().toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" }));
                    loadTareas(proyecto.id);
                    loadMilestones(proyecto.id);
                }
            } catch {
                // ignore transient errors
            }
        };
        const interval = setInterval(() => void runAutoPlanSync(), 5 * 60 * 1000);
        const handleActualizarPlanAuto = async () => {
        if (!proyecto) return;
        if (!supportsDirectoryPicker()) {
            localPlanInputRef.current?.click();
            return;
        }
        setIsSyncingPlan(true);
        try {
            let handle = await getSavedProjectDirHandle(proyecto.id);
            if (!handle || !(await ensureDirReadPermission(handle, true))) {
                handle = await pickAndSaveProjectDirHandle(proyecto.id);
            }
            if (!handle) {
                setIsSyncingPlan(false);
                return;
            }
            const markdown = await readPlanFromDirectoryHandle(handle);
            const res = await fetch(`/api/proyectos/${proyecto.id}/sync-plan`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ markdown }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || "No se pudo actualizar el plan");
            }
            setToast({
                message: `Plan actualizado: ${data.phasesSynced} fases, ${data.tasksSynced} tareas${data.githubSynced ? " (CRM + GitHub)" : ""}`,
                type: "success",
            });
            loadTareas(proyecto.id);
            loadMilestones(proyecto.id);
        } catch (err: unknown) {
            if (err instanceof Error && err.name === "AbortError") {
                setIsSyncingPlan(false);
                return;
            }
            // Chrome/Edge bloquean showDirectoryPicker en carpetas de OneDrive/sistema: usar selector de archivo directo
            setIsSyncingPlan(false);
            localPlanInputRef.current?.click();
            return;
        } finally {
            setIsSyncingPlan(false);
        }
    };

    return () => clearInterval(interval);
    }, [proyecto?.id, proyecto?.githubRepo, proyecto?.canEdit, loadTareas, loadMilestones]);

    const projectGastos = gastos.filter(g => g.proyectoId === id);
    const totalCostos = projectGastos.reduce((sum, g) => sum + g.monto, 0);

    useEffect(() => {
        if (proyectos.length > 0) {
            const found = proyectos.find(p => p.id === id);
            if (found) {
                setProyecto(found);
                setFlows(ordenes.filter(o => o.proyectoId === id));
            } else {
                router.push("/proyectos");
            }
        }
    }, [id, proyectos, ordenes, router]);

    if (!proyecto) {
        return <div className="p-8 text-center text-muted-foreground">Cargando proyecto...</div>;
    }

    const estilo = ESTADO_PROYECTO_STYLES[proyecto.estado];
    const cotizacion = cotizaciones.find(c => c.id === proyecto.cotizacionId);
    const financials = getProyectoFinancials(proyecto.id);
    
    // Overall progress now considering tasks as well as basic stages
    const tasksProgress = tareas.length > 0 ? Math.round((tareas.filter(t => t.estado === "COMPLETADO").length / tareas.length) * 100) : getProjectProgress(proyecto.id);
    
    // Detect if all tasks are done and project is still in development (not yet in review/accepted/completed)
    const activoEstados: EstadoProyecto[] = [EstadoProyecto.DIAGNOSTICO, EstadoProyecto.DISENO, EstadoProyecto.IMPLEMENTACION, EstadoProyecto.SOPORTE];
    const todosCompletos = tareas.length > 0 && tareas.every(t => t.estado === "COMPLETADO");
    const mostrarBannerRevision = todosCompletos && activoEstados.includes(proyecto.estado);
    const puedeFacturar = proyecto.estado === EstadoProyecto.ACEPTADO_CLIENTE || proyecto.estado === EstadoProyecto.COMPLETADO;
    
    const handleStatusChange = async (newStatus: EstadoProyecto) => {
        setIsSaving(true);
        try {
            await updateProyecto(proyecto.id, { estado: newStatus });
            setToast({ message: `Estado actualizado a ${newStatus}`, type: "success" });
        } catch (e) {
            setToast({ message: "Error al actualizar estado", type: "error" });
        } finally {
            setIsSaving(false);
        }
    };

    const handleGithubChange = async (repo: string) => {
        try {
            await updateProyecto(proyecto.id, { githubRepo: repo || null });
            setToast({ message: "Repositorio GitHub actualizado", type: "success" });
        } catch (e) {
            setToast({ message: "Error al guardar repositorio", type: "error" });
        }
    };

    const handleToolsChange = async (tools: string) => {
        try {
            await updateProyecto(proyecto.id, { herramientasUsadas: tools });
            setToast({ message: "Herramientas actualizadas", type: "success" });
        } catch (e) {
            setToast({ message: "Error al guardar herramientas", type: "error" });
        }
    };

    const handleNotesChange = async (notes: string) => {
        try {
            await updateProyecto(proyecto.id, { notas: notes });
            setToast({ message: "Notas actualizadas", type: "success" });
        } catch {
            setToast({ message: "Error al guardar notas", type: "error" });
        }
    };

    const handleProductionUrlChange = async (url: string) => {
        try {
            await updateProyecto(proyecto.id, { productionUrl: url.trim() || null });
            setToast({ message: "URL de VPS guardada", type: "success" });
        } catch {
            setToast({ message: "Error al guardar URL de VPS", type: "error" });
        }
    };

    const checkVpsHealth = async () => {
        setVpsHealth({ checking: true });
        try {
            const res = await fetch(`/api/proyectos/${proyecto.id}/health`);
            const data = await res.json();
            setVpsHealth({ checking: false, ok: Boolean(data.ok), status: data.status, latencyMs: data.latencyMs });
        } catch {
            setVpsHealth({ checking: false, ok: false, status: 0 });
        }
    };

    const openCreateFlow = () => {
        setIsEditingFlow(false);
        setSelectedFlowId(null);
        setFlowForm({ nombre: "", tipo: "WhatsApp AI Agent", estado: "PAUSADO", ejecuciones24h: 0, tasaExito: 100.0, tiempoPromedio: 0.0, notas: "" });
        setShowFlowModal(true);
    };

    const openEditFlow = (flow: AutomationFlow) => {
        setIsEditingFlow(true);
        setSelectedFlowId(flow.id);
        setFlowForm({ nombre: flow.nombre, tipo: flow.tipo, estado: flow.estado, ejecuciones24h: flow.ejecuciones24h, tasaExito: flow.tasaExito, tiempoPromedio: flow.tiempoPromedio, notas: flow.notas });
        setShowFlowModal(true);
    };

    const toggleFlowStatus = async (flow: AutomationFlow) => {
        const nextEstado = flow.estado === "ACTIVO" ? "PAUSADO" : "ACTIVO";
        try {
            const res = await fetch(`/api/flows/${flow.id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ estado: nextEstado })
            });
            if (res.ok) {
                setToast({ message: `Flujo ${flow.nombre} ${nextEstado === "ACTIVO" ? "Activado ⚡" : "Pausado ⏸️"}`, type: "success" });
                loadOrdenes();
            }
        } catch {
            setToast({ message: "Error de conexión", type: "error" });
        }
    };

    const handleFlowSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            if (isEditingFlow && selectedFlowId) {
                const res = await fetch(`/api/flows/${selectedFlowId}`, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(flowForm)
                });
                if (res.ok) {
                    setToast({ message: "Flujo actualizado", type: "success" });
                    setShowFlowModal(false);
                    loadOrdenes();
                }
            } else {
                const res = await fetch("/api/flows", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ ...flowForm, proyectoId: proyecto.id })
                });
                if (res.ok) {
                    setToast({ message: "Flujo creado", type: "success" });
                    setShowFlowModal(false);
                    loadOrdenes();
                }
            }
        } catch {
            setToast({ message: "Error de red", type: "error" });
        }
    };

    const handleDeleteFlow = async (flowId: string) => {
        if (!confirm("¿Estás seguro de eliminar este flujo?")) return;
        try {
            const res = await fetch(`/api/flows/${flowId}`, { method: "DELETE" });
            if (res.ok) {
                setToast({ message: "Flujo eliminado", type: "info" });
                loadOrdenes();
            }
        } catch {
            setToast({ message: "Error de red", type: "error" });
        }
    };

    const handleSyncPlan = async (initIfMissing = false) => {
        if (!proyecto?.githubRepo) return;
        setIsSyncingPlan(true);
        try {
            const res = await fetch(`/api/proyectos/${proyecto.id}/sync-plan`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ mode: initIfMissing ? "init" : "sync" }),
            });
            const data = await res.json();
            if (res.ok && data.success) {
                setMissingPlanInGithub(false);
                setToast({
                    message: data.initialized
                        ? `Plan _BLUEPRINT/PLAN_DE_TRABAJO.md creado (${data.tasksSynced} tareas)`
                        : `Sincronizado: ${data.phasesSynced} fases, ${data.tasksSynced} tareas`,
                    type: "success",
                });
                loadTareas(proyecto.id);
                loadMilestones(proyecto.id);
            } else if (data.missingPlan) {
                setMissingPlanInGithub(true);
                setToast({ message: data.error || "Falta _BLUEPRINT/PLAN_DE_TRABAJO.md en GitHub", type: "info" });
            } else {
                throw new Error(data.error || "Error al sincronizar");
            }
        } catch (e: any) {
            setToast({ message: e.message || "Error al sincronizar plan", type: "error" });
        } finally {
            setIsSyncingPlan(false);
        }
    };

    const handleUpdatePlan = async () => {
        if (!proyecto?.githubRepo) {
            setToast({ message: "Conecta un repositorio de GitHub para actualizar _BLUEPRINT/PLAN_DE_TRABAJO.md", type: "info" });
            return;
        }
        setIsSyncingPlan(true);
        try {
            const res = await fetch(`/api/proyectos/${proyecto.id}/sync-plan`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ mode: "push" }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || "Error al actualizar _BLUEPRINT/PLAN_DE_TRABAJO.md");
            }
            setToast({
                message: data.updated
                    ? "_BLUEPRINT/PLAN_DE_TRABAJO.md actualizado en GitHub"
                    : data.reason || "El plan en GitHub ya está al día",
                type: data.updated ? "success" : "info",
            });
        } catch (e: unknown) {
            setToast({ message: e instanceof Error ? e.message : "Error al actualizar plan", type: "error" });
        } finally {
            setIsSyncingPlan(false);
        }
    };

    const handleSyncPlanFromLocalFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file || !proyecto) return;
        setIsSyncingPlan(true);
        try {
            const markdown = await file.text();
            const res = await fetch(`/api/proyectos/${proyecto.id}/sync-plan`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ markdown }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || "No se pudo sincronizar el archivo local");
            }
            setLastPlanAutoSync(new Date().toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" }));
            setToast({
                message: `Plan local sincronizado: ${data.phasesSynced} fases, ${data.tasksSynced} tareas`,
                type: "success",
            });
            loadTareas(proyecto.id);
            loadMilestones(proyecto.id);
        } catch (err: unknown) {
            setToast({
                message: err instanceof Error ? err.message : "Error cargando plan local",
                type: "error",
            });
        } finally {
            setIsSyncingPlan(false);
        }
    };

    const handleActualizarPlanAuto = async () => {
        if (!proyecto) return;
        if (!supportsDirectoryPicker()) {
            localPlanInputRef.current?.click();
            return;
        }
        setIsSyncingPlan(true);
        try {
            let handle = await getSavedProjectDirHandle(proyecto.id);
            if (!handle || !(await ensureDirReadPermission(handle, true))) {
                handle = await pickAndSaveProjectDirHandle(proyecto.id);
            }
            if (!handle) {
                setIsSyncingPlan(false);
                return;
            }
            const markdown = await readPlanFromDirectoryHandle(handle);
            const res = await fetch(`/api/proyectos/${proyecto.id}/sync-plan`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ markdown }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || "No se pudo actualizar el plan");
            }
            setToast({
                message: `Plan actualizado: ${data.phasesSynced} fases, ${data.tasksSynced} tareas${data.githubSynced ? " (CRM + GitHub)" : ""}`,
                type: "success",
            });
            loadTareas(proyecto.id);
            loadMilestones(proyecto.id);
        } catch (err: unknown) {
            if (err instanceof Error && err.name === "AbortError") {
                setIsSyncingPlan(false);
                return;
            }
            // Chrome/Edge bloquean showDirectoryPicker en carpetas de OneDrive/sistema: usar selector de archivo directo
            setIsSyncingPlan(false);
            localPlanInputRef.current?.click();
            return;
        } finally {
            setIsSyncingPlan(false);
        }
    };

    return (
        <div className="px-1 sm:px-5 pb-32">
            <div className="mt-4 mb-6">
                <Link 
                    href="/proyectos" 
                    className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-4 transition-colors w-fit"
                >
                    <ArrowLeft size={16} /> Volver a Proyectos
                </Link>
                
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold mb-1 font-display">{proyecto.titulo}</h1>
                        <div className="text-sm text-muted-foreground flex flex-wrap items-center gap-2">
                            <span className="flex items-center gap-1.5">
                                <Cpu size={14} className="text-mie-blue" /> Cliente: {proyecto.clienteNombre}
                            </span>
                            {cotizacion && (
                                <Link
                                    href="/cotizaciones"
                                    className="px-2 py-0.5 rounded-full bg-mie-secondary/10 text-mie-secondary text-[11px] font-bold hover:underline"
                                >
                                    Cotización: {cotizacion.codigo}
                                </Link>
                            )}
                            {proyecto.leadId && (
                                <Link
                                    href="/kanban"
                                    className="px-2 py-0.5 rounded-full bg-mie-primary/10 text-mie-primary text-[11px] font-bold hover:underline"
                                >
                                    Ver en Pipeline
                                </Link>
                            )}
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                        <label className="text-xs font-bold text-muted-foreground uppercase">Estado:</label>
                        <select 
                            value={proyecto.estado} 
                            onChange={(e) => handleStatusChange(e.target.value as EstadoProyecto)}
                            disabled={isSaving || proyecto.canEdit === false}
                            className={`px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider outline-none border border-border bg-card cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${estilo?.text}`}
                        >
                            {Object.values(EstadoProyecto).map(opt => (
                                <option key={opt} value={opt}>{ESTADO_PROYECTO_STYLES[opt]?.label || opt}</option>
                            ))}
                        </select>
                        {puedeFacturar && (
                            <button
                                onClick={() => setShowInvoiceModal(true)}
                                className="ml-2 flex items-center gap-1.5 bg-emerald-600 text-white px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider hover:bg-emerald-700 transition-colors shadow-sm"
                            >
                                <FileText size={14} />
                                Generar Factura
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* === BANNER: Plan Completo — Mover a Revisión === */}
            {mostrarBannerRevision && (
                <div className="mb-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 p-4 rounded-2xl bg-orange-50 dark:bg-orange-900/20 ring-1 ring-orange-300 dark:ring-orange-700">
                    <div className="flex items-start sm:items-center gap-3 flex-1">
                        <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-orange-100 dark:bg-orange-900/40 flex items-center justify-center">
                            <Award size={20} className="text-orange-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="font-bold text-orange-800 dark:text-orange-300 text-sm">¡Todas las tareas completadas!</p>
                            <p className="text-xs text-orange-600 dark:text-orange-400 mt-0.5">El plan de trabajo está al 100%. Mueve el proyecto a <strong>En Revisión</strong> para que el cliente revise y apruebe el entregable.</p>
                        </div>
                    </div>
                    <button
                        onClick={() => handleStatusChange(EstadoProyecto.EN_REVISION)}
                        disabled={isSaving}
                        className="w-full sm:w-auto flex-shrink-0 flex items-center justify-center gap-1.5 bg-orange-600 hover:bg-orange-700 text-white px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors shadow-sm"
                    >
                        <Eye size={14} />
                        Enviar a Revisión
                    </button>
                </div>
            )}

            {proyecto.canEdit === false && (
                <div className="mb-5 flex items-center gap-3 p-3.5 rounded-2xl bg-muted/50 ring-1 ring-border text-xs">
                    <Eye size={16} className="text-muted-foreground shrink-0" />
                    <span className="text-muted-foreground">
                        <strong className="text-foreground">Modo solo lectura:</strong> puedes revisar el avance y código de este proyecto, pero solo Daniel/admin o un desarrollador asignado/delegado puede editarlo.
                    </span>
                </div>
            )}

            {/* === BANNER: En Revisión — Esperando aceptación del cliente === */}
            {proyecto.estado === EstadoProyecto.EN_REVISION && (
                <div className="mb-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 p-4 rounded-2xl bg-blue-50 dark:bg-blue-900/20 ring-1 ring-blue-300 dark:ring-blue-700">
                    <div className="flex items-start sm:items-center gap-3 flex-1">
                        <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center">
                            <Eye size={20} className="text-blue-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="font-bold text-blue-800 dark:text-blue-300 text-sm">Proyecto en Revisión del Cliente</p>
                            <p className="text-xs text-blue-600 dark:text-blue-400 mt-0.5">Esperando que el cliente revise y apruebe los entregables. Cuando confirme su aceptación, marca el proyecto como <strong>Aceptado por Cliente</strong>.</p>
                        </div>
                    </div>
                    <button
                        onClick={() => handleStatusChange(EstadoProyecto.ACEPTADO_CLIENTE)}
                        disabled={isSaving}
                        className="w-full sm:w-auto flex-shrink-0 flex items-center justify-center gap-1.5 bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors shadow-sm"
                    >
                        <ShieldCheck size={14} />
                        Marcar Aceptado
                    </button>
                </div>
            )}

            {/* === BANNER: Aceptado — Listo para facturar === */}
            {proyecto.estado === EstadoProyecto.ACEPTADO_CLIENTE && (
                <div className="mb-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 p-4 rounded-2xl bg-teal-50 dark:bg-teal-900/20 ring-1 ring-teal-300 dark:ring-teal-700">
                    <div className="flex items-start sm:items-center gap-3 flex-1">
                        <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-teal-100 dark:bg-teal-900/40 flex items-center justify-center">
                            <ShieldCheck size={20} className="text-teal-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="font-bold text-teal-800 dark:text-teal-300 text-sm">¡Cliente aprobó el proyecto!</p>
                            <p className="text-xs text-teal-600 dark:text-teal-400 mt-0.5">Ya puedes generar la <strong>factura de cierre</strong> y cobrar el saldo pendiente. Una vez pagado, marca el proyecto como Completado.</p>
                        </div>
                    </div>
                    <button
                        onClick={() => setShowInvoiceModal(true)}
                        className="w-full sm:w-auto flex-shrink-0 flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors shadow-sm"
                    >
                        <FileText size={14} />
                        Generar Factura
                    </button>
                </div>
            )}

            {/* Metrics Dashboard Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
                {/* Progress Card */}
                <div className="p-4 bg-card ring-1 ring-border rounded-2xl flex flex-col justify-between shadow-sm">
                    <div>
                        <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider mb-1">Progreso General</p>
                        <div className="flex items-end gap-2">
                            <p className="text-2xl font-black text-mie-blue">{tasksProgress}%</p>
                            <p className="text-xs text-muted-foreground mb-1">({tareas.filter(t=>t.estado==="COMPLETADO").length}/{tareas.length} Tareas)</p>
                        </div>
                    </div>
                    <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden mt-3">
                        <div className="h-full bg-mie-blue rounded-full transition-all duration-500" style={{ width: `${tasksProgress}%` }}></div>
                    </div>
                </div>

                {/* GitHub & Carpeta Local Card (enlaces solo si existen) */}
                <div className="p-4 bg-card ring-1 ring-border rounded-2xl flex flex-col justify-between shadow-sm text-sm">
                    <div className="space-y-2">
                        <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider flex items-center gap-1">
                            <Github size={12} /> Repositorio y Carpeta
                        </p>
                        {proyecto.githubRepo ? (
                            <a
                                href={`https://github.com/${proyecto.githubRepo}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-xs font-bold text-mie-primary hover:underline flex items-center gap-1 truncate"
                            >
                                <span className="truncate">{proyecto.githubRepo}</span>
                                <ExternalLink size={11} className="shrink-0" />
                            </a>
                        ) : (
                            <button
                                type="button"
                                onClick={() => setActiveTab("github")}
                                className="text-[11px] text-muted-foreground hover:text-mie-primary underline text-left"
                            >
                                Configurar GitHub...
                            </button>
                        )}
                        {proyecto.localPath ? (
                            <div className="flex items-center gap-1.5">
                                <a
                                    href={`vscode://file/${proyecto.localPath.replace(/\\/g, "/")}`}
                                    className="text-[11px] font-semibold text-emerald-500 hover:underline flex items-center gap-1 truncate min-w-0"
                                    title={proyecto.localPath}
                                >
                                    <FolderOpen size={12} className="shrink-0" />
                                    <span className="truncate">{proyecto.localPath}</span>
                                </a>
                                <button
                                    type="button"
                                    onClick={() => {
                                        const cmd = proyecto.githubRepo
                                            ? `git clone https://github.com/${proyecto.githubRepo}.git "${proyecto.localPath}"`
                                            : `mkdir "${proyecto.localPath}"`;
                                        navigator.clipboard.writeText(cmd);
                                    }}
                                    className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 font-bold shrink-0"
                                    title="Copiar comando para crear/clonar esta carpeta en tu PC"
                                >
                                    Copiar cmd
                                </button>
                                {proyecto.githubRepo && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            navigator.clipboard.writeText(`cd "${proyecto.localPath}" && git pull`);
                                            setToast({ message: "Comando git pull copiado", type: "success" });
                                        }}
                                        className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-500 hover:bg-sky-500/20 font-bold shrink-0"
                                        title="Copiar comando para bajar cambios de GitHub a tu carpeta local"
                                    >
                                        git pull
                                    </button>
                                )}
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => setActiveTab("github")}
                                className="text-[11px] text-muted-foreground hover:text-mie-primary underline text-left block"
                            >
                                Configurar carpeta local...
                            </button>
                        )}
                        {proyecto.driveFolderUrl ? (
                            <a
                                href={proyecto.driveFolderUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] font-semibold text-sky-500 hover:underline flex items-center gap-1 truncate"
                            >
                                <FolderOpen size={12} className="shrink-0" />
                                <span className="truncate">Google Drive del Proyecto</span>
                                <ExternalLink size={10} className="shrink-0" />
                            </a>
                        ) : (
                            <button
                                type="button"
                                onClick={() => setActiveTab("documentos")}
                                className="text-[11px] text-muted-foreground hover:text-mie-primary underline text-left block"
                            >
                                Crear / vincular Google Drive...
                            </button>
                        )}
                    </div>
                    <div className="mt-2 border-t border-border/50 pt-2">
                        <div className="flex items-center justify-between gap-2 mb-1">
                            <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">Estado en VPS</p>
                            {vpsHealth && !vpsHealth.checking && (
                                <span className={`text-[10px] font-bold ${vpsHealth.ok ? "text-emerald-500" : "text-red-500"}`}>
                                    {vpsHealth.ok ? `Online (${vpsHealth.status} · ${vpsHealth.latencyMs}ms)` : "Offline"}
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-1.5">
                            <input
                                type="url"
                                className="bg-transparent border-none text-[11px] font-semibold text-foreground w-full focus:ring-0 outline-none p-0 truncate"
                                value={proyecto.productionUrl || ""}
                                onChange={(e) => setProyecto({ ...proyecto, productionUrl: e.target.value })}
                                onBlur={(e) => handleProductionUrlChange(e.target.value)}
                                placeholder="https://app-cliente.com"
                            />
                            {proyecto.productionUrl && (
                                <button
                                    type="button"
                                    onClick={checkVpsHealth}
                                    disabled={vpsHealth?.checking}
                                    className="text-[10px] px-1.5 py-0.5 rounded bg-mie-primary/10 text-mie-primary hover:bg-mie-primary/20 font-bold shrink-0"
                                >
                                    {vpsHealth?.checking ? "..." : "Ping VPS"}
                                </button>
                            )}
                        </div>
                    </div>
                    <div className="mt-2 border-t border-border/50 pt-2">
                        <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider mb-1">Herramientas</p>
                        <input 
                            type="text" 
                            className="bg-transparent border-none text-xs font-semibold text-mie-purple w-full focus:ring-0 outline-none p-0"
                            value={proyecto.herramientasUsadas || ""}
                            onChange={(e) => setProyecto({...proyecto, herramientasUsadas: e.target.value})}
                            onBlur={(e) => handleToolsChange(e.target.value)}
                            placeholder="n8n, Make, OpenAI..."
                        />
                    </div>
                </div>

                {/* Commercial Summary Card (Now ROI metrics) */}
                <div className="p-4 bg-card ring-1 ring-border rounded-2xl flex flex-col justify-center shadow-sm">
                    <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider mb-1">Ingresos vs Costos</p>
                    <div className="flex justify-between items-end mb-1">
                        <span className="text-xs font-bold text-muted-foreground">Ingreso:</span>
                        <span className="text-sm font-black text-foreground">{formatCurrency(financials.ingreso, cotizacion?.moneda || "COP")}</span>
                    </div>
                    <div className="flex justify-between items-end mb-2">
                        <span className="text-xs font-bold text-muted-foreground">Costos:</span>
                        <span className="text-sm font-black text-rose-500">-{formatCurrency(totalCostos)}</span>
                    </div>
                    <div className="flex justify-between items-end border-t border-border pt-1">
                        <span className="text-[10px] font-bold text-muted-foreground uppercase">Rentabilidad Bruta</span>
                        <span className="text-lg font-black text-emerald-600 flex items-center gap-1">
                            <TrendingUp size={14} /> {formatCurrency(financials.ingreso - totalCostos, cotizacion?.moneda || "COP")}
                        </span>
                    </div>
                </div>
            </div>

            {/* TAB SELECTOR */}
            <div className="flex gap-4 border-b border-border mb-6 overflow-x-auto whitespace-nowrap -mx-1 px-1">
                <button 
                    onClick={() => setActiveTab("tasks")}
                    className={`pb-3 text-xs sm:text-sm font-bold flex items-center gap-2 border-b-2 shrink-0 transition-colors ${activeTab === "tasks" ? "border-mie-primary text-mie-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                >
                    <LayoutList size={16}/> Tablero de Tareas
                </button>
                <button 
                    onClick={() => setActiveTab("reportes")}
                    className={`pb-3 text-xs sm:text-sm font-bold flex items-center gap-2 border-b-2 shrink-0 transition-colors ${activeTab === "reportes" ? "border-mie-primary text-mie-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                >
                    <Wrench size={16}/> Ajustes y Bugs
                    {tareas.filter(t => (t.origen === "CLIENTE" || t.origen === "COMERCIAL" || t.tipo === "bug" || t.tipo === "ajuste") && t.estado !== "COMPLETADO").length > 0 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-500">
                            {tareas.filter(t => (t.origen === "CLIENTE" || t.origen === "COMERCIAL" || t.tipo === "bug" || t.tipo === "ajuste") && t.estado !== "COMPLETADO").length}
                        </span>
                    )}
                </button>
                <button 
                    onClick={() => setActiveTab("github")}
                    className={`pb-3 text-xs sm:text-sm font-bold flex items-center gap-2 border-b-2 shrink-0 transition-colors ${activeTab === "github" ? "border-mie-primary text-mie-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                >
                    <Github size={16}/> GitHub Webhooks
                </button>
                <button 
                    onClick={() => setActiveTab("bitacora")}
                    className={`pb-3 text-xs sm:text-sm font-bold flex items-center gap-2 border-b-2 shrink-0 transition-colors ${activeTab === "bitacora" ? "border-mie-primary text-mie-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                >
                    <BookOpen size={16}/> Bitácora
                </button>
                <button 
                    onClick={() => setActiveTab("finanzas")}
                    className={`pb-3 text-xs sm:text-sm font-bold flex items-center gap-2 border-b-2 shrink-0 transition-colors ${activeTab === "finanzas" ? "border-mie-primary text-mie-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                >
                    <DollarSign size={16}/> Finanzas
                </button>
                <button 
                    onClick={() => setActiveTab("documentos")}
                    className={`pb-3 text-xs sm:text-sm font-bold flex items-center gap-2 border-b-2 shrink-0 transition-colors ${activeTab === "documentos" ? "border-mie-primary text-mie-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                >
                    <FileText size={16}/> Documentos
                </button>
            </div>

            {/* MAIN CONTENT AREA */}
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                
                {/* Left Area (Takes up 3 columns) */}
                <div className="lg:col-span-3 space-y-6">
                    
                    {activeTab === "tasks" && (
                        <div className="bg-card ring-1 ring-border rounded-3xl p-4 sm:p-6 shadow-sm min-h-[500px]">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
                                <div>
                                    <h2 className="text-lg font-bold flex items-center gap-2">
                                        <LayoutList size={20} className="text-mie-primary" />
                                        Tablero de Tareas
                                    </h2>
                                    <p className="text-xs text-muted-foreground mt-0.5">Gestión de tareas, bugs y requerimientos del proyecto</p>
                                </div>
                                <div className="flex flex-wrap gap-2 items-center">
                                    <div className="flex bg-muted/50 p-1 rounded-xl mr-2">
                                        <button
                                            type="button"
                                            onClick={() => setTaskViewMode("linear")}
                                            title="Vista tipo Linear por Fases"
                                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors ${taskViewMode === "linear" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                                        >
                                            <Layers size={13} /> Linear
                                        </button>
                                        <button 
                                            type="button"
                                            onClick={() => setTaskViewMode("board")}
                                            title="Vista Kanban por Estado"
                                            className={`p-1.5 rounded-lg transition-colors ${taskViewMode === "board" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                                        >
                                            <Kanban size={14} />
                                        </button>
                                        <button 
                                            type="button"
                                            onClick={() => setTaskViewMode("list")}
                                            title="Vista Lista"
                                            className={`p-1.5 rounded-lg transition-colors ${taskViewMode === "list" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                                        >
                                            <List size={14} />
                                        </button>
                                    </div>
                                    {proyecto.canEdit !== false && (
                                        <>
                                            <input
                                                ref={localPlanInputRef}
                                                type="file"
                                                accept=".md,text/markdown"
                                                className="hidden"
                                                onChange={(e) => void handleSyncPlanFromLocalFile(e)}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => localPlanInputRef.current?.click()}
                                                disabled={isSyncingPlan}
                                                title="Cargar _BLUEPRINT/PLAN_DE_TRABAJO.md desde tu carpeta local"
                                                className="bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors"
                                            >
                                                <FolderOpen size={14} />
                                                <span className="hidden sm:inline">Desde local</span>
                                            </button>
                                        </>
                                    )}
                                    {(proyecto.githubRepo || proyecto.localPath) && proyecto.canEdit !== false && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => void handleActualizarPlanAuto()}
                                                disabled={isSyncingPlan}
                                                title="Leer _BLUEPRINT/PLAN_DE_TRABAJO.md automáticamente de la carpeta del proyecto y actualizar CRM + GitHub"
                                                className="bg-mie-blue/10 hover:bg-mie-blue/20 text-mie-blue px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors"
                                            >
                                                {isSyncingPlan ? <Loader2 size={14} className="animate-spin" /> : <FolderOpen size={14} />}
                                                <span className="hidden sm:inline">{isSyncingPlan ? "Actualizando..." : "Actualizar Plan"}</span>
                                            </button>
                                            {proyecto.githubRepo && missingPlanInGithub && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleSyncPlan(true)}
                                                    disabled={isSyncingPlan}
                                                    className="bg-amber-500/15 hover:bg-amber-500/25 text-amber-500 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors"
                                                >
                                                    <Plus size={13} /> Crear _BLUEPRINT/PLAN_DE_TRABAJO.md
                                                </button>
                                            )}
                                        </>
                                    )}
                                    {proyecto.canEdit !== false && (
                                        <>
                                            <button 
                                                onClick={() => setShowAiTask(true)}
                                                className="bg-mie-purple/10 hover:bg-mie-purple/20 text-mie-purple px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors"
                                            >
                                                <Sparkles size={14} /> IA Generador
                                            </button>
                                            <button 
                                                onClick={() => setShowCreateTask(true)}
                                                className="bg-mie-primary text-white hover:bg-mie-primary/90 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors"
                                            >
                                                <Plus size={14} /> Nueva Tarea
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                            
                            {taskViewMode === "linear" ? (
                                <LinearPlanView onTaskClick={(t) => setSelectedTask(t)} />
                            ) : taskViewMode === "board" ? (
                                <TaskBoard onTaskClick={(t) => setSelectedTask(t)} readOnly={proyecto.canEdit === false} />
                            ) : (
                                <div className="h-[500px]">
                                    <TaskListView tareas={tareas} />
                                </div>
                            )}
                        </div>
                    )}

                    {activeTab === "reportes" && (
                        <ReportesClientePanel
                            proyecto={proyecto}
                            onProyectoUpdated={(patch) => setProyecto((prev) => (prev ? { ...prev, ...patch } : prev))}
                            onTaskClick={(t) => setSelectedTask(t)}
                        />
                    )}

                    {activeTab === "github" && (
                        <div className="bg-card ring-1 ring-border rounded-3xl p-6 shadow-sm min-h-[500px]">
                            <div className="mb-4">
                                <h2 className="text-lg font-bold flex items-center gap-2">
                                    <Github size={20} className="text-foreground" />
                                    Conexión GitHub
                                </h2>
                                <p className="text-xs text-muted-foreground mt-0.5">Control de versiones, PRs y commits para este proyecto</p>
                            </div>
                            <div className="min-h-[460px]">
                                <GitHubPanel
                                    githubRepo={proyecto.githubRepo || null}
                                    proyectoId={proyecto.id}
                                    localPath={proyecto.localPath || null}
                                    projectTitle={proyecto.titulo}
                                    clienteNombre={proyecto.clienteNombre}
                                    fasesJson={cotizacion?.fasesJson || null}
                                    tituloPropuesta={cotizacion?.tituloPropuesta || null}
                                    onProjectUpdated={(patch) => {
                                        setProyecto((prev) => (prev ? { ...prev, ...patch } : prev));
                                        if (patch.githubRepo) {
                                            loadTareas(proyecto.id);
                                            loadMilestones(proyecto.id);
                                        }
                                    }}
                                />
                            </div>
                        </div>
                    )}

                    {activeTab === "bitacora" && (
                        <div className="bg-card ring-1 ring-border rounded-3xl p-6 shadow-sm min-h-[500px]">
                            <BitacoraPanel proyectoId={proyecto.id} />
                        </div>
                    )}

                    {activeTab === "finanzas" && (
                        <div className="space-y-6">
                            <div className="bg-card ring-1 ring-border rounded-3xl p-6 shadow-sm">
                                <IngresosPanel proyectoId={proyecto.id} monedaBase={cotizacion?.moneda || "COP"} />
                            </div>
                            <div className="bg-card ring-1 ring-border rounded-3xl p-6 shadow-sm">
                                <GastosPanel
                                    proyectoId={proyecto.id}
                                    valorProyecto={cotizacion?.totalProyectoCore || 0}
                                    moneda={cotizacion?.moneda || "COP"}
                                />
                            </div>
                        </div>
                    )}

                    {activeTab === "documentos" && (
                        <DocumentosPanel
                            proyectoId={proyecto.id}
                            cotizacionId={proyecto.cotizacionId}
                            driveFolderUrl={proyecto.driveFolderUrl || null}
                            onDriveUpdated={(folderId, folderUrl) =>
                                setProyecto({ ...proyecto, driveFolderId: folderId, driveFolderUrl: folderUrl })
                            }
                        />
                    )}

                </div>

                {/* Right Side (1 column) */}
                <div className="space-y-6">
                    {/* Developer Assignment (Multi-select for shared projects) */}
                    <div className="bg-card ring-1 ring-border rounded-3xl p-5 shadow-sm">
                        <h3 className="font-bold text-sm mb-2.5 flex items-center gap-2">
                            <ShieldCheck size={16} className="text-mie-primary" /> Desarrolladores asignados
                        </h3>
                        <p className="text-[11px] text-muted-foreground mb-3">
                            Selecciona uno o varios (ej. Daniel + Cristian) para trabajar este proyecto en conjunto.
                        </p>
                        <div className="flex flex-wrap gap-2">
                            {equipo
                                .filter((u) => {
                                    const email = u.email.toLowerCase();
                                    const handleActualizarPlanAuto = async () => {
        if (!proyecto) return;
        if (!supportsDirectoryPicker()) {
            localPlanInputRef.current?.click();
            return;
        }
        setIsSyncingPlan(true);
        try {
            let handle = await getSavedProjectDirHandle(proyecto.id);
            if (!handle || !(await ensureDirReadPermission(handle, true))) {
                handle = await pickAndSaveProjectDirHandle(proyecto.id);
            }
            if (!handle) {
                setIsSyncingPlan(false);
                return;
            }
            const markdown = await readPlanFromDirectoryHandle(handle);
            const res = await fetch(`/api/proyectos/${proyecto.id}/sync-plan`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ markdown }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || "No se pudo actualizar el plan");
            }
            setToast({
                message: `Plan actualizado: ${data.phasesSynced} fases, ${data.tasksSynced} tareas${data.githubSynced ? " (CRM + GitHub)" : ""}`,
                type: "success",
            });
            loadTareas(proyecto.id);
            loadMilestones(proyecto.id);
        } catch (err: unknown) {
            if (err instanceof Error && err.name === "AbortError") {
                setIsSyncingPlan(false);
                return;
            }
            // Chrome/Edge bloquean showDirectoryPicker en carpetas de OneDrive/sistema: usar selector de archivo directo
            setIsSyncingPlan(false);
            localPlanInputRef.current?.click();
            return;
        } finally {
            setIsSyncingPlan(false);
        }
    };

    return (
                                        email === "daniel.makeiteasy@gmail.com" ||
                                        email === "cristian.makeiteasy@gmail.com" ||
                                        u.rol === "desarrollador" ||
                                        (u.cargo || "").toLowerCase().includes("desarrollador")
                                    );
                                })
                                .map((u) => {
                                const currentEmails = (proyecto.desarrolladorEmail || "")
                                    .split(",")
                                    .map((s) => s.trim().toLowerCase())
                                    .filter(Boolean);
                                const selected = currentEmails.includes(u.email.toLowerCase());
                                const handleActualizarPlanAuto = async () => {
        if (!proyecto) return;
        if (!supportsDirectoryPicker()) {
            localPlanInputRef.current?.click();
            return;
        }
        setIsSyncingPlan(true);
        try {
            let handle = await getSavedProjectDirHandle(proyecto.id);
            if (!handle || !(await ensureDirReadPermission(handle, true))) {
                handle = await pickAndSaveProjectDirHandle(proyecto.id);
            }
            if (!handle) {
                setIsSyncingPlan(false);
                return;
            }
            const markdown = await readPlanFromDirectoryHandle(handle);
            const res = await fetch(`/api/proyectos/${proyecto.id}/sync-plan`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ markdown }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || "No se pudo actualizar el plan");
            }
            setToast({
                message: `Plan actualizado: ${data.phasesSynced} fases, ${data.tasksSynced} tareas${data.githubSynced ? " (CRM + GitHub)" : ""}`,
                type: "success",
            });
            loadTareas(proyecto.id);
            loadMilestones(proyecto.id);
        } catch (err: unknown) {
            if (err instanceof Error && err.name === "AbortError") {
                setIsSyncingPlan(false);
                return;
            }
            // Chrome/Edge bloquean showDirectoryPicker en carpetas de OneDrive/sistema: usar selector de archivo directo
            setIsSyncingPlan(false);
            localPlanInputRef.current?.click();
            return;
        } finally {
            setIsSyncingPlan(false);
        }
    };

    return (
                                    <button
                                        key={u.id}
                                        type="button"
                                        disabled={proyecto.canEdit === false}
                                        onClick={() =>
                                            setPendingDevToggle({
                                                email: u.email,
                                                nombre: u.nombre,
                                                willGrant: !selected,
                                            })
                                        }
                                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all disabled:opacity-50 ${
                                            selected
                                                ? "bg-mie-primary/15 border-mie-primary text-mie-primary"
                                                : "bg-muted/40 border-border text-muted-foreground hover:text-foreground"
                                        }`}
                                    >
                                        {selected ? "✓ " : ""}{u.nombre}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Milestones Panel */}
                    <div className="h-[300px]">
                        <MilestonesView proyectoId={proyecto.id} />
                    </div>

                    {/* Notes Panel */}
                    <div className="bg-card ring-1 ring-border rounded-3xl p-6 shadow-sm">
                        <h3 className="font-bold text-sm mb-3 flex items-center gap-2"><Cpu size={16} className="text-mie-purple" /> Notas Técnicas</h3>
                        <textarea
                            className="w-full p-4 bg-muted/30 border border-border rounded-2xl focus:ring-2 focus:ring-mie-purple outline-none resize-none text-xs text-foreground"
                            placeholder="Enlace a repositorios, credenciales de staging..."
                            rows={6}
                            value={proyecto.notas || ""}
                            onChange={(e) => setProyecto({...proyecto, notas: e.target.value})}
                            onBlur={(e) => handleNotesChange(e.target.value)}
                        />
                    </div>
                </div>
            </div>

            {/* Modals */}
            {showCreateTask && (
                <CreateTaskModal 
                    proyectoId={proyecto.id} 
                    onClose={() => setShowCreateTask(false)} 
                />
            )}
            
            {showAiTask && (
                <AiTaskGenerator 
                    proyectoId={proyecto.id} 
                    cotizacionId={proyecto.cotizacionId}
                    onClose={() => setShowAiTask(false)}
                    onSuccess={() => {
                        setShowAiTask(false);
                        setToast({ message: "Tareas generadas con éxito", type: "success" });
                        loadTareas(proyecto.id);
                    }}
                />
            )}

            {selectedTask && (
                <TaskPanel 
                    task={selectedTask} 
                    onClose={() => setSelectedTask(null)} 
                />
            )}

            <Modal isOpen={showFlowModal} onClose={() => setShowFlowModal(false)} title={isEditingFlow ? "Editar Integración" : "Agregar Integración"}>
                <form onSubmit={handleFlowSubmit} className="space-y-4 text-sm">
                    <div>
                        <label className="block text-xs font-bold uppercase text-muted-foreground mb-1.5">Nombre del Flujo *</label>
                        <input type="text" required className="w-full px-3 py-2.5 bg-muted rounded-xl ring-1 ring-border focus:ring-2 focus:ring-mie-blue outline-none" value={flowForm.nombre} onChange={(e) => setFlowForm(prev => ({ ...prev, nombre: e.target.value }))} />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold uppercase text-muted-foreground mb-1.5">Tipo</label>
                            <select className="w-full px-3 py-2.5 bg-muted rounded-xl ring-1 ring-border outline-none" value={flowForm.tipo} onChange={(e) => setFlowForm(prev => ({ ...prev, tipo: e.target.value }))}>
                                <option value="WhatsApp AI Agent">WhatsApp AI Agent</option>
                                <option value="CRM Sync">CRM Sync</option>
                                <option value="Invoicing Bot">Invoicing Bot</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-bold uppercase text-muted-foreground mb-1.5">Estado</label>
                            <select className="w-full px-3 py-2.5 bg-muted rounded-xl ring-1 ring-border outline-none" value={flowForm.estado} onChange={(e) => setFlowForm(prev => ({ ...prev, estado: e.target.value as any }))}>
                                <option value="ACTIVO">ACTIVO</option>
                                <option value="PAUSADO">PAUSADO</option>
                                <option value="ERROR">ERROR</option>
                            </select>
                        </div>
                    </div>
                    <div className="flex gap-3 pt-3">
                        <button type="submit" className="flex-1 bg-mie-blue text-white font-bold py-3 rounded-xl">{isEditingFlow ? "Guardar" : "Crear"}</button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                isOpen={!!pendingDevToggle}
                title={pendingDevToggle?.willGrant ? "Confirmar acceso al proyecto" : "Quitar acceso al proyecto"}
                message={
                    pendingDevToggle?.willGrant
                        ? `¿Estás seguro de dar acceso a ${pendingDevToggle.nombre} para trabajar este proyecto?`
                        : `¿Estás seguro de quitar el acceso a ${pendingDevToggle?.nombre} de este proyecto?`
                }
                onCancel={() => setPendingDevToggle(null)}
                onConfirm={async () => {
                    if (!pendingDevToggle || !proyecto) return;
                    const targetEmail = pendingDevToggle.email.toLowerCase();
                    const currentEmails = (proyecto.desarrolladorEmail || "")
                        .split(",")
                        .map((s) => s.trim().toLowerCase())
                        .filter(Boolean);
                    const nextEmails = pendingDevToggle.willGrant
                        ? Array.from(new Set([...currentEmails, targetEmail]))
                        : currentEmails.filter((e) => e !== targetEmail);
                    const nextNames = equipo
                        .filter((m) => nextEmails.includes(m.email.toLowerCase()))
                        .map((m) => m.nombre);
                    setPendingDevToggle(null);
                    try {
                        await updateProyecto(proyecto.id, {
                            desarrolladorEmail: nextEmails.length > 0 ? nextEmails.join(", ") : null,
                            desarrolladorNombre: nextNames.length > 0 ? nextNames.join(", ") : null,
                        });
                        setToast({
                            message: nextNames.length > 0
                                ? `Acceso actualizado: ${nextNames.join(", ")}`
                                : "Asignación removida",
                            type: "success",
                        });
                    } catch {
                        setToast({ message: "No tienes permiso para cambiar responsables", type: "error" });
                    }
                }}
            />

            {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
            
            {showInvoiceModal && proyecto && (
                <InvoiceModal 
                    isOpen={showInvoiceModal} 
                    onClose={() => setShowInvoiceModal(false)} 
                    proyecto={proyecto} 
                    cotizacion={cotizaciones.find(c => c.id === proyecto.cotizacionId) || null} 
                />
            )}
        </div>
    );
}
