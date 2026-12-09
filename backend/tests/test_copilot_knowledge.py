"""Knowledge-base loading and chunking. No embedding model or ChromaDB needed:
token length is approximated by word count."""
import pytest

from copilot import config
from copilot.knowledge import chunk_document, chunk_documents, load_documents, parse_document


def words(text: str) -> int:
    return len(text.split())


SAMPLE = """---
doc_id: SOP-T-01
title: Test Procedure
owner: Tester
assets: PL-3, P-101
fault_types: pipeline_leak
---

# Test Procedure

## Purpose

Short purpose text.

## Actions

1. Do the first thing.
2. Do the second thing.
"""


def test_real_knowledge_base_loads():
    docs = load_documents()
    assert 8 <= len(docs) <= 12
    assert len({d.doc_id for d in docs}) == len(docs)
    # Every one of the six demo faults is covered by at least one SOP
    faults = {f for d in docs for f in d.fault_types}
    for fault in ["pipeline_leak", "blockage", "overheating", "high_vibration", "stuck_sensor", "energy_spike"]:
        assert fault in faults, f"no SOP covers {fault}"


def test_real_chunks_fit_budget_and_carry_metadata():
    chunks = chunk_documents(load_documents(), words)
    assert all(words(c.text) <= config.CHUNK_SIZE_TOKENS for c in chunks)
    assert len({c.id for c in chunks}) == len(chunks)
    for c in chunks:
        assert c.metadata["doc_id"] in c.text  # citation visible inside the chunk
        assert all(isinstance(v, (str, int, float, bool)) for v in c.metadata.values())


def test_parse_front_matter_and_sections():
    doc = parse_document(SAMPLE, "sample.md")
    assert doc.doc_id == "SOP-T-01"
    assert doc.assets == ["PL-3", "P-101"]
    chunks = chunk_document(doc, words)
    assert [c.metadata["section"] for c in chunks] == ["Purpose", "Actions"]
    assert chunks[0].text.startswith("Test Procedure (SOP-T-01) > Purpose")
    assert chunks[1].metadata["asset_PL-3"] is True
    assert "asset_C-201" not in chunks[1].metadata


def test_assets_all_expands_to_every_plant_asset():
    doc = parse_document(SAMPLE.replace("PL-3, P-101", "all"), "sample.md")
    assert doc.assets == config.PLANT_ASSETS


def test_long_section_is_split_under_budget():
    long_body = "\n\n".join(f"Paragraph {i} " + "word " * 40 for i in range(30))
    doc = parse_document(SAMPLE.replace("Short purpose text.", long_body), "sample.md")
    chunks = chunk_document(doc, words, chunk_size=120, chunk_overlap=10)
    purpose = [c for c in chunks if c.metadata["section"] == "Purpose"]
    assert len(purpose) > 1
    assert all(words(c.text) <= 120 for c in chunks)


@pytest.mark.parametrize(
    "broken, message",
    [
        (SAMPLE.replace("---\ndoc_id", "doc_id", 1), "front-matter"),
        (SAMPLE.replace("owner: Tester\n", ""), "owner"),
        (SAMPLE.replace("PL-3, P-101", "PL-9"), "unknown asset"),
    ],
)
def test_bad_documents_give_clear_errors(broken, message):
    with pytest.raises(ValueError, match=message):
        parse_document(broken, "sample.md")
