"""Convertit un modèle YOLO (.pt) de détection de dégâts en fichiers utilisables par l'appli.

Usage :
    pip install ultralytics onnx onnxslim
    python scripts/export_model.py chemin/vers/best.pt

Résultat : public/models/damage.onnx et public/models/damage.json.
Fonctionne avec les modèles YOLOv8 et YOLO11 (détection ou segmentation).
"""
import json
import shutil
import sys
from pathlib import Path

from ultralytics import YOLO

if len(sys.argv) != 2:
    sys.exit(__doc__)

src = Path(sys.argv[1])
model = YOLO(str(src))
onnx_path = Path(model.export(format="onnx", imgsz=640, simplify=True, dynamic=False))

out = Path(__file__).resolve().parent.parent / "public" / "models"
out.mkdir(parents=True, exist_ok=True)
shutil.copy(onnx_path, out / "damage.onnx")
names = [model.names[i] for i in range(len(model.names))]
(out / "damage.json").write_text(json.dumps({"names": names, "imgsz": 640, "source": src.name}, ensure_ascii=False, indent=2))
print(f"OK : {out / 'damage.onnx'} ({(out / 'damage.onnx').stat().st_size // 1024} Ko), classes : {', '.join(names)}")
