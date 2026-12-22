"""Respaldo de objetos de buckets públicos. Nombres y bytes quedan solo dentro del paquete cifrado."""
import hashlib
import json
import pathlib
import sys
import urllib.parse
import urllib.request

BASE = "https://kqbhqdttygoopuqzayja.supabase.co/storage/v1/object/public/"
def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()
def download(inventory, directory):
    items = json.loads(inventory.read_text())
    folder = directory / "objects"
    folder.mkdir()
    manifest = []
    for i, item in enumerate(items):
        if not item["public"] or item["size"] is None:
            raise ValueError("Un objeto no es público o carece de tamaño; se requiere otro método de respaldo.")
        file = folder / str(i)
        url = BASE + urllib.parse.quote(item["bucket"], safe="") + "/" + urllib.parse.quote(item["name"], safe="/")
        with urllib.request.urlopen(url, timeout=90) as response, file.open("wb") as target:
            for chunk in iter(lambda: response.read(1024 * 1024), b""):
                target.write(chunk)
        if file.stat().st_size != int(item["size"]):
            raise ValueError("El tamaño del objeto no coincide con el inventario.")
        manifest.append({"bucket":item["bucket"],"name":item["name"],"file":"objects/"+str(i),"size":file.stat().st_size,"sha256":digest(file)})
    (directory / "manifest.json").write_text(json.dumps(manifest,ensure_ascii=False),encoding="utf-8")
    print(f"Objetos descargados y cotejados: {len(manifest)}")
def verify(directory):
    manifest = json.loads((directory / "manifest.json").read_text())
    for i,item in enumerate(manifest):
        if item["file"] != "objects/"+str(i):
            raise ValueError("Ruta de objeto inválida.")
        file = directory / item["file"]
        if file.stat().st_size != item["size"] or digest(file) != item["sha256"]:
            raise ValueError("La copia de un objeto no supera la verificación.")
    print(f"Objetos verificados: {len(manifest)}")
if __name__ == "__main__":
    try:
        if sys.argv[1] == "download":
            download(pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3]))
        elif sys.argv[1] == "verify":
            verify(pathlib.Path(sys.argv[2]))
        else:
            raise ValueError("Modo desconocido")
    except Exception:
        # Nunca imprimir URLs, nombres de archivo, tokens ni contenido privado.
        print("Error de copia o comprobación de Storage.", file=sys.stderr)
        sys.exit(1)
