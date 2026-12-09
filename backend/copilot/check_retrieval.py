"""Check that the vector index finds the right SOP for realistic operator questions.

    cd backend
    python -m copilot.check_retrieval                 # run the test set
    python -m copilot.check_retrieval -v              # also print top 3 for every question
    python -m copilot.check_retrieval -q "Why is PL-3 red?" [--asset PL-3]

Exit code is 1 if hit@3 is below the target, so it can run in CI after `copilot.ingest`.
"""
from __future__ import annotations

import argparse
import sys

from copilot import store

# (question, acceptable doc_ids). The first doc_id is the best answer; any listed one
# counts as a hit. Add a case whenever the Copilot gives a wrong answer in testing.
TEST_CASES: list[tuple[str, tuple[str, ...]]] = [
    ("What happened at PL-3 and what should we do about the leak?", ("SOP-PL-01",)),
    ("Outlet flow on PL-3 is 12% lower than inlet flow for 14 seconds", ("SOP-PL-01",)),
    ("How do we find where along the pipeline the leak is?", ("SOP-PL-01",)),
    ("Upstream pressure is rising and flow is dropping in PL-2", ("SOP-PL-02",)),
    ("How do I prevent wax build-up in the pipeline?", ("SOP-PL-02", "SOP-HT-01")),
    ("P-101 vibration keeps rising slowly, how do I replace the bearing?", ("SOP-MT-01",)),
    ("What is the vibration limit for the drive motor M-401?", ("SOP-MT-01", "SOP-SF-01")),
    ("What does remaining useful life mean on the maintenance page?", ("SOP-MT-02",)),
    ("Failure probability is 70%, when should I schedule maintenance?", ("SOP-MT-02",)),
    ("Power jumped 20% but flow did not change, is this an energy spike?", ("SOP-EN-01",)),
    ("How can we reduce electricity cost in the plant?", ("SOP-EN-01",)),
    ("A temperature reading has been exactly the same value for two minutes", ("SOP-DQ-01",)),
    ("How do I switch from P-101 to the standby pump?", ("SOP-PU-01",)),
    ("Pump discharge pressure is falling and it sounds like gravel", ("SOP-PU-01",)),
    ("What is the difference between acknowledging and resolving an alert?", ("SOP-AL-01",)),
    ("Who must be called if a critical alert is not acknowledged?", ("SOP-AL-01",)),
    ("H-301 outlet temperature is climbing 2 degrees per minute", ("SOP-HT-01",)),
    ("What is compressor surge and how do I stop it?", ("SOP-CP-01",)),
    ("C-201 discharge pressure is 47 bar, what should I do?", ("SOP-CP-01", "SOP-SF-01")),
    ("What is the critical inlet pressure limit for PL-3?", ("SOP-SF-01",)),
]

# Questions the knowledge base cannot answer. Their top score shows where the Day 3
# RAG chain should draw the "I don't know" line.
OFF_TOPIC = [
    "What is the capital of France?",
    "Write me a poem about the sea",
    "What was the company's revenue last year?",
]

TARGET_HIT_AT_3 = 0.9


def run_test_set(verbose: bool) -> bool:
    hits1 = hits3 = 0
    on_topic_scores: list[float] = []
    print(f"{'':2} {'expected':<10} {'got':<10} {'score':>6}  question")
    for question, expected in TEST_CASES:
        results = store.search(question, k=3)
        top_ids = [r.doc_id for r in results]
        hit1 = top_ids[0] in expected
        hit3 = any(d in expected for d in top_ids)
        hits1 += hit1
        hits3 += hit3
        on_topic_scores.append(results[0].score)
        mark = "OK" if hit1 else ("~ " if hit3 else "XX")
        print(f"{mark} {expected[0]:<10} {top_ids[0]:<10} {results[0].score:>6.3f}  {question}")
        if verbose or not hit3:
            for r in results:
                print(f"{'':6}-> {r.score:.3f}  {r.citation()}")

    n = len(TEST_CASES)
    off_scores = [store.search(q, k=1)[0].score for q in OFF_TOPIC]
    print()
    print(f"hit@1: {hits1}/{n} = {hits1 / n:.0%}")
    print(f"hit@3: {hits3}/{n} = {hits3 / n:.0%}   (target {TARGET_HIT_AT_3:.0%})")
    print(f"Top score, on-topic questions:  min {min(on_topic_scores):.3f}, avg {sum(on_topic_scores) / n:.3f}")
    print(f"Top score, off-topic questions: max {max(off_scores):.3f}  "
          f"-> 'I don't know' threshold should sit between these")
    print("OK = right doc first, ~ = right doc in top 3, XX = miss")
    return hits3 / n >= TARGET_HIT_AT_3


def run_query(question: str, asset_id: str | None, k: int) -> None:
    for r in store.search(question, k=k, asset_id=asset_id):
        print(f"\n[{r.score:.3f}] {r.citation()}  ({r.source})")
        print("-" * 72)
        print(r.text)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("-q", "--query", help="ask one question and print the retrieved chunks")
    parser.add_argument("--asset", help="only documents covering this asset, e.g. PL-3")
    parser.add_argument("-k", type=int, default=3, help="chunks to return for --query")
    parser.add_argument("-v", "--verbose", action="store_true")
    args = parser.parse_args()

    try:
        store.get_collection()
    except Exception:
        sys.exit("No index found. Build it first:  python -m copilot.ingest")

    if args.query:
        run_query(args.query, args.asset, args.k)
    else:
        sys.exit(0 if run_test_set(args.verbose) else 1)


if __name__ == "__main__":
    main()
