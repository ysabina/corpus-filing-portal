"""Immutable raw storage. Files are named by SHA-256, written once and never overwritten.

RAW_STORE=local (default) writes to RAW_DIR. RAW_STORE=blob writes to a private Vercel Blob store;
on Vercel the SDK authenticates with the project's OIDC token, elsewhere with BLOB_READ_WRITE_TOKEN.
"""

from __future__ import annotations

import hashlib
import os
from pathlib import Path
from typing import Protocol

BLOB_PREFIX = "blob:"


class RawStore(Protocol):
    def put(self, digest: str, body: bytes) -> str: ...
    def get(self, ref: str) -> bytes: ...


class LocalStore:
    def __init__(self, root: Path):
        self.root = root

    def put(self, digest: str, body: bytes) -> str:
        self.root.mkdir(parents=True, exist_ok=True)
        path = self.root / f"{digest}.json"
        if not path.exists():
            path.write_bytes(body)
        return str(path)

    def get(self, ref: str) -> bytes:
        return Path(ref).read_bytes()


class BlobStore:
    def __init__(self, client=None):
        if client is None:
            from vercel.blob import sync as client  # official Vercel SDK
        self.c = client

    def put(self, digest: str, body: bytes) -> str:
        name = f"raw/{digest[:2]}/{digest}.json"
        try:
            self.c.put_blob(name, body, access="private", content_type="application/json", allow_overwrite=False)
        except self.c.BlobError as e:
            # write-once: the name is the content hash, so an existing blob already holds these bytes
            if "already exists" not in str(e) and not isinstance(e, self.c.BlobPreconditionFailedError):
                raise
        return BLOB_PREFIX + name

    def get(self, ref: str) -> bytes:
        res = self.c.get_blob(ref.removeprefix(BLOB_PREFIX), access="private")
        return bytes(res.body if hasattr(res, "body") else res.content)


def get_store(raw_dir: Path) -> RawStore:
    return BlobStore() if os.environ.get("RAW_STORE", "local") == "blob" else LocalStore(raw_dir)


def read_verified(store: RawStore, ref: str, sha256: str) -> bytes:
    """Read a raw record and refuse it if its bytes no longer match the stored hash."""
    body = store.get(ref)
    if hashlib.sha256(body).hexdigest() != sha256:
        raise ValueError(f"raw record {ref} does not match its SHA-256")
    return body


def read_record(ref: str, sha256: str) -> bytes:
    """Read by reference: blob refs from Vercel Blob, anything else from local disk."""
    store: RawStore = BlobStore() if ref.startswith(BLOB_PREFIX) else LocalStore(Path(ref).parent)
    return read_verified(store, ref, sha256)
