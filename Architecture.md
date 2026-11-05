# Architecture

## Frontend

Next.js 15

React

TypeScript

Tailwind

Framer Motion

shadcn/ui

React Konva

Zustand

TanStack Query

---

## Backend

FastAPI

Python

PostgreSQL

Redis

---

## AI

MediaPipe

InsightFace

OpenCV

ONNX Runtime

NumPy

Pillow

---

## Project Structure

/app

/components

/features

/editor

/analysis

/procedures

/reports

/store

/lib

/api

---

Python

/ai

analysis.py

landmarks.py

mesh.py

warping.py

beauty.py

recommendations.py

threadlift.py

fillers.py

botox.py

report.py

---

## Rendering Pipeline

Upload

↓

Face Detection

↓

Landmarks

↓

Measurements

↓

Analysis

↓

Procedure Layer

↓

Mesh Warp

↓

Texture Preservation

↓

Lighting Preservation

↓

Final Composite

---

## Layer Engine

Each procedure is a separate layer.

Properties

Opacity

Visibility

Blend Mode

Masks

Order

Groups

Undo

Redo

---

## Thread Lift Engine

Draw vectors

↓

Generate influence map

↓

Localized TPS deformation

↓

Texture preservation

↓

Composite

---

## Fillers

Create localized masks.

Inflate mesh normals.

Smooth transitions.

Maintain anatomy.

---

## Botox

Relax wrinkle regions.

Reduce wrinkle visibility.

Subtle brow elevation.

Natural skin texture.

---

## Performance

Lazy loading

GPU rendering

Memoization

Code splitting

Image caching

Worker threads

Virtual rendering

---

## Security

JWT

Rate limiting

Image validation

Secure uploads

Encryption

RBAC