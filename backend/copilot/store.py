"""Embedding model + ChromaDB collection, and the `search()` used by the Copilot.

The embedding model is loaded once per process (first call), not at import time, so
importing this module stays cheap for the API server and tests.
"""
from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache

from copilot import config


class KnowledgeBaseNotReady(RuntimeError):
    pass


@lru_cache(maxsize=1)
def get_model():
    # Quiet Hugging Face log noise (Windows symlink notice, progress bars).
    os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
    os.environ.setdefault("HF_HUB_DISABLE_PROGRESS_BARS", "1")
    os.environ.setdefault("TRANSFORMERS_VERBOSITY", "error")
    import logging

    for name in ("httpx", "httpx2", "huggingface_hub", "sentence_transformers"):
        logging.getLogger(name).setLevel(logging.WARNING)
    from sentence_transformers import SentenceTransformer

    try:  # use the cached copy: no network calls, no "unauthenticated HF Hub" warning
        model = SentenceTransformer(config.EMBEDDING_MODEL, device="cpu", local_files_only=True)
    except Exception:  # first run on this machine: download (~130 MB)
        model = SentenceTransformer(config.EMBEDDING_MODEL, device="cpu")
    model.max_seq_length = 512
    return model


def token_length(text: str) -> int:
    """Token count with the embedding model's own tokenizer (what actually limits input)."""
    return len(get_model().tokenizer.encode(text, add_special_tokens=False))


def embed_documents(texts: list[str]) -> list[list[float]]:
    return get_model().encode(texts, normalize_embeddings=True, batch_size=16, show_progress_bar=False).tolist()


def embed_query(text: str) -> list[float]:
    return get_model().encode(config.QUERY_INSTRUCTION + text, normalize_embeddings=True, show_progress_bar=False).tolist()


@lru_cache(maxsize=1)
def get_client():
    import chromadb  # imported lazily so the API starts even without the copilot extras

    config.CHROMA_DIR.mkdir(parents=True, exist_ok=True)
    return chromadb.PersistentClient(
        path=str(config.CHROMA_DIR),
        settings=chromadb.Settings(anonymized_telemetry=False),
    )


def get_collection(create: bool = False):
    client = get_client()
    if create:
        return client.get_or_create_collection(
            config.COLLECTION_NAME,
            metadata={"hnsw:space": "cosine", "embedding_model": config.EMBEDDING_MODEL},
        )
    try:
        return client.get_collection(config.COLLECTION_NAME)
    except Exception as exc:  # chromadb raises NotFoundError / ValueError depending on version
        raise KnowledgeBaseNotReady(
            "Copilot knowledge base is not built. Run: python -m copilot.ingest"
        ) from exc


def index_size() -> int:
    """Number of chunks in the index, 0 if it has not been built."""
    try:
        return get_collection().count()
    except KnowledgeBaseNotReady:
        return 0


@dataclass
class SearchResult:
    text: str
    doc_id: str
    title: str
    section: str
    source: str
    score: float  # cosine similarity, 1.0 = identical

    def citation(self) -> str:
        return f"{self.doc_id} – {self.title} › {self.section}"


def search(query: str, k: int = 4, asset_id: str | None = None) -> list[SearchResult]:
    """Top-k chunks for a question. `asset_id` limits results to documents that cover
    that asset (documents marked `assets: all` always match)."""
    collection = get_collection()
    result = collection.query(
        query_embeddings=[embed_query(query)],
        n_results=k,
        where={f"asset_{asset_id}": True} if asset_id else None,
        include=["documents", "metadatas", "distances"],
    )
    return [
        SearchResult(
            text=text,
            doc_id=meta["doc_id"],
            title=meta["title"],
            section=meta["section"],
            source=meta["source"],
            score=round(1.0 - distance, 4),
        )
        for text, meta, distance in zip(
            result["documents"][0], result["metadatas"][0], result["distances"][0]
        )
    ]
