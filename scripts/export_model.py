"""Convertit un modèle YOLO (.pt) de détection de dégâts en fichiers utilisables par l'appli.

Usage :
    pip install ultralytics onnx onnxslim
    python scripts/export_model.py chemin/vers/best.pt

Résultat : public/models/damage.onnx et public/models/damage.json.
Fonctionne avec les modèles YOLOv8 et YOLO11 (détection ou segmentation).
"""
import hashlib
import json
import sys
from pathlib import Path

import onnx
from onnx import TensorProto, helper, numpy_helper

OUT = Path(__file__).resolve().parent.parent / "public" / "models"


def halve(model):
    """Range les poids sur 16 bits au lieu de 32 : deux fois moins à télécharger.

    Le téléphone les remet sur 32 bits au chargement et calcule comme avant.
    """
    kept, casts = [], []
    for tensor in model.graph.initializer:
        weights = numpy_helper.to_array(tensor)
        if tensor.data_type != TensorProto.FLOAT or weights.ndim < 3 or weights.size <= 1000:
            kept.append(tensor)
            continue
        half = tensor.name + "_half"
        kept.append(numpy_helper.from_array(weights.astype("float16"), half))
        casts.append(helper.make_node("Cast", [half], [tensor.name], to=TensorProto.FLOAT))
    nodes = list(model.graph.node)
    del model.graph.initializer[:], model.graph.node[:]
    model.graph.initializer.extend(kept)
    model.graph.node.extend(casts + nodes)
    onnx.checker.check_model(model)
    return model


def write(model, names, source):
    data = halve(model).SerializeToString()
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "damage.onnx").write_bytes(data)
    # bytes et version : l'appli annonce la taille, et télécharge à nouveau si le modèle change.
    info = {"names": names, "imgsz": 640, "source": source, "bytes": len(data), "version": hashlib.sha256(data).hexdigest()[:12]}
    (OUT / "damage.json").write_text(json.dumps(info, ensure_ascii=False, indent=2) + "\n")
    print(f"OK : {OUT / 'damage.onnx'} ({len(data) // 1024} Ko), classes : {', '.join(names)}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    from ultralytics import YOLO

    src = Path(sys.argv[1])
    yolo = YOLO(str(src))
    exported = yolo.export(format="onnx", imgsz=640, simplify=True, dynamic=False)
    write(onnx.load(exported), [yolo.names[i] for i in range(len(yolo.names))], src.name)
