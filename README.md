# FieldCheck — Attendance and Data Quality

Public beta release of a browser-local MEAL attendance-register analyser by Emmanuel Ami-Okhani.

**Live tool:** https://amiokhani1.github.io/fieldcheck/

**Status:** Public beta, validated with synthetic data, not yet a field pilot. Review all records, counting rules and confidentiality before relying on results.

## Workflow

1. Choose organisation-wide annual reporting or a donor/programme cycle, review preparation and confidentiality guidance, then import scanned PDF, JPG or PNG registers locally, extract and verify each page, or import Excel, CSV or TSV files; each worksheet is a selectable source. Paste a table if needed. Download the ideal register template for new activities.
2. Set explicit signature status, planned event days and consistent event ID. Review the detected header row and map only the fields that apply to each source. Supply missing event context at sheet level. Confirm a stable participant ID scheme and classify attendance roles. Optional demographics and custom reporting variables may differ between sheets.
3. Review critical gaps, ID collisions, possible duplicate names, repeated ID/event-date records and unrecognised first-time values. Correct records individually or exclude them while retaining the audit trail.
4. Report annual unique reach (one person per year) or a selected donor/programme cycle (one person per cycle). Filter by location, programme or activity. Download a detailed Excel workbook (unique participant roster, person-event engagement, event and daily summaries, reviewed rows, checks, demographic breakdown, narrative and rules) or sharing summary without participant-level rows, free-text notes or local identifying labels. Standard demographic breakdowns are withheld if any category has fewer than five people or a non-standard value. Review remaining aggregates before sharing; small totals and other reports can still identify people.

Confirmed unique reach is limited to verified stable identifiers in the chosen scope. Primary IDs are authoritative only after user confirmation; a secondary identifier and name matches flag candidates with differing or missing primary IDs for manual verification. No automatic merging, and report possible matches separately. A name match is only a possible duplicate, never proof. Excel-style sequential row numbers are not reliable identifiers. Count an identifier once per event-date, then once across the reporting scope for unique reach. A shared/different name on one identifier makes it unresolved until reviewed. No missing demographics are fabricated; records with unknown fields are retained in audit and marked Not recorded. First observed in uploaded data does not establish first-ever participation.

Scanned registers use local PDF.js and Tesseract.js English OCR. Automatic deskew, ruled table detection and a cell editor aid extraction; handwriting and unclear images can be inaccurate or omit cells/rows. User must count the original attendance rows (including staff and unsigned rows), reconcile the edited row count, and verify each page and date/location/activity metadata before analysis. The audit workbook retains raw OCR for each reviewed source (the PDF itself is not exported). Browser-only limits: 30 MB per PDF/image, 40 pages per session. A synthetic two-page raster PDF is bundled; after review it produces 8 rows, 5 eligible signed attendances, 4 distinct IDs, 1 unsigned participant, 1 staff, and 1 facilitator. The record breakdown is separate from confirmed unique reach. Working data remains in browser memory. Save an explicit encrypted backup (AES-GCM, password-derived key with random salt and IV); restore it to continue adding registers. The backup includes imported rows, mapping, overrides and reporting rules, not original PDF/image files or unimported drafts. No password recovery. Page refresh/reset clears active work. Exports may contain private identifiers, so store them securely. The demo is synthetic. No actual participant data is bundled.

The app uses an original implementation informed by the World Bank DIME field data-quality approach (https://github.com/worldbank/iefieldkit). The workbook/CSV parsing and writing helpers are adapted from Emmanuel's existing EvidenceLab application. No third-party unlicensed source is copied.

Run `node tests.mjs` and `node stress-tests.mjs` (Node 20+). Seventeen synthetic stress scenarios pass, plus additional regression checks. Serve the directory from a local HTTP server for testing (HTTPS or localhost for encryption).


## OCR dependencies
PDF.js reused from EvidenceLab (Apache-2.0; PDFJS-LICENSE.txt); Tesseract.js 6.0.1 and tesseract.js-core 6.0.0 from npm (Apache-2.0; included licences and bundled third-party licence notices). English language data from https://github.com/tesseract-ocr/tessdata_fast, SHA256 before compression 7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2 (Apache-2.0). All assets served same-origin, with no OCR upload or external OCR service.

## Reporting rules (V4)
- Signature Yes/Signed only after original has been checked; unsigned or missing/unrecognised signature never counts. Do not infer signatures from OCR. Conflicting signed/unsigned records for the same person/event-day are withheld until corrected. Similar names across different identifiers raise a review flag without automatic merging. Undated records are surfaced outside the dated totals.
- Count distinct signed dates per person per event. Multi-day events require a consistent event ID, location, activity and planned duration; inconsistent/missing rules are flagged. Default minimum 1/1/2 days for 1/2/3 day events; 4+ requires an explicit rule. Event-specific minimum takes precedence. Incomplete daily coverage is flagged; people below the minimum remain pending when planned dates are absent. Only dates within chosen reporting scope count; an event crossing boundaries may need special review.
- Calendar-year count deduplicates people across qualifying events and programmes. Donor-cycle count matches the selected donor/programme and inclusive date range. Rules/notes for annual and each donor-programme selection are separate for the current browser session; event-specific numeric overrides apply to both when mapped. No permanent server storage.
- Worked synthetic demo: 2026 annual totals 4 unique, 6 person-event participations, 10 verified signed days (9 eligible); Donor A Peace Project December 2026–January 2027 cycle totals 5 unique, 7 eligible person-events. Changing three-day minimum to 3 reduces the training qualified count from 2 to 1.

## Attribution and reuse
Original FieldCheck application by Emmanuel Ami-Okhani. Third-party dependencies retain their own licences and notices in assets/ocr. No general licence for the original application has been granted.
