"use client";

import { useState, useMemo } from "react";
import { Milestone, Tarea, useTareasStore } from "@/lib/state/tareasStore";
import { Bug, Wrench, Layers, CheckCircle2, Circle, Clock, Paperclip, Sparkles } from "lucide-react";

interface LinearPlanViewProps {
  onTaskClick: (tarea: Tarea) => void;
}

const STATUS_OPTIONS: Array<{ value: Tarea["estado"]; label: string; color: string }> = [
  { value: "BACKLOG", label: "Backlog", color: "bg-slate-500/15 text-slate-400" },
  { value: "PENDIENTE", label: "Pendiente", color: "bg-amber-500/15 text-amber-500" },
  { value: "EN_PROGRESO", label: "En Progreso", color: "bg-blue-500/15 text-blue-500" },
  { value: "REVISION", label: "Revisión", color: "bg-purple-500/15 text-purple-500" },
  { value: "QA", label: "QA", color: "bg-cyan-500/15 text-cyan-500" },
  { value: "COMPLETADO", label: "Completado", color: "bg-emerald-500/15 text-emerald-500" },
];

const PRIORITY_BADGE: Record<number, { label: string; cls: string }> = {
  4: { label: "Urgente", cls: "text-rose-500 bg-rose-500/10" },
  3: { label: "Alta", cls: "text-orange-500 bg-orange-500/10" },
  2: { label: "Media", cls: "text-amber-500 bg-amber-500/10" },
  1: { label: "Baja", cls: "text-slate-400 bg-slate-500/10" },
  0: { label: "Normal", cls: "text-muted-foreground bg-muted" },
};

function getPlanCode(etiquetas?: string | null): string | null {
  if (!etiquetas) return null;
  try {
    const parsed = JSON.parse(etiquetas);
    if (!Array.isArray(parsed)) return null;
    const tag = parsed.find((item: unknown) => typeof item === "string" && item.startsWith("Plan: "));
    return tag ? String(tag).replace("Plan: ", "") : null;
  } catch {
    return null;
  }
}

function getAttachmentCount(evidenciasJson?: string | null): number {
  if (!evidenciasJson) return 0;
  try {
    const arr = JSON.parse(evidenciasJson);
    return Array.isArray(arr) ? arr.length : 0;
  } catch {
    return 0;
  }
}

