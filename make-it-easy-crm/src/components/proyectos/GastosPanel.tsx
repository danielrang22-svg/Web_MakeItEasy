"use client";

import { useEffect, useState } from "react";
import { useGastosStore } from "@/lib/state/gastosStore";
import { useProyectosStore } from "@/lib/state/proyectosStore";
import { Plus, DollarSign, Trash2, ShoppingBag, Receipt } from "lucide-react";
import { formatCurrency } from "@/lib/constants";

const GASTO_CATEGORIAS = [
    { value: "SOFTWARE", label: "Software / Infraestructura" },
    { value: "COMPRA", label: "Compra / Licencia / Dominio" },
    { value: "TERCEROS", label: "Pago a Terceros / Freelancer" },
    { value: "NOMINA", label: "Nómina / Equipo" },
    { value: "SUSCRIPCION", label: "Suscripción Recurrente" },
    { value: "GENERAL", label: "General" },
];

interface GastosPanelProps {
    proyectoId?: string;
    valorProyecto?: number;
    moneda?: string;
    onChanged?: () => void;
}

export default function GastosPanel({
    proyectoId,
    valorProyecto = 0,
    moneda = "COP",
    onChanged,
}: GastosPanelProps) {
    const { gastos, fetchGastos, isLoading, addGasto, deleteGasto } = useGastosStore();
    const { proyectos, loadProyectos } = useProyectosStore();
    const [isCreating, setIsCreating] = useState(false);
    const [filterCategoria, setFilterCategoria] = useState("TODAS");
    const [filterTipo, setFilterTipo] = useState("TODOS");

    const [formData, setFormData] = useState({
        concepto: "",
        tipo: "COSTO_ASOCIADO",
        monto: "",
        categoria: "SOFTWARE",
        proveedorNombre: "",
        referencia: "",
        estado: "PAGADO",
        fecha: new Date().toISOString().split("T")[0],
        selectedProyectoId: proyectoId || "",
    });

    useEffect(() => {
        fetchGastos(proyectoId);
        if (!proyectoId) {
            loadProyectos();
        }
    }, [proyectoId, fetchGastos, loadProyectos]);

    const scopedGastos = proyectoId ? gastos.filter((g) => g.proyectoId === proyectoId) : gastos;
    const filteredGastos = scopedGastos.filter((g) => {
        const okCat = filterCategoria === "TODAS" || g.categoria === filterCategoria;
        const okTipo = filterTipo === "TODOS" || g.tipo === filterTipo;
        return okCat && okTipo;
    });

    const totalCompras = filteredGastos.filter((g) => g.tipo === "COMPRA").reduce((sum, g) => sum + g.monto, 0);
    const totalCostosAsociados = filteredGastos.filter((g) => g.tipo !== "COMPRA").reduce((sum, g) => sum + g.monto, 0);
    const totalInvertido = totalCompras + totalCostosAsociados;
    const margenNeto = valorProyecto > 0 ? valorProyecto - totalInvertido : 0;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const targetProyectoId = proyectoId || formData.selectedProyectoId || undefined;
        await addGasto({
            concepto: formData.concepto,
            tipo: formData.tipo,
            proyectoId: targetProyectoId,
            monto: Number(formData.monto),
            moneda,
            categoria: formData.categoria,
            proveedorNombre: formData.proveedorNombre.trim() || null,
            referencia: formData.referencia.trim() || null,
            estado: formData.estado,
            fecha: formData.fecha ? new Date(formData.fecha).toISOString() : undefined,
            recurrente: formData.categoria === "SUSCRIPCION",
        });
        setIsCreating(false);
        setFormData({
            concepto: "",
            tipo: "COSTO_ASOCIADO",
            monto: "",
            categoria: "SOFTWARE",
            proveedorNombre: "",
            referencia: "",
            estado: "PAGADO",
            fecha: new Date().toISOString().split("T")[0],
            selectedProyectoId: proyectoId || "",
        });
        onChanged?.();
    };

    const handleDelete = async (id: string) => {
        await deleteGasto(id);
        onChanged?.();
    };

    return (
        <div className="flex flex-col h-full">
            <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
                <div>
                    <h3 className="text-lg font-bold flex items-center gap-2">
                        <DollarSign className="text-mie-primary" size={20} />
                        {proyectoId ? "Costos Asociados y Compras del Proyecto" : "Compras y Costos Asociados"}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-1">
                        Total egresos: <span className="font-bold text-rose-500">{formatCurrency(totalInvertido, moneda)}</span>
                        {valorProyecto > 0 && (
                            <> · Margen neto estimado: <span className={`font-bold ${margenNeto >= 0 ? "text-emerald-500" : "text-rose-500"}`}>{formatCurrency(margenNeto, moneda)}</span></>
                        )}
                    </p>
                </div>
                {!isCreating && (
                    <button
                        type="button"
                        onClick={() => setIsCreating(true)}
                        className="bg-mie-primary/10 hover:bg-mie-primary/20 text-mie-primary px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors"
                    >
                        <Plus size={14} /> Registrar Costo / Compra
                    </button>
                )}
            </div>

            <div className="flex flex-wrap items-center gap-2 mb-4">
                <select
                    value={filterCategoria}
                    onChange={(e) => setFilterCategoria(e.target.value)}
                    className="px-3 py-1.5 bg-muted rounded-xl ring-1 ring-border text-xs font-semibold outline-none"
                >
                    <option value="TODAS">Todas las categorías</option>
                    {GASTO_CATEGORIAS.map((c) => (
                        <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                </select>
                <select
                    value={filterTipo}
                    onChange={(e) => setFilterTipo(e.target.value)}
                    className="px-3 py-1.5 bg-muted rounded-xl ring-1 ring-border text-xs font-semibold outline-none"
                >
                    <option value="TODOS">Todos los tipos</option>
                    <option value="COSTO_ASOCIADO">Costo Asociado</option>
                    <option value="COMPRA">Compra Directa</option>
                </select>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-5">
                <div className="p-3 rounded-xl bg-muted/40 border border-border">
                    <p className="text-[10px] uppercase font-bold text-muted-foreground">Costos Asociados</p>
                    <p className="text-sm font-black text-foreground mt-0.5">{formatCurrency(totalCostosAsociados, moneda)}</p>
                </div>
                <div className="p-3 rounded-xl bg-muted/40 border border-border">
                    <p className="text-[10px] uppercase font-bold text-muted-foreground">Compras Directas</p>
                    <p className="text-sm font-black text-foreground mt-0.5">{formatCurrency(totalCompras, moneda)}</p>
                </div>
                {valorProyecto > 0 && (
                    <div className="col-span-2 sm:col-span-1 p-3 rounded-xl bg-muted/40 border border-border">
                        <p className="text-[10px] uppercase font-bold text-muted-foreground">Margen Neto</p>
                        <p className={`text-sm font-black mt-0.5 ${margenNeto >= 0 ? "text-emerald-500" : "text-rose-500"}`}>
                            {formatCurrency(margenNeto, moneda)}
                        </p>
                    </div>
                )}
            </div>

            {isCreating && (
                <form onSubmit={handleSubmit} className="mb-6 p-4 bg-muted/50 rounded-2xl ring-1 ring-border space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="text-xs font-bold text-muted-foreground mb-1 block">Tipo de registro</label>
                            <select
                                value={formData.tipo}
                                onChange={(e) => setFormData({ ...formData, tipo: e.target.value })}
                                className="w-full p-2 bg-card rounded-xl ring-1 ring-border text-sm"
                            >
                                <option value="COSTO_ASOCIADO">Costo Asociado (Dev, Infra, Terceros)</option>
                                <option value="COMPRA">Compra (Licencia, Dominio, API, Equipo)</option>
                            </select>
                        </div>
                        <div>
                            <label className="text-xs font-bold text-muted-foreground mb-1 block">Categoría</label>
                            <select
                                value={formData.categoria}
                                onChange={(e) => setFormData({ ...formData, categoria: e.target.value })}
                                className="w-full p-2 bg-card rounded-xl ring-1 ring-border text-sm"
                            >
                                {GASTO_CATEGORIAS.map((c) => (
                                    <option key={c.value} value={c.value}>{c.label}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {!proyectoId && (
                        <div>
                            <label className="text-xs font-bold text-muted-foreground mb-1 block">Proyecto (opcional)</label>
                            <select
                                value={formData.selectedProyectoId}
                                onChange={(e) => setFormData({ ...formData, selectedProyectoId: e.target.value })}
                                className="w-full p-2 bg-card rounded-xl ring-1 ring-border text-sm"
                            >
                                <option value="">Sin proyecto (Gasto general)</option>
                                {proyectos.map((p) => (
                                    <option key={p.id} value={p.id}>{p.titulo}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div>
                        <label className="text-xs font-bold text-muted-foreground mb-1 block">Concepto *</label>
                        <input
                            required
                            type="text"
                            placeholder="Ej: Compra dominio .com, Licencia plugin, Horas dev externo"
                            value={formData.concepto}
                            onChange={(e) => setFormData({ ...formData, concepto: e.target.value })}
                            className="w-full p-2 bg-card rounded-xl ring-1 ring-border text-sm"
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <label className="text-xs font-bold text-muted-foreground mb-1 block">Monto ({moneda}) *</label>
                            <input
                                required
                                type="number"
                                value={formData.monto}
                                onChange={(e) => setFormData({ ...formData, monto: e.target.value })}
                                className="w-full p-2 bg-card rounded-xl ring-1 ring-border text-sm"
                            />
                        </div>
                        <div>
                            <label className="text-xs font-bold text-muted-foreground mb-1 block">Proveedor / Comercio</label>
                            <input
                                type="text"
                                placeholder="Ej: Namecheap, Hostinger, OpenAI"
                                value={formData.proveedorNombre}
                                onChange={(e) => setFormData({ ...formData, proveedorNombre: e.target.value })}
                                className="w-full p-2 bg-card rounded-xl ring-1 ring-border text-sm"
                            />
                        </div>
                        <div>
                            <label className="text-xs font-bold text-muted-foreground mb-1 block">Fecha</label>
                            <input
                                type="date"
                                value={formData.fecha}
                                onChange={(e) => setFormData({ ...formData, fecha: e.target.value })}
                                className="w-full p-2 bg-card rounded-xl ring-1 ring-border text-sm"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="text-xs font-bold text-muted-foreground mb-1 block"># Factura / Referencia</label>
                            <input
                                type="text"
                                placeholder="Ej: FAC-1024"
                                value={formData.referencia}
                                onChange={(e) => setFormData({ ...formData, referencia: e.target.value })}
                                className="w-full p-2 bg-card rounded-xl ring-1 ring-border text-sm"
                            />
                        </div>
                        <div>
                            <label className="text-xs font-bold text-muted-foreground mb-1 block">Estado</label>
                            <select
                                value={formData.estado}
                                onChange={(e) => setFormData({ ...formData, estado: e.target.value })}
                                className="w-full p-2 bg-card rounded-xl ring-1 ring-border text-sm"
                            >
                                <option value="PAGADO">Pagado</option>
                                <option value="PENDIENTE">Pendiente por pagar</option>
                            </select>
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button type="button" onClick={() => setIsCreating(false)} className="px-3 py-1.5 text-xs font-bold text-muted-foreground hover:text-foreground">Cancelar</button>
                        <button type="submit" className="px-4 py-1.5 text-xs font-bold bg-mie-primary text-white rounded-xl">Guardar registro</button>
                    </div>
                </form>
            )}

            {isLoading ? (
                <div className="flex-1 flex justify-center items-center text-sm text-muted-foreground">Cargando costos...</div>
            ) : filteredGastos.length === 0 ? (
                <div className="flex-1 flex flex-col justify-center items-center text-center p-8 bg-muted/30 rounded-2xl border border-dashed border-border">
                    <DollarSign size={32} className="text-muted-foreground/30 mb-3" />
                    <p className="text-sm font-bold text-muted-foreground">Sin costos ni compras registrados</p>
                    <p className="text-xs text-muted-foreground mt-1">Registra las compras o costos asociados con su categoría.</p>
                </div>
            ) : (
                <div className="space-y-3 overflow-y-auto pr-2">
                    {filteredGastos.map((g) => (
                        <div key={g.id} className="flex justify-between items-center p-4 bg-card rounded-2xl ring-1 ring-border gap-3">
                            <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                    {g.tipo === "COMPRA" ? (
                                        <ShoppingBag size={14} className="text-amber-500 shrink-0" />
                                    ) : (
                                        <Receipt size={14} className="text-mie-primary shrink-0" />
                                    )}
                                    <h4 className="text-sm font-bold truncate">{g.concepto}</h4>
                                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${g.tipo === "COMPRA" ? "bg-amber-500/15 text-amber-500" : "bg-mie-primary/15 text-mie-primary"}`}>
                                        {g.tipo === "COMPRA" ? "Compra" : "Costo Asociado"}
                                    </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-2 mt-1">
                                    <span className="text-[10px] bg-muted px-2 py-0.5 rounded-full font-bold text-muted-foreground">{g.categoria}</span>
                                    {!proyectoId && g.proyecto?.titulo && (
                                        <span className="text-[10px] bg-mie-primary/10 text-mie-primary px-2 py-0.5 rounded-full font-semibold">
                                            {g.proyecto.titulo}
                                        </span>
                                    )}
                                    {(g.proveedorNombre || g.proveedor?.nombre) && (
                                        <span className="text-[10px] text-muted-foreground font-semibold">
                                            Prov: {g.proveedorNombre || g.proveedor?.nombre}
                                        </span>
                                    )}
                                    {g.referencia && (
                                        <span className="text-[10px] text-muted-foreground font-mono">Ref: {g.referencia}</span>
                                    )}
                                    <span className="text-[10px] text-muted-foreground">{new Date(g.fecha).toLocaleDateString()}</span>
                                </div>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                                <span className="font-black text-rose-500 text-sm">-{formatCurrency(g.monto, g.moneda || moneda)}</span>
                                <button type="button" onClick={() => handleDelete(g.id)} className="text-muted-foreground hover:text-red-500 transition-colors p-1">
                                    <Trash2 size={14} />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
