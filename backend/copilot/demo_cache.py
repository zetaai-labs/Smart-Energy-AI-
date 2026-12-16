"""Saved answers for the 5 demo questions (plan risk: "LLM API down or slow during demo").

Every good (not degraded) answer to one of DEMO_QUESTIONS is saved to a small JSON file.
If Gemini fails later, the Copilot shows the saved answer, clearly marked with the time it
was saved, instead of the plain SOP fallback.

Fill the cache before the demo (needs GEMINI_API_KEY and the backend database):

    python -m copilot.demo_cache --warm      # ask all 5 questions and save the answers
    python -m copilot.demo_cache --show      # list what is saved
"""
from __future__ import annotations

import argparse
import json
import logging
import re
import threading
from datetime import datetime, timezone
from pathlib import Path

from copilot import config

logger = logging.getLogger("petrosense.copilot")

DEMO_QUESTIONS = [
    "What is happening in the plant right now?",
    "What happened at PL-3 and what should we do?",
    "Which machine is most likely to fail next?",
    "What should I do if a pipeline leak is detected?",
    "How can we reduce energy use?",
]

_lock = threading.Lock()


def cache_file() -> Path:
    return Path(config.DEMO_CACHE_FILE)


def normalize(question: str) -> str:
    return re.sub(r"[^a-z0-9 -]", "", (question or "").lower()).strip()


_KEYS = {normalize(q): q for q in DEMO_QUESTIONS}


def is_demo_question(question: str) -> bool:
    return normalize(question) in _KEYS


def _load() -> dict:
    try:
        return json.loads(cache_file().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def get(question: str) -> dict | None:
    """{'answer', 'sources', 'saved_at'} for a demo question, if one was saved."""
    if not is_demo_question(question):
        return None
    return _load().get(normalize(question))


def save(question: str, answer: str, sources: list[dict]) -> bool:
    if not is_demo_question(question) or not answer.strip():
        return False
    with _lock:
        data = _load()
        data[normalize(question)] = {
            "question": _KEYS[normalize(question)],
            "answer": answer,
            "sources": sources,
            "saved_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        }
        try:
            path = cache_file()
            path.parent.mkdir(parents=True, exist_ok=True)
            tmp = path.with_suffix(".tmp")
            tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
            tmp.replace(path)
        except OSError as exc:  # read-only disk etc.: the chat must still work
            logger.warning("Could not save demo answer: %s", exc)
            return False
    return True


def cached_text(entry: dict, reason: str) -> str:
    saved = entry.get("saved_at", "")[:16].replace("T", " ")
    return (f"⚠ AI model unavailable ({reason}). Showing the answer saved at {saved} UTC; "
            f"live values may have changed since then.\n\n{entry['answer']}")


def warm() -> int:
    """Ask every demo question once and save the good answers. Returns how many were saved."""
    from copilot.agent import chat

    saved = 0
    for q in DEMO_QUESTIONS:
        result = chat(q)
        ok = not result["degraded"]
        print(f"{'saved ' if ok else 'FAILED'}  {q}")
        saved += ok  # chat() already saved it
    return saved


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--warm", action="store_true", help="ask the 5 demo questions and save the answers")
    parser.add_argument("--show", action="store_true", help="list the saved answers")
    args = parser.parse_args()
    if args.warm:
        print(f"{warm()}/{len(DEMO_QUESTIONS)} answers saved to {cache_file()}")
    else:
        data = _load()
        for q in DEMO_QUESTIONS:
            entry = data.get(normalize(q))
            print(f"{entry['saved_at'] if entry else 'not saved':<26} {q}")


if __name__ == "__main__":
    main()
