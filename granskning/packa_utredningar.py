"""Skapa den krypterade dokumentsamlingen utifrån en privat JSON-fil.

Kräver paketet cryptography. Kör från projektroten med sökväg till en
fil utanför repot. Exempel på format (PDF-sökväg relativt JSON-filen):
[{"title": "Rubrik", "detail": "Datum · 7 sidor", "file": "underlag.pdf"}]
Original, metadata och lösenord ska stanna utanför versionshanteringen.
"""
import base64
import getpass
import hashlib
import json
import secrets
import sys
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

ROOT = Path(__file__).resolve().parents[1]
HEADER = b"TL01"


def pack(manifest, password):
    if not password:
        raise ValueError("Ange ett lösenord.")
    docs = []
    for doc in json.loads(manifest.read_text(encoding="utf-8")):
        path = (manifest.parent / doc["file"]).resolve()
        data = path.read_bytes()
        if path.is_relative_to(ROOT) or not data.startswith(b"%PDF-"):
            raise ValueError("Använd PDF-original utanför repot.")
        docs.append(dict(title=doc["title"], detail=doc["detail"], file=path.name,
                         pdf=base64.b64encode(data).decode("ascii")))
    if not docs:
        raise ValueError("Dokument saknas.")
    salt, iv = secrets.token_bytes(16), secrets.token_bytes(12)
    key = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 1_200_000, 32)
    return HEADER + salt + iv + AESGCM(key).encrypt(iv, json.dumps(docs).encode(), HEADER)


if __name__ == "__main__":
    source = Path(sys.argv[1]).resolve()
    if source.is_relative_to(ROOT) or not sys.stdin.isatty():
        raise SystemExit("Använd en terminal och en privat lista utanför repot.")
    secret = getpass.getpass("Lösenord: ")
    if secret != getpass.getpass("Upprepa lösenordet: "):
        raise SystemExit("Lösenorden skiljer sig åt.")
    (ROOT / "underlag.dat").write_bytes(pack(source, secret))
