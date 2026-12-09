"""Load SOP Markdown files and split them into chunks for embedding.

Each document is split on its `##` sections first, so a chunk never mixes two topics.
A section longer than the token budget is split again with LangChain's recursive
splitter. Every chunk starts with "<title> > <section>" so it still makes sense when
the retriever returns it on its own.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Iterable

from langchain_text_splitters import RecursiveCharacterTextSplitter

from copilot import config

LengthFn = Callable[[str], int]

_FRONT_MATTER = re.compile(r"\A---\s*\n(.*?)\n---\s*\n", re.DOTALL)
REQUIRED_FIELDS = ("doc_id", "title", "owner", "assets")


@dataclass
class Document:
    doc_id: str
    title: str
    owner: str
    source: str
    assets: list[str]
    fault_types: list[str]
    version: str
    body: str


@dataclass
class Chunk:
    id: str
    text: str
    metadata: dict = field(default_factory=dict)


def _split_list(value: str) -> list[str]:
    return [v.strip() for v in value.split(",") if v.strip()]


def parse_document(text: str, source: str) -> Document:
    match = _FRONT_MATTER.match(text)
    if not match:
        raise ValueError(f"{source}: missing '---' front-matter block at the top")

    meta: dict[str, str] = {}
    for line in match.group(1).splitlines():
        if ":" in line:
            key, value = line.split(":", 1)
            meta[key.strip().lower()] = value.strip()

    missing = [f for f in REQUIRED_FIELDS if not meta.get(f)]
    if missing:
        raise ValueError(f"{source}: front matter is missing {', '.join(missing)}")

    assets = _split_list(meta["assets"])
    if [a.lower() for a in assets] == ["all"]:
        assets = list(config.PLANT_ASSETS)
    unknown = [a for a in assets if a not in config.PLANT_ASSETS]
    if unknown:
        raise ValueError(f"{source}: unknown asset id(s) {unknown}; use {config.PLANT_ASSETS}")

    faults = [f for f in _split_list(meta.get("fault_types", "")) if f.lower() != "none"]

    return Document(
        doc_id=meta["doc_id"],
        title=meta["title"],
        owner=meta["owner"],
        source=source,
        assets=assets,
        fault_types=faults,
        version=meta.get("version", "1.0"),
        body=text[match.end():].strip(),
    )


def load_documents(directory: Path = config.KNOWLEDGE_BASE_DIR) -> list[Document]:
    """Every *.md file in the folder except README.md."""
    docs = [
        parse_document(path.read_text(encoding="utf-8"), path.name)
        for path in sorted(directory.glob("*.md"))
        if path.name.lower() != "readme.md"
    ]
    seen: dict[str, str] = {}
    for doc in docs:
        if doc.doc_id in seen:
            raise ValueError(f"doc_id {doc.doc_id} used by both {seen[doc.doc_id]} and {doc.source}")
        seen[doc.doc_id] = doc.source
    return docs


def split_sections(body: str) -> list[tuple[str, str]]:
    """Split on level-2 headings. Text before the first `##` (the `#` title line and any
    intro) becomes an "Overview" section if it has content beyond the title."""
    sections: list[tuple[str, str]] = []
    heading, lines = "Overview", []
    for line in body.splitlines():
        if line.startswith("## "):
            sections.append((heading, "\n".join(lines).strip()))
            heading, lines = line[3:].strip(), []
        elif line.startswith("# ") and not sections and not lines:
            continue  # document title; already in the chunk prefix
        else:
            lines.append(line)
    sections.append((heading, "\n".join(lines).strip()))
    return [(h, t) for h, t in sections if t]


def chunk_document(
    doc: Document,
    length_fn: LengthFn,
    chunk_size: int = config.CHUNK_SIZE_TOKENS,
    chunk_overlap: int = config.CHUNK_OVERLAP_TOKENS,
) -> list[Chunk]:
    chunks: list[Chunk] = []
    for section, text in split_sections(doc.body):
        prefix = f"{doc.title} ({doc.doc_id}) > {section}\n\n"
        budget = chunk_size - length_fn(prefix)
        if length_fn(text) <= budget:
            pieces = [text]
        else:
            splitter = RecursiveCharacterTextSplitter(
                chunk_size=budget,
                chunk_overlap=min(chunk_overlap, budget // 4),
                length_function=length_fn,
                separators=["\n\n", "\n", ". ", " ", ""],
            )
            pieces = splitter.split_text(text)

        for piece in pieces:
            index = len(chunks)
            metadata = {
                "doc_id": doc.doc_id,
                "title": doc.title,
                "owner": doc.owner,
                "source": doc.source,
                "section": section,
                "version": doc.version,
                "chunk_index": index,
                # Chroma metadata values must be scalars, so lists are stored as text
                # plus one boolean flag per asset for `where={"asset_PL-3": True}` filters.
                "assets": ", ".join(doc.assets),
                "fault_types": ", ".join(doc.fault_types),
                **{f"asset_{a}": True for a in doc.assets},
            }
            chunks.append(Chunk(id=f"{doc.doc_id}::{index}", text=prefix + piece, metadata=metadata))
    return chunks


def chunk_documents(docs: Iterable[Document], length_fn: LengthFn) -> list[Chunk]:
    return [chunk for doc in docs for chunk in chunk_document(doc, length_fn)]
