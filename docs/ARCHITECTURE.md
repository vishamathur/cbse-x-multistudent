# Multi-student design and integration boundaries

Families are the tenant boundary; a family may contain multiple students. Guardian and student memberships are distinct. A verified account is scoped through membership before any personal report operation. Parents consent first; students join with their nominated identity. Negative tests cover sibling and cross-family scope denial.

In the reference, a corpus record has a stable id, course code, edition/year, document kind, provenance URL, linked status and pages. Index it once per year, reuse it across families, and keep uploaded evidence outside this corpus. The index is lexical/BM25, not a vector database. The retrieval result is a lead, never automatic authority to award marks.

A verified queue event and active lease coordinate the independent passes. The lead owns the lease token and heartbeats; the generation fences writes. A new claim may recover after expiration. Both blind passes must be present and policy-aligned; a separate head reviewer explains disagreements and accounts for omitted rows. Unresolved evidence remains held; do not average independent scores.

Recommended production adapters: verified hosted authentication, durable encrypted private object storage with atomic conditional writes, authorized official source ingestion/versioning, OCR, distinct model invocations, private report store, delivery adapter with deduplication. This reference does not provide them. Do not use real children’s data until a privacy/security review, end-to-end checks and capacity measurements are completed.

No additional provider cost is required for the local tests. Real model inference, hosting, storage and mail service may incur costs; no commercial capacity or marking accuracy claim is made.
