# Elviora Studio Hybrid Rendering Engine

## Vision

Elviora Studio is not simply a face editor.

It is a professional AI-powered facial aesthetics planning platform.

The application combines:

• AI Facial Analysis
• Professional 2D Consultation
• Interactive 3D Treatment Planning
• Patient Communication
• Clinical Reports

The software must support two completely integrated workflows.

-------------------------------------

# WORKFLOW 1

## 2D Consultation Mode

Purpose

Fast consultations.

Used during most appointments.

Load Time

Less than 2 seconds.

Capabilities

• Upload patient photo
• AI facial analysis
• Facial measurements
• Golden Ratio
• Symmetry
• Skin analysis
• Procedure simulation
• Before / After slider
• Treatment report

Editing

Use localized mesh deformation.

Never use image scaling.

Never stretch pixels globally.

Every procedure edits only its anatomical region.

Supported procedures

• Lip Fillers
• Chin Fillers
• Jawline Fillers
• Cheek Fillers
• Temple Fillers
• Nose Fillers
• Tear Trough Fillers
• Botox
• Thread Lift
• Skin Improvements

-------------------------------------

# WORKFLOW 2

## 3D Planning Mode

Purpose

Advanced treatment planning.

Premium feature.

When enabled

The uploaded photo is reconstructed into a textured 3D facial mesh.

The original image always remains available.

The reconstructed model becomes editable.

Capabilities

Rotate

Orbit

Pan

Zoom

Perspective

Orthographic

Lighting

Wireframe

Landmarks

Measurements

Cross Sections

Face Mesh

Golden Ratio

Symmetry

Multiple viewpoints

-------------------------------------

# Reconstruction Pipeline

Upload Photo

↓

Face Detection

↓

MediaPipe Face Mesh

↓

3D Reconstruction

(DECA / EMOCA / 3DDFA_V2)

↓

Generate Textured Mesh

↓

Interactive Three.js Scene

↓

Procedure Editing

↓

Photorealistic Rendering

↓

Treatment Report

-------------------------------------

# Cosmetic Procedure Engine

Procedures NEVER directly manipulate pixels.

Procedures modify the facial mesh.

Each procedure has its own engine.

-------------------------------------

## Lip Fillers

Increase local lip volume.

Preserve

Cupid Bow

Philtrum

Lip texture

Natural transition

Adjustable

Upper Volume

Lower Volume

Projection

Width

Blend

Naturalness

-------------------------------------

## Chin

Projection

Width

Length

Contour

-------------------------------------

## Jawline

Mandibular angle

Definition

Projection

Sharpness

-------------------------------------

## Cheeks

Zygomatic projection

Volume

Height

-------------------------------------

## Temple

Restore temporal hollow.

-------------------------------------

## Nose

Bridge

Projection

Tip

Rotation

-------------------------------------

## Tear Trough

Smooth transition.

Preserve eyelids.

-------------------------------------

## Botox

Does not inflate mesh.

Uses wrinkle relaxation maps.

Supports

Forehead

Glabella

Crow's Feet

Bunny Lines

Brow Lift

-------------------------------------

## Thread Lift

Doctor places vectors.

Each vector has

Entry Point

Exit Point

Direction

Lift Strength

Elasticity

Naturalness

The mesh follows vector constraints.

Supports

Midface

Jawline

Neck

Temporal

Fox Eye

Cheeks

Nasolabial

Marionette

-------------------------------------

# Layer Engine

Every procedure creates a procedural layer.

Each layer supports

Visibility

Opacity

Mask

Blend Mode

Rename

Delete

Duplicate

Lock

History

Undo

Redo

Layers are completely non-destructive.

-------------------------------------

# Measurements

Always calculate

Face Shape

Golden Ratio

Symmetry

Facial Thirds

Facial Fifths

Jaw Width

Eye Distance

Canthal Tilt

Lip Ratio

Nose Ratio

Chin Projection

Skin Quality

Beauty Score

Measurements update in real time.

-------------------------------------

# Rendering

Two renderers exist.

Renderer 1

2D Renderer

Fast

GPU accelerated

Canvas based

Localized mesh deformation

Realtime

Renderer 2

3D Renderer

Three.js

Physically Based Rendering

HDR Lighting

Environment Maps

Skin Shader

Realtime shadows

Texture preservation

Photorealistic rendering

-------------------------------------

# User Interface

Doctor can switch instantly.

[ 2D Consultation ]

[ 3D Planning ]

Both modes share

Layers

History

Reports

Measurements

Patients

Notes

Procedures

-------------------------------------

# AI Assistant

The AI should assist the clinician.

Examples

Suggest procedures.

Explain facial proportions.

Highlight asymmetries.

Estimate injected volume for planning purposes only.

Generate consultation summaries.

Generate treatment reports.

Never diagnose.

Never prescribe.

Never claim guaranteed results.

Always present simulations as illustrative planning tools.

-------------------------------------

# Performance

2D Mode

Target

60 FPS

3D Mode

Target

30–60 FPS

Use

GPU rendering

WebGL

Workers

Lazy loading

Incremental updates

Only update modified mesh regions.

-------------------------------------

# Architecture

Create the following engines

FaceAnalysisEngine

FaceReconstructionEngine

MeshEngine

DeformationEngine

ThreadLiftEngine

FillerEngine

BotoxEngine

SkinEngine

MeasurementEngine

Renderer2D

Renderer3D

LayerEngine

HistoryEngine

ReportEngine

PatientEngine

Every engine must have a single responsibility.

-------------------------------------

# Development Strategy

Do not rebuild the project.

Keep all completed work.

Extend the application.

Phase A

Perfect the 2D consultation workflow.

Phase B

Integrate 3D reconstruction.

Phase C

Implement 3D procedure editing.

Phase D

Connect 2D and 3D workflows.

Phase E

Optimize performance.

The hybrid architecture becomes the permanent foundation of Elviora Studio.
