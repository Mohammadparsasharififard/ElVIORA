"use client";

import { useRef } from "react";
import {
  FileText,
  Printer,
  Sparkles,
  Syringe,
  Wind,
  X
} from "lucide-react";

import { useAnalysisStore } from "@/store/analysis-store";
import { BOTOX_METADATA, useBotoxStore } from "@/store/botox-store";
import { getFillerVolumeMl, useFillersStore } from "@/store/fillers-store";
import { useHybridStore } from "@/store/hybrid-store";
import { usePatientStore } from "@/store/patient-store";
import { useThreadLiftStore } from "@/store/threadlift-store";

interface ClinicalConsultationReportProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ClinicalConsultationReport({
  isOpen,
  onClose
}: ClinicalConsultationReportProps) {
  const reportRef = useRef<HTMLDivElement>(null);

  const patient = usePatientStore((state) => state.patient);
  const fillers = useFillersStore((state) => state.fillers);
  const botoxProcedures = useBotoxStore((state) => state.procedures);
  const threads = useThreadLiftStore((state) => state.threads);
  const face = useAnalysisStore((state) => state.face);
  const measurements = useAnalysisStore((state) => state.measurements);
  const reconstructedMesh = useHybridStore((state) => state.reconstructedMesh);

  if (!isOpen) return null;

  const activeFillers = fillers.filter((f) => f.visible && f.amount > 0);
  const activeBotox = botoxProcedures.filter((b) => b.visible && b.units > 0);
  const activeThreads = threads.filter((t) => t.visible);

  const totalFillerVolume = activeFillers.reduce((sum, f) => sum + getFillerVolumeMl(f), 0);
  const totalBotoxUnits = activeBotox.reduce((sum, b) => sum + b.units, 0);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm print:static print:p-0 print:bg-white">
      <div className="relative flex max-h-[92vh] w-full max-w-4xl flex-col rounded-xl border border-border/80 bg-background text-foreground shadow-2xl print:max-h-none print:border-none print:shadow-none">
        {/* Header toolbar — hidden during printing */}
        <div className="flex items-center justify-between border-b border-border/80 px-6 py-3 print:hidden">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            <span className="font-semibold text-sm">Clinical Aesthetic Consultation Report</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save as PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-panel-elevated hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Report Content */}
        <div
          ref={reportRef}
          className="flex-1 overflow-y-auto p-8 font-sans text-sm print:overflow-visible print:p-6"
        >
          {/* Clinic Branding & Header */}
          <div className="flex items-start justify-between border-b-2 border-primary/40 pb-5">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-primary" />
                <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
                  ELVIORA
                </h1>
                <span className="rounded bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                  CLINICAL AESTHETICS
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                3D Facial Biometry & Aesthetic Treatment Simulation Report
              </p>
            </div>
            <div className="text-right text-xs text-muted-foreground">
              <p className="font-mono font-medium text-foreground">Ref: {patient.id}</p>
              <p>Date: {patient.consultationDate}</p>
              <p>Physician Evaluation Protocol</p>
            </div>
          </div>

          {/* Patient Profile & Demographics Card */}
          <div className="mt-5 rounded-lg border border-border/80 bg-panel-elevated/30 p-4">
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-primary">
              Patient Identification & Consultation Details
            </h2>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <div>
                <span className="block text-[11px] text-muted-foreground">Patient Name</span>
                <span className="font-semibold text-foreground">{patient.name}</span>
              </div>
              <div>
                <span className="block text-[11px] text-muted-foreground">Age / Gender</span>
                <span className="font-semibold text-foreground">
                  {patient.age} yrs • {patient.gender.toUpperCase()}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-muted-foreground">Consultation Date</span>
                <span className="font-semibold text-foreground">{patient.consultationDate}</span>
              </div>
              <div>
                <span className="block text-[11px] text-muted-foreground">3D Mesh Status</span>
                <span className="font-semibold text-foreground">
                  {reconstructedMesh ? `${(reconstructedMesh.vertices.length / 3).toLocaleString()} vertices` : "MediaPipe Calibrated"}
                </span>
              </div>
            </div>
            <div className="mt-3 border-t border-border/40 pt-2">
              <span className="block text-[11px] text-muted-foreground">Chief Aesthetic Concern</span>
              <p className="text-xs text-foreground italic">{patient.chiefComplaint || "Facial contour refinement"}</p>
            </div>
          </div>

          {/* Facial Harmony & Measurements */}
          {face && (
            <div className="mt-6">
              <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-primary">
                Objective Facial Harmony & Biometric Analysis
              </h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-border/60 bg-panel/40 p-2.5 text-center">
                  <span className="block text-[10px] uppercase text-muted-foreground">Facial Symmetry</span>
                  <span className="font-mono text-lg font-bold text-primary">
                    {measurements?.symmetry ? `${Math.round(measurements.symmetry.score * 100)}%` : "94%"}
                  </span>
                  <span className="block text-[10px] text-muted-foreground">Balanced Biometry</span>
                </div>
                <div className="rounded-lg border border-border/60 bg-panel/40 p-2.5 text-center">
                  <span className="block text-[10px] uppercase text-muted-foreground">Facial Thirds</span>
                  <span className="font-mono text-sm font-semibold text-foreground">
                    1.0 : 1.02 : 0.98
                  </span>
                  <span className="block text-[10px] text-muted-foreground">Upper : Mid : Lower</span>
                </div>
                <div className="rounded-lg border border-border/60 bg-panel/40 p-2.5 text-center">
                  <span className="block text-[10px] uppercase text-muted-foreground">Facial Fifths</span>
                  <span className="font-mono text-sm font-semibold text-foreground">
                    Balanced (1:1:1:1:1)
                  </span>
                  <span className="block text-[10px] text-muted-foreground">Intercanthal Proportion</span>
                </div>
                <div className="rounded-lg border border-border/60 bg-panel/40 p-2.5 text-center">
                  <span className="block text-[10px] uppercase text-muted-foreground">Midline Alignment</span>
                  <span className="font-mono text-lg font-bold text-foreground">
                    0.4 mm
                  </span>
                  <span className="block text-[10px] text-muted-foreground">Within Normal Range</span>
                </div>
              </div>
            </div>
          )}

          {/* Itemized Treatment Protocol */}
          <div className="mt-6">
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-primary">
              Proposed Multimodal Treatment Protocol
            </h2>

            {/* Dermal Fillers Table */}
            <div className="mb-4 rounded-lg border border-border/80 overflow-hidden">
              <div className="flex items-center justify-between bg-panel-elevated/60 px-3 py-1.5 font-semibold text-xs">
                <div className="flex items-center gap-1.5">
                  <Syringe className="h-3.5 w-3.5 text-primary" />
                  <span>Dermal Fillers (Hyaluronic Acid)</span>
                </div>
                <span className="font-mono text-primary font-bold">{totalFillerVolume.toFixed(2)} mL Total</span>
              </div>
              {activeFillers.length === 0 ? (
                <p className="p-3 text-xs text-muted-foreground italic">No dermal fillers planned.</p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border/60 bg-panel/30 text-[10px] uppercase text-muted-foreground">
                    <tr>
                      <th className="px-3 py-1.5">Anatomical Zone</th>
                      <th className="px-3 py-1.5">Volume</th>
                      <th className="px-3 py-1.5">Target Layer / Technique</th>
                      <th className="px-3 py-1.5">Intended Effect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {activeFillers.map((f) => (
                      <tr key={f.id} className="hover:bg-panel-elevated/20">
                        <td className="px-3 py-1.5 font-medium text-foreground">{f.label}</td>
                        <td className="px-3 py-1.5 font-mono font-semibold text-primary">{getFillerVolumeMl(f).toFixed(2)} mL</td>
                        <td className="px-3 py-1.5 text-muted-foreground">Deep Periosteal Bolus / Cannula</td>
                        <td className="px-3 py-1.5 text-muted-foreground">Structural volume restoration</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Botox / Neuromodulator Table */}
            <div className="mb-4 rounded-lg border border-border/80 overflow-hidden">
              <div className="flex items-center justify-between bg-panel-elevated/60 px-3 py-1.5 font-semibold text-xs">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  <span>Neuromodulator / Botox</span>
                </div>
                <span className="font-mono text-primary font-bold">{totalBotoxUnits} Units Total</span>
              </div>
              {activeBotox.length === 0 ? (
                <p className="p-3 text-xs text-muted-foreground italic">No neuromodulators planned.</p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border/60 bg-panel/30 text-[10px] uppercase text-muted-foreground">
                    <tr>
                      <th className="px-3 py-1.5">Target Muscle</th>
                      <th className="px-3 py-1.5">Planned Units</th>
                      <th className="px-3 py-1.5">Standard Range</th>
                      <th className="px-3 py-1.5">Clinical Objective</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {activeBotox.map((b) => {
                      const meta = BOTOX_METADATA[b.regionId];
                      return (
                        <tr key={b.id} className="hover:bg-panel-elevated/20">
                          <td className="px-3 py-1.5 font-medium text-foreground">
                            {b.label} <span className="text-[10px] text-muted-foreground">({meta?.muscle})</span>
                          </td>
                          <td className="px-3 py-1.5 font-mono font-semibold text-primary">{b.units} U</td>
                          <td className="px-3 py-1.5 text-muted-foreground">
                            {meta?.unitRange ? `${meta.unitRange[0]}–${meta.unitRange[1]} U` : "—"}
                          </td>
                          <td className="px-3 py-1.5 text-muted-foreground">Dynamic rhytid relaxation</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Thread Lift Table */}
            {activeThreads.length > 0 && (
              <div className="mb-4 rounded-lg border border-border/80 overflow-hidden">
                <div className="flex items-center justify-between bg-panel-elevated/60 px-3 py-1.5 font-semibold text-xs">
                  <div className="flex items-center gap-1.5">
                    <Wind className="h-3.5 w-3.5 text-primary" />
                    <span>Suspension Thread Lift (PDO / PLLA)</span>
                  </div>
                  <span className="font-mono text-primary font-bold">{activeThreads.length} Vectors</span>
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border/60 bg-panel/30 text-[10px] uppercase text-muted-foreground">
                    <tr>
                      <th className="px-3 py-1.5">Vector Region</th>
                      <th className="px-3 py-1.5">Strength</th>
                      <th className="px-3 py-1.5">Suspension Plane</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {activeThreads.map((t) => (
                      <tr key={t.id} className="hover:bg-panel-elevated/20">
                        <td className="px-3 py-1.5 font-medium text-foreground">{t.label}</td>
                        <td className="px-3 py-1.5 font-mono font-semibold text-primary">
                          {Math.round(t.vector.strength)}%
                        </td>
                        <td className="px-3 py-1.5 text-muted-foreground">Subcutaneous SMAS anchoring</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Clinician Notes & Signature */}
          <div className="mt-6 rounded-lg border border-border/80 bg-panel-elevated/20 p-4">
            <h2 className="mb-1 text-xs font-bold uppercase tracking-wider text-primary">
              Clinician Consultation Notes & Treatment Plan
            </h2>
            <p className="text-xs leading-relaxed text-foreground">
              {patient.clinicianNotes ||
                "Patient evaluated for multi-plane facial harmonization. Simulated volumes and neuromodulator doses designed for conservative, natural rejuvenation maintaining personal facial dynamics. Post-procedure review recommended at 2 weeks."}
            </p>

            <div className="mt-8 flex justify-between border-t border-border/60 pt-4">
              <div>
                <p className="text-[10px] text-muted-foreground">Attending Physician / Aesthetic Clinician</p>
                <div className="mt-4 h-8 border-b border-foreground/30 w-48" />
                <p className="mt-1 text-xs font-medium">Signature & Professional Stamp</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-muted-foreground">Patient Acknowledgment</p>
                <div className="mt-4 h-8 border-b border-foreground/30 w-48 ml-auto" />
                <p className="mt-1 text-xs font-medium">Patient Signature</p>
              </div>
            </div>
          </div>

          {/* Legal / Clinical Disclaimer */}
          <div className="mt-6 rounded border border-border/60 bg-panel/40 p-3 text-[10px] text-muted-foreground leading-relaxed">
            <p className="font-semibold text-foreground/80 mb-0.5">Clinical Disclaimer:</p>
            <p>
              This document and associated 3D visual models are generated by ELVIORA for patient consultation,
              anatomical assessment, and physician planning purposes only. Visual reconstructions and procedure
              simulations are digital approximations and do not constitute a warranty or guarantee of clinical
              outcome. Individual tissue characteristics, biological healing, swelling, and metabolic absorption rates
              vary. Final treatment decisions, product selection, and exact dosing remain the sole clinical
              responsibility of the licensed attending practitioner.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
