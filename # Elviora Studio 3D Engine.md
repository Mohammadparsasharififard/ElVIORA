# Elviora Studio 3D Engine

## Purpose

The previous implementation simulated cosmetic procedures by warping a 2D image.

That architecture is deprecated.

The new architecture must reconstruct a manipulable 3D facial model from the uploaded image.

All cosmetic procedures operate on the 3D mesh.

The rendered image is generated from the modified mesh.

The original uploaded photo is never modified.

---

# Goal

Build the world's most advanced browser-based facial aesthetics planning engine.

The editor should feel like:

Adobe Photoshop

+

Blender

+

Apple

+

Medical Planning Software

---

# Workflow

Upload Image

↓

Face Detection

↓

Landmark Detection

↓

3D Face Reconstruction

↓

Generate Textured Mesh

↓

Interactive 3D Scene

↓

Procedure Simulation

↓

Photorealistic Rendering

↓

Treatment Report

---

# Core Modules

## Face Reconstruction Engine

Responsibilities

Detect face

Extract landmarks

Estimate head pose

Estimate facial depth

Generate textured mesh

Generate UV coordinates

Preserve identity

Output

FaceMesh3D

---

## Mesh Engine

The mesh becomes the editable object.

Support

Vertices

Edges

Faces

Normals

Tangents

UV Mapping

Subdivision

Mesh smoothing

Mesh relaxation

Vertex groups

Topology editing

---

## Material System

Use physically based rendering.

Support

Albedo

Normal Maps

Roughness

Metalness

Ambient Occlusion

Subsurface Scattering

Skin Shader

Micro Detail

Preserve pores.

Preserve wrinkles.

Preserve skin texture.

---

## Renderer

Use Three.js.

Requirements

HDR Lighting

Soft Shadows

Environment Maps

Tone Mapping

Anti-aliasing

Depth Buffer

Physically Correct Lights

Realtime Rendering

60 FPS target

---

## Cameras

Perspective

Orthographic

Orbit

Pan

Zoom

Fit View

Reset Camera

Front

Left

Right

Top

Bottom

45°

Profile

---

## Lighting

Studio

Clinic

Daylight

Softbox

Ring Light

Warm

Cool

Custom

---

# Cosmetic Procedure Engine

Every procedure edits mesh vertices.

Never warp pixels.

Never stretch the photograph.

The photograph is only used as texture.

---

## Lip Fillers

Increase vermillion volume.

Increase forward projection.

Preserve

Cupid Bow

Philtrum

Mouth corners

Lip texture

---

## Chin Filler

Move chin mesh forward.

Optional

Length

Width

Projection

Blend smoothly.

---

## Jawline

Increase mandibular definition.

Increase gonial angle.

Sharpen contour.

Never move ears.

---

## Cheek Fillers

Increase zygomatic projection.

Preserve eye position.

Preserve smile lines.

---

## Temple Fillers

Restore temporal hollow.

No eyebrow distortion.

---

## Nose Filler

Bridge

Tip

Projection

Rotation

Keep nostrils fixed.

---

## Tear Trough

Reduce depression.

Preserve eyelids.

Preserve lashes.

---

## Botox

Do not inflate mesh.

Instead

Reduce wrinkle normal maps.

Slight brow lift.

Soft forehead relaxation.

Natural result.

---

## Thread Lift

Doctors draw lift vectors.

The mesh follows vector constraints.

Support

Midface

Jaw

Neck

Fox Eye

Brow

Temporal

Marionette

Nasolabial

Multiple thread vectors.

Editable.

---

# Layer System

Every procedure creates a procedural layer.

Properties

Visibility

Opacity

Delete

Duplicate

Lock

Mask

Blend

Order

History

Undo

Redo

---

# Measurements

Generate

Golden Ratio

Symmetry

Facial Thirds

Facial Fifths

Jaw Width

Eye Distance

Lip Ratio

Nose Width

Chin Projection

Cheek Projection

Forehead Ratio

All measurements should update after editing.

---

# Before / After

Support

Split

Swipe

Fade

Overlay

Side by Side

3D Comparison

Animated Timeline

---

# Performance

The editor should maintain interactive frame rates.

Target

60 FPS

Use

GPU rendering

WebGL

Instancing

Lazy loading

Workers

Memoization

Efficient mesh updates

Never rebuild the entire mesh when only one region changes.

---

# Code Architecture

Create

FaceReconstructionEngine

MeshEngine

MeshModifier

MaterialEngine

LightingEngine

Renderer

CameraController

MeasurementEngine

ProcedureEngine

LayerEngine

HistoryEngine

SelectionEngine

RenderPipeline

Each engine has one responsibility.

No engine should exceed one purpose.

---

# Folder Structure

/editor

/engine

/reconstruction

/mesh

/materials

/procedures

/renderer

/history

/layers

/measurements

/shaders

/ui

---

# Important

Do not invent fake facial geometry.

Use existing open-source 3D face reconstruction models.

Possible integrations include:

- DECA
- EMOCA
- 3DDFA_V2

These models should generate the initial facial mesh.

Elviora Studio is responsible for:

- editing
- planning
- visualization
- rendering
- user interface
- treatment workflow

Do not attempt to reimplement academic 3D reconstruction algorithms from scratch.