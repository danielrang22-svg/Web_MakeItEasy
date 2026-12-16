"use client";

import { useState, useMemo } from "react";
import {
  Bug,
  Wrench,
  Link2,
  Copy,
  Check,
  RefreshCw,
  Power,
  Plus,
  X,
  ExternalLink,
  MessageSquare,
  Globe,
  UserCheck,
  Loader2,
} from "lucide-react";
import { Proyecto } from "@/lib/types";
import { Tarea, useTareasStore } from "@/lib/state/tareasStore";
import { mapEstadoCliente, parseEvidencias } from "@/lib/reportes/portal";
import ReporteForm, { ReporteFormValues } from "./ReporteForm";

interface ReportesClientePanelProps {
  proyecto: Proyecto;
  onProyectoUpdated: (patch: Partial<Proyecto>) => void;
  onTaskClick: (task: Tarea) => void;
}

const TONE_BADGE: Record<string, string> = {
  pending: "bg-amber-500/15 text-amber-500 border-amber-500/30",
  progress: "bg-blue-500/15 text-blue-500 border-blue-500/30",
  review: "bg-purple-500/15 text-purple-500 border-purple-500/30",
  done: "bg-emerald-500/15 text-emerald-500 border-emerald-500/30",
};

export default function ReportesClientePanel({
  proyecto,
  onProyectoUpdated,
  onTaskClick,
}: ReportesClientePanelProps) {
  const { tareas, addTarea } = useTareasStore();

  const [portalBusy, setPortalBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedWa, setCopiedWa] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [filterOrigen, setFilterOrigen] = useState<"all" | "CLIENTE" | "COMERCIAL">("all");
  const [filterTipo, setFilterTipo] = useState<"all" | "bug" | "ajuste">("all");
  const [filterEstado, setFilterEstado] = useState<"open" | "done" | "all">("open");

  const portalUrl = useMemo(() => {
    if (!proyecto.portalToken) return "";
    if (typeof window === "undefined") return `/reporte/${proyecto.portalToken}`;
    return `${window.location.origin}/reporte/${proyecto.portalToken}`;
  }, [proyecto.portalToken]);

  const reportes = useMemo(() => {
    return tareas.filter((t) => {
      const isReport =
        t.origen === "CLIENTE" ||
        t.origen === "COMERCIAL" ||
        t.tipo === "bug" ||
        t.tipo === "ajuste";
      if (!isReport) return false;
      if (filterOrigen !== "all" && (t.origen || "INTERNO") !== filterOrigen) return false;
      if (filterTipo !== "all" && t.tipo !== filterTipo) return false;
      if (filterEstado === "open" && t.estado === "COMPLETADO") return false;
      if (filterEstado === "done" && t.estado !== "COMPLETADO") return false;
      return true;
    });
  }, [tareas, filterOrigen, filterTipo, filterEstado]);

  const callPortalConfig = async (payload: { regenerate?: boolean; portalActivo?: boolean }) => {
    setPortalBusy(true);
    try {
      const res = await fetch(`/api/proyectos/${proyecto.id}/portal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Error configurando el portal");
      const updated = await res.json();
      onProyectoUpdated({
        portalToken: updated.portalToken,
        portalActivo: updated.portalActivo,
      });
    } finally {
      setPortalBusy(false);
    }
  };

  const handleCopyLink = () => {
    if (!portalUrl) return;
    navigator.clipboard.writeText(portalUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyWhatsappNotice = () => {
    if (!portalUrl) return;
    const allReports = tareas.filter(
      (t) =>
        t.origen === "CLIENTE" ||
        t.origen === "COMERCIAL" ||
        t.tipo === "bug" ||
        t.tipo === "ajuste"
    );
    const done = allReports.filter((t) => t.estado === "COMPLETADO").length;
    const open = allReports.length - done;
    const msg =
      `Hola ${proyecto.clienteNombre}, te compartimos el avance de ajustes de *${proyecto.titulo}*:\n` +
      `• Resueltos: ${done}\n` +
      `• En curso / pendientes: ${open}\n\n` +
      `Puedes revisar el detalle o reportar nuevos ajustes/bugs aquí:\n${portalUrl}`;
    navigator.clipboard.writeText(msg);
    setCopiedWa(true);
    setTimeout(() => setCopiedWa(false), 2000);
  };

  const handleCreateCommercialReport = async (values: ReporteFormValues) => {
    await addTarea({
      proyectoId: proyecto.id,
      parentId: null,
      milestoneId: null,
      titulo: values.titulo,
      descripcion: values.descripcion || null,
      tipo: values.tipo,
      estado: "PENDIENTE",
      prioridad: values.prioridad,
      origen: "COMERCIAL",
      reportadoPorNombre: values.reportadoPorNombre || null,
      reportadoPorEmail: values.reportadoPorEmail || null,
      urlReferencia: values.urlReferencia || null,
      evidenciasJson:
        values.evidencias.length > 0 ? JSON.stringify(values.evidencias) : null,
      asignadoEmail: null,
      estimado: null,
      githubBranch: null,
      fechaLimite: values.fechaLimite ? new Date(values.fechaLimite).toISOString() : null,
      etiquetas: null,
    });
    setShowForm(false);
  };

  return (
    <div className="bg-card ring-1 ring-border rounded-3xl p-4 sm:p-6 shadow-sm space-y-6 min-h-[500px]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Wrench size={20} className="text-mie-primary" />
            Ajustes del Cliente y Bugs
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Reportes enviados por el cliente desde su enlace público o cargados por el equipo comercial.
          </p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="bg-mie-primary text-white hover:bg-mie-primary/90 px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shrink-0"
        >
          {showForm ? <X size={14} /> : <Plus size={14} />}
          {showForm ? "Cerrar formulario" : "Reportar como Comercial"}
        </button>
      </div>

      {/* Portal Link Management Bar */}
      <div className="bg-muted/30 border border-border rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <Link2 size={15} className="text-mie-primary shrink-0" />
            <span className="text-xs font-bold">Portal público de reportes para el cliente</span>
            {proyecto.portalToken && (
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  proyecto.portalActivo !== false
                    ? "bg-emerald-500/15 text-emerald-500"
                    : "bg-slate-500/15 text-slate-400"
                }`}
              >
                {proyecto.portalActivo !== false ? "ACTIVO" : "PAUSADO"}
              </span>
            )}
          </div>
          {proyecto.portalToken ? (
            <p className="text-xs text-muted-foreground break-all sm:truncate font-mono">{portalUrl}</p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Genera un enlace único para que el cliente pueda subir ajustes y bugs con capturas sin crear cuenta.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!proyecto.portalToken ? (
            <button
              onClick={() => void callPortalConfig({ portalActivo: true })}
              disabled={portalBusy}
              className="px-3.5 py-2 rounded-xl bg-mie-primary text-white text-xs font-bold hover:bg-mie-primary/90 flex items-center gap-1.5"
            >
              {portalBusy ? <Loader2 size={13} className="animate-spin" /> : <Link2 size={13} />}
              Generar enlace de cliente
            </button>
          ) : (
            <>
              <button
                onClick={handleCopyLink}
                className="px-3 py-1.5 rounded-xl bg-card border border-border hover:bg-muted text-xs font-bold flex items-center gap-1.5"
              >
                {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                {copied ? "Copiado" : "Copiar enlace"}
              </button>
              <button
                onClick={handleCopyWhatsappNotice}
                className="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 hover:bg-emerald-500/25 text-xs font-bold flex items-center gap-1.5"
              >
                {copiedWa ? <Check size={13} /> : <MessageSquare size={13} />}
                {copiedWa ? "Mensaje copiado" : "Aviso WhatsApp"}
              </button>
              <a
                href={`/reporte/${proyecto.portalToken}`}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-xl bg-card border border-border hover:bg-muted text-xs font-bold flex items-center gap-1.5"
              >
                <ExternalLink size={13} /> Abrir
              </a>
              <button
                onClick={() =>
                  void callPortalConfig({ portalActivo: proyecto.portalActivo === false })
                }
                disabled={portalBusy}
                className="px-3 py-1.5 rounded-xl bg-card border border-border hover:bg-muted text-xs font-bold flex items-center gap-1.5"
              >
                <Power size={13} />
                {proyecto.portalActivo !== false ? "Pausar" : "Activar"}
              </button>
              <button
                onClick={() => {
                  if (confirm("¿Regenerar el enlace? El enlace anterior dejará de funcionar.")) {
                    void callPortalConfig({ regenerate: true });
                  }
                }}
                disabled={portalBusy}
                className="px-3 py-1.5 rounded-xl bg-card border border-border hover:bg-muted text-xs font-bold flex items-center gap-1.5 text-amber-500"
              >
                <RefreshCw size={13} /> Regenerar
              </button>
            </>
          )}
        </div>
      </div>

      {/* Commercial Report Form */}
      {showForm && (
        <div className="bg-muted/20 border border-border rounded-2xl p-5">
          <h3 className="text-sm font-bold mb-3">Nuevo Ajuste / Bug (Comercial)</h3>
          <ReporteForm
            uploadEndpoint="/api/uploads/reportes"
            requireReporter={false}
            submitLabel="Guardar en proyecto"
            onCancel={() => setShowForm(false)}
            onSubmit={handleCreateCommercialReport}
          />
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(["all", "CLIENTE", "COMERCIAL"] as const).map((orig) => (
            <button
              key={orig}
              onClick={() => setFilterOrigen(orig)}
              className={`px-3 py-1 rounded-xl text-xs font-bold border transition-colors ${
                filterOrigen === orig
                  ? "bg-mie-primary/15 border-mie-primary text-mie-primary"
                  : "border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              {orig === "all" ? "Todos los orígenes" : orig === "CLIENTE" ? "Cliente" : "Comercial"}
            </button>
          ))}
          {(["all", "ajuste", "bug"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setFilterTipo(t)}
              className={`px-3 py-1 rounded-xl text-xs font-bold border transition-colors ${
                filterTipo === t
                  ? "bg-muted border-foreground/30 text-foreground"
                  : "border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              {t === "all" ? "Ajustes + Bugs" : t === "ajuste" ? "Solo Ajustes" : "Solo Bugs"}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {(["open", "done", "all"] as const).map((st) => (
            <button
              key={st}
              onClick={() => setFilterEstado(st)}
              className={`px-3 py-1 rounded-xl text-xs font-semibold ${
                filterEstado === st
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {st === "open" ? "Abiertos" : st === "done" ? "Resueltos" : "Todos"}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      <div className="space-y-2.5">
        {reportes.length === 0 ? (
          <div className="p-10 text-center border border-dashed border-border rounded-2xl text-muted-foreground text-xs">
            No hay ajustes ni bugs registrados con estos filtros.
          </div>
        ) : (
          reportes.map((rep) => {
            const clientStatus = mapEstadoCliente(rep.estado);
            const evidencias = parseEvidencias(rep.evidenciasJson);
            return (
              <button
                key={rep.id}
                type="button"
                onClick={() => onTaskClick(rep)}
                className="w-full text-left p-4 rounded-2xl border border-border bg-background/60 hover:bg-muted/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md ${
                        rep.tipo === "bug"
                          ? "bg-rose-500/15 text-rose-500"
                          : "bg-amber-500/15 text-amber-500"
                      }`}
                    >
                      {rep.tipo === "bug" ? <Bug size={11} /> : <Wrench size={11} />}
                      {rep.tipo === "bug" ? "BUG" : "AJUSTE"}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-muted text-muted-foreground">
                      <UserCheck size={10} />
                      {rep.origen === "CLIENTE"
                        ? `Cliente: ${rep.reportadoPorNombre || "Anónimo"}`
                        : rep.origen === "COMERCIAL"
                        ? `Comercial: ${rep.reportadoPorNombre || "Equipo"}`
                        : "Interno"}
                    </span>
                    {evidencias.length > 0 && (
                      <span className="text-[10px] font-semibold text-muted-foreground">
                        {evidencias.length} captura{evidencias.length > 1 ? "s" : ""}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-bold break-words">{rep.titulo}</p>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                    <span>{new Date(rep.createdAt).toLocaleDateString()}</span>
                    {rep.urlReferencia && (
                      <span className="inline-flex items-center gap-1 truncate max-w-[220px]">
                        <Globe size={11} /> {rep.urlReferencia}
                      </span>
                    )}
                    {(rep.comentarios?.length || 0) > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare size={11} /> {rep.comentarios?.length}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                      TONE_BADGE[clientStatus.tone] || TONE_BADGE.pending
                    }`}
                  >
                    {rep.estado} · {clientStatus.label}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