export default function LinearPlanView({ onTaskClick }: LinearPlanViewProps) {
  const { tareas, milestones, moveTarea } = useTareasStore();
  const [filter, setFilter] = useState<"all" | "bugs" | "open" | "done">("all");

  const filteredTasks = useMemo(() => {
    return tareas.filter((t) => {
      if (filter === "bugs") return t.tipo === "bug" || t.tipo === "ajuste" || t.origen === "CLIENTE";
      if (filter === "open") return t.estado !== "COMPLETADO";
      if (filter === "done") return t.estado === "COMPLETADO";
      return true;
    });
  }, [tareas, filter]);

  const groups = useMemo(() => {
    const result: Array<{ id: string; title: string; subtitle?: string | null; items: Tarea[]; isBugs?: boolean }> = [];

    const bugTasks = filteredTasks.filter(
      (t) => !t.milestoneId && (t.tipo === "bug" || t.tipo === "ajuste" || t.origen === "CLIENTE")
    );
    if (bugTasks.length > 0) {
      result.push({
        id: "__bugs__",
        title: "Bugs y Ajustes Reportados",
        subtitle: "Reportes de clientes y equipo comercial vinculados al proyecto",
        items: bugTasks,
        isBugs: true,
      });
    }

    milestones.forEach((m: Milestone) => {
      const items = filteredTasks.filter((t) => t.milestoneId === m.id);
      if (items.length > 0 || filter === "all") {
        result.push({
          id: m.id,
          title: m.nombre,
          subtitle: m.descripcion,
          items,
        });
      }
    });

    const ungrouped = filteredTasks.filter(
      (t) => !t.milestoneId && !(t.tipo === "bug" || t.tipo === "ajuste" || t.origen === "CLIENTE")
    );
    if (ungrouped.length > 0) {
      result.push({
        id: "__ungrouped__",
        title: "Tareas Generales (Sin Fase)",
        subtitle: "Tareas operativas fuera de hitos del plan",
        items: ungrouped,
      });
    }

    return result;
  }, [filteredTasks, milestones, filter]);

  const bugsCount = tareas.filter((t) => t.tipo === "bug" || t.tipo === "ajuste" || t.origen === "CLIENTE").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border/60">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${filter === "all" ? "bg-mie-primary text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}
          >
            Todas ({tareas.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("bugs")}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 ${filter === "bugs" ? "bg-rose-500 text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}
          >
            <Bug size={12} /> Bugs y Ajustes ({bugsCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter("open")}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${filter === "open" ? "bg-amber-500 text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}
          >
            Pendientes
          </button>
          <button
            type="button"
            onClick={() => setFilter("done")}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${filter === "done" ? "bg-emerald-600 text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}
          >
            Completadas
          </button>
        </div>
        <span className="text-[11px] text-muted-foreground">
          Sincronizado con <code className="font-mono text-foreground">_BLUEPRINT/PLAN_DE_TRABAJO.md</code>
        </span>
      </div>

      {groups.length === 0 ? (
        <div className="py-12 text-center bg-muted/20 border border-dashed border-border rounded-2xl">
          <Layers size={28} className="mx-auto mb-2 text-muted-foreground/40" />
          <p className="text-sm font-bold text-muted-foreground">No hay tareas para mostrar en esta vista.</p>
          <p className="text-xs text-muted-foreground mt-1">
            Sincroniza <code className="font-mono">_BLUEPRINT/PLAN_DE_TRABAJO.md</code> desde GitHub o crea una tarea nueva.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const doneCount = group.items.filter((t) => t.estado === "COMPLETADO").length;
            const pct = group.items.length > 0 ? Math.round((doneCount / group.items.length) * 100) : 0;

            return (
              <div key={group.id} className="border border-border rounded-2xl overflow-hidden bg-background/40">
                <div className="px-4 py-3 bg-muted/50 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {group.isBugs ? (
                        <Bug size={15} className="text-rose-500 shrink-0" />
                      ) : (
                        <Sparkles size={15} className="text-mie-primary shrink-0" />
                      )}
                      <h3 className="text-sm font-bold text-foreground truncate">{group.title}</h3>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-card border border-border text-muted-foreground">
                        {doneCount}/{group.items.length}
                      </span>
                    </div>
                    {group.subtitle && (
                      <p className="text-[11px] text-muted-foreground mt-0.5 truncate">{group.subtitle}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0 w-full sm:w-36">
                    <div className="flex-1 h-1.5 bg-border rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all ${pct === 100 ? "bg-emerald-500" : "bg-mie-primary"}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-bold text-muted-foreground w-8 text-right">{pct}%</span>
                  </div>
                </div>

                {group.items.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-muted-foreground italic">Sin tareas en esta fase.</p>
                ) : (
                  <div className="divide-y divide-border/50">
                    {group.items.map((t) => {
                      const code = getPlanCode(t.etiquetas);
                      const prio = PRIORITY_BADGE[t.prioridad] ?? PRIORITY_BADGE[0];
                      const attachCount = getAttachmentCount(t.evidenciasJson);
                      const statusCfg = STATUS_OPTIONS.find((s) => s.value === t.estado) ?? STATUS_OPTIONS[1];

                      return (
                        <div
                          key={t.id}
                          className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-muted/30 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => moveTarea(t.id, t.estado === "COMPLETADO" ? "PENDIENTE" : "COMPLETADO")}
                              title={t.estado === "COMPLETADO" ? "Marcar pendiente" : "Marcar completada"}
                              className="shrink-0 text-muted-foreground hover:text-emerald-500 transition-colors"
                            >
                              {t.estado === "COMPLETADO" ? (
                                <CheckCircle2 size={16} className="text-emerald-500" />
                              ) : t.estado === "EN_PROGRESO" ? (
                                <Clock size={16} className="text-blue-500" />
                              ) : (
                                <Circle size={16} />
                              )}
                            </button>

                            {code && (
                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                                {code}
                              </span>
                            )}

                            <button
                              type="button"
                              onClick={() => onTaskClick(t)}
                              className={`text-left text-xs sm:text-sm font-semibold truncate hover:text-mie-primary transition-colors ${
                                t.estado === "COMPLETADO" ? "line-through text-muted-foreground" : "text-foreground"
                              }`}
                            >
                              {t.titulo}
                            </button>

                            {(t.tipo === "bug" || t.tipo === "ajuste") && (
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 shrink-0 ${
                                  t.tipo === "bug" ? "bg-rose-500/10 text-rose-500" : "bg-amber-500/10 text-amber-500"
                                }`}
                              >
                                {t.tipo === "bug" ? <Bug size={10} /> : <Wrench size={10} />}
                                {t.tipo === "bug" ? "Bug" : "Ajuste"}
                              </span>
                            )}

                            {t.origen === "CLIENTE" && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-500 shrink-0">
                                Cliente
                              </span>
                            )}

                            {attachCount > 0 && (
                              <span className="text-[10px] text-muted-foreground flex items-center gap-0.5 shrink-0">
                                <Paperclip size={11} /> {attachCount}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0 justify-end">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${prio.cls}`}>
                              {prio.label}
                            </span>
                            {t.estimado !== null && t.estimado > 0 && (
                              <span className="text-[10px] font-bold text-muted-foreground px-1.5 py-0.5 bg-muted rounded-md">
                                {t.estimado} pts
                              </span>
                            )}
                            <select
                              value={t.estado}
                              onChange={(e) => moveTarea(t.id, e.target.value)}
                              className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border border-border outline-none cursor-pointer ${statusCfg.color}`}
                            >
                              {STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value} className="bg-card text-foreground">
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
