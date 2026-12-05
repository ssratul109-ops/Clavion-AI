# Security Summary

**Reviewed Files**: 14 (`server.ts`, `server/routes/api.ts`, `server/ai/engine.ts`, `server/ai/config.ts`, `firestore.rules`, `firebase-blueprint.json`, `src/App.tsx`, `src/components/Composer.tsx`, `src/components/MessageItem.tsx`, `src/components/MarkdownRenderer.tsx`, `src/components/MemoryModal.tsx`, `src/components/SettingsModal.tsx`, `src/hooks/useAuth.ts`, `src/lib/clavionStore.ts`)
**Issues Resolved**: 5

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Citation URL Scheme Validation | `firestore.rules` | 112-121 | Stored `citations[].url` validated string length only, without verifying an `http://` or `https://` protocol scheme at the database rule boundary. | Medium | Fixed | Enforced `item.url.matches('^https?://.*')` in `isValidCitationEntry` and synchronized `firebase-blueprint.json`. |
| Unbounded Binary / Disallowed MIME Attachment Handling | `server/routes/api.ts` | 97-168 | Malformed or oversized attachments and active SVG payloads could reach request processing silently instead of returning an explicit client error, and combined binary size across 5 attachments was unchecked. | Medium | Fixed | Added `validateAttachments()` enforcing strict binary MIME allowlisting (blocking binary `image/svg+xml`), base64 verification, 12 MB per-file cap, 16 MB combined binary cap, and 5-item cap with JSON `400` responses; mirrored SVG text-only handling in `src/components/Composer.tsx`. |
| Rate-Limiter Memory Growth & Audio Base64 Validation | `server/routes/api.ts` | 38-63, 342-352 | IP rate-limit buckets grew unbounded across unique client addresses without expired-entry eviction, and `/api/audio/transcribe` did not verify compact base64 character encoding before forwarding. | Low | Fixed | Added expired-bucket eviction when `rateBuckets.size > 250` and enforced base64 character validation on `/api/audio/transcribe`. |
| Missing HTTP Security Headers & Clean API JSON Error Boundary | `server.ts` | 16-45 | Express left `X-Powered-By` enabled, omitted baseline hardening headers, and could emit default HTML error pages on malformed JSON or >25 MB payloads. | Low | Fixed | Disabled `x-powered-by`, added `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`, and added an `/api` error middleware returning structured JSON `400` / `413` / `500` responses. |
| Client Disconnect Resource Cleanup | `server/routes/api.ts` & `server/ai/engine.ts` | 243-286 / 173-209, 590-689 | Closing or aborting an SSE stream from the browser did not reliably propagate an `AbortSignal` into upstream Gemini calls and memory extraction. | Medium | Fixed | Bound `req.on('aborted')` and `res.on('close')` to an `AbortController` passed into `runClavionStream`, `classifyIntent`, `generateContentStream`, and `detectMemoryCandidate`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server/ai/config.ts` | `GEMINI_API_KEY` is read exclusively from `process.env` on the Express backend and never bundled into `dist/`. |
| Markdown & Link Rendering | `src/components/MarkdownRenderer.tsx` & `src/components/MessageItem.tsx` | Markdown renders via `react-markdown` (no raw HTML injection), external links sanitize protocols to `http`/`https` (`sanitizeHref`), and links open with `rel="noopener noreferrer"`. |
| Firestore Access Control | `firestore.rules` | Every collection enforces strict `request.auth.uid` ownership, verified email checks on writes, field allowlists (`hasOnly()`), immutable key checks, parent ownership `get()` on message subcollections, and bounded array/string limits. |
| Frontend Secrets & Storage | `src/App.tsx` & `src/lib/firebase.ts` | Only Firebase public web config is client-side; guest preferences are strictly non-sensitive UI settings (`theme`, `defaultMode`, `voiceName`, `memoryEnabled`, `customInstructions`). |

---

## PoC Verification

### 1. Disallowed Binary SVG Payload Upload
#### Summary
| Field | Value |
|---|---|
| Issue Type | Disallowed active MIME binary attachment |
| Impact | Medium |
| Affected File | `server/routes/api.ts:139-143` |
| Test Scenario | `POST /api/chat/stream` with `attachments: [{ name: "vector.svg", mimeType: "image/svg+xml", size: 120, dataBase64: "PHN2ZyBvbmxvYWQ9ImFsZXJ0KDEpIj48L3N2Zz4=" }]` |

#### How It Was Fixed
Binary attachments (`dataBase64`) are strictly gated against `ALLOWED_ATTACHMENT_MIMES` (`image/png`, `image/jpeg`, `image/webp`, `image/gif`, `application/pdf`), while SVG files selected in the UI are read strictly as plain text (`textContent`) rather than binary image parts.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | JSON payload arrives at `POST /api/chat/stream` (`server/routes/api.ts:174`) | Enters `validateAttachments(body.attachments)` |
| 2 | Normalizes MIME (`image/svg+xml`) and checks `typeof att.dataBase64 === 'string'` (`server/routes/api.ts:139`) | Checks `ALLOWED_ATTACHMENT_MIMES.has('image/svg+xml')` |
| 3 | `ALLOWED_ATTACHMENT_MIMES.has('image/svg+xml')` evaluates `false` (`server/routes/api.ts:140-142`) | Returns HTTP `400` `{ error: "Unsupported attachment format: image/svg+xml" }` |

#### Conclusion
**Fix Verified** - Verified by `tests/api.test.ts` (`rejects binary image/svg+xml attachments to prevent active SVG payload injection`); active SVG binary payloads are rejected before reaching the AI engine.

---

### 2. Combined Oversized Binary Attachment Exhaustion
#### Summary
| Field | Value |
|---|---|
| Issue Type | Request / memory exhaustion via multiple large attachments |
| Impact | Medium |
| Affected File | `server/routes/api.ts:147-154` |
| Test Scenario | `POST /api/chat/stream` with two `9 MB` base64 PDF attachments (`18 MB` combined decoded binary size) |

#### How It Was Fixed
`validateAttachments()` calculates decoded size per file (`12 MB` max) and accumulates `totalBinaryBytes`, rejecting requests whose combined binary attachments exceed `16 MB` (`MAX_TOTAL_BINARY_BYTES`), backed by Express's `25 MB` JSON parser limit and structured `413`/`400` JSON error handler.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/chat/stream` passes `body.attachments` into `validateAttachments()` | Iterates attachment entries |
| 2 | Each `9 MB` PDF passes `MAX_SINGLE_FILE_BYTES` (`12 MB`) and increments `totalBinaryBytes` to `18 MB` (`server/routes/api.ts:151`) | Triggers `totalBinaryBytes > MAX_TOTAL_BINARY_BYTES` check |
| 3 | `server/routes/api.ts:152-154` returns error | Responds HTTP `400` `{ error: "Combined binary attachments exceed the 16 MB request limit." }` |

