"use client";

import React, { useEffect, useState } from "react";
import { Sparkles, UploadCloud, FileText, ArrowLeft, Link2 } from "lucide-react";
import { Cotizacion, CotizacionCreateData, CotizacionUpdateData, Lead } from "@/lib/types";
import { Modal } from "@/components/ui/SharedUI";
import AIBriefInput, { AiProposal } from "@/components/cotizaciones/AIBriefInput";
import ImportQuoteModal from "@/components/cotizaciones/ImportQuoteModal";
import QuotationForm from "@/components/cotizaciones/QuotationForm";

export interface CotizacionLauncherModalProps {
    isOpen: boolean;
    onClose: () => void;
    zIndex?: number;
    editingCot?: Cotizacion | null;
    empresas: string[];
    contactos: { nombre: string; empresa: string }[];
    allCotizaciones: Cotizacion[];
    leadData?: {
        empresa?: string;
        sector?: string;
        numEmpleados?: string;
        procesoAAutomatizar?: string;
        planInteres?: string;
        valorEstimado?: number;
        contactoNombre?: string;
    } | null;
    leads?: Lead[];
    linkedLeadId?: string | null;
    onLinkedLeadChange?: (leadId: string | null) => void;
    onSubmit: (data: CotizacionCreateData | CotizacionUpdateData) => Promise<void> | void;
    isInsideLeadForm?: boolean;
}

type LauncherMode = "choose" | "ai_brief" | "import" | "form";

