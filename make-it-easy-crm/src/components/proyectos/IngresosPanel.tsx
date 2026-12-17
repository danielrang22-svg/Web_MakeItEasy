"use client";

import { useState, useEffect, useCallback } from "react";
import { formatCurrency } from "@/lib/constants";
import { Plus, CheckCircle, Clock } from "lucide-react";
import { Modal, Toast } from "@/components/ui/SharedUI";
import { useProyectosStore } from "@/lib/state/proyectosStore";

const INGRESO_CATEGORIAS = [
    { value: "PROYECTO", label: "Proyecto / Desarrollo" },
    { value: "MENSUALIDAD", label: "Mensualidad / Soporte" },
    { value: "CONSULTORIA", label: "Consultoría / Auditoría" },
    { value: "LICENCIA", label: "Licencia / Suscripción" },
    { value: "OTRO", label: "Otro ingreso" },
];

function extractIngresoCategoria(notas?: string | null, hasProyecto?: boolean): string {
    const match = (notas || "").match(/^\[CAT:([A-Z_]+)\]/);
    if (match) return match[1];
    return hasProyecto ? "PROYECTO" : "OTRO";
}

function buildIngresoNotas(categoria: string, notas?: string): string {
    const clean = (notas || "").replace(/^\[CAT:[A-Z_]+\]\s*/, "").trim();
    return clean ? `[CAT:${categoria}] ${clean}` : `[CAT:${categoria}]`;
}

interface Ingreso {
    id: string;
    concepto: string;
    monto: number;
    moneda: string;
    trm: number;
    fecha: string;
    metodoPago: string;
    estado: string;
    notas?: string | null;
    proyectoId?: string | null;
    proyecto?: { id: string; titulo: string; clienteNombre: string } | null;
}

