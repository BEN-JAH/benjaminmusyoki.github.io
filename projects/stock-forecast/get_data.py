"""Download the Maven Toys practice data from Maven Analytics (public domain)."""
import io
import urllib.request
import zipfile
from pathlib import Path

URL = "https://maven-datasets.s3.amazonaws.com/Maven+Toys/Maven+Toys.zip"
FILES = ("sales.csv", "products.csv", "inventory.csv")

folder = Path(__file__).parent / "data"
folder.mkdir(exist_ok=True)
with urllib.request.urlopen(URL) as reply:
    archive = zipfile.ZipFile(io.BytesIO(reply.read()))
for name in FILES:
    (folder / name).write_bytes(archive.read(f"Maven Toys Data/{name}"))
    print("Saved", folder / name)