#### Conclusion
**Fix Verified** - Verified by `tests/api.test.ts` (`rejects single binary attachment exceeding 12 MB` and `rejects combined binary attachments exceeding 16 MB`).

---

### 3. Citation URL Scheme Enforcement in Firestore Rules
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe URL scheme persistence in database rules |
| Impact | Medium |
| Affected File | `firestore.rules:112-121` |
| Test Scenario | Direct Firestore client write creating `/conversations/{cid}/messages/{mid}` with `citations: [{ title: "Test", url: "javascript:alert(1)" }]` |

#### How It Was Fixed
Added `&& item.url.matches('^https?://.*')` to `isValidCitationEntry(item)` alongside `isValidChatMessage` validation and `firebase-blueprint.json` schema pattern synchronicity.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Direct Firestore `create` hits `match /conversations/{conversationId}/messages/{messageId}` (`firestore.rules:271`) | Calls `isValidChatMessage(incoming())` |
| 2 | Evaluates `isValidCitationEntry(data.citations[0])` (`firestore.rules:174`) | Checks `item.url.matches('^https?://.*')` at line `120` |
| 3 | `javascript:alert(1)` fails regex match | Rule evaluates `false` (**PERMISSION_DENIED**) |

#### Conclusion
**Fix Verified** - Unsafe non-HTTP/HTTPS citation URLs are blocked at the Firestore rules boundary as well as in backend extraction and frontend link sanitization.
