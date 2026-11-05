# ELVIORA Studio — Technical Architecture Map & Development Roadmap
**Document Version:** 2.0.0  
**Target:** Professional AI-Assisted 3D Facial Aesthetics Planning & Simulation Platform  
**Date:** 2026-11-06  

---

## 1. Executive Summary & Existing Architecture

ELVIORA is an AI-powered 3D facial aesthetics planning system designed for aesthetic physicians, plastic surgeons, and cosmetic clinics. The software bridges the gap between pre-operative patient photography and anatomically constrained procedure simulations (Botox, dermal fillers, and suspension thread lifts).

### Existing System Architecture Map

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                CLIENT WORKSPACE (BROWSER)                              │
│                                                                                        │
│   Next.js 14 App Router + React 18 + TypeScript + Tailwind CSS                         │
│                                                                                        │
│   ┌────────────────────────────────────────────────────────────────────────────────┐   │
│   │                              Hybrid Workspace UI                               │   │
│   │   • TopBar: Theme, Brand, Clinical Disclaimer                                  │   │
│   │   • Left Panel: Patient Details, Analysis, Anatomical Regions, Procedures      │   │
│   │   • Center Viewport: Interactive 3D Face (Three.js), 2D Canvas (Konva)        │   │
│   │   • Right Panel: Procedure Parameters, Layers, Diagnostics                     │   │
│   │   • Bottom Bar: Treatment Timeline, Undo/Redo, Reset, Save, PDF Export         │   │
│   └──────────────────────────────────────┬─────────────────────────────────────────┘   │
│                                          │                                             │
│       ┌──────────────────────────────────┴───────────────────────────────────┐         │
│       ▼                                                                      ▼         │
│ ┌───────────────────────────┐                            ┌───────────────────────────┐ │
│ │ Client-side Vision & AI   │                            │ Three.js 3D Engine        │ │
│ │ • MediaPipe Face Landmarker│                            │ • Dynamic Mesh Loading    │ │
│ │   (478 3D landmarks)      │                            │ • Anatomical Muscle Layer │ │
│ │ • Head Pose Estimation    │                            │ • Thread 3D Trajectories  │ │
│ │ • Proportion Analytics    │                            │ • Wireframe / Shading     │ │
│ └─────────────┬─────────────┘                            │ • Raycasting & 3D Picking │ │
│               │                                          └─────────────▲─────────────┘ │
│               ▼                                                        │               │
│ ┌───────────────────────────┐                                          │               │
│ │ Zustand State Management  │                                          │               │
│ │ • upload-store            │                                          │               │
│ │ • analysis-store          ├──────────────────────────────────────────┘               │
│ │ • fillers-store           │ (Combined Mesh Deformation Pipeline:                     │
│ │ • botox-store             │  Base Mesh → Fillers → Threads → Botox → Final Mesh)     │
│ │ • threadlift-store        │                                                          │
│ │ • patient-store (NEW)     │                                                          │
│ │ • workspace-store         │                                                          │
│ └─────────────┬─────────────┘                                                          │
│               │                                                                        │
│               ▼                                                                        │
│ ┌───────────────────────────┐                                                          │
│ │ Next.js API Routes (BFF)  │                                                          │
│ │ • /api/reconstruct        │                                                          │
│ │ • /api/reconstruct/health │                                                          │
│ │ • /api/reconstruct/video  │                                                          │
│ └─────────────┬─────────────┘                                                          │
└───────────────┼────────────────────────────────────────────────────────────────────────┘
                │ HTTP Proxy (Multipart)
                ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                        PYTHON RECONSTRUCTION SERVICE (BACKEND)                         │
│                                                                                        │
│   FastAPI (Python 3.10+ / PyTorch / Torchvision / Uvicorn)                             │
│                                                                                        │
│   ┌────────────────────────────────────────────────────────────────────────────────┐   │
│   │ Endpoints:                                                                     │   │
│   │ • GET  /health                      (Runtime, GPU, weights, tool validation)   │   │
│   │ • POST /api/v1/reconstruct          (Multi-view image FLAME reconstruction)    │   │
│   │ • POST /api/v1/reconstruct/video    (Orbit video extraction & fitting)         │   │
│   │ • GET  /api/v1/reconstruct/regions  (FLAME anatomical vertex index masks)      │   │
│   └──────────────────────┬─────────────────────────────────────────────────────────┘   │
│                          │                                                             │
│         ┌────────────────┴────────────────────────┐                                    │
│         ▼                                         ▼                                    │
│   ┌───────────────────────────┐             ┌───────────────────────────┐              │
│   │ FLAME / DECA ML Pipeline  │             │ Procedural Mesh Engine    │              │
│   │ • Shape & Expression fit  │             │ • Instant parametric mesh │              │
│   │ • UV Baking (1024-2048)   │             │   derived from landmarks  │              │
│   │ • Normal maps & Albedo    │             │ • Zero-GPU fallback       │              │
│   └───────────────────────────┘             └───────────────────────────┘              │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Existing Functionality

