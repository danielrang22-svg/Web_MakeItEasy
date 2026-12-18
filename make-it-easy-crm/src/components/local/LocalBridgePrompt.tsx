"use client";

import { useEffect, useState } from "react";
import { FolderOpen, CheckCircle2, RefreshCw, X } from "lucide-react";
import { getLocalBridgeStatus } from "@/lib/local/localBridgeClient";

const DISMISSED_KEY = "mie_bridge_prompt_dismissed_v1";

export default function LocalBridgePrompt() {
  const [open, setOpen] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!/Windows/i.test(navigator.userAgent)) return;

    const handleManualOpen = () => {
      setErrorMsg(null);
      setOpen(true);
    };
    window.addEventListener("mie-open-bridge-prompt", handleManualOpen);

    let cancelled = false;
    void getLocalBridgeStatus().then((status) => {
      if (cancelled) return;
      if (status.connected) {
        try {
          localStorage.removeItem(DISMISSED_KEY);
        } catch {
          // ignore storage errors
        }
        return;
      }
      try {
        if (localStorage.getItem(DISMISSED_KEY) === "1") return;
      } catch {
        // ignore storage errors
      }
      setOpen(true);
    });

    return () => {
      cancelled = true;
      window.removeEventListener("mie-open-bridge-prompt", handleManualOpen);
    };
  }, []);

  if (!open) return null;

  const handleAccept = () => {
    setErrorMsg(null);
    setDownloaded(true);
    const link = document.createElement("a");
    link.href = "/api/local-bridge/installer";
    link.download = "conectar-pc-makeiteasy.bat";
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleDismiss = () => {
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // ignore storage errors
    }
    setOpen(false);
  };

  const handleVerifyConnection = async () => {
    setChecking(true);
    setErrorMsg(null);
    const status = await getLocalBridgeStatus(2000);
    setChecking(false);
    if (status.connected) {
      try {
        localStorage.removeItem(DISMISSED_KEY);
      } catch {
        // ignore storage errors
      }
      setOpen(false);
      window.location.reload();
    } else {
      setErrorMsg("Aún no detectamos el conector activo. Ejecuta el archivo conectar-pc-makeiteasy.bat descargado y vuelve a verificar.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
              <FolderOpen size={20} />
            </div>
            <div>
              <h3 className="font-bold text-base text-foreground">
                Conectar este computador
              </h3>
              <p className="text-xs text-muted-foreground">
                Solo se hace una vez para todos tus proyectos
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
            aria-label="Cerrar"
          >
            <X size={16} />
          </button>
        </div>

        <p className="text-sm text-muted-foreground leading-relaxed">
          Detectamos que es la primera vez que abres el CRM en este equipo. ¿Quieres conectarlo para leer{" "}
          <code className="text-xs bg-muted px-1.5 py-0.5 rounded text-foreground">_BLUEPRINT/PLAN_DE_TRABAJO.md</code>{" "}
          automáticamente cada 5 minutos y usar <strong>Examinar carpeta</strong>?
        </p>

        {downloaded && (
          <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-xl p-3 text-xs text-emerald-400 space-y-1">
            <p className="font-bold">Paso final (solo 1 clic):</p>
            <p>Abre el archivo <strong>conectar-pc-makeiteasy.bat</strong> que se descargó en tu PC y luego pulsa <strong>Ya lo ejecuté</strong>.</p>
          </div>
        )}

        {errorMsg && (
          <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-xl p-2.5">
            {errorMsg}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={handleDismiss}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-muted-foreground hover:bg-muted transition-colors"
          >
            Ahora no
          </button>
          {downloaded ? (
            <button
              type="button"
              onClick={() => void handleVerifyConnection()}
              disabled={checking}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500 text-white hover:bg-emerald-600 flex items-center gap-1.5 transition-colors"
            >
              {checking ? <RefreshCw size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              {checking ? "Verificando..." : "Ya lo ejecuté"}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleAccept}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-mie-primary text-white hover:bg-mie-primary/90 transition-colors"
            >
              Aceptar y conectar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
