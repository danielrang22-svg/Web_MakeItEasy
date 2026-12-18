"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { useCotizacionesStore, getFilteredCotizaciones } from "@/lib/state/cotizacionesStore";
import { useLeadsStore } from "@/lib/state/leadsStore";
import { useEmpresasStore } from "@/lib/state/empresasStore";
import { useContactosStore } from "@/lib/state/contactosStore";
import { exportCotizacionClientePDF, exportContratoPDF, ContratoExportData } from "@/lib/utils/exportPDF";
import { Cotizacion, Etapa, EstadoCotizacion, CotizacionCreateData, CotizacionUpdateData } from "@/lib/types";
import { formatCurrency } from "@/lib/constants";
import { Modal, Toast, ConfirmDialog } from "@/components/ui/SharedUI";
import { useRouter } from "next/navigation";
import { useProyectosStore } from "@/lib/state/proyectosStore";
import ImportQuoteModal from "@/components/cotizaciones/ImportQuoteModal";
import {
    Search, FileText, Plus, Pencil, Trash2, Eye, Download,
    Building2, User, DollarSign, Cpu, CheckCircle, Clock, Filter, X, ArrowRight, Archive, Sparkles,
    ChevronDown, Send, Users, Link2, UploadCloud, Github, MessageCircle
} from "lucide-react";
import { TipoDocumentoLegal, EntidadFirmante, ENTIDADES_LEGALES } from "@/lib/utils/contratoTemplate";
import { CotizacionView } from "@/components/cotizaciones/CotizacionView";
import AIBriefInput, { AiProposal } from "@/components/cotizaciones/AIBriefInput";
import QuotationForm from "@/components/cotizaciones/QuotationForm";
import { buildInitialPlanMarkdown } from "@/lib/github/planTemplate";
import {
    extractCleanLocalPath,
    getLocalBridgeStatus,
    initLocalProjectViaBridge,
    pickLocalFolderViaBridge,
} from "@/lib/local/localBridgeClient";

const LOCAL_PROJECTS_ROOT = "C:\\Users\\USUARIO\\OneDrive\\Documentos\\PROYECTOS";

function buildDefaultLocalPath(empresaNombre: string): string {
    const slug = (empresaNombre || "proyecto")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || "proyecto";
    return `${LOCAL_PROJECTS_ROOT}\\mie-${slug}`;
}

const ESTADO_STYLES: Record<EstadoCotizacion, { bg: string; text: string; dot: string; icon: React.ReactNode; label: string }> = {
    [EstadoCotizacion.BORRADOR]: { bg: "bg-gray-100 dark:bg-gray-800", text: "text-gray-600 dark:text-gray-400", dot: "#9ca3af", icon: <Clock size={12} />, label: "Borrador" },
    [EstadoCotizacion.REVISION_TECNICA]: { bg: "bg-amber-100 dark:bg-amber-900/30", text: "text-amber-600", dot: "#f59e0b", icon: <Eye size={12} />, label: "Revisión Técnica" },
    [EstadoCotizacion.APROBADA_TECNICAMENTE]: { bg: "bg-teal-100 dark:bg-teal-900/30", text: "text-teal-600", dot: "#14b8a6", icon: <CheckCircle size={12} />, label: "Aprobada Tec." },
    [EstadoCotizacion.ENVIADA_CLIENTE]:  { bg: "bg-blue-100 dark:bg-blue-900/30", text: "text-mie-primary", dot: "#3b82f6", icon: <Send size={12} />, label: "Enviada" },
    [EstadoCotizacion.APROBADA_CLIENTE]: { bg: "bg-green-100 dark:bg-green-900/30", text: "text-green-600", dot: "#22c55e", icon: <CheckCircle size={12} />, label: "Aprobada Cliente" },
    [EstadoCotizacion.ACEPTADO]: { bg: "bg-teal-100 dark:bg-teal-900/30", text: "text-teal-600", dot: "#14b8a6", icon: <CheckCircle size={12} />, label: "Aceptado" },
    [EstadoCotizacion.EN_DESARROLLO]: { bg: "bg-indigo-100 dark:bg-indigo-900/30", text: "text-indigo-600", dot: "#6366f1", icon: <Clock size={12} />, label: "En Desarrollo" },
    [EstadoCotizacion.EN_REVISION]: { bg: "bg-pink-100 dark:bg-pink-900/30", text: "text-pink-600", dot: "#ec4899", icon: <Eye size={12} />, label: "En Revisión" },
    [EstadoCotizacion.GANADO]: { bg: "bg-green-100 dark:bg-green-900/30", text: "text-green-600", dot: "#22c55e", icon: <CheckCircle size={12} />, label: "Ganado" },
    [EstadoCotizacion.COMPLETADO]: { bg: "bg-slate-100 dark:bg-slate-800", text: "text-slate-600 dark:text-slate-400", dot: "#64748b", icon: <CheckCircle size={12} />, label: "Completado" },
    [EstadoCotizacion.RECHAZADA_CLIENTE]:{ bg: "bg-red-100 dark:bg-red-900/30", text: "text-red-500", dot: "#ef4444", icon: <XCircleIcon size={12} />, label: "Rechazada Cliente" },
};

function XCircleIcon({ size }: { size: number }) {
    return (
        <span style={{ fontSize: `${size}px` }}>❌</span>
    );
}