1. **Client-side Landmark Extraction:**
   - Bundled MediaPipe Vision Task (`face_landmarker.task`) running in WebAssembly.
   - 478 3D landmark detection on uploaded/captured images.
   - Head yaw and pose detection for guided camera capture.
2. **Tri-mode Studio Workspace:**
   - `2D Consultation`: Fast Konva canvas with measurement overlays and Arnett cephalometric analysis.
   - `3D Planning`: Three.js viewport with OrbitControls, directional studio lighting, environment maps, and wireframe toggle.
   - `Photo Result`: Before/After slider with texture preservation.
3. **Parametric & Learned 3D Reconstruction:**
   - Multi-view FLAME fitting via FastAPI with DECA weights.
   - Procedural fallback wrapper ensuring functionality even without a dedicated GPU.
   - Normal weld across UV seams and photographic texture baking.
4. **Anatomical Deformation Math:**
   - **Filler Engine:** Localized normal displacement with Gaussian falloff, volume estimation, and anatomical FLAME masks.
   - **Botox Engine:** High-frequency wrinkle normal damping (`wrinkleDamp`) and surface relaxation passes.
   - **Thread Lift Engine:** Anchored Thin Plate Spline (TPS) deformation with control points, influence scale, and vector displacement.
5. **Clinical Analysis Baseline:**
   - Facial thirds, fifths, symmetry indices, Arnett profile lines, and Chapter 5 dermal filler anatomical guidelines.

---

## 3. Identified Missing Functionality & Gaps

| Phase | Gap Description | Required Enhancement |
| :--- | :--- | :--- |
| **Phase 2 (Capture & Mesh)** | Camera limited to 3 views; no oblique views (45°); no lighting assessment; no 3D landmarks toggle. | Add `left_oblique` & `right_oblique` (5 views total), live exposure/lighting quality analyzer, 3D landmark cloud overlay toggle. |
| **Phase 3 (Anatomy)** | Anatomical regions cannot be clicked directly on the 3D mesh via raycasting. | Implement Three.js raycasting for 3D region picking; highlight anatomical zones on hover/click with instant clinical info. |
| **Phase 4 (Botox)** | Limited to 5 regions; lacks specific muscle entities (Frontalis, Corrugator, Procerus, Orbicularis Oculi, Nasalis, DAO, Mentalis, Masseter); no clinical unit dosing fields. | Add explicit facial muscle dictionary, 3D muscle overlay texture/geometry, and physician-entered unit planning. |
| **Phase 5 (Fillers)** | Missing Malar apex, Nasolabial folds, Marionette lines, and Pre-jowl sulcus in standard list; lacks interactive point-to-inject raycast placement. | Expand filler regions to 11 standard aesthetic zones; allow 3D click-to-place injection points; calculate delivered mL volume. |
| **Phase 6 (Threads)** | Thread trajectories not rendered as 3D curves or directional arrows in the 3D viewport. | Build 3D bezier curve and directional cone vector rendering in ThreeSceneManager for all active thread vectors. |
| **Phase 7 (Combined)** | No unified treatment difference heatmap; no unified multi-procedure undo/redo state manager. | Implement 3D displacement difference colormap (green-to-red projection delta) and unified treatment history stack. |
| **Phase 8 (UI/UX)** | Layout lacks standard medical bottom bar (Timeline, Reset, Undo/Redo, Plan Save, Export Report). | Construct Phase 8 compliant 4-zone medical workspace layout (Left: Patient/Anatomy, Center: 3D Viewport, Right: Parameters, Bottom: Timeline/Actions). |
| **Phase 9 (Patient & PDF)** | No patient profile store; no saved treatment plan versions; no client-side printable/exportable PDF clinical consultation report. | Build `patient-store` for profile and treatment versions, plus HTML5/Canvas-based exportable Clinical Consultation Report. |

---

## 4. Required Dependencies

Existing installed dependencies cover all fundamental graphics, mathematics, and UI needs:
- `three` (`^0.170.0`) & `@types/three`: 3D rendering, scene management, shaders, raycasting.
- `@mediapipe/tasks-vision` (`^0.10.14`): Facial landmark detection.
- `zustand` (`^5.0.0`): Lightweight reactive stores for all treatment modalities.
- `framer-motion` (`^11.0.0`): Smooth clinical UI transitions.
- `lucide-react`: Medical and aesthetic vector iconography.
- `tailwindcss`: Luxury aesthetic clinical dark/light theme styling.

*No heavy external dependencies required; PDF export will be executed using pure browser canvas/HTML print engines for maximum reliability and zero external server dependencies.*

