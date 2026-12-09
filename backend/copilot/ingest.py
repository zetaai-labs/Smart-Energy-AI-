"""Rebuild the Copilot vector index from the SOP Markdown files.

    cd backend
    python -m copilot.ingest

The collection is dropped and rebuilt every time, so edited or deleted documents never
leave stale chunks behind. With ~11 short documents this takes a few seconds.
"""
from __future__ import annotations

import sys
import time
from collections import Counter

from copilot import config, store
from copilot.knowledge import chunk_documents, load_documents


def build_index() -> int:
    started = time.perf_counter()
    docs = load_documents()
    if not docs:
        raise SystemExit(f"No documents found in {config.KNOWLEDGE_BASE_DIR}")

    print(f"Loaded {len(docs)} documents from {config.KNOWLEDGE_BASE_DIR}")
    print(f"Embedding model: {config.EMBEDDING_MODEL} (first run downloads ~130 MB)")
    chunks = chunk_documents(docs, store.token_length)

    client = store.get_client()
    if config.COLLECTION_NAME in [c.name if hasattr(c, "name") else c for c in client.list_collections()]:
        client.delete_collection(config.COLLECTION_NAME)
    collection = store.get_collection(create=True)

    collection.add(
        ids=[c.id for c in chunks],
        documents=[c.text for c in chunks],
        metadatas=[c.metadata for c in chunks],
        embeddings=store.embed_documents([c.text for c in chunks]),
    )

    per_doc = Counter(c.metadata["doc_id"] for c in chunks)
    sizes = [store.token_length(c.text) for c in chunks]
    print()
    print(f"{'doc_id':<11} {'chunks':>6}  owner         source")
    for doc in docs:
        print(f"{doc.doc_id:<11} {per_doc[doc.doc_id]:>6}  {doc.owner:<13} {doc.source}")
    print()
    print(
        f"Stored {collection.count()} chunks in '{config.COLLECTION_NAME}' at {config.CHROMA_DIR}\n"
        f"Chunk size: min {min(sizes)}, avg {sum(sizes) // len(sizes)}, max {max(sizes)} tokens "
        f"(limit {config.CHUNK_SIZE_TOKENS})\n"
        f"Done in {time.perf_counter() - started:.1f}s"
    )
    return len(chunks)


if __name__ == "__main__":
    try:
        build_index()
    except ValueError as exc:  # bad front matter etc. — show the file to fix, not a traceback
        sys.exit(f"Error: {exc}")
