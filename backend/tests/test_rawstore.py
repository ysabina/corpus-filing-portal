import hashlib

import pytest

from corpus.ingest.rawstore import BLOB_PREFIX, BlobStore, LocalStore, read_verified


class FakeBlob:
    class BlobError(Exception):
        pass

    class BlobPreconditionFailedError(BlobError):
        pass

    def __init__(self):
        self.files: dict[str, bytes] = {}
        self.puts = 0

    def put_blob(self, name, body, *, access, content_type=None, allow_overwrite=False):
        assert access == "private" and allow_overwrite is False
        self.puts += 1
        if name in self.files:
            raise self.BlobError("Vercel Blob: This blob already exists")
        self.files[name] = bytes(body)

    def get_blob(self, name, *, access):
        class R:
            pass
        r = R()
        r.body = self.files[name]
        return r


def test_blob_store_is_write_once_and_private():
    fake = FakeBlob()
    st = BlobStore(fake)
    body = b'{"a":1}'
    d = hashlib.sha256(body).hexdigest()
    ref = st.put(d, body)
    assert ref.startswith(BLOB_PREFIX) and d in ref
    assert st.put(d, body) == ref  # second write is a no-op, never an overwrite
    assert read_verified(st, ref, d) == body


def test_tampered_record_is_refused(tmp_path):
    st = LocalStore(tmp_path)
    body = b'{"x":2}'
    d = hashlib.sha256(body).hexdigest()
    ref = st.put(d, body)
    (tmp_path / f"{d}.json").write_bytes(b'{"x":3}')
    with pytest.raises(ValueError):
        read_verified(st, ref, d)


def test_other_blob_errors_surface():
    fake = FakeBlob()

    def boom(*a, **k):
        raise fake.BlobError("store suspended")
    fake.put_blob = boom
    with pytest.raises(fake.BlobError):
        BlobStore(fake).put("ab" * 32, b"{}")
