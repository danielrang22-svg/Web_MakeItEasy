"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, ExternalLink, Loader2, Mail, MessageCircle, Navigation, Printer, Search, Trash2, Upload } from "lucide-react";
import RadarNav from "@/components/radar/RadarNav";
import { getSettings, LEAD_STATUSES, radarRepository, saveBusinessSnapshot } from "@/lib/radar/repository";
import { buildIntroMessage, mailtoUrl, mapsRouteUrl, printVisitSheet, whatsappUrl } from "@/lib/radar/outreach";
import { scoreClasses } from "@/lib/radar/score";
import { isDeficientQuality, qualityClasses, qualityLabel } from "@/lib/radar/siteQuality";
import { whatsappKindClasses, whatsappKindLabel } from "@/lib/radar/whatsapp";
import type { RadarLead, RadarLeadStatus } from "@/lib/radar/types";
import {
  PROSPECT_HEADERS,
  buildProspectRows,
  downloadCsv,
  downloadXlsx,
  prospectFilename,
} from "@/lib/radar/prospect";
export default function RadarLeadsPage() {
  const router = useRouter();
  const [leads, setLeads] = useState<RadarLead[]>([]);
  const [status, setStatus] = useState<string>("TODOS");
  const [webFilter, setWebFilter] = useState<string>("todas");
  const [whatsappFilter, setWhatsappFilter] = useState<string>("todos");
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"table" | "board">("table");
  const [importing, setImporting] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [seller, setSeller] = useState("");
  const [rescanning, setRescanning] = useState(false);
  const [rescanProgress, setRescanProgress] = useState<{ done: number; total: number } | null>(null);

  useEffect(() => {
    setSeller(getSettings().sellerName);
    let alive = true;
    setLoading(true);
    radarRepository
      .load()
      .then((list) => {
        if (alive) setLeads(list);
      })
      .catch((err) => {
        if (alive) setToast(err instanceof Error ? err.message : "No se pudieron cargar los leads");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const filtered = useMemo(() => {
    return leads.filter((l) => {
      if (status !== "TODOS" && l.status !== status) return false;
      if (webFilter === "mala" && !isDeficientQuality(l.business.siteQuality)) return false;
      if (webFilter === "sin_web" && l.business.websiteKind === "own") return false;
      if (webFilter === "con_email" && !l.business.email) return false;
      if (whatsappFilter === "sin_agente" && l.business.whatsappKind === "automation") return false;
      if (whatsappFilter === "manual" && l.business.whatsappKind !== "manual") return false;
      if (whatsappFilter === "automation" && l.business.whatsappKind !== "automation") return false;
      if (whatsappFilter === "bot" && l.whatsappVerified !== "bot") return false;
      if (whatsappFilter === "humano" && l.whatsappVerified !== "humano") return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          l.business.name.toLowerCase().includes(q) ||
          l.business.category.toLowerCase().includes(q) ||
          l.business.address.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [leads, status, webFilter, whatsappFilter, query]);

  async function rescanWebsites() {
    const targets = [
      ...new Set(
        filtered
          .filter((lead) => lead.business.websiteKind === "own" && lead.business.website)
          .map((lead) => lead.businessId)
      ),
    ];
    if (targets.length === 0) {
      setToast("No hay webs propias para reanalizar");
      return;
    }

    setRescanning(true);
    setRescanProgress({ done: 0, total: targets.length });
    try {
      let done = 0;
      for (let index = 0; index < targets.length; index += 10) {
        const chunk = targets.slice(index, index + 10);
        const res = await fetch("/api/radar/site-scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ businessIds: chunk }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "No se pudieron reanalizar las webs");
        done += chunk.length;
        setRescanProgress({ done, total: targets.length });
      }
      setLeads(await radarRepository.load());
      setToast("Webs reanalizadas y datos actualizados");
    } catch (err) {
      setToast(err instanceof Error ? err.message : "No se pudieron reanalizar las webs");
    } finally {
      setRescanning(false);
      setRescanProgress(null);
    }
  }

  async function setLeadStatus(id: string, next: RadarLeadStatus) {
    try {
      setLeads(await radarRepository.update(id, { status: next }));
    } catch (err) {
      setToast(err instanceof Error ? err.message : "No se pudo actualizar el estado");
    }
  }

  async function remove(id: string) {
    if (!window.confirm("¿Eliminar este lead de Mis leads?")) return;
    try {
      setLeads(await radarRepository.remove(id));
    } catch (err) {
      setToast(err instanceof Error ? err.message : "No se pudo eliminar el lead");
    }
  }

  function openFicha(lead: RadarLead, audit = false) {
    saveBusinessSnapshot(lead.business);
    router.push(`/radar/negocio?id=${encodeURIComponent(lead.businessId)}${audit ? "&audit=1" : ""}`);
  }

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectedLeads() {
    return filtered.filter((l) => selected.has(l.businessId));
  }

  function openRoute() {
    const url = mapsRouteUrl(selectedLeads().map((l) => l.business.address));
    if (url) window.open(url, "_blank", "noopener");
    else setToast("Los leads seleccionados no tienen dirección");
  }

  function visitSheet() {
    const items = selectedLeads();
    if (items.length === 0) return;
    printVisitSheet(items, seller);
  }

  async function importLead(lead: RadarLead) {
    setImporting(lead.businessId);
    try {
      const res = await fetch("/api/radar/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ business: lead.business }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error importando");
      setToast(data.duplicated ? "Ese negocio ya estaba en el CRM" : "Lead creado en el CRM");
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Error importando");
    } finally {
      setImporting(null);
    }
  }

  function exportCsv() {
    const rows = [
      [
        "Nombre",
        "Categoria",
        "Direccion",
        "Telefono",
        "Web",
        "Calidad web",
        "Nota web",
        "Email",
        "Estado email",
        "Contacto",
        "Cargo",
        "WhatsApp",
        "Proveedor WhatsApp",
        "Verificacion WhatsApp",
        "Notas WhatsApp",
        "Score",
        "Estado",
        "Notas",
        "Proxima accion",
      ],
      ...filtered.map((l) => [
        l.business.name,
        l.business.category,
        l.business.address,
        l.business.phone,
        l.business.website,
        qualityLabel(l.business.siteQuality, l.business.siteGrade),
        l.business.siteGrade == null ? "" : String(l.business.siteGrade),
        l.business.email ?? "",
        l.business.emailStatus ?? "",
        l.business.contactName ?? "",
        l.business.contactRole ?? "",
        l.business.whatsappKind ?? "",
        l.business.whatsappProvider ?? "",
        l.whatsappVerified ?? "",
        l.whatsappNotes ?? "",
        String(l.business.score),
        l.status,
        l.notes,
        l.nextActionAt ?? "",
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `radar-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function exportProspect(kind: "csv" | "xlsx") {
    if (filtered.length === 0) return;
    try {
      const rows = buildProspectRows(
        filtered.map((lead) => ({ business: lead.business, lead }))
      );
      const filename = prospectFilename("mis-leads", kind);
      if (kind === "csv") {
        downloadCsv(filename, PROSPECT_HEADERS, rows);
      } else {
        await downloadXlsx(filename, PROSPECT_HEADERS, rows);
      }
      setToast(`Lista exportada (${rows.length}) · gratis, no consume cuota`);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "No se pudo exportar la lista");
    }
  }

  return (
    <div className="px-4 md:px-6 pb-32">
      <div className="mt-4"><RadarNav /></div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold">Mis leads</h1>
        <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">{leads.length}</span>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={() => setView(view === "table" ? "board" : "table")} className="px-3 py-1.5 rounded-lg bg-muted text-xs font-semibold hover:bg-muted/70">
            {view === "table" ? "Ver tablero" : "Ver tabla"}
          </button>
          <button
            onClick={() => void rescanWebsites()}
            disabled={rescanning}
            className="px-3 py-1.5 rounded-lg bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/40 text-xs font-semibold hover:bg-cyan-500/25 disabled:opacity-50"
          >
            {rescanning && rescanProgress
              ? `Analizando ${rescanProgress.done}/${rescanProgress.total}`
              : "Reanalizar webs"}
          </button>
          <button
            onClick={() => void exportProspect("csv")}
            className="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40 text-xs font-bold hover:bg-emerald-500/25 flex items-center gap-1"
            title="Lista de prospección con las columnas de tu hoja · gratis, no consume cuota"
          >
            <Download size={13} /> Lista CSV
          </button>
          <button
            onClick={() => void exportProspect("xlsx")}
            className="px-3 py-1.5 rounded-lg bg-muted text-xs font-bold ring-1 ring-border hover:bg-muted/70 flex items-center gap-1"
            title="Excel listo para Google Sheets · gratis, no consume cuota"
          >
            <Download size={13} /> XLSX
          </button>
          <button onClick={exportCsv} className="px-3 py-1.5 rounded-lg bg-muted text-xs font-semibold hover:bg-muted/70 flex items-center gap-1" title="Volcado completo con notas y WhatsApp">
            <Download size={13} /> CSV completo
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre, nicho o zona…"
            className="w-full pl-9 pr-3 py-2 bg-muted rounded-xl text-xs ring-1 ring-border outline-none focus:ring-2 focus:ring-cyan-500"
          />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-2 bg-muted rounded-xl text-xs ring-1 ring-border outline-none">
          <option value="TODOS">Todos los estados</option>
          {LEAD_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <select value={webFilter} onChange={(e) => setWebFilter(e.target.value)} className="px-3 py-2 bg-muted rounded-xl text-xs ring-1 ring-border outline-none">
          <option value="todas">Cualquier web</option>
          <option value="mala">Web mala o mejorable</option>
          <option value="sin_web">Sin web propia</option>
          <option value="con_email">Con email</option>
        </select>
        <select value={whatsappFilter} onChange={(e) => setWhatsappFilter(e.target.value)} className="px-3 py-2 bg-muted rounded-xl text-xs ring-1 ring-border outline-none">
          <option value="todos">Cualquier WhatsApp</option>
          <option value="sin_agente">Sin agente detectado</option>
          <option value="manual">WhatsApp manual</option>
          <option value="automation">Con automatización</option>
          <option value="bot">Verificado: bot</option>
          <option value="humano">Verificado: humano</option>
        </select>
      </div>

      {loading && (
        <div className="mt-6 bg-card ring-1 ring-border rounded-2xl p-10 text-center text-sm text-muted-foreground">
          <Loader2 size={18} className="animate-spin mx-auto mb-2" />
          Cargando leads…
        </div>
      )}

      {!loading && filtered.length === 0 && (
        <div className="mt-6 bg-card ring-1 ring-border rounded-2xl p-10 text-center text-sm text-muted-foreground">
          No hay leads guardados todavía. Guarda negocios desde la búsqueda o pulsa «Ficha».
        </div>
      )}

      {filtered.length > 0 && view === "table" && (
        <div className="mt-4 bg-card ring-1 ring-border rounded-2xl overflow-hidden">
          <table className="w-full text-left">
            <thead className="bg-muted/40 text-[10px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-3 py-2.5 w-8"></th>
                <th className="px-3 py-2.5">Negocio</th>
                <th className="px-3 py-2.5">Contacto</th>
                <th className="px-3 py-2.5">Score</th>
                <th className="px-3 py-2.5">Estado</th>
                <th className="px-3 py-2.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((l) => (
                <tr key={l.businessId} className="hover:bg-muted/20">
                  <td className="px-3 py-3">
                    <input type="checkbox" checked={selected.has(l.businessId)} onChange={() => toggleSelect(l.businessId)} className="accent-cyan-500" aria-label={`Seleccionar ${l.business.name}`} />
                  </td>
                  <td className="px-3 py-3">
                    <p className="text-sm font-semibold">{l.business.name}</p>
                    <p className="text-[11px] text-muted-foreground">{l.business.category} · {l.business.address || "sin dirección"}</p>
                    {l.business.websiteKind === "own" && (
                      <span className={`inline-flex mt-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full ring-1 ${qualityClasses(l.business.siteQuality)}`}>
                        {qualityLabel(l.business.siteQuality, l.business.siteGrade)}
                      </span>
                    )}
                    {l.business.websiteKind !== "own" && (
                      <span className="inline-flex mt-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30">
                        Sin web propia
                      </span>
                    )}
                    {l.business.whatsappKind && l.business.whatsappKind !== "unknown" && (
                      <span className={`inline-flex mt-1 ml-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full ring-1 ${whatsappKindClasses(l.business.whatsappKind)}`}>
                        {whatsappKindLabel(l.business.whatsappKind)}
                      </span>
                    )}
                    {l.whatsappVerified && (
                      <span className="inline-flex mt-1 ml-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground ring-1 ring-border">
                        WA probado: {l.whatsappVerified}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-[11px] text-muted-foreground">
                    {l.business.phone ? <a href={`tel:${l.business.phone}`} className="text-cyan-400">{l.business.phone}</a> : "—"}
                    {l.business.email && (
                      <a href={`mailto:${l.business.email}`} className="block text-cyan-400 truncate max-w-[180px]">
                        {l.business.email}
                      </a>
                    )}
                    {l.business.contactName && (
                      <span className="block text-[10px]">
                        {l.business.contactName}
                        {l.business.contactRole ? ` · ${l.business.contactRole}` : ""}
                      </span>
                    )}
                    {l.business.website && (
                      <a href={l.business.website} target="_blank" rel="noopener" className="block text-cyan-400 truncate max-w-[180px]">
                        {l.business.website.replace(/^https?:\/\//, "")}
                      </a>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <span className={`text-xs font-bold px-2 py-1 rounded-lg ring-1 ${scoreClasses(l.business.score)}`}>{l.business.score}</span>
                  </td>
                  <td className="px-3 py-3">
                    <select value={l.status} onChange={(e) => void setLeadStatus(l.businessId, e.target.value as RadarLeadStatus)} className="px-2 py-1 bg-muted rounded-lg text-[11px] ring-1 ring-border outline-none">
                      {LEAD_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </select>
                  </td>
                  <td className="px-3 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button onClick={() => openFicha(l)} className="text-[11px] text-cyan-400 font-semibold">Ficha</button>
                      {l.business.website && (
                        <button onClick={() => openFicha(l, true)} className="text-[11px] text-cyan-300 font-semibold" title="Revisar su web">Web</button>
                      )}
                      {l.business.phone && (() => {
                        const wa = whatsappUrl(l.business.phone, buildIntroMessage(l.business, seller));
                        return wa ? (
                          <a href={wa} target="_blank" rel="noopener" className="text-emerald-400" title="WhatsApp">
                            <MessageCircle size={13} />
                          </a>
                        ) : null;
                      })()}
                      {l.business.email && (() => {
                        const mail = mailtoUrl(
                          l.business.email,
                          `Sobre la web de ${l.business.name}`,
                          buildIntroMessage(l.business, seller)
                        );
                        return mail ? (
                          <a href={mail} className="text-cyan-400" title="Enviar email">
                            <Mail size={13} />
                          </a>
                        ) : null;
                      })()}
                      <button onClick={() => importLead(l)} disabled={importing === l.businessId} className="text-[11px] text-muted-foreground hover:text-foreground" title="Enviar al CRM">
                        {importing === l.businessId ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                      </button>
                      <button onClick={() => void remove(l.businessId)} className="text-red-400" title="Eliminar">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length > 0 && view === "board" && (
        <div className="mt-4 flex gap-3 overflow-x-auto pb-3">
          {LEAD_STATUSES.map((s) => {
            const items = filtered.filter((l) => l.status === s.value);
            return (
              <div key={s.value} className="w-64 shrink-0 bg-card ring-1 ring-border rounded-2xl">
                <div className="px-3 py-2.5 border-b border-border flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{s.label}</p>
                  <span className="text-[10px] text-muted-foreground">{items.length}</span>
                </div>
                <div className="p-2 space-y-2 min-h-[80px]">
                  {items.map((l) => (
                    <div key={l.businessId} className="bg-muted/40 rounded-xl p-2.5">
                      <p className="text-xs font-semibold leading-tight">{l.business.name}</p>
                      <p className="text-[10px] text-muted-foreground">{l.business.category}</p>
                      {l.business.websiteKind === "own" && (
                        <span className={`inline-flex mt-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full ring-1 ${qualityClasses(l.business.siteQuality)}`}>
                          {qualityLabel(l.business.siteQuality, l.business.siteGrade)}
                        </span>
                      )}
                      {l.business.whatsappKind && l.business.whatsappKind !== "unknown" && (
                        <span className={`inline-flex mt-1 ml-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full ring-1 ${whatsappKindClasses(l.business.whatsappKind)}`}>
                          {whatsappKindLabel(l.business.whatsappKind)}
                        </span>
                      )}
                      <div className="flex items-center justify-between mt-2">
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ring-1 ${scoreClasses(l.business.score)}`}>{l.business.score}</span>
                        <div className="flex gap-2">
                          <button onClick={() => openFicha(l)} className="text-[10px] text-cyan-400">Ficha</button>
                          <a href={l.business.mapsUrl} target="_blank" rel="noopener" className="text-muted-foreground"><ExternalLink size={11} /></a>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selected.size > 0 && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 px-4 py-3 rounded-2xl bg-surface-container-high ring-1 ring-border shadow-2xl">
          <span className="text-xs font-semibold">{selected.size} seleccionado(s)</span>
          <button onClick={openRoute} className="px-2.5 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-xs font-bold hover:bg-cyan-400 flex items-center gap-1">
            <Navigation size={12} /> Ruta
          </button>
          <button onClick={visitSheet} className="px-2.5 py-1.5 rounded-lg bg-muted text-xs font-bold hover:bg-muted/70 flex items-center gap-1">
            <Printer size={12} /> Hoja de visitas
          </button>
          <button onClick={() => setSelected(new Set())} className="text-xs text-muted-foreground hover:text-foreground">Limpiar</button>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-24 md:bottom-8 right-4 md:right-8 z-50 px-4 py-3 rounded-xl text-sm shadow-xl bg-muted ring-1 ring-border">
          {toast}
        </div>
      )}
    </div>
  );
}
