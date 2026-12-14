"use client";

import { useEffect, useState, use, useMemo } from "react";
import {
  Bug,
  Wrench,
  Plus,
  X,
  MessageSquare,
  Send,
  Globe,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  FileText,
  Sparkles,
} from "lucide-react";
import ReporteForm, { ReporteFormValues } from "@/components/proyectos/ReporteForm";

interface ComentarioPublico {
  id: string;
  autorNombre: string;
  cuerpo: string;
  createdAt: string;
}

interface ReportePublico {
  id: string;
  titulo: string;
  descripcion: string | null;
  tipo: "bug" | "ajuste";
  estado: string;
  estadoCliente: {
    label: string;
    tone: "pending" | "progress" | "review" | "done";
  };
  prioridad: number;
  origen: string;
  reportadoPorNombre: string | null;
  urlReferencia: string | null;
  evidencias: string[];
  fechaLimite: string | null;
  createdAt: string;
  comentarios: ComentarioPublico[];
}

interface PortalResponse {
  proyecto: {
    titulo: string;
    clienteNombre: string;
    estado: string;
  };
  reportes: ReportePublico[];
}

const TONE_CLASSES: Record<string, string> = {
  pending: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  progress: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  review: "bg-purple-500/15 text-purple-300 border-purple-500/30",
  done: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
};

const PRIORIDAD_LABELS: Record<number, { label: string; cls: string }> = {
  4: { label: "Crítica", cls: "text-rose-400 bg-rose-500/10 border-rose-500/30" },
  3: { label: "Alta", cls: "text-orange-400 bg-orange-500/10 border-orange-500/30" },
  2: { label: "Media", cls: "text-sky-400 bg-sky-500/10 border-sky-500/30" },
  1: { label: "Baja", cls: "text-slate-400 bg-slate-500/10 border-slate-500/30" },
};

