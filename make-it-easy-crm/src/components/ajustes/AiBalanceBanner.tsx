"use client";

import { useEffect, useState, useCallback } from "react";
import { Wallet, RefreshCw } from "lucide-react";

interface BalanceInfo {
  currency: string;
  total_balance: string;
  granted_balance?: string;
  topped_up_balance?: string;
}

interface BalanceResponse {
  configured?: boolean;
  proveedor?: string;
  modelo?: string;
  supported?: boolean;
  isAvailable?: boolean;
  balanceInfos?: BalanceInfo[];
  message?: string;
  error?: string;
}

export default function AiBalanceBanner() {
  const [data, setData] = useState<BalanceResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadBalance = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/ai-balance");
      if (res.ok) {
        setData(await res.json());
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBalance();
  }, [loadBalance]);

  if (!loading && (!data || !data.configured)) return null;

  return (
    <div className="mx-5 mb-3 p-3.5 rounded-xl bg-muted/40 border border-border flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
          <Wallet size={16} />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-foreground flex items-center gap-2">
            Saldo y Uso de API ({data?.proveedor?.toUpperCase() || "..."})
            {data?.modelo && (
              <span className="text-[10px] font-mono text-muted-foreground">{data.modelo}</span>
            )}
          </p>
          {loading ? (
            <p className="text-[11px] text-muted-foreground">Consultando saldo...</p>
          ) : data?.error ? (
            <p className="text-[11px] text-rose-500">{data.error}</p>
          ) : data?.supported && data.balanceInfos && data.balanceInfos.length > 0 ? (
            <div className="flex flex-wrap items-center gap-3 mt-0.5">
              {data.balanceInfos.map((b, idx) => (
                <span key={idx} className="text-xs font-black text-emerald-500">
                  Disponible: {b.total_balance} {b.currency}
                  {b.topped_up_balance && (
                    <span className="text-[10px] font-normal text-muted-foreground ml-1.5">
                      (Recargado: {b.topped_up_balance} · Bono: {b.granted_balance || "0"})
                    </span>
                  )}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground">{data?.message || "Saldo no disponible vía API."}</p>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={() => void loadBalance()}
        disabled={loading}
        className="px-2.5 py-1.5 rounded-lg bg-card border border-border text-[11px] font-bold text-foreground hover:bg-muted flex items-center gap-1.5 shrink-0"
      >
        <RefreshCw size={12} className={loading ? "animate-spin" : ""} /> Refrescar saldo
      </button>
    </div>
  );
}