export default function CotizacionesPage() {
    const router = useRouter();
    const store = useCotizacionesStore();
    const { cotizaciones, loadCotizaciones, createCotizacion, updateCotizacion, deleteCotizacion, setSearchQuery, searchQuery } = store;
    const { leads, loadLeads } = useLeadsStore();
    const { empresas, loadEmpresas } = useEmpresasStore();
    const { contactos, loadContactos } = useContactosStore();
    const { generarDesdeCotizacion, loadProyectos, loadOrdenes, proyectos } = useProyectosStore();

    const [showForm, setShowForm] = useState(false);
    const [showAiBrief, setShowAiBrief] = useState(false);
    const [showImport, setShowImport] = useState(false);
    const [aiPrefilledData, setAiPrefilledData] = useState<AiProposal | null>(null);
    const [linkedLeadId, setLinkedLeadId] = useState<string | null>(null);
    const [editingCot, setEditingCot] = useState<Cotizacion | null>(null);
    const [viewingCot, setViewingCot] = useState<Cotizacion | null>(null);
    const [clientView, setClientView] = useState(false);
    const [deletingCot, setDeletingCot] = useState<Cotizacion | null>(null);
    const [toast, setToast] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);
    const [filterEmpresa, setFilterEmpresa] = useState("");
    const [filterContacto, setFilterContacto] = useState("");
    const [filterEstado, setFilterEstado] = useState("");
    const [activeTab, setActiveTab] = useState<"todas" | "activas" | "aprobadas" | "ganadas" | "cerradas">("todas");
    const [contratosList, setContratosList] = useState<Array<{
        id: string;
        cotizacionId: string;
        estado: string;
        tipo?: string;
        entidadFirmante?: string;
        origen?: string;
        version?: number;
        archivoUrl?: string | null;
        condicionesPago?: string | null;
        contenidoPlantilla?: string;
    }>>([]);
    const [quickStateMenu, setQuickStateMenu] = useState<string | null>(null); // cotizacion id with open menu
    const quickStateRef = useRef<HTMLDivElement>(null);
    const [userRole, setUserRole] = useState<string>("");

    useEffect(() => {
        const role = document.cookie.split("mie-role=")[1]?.split(";")[0] || "";
        setUserRole(role);
    }, []);

    // Initializing Project Modal
    const [initProjectCot, setInitProjectCot] = useState<Cotizacion | null>(null);
    const [githubMode, setGithubMode] = useState<"create" | "link">("create");
    const [githubRepoVisibility, setGithubRepoVisibility] = useState<"private" | "public">("private");
    const [existingGithubRepo, setExistingGithubRepo] = useState("");
    const [githubReposList, setGithubReposList] = useState<Array<{ full_name: string; private: boolean }>>([]);
    const [localFolderMode, setLocalFolderMode] = useState<"existing" | "create">("create");
    const [existingLocalPath, setExistingLocalPath] = useState("");
    const [driveMode, setDriveMode] = useState<"create" | "link">("create");
    const [existingDriveUrl, setExistingDriveUrl] = useState("");
    const [equipo, setEquipo] = useState<Array<{ id: string; nombre: string; email: string; rol: string; cargo?: string }>>([]);
    const [selectedDevEmails, setSelectedDevEmails] = useState<string[]>([]);
    const [isInitializing, setIsInitializing] = useState(false);

    // Contract generation state
    const [contractModalCot, setContractModalCot] = useState<Cotizacion | null>(null);
    const [editingContractId, setEditingContractId] = useState<string | null>(null);
    const [contractTipo, setContractTipo] = useState<TipoDocumentoLegal>("CONTRATO_Y_NDA");
    const [contractEntidad, setContractEntidad] = useState<EntidadFirmante>("VIBRAND");
    const [contractOrigen, setContractOrigen] = useState<"AUTOMATICO" | "CARGADO">("AUTOMATICO");
    const [contractArchivoUrl, setContractArchivoUrl] = useState<string | null>(null);
    const [contractCustomText, setContractCustomText] = useState("");
    const [contractFileName, setContractFileName] = useState("");
    const [contractYaFirmado, setContractYaFirmado] = useState(false);
    const [isUploadingContractFile, setIsUploadingContractFile] = useState(false);
    const [contractTrm, setContractTrm] = useState("1");
    const [contractPago, setContractPago] = useState("50% de anticipo para iniciar el desarrollo y 50% contra entrega final y puesta en marcha.");
    const [generatedContractUrl, setGeneratedContractUrl] = useState<string | null>(null);
    const [isGeneratingContract, setIsGeneratingContract] = useState(false);
    const [copiedContract, setCopiedContract] = useState(false);
    const [aiContractPrompt, setAiContractPrompt] = useState("");
    const [isAiAssistingContract, setIsAiAssistingContract] = useState(false);
    const [showContractAiBox, setShowContractAiBox] = useState(false);
    const [contractWorkMode, setContractWorkMode] = useState<"file" | "manual" | "ai">("file");
    const [exportPdfCot, setExportPdfCot] = useState<Cotizacion | null>(null);

    function openGenerateContract(cot: Cotizacion, mode: "create" | "update" | "otrosi" = "create") {
        const pending = contratosList.find((c) => c.cotizacionId === cot.id && c.estado === "PENDIENTE");
        setContractModalCot(cot);
        if (mode === "update" && pending) {
            setEditingContractId(pending.id);
            setContractTipo((pending.tipo as TipoDocumentoLegal) || "CONTRATO_Y_NDA");
            setContractEntidad((pending.entidadFirmante as EntidadFirmante) || "VIBRAND");
            setContractOrigen("CARGADO");
            setContractArchivoUrl(pending.archivoUrl || null);
            setContractCustomText(pending.contenidoPlantilla || "");
            setContractFileName(pending.archivoUrl ? "PDF actual adjunto" : "");
            setContractYaFirmado(false);
            setContractTrm(cot.moneda === "USD" ? "4000" : "1");
            setContractPago(pending.condicionesPago || "50% de anticipo para iniciar el desarrollo y 50% contra entrega final y puesta en marcha.");
        } else {
            setEditingContractId(null);
            setContractTipo(mode === "otrosi" ? "OTROSI" : "CONTRATO_Y_NDA");
            setContractEntidad("VIBRAND");
            setContractOrigen("AUTOMATICO");
            setContractArchivoUrl(null);
            setContractCustomText("");
            setContractFileName("");
            setContractYaFirmado(false);
            setContractTrm(cot.moneda === "USD" ? "4000" : "1");
            setContractPago(
                mode === "otrosi"
                    ? "Modificación / adición al contrato principal:"
                    : "50% de anticipo para iniciar el desarrollo y 50% contra entrega final y puesta en marcha."
            );
        }
        setGeneratedContractUrl(null);
        setCopiedContract(false);
        setAiContractPrompt("");
        setShowContractAiBox(false);
        setContractWorkMode(mode === "update" ? "manual" : "file");
    }

    async function handleAiAssistContract() {
        if (!contractModalCot) return;
        if (!aiContractPrompt.trim()) {
            setToast({ message: "Escribe qué deseas actualizar o agregar con la IA.", type: "error" });
            return;
        }
        setIsAiAssistingContract(true);
        try {
            const isOtrosi = contractTipo === "OTROSI" && !editingContractId;
            const res = await fetch("/api/contratos/asistir-ai", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    mode: isOtrosi ? "otrosi" : "update",
                    instrucciones: aiContractPrompt,
                    contenidoActual: contractCustomText,
                    entidadFirmante: contractEntidad,
                    cotizacion: {
                        codigo: contractModalCot.codigo,
                        empresaNombre: contractModalCot.empresaNombre,
                        contactoNombre: contractModalCot.contactoNombre,
                        tituloPropuesta: contractModalCot.tituloPropuesta,
                        totalProyectoCore: contractModalCot.totalProyectoCore,
                        moneda: contractModalCot.moneda,
                    },
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "No se pudo generar con IA");
            setContractOrigen("CARGADO");
            setContractCustomText(data.text || "");
            setToast({
                message: isOtrosi ? "Borrador de Otrosí generado con IA" : "Contrato actualizado con IA",
                type: "success",
            });
        } catch (err: unknown) {
            setToast({
                message: err instanceof Error ? err.message : "Error al usar IA en el contrato",
                type: "error",
            });
        } finally {
            setIsAiAssistingContract(false);
        }
    }

    async function handleContractFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsUploadingContractFile(true);
        try {
            const fd = new FormData();
            fd.append("file", file);
            const res = await fetch("/api/uploads/contratos", { method: "POST", body: fd });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Error al subir archivo");
            setContractArchivoUrl(data.archivoUrl || null);
            setContractCustomText(data.extractedText || "");
            setContractFileName(data.fileName || file.name);
            setToast({ message: `Archivo cargado: ${data.fileName || file.name}`, type: "success" });
        } catch (err: unknown) {
            setToast({ message: err instanceof Error ? err.message : "Error al cargar archivo", type: "error" });
        } finally {
            setIsUploadingContractFile(false);
            e.target.value = "";
        }
    }

    useEffect(() => { 
        loadCotizaciones(); 
        loadLeads(); 
        loadEmpresas(); 
        loadContactos(); 
        loadProyectos();
        loadOrdenes();
        fetch("/api/usuarios/equipo")
            .then((r) => (r.ok ? r.json() : []))
            .then((list) => { if (Array.isArray(list)) setEquipo(list); })
            .catch(() => {});
        fetch("/api/contratos")
            .then((r) => (r.ok ? r.json() : []))
            .then((list) => { if (Array.isArray(list)) setContratosList(list); })
            .catch(() => {});
    }, [loadCotizaciones, loadLeads, loadEmpresas, loadContactos, loadProyectos, loadOrdenes]);

    // Close quick state menu when clicking outside
    useEffect(() => {
        function handleClickOutside(e: MouseEvent) {
            if (quickStateRef.current && !quickStateRef.current.contains(e.target as Node)) {
                setQuickStateMenu(null);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const uniqueEmpresas = [...new Set(cotizaciones.map((c) => c.empresaNombre))].filter(Boolean).sort();
    const uniqueContactos = [...new Set(cotizaciones.map((c) => c.contactoNombre))].filter(Boolean).sort();

    let filtered = getFilteredCotizaciones(store);
    
    if (activeTab === "activas") {
        filtered = filtered.filter(c =>
            c.estado === EstadoCotizacion.BORRADOR ||
            c.estado === EstadoCotizacion.REVISION_TECNICA ||
            c.estado === EstadoCotizacion.APROBADA_TECNICAMENTE ||
            c.estado === EstadoCotizacion.ENVIADA_CLIENTE
        );
    } else if (activeTab === "aprobadas") {
        filtered = filtered.filter(c =>
            c.estado === EstadoCotizacion.APROBADA_CLIENTE ||
            c.estado === EstadoCotizacion.ACEPTADO ||
            c.estado === EstadoCotizacion.EN_DESARROLLO ||
            c.estado === EstadoCotizacion.EN_REVISION
        );
    } else if (activeTab === "ganadas") {
        filtered = filtered.filter(c =>
            c.estado === EstadoCotizacion.GANADO ||
            c.estado === EstadoCotizacion.COMPLETADO
        );
    } else if (activeTab === "cerradas") {
        filtered = filtered.filter(c => c.estado === EstadoCotizacion.RECHAZADA_CLIENTE);
    }

    if (filterEmpresa) filtered = filtered.filter((c) => c.empresaNombre === filterEmpresa);
    if (filterContacto) filtered = filtered.filter((c) => c.contactoNombre === filterContacto);
    if (filterEstado) filtered = filtered.filter((c) => c.estado === filterEstado);

    const hasActiveFilters = filterEmpresa || filterContacto || filterEstado;
    function clearFilters() { setFilterEmpresa(""); setFilterContacto(""); setFilterEstado(""); }

    async function handleDelete() {
        if (!deletingCot) return;
        await deleteCotizacion(deletingCot.id);
        setDeletingCot(null);
        setToast({ message: "Cotización eliminada", type: "info" });
    }

    function openCreate() {
        setEditingCot(null);
        setAiPrefilledData(null);
        setLinkedLeadId(null);
        setShowAiBrief(true);
    }

    function openEdit(cot: Cotizacion) {
        setEditingCot(cot);
        setAiPrefilledData(null);
        setShowForm(true);
    }

    function handleAiProposalGenerated(proposal: AiProposal) {
        setAiPrefilledData(proposal);
        setShowAiBrief(false);
        setShowForm(true);
    }

    async function handleQuickStateChange(cot: Cotizacion, newEstado: EstadoCotizacion) {
        setQuickStateMenu(null);
        if (newEstado === EstadoCotizacion.APROBADA_CLIENTE) {
            openGenerateContract(cot);
            return;
        }
        await updateCotizacion(cot.id, { estado: newEstado });
        setToast({ message: `Estado cambiado a: ${newEstado}`, type: "success" });
    }

    async function handleGenerateContractSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!contractModalCot) return;
        setIsGeneratingContract(true);
        try {
            const isUpdate = Boolean(editingContractId);
            const res = await fetch(
                isUpdate ? `/api/contratos/${editingContractId}/actualizar` : "/api/contratos",
                {
                    method: isUpdate ? "PUT" : "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(
                        isUpdate
                            ? {
                                  contenidoPlantilla: contractCustomText,
                                  archivoUrl: contractArchivoUrl,
                                  condicionesPago: contractPago,
                              }
                            : {
                                  cotizacionId: contractModalCot.id,
                                  trmAplicada: parseFloat(contractTrm) || 1.0,
                                  condicionesPago: contractPago,
                                  tipo: contractTipo,
                                  entidadFirmante: contractEntidad,
                                  origen: contractOrigen,
                                  archivoUrl: contractArchivoUrl,
                                  customContenido: contractCustomText,
                                  yaFirmado: contractOrigen === "CARGADO" ? contractYaFirmado : false,
                              }
                    ),
                }
            );

            if (res.ok) {
                const contrato = await res.json();
                setContratosList((prev) =>
                    isUpdate
                        ? prev.map((c) => (c.id === contrato.id ? contrato : c))
                        : [contrato, ...prev]
                );
                const publicLink = `${window.location.origin}/contrato/${contrato.id}`;
                setGeneratedContractUrl(publicLink);
                if (!isUpdate && contractTipo !== "NDA" && contractTipo !== "OTROSI") {
                    await updateCotizacion(contractModalCot.id, { estado: EstadoCotizacion.APROBADA_CLIENTE });
                }
                setToast({
                    message: isUpdate
                        ? `Contrato actualizado (v${contrato.version || 2})`
                        : contractTipo === "OTROSI"
                          ? "Otrosí generado con éxito"
                          : "Documento legal generado con éxito",
                    type: "success",
                });
            } else {
                const err = await res.json().catch(() => ({}));
                setToast({ message: err.error || "Error al procesar contrato", type: "error" });
            }
        } catch (error) {
            console.error(error);
            setToast({ message: "Error de red al generar contrato", type: "error" });
        } finally {
            setIsGeneratingContract(false);
        }
    }

    function copyContractLink() {
        if (!generatedContractUrl) return;
        navigator.clipboard.writeText(generatedContractUrl);
        setCopiedContract(true);
        setTimeout(() => setCopiedContract(false), 2000);
    }

    function openView(cot: Cotizacion, isClient: boolean) {
        setViewingCot(cot);
        setClientView(isClient);
    }

    function handleExportPDF(cot: Cotizacion) {
        try {
            exportCotizacionClientePDF(cot);
            setToast({ message: "PDF de cotización listo — usa Ctrl+P para guardar", type: "success" });
        } catch (err) {
            console.error("PDF export error:", err);
            setToast({ message: "Error al generar PDF", type: "error" });
        }
    }

    function handleExportContratoPDF(contrato: ContratoExportData, cot: Cotizacion) {
        try {
            exportContratoPDF(contrato, cot);
            setToast({ message: "PDF de contrato listo — usa Ctrl+P para guardar", type: "success" });
        } catch (err) {
            console.error("Contrato PDF export error:", err);
            setToast({ message: "Error al generar PDF del contrato", type: "error" });
        }
    }

    async function handleBrowseLocalFolder() {
        if (!initProjectCot) return;
        const subName = buildDefaultLocalPath(initProjectCot.empresaNombre).split("\\").pop() || "proyecto";

        // 1. Intentar selector nativo Windows vía puente local (funciona en OneDrive\Documentos sin bloqueo de Chrome)
        const bridgePick = await pickLocalFolderViaBridge(existingLocalPath);
        if (bridgePick) {
            if (bridgePick.cancelled || !bridgePick.path) return;
            if (localFolderMode === "create") {
                const selectedNorm = bridgePick.path.replace(/\\+$/, "");
                const finalPath = selectedNorm.toLowerCase().endsWith(`\\${subName.toLowerCase()}`)
                    ? selectedNorm
                    : `${selectedNorm}\\${subName}`;
                setExistingLocalPath(finalPath);
                setToast({ message: `Ruta seleccionada: ${finalPath}`, type: "success" });
            } else {
                setExistingLocalPath(bridgePick.path);
                setToast({ message: `Carpeta seleccionada: ${bridgePick.path}`, type: "success" });
            }
            return;
        }

        // 2. Fallback si el puente local no está activo en este equipo
        const picker = (window as unknown as { showDirectoryPicker?: (opts?: { mode?: string }) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker;
        if (!picker) {
            setToast({ message: "Puente local no detectado; escribe la ruta manualmente.", type: "info" });
            return;
        }
        try {
            const dirHandle = await picker({ mode: localFolderMode === "create" ? "readwrite" : "read" });
            if (localFolderMode === "create") {
                await dirHandle.getDirectoryHandle(subName, { create: true });
                const basePrefix = existingLocalPath.includes("\\")
                    ? existingLocalPath.slice(0, existingLocalPath.lastIndexOf("\\"))
                    : LOCAL_PROJECTS_ROOT;
                const nextPrefix = basePrefix.endsWith(dirHandle.name) ? basePrefix : `${LOCAL_PROJECTS_ROOT}\\${dirHandle.name}`;
                setExistingLocalPath(`${nextPrefix}\\${subName}`);
                setToast({ message: `Carpeta '${subName}' creada dentro de '${dirHandle.name}'.`, type: "success" });
            } else {
                setExistingLocalPath(`${LOCAL_PROJECTS_ROOT}\\${dirHandle.name}`);
                setToast({ message: `Carpeta '${dirHandle.name}' seleccionada. Verifica el prefijo si es otra unidad.`, type: "info" });
            }
        } catch (err: unknown) {
            if (err instanceof Error && err.name === "AbortError") return;
            setToast({ message: "No se pudo acceder a la carpeta seleccionada (OneDrive bloqueado por navegador; inicia el puente local o pega la ruta).", type: "error" });
        }
    }

    function openInitProject(cot: Cotizacion) {
        setInitProjectCot(cot);
        setGithubRepoVisibility("private");
        setGithubMode("create");
        setExistingGithubRepo("");
        setLocalFolderMode("create");
        setExistingLocalPath(buildDefaultLocalPath(cot.empresaNombre));
        setDriveMode("create");
        setExistingDriveUrl("");
        setSelectedDevEmails([]);
        void getLocalBridgeStatus().then((status) => {
            if (status.connected && status.projectsRoot) {
                const subName = buildDefaultLocalPath(cot.empresaNombre).split("\\").pop() || "proyecto";
                setExistingLocalPath(`${status.projectsRoot.replace(/[\\/]+$/, "")}\\${subName}`);
            }
        });
        fetch("/api/github/repos")
            .then((r) => (r.ok ? r.json() : []))
            .then((list) => { if (Array.isArray(list)) setGithubReposList(list); })
            .catch(() => {});
    }

    async function handleInitProjectConfirmed(e: React.FormEvent) {
        e.preventDefault();
        if (!initProjectCot) return;
        setIsInitializing(true);

        try {
            const selectedDevs = equipo.filter((u) => selectedDevEmails.includes(u.email));
            const devInfo =
                selectedDevs.length > 0
                    ? {
                          email: selectedDevs.map((d) => d.email).join(", "),
                          nombre: selectedDevs.map((d) => d.nombre).join(", "),
                      }
                    : undefined;
            const initialLocalPath =
                extractCleanLocalPath(existingLocalPath.trim()) ||
                buildDefaultLocalPath(initProjectCot.empresaNombre);
            const proyecto = await generarDesdeCotizacion(
                initProjectCot,
                devInfo,
                initialLocalPath
            );
            if (!proyecto) throw new Error("No se pudo generar el proyecto base");
            
            await updateCotizacion(initProjectCot.id, { estado: EstadoCotizacion.APROBADA_CLIENTE });
            
            let successMessage = "Proyecto generado exitosamente";
            let linkedRepoFullName: string | null = null;

            if (githubMode === "link") {
                    if (!existingGithubRepo.trim()) {
                        throw new Error("Por favor, ingresa el nombre o link del repositorio de GitHub");
                    }

                    // Extract owner/repo
                    let repoFullName = existingGithubRepo.trim();
                    const urlMatch = repoFullName.match(/github\.com\/([^\/]+)\/([^\/\s#?.]+)/i);
                    const sshMatch = repoFullName.match(/github\.com:([^\/]+)\/([^\/\s#?.]+)/i);
                    if (urlMatch) {
                        repoFullName = `${urlMatch[1]}/${urlMatch[2]}`;
                    } else if (sshMatch) {
                        repoFullName = `${sshMatch[1]}/${sshMatch[2]}`;
                    }

                    setToast({ message: "Vinculando repositorio en GitHub y configurando webhooks...", type: "info" });

                    const repoRes = await fetch("/api/github/repos", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            action: "link",
                            fullName: repoFullName
                        })
                    });

                    if (repoRes.ok) {
                        const repoData = await repoRes.json();
                        if (repoData.full_name) {
                            linkedRepoFullName = repoData.full_name;
                            // Link project to repo
                            await fetch(`/api/proyectos/${proyecto.id}`, {
                                method: "PUT",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ githubRepo: repoData.full_name })
                            });

                            successMessage = "Proyecto y repositorio de GitHub vinculados exitosamente";

                            // Trigger auto-sync plan
                            setToast({ message: "Sincronizando plan de trabajo desde GitHub...", type: "info" });
                            const syncRes = await fetch(`/api/proyectos/${proyecto.id}/sync-plan`, {
                                method: "POST"
                            });

                            if (syncRes.ok) {
                                const syncData = await syncRes.json();
                                successMessage = `Proyecto y repositorio vinculados. Sincronizado: ${syncData.milestonesCreated || 0} hitos y ${syncData.tasksCreated || 0} tareas creadas.`;
                            } else {
                                const syncErr = await syncRes.json().catch(() => ({}));
                                console.error("Sync plan error:", syncErr);
                                setToast({ message: "Proyecto vinculado, pero no se encontró o falló el PLAN_DE_TRABAJO.md en el repositorio. Podrás sincronizarlo luego.", type: "error" });
                            }
                        }
                    } else {
                        const err = await repoRes.json().catch(() => ({}));
                        console.error("Github Link Error", err);
                        throw new Error(err.error || "Falló la vinculación del repositorio en GitHub");
                    }
                } else {
                    setToast({ message: "Creando repositorio en GitHub y configurando webhooks...", type: "info" });
                    
                    // Safe name parsing: mie-company-name
                    const safeName = `mie-${initProjectCot.empresaNombre.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
                    
                    const repoRes = await fetch("/api/github/repos", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            nombre: safeName,
                            descripcion: `CRM Generated: ${initProjectCot.tituloPropuesta}`,
                            privado: githubRepoVisibility === "private",
                            fasesJson: initProjectCot.fasesJson,
                            tituloPropuesta: initProjectCot.tituloPropuesta,
                        })
                    });

                    if (repoRes.ok) {
                        const repoData = await repoRes.json();
                        if (repoData.full_name) {
                            linkedRepoFullName = repoData.full_name;
                            await fetch(`/api/proyectos/${proyecto.id}`, {
                                method: "PUT",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ githubRepo: repoData.full_name })
                            });
                            if (repoData.plan_created) {
                                await fetch(`/api/proyectos/${proyecto.id}/sync-plan`, { method: "POST" }).catch(() => {});
                            }
                            successMessage = "Proyecto y repositorio de GitHub creados exitosamente";
                            if (!repoData.webhook_configured) {
                                successMessage = "Repo creado, pero falló la configuración del Webhook.";
                            }
                        }
                    } else {
                        const err = await repoRes.json();
                        console.error("Github Error", err);
                        setToast({ message: "Proyecto creado, pero falló la creación del repo en GitHub", type: "error" });
                    }
                }

                const initialPlanMarkdown = buildInitialPlanMarkdown(
                    initProjectCot.tituloPropuesta,
                    initProjectCot.fasesJson
                );
                const localInitRes = await initLocalProjectViaBridge({
                    localPath: initialLocalPath,
                    githubRepo: linkedRepoFullName,
                    initialPlanMarkdown,
                    projectTitle: proyecto.titulo,
                });
                if (localInitRes) {
                    await fetch(`/api/proyectos/${proyecto.id}/sync-plan`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            markdown: localInitRes.markdown,
                            branch: localInitRes.branch,
                            localPath: localInitRes.localPath,
                        }),
                    }).catch(() => {});
                } else if (localFolderMode === "create") {
                    await fetch(`/api/proyectos/${proyecto.id}/local-init`, { method: "POST" }).catch(() => {});
                }

            try {
                const driveRes = await fetch(`/api/proyectos/${proyecto.id}/drive`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(
                        driveMode === "link"
                            ? { mode: "link", driveUrl: existingDriveUrl.trim() }
                            : { mode: "create" }
                    ),
                });
                if (!driveRes.ok) {
                    const errData = await driveRes.json().catch(() => ({}));
                    setToast({
                        message: errData.error || "Proyecto creado, pero no se pudo crear la carpeta en Google Drive.",
                        type: "info",
                    });
                }
            } catch {
                // Non-blocking: project was already created
            }

            setToast({ message: successMessage, type: "success" });
            setTimeout(() => {
                router.push(`/proyectos/${proyecto.id}`);
            }, 1000);
        } catch (error: any) {
            console.error(error);
            setToast({ message: error.message || "Error al generar proyecto", type: "error" });
        } finally {
            setIsInitializing(false);
            setInitProjectCot(null);
        }
    }

    return (
        <div className="px-5 pb-32">
            <div className="mt-4 mb-4 flex items-center justify-between">
                <div>
                    <h2 className="text-2xl font-bold flex items-center gap-2">
                        <FileText size={24} className="text-mie-secondary" />
                        Propuestas Comerciales
                    </h2>
                    <p className="text-muted-foreground text-sm mt-1">{filtered.length} propuestas registradas</p>
                </div>
                <div className="flex gap-2">
                    <button onClick={() => setShowImport(true)} className="bg-card text-foreground px-4 py-2 rounded-xl font-bold text-sm flex items-center gap-2 shadow-sm ring-1 ring-border hover:bg-surface-bright transition-all">
                        <UploadCloud size={16} /> Importar Cotización
                    </button>
                    <button onClick={openCreate} className="mie-gradient text-white px-4 py-2 rounded-xl font-bold text-sm flex items-center gap-2 shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all">
                        <Sparkles size={16} /> Nueva con IA
                    </button>
                </div>
            </div>

            {/* Tabs */}
            <div className="flex flex-wrap gap-1 bg-muted p-1 rounded-2xl mb-4 w-fit shadow-sm">
                <button
                    onClick={() => setActiveTab("todas")}
                    className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${activeTab === "todas" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                    Todas
                </button>
                <button
                    onClick={() => setActiveTab("activas")}
                    className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${activeTab === "activas" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                    <FileText size={14} /> En Negociación / Borrador
                </button>
                <button
                    onClick={() => setActiveTab("aprobadas")}
                    className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${activeTab === "aprobadas" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                    <CheckCircle size={14} /> Aprobadas
                </button>
                <button
                    onClick={() => setActiveTab("ganadas")}
                    className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${activeTab === "ganadas" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                    <Archive size={14} /> Ganadas
                </button>
                <button
                    onClick={() => setActiveTab("cerradas")}
                    className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${activeTab === "cerradas" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                    Cerradas sin éxito
                </button>
            </div>

            {/* Search */}
            <div className="relative mb-3">
                <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                    type="text"
                    className="w-full pl-10 pr-4 py-3 bg-card rounded-2xl ring-1 ring-border focus:ring-2 focus:ring-mie-primary outline-none"
                    placeholder="Buscar por código, cliente o contacto..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                />
            </div>

            {/* Filters */}
            <div className="flex gap-2 mb-4 flex-wrap items-center">
                <Filter size={14} className="text-muted-foreground" />
                <select
                    value={filterEmpresa}
                    onChange={(e) => setFilterEmpresa(e.target.value)}
                    className="px-3 py-1.5 bg-card rounded-xl ring-1 ring-border text-xs outline-none focus:ring-mie-primary"
                >
                    <option value="">Todas las empresas</option>
                    {uniqueEmpresas.map((e) => <option key={e} value={e}>{e}</option>)}
                </select>
                <select
                    value={filterContacto}
                    onChange={(e) => setFilterContacto(e.target.value)}
                    className="px-3 py-1.5 bg-card rounded-xl ring-1 ring-border text-xs outline-none focus:ring-mie-primary"
                >
                    <option value="">Todos los contactos</option>
                    {uniqueContactos.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <select
                    value={filterEstado}
                    onChange={(e) => setFilterEstado(e.target.value)}
                    className="px-3 py-1.5 bg-card rounded-xl ring-1 ring-border text-xs outline-none focus:ring-mie-primary"
                >
                    <option value="">Todos los estados</option>
                    {Object.values(EstadoCotizacion).map((e) => <option key={e} value={e}>{e}</option>)}
                </select>
                {hasActiveFilters && (
                    <button onClick={clearFilters} className="px-2 py-1 text-xs text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 rounded-lg flex items-center gap-1">
                        <X size={12} /> Limpiar
                    </button>
                )}
            </div>

            {/* Cotización Cards */}
            <div className="space-y-3">
                {filtered.map((cot) => {
                    const estilo = ESTADO_STYLES[cot.estado] || ESTADO_STYLES[EstadoCotizacion.BORRADOR];
                    let numFases = 0;
                    try {
                        if (cot.fasesJson) numFases = JSON.parse(cot.fasesJson).length;
                    } catch {}

                    return (
                        <div key={cot.id} className="p-4 bg-card ring-1 ring-border rounded-2xl shadow-sm hover:shadow-md transition-shadow">
                            <div className="flex items-start justify-between">
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h3 className="font-bold text-base">
                                            {cot.codigo} {cot.version > 1 && <span className="text-mie-secondary ml-1">V{cot.version}</span>}
                                        </h3>
                                        {/* Quick State Badge with Dropdown */}
                                        <div className="relative" ref={quickStateMenu === cot.id ? quickStateRef : undefined}>
                                            <button
                                                onClick={() => setQuickStateMenu(quickStateMenu === cot.id ? null : cot.id)}
                                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer hover:opacity-80 transition-opacity ${estilo.bg} ${estilo.text}`}
                                            >
                                                {estilo.icon} {estilo.label ?? cot.estado}
                                                <ChevronDown size={10} className="ml-0.5" />
                                            </button>
                                            {quickStateMenu === cot.id && (
                                                <div className="absolute top-full left-0 mt-1 bg-card border border-border rounded-xl shadow-lg z-20 min-w-[160px] overflow-hidden">
                                                    {Object.values(EstadoCotizacion)
                                                        .filter(e => e !== cot.estado)
                                                        .filter(e => {
                                                             if (userRole === "comercial" && e === EstadoCotizacion.APROBADA_TECNICAMENTE) {
                                                                return false;
                                                            }
                                                            return true;
                                                        })
                                                        .map(estado => {
                                                        const s = ESTADO_STYLES[estado];
                                                        return (
                                                            <button
                                                                key={estado}
                                                                onClick={() => handleQuickStateChange(cot, estado)}
                                                                className={`w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold hover:bg-muted transition-colors text-left ${s.text}`}
                                                            >
                                                                {s.icon} {s.label ?? estado}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                                        <Building2 size={10} /> {cot.empresaNombre}
                                        <span className="mx-1">·</span>
                                        <User size={10} /> {cot.contactoNombre}
                                    </p>
                                    <p className="text-xs font-semibold text-mie-secondary mt-1.5 truncate max-w-md">
                                        {cot.tituloPropuesta}
                                    </p>
                                </div>
                                <div className="text-right">
                                    <p className="text-sm font-black">{formatCurrency(cot.totalProyectoCore, cot.moneda)}</p>
                                    <p className="text-[10px] text-emerald-600 font-bold">+{formatCurrency(cot.feeMensual, cot.moneda)}/mes support</p>
                                </div>
                            </div>

                            {/* Value summary */}
                            <div className="flex gap-2 mt-3 flex-wrap text-xs font-medium">
                                <span className="px-2 py-1 bg-muted text-muted-foreground rounded-lg">{numFases} Fases de Desarrollo</span>
                                <span className="px-2 py-1 bg-blue-50 dark:bg-blue-900/10 text-mie-primary rounded-lg">Outbound Opcional: {formatCurrency(cot.moduloOpcionalFee, cot.moneda)}</span>
                                <span className="text-muted-foreground py-1 ml-auto">{cot.fecha.split("T")[0]}</span>
                            </div>

                            {/* Actions */}
                            <div className="flex gap-2 mt-3 flex-wrap items-center border-t border-border/50 pt-3">
                                {(cot.estado === EstadoCotizacion.APROBADA_CLIENTE || cot.estado === EstadoCotizacion.ACEPTADO) && !proyectos.find(p => p.cotizacionId === cot.id) && userRole !== "comercial" ? (
                                    <button 
                                        onClick={() => openInitProject(cot)} 
                                        className="px-3 py-1.5 text-xs text-white bg-mie-secondary hover:bg-mie-secondary/90 rounded-lg flex items-center gap-1 font-bold shadow-sm shadow-mie-secondary/20 transition-all mr-2"
                                        title="Crear proyecto, seleccionar desarrollador y generar carpetas"
                                    >
                                        <Cpu size={14} /> Crear Proyecto <ArrowRight size={14} />
                                    </button>
                                ) : (() => {
                                    const existingProject = proyectos.find(p => p.cotizacionId === cot.id);
                                    if (existingProject) {
                                        return (
                                            <button 
                                                onClick={() => router.push(`/proyectos/${existingProject.id}`)}
                                                className="px-3 py-1.5 text-xs text-white bg-green-600 hover:bg-green-700 rounded-lg flex items-center gap-1 font-bold shadow-sm transition-all mr-2"
                                                title="Ver proyecto existente"
                                            >
                                                <CheckCircle size={14} /> Monitorear Proyecto <ArrowRight size={14} />
                                            </button>
                                        );
                                    }
                                    return null;
                                })()}
                                {(() => {
                                    const pendingContract = contratosList.find(c => c.cotizacionId === cot.id && c.estado === "PENDIENTE");
                                    const signedContract = contratosList.find(c => c.cotizacionId === cot.id && c.estado === "FIRMADO");
                                    if (pendingContract) {
                                        const signUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/contrato/${pendingContract.id}`;
                                        return (
                                            <button
                                                onClick={() => {
                                                    navigator.clipboard.writeText(signUrl);
                                                    setToast({ message: "Link de firma copiado al portapapeles", type: "success" });
                                                }}
                                                className="px-2.5 py-1 text-xs bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 rounded-lg flex items-center gap-1 font-bold"
                                                title={signUrl}
                                            >
                                                <FileText size={12} /> Copiar Link Firma
                                            </button>
                                        );
                                    }
                                    if (signedContract) {
                                        return (
                                            <span className="px-2.5 py-1 text-xs bg-emerald-500/10 text-emerald-600 rounded-lg flex items-center gap-1 font-bold">
                                                <CheckCircle size={12} /> Contrato Firmado
                                            </span>
                                        );
                                    }
                                    return null;
                                })()}
                                
                                <button onClick={() => openView(cot, false)} className="px-2 py-1 text-xs text-muted-foreground hover:bg-muted rounded-lg flex items-center gap-1">
                                    <Eye size={12} /> Vista Interna
                                </button>
                                <button onClick={() => openView(cot, true)} className="px-2 py-1 text-xs text-mie-primary hover:bg-blue-50 dark:hover:bg-blue-900/10 rounded-lg flex items-center gap-1">
                                    <Users size={12} /> Vista Cliente
                                </button>
                                <button onClick={() => setExportPdfCot(cot)} className="px-2 py-1 text-xs text-mie-secondary hover:bg-mie-secondary/10 rounded-lg flex items-center gap-1">
                                    <Download size={12} /> Exportar PDF
                                </button>
                                {(() => {
                                    const hasPending = contratosList.some(c => c.cotizacionId === cot.id && c.estado === "PENDIENTE");
                                    const hasSigned = contratosList.some(c => c.cotizacionId === cot.id && c.estado === "FIRMADO");
                                    if (hasPending || hasSigned) {
                                        return (
                                            <button
                                                onClick={() => openGenerateContract(cot, hasPending ? "update" : "otrosi")}
                                                className="px-2 py-1 text-xs text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-900/10 rounded-lg flex items-center gap-1 font-semibold"
                                            >
                                                <FileText size={12} /> Actualizar Contrato
                                            </button>
                                        );
                                    }
                                    return (
                                        <button
                                            onClick={() => openGenerateContract(cot, "create")}
                                            className="px-2 py-1 text-xs text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-900/10 rounded-lg flex items-center gap-1 font-semibold"
                                        >
                                            <FileText size={12} /> Generar Contrato
                                        </button>
                                    );
                                })()}
                                <button onClick={() => openEdit(cot)} className="px-2 py-1 text-xs text-muted-foreground hover:bg-muted rounded-lg flex items-center gap-1">
                                    <Pencil size={12} /> Editar
                                </button>
                                <button onClick={() => setDeletingCot(cot)} className="px-2 py-1 text-xs text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 rounded-lg flex items-center gap-1 ml-auto">
                                    <Trash2 size={12} /> Eliminar
                                </button>
                            </div>
                        </div>
                    );
                })}
                {filtered.length === 0 && (
                    <div className="text-center py-16 text-muted-foreground bg-card ring-1 ring-border rounded-3xl">
                        <FileText size={48} className="mx-auto mb-4 opacity-20" />
                        <p className="font-semibold text-xs">No hay propuestas comerciales registradas</p>
                    </div>
                )}
            </div>

            {/* AI BRIEF MODAL — with lead selector */}
            <Modal isOpen={showAiBrief} onClose={() => setShowAiBrief(false)} title="✨ Nueva Propuesta con Agente IA">
                <div className="p-1 max-h-[85vh] overflow-y-auto custom-scrollbar space-y-3">
                    {/* Lead selector */}
                    <div className="p-3 bg-muted/40 rounded-xl border border-border">
                        <label className="text-xs font-bold uppercase text-muted-foreground flex items-center gap-1.5 mb-2">
                            <Link2 size={11} /> Vincular a Lead (opcional)
                        </label>
                        <select
                            value={linkedLeadId || ""}
                            onChange={e => setLinkedLeadId(e.target.value || null)}
                            className="w-full px-3 py-2 bg-card rounded-xl ring-1 ring-border text-xs outline-none focus:ring-mie-primary"
                        >
                            <option value="">— Sin vincular a lead —</option>
                            {leads.map(l => (
                                <option key={l.id} value={l.id}>
                                    {l.empresa} — {l.nombreContacto} {l.planInteres ? `(${l.planInteres})` : ""}
                                </option>
                            ))}
                        </select>
                    </div>
                    <AIBriefInput
                        leadData={linkedLeadId ? (() => {
                            const lead = leads.find(l => l.id === linkedLeadId);
                            return lead ? {
                                empresa: lead.empresa,
                                sector: lead.sector || undefined,
                                numEmpleados: lead.numEmpleados || undefined,
                                procesoAAutomatizar: lead.procesoAAutomatizar || undefined,
                                planInteres: lead.planInteres || undefined,
                                valorEstimado: lead.valorEstimado,
                            } : null;
                        })() : null}
                        onProposalGenerated={handleAiProposalGenerated}
                        onSkip={() => { setShowAiBrief(false); setShowForm(true); }}
                    />
                </div>
            </Modal>

            {/* IMPORT MODAL */}
            <ImportQuoteModal
                isOpen={showImport}
                onClose={() => setShowImport(false)}
                empresas={empresas.map(e => e.nombre)}
                contactos={contactos.map(c => ({ nombre: c.nombre, empresa: c.empresaNombre || "" }))}
                onImportSuccess={(data) => {
                    setShowImport(false);
                    setAiPrefilledData(data);
                    
                    if (data.empresaNombre) {
                        const matchedLead = leads.find(l => l.empresa.toLowerCase() === data.empresaNombre.toLowerCase());
                        if (matchedLead) {
                            setLinkedLeadId(matchedLead.id);
                        } else {
                            setLinkedLeadId(null);
                        }
                    } else {
                        setLinkedLeadId(null);
                    }
                    
                    setEditingCot(null);
                    setShowForm(true);
                }}
            />

            {/* CREATE / EDIT FORM MODAL */}
            <Modal isOpen={showForm} onClose={() => setShowForm(false)} title={editingCot ? `Editar Propuesta ${editingCot.codigo} V${editingCot.version}` : "Crear Propuesta Comercial"}>
                <div className="p-1 max-h-[85vh] overflow-y-auto custom-scrollbar">
                    <QuotationForm
                        initial={editingCot}
                        aiPrefilled={aiPrefilledData}
                        allCotizaciones={cotizaciones}
                        empresas={empresas.map((e) => e.nombre)}
                        contactos={contactos.map((c) => ({ nombre: c.nombre, empresa: c.empresaNombre || "" }))}
                        onSubmit={async (data) => {
                            const dataWithLead = { ...data, leadId: linkedLeadId || data.leadId || "" };
                            if (editingCot) {
                                await updateCotizacion(editingCot.id, dataWithLead as CotizacionUpdateData);
                                setToast({ message: "Propuesta actualizada", type: "success" });
                            } else {
                                await createCotizacion(dataWithLead as CotizacionCreateData);
                                setToast({ message: "Propuesta creada", type: "success" });
                            }
                            setShowForm(false);
                            setAiPrefilledData(null);
                            setLinkedLeadId(null);
                        }}
                        onCancel={() => { setShowForm(false); setAiPrefilledData(null); setLinkedLeadId(null); }}
                    />
                </div>
            </Modal>

            {/* VIEW MODAL */}
            <Modal wide isOpen={!!viewingCot} onClose={() => setViewingCot(null)} title={viewingCot ? `${viewingCot.codigo} ${viewingCot.version > 1 ? `V${viewingCot.version}` : ""} — ${clientView ? "Vista Cliente" : "Vista Interna"}` : ""}>
                {viewingCot && (
                    <div className="p-1 max-h-[80vh] overflow-y-auto custom-scrollbar">
                        {/* View mode switcher */}
                        <div className="flex gap-1 mb-4 bg-muted p-1 rounded-xl w-fit">
                            <button
                                onClick={() => setClientView(false)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${ !clientView ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                            >
                                <Eye size={12} /> Interna
                            </button>
                            <button
                                onClick={() => setClientView(true)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${ clientView ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                            >
                                <Users size={12} /> Vista Cliente
                            </button>
                            <button
                                onClick={() => handleExportPDF(viewingCot)}
                                className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 text-mie-secondary hover:bg-mie-secondary/10"
                            >
                                <Download size={12} /> Exportar PDF
                            </button>
                        </div>
                        <CotizacionView cot={viewingCot} isClient={clientView} />
                    </div>
                )}
            </Modal>

            <ConfirmDialog isOpen={!!deletingCot} title="Eliminar Propuesta" message={`¿Estás seguro de eliminar permanentemente la propuesta "${deletingCot?.codigo}"?`} onConfirm={handleDelete} onCancel={() => setDeletingCot(null)} />
            {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

            {/* Init Project Modal */}
            <Modal isOpen={!!initProjectCot} onClose={() => !isInitializing && setInitProjectCot(null)} title="🚀 Inicializar Proyecto">
                {initProjectCot && (
                    <form onSubmit={handleInitProjectConfirmed} className="space-y-4">
                        <div className="bg-muted/50 p-4 rounded-xl border border-border">
                            <p className="text-xs text-muted-foreground uppercase font-bold tracking-wider mb-1">Cliente / Proyecto</p>
                            <p className="text-sm font-bold text-foreground">{initProjectCot.empresaNombre}</p>
                        </div>

                        <div>
                            <label className="block text-xs font-bold uppercase text-muted-foreground mb-1.5">
                                Desarrolladores responsables (puedes elegir uno o varios, ej. Daniel y Cristian)
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {equipo.map((u) => {
                                    const checked = selectedDevEmails.includes(u.email);
                                    return (
                                        <label
                                            key={u.id}
                                            className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                                                checked
                                                    ? "bg-mie-primary/10 border-mie-primary text-foreground font-bold"
                                                    : "bg-background border-border text-muted-foreground"
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                disabled={isInitializing}
                                                onChange={(e) => {
                                                    setSelectedDevEmails((prev) =>
                                                        e.target.checked
                                                            ? [...prev, u.email]
                                                            : prev.filter((em) => em !== u.email)
                                                    );
                                                }}
                                                className="rounded border-border"
                                            />
                                            <span className="truncate">{u.nombre} ({u.cargo || u.rol})</span>
                                        </label>
                                    );
                                })}
                            </div>
                        </div>
                        
                        <div className="bg-muted p-4 rounded-xl border border-border mt-2 space-y-3">
                            <div>
                                <p className="font-bold text-sm flex items-center gap-2"><Github size={16}/> Repositorio en GitHub (Obligatorio)</p>
                                <p className="text-xs text-muted-foreground mt-0.5">Elige si deseas crear un repositorio nuevo o vincular uno existente.</p>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                                <button
                                    type="button"
                                    onClick={() => setGithubMode("create")}
                                    disabled={isInitializing}
                                    className={`py-2 px-2 rounded-lg font-bold border transition-all ${githubMode === "create" ? "bg-card border-mie-primary text-mie-primary" : "border-border text-muted-foreground"}`}
                                >
                                    Crear nuevo
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setGithubMode("link")}
                                    disabled={isInitializing}
                                    className={`py-2 px-2 rounded-lg font-bold border transition-all ${githubMode === "link" ? "bg-card border-mie-primary text-mie-primary" : "border-border text-muted-foreground"}`}
                                >
                                    Ya existe (cargar enlace)
                                </button>
                            </div>

                            <div className="pt-3 border-t border-border space-y-4 animate-fade-in">
                                    {githubMode === "create" ? (
                                        <div className="space-y-3">
                                            <div>
                                                <label className="block text-xs font-bold uppercase text-muted-foreground mb-1.5">Nombre propuesto</label>
                                                <input 
                                                    type="text" 
                                                    readOnly 
                                                    className="w-full px-3 py-2 bg-background rounded-lg border border-border outline-none text-xs text-muted-foreground opacity-70" 
                                                    value={`mie-${initProjectCot.empresaNombre.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} 
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold uppercase text-muted-foreground mb-1.5">Visibilidad</label>
                                                <select 
                                                    className="w-full px-3 py-2 bg-background rounded-lg border border-border outline-none text-sm font-medium"
                                                    value={githubRepoVisibility}
                                                    onChange={(e) => setGithubRepoVisibility(e.target.value as "private" | "public")}
                                                    disabled={isInitializing}
                                                >
                                                    <option value="private">🔒 Privado (Solo tú e invitados)</option>
                                                    <option value="public">🌐 Público (Cualquiera en internet)</option>
                                                </select>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="space-y-3">
                                            {githubReposList.length > 0 && (
                                                <div>
                                                    <label className="block text-xs font-bold uppercase text-muted-foreground mb-1.5">Elegir de tus repositorios</label>
                                                    <select
                                                        value={githubReposList.some((r) => r.full_name === existingGithubRepo) ? existingGithubRepo : ""}
                                                        onChange={(e) => setExistingGithubRepo(e.target.value)}
                                                        disabled={isInitializing}
                                                        className="w-full px-3 py-2 bg-background rounded-lg border border-border outline-none text-xs text-foreground"
                                                    >
                                                        <option value="">Selecciona un repositorio...</option>
                                                        {githubReposList.map((r) => (
                                                            <option key={r.full_name} value={r.full_name}>
                                                                {r.full_name} {r.private ? "🔒" : "🌐"}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>
                                            )}
                                            <div>
                                                <label className="block text-xs font-bold uppercase text-muted-foreground mb-1.5">O pega el link / owner/repo *</label>
                                                <input 
                                                    type="text" 
                                                    required
                                                    className="w-full px-3 py-2 bg-background rounded-lg border border-border outline-none text-xs text-foreground focus:ring-2 focus:ring-mie-primary" 
                                                    placeholder="Ej: danielrang22-svg/Web_MakeItEasy o URL completa"
                                                    value={existingGithubRepo}
                                                    onChange={(e) => setExistingGithubRepo(e.target.value)}
                                                    disabled={isInitializing}
                                                />
                                                <p className="text-[10px] text-muted-foreground mt-1.5 leading-relaxed">
                                                    Si el repo tiene <strong>PLAN_DE_TRABAJO.md</strong>, se sincronizarán las fases y tareas automáticamente.
                                                </p>
                                            </div>
                                        </div>
                                    )}
                                </div>
                        </div>

                        <div className="bg-muted p-4 rounded-xl border border-border space-y-3">
                            <div>
                                <p className="font-bold text-sm">Carpeta Local del Proyecto (Obligatoria)</p>
                                <p className="text-xs text-muted-foreground mt-0.5">Elige si deseas crear/clonar la carpeta local o cargar la ruta si ya existe.</p>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                                <button
                                    type="button"
                                    onClick={() => setLocalFolderMode("create")}
                                    disabled={isInitializing}
                                    className={`py-2 px-2 rounded-lg font-bold border transition-all ${localFolderMode === "create" ? "bg-card border-mie-primary text-mie-primary" : "border-border text-muted-foreground"}`}
                                >
                                    Crear / clonar
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setLocalFolderMode("existing")}
                                    disabled={isInitializing}
                                    className={`py-2 px-2 rounded-lg font-bold border transition-all ${localFolderMode === "existing" ? "bg-card border-mie-primary text-mie-primary" : "border-border text-muted-foreground"}`}
                                >
                                    Ya existe (cargar ruta)
                                </button>
                            </div>
                            <div className="space-y-2">
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        required
                                        value={existingLocalPath}
                                        onChange={(e) => setExistingLocalPath(e.target.value)}
                                        placeholder="Ej: C:\Users\USUARIO\OneDrive\Documentos\PROYECTOS\MiProyecto"
                                        className="flex-1 px-3 py-2 bg-background rounded-lg border border-border outline-none text-xs text-foreground font-mono"
                                    />
                                    <button
                                        type="button"
                                        onClick={handleBrowseLocalFolder}
                                        disabled={isInitializing}
                                        className="px-3 py-2 bg-card hover:bg-muted border border-border rounded-lg text-xs font-bold shrink-0"
                                    >
                                        Examinar carpeta...
                                    </button>
                                </div>
                                <p className="text-[11px] text-muted-foreground">
                                    {localFolderMode === "create"
                                        ? "Haz clic en Examinar carpeta... para crear la carpeta en tu equipo, o edita la ruta manualmente."
                                        : "Selecciona o pega la ruta local donde ya tienes el proyecto."}{" "}
                                    <a
                                        href="/api/local-bridge/installer"
                                        download="conectar-pc-makeiteasy.bat"
                                        className="text-emerald-500 hover:underline font-semibold"
                                    >
                                        ¿Otro PC? Conectar PC local (1 clic)
                                    </a>
                                </p>
                            </div>
                        </div>

                        <div className="bg-muted p-4 rounded-xl border border-border space-y-3">
                            <div>
                                <p className="font-bold text-sm">Carpeta en Google Drive del Proyecto (Obligatoria)</p>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                    Se creará siempre en Drive (aunque ya exista carpeta local o GitHub) con: Brief, Contrato, Cotizacion, Imagenes de Referencia, Brand y Assets, Entregables y Manuales, Facturacion y Pagos, QA y Reportes.
                                </p>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                                <button
                                    type="button"
                                    onClick={() => setDriveMode("create")}
                                    disabled={isInitializing}
                                    className={`py-2 px-2 rounded-lg font-bold border transition-all ${driveMode === "create" ? "bg-card border-mie-primary text-mie-primary" : "border-border text-muted-foreground"}`}
                                >
                                    Crear en Drive (Automático)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setDriveMode("link")}
                                    disabled={isInitializing}
                                    className={`py-2 px-2 rounded-lg font-bold border transition-all ${driveMode === "link" ? "bg-card border-mie-primary text-mie-primary" : "border-border text-muted-foreground"}`}
                                >
                                    Ya existe en Drive
                                </button>
                            </div>
                            {driveMode === "link" && (
                                <input
                                    type="text"
                                    required
                                    value={existingDriveUrl}
                                    onChange={(e) => setExistingDriveUrl(e.target.value)}
                                    placeholder="Ej: https://drive.google.com/drive/folders/..."
                                    className="w-full px-3 py-2 bg-background rounded-lg border border-border outline-none text-xs text-foreground"
                                />
                            )}
                        </div>

                        <div className="flex gap-3 pt-4">
                            <button 
                                type="button" 
                                onClick={() => setInitProjectCot(null)}
                                className="flex-1 bg-muted hover:bg-muted/80 text-foreground font-bold py-3 rounded-xl transition-colors"
                                disabled={isInitializing}
                            >
                                Cancelar
                            </button>
                            <button 
                                type="submit" 
                                className="flex-1 bg-mie-primary hover:bg-mie-primary/90 text-white font-bold py-3 rounded-xl shadow-lg transition-colors flex justify-center items-center gap-2"
                                disabled={isInitializing}
                            >
                                {isInitializing ? (
                                    <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"/> Procesando...</>
                                ) : "Confirmar e Iniciar"}
                            </button>
                        </div>
                    </form>
                )}
            </Modal>

            {/* Generar / Actualizar Contrato / Otrosí Modal */}
            <Modal
                isOpen={!!contractModalCot}
                onClose={() => !isGeneratingContract && setContractModalCot(null)}
                title={
                    editingContractId
                        ? "✏️ Actualizar Contrato Existente"
                        : contractTipo === "OTROSI"
                          ? "📑 Crear Otrosí al Contrato"
                          : "📄 Generar Contrato y Condiciones de Pago"
                }
            >
                {contractModalCot && (
                    <form onSubmit={handleGenerateContractSubmit} className="space-y-4 text-sm text-white">
                        {!generatedContractUrl ? (
                            <>
                                {(() => {
                                    const pendingExisting = contratosList.find((c) => c.cotizacionId === contractModalCot.id && c.estado === "PENDIENTE");
                                    const signedExisting = contratosList.find((c) => c.cotizacionId === contractModalCot.id && c.estado === "FIRMADO");
                                    if (!pendingExisting && !signedExisting) return null;
                                    const isOtrosiMode = !editingContractId && contractTipo === "OTROSI";
                                    return (
                                        <div className="p-1.5 bg-[#1C2638] border border-border rounded-2xl grid grid-cols-2 gap-1.5 text-xs">
                                            <button
                                                type="button"
                                                disabled={!pendingExisting}
                                                onClick={() => pendingExisting && openGenerateContract(contractModalCot, "update")}
                                                className={`py-2 px-3 rounded-xl font-bold transition-all ${
                                                    !isOtrosiMode && editingContractId
                                                        ? "bg-amber-500/20 border border-amber-500/50 text-amber-300"
                                                        : "text-muted-foreground hover:text-white disabled:opacity-40 disabled:cursor-not-allowed"
                                                }`}
                                            >
                                                {pendingExisting ? "Actualizar contrato actual" : "Contrato ya firmado"}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => openGenerateContract(contractModalCot, "otrosi")}
                                                className={`py-2 px-3 rounded-xl font-bold transition-all ${
                                                    isOtrosiMode
                                                        ? "bg-sky-500/20 border border-sky-500/50 text-sky-300"
                                                        : "text-muted-foreground hover:text-white"
                                                }`}
                                            >
                                                📑 Crear Otrosí
                                            </button>
                                        </div>
                                    );
                                })()}
                                <div className="p-4 bg-muted/30 border border-border rounded-2xl space-y-2">
                                    <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Propuesta Comercial</p>
                                    <p className="text-sm font-black text-foreground">{contractModalCot.codigo} — {contractModalCot.empresaNombre}</p>
                                    <p className="text-xs text-mie-secondary font-medium">{contractModalCot.tituloPropuesta}</p>
                                    <div className="flex gap-4 pt-1.5 text-xs font-semibold text-muted-foreground">
                                        <span>Total: <strong className="text-white">{formatCurrency(contractModalCot.totalProyectoCore, contractModalCot.moneda)}</strong></span>
                                        <span>Mensual soporte: <strong className="text-white">{formatCurrency(contractModalCot.feeMensual, contractModalCot.moneda)}</strong></span>
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="block text-xs font-bold uppercase text-muted-foreground">¿Cómo deseas trabajar el documento? *</label>
                                    {(editingContractId || contractTipo === "OTROSI") ? (
                                        <div className="grid grid-cols-3 gap-2 text-xs">
                                            <button
                                                type="button"
                                                onClick={() => { setContractOrigen("CARGADO"); setShowContractAiBox(false); setContractWorkMode("file"); }}
                                                className={`py-2 px-2.5 rounded-xl font-bold border transition-all ${contractOrigen === "CARGADO" && contractWorkMode === "file" ? "bg-mie-primary/15 border-mie-primary text-mie-primary" : "bg-[#1C2638] border-border text-muted-foreground"}`}
                                            >
                                                Cargar Otrosí
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => { setContractOrigen("CARGADO"); setShowContractAiBox(false); setContractWorkMode("manual"); }}
                                                className={`py-2 px-2.5 rounded-xl font-bold border transition-all ${contractOrigen === "CARGADO" && contractWorkMode === "manual" ? "bg-mie-primary/15 border-mie-primary text-mie-primary" : "bg-[#1C2638] border-border text-muted-foreground"}`}
                                            >
                                                Cargar manual
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => { setContractOrigen("CARGADO"); setShowContractAiBox(true); setContractWorkMode("ai"); }}
                                                className={`py-2 px-2.5 rounded-xl font-bold border transition-all flex items-center justify-center gap-1 ${contractWorkMode === "ai" && showContractAiBox ? "bg-mie-primary/15 border-mie-primary text-mie-primary" : "bg-[#1C2638] border-border text-muted-foreground"}`}
                                            >
                                                <Sparkles size={12} /> Cargar con IA
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-2 gap-2 text-xs">
                                            <button
                                                type="button"
                                                onClick={() => { setContractOrigen("AUTOMATICO"); setShowContractAiBox(false); }}
                                                className={`py-2 px-2.5 rounded-xl font-bold border transition-all ${contractOrigen === "AUTOMATICO" ? "bg-mie-primary/15 border-mie-primary text-mie-primary" : "bg-[#1C2638] border-border text-muted-foreground"}`}
                                            >
                                                Crear automático
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => { setContractOrigen("CARGADO"); setShowContractAiBox(false); setContractWorkMode("file"); }}
                                                className={`py-2 px-2.5 rounded-xl font-bold border transition-all ${contractOrigen === "CARGADO" ? "bg-mie-primary/15 border-mie-primary text-mie-primary" : "bg-[#1C2638] border-border text-muted-foreground"}`}
                                            >
                                                Cargar contrato (PDF/DOCX)
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {showContractAiBox && (editingContractId || contractTipo === "OTROSI") && (
                                    <div className="p-3.5 bg-mie-primary/10 border border-mie-primary/30 rounded-2xl space-y-2">
                                        <label className="text-xs font-bold text-mie-primary flex items-center gap-1.5">
                                            <Sparkles size={14} />
                                            {editingContractId ? "Actualizar contrato con IA" : "Generar Otrosí con IA"}
                                        </label>
                                        <div className="flex gap-2">
                                            <input
                                                type="text"
                                                value={aiContractPrompt}
                                                onChange={(e) => setAiContractPrompt(e.target.value)}
                                                placeholder={
                                                    editingContractId
                                                        ? "Ej: Cambia la forma de pago a 3 cuotas iguales y extiende plazo a 45 días"
                                                        : "Ej: Agregar módulo de reportes por $1.200.000 COP y 15 días adicionales"
                                                }
                                                className="flex-1 px-3 py-2 bg-background border border-border rounded-xl text-xs text-foreground outline-none"
                                            />
                                            <button
                                                type="button"
                                                onClick={handleAiAssistContract}
                                                disabled={isAiAssistingContract}
                                                className="px-3 py-2 bg-mie-primary hover:bg-mie-primary/90 text-white rounded-xl text-xs font-bold shrink-0 disabled:opacity-50"
                                            >
                                                {isAiAssistingContract
                                                    ? "Generando..."
                                                    : contractCustomText.trim()
                                                      ? "Editar con IA"
                                                      : "Generar con IA"}
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {contractOrigen === "CARGADO" && (
                                    contractWorkMode === "file" ? (
                                        <div className="p-3.5 bg-[#1C2638] border border-border rounded-2xl space-y-3">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <label className="text-xs font-bold text-white">
                                                    {contractTipo === "OTROSI"
                                                        ? "Cargar Otrosí (PDF/DOCX/TXT):"
                                                        : "Sube el documento (PDF/DOCX/TXT):"}
                                                </label>
                                                <label className="px-3 py-1.5 bg-mie-secondary hover:bg-mie-secondary/90 text-white rounded-xl text-xs font-bold cursor-pointer">
                                                    {isUploadingContractFile ? "Subiendo..." : "Seleccionar PDF / DOCX / TXT"}
                                                    <input
                                                        type="file"
                                                        accept=".pdf,.docx,.txt"
                                                        onChange={handleContractFileUpload}
                                                        className="hidden"
                                                    />
                                                </label>
                                            </div>
                                            {contractFileName && (
                                                <p className="text-[11px] text-emerald-400 font-semibold">
                                                    Archivo listo: {contractFileName}
                                                </p>
                                            )}
                                            <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={contractYaFirmado}
                                                    onChange={(e) => setContractYaFirmado(e.target.checked)}
                                                    className="rounded border-border"
                                                />
                                                Este contrato ya viene firmado por el cliente
                                            </label>
                                        </div>
                                    ) : (contractWorkMode === "manual" || (contractWorkMode === "ai" && contractCustomText.trim().length > 0)) ? (
                                        <div className="p-3.5 bg-[#1C2638] border border-border rounded-2xl space-y-3">
                                            <label className="text-xs font-bold text-white block">
                                                {contractWorkMode === "ai"
                                                    ? "Texto generado (puedes editarlo manualmente o arriba con IA):"
                                                    : "Redacta o pega el texto del documento:"}
                                            </label>
                                            <textarea
                                                rows={12}
                                                value={contractCustomText}
                                                onChange={(e) => setContractCustomText(e.target.value)}
                                                placeholder="Pega o escribe aquí el texto completo del documento..."
                                                className="w-full min-h-[260px] resize-y px-3 py-2.5 bg-background border border-border rounded-xl text-xs text-foreground font-mono leading-relaxed outline-none"
                                            />
                                            <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={contractYaFirmado}
                                                    onChange={(e) => setContractYaFirmado(e.target.checked)}
                                                    className="rounded border-border"
                                                />
                                                Este contrato ya viene firmado por el cliente
                                            </label>
                                        </div>
                                    ) : null
                                )}

                                <div className="space-y-1.5">
                                    <label className="block text-xs font-bold uppercase text-muted-foreground">Entidad que contrata y firma *</label>
                                    <select
                                        value={contractEntidad}
                                        onChange={(e) => setContractEntidad(e.target.value as EntidadFirmante)}
                                        className="w-full px-3 py-2.5 bg-[#1C2638] text-white border border-border rounded-xl outline-none text-xs focus:ring-2 focus:ring-mie-primary"
                                    >
                                        <option value="VIBRAND">{ENTIDADES_LEGALES.VIBRAND.etiqueta}</option>
                                        <option value="MAKE_IT_EASY">{ENTIDADES_LEGALES.MAKE_IT_EASY.etiqueta}</option>
                                    </select>
                                    <p className="text-[10px] text-muted-foreground">
                                        NIT: <strong>{ENTIDADES_LEGALES[contractEntidad].nit}</strong> · Firma predeterminada de <strong>{ENTIDADES_LEGALES[contractEntidad].representante}</strong>.
                                    </p>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="block text-xs font-bold uppercase text-muted-foreground">Documento a generar *</label>
                                    <select
                                        value={contractTipo}
                                        onChange={(e) => setContractTipo(e.target.value as TipoDocumentoLegal)}
                                        className="w-full px-3 py-2.5 bg-[#1C2638] text-white border border-border rounded-xl outline-none text-xs focus:ring-2 focus:ring-mie-primary"
                                    >
                                        <option value="CONTRATO_Y_NDA">Contrato + Acuerdo de Confidencialidad (NDA) en un link</option>
                                        <option value="CONTRATO">Solo Contrato de Servicios</option>
                                        <option value="NDA">Solo Acuerdo de Confidencialidad (NDA)</option>
                                        <option value="OTROSI">Otrosí Modificatorio / Adicional</option>
                                    </select>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold uppercase text-muted-foreground mb-1.5">Moneda Cotizada</label>
                                        <input 
                                            type="text" 
                                            readOnly 
                                            className="w-full px-3 py-2.5 bg-background rounded-xl border border-border outline-none text-xs text-muted-foreground opacity-70"
                                            value={contractModalCot.moneda}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold uppercase text-muted-foreground mb-1.5">
                                            {contractModalCot.moneda === "USD" ? "TRM de Conversión (COP) *" : "TRM (No aplica)"}
                                        </label>
                                        <input 
                                            type="number" 
                                            step="0.01"
                                            required
                                            disabled={contractModalCot.moneda !== "USD"}
                                            className="w-full px-3 py-2.5 bg-[#1C2638] text-white border border-border rounded-xl outline-none text-xs focus:ring-2 focus:ring-mie-primary disabled:opacity-50"
                                            placeholder="Ej: 4000.00"
                                            value={contractTrm}
                                            onChange={(e) => setContractTrm(e.target.value)}
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="block text-xs font-bold uppercase text-muted-foreground">Condiciones de Pago *</label>
                                    <textarea 
                                        required
                                        rows={4}
                                        className="w-full px-3 py-2.5 bg-[#1C2638] text-white border border-border rounded-xl outline-none text-xs focus:ring-2 focus:ring-mie-primary"
                                        placeholder="Ej: 50% de anticipo para iniciar el desarrollo y 50% contra entrega final y puesta en marcha."
                                        value={contractPago}
                                        onChange={(e) => setContractPago(e.target.value)}
                                    />
                                    <p className="text-[10px] text-muted-foreground leading-normal">
                                        Estas condiciones y la TRM se incorporarán automáticamente en la sección de facturación y cláusulas del contrato estándar de Make It Easy.
                                    </p>
                                </div>

                                <div className="flex gap-3 pt-4">
                                    <button 
                                        type="button"
                                        onClick={() => setContractModalCot(null)}
                                        className="flex-1 bg-muted hover:bg-muted/80 text-foreground font-bold py-3 rounded-xl transition-colors text-xs"
                                        disabled={isGeneratingContract}
                                    >
                                        Cancelar
                                    </button>
                                    <button 
                                        type="submit"
                                        className="flex-1 bg-mie-primary hover:bg-mie-primary/90 text-white font-bold py-3 rounded-xl shadow-lg transition-colors flex justify-center items-center gap-2 text-xs"
                                        disabled={isGeneratingContract}
                                    >
                                        {isGeneratingContract ? (
                                            <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"/> Guardando...</>
                                        ) : editingContractId ? (
                                            <>Guardar cambios en Contrato</>
                                        ) : contractTipo === "OTROSI" ? (
                                            <>Crear Otrosí</>
                                        ) : (
                                            <>Crear Contrato</>
                                        )}
                                    </button>
                                </div>
                            </>
                        ) : (
                            <div className="text-center py-6 space-y-4 animate-fade-in text-white">
                                <div className="w-16 h-16 bg-emerald-500/10 text-emerald-500 rounded-full flex items-center justify-center mx-auto shadow-sm">
                                    <span style={{ fontSize: "32px" }}>✅</span>
                                </div>
                                <div className="space-y-1">
                                    <p className="font-bold text-base text-foreground">
                                        {editingContractId
                                            ? "¡Cambios guardados en el Contrato!"
                                            : contractTipo === "OTROSI"
                                              ? "¡Otrosí Generado con Éxito!"
                                              : "¡Contrato Generado con Éxito!"}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {editingContractId
                                            ? "El documento quedó actualizado en el sistema manteniendo el mismo enlace de firma."
                                            : "El enlace público ya está listo para compartir y firmar."}
                                    </p>
                                </div>

                                <div className="p-4 bg-muted/40 border border-border rounded-2xl text-left space-y-2 mt-4">
                                    <label className="block text-xs font-bold uppercase text-muted-foreground">Enlace público de firma para el cliente:</label>
                                    <div className="flex flex-wrap gap-2">
                                        <input 
                                            type="text" 
                                            readOnly 
                                            className="flex-1 px-3 py-2 bg-background border border-border rounded-xl text-xs outline-none text-muted-foreground"
                                            value={generatedContractUrl} 
                                        />
                                        <button 
                                            type="button"
                                            onClick={copyContractLink}
                                            className="px-3 bg-mie-secondary text-white font-bold rounded-xl text-xs hover:bg-mie-secondary/90 transition-all flex items-center gap-1.5"
                                        >
                                            {copiedContract ? "Copiado!" : "Copiar"}
                                        </button>
                                        <a
                                            href={`https://wa.me/?text=${encodeURIComponent(`Hola ${contractModalCot.contactoNombre || ""}, te comparto el enlace para revisar y firmar desde tu celular (${ENTIDADES_LEGALES[contractEntidad].marcaComercial}): ${generatedContractUrl}`)}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs transition-all flex items-center gap-1.5"
                                        >
                                            <MessageCircle size={13} /> WhatsApp
                                        </a>
                                    </div>
                                </div>

                                <div className="pt-4 border-t border-border">
                                    <button 
                                        type="button"
                                        onClick={() => setContractModalCot(null)}
                                        className="bg-mie-primary hover:bg-mie-primary/90 text-white font-bold px-6 py-2.5 rounded-xl text-xs transition-colors shadow-md"
                                    >
                                        Finalizar y Cerrar
                                    </button>
                                </div>
                            </div>
                        )}
                    </form>
                )}
            </Modal>

            {/* Selector Exportar PDF: Cotización o Contrato */}
            <Modal
                isOpen={!!exportPdfCot}
                onClose={() => setExportPdfCot(null)}
                title="📄 Exportar PDF"
            >
                {exportPdfCot && (() => {
                    const relatedContratos = contratosList.filter((c) => c.cotizacionId === exportPdfCot.id);
                    const tipoLabelMap: Record<string, string> = {
                        CONTRATO_Y_NDA: "Contrato + NDA",
                        CONTRATO: "Contrato de Servicios",
                        NDA: "NDA",
                        OTROSI: "Otrosí",
                    };
                    return (
                        <div className="space-y-3 text-sm text-white">
                            <p className="text-xs text-muted-foreground">
                                Selecciona el documento de <strong className="text-white">{exportPdfCot.codigo} — {exportPdfCot.empresaNombre}</strong> que deseas exportar a PDF:
                            </p>

                            <button
                                type="button"
                                onClick={() => {
                                    const target = exportPdfCot;
                                    setExportPdfCot(null);
                                    handleExportPDF(target);
                                }}
                                className="w-full p-3.5 rounded-2xl bg-[#1C2638] hover:bg-mie-primary/15 border border-border hover:border-mie-primary transition-all flex items-center justify-between text-left"
                            >
                                <div>
                                    <p className="font-bold text-white flex items-center gap-2">
                                        <Download size={15} className="text-mie-secondary" />
                                        Cotización (Propuesta Comercial)
                                    </p>
                                    <p className="text-xs text-muted-foreground mt-0.5">{exportPdfCot.tituloPropuesta}</p>
                                </div>
                                <ArrowRight size={16} className="text-muted-foreground shrink-0" />
                            </button>

                            {relatedContratos.length > 0 ? (
                                <div className="space-y-2">
                                    {relatedContratos.map((contrato) => (
                                        <button
                                            key={contrato.id}
                                            type="button"
                                            onClick={() => {
                                                const target = exportPdfCot;
                                                setExportPdfCot(null);
                                                handleExportContratoPDF(contrato, target);
                                            }}
                                            className="w-full p-3.5 rounded-2xl bg-[#1C2638] hover:bg-amber-500/15 border border-border hover:border-amber-500/60 transition-all flex items-center justify-between text-left"
                                        >
                                            <div>
                                                <p className="font-bold text-white flex items-center gap-2">
                                                    <FileText size={15} className="text-amber-400" />
                                                    {tipoLabelMap[contrato.tipo || ""] || "Contrato"}
                                                </p>
                                                <p className="text-xs text-muted-foreground mt-0.5">
                                                    Versión {contrato.version ?? 1} · Estado: {contrato.estado}
                                                </p>
                                            </div>
                                            <ArrowRight size={16} className="text-muted-foreground shrink-0" />
                                        </button>
                                    ))}
                                </div>
                            ) : (
                                <div className="w-full p-3.5 rounded-2xl bg-muted/20 border border-border/60 opacity-60 flex items-center justify-between">
                                    <div>
                                        <p className="font-bold text-muted-foreground flex items-center gap-2">
                                            <FileText size={15} />
                                            Contrato
                                        </p>
                                        <p className="text-xs text-muted-foreground mt-0.5">Sin contrato generado aún</p>
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })()}
            </Modal>
        </div>
    );
}
