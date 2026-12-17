import { useEffect, useState } from "react";
import { Contrato } from "@/lib/types";
import { formatCurrency } from "@/lib/constants";
import { PROJECT_DRIVE_SUBFOLDERS } from "@/lib/drive/googleDrive";
import { FileText, Clipboard, ExternalLink, ShieldCheck, Clock, Check, Loader2, AlertCircle, MessageCircle, FolderOpen, Plus, UploadCloud } from "lucide-react";

interface DocumentosPanelProps {
  proyectoId: string;
  cotizacionId: string | null;
  driveFolderUrl?: string | null;
  onDriveUpdated?: (folderId: string, folderUrl: string) => void;
}

export default function DocumentosPanel({
  proyectoId,
  cotizacionId,
  driveFolderUrl,
  onDriveUpdated,
}: DocumentosPanelProps) {
  const [contratos, setContratos] = useState<Contrato[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveLinkInput, setDriveLinkInput] = useState("");
  const [driveMsg, setDriveMsg] = useState<{ text: string; isError?: boolean } | null>(null);
  const [adjustingContractId, setAdjustingContractId] = useState<string | null>(null);
  const [adjustText, setAdjustText] = useState("");
  const [adjustArchivoUrl, setAdjustArchivoUrl] = useState<string | null>(null);
  const [adjustFileName, setAdjustFileName] = useState("");
  const [isUploadingAdjust, setIsUploadingAdjust] = useState(false);
  const [isSavingAdjust, setIsSavingAdjust] = useState(false);

  const fetchContratos = async () => {
    if (!cotizacionId) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const res = await fetch(`/api/contratos?cotizacionId=${cotizacionId}`);
      if (res.ok) {
        const data = await res.json();
        setContratos(data);
      }
    } catch (e) {
      console.error("Error fetching project contracts:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchContratos();
  }, [proyectoId, cotizacionId]);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const openAdjustContract = (c: Contrato) => {
    setAdjustingContractId(c.id);
    setAdjustText(c.contenidoPlantilla || "");
    setAdjustArchivoUrl(c.archivoUrl || null);
    setAdjustFileName("");
  };

  const handleAdjustFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingAdjust(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/uploads/contratos", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Error al subir archivo");
      setAdjustArchivoUrl(data.archivoUrl || null);
      if (data.extractedText) setAdjustText(data.extractedText);
      setAdjustFileName(data.fileName || file.name);
    } catch (err: unknown) {
      setDriveMsg({
        text: err instanceof Error ? err.message : "Error al cargar archivo",
        isError: true,
      });
    } finally {
      setIsUploadingAdjust(false);
      e.target.value = "";
    }
  };

  const handleSaveAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingContractId) return;
    setIsSavingAdjust(true);
    try {
      const res = await fetch(`/api/contratos/${adjustingContractId}/actualizar`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contenidoPlantilla: adjustText,
          archivoUrl: adjustArchivoUrl,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "No se pudo guardar el ajuste");
      }
      setAdjustingContractId(null);
      setDriveMsg({ text: "Ajuste del contrato guardado (nueva versión lista para firma)." });
      await fetchContratos();
    } catch (err: unknown) {
      setDriveMsg({
        text: err instanceof Error ? err.message : "Error al guardar ajuste",
        isError: true,
      });
    } finally {
      setIsSavingAdjust(false);
    }
  };

  const handleCreateDrive = async () => {
    setDriveLoading(true);
    setDriveMsg(null);
    try {
      const res = await fetch(`/api/proyectos/${proyectoId}/drive`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "create" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDriveMsg({ text: data.error || "No se pudo crear la carpeta en Drive", isError: true });
        return;
      }
      setDriveMsg({ text: "Carpeta de Drive y subcarpetas creadas correctamente." });
      onDriveUpdated?.(data.folderId, data.folderUrl);
    } catch {
      setDriveMsg({ text: "Error de red al conectar con Drive", isError: true });
    } finally {
      setDriveLoading(false);
    }
  };

  const handleLinkDrive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driveLinkInput.trim()) return;
    setDriveLoading(true);
    setDriveMsg(null);
    try {
      const res = await fetch(`/api/proyectos/${proyectoId}/drive`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "link", driveUrl: driveLinkInput.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDriveMsg({ text: data.error || "Enlace de Drive inválido", isError: true });
        return;
      }
      setDriveLinkInput("");
      setDriveMsg({ text: "Carpeta de Drive vinculada correctamente." });
      onDriveUpdated?.(data.folderId, data.folderUrl);
    } catch {
      setDriveMsg({ text: "Error de red al vincular Drive", isError: true });
    } finally {
      setDriveLoading(false);
    }
  };

  const driveSection = (
    <div className="mb-6 p-5 bg-muted/30 border border-border rounded-2xl space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold flex items-center gap-2 text-foreground">
            <FolderOpen size={17} className="text-sky-500" />
            Carpeta en Google Drive del Proyecto
          </h3>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Estructura estándar: {PROJECT_DRIVE_SUBFOLDERS.join(" · ")}
          </p>
        </div>
        {driveFolderUrl ? (
          <a
            href={driveFolderUrl}
            target="_blank"
            rel="noreferrer"
            className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 transition-all"
          >
            <ExternalLink size={13} /> Abrir Google Drive
          </a>
        ) : (
          <button
            type="button"
            onClick={handleCreateDrive}
            disabled={driveLoading}
            className="px-4 py-2 bg-mie-primary hover:bg-mie-primary/90 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 transition-all"
          >
            {driveLoading ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
            Crear carpeta en Drive
          </button>
        )}
      </div>

      {!driveFolderUrl && (
        <form onSubmit={handleLinkDrive} className="flex flex-col sm:flex-row gap-2 pt-1">
          <input
            type="text"
            value={driveLinkInput}
            onChange={(e) => setDriveLinkInput(e.target.value)}
            placeholder="O pega el link de una carpeta ya creada en Drive..."
            className="flex-1 px-3 py-2 bg-background border border-border rounded-xl text-xs outline-none text-foreground"
            disabled={driveLoading}
          />
          <button
            type="submit"
            disabled={driveLoading || !driveLinkInput.trim()}
            className="px-3 py-2 bg-muted hover:bg-muted/80 disabled:opacity-50 text-foreground rounded-xl text-xs font-bold transition-all"
          >
            Vincular Link
          </button>
        </form>
      )}

      {driveMsg && (
        <p className={`text-[11px] font-semibold ${driveMsg.isError ? "text-rose-500" : "text-emerald-500"}`}>
          {driveMsg.text}
        </p>
      )}
    </div>
  );

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
        <Loader2 className="animate-spin mb-2" size={24} />
        <p className="text-xs">Cargando documentos...</p>
      </div>
    );
  }

  if (!cotizacionId) {
    return (
      <div className="bg-card ring-1 ring-border rounded-3xl p-6 shadow-sm">
        {driveSection}
        <div className="p-6 text-center text-muted-foreground bg-muted/20 border border-dashed border-border rounded-2xl">
          <AlertCircle className="mx-auto mb-2 opacity-30" size={32} />
          <p className="text-xs font-semibold">Este proyecto no está vinculado a una cotización comercial.</p>
          <p className="text-[10px] mt-1">No se pueden generar contratos sin una propuesta de referencia.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-card ring-1 ring-border rounded-3xl p-6 shadow-sm min-h-[500px]">
      {driveSection}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2">
            <FileText size={20} className="text-mie-secondary" />
            Documentos y Contratos del Proyecto
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">Historial de contratos generados, estado de firmas digitales e información legal</p>
        </div>
        <button
          onClick={fetchContratos}
          className="px-3 py-1.5 bg-muted hover:bg-muted/80 text-foreground text-xs font-bold rounded-xl transition-all"
        >
          Actualizar
        </button>
      </div>

      <div className="space-y-4">
        {contratos.map((c) => {
          const publicLink = `${window.location.origin}/contrato/${c.id}`;
          const isFirmado = c.estado === "FIRMADO";

          return (
            <div
              key={c.id}
              className={`p-5 border rounded-2xl transition-all flex flex-col md:flex-row justify-between items-start md:items-center gap-4 relative group ${
                isFirmado 
                  ? "border-emerald-500/20 bg-emerald-50/5 dark:bg-emerald-950/5" 
                  : "border-border hover:border-mie-secondary/30"
              }`}
            >
              <div className="space-y-2 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-sm text-foreground flex items-center gap-1.5">
                    <FileText size={15} className="text-mie-secondary" />
                    {c.tipo === "NDA"
                      ? "Acuerdo de Confidencialidad (NDA)"
                      : c.tipo === "OTROSI"
                        ? "Otrosí Modificatorio"
                        : c.tipo === "CONTRATO"
                          ? "Contrato de Servicios"
                          : "Contrato + NDA"}{" "}
                    - {c.cotizacion?.codigo || "Cotización"}
                  </span>

                  <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-muted text-muted-foreground">
                    {c.entidadFirmante === "MAKE_IT_EASY" ? "Make It Easy · Daniel R." : "Vibrand · Aleida López"}
                  </span>

                  <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-sky-500/10 text-sky-500">
                    v{c.version || 1}{c.origen && c.origen !== "AUTOMATICO" ? ` · ${c.origen}` : ""}
                  </span>
                  
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase flex items-center gap-1 ${
                      isFirmado
                        ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/20"
                        : "bg-amber-50 text-amber-600 dark:bg-amber-950/20"
                    }`}
                  >
                    {isFirmado ? (
                      <>
                        <ShieldCheck size={11} /> Firmado
                      </>
                    ) : (
                      <>
                        <Clock size={11} /> Pendiente Firma
                      </>
                    )}
                  </span>
                </div>

                <p className="text-xs text-muted-foreground line-clamp-1 max-w-2xl">
                  Propuesta: {c.cotizacion?.tituloPropuesta}
                </p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-[11px] text-muted-foreground border-t border-border/40 mt-1">
                  <span>TRM: <strong className="text-foreground">{formatCurrency(c.trmAplicada, "COP")}</strong></span>
                  {c.condicionesPago && (
                    <span className="truncate max-w-xs">
                      Pago: <strong className="text-foreground" title={c.condicionesPago}>{c.condicionesPago}</strong>
                    </span>
                  )}
                  <span>Creado: <strong className="text-foreground">{c.fechaCreacion.split("T")[0]}</strong></span>
                </div>

                {isFirmado && (
                  <div className="mt-2 p-2.5 bg-emerald-500/5 border border-emerald-500/10 rounded-xl text-[10px] text-emerald-700 dark:text-emerald-400 space-y-0.5">
                    <p className="font-bold">Firmado digitalmente por el cliente:</p>
                    <p>Nombre: <span className="font-medium text-foreground">{c.nombreFirmante}</span> · Cédula/ID: <span className="font-medium text-foreground">{c.cedulaFirmante}</span></p>
                    <p>IP: <span className="font-medium text-foreground">{c.ipFirma}</span> · Fecha: <span className="font-medium text-foreground">{new Date(c.fechaFirma!).toLocaleString()}</span></p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
                <button
                  onClick={() => copyToClipboard(publicLink, c.id)}
                  className="px-3 py-2 bg-muted hover:bg-muted/80 rounded-xl text-xs font-bold flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-all"
                  title="Copiar enlace público de firma"
                >
                  {copiedId === c.id ? (
                    <>
                      <Check size={13} className="text-emerald-500" /> Copiado
                    </>
                  ) : (
                    <>
                      <Clipboard size={13} /> Copiar Link
                    </>
                  )}
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Hola, te comparto el enlace para revisar y firmar el documento desde tu celular: ${publicLink}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-2 bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-500 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all"
                >
                  <MessageCircle size={13} /> WhatsApp
                </a>
                <a
                  href={`/contrato/${c.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-2 bg-mie-secondary/10 hover:bg-mie-secondary/20 text-mie-secondary rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all"
                >
                  <ExternalLink size={13} /> {isFirmado ? "Ver" : "Previsualizar"}
                </a>
                {!isFirmado && (
                  <button
                    type="button"
                    onClick={() => openAdjustContract(c)}
                    className="px-3 py-2 bg-amber-500/15 hover:bg-amber-500/25 text-amber-500 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all"
                  >
                    <UploadCloud size={13} /> Cargar ajuste
                  </button>
                )}
              </div>

              {adjustingContractId === c.id && (
                <form onSubmit={handleSaveAdjust} className="w-full mt-3 pt-3 border-t border-border space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-foreground">
                      Cargar versión ajustada por el cliente (PDF, DOCX, TXT o editar texto)
                    </p>
                    <label className="px-3 py-1.5 bg-mie-primary text-white rounded-xl text-xs font-bold cursor-pointer">
                      {isUploadingAdjust ? "Subiendo..." : "Subir archivo"}
                      <input
                        type="file"
                        accept=".pdf,.docx,.txt"
                        onChange={handleAdjustFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                  {adjustFileName && (
                    <p className="text-[11px] text-emerald-500 font-semibold">Archivo cargado: {adjustFileName}</p>
                  )}
                  {!adjustArchivoUrl && (
                    <textarea
                      rows={5}
                      value={adjustText}
                      onChange={(e) => setAdjustText(e.target.value)}
                      className="w-full p-2.5 bg-background border border-border rounded-xl text-xs text-foreground outline-none"
                    />
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setAdjustingContractId(null)}
                      className="px-3 py-1.5 text-xs font-bold text-muted-foreground"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingAdjust}
                      className="px-4 py-1.5 bg-mie-primary text-white rounded-xl text-xs font-bold disabled:opacity-60"
                    >
                      {isSavingAdjust ? "Guardando..." : "Guardar ajuste"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          );
        })}

        {contratos.length === 0 && (
          <div className="text-center py-12 bg-muted/10 border border-dashed border-border rounded-2xl">
            <FileText size={32} className="mx-auto mb-2 text-muted-foreground opacity-30" />
            <p className="text-muted-foreground text-xs font-semibold">No se han generado contratos para este proyecto.</p>
            <p className="text-[10px] text-muted-foreground/80 mt-1 max-w-sm mx-auto">
              Puedes generar uno directamente desde la sección de Cotizaciones al aprobar la propuesta comercial del cliente.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
