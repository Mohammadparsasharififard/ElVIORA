# ElVIORA Reconstruction Service

FastAPI service for 3D face reconstruction used by ElVIORA Studio 3D Planning mode.

## Quick start (procedural fallback)

```powershell
cd services/reconstruction
py -m venv .venv
.\.venv\Scripts\Activate.ps1
py -m pip install -r requirements.txt
py -m uvicorn app.main:app --reload --port 8000
```

Or from repo root, run the automated GPU setup:

```powershell
.\scripts\setup-deca.ps1
.\services\reconstruction\start-deca.ps1
.\scripts\verify-reconstruction.ps1
```

The service returns a procedural mesh when DECA is not enabled. This is enough for local development and frontend integration testing.

## Enable DECA (GPU recommended)

1. Download DECA pretrained weights into `services/reconstruction/models/DECA/`:
   - `deca_model.tar`
   - `FLAME_albedo_from_BFM.npz`
   - `head_template.obj`
2. Install PyTorch + DECA:
   ```bash
   pip install torch torchvision
   pip install git+https://github.com/YadiraF/DECA.git
   ```
3. Run with:
   ```bash
   export DECA_ENABLED=true
   export DECA_MODEL_PATH=/path/to/DECA/weights
   uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```

## Docker

```bash
docker compose up reconstruction
```

## API

### `GET /health`

Returns `{ status, decaAvailable }`.

### `POST /api/v1/reconstruct`

`multipart/form-data`:

| Field | Required | Description |
|-------|----------|-------------|
| `front` | yes | Front portrait |
| `left_profile` | no | Left profile |
| `right_profile` | no | Right profile |

Response JSON:

```json
{
  "vertices": "<base64 float32>",
  "uvs": "<base64 float32>",
  "indices": "<base64 uint32>",
  "texture": "<base64 png>",
  "vertexCount": 3072,
  "source": "procedural"
}
```

## Frontend wiring

Set in `.env.local`:

```
RECONSTRUCTION_API_URL=http://localhost:8000
```

The Next.js app proxies requests through `/api/reconstruct`.
