# CBSE-X Examiner — multi-student engineering reference

A public-release candidate extracted and adapted from a parent-led Class 10 practice-exam pilot. This repository is a learning-oriented Agentic RAG reference, not a complete clone of the hosted application and not a CBSE-endorsed examiner.

**Why:** Give families a way to identify gaps in practice papers, understand the basis of marks and focus revision. Demonstrate how a shared, versioned knowledge corpus, independently scoped student workflows, evidence review and reliable processing can fit together.

## Run locally
Requires Node.js 22+; no npm dependencies, API keys, paid services, or network calls.

```sh
npm test
npm run demo
npm run audit
```

The demo uses original fictional text and simulated reviewer results. No real student data, emails, official paper archives, source credentials, deployment bindings, or provider calls. It is not an AI evaluation accuracy benchmark.

## Architecture
```
Trusted identity adapter -> Family enrollment + owner approval -> Student scope
                                                         |
                                      Verified queue event + CAS lease
                                                         |
Shared corpus -> course/year-filtered lexical retrieval -> two blind reviewer passes
                                                         |
                          Independent head adjudication -> private report
                                                         |
                     Guardian-only report visibility + opt-in recipient resolution
```

Five intended course variants: Mathematics Standard (041), Science (086), Social Science (087), Hindi Course B (085), English Communicative (101). No built-in official answer keys. The synthetic sample illustrates retrieval only; it is not an official marking rubric.

| Module | Responsibility |
|---|---|
| src/family.mjs | Adapted multi-student membership, guardian-first consent, scope and authorized recipient resolution |
| src/retrieval.mjs | Adapted Unicode normalization, cached per-year inverted index, BM25 ranking and course / document filtering |
| src/leases.mjs | Adapted atomic claim, heartbeat and generation fence |
| src/adjudication.mjs | Adapted independent-review comparison and head-review validation |
| src/guardrails.mjs | Extracted text flagging and credential-shaped output checks |
| src/memory-store.mjs | New in-memory conditional storage adapter for offline tests only |
| examples/ | Synthetic runnable workflow |
| test/ | Negative isolation, consent, contention and evidence checks |

## What is not included
This clean-room export deliberately omits the production UI, original Git history, deployment configuration, live identity infrastructure, email dispatch, student evidence, purchased or official copyrighted corpus files, answer keys, school schedules, operational contacts and live integrations. The public repository is an engineering reference derived from the multi-student architecture, not a deployable replacement for the private service. Actual OCR/AI inference, official source ingestion, production storage, model identity attestation, delivery receipt ledger, UI, and operational security remain integration work. See docs/ARCHITECTURE.md and SECURITY.md.

## License
Pending the repository owner's approval of a specific open-source license. Copyright is reserved; do not assume permission to redistribute code or third-party material just because the source is visible.
