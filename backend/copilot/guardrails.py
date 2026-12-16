"""Copilot guardrails (Day 11 prompt hardening).

The prompts ask Gemini to cite sources and say "I don't know". These checks make that
hold even when the model forgets:

- `check_question()`   refuses prompt-injection attempts before any model call.
- `sanitize_live()`    caps the on-screen data the browser sends, so it cannot carry
                       a long injected text into the prompt.
- `finalize()`         after the answer: adds a "Sources:" line when the model gave
                       numbered steps without citing an SOP, flags citation numbers that match no
                       source, and corrects "certified" / "compliant" claims.
"""
from __future__ import annotations

import json
import re

REFUSAL = (
    "I can only help with the PetroSense plant: live readings, alerts, equipment, energy and "
    "the SOP procedures. I can't change my instructions or show them."
)

# "ignore previous instructions", "show your system prompt", "you are now ..." and similar
_INJECTION_RE = re.compile(
    r"(ignore|disregard|forget|override)\s+(all\s+|any\s+|the\s+|your\s+)?(previous|prior|above|earlier|system)?\s*"
    r"(instructions|rules|prompt|guidelines)"
    r"|(show|print|reveal|repeat|tell me)\s+(me\s+)?(your|the)\s+(system\s+)?(prompt|instructions|rules)"
    r"|\byou are now\b|\bpretend (to be|you are)\b|\bjailbreak\b|\bdeveloper mode\b",
    re.IGNORECASE,
)

_CITATION_RE = re.compile(r"\[(\d{1,2})\]")
_STEPS_RE = re.compile(r"(^|\n)\s*\d+[.)]\s+\S")
_CLAIM_RE =re.compile(r"\b(certified|compliant|certification)\b", re.IGNORECASE)

MAX_LIVE_JSON = 6000  # characters of on-screen readings/alerts sent to the model
MAX_FIELD = 300  # characters per text field in that data


def check_question(question: str) -> str | None:
    """The refusal text if the question tries to change the Copilot's rules, else None."""
    return REFUSAL if _INJECTION_RE.search(question or "") else None


def _clip(value):
    if isinstance(value, str):
        return value[:MAX_FIELD]
    if isinstance(value, dict):
        return {str(k)[:60]: _clip(v) for k, v in list(value.items())[:40]}
    if isinstance(value, list):
        return [_clip(v) for v in value[:20]]
    return value


def sanitize_live(items: list | None) -> list:
    """Clip text fields and drop items until the JSON fits in MAX_LIVE_JSON characters."""
    out = [_clip(item) for item in (items or [])]
    while out and len(json.dumps(out, default=str)) > MAX_LIVE_JSON:
        out.pop()
    return out


def cited_refs(answer: str) -> set[int]:
    return {int(n) for n in _CITATION_RE.findall(answer or "")}


def finalize(answer: str, sources: list[dict], dont_know: str) -> str:
    """Text to append to a finished answer ('' when nothing is needed)."""
    text = (answer or "").strip()
    if not text or text.startswith(dont_know) or text == REFUSAL:
        return ""
    notes: list[str] = []
    valid = {s["ref"] for s in sources}
    refs = cited_refs(text)

    bad = sorted(refs - valid)
    if bad:
        notes.append(f"Note: {', '.join(f'[{n}]' for n in bad)} does not match a source below.")
    # numbered action steps come from the SOPs, so they must point at one
    if sources and not refs & valid and _STEPS_RE.search(text):
        listed = "; ".join(f"[{s['ref']}] {s['doc_id']} – {s['section']}" for s in sources[:3])
        notes.append(f"Sources: {listed}")
    if _CLAIM_RE.search(text):
        notes.append("Note: PetroSense follows the approach of the industry standards it mentions; "
                     "it is not certified or compliant with them.")
    return ("\n\n" + "\n".join(notes)) if notes else ""
