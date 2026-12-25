import json
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from corpus.db import Entity, Fact, SourceRecord
from corpus.ingest.edgar import upsert_entity
from corpus.synthetic.generator import SyntheticParams, generate


def create_synthetic(session: Session, p: SyntheticParams) -> Entity:
    co = generate(p)
    ent = upsert_entity(session, co.cik, co.name, None, None, is_synthetic=True)
    rec = session.scalar(select(SourceRecord).where(SourceRecord.sha256 == co.params_hash))
    if rec is None:
        rec = SourceRecord(source="synthetic", url=f"synthetic://{co.cik}",
                           fetched_at=datetime.now(UTC), sha256=co.params_hash,
                           accession=None, path=json.dumps(p.model_dump()))
        session.add(rec)
        session.flush()
    rows = [dict(entity_id=ent.id, raw_tag=f"synthetic:{f['concept']}", unit="USD",
                 source="synthetic", form="SYNTHETIC", source_record_id=rec.id,
                 concept_map_version="synthetic", **f) for f in co.facts]
    session.execute(insert(Fact).values(rows).on_conflict_do_nothing(constraint="uq_fact_identity"))
    return ent
