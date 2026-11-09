import { create } from "zustand";

import { FILLER_REGIONS } from "@/features/procedures/fillers/regions";
import type {
  FillerMeshParams,
  FillerProcedure,
  FillerRegionId
} from "@/features/procedures/fillers/types";
import {
  FILLER_VOLUME_RANGES,
  recommendFiller
} from "@/features/procedures/recommendations/procedure-recommendations";
import { useAnalysisStore } from "@/store/analysis-store";
import { useWorkspaceStore } from "@/store/workspace-store";

interface FillersState {
  fillers: FillerProcedure[];
  addFiller: (regionId: FillerRegionId) => string | null;
  removeFiller: (id: string) => void;
  setFillerAmount: (id: string, amount: number) => void;
  setFillerParam: (id: string, key: keyof FillerMeshParams, value: number) => void;
  setFillerVolumeMl: (id: string, volumeMl: number) => void;
  applyFillerRecommendation: (id: string) => void;
  setFillerVisible: (id: string, visible: boolean) => void;
  getFillerById: (id: string) => FillerProcedure | undefined;
  clearFillers: () => void;
}

function createFillerId(regionId: FillerRegionId): string {
  return `filler-${regionId}-${Date.now()}`;
}

export function mlToAmount(regionId: FillerRegionId, volumeMl: number): number {
  if (volumeMl <= 0) {
    return 0;
  }

  const range = FILLER_VOLUME_RANGES[regionId];
  if (!range) {
    return Math.min(90, Math.max(15, Math.round(volumeMl * 40)));
  }
  const normalized = (volumeMl - range.minMl) / Math.max(0.1, range.maxMl - range.minMl);
  return Math.min(90, Math.max(15, Math.round(20 + normalized * 65)));
}

export function amountToVolumeMl(regionId: FillerRegionId, amount: number): number {
  if (amount <= 0) {
    return 0;
  }
  const range = FILLER_VOLUME_RANGES[regionId];
  if (!range) {
    return Math.round(Math.min(2.5, Math.max(0.2, (amount / 100) * 1.5)) * 10) / 10;
  }
  const normalized = Math.min(1, Math.max(0, (amount - 15) / 65));
  const ml = range.minMl + normalized * (range.maxMl - range.minMl);
  return Math.round(ml * 10) / 10;
}

export function getFillerVolumeMl(filler: FillerProcedure): number {
  if (filler.recommendation?.volumeMl !== undefined && filler.recommendation.volumeMl > 0) {
    return filler.recommendation.volumeMl;
  }
  return amountToVolumeMl(filler.regionId, filler.amount);
}

export const useFillersStore = create<FillersState>((set, get) => ({
  fillers: [],
  addFiller: (regionId) => {
    const face = useAnalysisStore.getState().face;
    const measurements = useAnalysisStore.getState().measurements;
    if (!face) {
      return null;
    }

    const existing = get().fillers.find((filler) => filler.regionId === regionId);
    if (existing) {
      useWorkspaceStore.getState().setSelectedLayerId(existing.id);
      useWorkspaceStore.getState().setRightPanelTab("properties");
      return existing.id;
    }

    const config = FILLER_REGIONS[regionId];
    const recommendation = recommendFiller(
      regionId,
      measurements,
      face.landmarks
    );
    const id = createFillerId(regionId);
    const range = FILLER_VOLUME_RANGES[regionId];
    const filler: FillerProcedure = {
      id,
      regionId,
      label: config.label,
      amount: recommendation.amount,
      visible: true,
      params: recommendation.params,
      recommendation: {
        needed: recommendation.needed,
        volumeMl: recommendation.volumeMl,
        minMl: range.minMl,
        maxMl: range.maxMl,
        rationale: recommendation.rationale
      }
    };

    set((state) => ({ fillers: [...state.fillers, filler] }));
    useWorkspaceStore.getState().addProcedureLayer({
      id,
      name: config.label,
      type: "procedure",
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: "normal",
      procedureId: id,
      procedureKind: "filler"
    });
    useWorkspaceStore.getState().setRightPanelTab("properties");

    return id;
  },
  removeFiller: (id) => {
    set((state) => ({
      fillers: state.fillers.filter((filler) => filler.id !== id)
    }));
    useWorkspaceStore.getState().removeLayer(id);
  },
  setFillerAmount: (id, amount) =>
    set((state) => ({
      fillers: state.fillers.map((filler) => {
        if (filler.id !== id) {
          return filler;
        }

        const nextAmount = Math.min(100, Math.max(0, amount));
        const range = FILLER_VOLUME_RANGES[filler.regionId];
        const normalized = (nextAmount - 15) / 65;
        const volumeMl =
          Math.round(
            (range.minMl + normalized * (range.maxMl - range.minMl)) * 10
          ) / 10;

        return {
          ...filler,
          amount: nextAmount,
          recommendation: filler.recommendation
            ? { ...filler.recommendation, volumeMl }
            : undefined
        };
      })
    })),
  setFillerParam: (id, key, value) =>
    set((state) => ({
      fillers: state.fillers.map((filler) =>
        filler.id === id
          ? {
              ...filler,
              params: {
                ...filler.params,
                [key]: Math.min(100, Math.max(0, value))
              }
            }
          : filler
      )
    })),
  setFillerVolumeMl: (id, volumeMl) => {
    const filler = get().fillers.find((item) => item.id === id);
    if (!filler) {
      return;
    }

    const range = FILLER_VOLUME_RANGES[filler.regionId];
    const clamped = Math.min(range.maxMl, Math.max(range.minMl, volumeMl));
    const amount = mlToAmount(filler.regionId, clamped);

    set((state) => ({
      fillers: state.fillers.map((item) =>
        item.id === id
          ? {
              ...item,
              amount,
              recommendation: item.recommendation
                ? { ...item.recommendation, volumeMl: clamped }
                : undefined
            }
          : item
      )
    }));
  },
  applyFillerRecommendation: (id) => {
    const filler = get().fillers.find((item) => item.id === id);
    const face = useAnalysisStore.getState().face;
    const measurements = useAnalysisStore.getState().measurements;
    if (!filler || !face) {
      return;
    }

    const recommendation = recommendFiller(
      filler.regionId,
      measurements,
      face.landmarks
    );
    const range = FILLER_VOLUME_RANGES[filler.regionId];

    set((state) => ({
      fillers: state.fillers.map((item) =>
        item.id === id
          ? {
              ...item,
              amount: recommendation.amount,
              params: recommendation.params,
              recommendation: {
                needed: recommendation.needed,
                volumeMl: recommendation.volumeMl,
                minMl: range.minMl,
                maxMl: range.maxMl,
                rationale: recommendation.rationale
              }
            }
          : item
      )
    }));
  },
  setFillerVisible: (id, visible) =>
    set((state) => ({
      fillers: state.fillers.map((filler) =>
        filler.id === id ? { ...filler, visible } : filler
      )
    })),
  getFillerById: (id) => get().fillers.find((filler) => filler.id === id),
  clearFillers: () => {
    const fillerIds = get().fillers.map((filler) => filler.id);
    set({ fillers: [] });
    fillerIds.forEach((id) => {
      useWorkspaceStore.getState().removeLayer(id);
    });
  }
}));
