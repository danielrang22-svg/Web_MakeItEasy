"use client";

import { useState, useRef } from "react";
import { Bug, Wrench, ImagePlus, Loader2, X, FileText, Globe, Calendar } from "lucide-react";

export interface ReporteFormValues {
  tipo: "bug" | "ajuste";
  titulo: string;
  descripcion: string;
  prioridad: number;
  urlReferencia: string;
  fechaLimite: string;
  reportadoPorNombre: string;
  reportadoPorEmail: string;
  evidencias: string[];
}

interface ReporteFormProps {
  uploadEndpoint: string;
  requireReporter: boolean;
  defaultReporterName?: string;
  defaultReporterEmail?: string;
  submitLabel?: string;
  onCancel?: () => void;
  onSubmit: (values: ReporteFormValues) => Promise<void>;
}

export default function ReporteForm({
  uploadEndpoint,
  requireReporter,
  defaultReporterName = "",
  defaultReporterEmail = "",
  submitLabel = "Enviar reporte",
  onCancel,
  onSubmit,
}: ReporteFormProps) {
  const [tipo, setTipo] = useState<"bug" | "ajuste">("ajuste");
  const [titulo, setTitulo] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [prioridad, setPrioridad] = useState(2);
  const [urlReferencia, setUrlReferencia] = useState("");
  const [fechaLimite, setFechaLimite] = useState("");
  const [reportadoPorNombre, setReportadoPorNombre] = useState(defaultReporterName);
  const [reportadoPorEmail, setReportadoPorEmail] = useState(defaultReporterEmail);
  const [evidencias, setEvidencias] = useState<string[]>([]);

  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const uploadFile = async (file: File) => {
    if (evidencias.length >= 6) {
      setError("Máximo 6 archivos adjuntos por reporte.");
      return;
    }
    setIsUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(uploadEndpoint, { method: "POST", body: formData });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        throw new Error(data.error || "No se pudo subir el archivo.");
      }
      setEvidencias((prev) => [...prev, data.url]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error al subir archivo.");
    } finally {
      setIsUploading(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith("image/")) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          void uploadFile(file);
        }
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    Array.from(files).forEach((f) => void uploadFile(f));
    e.target.value = "";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (titulo.trim().length < 3) {
      setError("Escribe un título de al menos 3 caracteres.");
      return;
    }
    if (requireReporter && reportadoPorNombre.trim().length < 2) {
      setError("Por favor indica tu nombre.");
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        tipo,
        titulo: titulo.trim(),
        descripcion: descripcion.trim(),
        prioridad,
        urlReferencia: urlReferencia.trim(),
        fechaLimite,
        reportadoPorNombre: reportadoPorNombre.trim(),
        reportadoPorEmail: reportadoPorEmail.trim(),
        evidencias,
      });
      setTitulo("");
      setDescripcion("");
      setUrlReferencia("");
      setFechaLimite("");
      setEvidencias([]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo enviar el reporte.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} onPaste={handlePaste} className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => setTipo("ajuste")}
          className={`flex items-center justify-center gap-1.5 sm:gap-2 p-2.5 sm:p-3 rounded-xl border text-xs sm:text-sm font-bold transition-all ${
            tipo === "ajuste"
              ? "bg-amber-500/15 border-amber-500 text-amber-400"
              : "bg-muted/30 border-border text-muted-foreground hover:text-foreground"
          }`}
        >
          <Wrench size={15} /> Ajuste / Cambio
        </button>
        <button
          type="button"
          onClick={() => setTipo("bug")}
          className={`flex items-center justify-center gap-1.5 sm:gap-2 p-2.5 sm:p-3 rounded-xl border text-xs sm:text-sm font-bold transition-all ${
            tipo === "bug"
              ? "bg-rose-500/15 border-rose-500 text-rose-400"
              : "bg-muted/30 border-border text-muted-foreground hover:text-foreground"
          }`}
        >
          <Bug size={15} /> Bug / Error
        </button>
      </div>

      {requireReporter && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-muted-foreground block mb-1">
              Tu nombre *
            </label>
            <input
              type="text"
              required
              value={reportadoPorNombre}
              onChange={(e) => setReportadoPorNombre(e.target.value)}
              placeholder="Ej. María Gómez"
              className="w-full text-sm px-3 py-2 rounded-xl bg-background border border-border outline-none focus:ring-2 focus:ring-mie-primary"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground block mb-1">
              Tu correo (opcional)
            </label>
            <input
              type="email"
              value={reportadoPorEmail}
              onChange={(e) => setReportadoPorEmail(e.target.value)}
              placeholder="maria@empresa.com"
              className="w-full text-sm px-3 py-2 rounded-xl bg-background border border-border outline-none focus:ring-2 focus:ring-mie-primary"
            />
          </div>
        </div>
      )}

      <div>
        <label className="text-xs font-semibold text-muted-foreground block mb-1">
          Título del {tipo === "bug" ? "error" : "ajuste"} *
        </label>
        <input
          type="text"
          required
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          placeholder={
            tipo === "bug"
              ? "Ej. El botón de pagar no responde en móvil"
              : "Ej. Cambiar el texto del banner principal"
          }
          className="w-full text-sm px-3 py-2.5 rounded-xl bg-background border border-border outline-none focus:ring-2 focus:ring-mie-primary"
        />
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-xs font-semibold text-muted-foreground">
            Descripción y pasos / detalle
          </label>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="text-xs font-semibold text-mie-primary hover:underline flex items-center gap-1"
          >
            {isUploading ? <Loader2 size={13} className="animate-spin" /> : <ImagePlus size={13} />}
            Adjuntar captura / PDF
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,application/pdf"
            multiple
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
        <textarea
          rows={4}
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          placeholder="Describe qué ocurre o qué ajuste necesitas. Puedes pegar capturas directamente con Ctrl+V."
          className="w-full text-sm px-3 py-2.5 rounded-xl bg-background border border-border outline-none focus:ring-2 focus:ring-mie-primary"
        />
        <p className="text-[11px] text-muted-foreground mt-1">
          Tip: copia una captura de pantalla y presiona <strong>Ctrl+V</strong> en cualquier parte del formulario para adjuntarla automáticamente (máx. 5 MB por archivo).
        </p>
      </div>

      {evidencias.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {evidencias.map((url) => {
            const isPdf = url.toLowerCase().endsWith(".pdf");
            return (
              <div
                key={url}
                className="relative group w-20 h-20 rounded-xl border border-border overflow-hidden bg-muted/40 flex items-center justify-center"
              >
                {isPdf ? (
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex flex-col items-center gap-1 text-[10px] text-muted-foreground p-1 text-center"
                  >
                    <FileText size={20} />
                    <span>PDF</span>
                  </a>
                ) : (
                  <img src={url} alt="Evidencia" className="w-full h-full object-cover" />
                )}
                <button
                  type="button"
                  onClick={() => setEvidencias((prev) => prev.filter((item) => item !== url))}
                  className="absolute top-1 right-1 bg-black/75 text-white rounded-full p-0.5 opacity-90 hover:opacity-100"
                  aria-label="Quitar archivo"
                >
                  <X size={12} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="text-xs font-semibold text-muted-foreground block mb-1">
            Prioridad / Severidad
          </label>
          <select
            value={prioridad}
            onChange={(e) => setPrioridad(Number(e.target.value))}
            className="w-full text-xs px-3 py-2.5 rounded-xl bg-background border border-border outline-none"
          >
            <option value={4}>Crítica (Bloqueante)</option>
            <option value={3}>Alta (Urgente)</option>
            <option value={2}>Media (Normal)</option>
            <option value={1}>Baja (Estético / Menor)</option>
          </select>
        </div>
        <div>
          <label className="text-xs font-semibold text-muted-foreground flex items-center gap-1 mb-1">
            <Globe size={12} /> Pantalla / URL (opcional)
          </label>
          <input
            type="text"
            value={urlReferencia}
            onChange={(e) => setUrlReferencia(e.target.value)}
            placeholder="Ej. /checkout o Flujo WhatsApp"
            className="w-full text-xs px-3 py-2.5 rounded-xl bg-background border border-border outline-none"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-muted-foreground flex items-center gap-1 mb-1">
            <Calendar size={12} /> Fecha deseada (opcional)
          </label>
          <input
            type="date"
            value={fechaLimite}
            onChange={(e) => setFechaLimite(e.target.value)}
            className="w-full text-xs px-3 py-2.5 rounded-xl bg-background border border-border outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
          {error}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="px-4 py-2 text-xs font-bold rounded-xl border border-border text-muted-foreground hover:text-foreground"
          >
            Cancelar
          </button>
        )}
        <button
          type="submit"
          disabled={isSubmitting || isUploading}
          className="px-5 py-2 text-xs font-bold rounded-xl bg-mie-primary text-white hover:bg-mie-primary/90 disabled:opacity-60 flex items-center gap-2"
        >
          {isSubmitting && <Loader2 size={14} className="animate-spin" />}
          {isSubmitting ? "Enviando..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