export default function IngresosPanel({
    proyectoId,
    monedaBase = "COP",
    onChanged,
}: {
    proyectoId?: string;
    monedaBase?: string;
    onChanged?: () => void;
}) {
    const [ingresos, setIngresos] = useState<Ingreso[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [filterCategoria, setFilterCategoria] = useState("TODAS");
    const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
    const { proyectos, loadProyectos } = useProyectosStore();

    const [form, setForm] = useState({
        concepto: "",
        categoria: proyectoId ? "PROYECTO" : "MENSUALIDAD",
        monto: 0,
        moneda: monedaBase,
        trm: 1.0,
        metodoPago: "Transferencia",
        estado: "COMPLETADO",
        selectedProyectoId: proyectoId || "",
    });

    const loadIngresos = useCallback(async () => {
        try {
            const url = proyectoId
                ? `/api/finanzas/ingresos?proyectoId=${proyectoId}`
                : "/api/finanzas/ingresos";
            const res = await fetch(url);
            if (res.ok) {
                const data = await res.json();
                setIngresos(Array.isArray(data) ? data : []);
            }
        } catch (e) {
            console.error(e);
        } finally {
            setIsLoading(false);
        }
    }, [proyectoId]);

    useEffect(() => {
        loadIngresos();
        if (!proyectoId) {
            loadProyectos();
        }
    }, [loadIngresos, proyectoId, loadProyectos]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const targetProyectoId = proyectoId || form.selectedProyectoId || null;
            const res = await fetch("/api/finanzas/ingresos", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    concepto: form.concepto,
                    monto: form.monto,
                    moneda: form.moneda,
                    trm: form.trm,
                    metodoPago: form.metodoPago,
                    estado: form.estado,
                    notas: buildIngresoNotas(form.categoria),
                    proyectoId: targetProyectoId,
                }),
            });
            if (res.ok) {
                setToast({ message: "Ingreso registrado", type: "success" });
                setShowModal(false);
                await loadIngresos();
                onChanged?.();
                setForm({
                    ...form,
                    concepto: "",
                    monto: 0,
                });
            } else {
                setToast({ message: "Error al guardar", type: "error" });
            }
        } catch {
            setToast({ message: "Error de red", type: "error" });
        }
    };

    if (isLoading) return <div className="p-4 text-center text-muted-foreground text-sm">Cargando ingresos...</div>;

    const filteredIngresos = ingresos.filter((i) => {
        if (filterCategoria === "TODAS") return true;
        return extractIngresoCategoria(i.notas, Boolean(i.proyectoId)) === filterCategoria;
    });

    const totalIngresos = filteredIngresos
        .filter((i) => i.estado === "COMPLETADO")
        .reduce((sum, i) => sum + i.monto, 0);

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                    <h3 className="font-bold text-lg text-foreground">Abonos e Ingresos</h3>
                    <p className="text-xs text-muted-foreground">
                        {proyectoId ? "Pagos registrados para este proyecto" : "Ingresos y abonos consolidados"}
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => setShowModal(true)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors"
                >
                    <Plus size={14} /> Registrar Abono
                </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
                <select
                    value={filterCategoria}
                    onChange={(e) => setFilterCategoria(e.target.value)}
                    className="px-3 py-1.5 bg-muted rounded-xl ring-1 ring-border text-xs font-semibold outline-none"
                >
                    <option value="TODAS">Todas las categorías</option>
                    {INGRESO_CATEGORIAS.map((c) => (
                        <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                </select>
            </div>

            <div className="bg-emerald-50 dark:bg-emerald-900/10 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-4 flex justify-between items-center">
                <span className="text-sm font-bold text-emerald-800 dark:text-emerald-400">Total Recaudado</span>
                <span className="text-xl font-black text-emerald-600 dark:text-emerald-500">
                    {formatCurrency(totalIngresos, form.moneda)}
                </span>
            </div>

            <div className="space-y-2 mt-4">
                {filteredIngresos.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground text-sm border border-dashed border-border rounded-xl">
                        No hay ingresos registrados
                    </div>
                ) : (
                    filteredIngresos.map((ingreso) => {
                        const cat = extractIngresoCategoria(ingreso.notas, Boolean(ingreso.proyectoId));
                        return (
                            <div key={ingreso.id} className="flex justify-between items-center p-3 border border-border rounded-xl bg-card hover:border-emerald-500/50 transition-colors gap-3">
                                <div className="min-w-0">
                                    <p className="text-sm font-bold text-foreground truncate">{ingreso.concepto}</p>
                                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground mt-1">
                                        <span className="bg-muted px-2 py-0.5 rounded-full font-bold text-muted-foreground">{cat}</span>
                                        {!proyectoId && ingreso.proyecto?.titulo && (
                                            <span className="bg-emerald-500/10 text-emerald-500 px-2 py-0.5 rounded-full font-semibold">
                                                {ingreso.proyecto.titulo}
                                            </span>
                                        )}
                                        <span className="flex items-center gap-1">
                                            {ingreso.estado === "COMPLETADO" ? <CheckCircle size={10} className="text-emerald-500" /> : <Clock size={10} className="text-amber-500" />}
                                            {ingreso.estado}
                                        </span>
                                        <span>•</span>
                                        <span>{new Date(ingreso.fecha).toLocaleDateString()}</span>
                                        {ingreso.metodoPago && (
                                            <>
                                                <span>•</span>
                                                <span>{ingreso.metodoPago}</span>
                                            </>
                                        )}
                                        {ingreso.moneda !== "COP" && (
                                            <>
                                                <span>•</span>
                                                <span>TRM: {ingreso.trm}</span>
                                            </>
                                        )}
                                    </div>
                                </div>
                                <div className="text-right shrink-0">
                                    <p className="text-sm font-black text-emerald-600">{formatCurrency(ingreso.monto, ingreso.moneda)}</p>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Registrar Abono/Ingreso">
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-xs font-bold text-muted-foreground mb-1">Concepto</label>
                        <input required type="text" className="w-full p-2 bg-muted rounded-lg border border-border text-sm" value={form.concepto} onChange={(e) => setForm({ ...form, concepto: e.target.value })} placeholder="Ej. Anticipo 50%" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-muted-foreground mb-1">Categoría</label>
                            <select className="w-full p-2 bg-muted rounded-lg border border-border text-sm" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}>
                                {INGRESO_CATEGORIAS.map((c) => (
                                    <option key={c.value} value={c.value}>{c.label}</option>
                                ))}
                            </select>
                        </div>
                        {!proyectoId && (
                            <div>
                                <label className="block text-xs font-bold text-muted-foreground mb-1">Proyecto (opcional)</label>
                                <select className="w-full p-2 bg-muted rounded-lg border border-border text-sm" value={form.selectedProyectoId} onChange={(e) => setForm({ ...form, selectedProyectoId: e.target.value })}>
                                    <option value="">Sin proyecto</option>
                                    {proyectos.map((p) => (
                                        <option key={p.id} value={p.id}>{p.titulo}</option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-muted-foreground mb-1">Monto</label>
                            <input required type="number" step="0.01" className="w-full p-2 bg-muted rounded-lg border border-border text-sm" value={form.monto || ""} onChange={(e) => setForm({ ...form, monto: parseFloat(e.target.value) })} />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-muted-foreground mb-1">Moneda</label>
                            <select className="w-full p-2 bg-muted rounded-lg border border-border text-sm" value={form.moneda} onChange={(e) => setForm({ ...form, moneda: e.target.value })}>
                                <option value="COP">COP</option>
                                <option value="USD">USD</option>
                                <option value="EUR">EUR</option>
                            </select>
                        </div>
                    </div>
                    {form.moneda !== "COP" && (
                        <div>
                            <label className="block text-xs font-bold text-muted-foreground mb-1">TRM (Tasa a COP)</label>
                            <input required type="number" step="0.01" className="w-full p-2 bg-muted rounded-lg border border-border text-sm" value={form.trm} onChange={(e) => setForm({ ...form, trm: parseFloat(e.target.value) })} />
                        </div>
                    )}
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-muted-foreground mb-1">Método de Pago</label>
                            <input type="text" className="w-full p-2 bg-muted rounded-lg border border-border text-sm" value={form.metodoPago} onChange={(e) => setForm({ ...form, metodoPago: e.target.value })} placeholder="Transferencia, Stripe, etc." />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-muted-foreground mb-1">Estado</label>
                            <select className="w-full p-2 bg-muted rounded-lg border border-border text-sm" value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value })}>
                                <option value="COMPLETADO">COMPLETADO</option>
                                <option value="PENDIENTE">PENDIENTE</option>
                            </select>
                        </div>
                    </div>
                    <button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 rounded-lg mt-4 transition-colors">
                        Guardar Ingreso
                    </button>
                </form>
            </Modal>

            {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
        </div>
    );
}