export default function PortalClienteReportesPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);

  const [data, setData] = useState<PortalResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [filterTipo, setFilterTipo] = useState<"all" | "bug" | "ajuste">("all");
  const [filterEstado, setFilterEstado] = useState<"all" | "open" | "done">("all");
  const [selected, setSelected] = useState<ReportePublico | null>(null);

  const [reporterName, setReporterName] = useState("");
  const [reporterEmail, setReporterEmail] = useState("");
  const [commentText, setCommentText] = useState("");
  const [commentAuthor, setCommentAuthor] = useState("");
  const [sendingComment, setSendingComment] = useState(false);

  useEffect(() => {
    try {
      const savedName = localStorage.getItem("mie_portal_name") || "";
      const savedEmail = localStorage.getItem("mie_portal_email") || "";
      setReporterName(savedName);
      setReporterEmail(savedEmail);
      setCommentAuthor(savedName);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const loadPortal = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/portal/${token}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "No se pudo cargar el portal.");
      }
      setData(json);
      if (selected) {
        const refreshed = (json.reportes as ReportePublico[]).find((r) => r.id === selected.id);
        if (refreshed) setSelected(refreshed);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error al cargar el portal.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPortal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const filteredReportes = useMemo(() => {
    if (!data) return [];
    return data.reportes.filter((r) => {
      if (filterTipo !== "all" && r.tipo !== filterTipo) return false;
      if (filterEstado === "open" && r.estado === "COMPLETADO") return false;
      if (filterEstado === "done" && r.estado !== "COMPLETADO") return false;
      return true;
    });
  }, [data, filterTipo, filterEstado]);

  const handleCreateReporte = async (values: ReporteFormValues) => {
    try {
      localStorage.setItem("mie_portal_name", values.reportadoPorNombre);
      if (values.reportadoPorEmail) {
        localStorage.setItem("mie_portal_email", values.reportadoPorEmail);
      }
      setReporterName(values.reportadoPorNombre);
      setReporterEmail(values.reportadoPorEmail);
      setCommentAuthor(values.reportadoPorNombre);
    } catch {
      // Ignore storage errors
    }

    const res = await fetch(`/api/portal/${token}/reportes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.error || "No se pudo crear el reporte.");
    }

    setData((prev) =>
      prev ? { ...prev, reportes: [json as ReportePublico, ...prev.reportes] } : prev
    );
    setShowForm(false);
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !commentText.trim() || commentAuthor.trim().length < 2) return;
    setSendingComment(true);
    try {
      const res = await fetch(`/api/portal/${token}/reportes/${selected.id}/comentarios`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cuerpo: commentText.trim(),
          autorNombre: commentAuthor.trim(),
          autorEmail: reporterEmail || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(json.error || "No se pudo enviar el comentario.");
        return;
      }
      const nuevo = json as ComentarioPublico;
      setSelected((prev) =>
        prev ? { ...prev, comentarios: [...prev.comentarios, nuevo] } : prev
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              reportes: prev.reportes.map((r) =>
                r.id === selected.id ? { ...r, comentarios: [...r.comentarios, nuevo] } : r
              ),
            }
          : prev
      );
      setCommentText("");
    } finally {
      setSendingComment(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#080B11] text-slate-100 flex flex-col items-center justify-center p-6">
        <Loader2 className="w-8 h-8 animate-spin text-mie-primary mb-3" />
        <p className="text-sm text-slate-400">Cargando portal de ajustes y bugs...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#080B11] text-slate-100 flex flex-col items-center justify-center p-6 text-center">
        <AlertCircle className="w-12 h-12 text-rose-400 mb-3" />
        <h1 className="text-xl font-bold mb-1">Portal no disponible</h1>
        <p className="text-sm text-slate-400 max-w-md">
          {error || "El enlace es inválido o fue desactivado por el equipo de Make It Easy."}
        </p>
      </div>
    );
  }

  const openCount = data.reportes.filter((r) => r.estado !== "COMPLETADO").length;
  const doneCount = data.reportes.filter((r) => r.estado === "COMPLETADO").length;

  return (
    <div className="min-h-screen bg-[#080B11] text-slate-100 py-5 sm:py-8 px-3 sm:px-6 overflow-x-hidden">
      <div className="max-w-4xl mx-auto space-y-5 sm:space-y-6">
        {/* Header */}
        <div className="bg-[#111622] border border-slate-800 rounded-3xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-mie-primary bg-mie-primary/10 px-2.5 py-1 rounded-full mb-2">
              <Sparkles size={12} /> Portal de Ajustes y Bugs · Make It Easy
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-white break-words">{data.proyecto.titulo}</h1>
            <p className="text-sm text-slate-400 mt-0.5 break-words">
              Cliente: <span className="text-slate-200 font-medium">{data.proyecto.clienteNombre}</span>
            </p>
          </div>
          <button
            onClick={() => setShowForm((v) => !v)}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-mie-primary hover:bg-mie-primary/90 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors shrink-0"
          >
            {showForm ? <X size={16} /> : <Plus size={16} />}
            {showForm ? "Cerrar formulario" : "Reportar Ajuste / Bug"}
          </button>
        </div>

        {/* Form */}
        {showForm && (
          <div className="bg-[#111622] border border-slate-800 rounded-3xl p-4 sm:p-6">
            <h2 className="text-base font-bold text-white mb-4">Nuevo Reporte</h2>
            <ReporteForm
              uploadEndpoint={`/api/portal/${token}/upload`}
              requireReporter={true}
              defaultReporterName={reporterName}
              defaultReporterEmail={reporterEmail}
              onCancel={() => setShowForm(false)}
              onSubmit={handleCreateReporte}
            />
          </div>
        )}

        {/* Stats & Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {(["all", "ajuste", "bug"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setFilterTipo(t)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                  filterTipo === t
                    ? "bg-slate-800 text-white border-slate-600"
                    : "bg-transparent text-slate-400 border-slate-800 hover:text-slate-200"
                }`}
              >
                {t === "all" ? "Todos" : t === "ajuste" ? "Ajustes" : "Bugs"}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setFilterEstado("all")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                filterEstado === "all" ? "bg-slate-800 text-white" : "text-slate-400"
              }`}
            >
              Todos ({data.reportes.length})
            </button>
            <button
              onClick={() => setFilterEstado("open")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 ${
                filterEstado === "open" ? "bg-amber-500/20 text-amber-300" : "text-slate-400"
              }`}
            >
              <Clock size={12} /> Abiertos ({openCount})
            </button>
            <button
              onClick={() => setFilterEstado("done")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 ${
                filterEstado === "done" ? "bg-emerald-500/20 text-emerald-300" : "text-slate-400"
              }`}
            >
              <CheckCircle2 size={12} /> Resueltos ({doneCount})
            </button>
          </div>
        </div>

        {/* Reports List */}
        <div className="space-y-3">
          {filteredReportes.length === 0 ? (
            <div className="bg-[#111622] border border-dashed border-slate-800 rounded-3xl p-12 text-center">
              <p className="text-sm text-slate-400">
                No hay reportes en esta vista todavía. Usa &ldquo;Reportar Ajuste / Bug&rdquo; para crear el primero.
              </p>
            </div>
          ) : (
            filteredReportes.map((rep) => {
              const prio = PRIORIDAD_LABELS[rep.prioridad] ?? PRIORIDAD_LABELS[2];
              const toneCls = TONE_CLASSES[rep.estadoCliente.tone] ?? TONE_CLASSES.pending;
              return (
                <button
                  key={rep.id}
                  type="button"
                  onClick={() => setSelected(rep)}
                  className="w-full text-left bg-[#111622] hover:bg-[#161D2C] border border-slate-800 rounded-2xl p-4 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md ${
                          rep.tipo === "bug"
                            ? "bg-rose-500/15 text-rose-300"
                            : "bg-amber-500/15 text-amber-300"
                        }`}
                      >
                        {rep.tipo === "bug" ? <Bug size={11} /> : <Wrench size={11} />}
                        {rep.tipo === "bug" ? "Bug" : "Ajuste"}
                      </span>
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${prio.cls}`}>
                        {prio.label}
                      </span>
                      {rep.evidencias.length > 0 && (
                        <span className="text-[11px] text-slate-400">
                          {rep.evidencias.length} adjunto{rep.evidencias.length > 1 ? "s" : ""}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-white break-words">{rep.titulo}</h3>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                      <span>Por {rep.reportadoPorNombre || "Equipo"}</span>
                      <span>{new Date(rep.createdAt).toLocaleDateString()}</span>
                      {rep.comentarios.length > 0 && (
                        <span className="inline-flex items-center gap-1 text-slate-300">
                          <MessageSquare size={12} /> {rep.comentarios.length}
                        </span>
                      )}
                    </div>
                  </div>
                  <span
                    className={`self-start sm:self-center shrink-0 text-xs font-bold px-3 py-1 rounded-full border ${toneCls}`}
                  >
                    {rep.estadoCliente.label}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
          <div className="bg-[#111622] border border-slate-800 rounded-2xl sm:rounded-3xl max-w-2xl w-full max-h-[92vh] sm:max-h-[88vh] overflow-y-auto p-4 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-md ${
                      selected.tipo === "bug"
                        ? "bg-rose-500/15 text-rose-300"
                        : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {selected.tipo === "bug" ? "Bug" : "Ajuste"}
                  </span>
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                      TONE_CLASSES[selected.estadoCliente.tone]
                    }`}
                  >
                    {selected.estadoCliente.label}
                  </span>
                </div>
                <h2 className="text-base sm:text-lg font-bold text-white break-words">{selected.titulo}</h2>
                <p className="text-xs text-slate-400">
                  Reportado por {selected.reportadoPorNombre || "Equipo"} el{" "}
                  {new Date(selected.createdAt).toLocaleString()}
                </p>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            {selected.urlReferencia && (
              <div className="flex items-center gap-2 text-xs text-slate-300 bg-slate-900/70 border border-slate-800 rounded-xl px-3 py-2 min-w-0">
                <Globe size={14} className="text-mie-primary shrink-0" />
                <span className="break-all">{selected.urlReferencia}</span>
              </div>
            )}

            {selected.descripcion && (
              <div className="text-sm text-slate-200 whitespace-pre-wrap break-words bg-slate-900/50 border border-slate-800 rounded-2xl p-4">
                {selected.descripcion}
              </div>
            )}

            {selected.evidencias.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase text-slate-400 mb-2">Evidencias</h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {selected.evidencias.map((url) => {
                    const isPdf = url.toLowerCase().endsWith(".pdf");
                    return (
                      <a
                        key={url}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="block rounded-xl overflow-hidden border border-slate-800 bg-slate-900 hover:border-mie-primary transition-colors"
                      >
                        {isPdf ? (
                          <div className="h-28 flex flex-col items-center justify-center gap-1 text-xs text-slate-300">
                            <FileText size={22} />
                            <span>Ver PDF</span>
                          </div>
                        ) : (
                          <img src={url} alt="Evidencia" className="w-full h-28 object-cover" />
                        )}
                      </a>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Comments */}
            <div className="border-t border-slate-800 pt-4 space-y-3">
              <h4 className="text-xs font-bold uppercase text-slate-400 flex items-center gap-1.5">
                <MessageSquare size={14} /> Seguimiento ({selected.comentarios.length})
              </h4>

              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {selected.comentarios.length === 0 ? (
                  <p className="text-xs text-slate-500">Aún no hay comentarios.</p>
                ) : (
                  selected.comentarios.map((c) => (
                    <div
                      key={c.id}
                      className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">{c.autorNombre}</span>
                        <span className="text-[10px] text-slate-500">
                          {new Date(c.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-slate-300 whitespace-pre-wrap">{c.cuerpo}</p>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleAddComment} className="space-y-2 pt-1">
                <input
                  type="text"
                  required
                  value={commentAuthor}
                  onChange={(e) => setCommentAuthor(e.target.value)}
                  placeholder="Tu nombre..."
                  className="w-full text-xs px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 outline-none focus:border-mie-primary"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Escribe una respuesta o aclaración..."
                    className="flex-1 text-xs px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 outline-none focus:border-mie-primary"
                  />
                  <button
                    type="submit"
                    disabled={sendingComment}
                    className="px-4 py-2 rounded-xl bg-mie-primary text-white text-xs font-bold hover:bg-mie-primary/90 disabled:opacity-60 flex items-center gap-1"
                  >
                    <Send size={13} /> Enviar
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
