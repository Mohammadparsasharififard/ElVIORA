"use client";

import { useState } from "react";
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronRight,
  Plus,
  Sparkles,
  Syringe,
  Trash2,
  User,
  Wind
} from "lucide-react";

import { cn } from "@/lib/cn";
import { useBotoxStore } from "@/store/botox-store";
import { useFillersStore } from "@/store/fillers-store";
import { useHybridStore } from "@/store/hybrid-store";
import { usePatientStore } from "@/store/patient-store";
import { useThreadLiftStore } from "@/store/threadlift-store";

interface AnatomicalZone {
  id: string;
  name: string;
  category: "upper" | "midface" | "perioral" | "lower";
  fillerRegionId?: import("@/features/procedures/fillers/types").FillerRegionId;
  botoxRegionId?: import("@/store/botox-store").BotoxRegionId;
  threadRegionId?: import("@/store/threadlift-store").ThreadLiftRegionId;
}

const ANATOMICAL_ZONES: AnatomicalZone[] = [
  // Upper Face
  { id: "forehead", name: "Forehead (Frontalis)", category: "upper", botoxRegionId: "forehead" },
  { id: "glabella", name: "Glabella & Brow (Corrugator)", category: "upper", botoxRegionId: "glabella" },
  { id: "temples", name: "Temporal Fossa", category: "upper", fillerRegionId: "temple", threadRegionId: "temporal" },

  // Midface
  { id: "cheeks", name: "Cheek Volume (Zygomatic)", category: "midface", fillerRegionId: "cheek", threadRegionId: "cheeks" },
  { id: "malar", name: "Malar Apex (Cheekbone)", category: "midface", fillerRegionId: "malar" },
  { id: "nasolabial", name: "Nasolabial Folds", category: "midface", fillerRegionId: "nasolabial", threadRegionId: "nasolabial" },
  { id: "nose", name: "Nasal Dorsum & Tip", category: "midface", fillerRegionId: "nose", botoxRegionId: "bunny-lines" },

  // Perioral
  { id: "lips", name: "Lips & Vermilion Border", category: "perioral", fillerRegionId: "lip" },
  { id: "marionette", name: "Marionette Lines & DAO", category: "perioral", fillerRegionId: "marionette", botoxRegionId: "dao", threadRegionId: "marionette" },

  // Lower Face
  { id: "chin", name: "Chin (Mentalis)", category: "lower", fillerRegionId: "chin", botoxRegionId: "mentalis" },
  { id: "jawline", name: "Jawline & Mandibular Angle", category: "lower", fillerRegionId: "jaw", botoxRegionId: "masseter", threadRegionId: "jawline" },
  { id: "pre-jowl", name: "Pre-Jowl Sulcus", category: "lower", fillerRegionId: "pre-jowl" }
];

