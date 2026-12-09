"""Ask the Copilot from the terminal: same engine as POST /api/copilot/chat.
Needs the index (python -m copilot.ingest), GEMINI_API_KEY and DATABASE_URL in backend/.env.

    cd backend
    python -m copilot.ask "What happened at PL-3 and what should we do?"
    python -m copilot.ask "Why is it red?" --asset PL-3
    python -m copilot.ask --explain-alert 12
    python -m copilot.ask --list-models
"""
from __future__ import annotations

import argparse
import json
import sys

from copilot import config
from copilot.llm import LLMNotConfigured, list_models


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):  # Windows terminals: print °C, m³/h, ⚠ safely
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("question", nargs="?")
    parser.add_argument("--asset", help="focus on one asset, e.g. PL-3")
    parser.add_argument("--explain-alert", type=int, metavar="ID", help="explain one alert")
    parser.add_argument("--list-models", action="store_true", help="show Gemini models this key can use")
    args = parser.parse_args()

    try:
        if args.list_models:
            print("\n".join(list_models()))
            return
        if args.explain_alert is not None:
            from copilot.explain import explain_alert

            print(json.dumps(explain_alert(args.explain_alert), indent=2, ensure_ascii=False))
            return
        if not args.question:
            parser.error("give a question, --explain-alert ID or --list-models")

        from copilot.agent import chat_events

        print(f"[{config.GEMINI_MODEL}]\n")
        for event in chat_events(args.question, args.asset):
            if event["type"] == "tool":
                print(f"  · calling {event['name']}({event['args'] or ''})", flush=True)
            elif event["type"] == "token":
                print(event["text"], end="", flush=True)
            elif event["type"] == "done":
                print()
                if event["sources"]:
                    print("\nSources:")
                    for s in event["sources"]:
                        print(f"  [{s['ref']}] {s['doc_id']} – {s['title']} › {s['section']}  ({s['score']:.2f})")
    except LLMNotConfigured as exc:
        sys.exit(f"Error: {exc}")


if __name__ == "__main__":
    main()
