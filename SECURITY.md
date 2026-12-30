# Security and limitations

Use synthetic inputs only; do not deploy this reference against real student accounts. No internet-facing server is supplied.

- A trusted server-side identity adapter must verify identity before calling bindVerifiedIdentity. Never bind from user-controlled headers or payload.
- Resolve scope with the authenticated membership registry on every operation; never allow callers to supply storage prefixes or read storage directly. Owner approval does not prove legal guardianship or age.
- Keep the shared knowledge corpus free of private student evidence. Validate provenance and authorized rights at ingestion, not through a keyword score.
- Production requires durable CAS storage, transactional write fencing, secret management, authorization at every route, output review, actual independently attested model calls, retention/deletion/export, audit logging, quotas, and privacy review.
- The single-process example demonstrates conditional updates, not distributed storage transactions. A lease admission check alone does not guarantee atomicity of a later report write.
- Deterministic string flags are defense-in-depth only: not a comprehensive injection detector, DLP product, image scanner, or multilingual safety assessment.
- Reviewer names in the demo are fixture labels, not proof of independent model execution. Marking validity requires verified official sources, handwriting inspection and independent human/AI evidence review.
- No actual email is sent. Production delivery requires recipient authorization, atomic reservation, and independent Sent receipt reconciliation; ambiguous sends must not be blindly repeated.

Report concerns privately through a repository's security reporting feature if configured. Do not include personal student information.