export function PatientAnatomyPanel() {
  const patient = usePatientStore((state) => state.patient);
  const setPatient = usePatientStore((state) => state.setPatient);
  const plans = usePatientStore((state) => state.plans);
  const activePlanId = usePatientStore((state) => state.activePlanId);
  const saveCurrentPlan = usePatientStore((state) => state.saveCurrentPlan);
  const loadPlan = usePatientStore((state) => state.loadPlan);
  const deletePlan = usePatientStore((state) => state.deletePlan);

  const selected3DRegion = useHybridStore((state) => state.selected3DRegion);
  const setSelected3DRegion = useHybridStore((state) => state.setSelected3DRegion);

  const fillers = useFillersStore((state) => state.fillers);
  const addFiller = useFillersStore((state) => state.addFiller);
  const botoxProcedures = useBotoxStore((state) => state.procedures);
  const addBotox = useBotoxStore((state) => state.addBotox);
  const threads = useThreadLiftStore((state) => state.threads);
  const addThread = useThreadLiftStore((state) => state.addThread);

  const [expandedCategory, setExpandedCategory] = useState<Record<string, boolean>>({
    upper: true,
    midface: true,
    perioral: true,
    lower: true
  });

  const [newPlanName, setNewPlanName] = useState("");
  const [showSaveModal, setShowSaveModal] = useState(false);

  const toggleCategory = (cat: string) => {
    setExpandedCategory((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const handleSavePlan = () => {
    if (!newPlanName.trim()) return;
    saveCurrentPlan(newPlanName.trim());
    setNewPlanName("");
    setShowSaveModal(false);
  };

  const getZoneSummary = (zone: AnatomicalZone) => {
    const activeFillers = zone.fillerRegionId
      ? fillers.filter((f) => f.regionId === zone.fillerRegionId && f.visible && f.amount > 0)
      : [];
    const activeBotox = zone.botoxRegionId
      ? botoxProcedures.filter((b) => b.regionId === zone.botoxRegionId && b.visible && b.units > 0)
      : [];
    const activeThreads = zone.threadRegionId
      ? threads.filter((t) => t.regionId === zone.threadRegionId && t.visible)
      : [];

    return {
      fillers: activeFillers,
      botox: activeBotox,
      threads: activeThreads,
      hasTreatment: activeFillers.length > 0 || activeBotox.length > 0 || activeThreads.length > 0
    };
  };

  return (
    <div className="flex flex-col gap-3 overflow-y-auto p-3 text-xs">
      {/* Patient Profile Card */}
      <div className="rounded-lg border border-border/80 bg-panel-elevated/40 p-2.5">
        <div className="mb-2 flex items-center justify-between border-b border-border/50 pb-1.5">
          <div className="flex items-center gap-1.5">
            <User className="h-3.5 w-3.5 text-primary" />
            <span className="font-semibold text-foreground">Patient Profile</span>
          </div>
          <span className="font-mono text-[10px] text-muted-foreground">{patient.id}</span>
        </div>

        <div className="space-y-1.5">
          <div>
            <label className="text-[10px] uppercase tracking-wider text-muted-foreground">Name</label>
            <input
              type="text"
              value={patient.name}
              onChange={(e) => setPatient({ name: e.target.value })}
              className="mt-0.5 w-full rounded border border-border/60 bg-background px-2 py-1 text-xs text-foreground focus:border-primary focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] uppercase tracking-wider text-muted-foreground">Age</label>
              <input
                type="number"
                value={patient.age}
                onChange={(e) => setPatient({ age: Number(e.target.value) })}
                className="mt-0.5 w-full rounded border border-border/60 bg-background px-2 py-1 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase tracking-wider text-muted-foreground">Gender</label>
              <select
                value={patient.gender}
                onChange={(e) => setPatient({ gender: e.target.value as "female" | "male" | "other" })}
                className="mt-0.5 w-full rounded border border-border/60 bg-background px-2 py-1 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-[10px] uppercase tracking-wider text-muted-foreground">Chief Complaint</label>
            <input
              type="text"
              value={patient.chiefComplaint}
              onChange={(e) => setPatient({ chiefComplaint: e.target.value })}
              className="mt-0.5 w-full rounded border border-border/60 bg-background px-2 py-1 text-xs text-foreground focus:border-primary focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Treatment Plan Version Switcher */}
      <div className="rounded-lg border border-border/80 bg-panel-elevated/40 p-2.5">
        <div className="mb-2 flex items-center justify-between border-b border-border/50 pb-1.5">
          <div className="flex items-center gap-1.5">
            <BookmarkPlus className="h-3.5 w-3.5 text-primary" />
            <span className="font-semibold text-foreground">Treatment Plans</span>
          </div>
          <button
            type="button"
            onClick={() => setShowSaveModal(true)}
            className="flex items-center gap-1 rounded bg-primary/20 px-1.5 py-0.5 text-[10px] font-medium text-primary hover:bg-primary/30"
          >
            <Plus className="h-2.5 w-2.5" />
            Save Plan
          </button>
        </div>

        {showSaveModal && (
          <div className="mb-2 rounded border border-primary/40 bg-panel p-2">
            <input
              type="text"
              placeholder="e.g. Plan A: Natural Midface"
              value={newPlanName}
              onChange={(e) => setNewPlanName(e.target.value)}
              className="mb-1.5 w-full rounded border border-border bg-background px-2 py-1 text-xs text-foreground"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className="rounded px-2 py-0.5 text-[10px] text-muted-foreground hover:bg-panel-elevated"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSavePlan}
                className="rounded bg-primary px-2 py-0.5 text-[10px] font-medium text-primary-foreground hover:bg-primary/90"
              >
                Save
              </button>
            </div>
          </div>
        )}

        <div className="space-y-1">
          <button
            type="button"
            onClick={() => loadPlan("")}
            className={cn(
              "flex w-full items-center justify-between rounded px-2 py-1 text-left transition-colors",
              !activePlanId ? "bg-primary/15 text-primary font-medium" : "text-muted-foreground hover:bg-panel-elevated"
            )}
          >
            <span className="truncate">Active Working Plan</span>
            {!activePlanId && <Check className="h-3 w-3" />}
          </button>

          {plans.map((p) => (
            <div
              key={p.id}
              className={cn(
                "group flex items-center justify-between rounded px-2 py-1 transition-colors",
                activePlanId === p.id ? "bg-primary/15 text-primary font-medium" : "text-muted-foreground hover:bg-panel-elevated"
              )}
            >
              <button
                type="button"
                onClick={() => loadPlan(p.id)}
                className="flex-1 truncate text-left"
              >
                {p.name}
              </button>
              <button
                type="button"
                onClick={() => deletePlan(p.id)}
                className="opacity-0 group-hover:opacity-100 p-0.5 text-muted-foreground hover:text-red-400"
                title="Delete Plan"
              >
                <Trash2 className="h-2.5 w-2.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Anatomical Explorer */}
      <div className="rounded-lg border border-border/80 bg-panel-elevated/40 p-2.5">
        <div className="mb-2 flex items-center justify-between border-b border-border/50 pb-1.5">
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            <span className="font-semibold text-foreground">Anatomical Zones</span>
          </div>
          <span className="text-[10px] text-muted-foreground">Click to select 3D</span>
        </div>

        {(["upper", "midface", "perioral", "lower"] as const).map((category) => {
          const categoryTitle = {
            upper: "Upper Face",
            midface: "Midface",
            perioral: "Perioral",
            lower: "Lower Face"
          }[category];

          const isExpanded = expandedCategory[category];
          const zones = ANATOMICAL_ZONES.filter((z) => z.category === category);

          return (
            <div key={category} className="mb-1.5">
              <button
                type="button"
                onClick={() => toggleCategory(category)}
                className="flex w-full items-center justify-between rounded px-1.5 py-1 text-[11px] font-medium text-foreground/80 hover:bg-panel-elevated"
              >
                <span>{categoryTitle}</span>
                {isExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              </button>

              {isExpanded && (
                <div className="ml-1 mt-0.5 space-y-0.5 border-l border-border/60 pl-1.5">
                  {zones.map((zone) => {
                    const isSelected = selected3DRegion === zone.id;
                    const summary = getZoneSummary(zone);

                    return (
                      <div
                        key={zone.id}
                        onClick={() => setSelected3DRegion(zone.id)}
                        className={cn(
                          "group flex cursor-pointer items-center justify-between rounded px-1.5 py-1 text-[11px] transition-colors",
                          isSelected
                            ? "bg-primary/20 text-primary font-medium shadow-[inset_0_0_0_1px_rgba(197,165,114,0.4)]"
                            : "text-muted-foreground hover:bg-panel-elevated hover:text-foreground"
                        )}
                      >
                        <span className="truncate">{zone.name}</span>
                        <div className="flex items-center gap-1">
                          {summary.hasTreatment && (
                            <span className="flex h-1.5 w-1.5 rounded-full bg-primary" title="Active treatment" />
                          )}
                          {zone.fillerRegionId && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (zone.fillerRegionId) addFiller(zone.fillerRegionId);
                              }}
                              className="rounded p-0.5 opacity-0 group-hover:opacity-100 hover:bg-primary/20 hover:text-primary"
                              title="Add Filler"
                            >
                              <Syringe className="h-2.5 w-2.5" />
                            </button>
                          )}
                          {zone.botoxRegionId && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (zone.botoxRegionId) addBotox(zone.botoxRegionId);
                              }}
                              className="rounded p-0.5 opacity-0 group-hover:opacity-100 hover:bg-primary/20 hover:text-primary"
                              title="Add Botox"
                            >
                              <Sparkles className="h-2.5 w-2.5" />
                            </button>
                          )}
                          {zone.threadRegionId && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (zone.threadRegionId) addThread(zone.threadRegionId);
                              }}
                              className="rounded p-0.5 opacity-0 group-hover:opacity-100 hover:bg-primary/20 hover:text-primary"
                              title="Add Thread"
                            >
                              <Wind className="h-2.5 w-2.5" />
                            </button>
                          )}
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
    </div>
  );
}
