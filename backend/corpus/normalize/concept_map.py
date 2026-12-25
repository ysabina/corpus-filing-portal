from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import yaml

MAP_PATH = Path(__file__).with_name("concept_map.yaml")


@dataclass(frozen=True)
class ConceptSpec:
    name: str
    kind: str
    tags: tuple[str, ...]
    sign: int


@dataclass(frozen=True)
class ConceptMap:
    version: str
    concepts: dict[str, ConceptSpec]

    def by_tag(self) -> dict[str, ConceptSpec]:
        return {t: c for c in self.concepts.values() for t in c.tags}

    def priority(self, concept: str, tag: str) -> int:
        return self.concepts[concept].tags.index(tag)


@lru_cache
def load_concept_map(path: Path = MAP_PATH) -> ConceptMap:
    data = yaml.safe_load(path.read_text())
    concepts = {}
    for name, spec in data["concepts"].items():
        if spec["kind"] not in ("duration", "instant"):
            raise ValueError(f"bad kind for {name}")
        concepts[name] = ConceptSpec(name, spec["kind"], tuple(spec["tags"]), int(spec.get("sign", 1)))
    seen: set[str] = set()
    for c in concepts.values():
        dup = seen.intersection(c.tags)
        if dup:
            raise ValueError(f"tag mapped twice: {dup}")
        seen.update(c.tags)
    return ConceptMap(str(data["version"]), concepts)