---

## 5. Proposed Architecture & Data Flow

```
[Patient Image/Capture]
       │
       ▼
[MediaPipe 478 Landmarks & Pose] ────► [Facial Harmony Analytics]
       │                                         │
       ▼                                         ▼
[3D Mesh Reconstruction]              [Anatomical 3D Zone Mapping]
 (FLAME / Procedural)                            │
       │                                         │
       ▼                                         ▼
┌─────────────────────────────────────────────────────────────┐
│                 Combined 3D Simulation Loop                 │
│                                                             │
│   Immutable Baseline 3D Mesh                                │
│       ├── + Dermal Filler Gaussian Volumetric Displacements │
│       ├── + Thread Lift Thin Plate Spline Tension Vectors   │
│       └── + Botox Muscle Relaxation & Wrinkle Damping       │
│       └── = Deformed Simulation Mesh                        │
│                                                             │
│   Active Overlays:                                          │
│       ├── 3D Thread Barbed Curves & Directional Vectors     │
│       ├── 3D Landmark Point Cloud & Facial Thirds Planes    │
│       ├── Anatomical Muscle Group Highlighting              │
│       └── 3D Surface Displacement Heatmap                   │
└──────────────────────────────┬──────────────────────────────┘
                               │
       ┌───────────────────────┴───────────────────────┐
       ▼                                               ▼
[Interactive 3D Viewport]                    [Clinical Report Engine]
 • Raycast Region Picking                     • Patient Biometrics
 • 5 Camera Angle Presets                     • Before / After Metrics
 • Real-time Parameter Tuning                 • Treatment Dosage Tables
                                              • Physician Sign-off & PDF
```

---

## 6. Implementation Sequence

1. **Step 1: Core 3D Viewport Extensions (`ThreeSceneManager.ts` & `ThreeViewport.tsx`)**
   - Implement 3D Thread curve trajectories with directional vector cones.
   - Implement 3D landmark cloud and anatomical muscle layer visualization.
   - Implement Raycaster for 3D surface picking and direct region selection.
   - Add Oblique (45°) and Profile (90°) camera presets.
2. **Step 2: Procedure Engine & Store Expansion**
   - Expand `FILLER_REGIONS` with `malar`, `nasolabial`, `marionette`, and `pre-jowl`.
   - Expand `BOTOX_REGIONS` with `frontalis`, `corrugator`, `procerus`, `orbicularis-oculi`, `nasalis`, `dao`, `mentalis`, and `masseter`, complete with clinical unit reference defaults.
   - Update `ThreadLiftEngine` to produce 3D spline anchor paths.
3. **Step 3: Patient & Treatment Plan Management (`patient-store.ts`)**
   - Create patient metadata store (Name, ID, DOB, Gender, Consultation Date, Doctor Notes).
   - Create immutable baseline mesh archive and multiple treatment plan versions (Plan A, Plan B).
   - Implement multi-level Undo/Redo stack across all procedures.
4. **Step 4: Medical Aesthetics UI Restructuring (Phase 8 Layout)**
   - Build Left Panel: Patient Card, Anatomical Regions Browser, Facial Analysis Hub.
   - Build Center Viewport: Enhanced 3D viewport with interactive overlay toggles (Anatomy, Landmarks, Threads, Heatmap).
   - Build Right Panel: Unified Procedure Inspector with precision clinical sliders and unit planning.
   - Build Bottom Bar: Treatment timeline chips, Undo/Redo, Reset, Save, and Export Report modal.
5. **Step 5: Professional Clinical Consultation Report & PDF Generator**
   - Create printable consultation summary with patient data, before/after captures, anatomical harmony measurements, and itemized procedure invoices/dosing tables.
6. **Step 6: Verification, Type Checking & Documentation**
   - Full TypeScript validation (`npx tsc --noEmit`).
   - Update `DEVELOPMENT_STATUS.md`.

---

## 7. Potential Technical Limitations & Mitigations

1. **Monocular Depth Ambiguity:**
   - *Limitation:* Single 2D photos lack true z-depth information.
   - *Mitigation:* Explicitly label estimated geometry vs measured geometry. Utilize multi-view capture (5 views) and orbit video for temple/ear constraints.
2. **Client-side WebGL Performance:**
   - *Limitation:* Low-end mobile devices may throttle when computing complex per-frame morphing and postprocessing.
   - *Mitigation:* Worker thread offloading, memoization in `useDeformedMesh`, and procedural mesh fallback under 5,000 vertices.
3. **Clinical Non-Guarantee Disclosure:**
   - *Requirement:* Simulations must never be represented as guaranteed surgical or clinical outcomes.
   - *Mitigation:* Persistent clinical disclaimers embedded in the UI, 3D viewport, and all exported consultation reports.