export default function CotizacionLauncherModal({
    isOpen,
    onClose,
    zIndex,
    editingCot = null,
    empresas,
    contactos,
    allCotizaciones,
    leadData = null,
    leads,
    linkedLeadId,
    onLinkedLeadChange,
    onSubmit,
    isInsideLeadForm = false,
}: CotizacionLauncherModalProps) {
    const [mode, setMode] = useState<LauncherMode>("choose");
    const [aiPrefilledData, setAiPrefilledData] = useState<AiProposal | null>(null);

    useEffect(() => {
        if (!isOpen) return;
        setAiPrefilledData(null);
        setMode(editingCot ? "form" : "choose");
    }, [isOpen, editingCot]);

    if (!isOpen) return null;

    const selectedLead = leads && linkedLeadId
        ? leads.find((l) => l.id === linkedLeadId) || null
        : null;

    const effectiveLeadData = selectedLead
        ? {
            empresa: selectedLead.empresa,
            sector: selectedLead.sector || undefined,
            numEmpleados: selectedLead.numEmpleados || undefined,
            procesoAAutomatizar: selectedLead.procesoAAutomatizar || undefined,
            planInteres: selectedLead.planInteres || undefined,
            valorEstimado: selectedLead.valorEstimado,
            contactoNombre: selectedLead.nombreContacto,
        }
        : leadData;

    const renderLeadSelector = () => {
        if (!leads || !onLinkedLeadChange) return null;
        return (
            <div className="p-3 bg-muted/40 rounded-xl border border-border">
                <label className="text-xs font-bold uppercase text-muted-foreground flex items-center gap-1.5 mb-2">
                    <Link2 size={11} /> Vincular a Lead (opcional)
                </label>
                <select
                    value={linkedLeadId || ""}
                    onChange={(e) => onLinkedLeadChange(e.target.value || null)}
                    className="w-full px-3 py-2 bg-card rounded-xl ring-1 ring-border text-xs outline-none focus:ring-mie-primary"
                >
                    <option value="">— Sin vincular a lead —</option>
                    {leads.map((l) => (
                        <option key={l.id} value={l.id}>
                            {l.empresa} — {l.nombreContacto} {l.planInteres ? `(${l.planInteres})` : ""}
                        </option>
                    ))}
                </select>
            </div>
        );
    };

    if (mode === "import") {
        return (
            <ImportQuoteModal
                isOpen={true}
                onClose={() => setMode(editingCot ? "form" : "choose")}
                zIndex={zIndex}
                empresas={empresas}
                contactos={contactos}
                defaultEmpresa={effectiveLeadData?.empresa || ""}
                defaultContacto={effectiveLeadData?.contactoNombre || ""}
                onImportSuccess={(data) => {
                    if (leads && onLinkedLeadChange && data.empresaNombre) {
                        const matched = leads.find(
                            (l) => l.empresa.toLowerCase() === String(data.empresaNombre).toLowerCase()
                        );
                        onLinkedLeadChange(matched ? matched.id : null);
                    }
                    setAiPrefilledData({
                        ...data,
                        empresaNombre: data.empresaNombre || effectiveLeadData?.empresa || "",
                        contactoNombre: data.contactoNombre || effectiveLeadData?.contactoNombre || "",
                    });
                    setMode("form");
                }}
            />
        );
    }

    if (mode === "ai_brief") {
        return (
            <Modal
                isOpen={true}
                onClose={onClose}
                title="✨ Crear Cotización con IA"
                zIndex={zIndex}
                wide
            >
                <div className="p-1 max-h-[85vh] overflow-y-auto custom-scrollbar space-y-3">
                    <button
                        type="button"
                        onClick={() => setMode("choose")}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <ArrowLeft size={14} /> Cambiar método
                    </button>
                    {renderLeadSelector()}
                    <AIBriefInput
                        leadData={effectiveLeadData}
                        onProposalGenerated={(proposal) => {
                            setAiPrefilledData({
                                ...proposal,
                                empresaNombre: proposal.empresaNombre || effectiveLeadData?.empresa || "",
                                contactoNombre: proposal.contactoNombre || effectiveLeadData?.contactoNombre || "",
                            });
                            setMode("form");
                        }}
                        onSkip={() => {
                            setAiPrefilledData(null);
                            setMode("form");
                        }}
                    />
                </div>
            </Modal>
        );
    }

    if (mode === "form") {
        const formTitle = editingCot
            ? `Editar Cotización ${editingCot.codigo ? `${editingCot.codigo} V${editingCot.version}` : ""}`.trim()
            : "Crear Cotización";

        return (
            <Modal isOpen={true} onClose={onClose} title={formTitle} zIndex={zIndex} wide>
                <div className="p-1 max-h-[85vh] overflow-y-auto custom-scrollbar space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-muted/40 border border-border">
                        <span className="text-xs text-muted-foreground font-medium">
                            {editingCot ? "¿Quieres regenerar o reemplazar esta cotización?" : "¿Prefieres usar otro método?"}
                        </span>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setMode("ai_brief")}
                                className="px-3 py-1.5 rounded-lg bg-mie-primary/10 text-mie-primary hover:bg-mie-primary/20 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                            >
                                <Sparkles size={13} /> Crear con IA
                            </button>
                            <button
                                type="button"
                                onClick={() => setMode("import")}
                                className="px-3 py-1.5 rounded-lg bg-mie-secondary/10 text-mie-secondary hover:bg-mie-secondary/20 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                            >
                                <UploadCloud size={13} /> Cargar Cotización
                            </button>
                        </div>
                    </div>

                    <QuotationForm
                        initial={editingCot}
                        aiPrefilled={aiPrefilledData}
                        allCotizaciones={allCotizaciones}
                        empresas={empresas}
                        contactos={contactos}
                        onSubmit={onSubmit}
                        onCancel={onClose}
                        isInsideLeadForm={isInsideLeadForm}
                    />
                </div>
            </Modal>
        );
    }

    return (
        <Modal isOpen={true} onClose={onClose} title="Crear Cotización" zIndex={zIndex}>
            <div className="p-2 space-y-4">
                {renderLeadSelector()}

                <p className="text-xs text-muted-foreground">
                    Elige cómo deseas crear la cotización para este cliente:
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                        type="button"
                        onClick={() => setMode("ai_brief")}
                        className="group text-left p-4 rounded-2xl border border-mie-primary/30 bg-mie-primary/10 hover:bg-mie-primary/15 transition-all flex flex-col gap-2"
                    >
                        <div className="w-10 h-10 rounded-xl mie-gradient text-white flex items-center justify-center shadow-sm">
                            <Sparkles size={20} />
                        </div>
                        <div>
                            <h4 className="font-bold text-sm text-foreground">Crear con IA</h4>
                            <p className="text-xs text-muted-foreground mt-1">
                                Procesa notas, audios o documentos para armar el brief y generar la cotización paso a paso.
                            </p>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => setMode("import")}
                        className="group text-left p-4 rounded-2xl border border-mie-secondary/30 bg-mie-secondary/10 hover:bg-mie-secondary/15 transition-all flex flex-col gap-2"
                    >
                        <div className="w-10 h-10 rounded-xl bg-mie-secondary/20 text-mie-secondary flex items-center justify-center">
                            <UploadCloud size={20} />
                        </div>
                        <div>
                            <h4 className="font-bold text-sm text-foreground">Cargar Cotización</h4>
                            <p className="text-xs text-muted-foreground mt-1">
                                Sube un archivo PDF, Word (.docx) o TXT existente para extraer sus datos automáticamente.
                            </p>
                        </div>
                    </button>
                </div>

                <div className="pt-2 border-t border-border flex items-center justify-between">
                    <button
                        type="button"
                        onClick={() => {
                            setAiPrefilledData(null);
                            setMode("form");
                        }}
                        className="text-xs font-semibold text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 transition-colors"
                    >
                        <FileText size={14} /> Llenar formulario manualmente
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 rounded-xl text-xs font-bold text-muted-foreground hover:bg-muted transition-colors"
                    >
                        Cancelar
                    </button>
                </div>
            </div>
        </Modal>
    );
}
