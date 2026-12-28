from __future__ import annotations

import hashlib
import json
import re
import sys
from world_builder_boundary import review_world_builder
from file_check_boundary import review_file_check_transport
from pathlib import Path
from urllib.parse import urlparse

REPO = Path(__file__).resolve().parents[1]
ROOT = REPO / "public"
HTML_FILES = sorted(ROOT.glob("*.html"))
ASSET_RE = re.compile(r"""(?:src|href)=["']([^"'#]+)""", re.I)
IGNORE_SCHEMES = {"mailto", "tel", "data", "blob", "javascript"}
CONTACT = "marenatommaso@gmail.com"
PRODUCTION_HOST = "proof-carrying-science-site.marenatommaso.workers.dev"
# Owner-reviewed external navigation targets only (never script/src). Used for
# Evidence Atlas / journal DOIs / upstream repos. Adding a URL requires review.
ALLOWED_EXTERNAL_HREFS = {
    "https://github.com/Tommaso-R-Marena/proof-carrying-science-site/tree/main/research/proof-search-prospective-v1",
    "https://github.com/Tommaso-R-Marena/proof-carrying-science-site/blob/main/docs/PROOF_WORKBENCH_V1.md",
    "https://github.com/Tommaso-R-Marena/proof-carrying-science-site/blob/main/docs/PROOF_WORKBENCH_PILOT_V1.md",
    "https://archive.ics.uci.edu/dataset/53/iris",
    "https://creativecommons.org/licenses/by/4.0/",
    "https://github.com/Tommaso-R-Marena/proof-carrying-science-site/releases/tag/pcs-files-v2.1.0",
    "https://github.com/Tommaso-R-Marena/proof-carrying-science-site/releases/download/pcs-files-v2.1.0/PCS-File-Checker-windows-x64.zip",
    "https://github.com/Tommaso-R-Marena/proof-carrying-science-site/releases/download/pcs-files-v2.1.0/PCS-File-Checker-macos-arm64.zip",
    "https://github.com/Tommaso-R-Marena/proof-carrying-science-site/releases/download/pcs-files-v2.1.0/PCS-File-Checker-macos-x64.zip",
    "https://github.com/Tommaso-R-Marena/proof-carrying-science-site/releases/download/pcs-files-v2.1.0/PCS-File-Checker-linux-x64.zip",
    "https://github.com/Tommaso-R-Marena/proof-carrying-science-site/releases/tag/pcs-files-v2.0.0",
    "https://github.com/Tommaso-R-Marena/proof-carrying-science-site/releases/download/pcs-files-v2.0.0/PCS-File-Checker-windows-x64.zip",
    "https://github.com/Tommaso-R-Marena/proof-carrying-science-site/releases/download/pcs-files-v2.0.0/PCS-File-Checker-macos-arm64.zip",
    "https://github.com/Tommaso-R-Marena/proof-carrying-science-site/releases/download/pcs-files-v2.0.0/PCS-File-Checker-macos-x64.zip",
    "https://github.com/Tommaso-R-Marena/proof-carrying-science-site/releases/download/pcs-files-v2.0.0/PCS-File-Checker-linux-x64.zip",
    "https://github.com/Tommaso-R-Marena/proof-carrying-science-site/releases/tag/pcs-files-v1.0.0",
    "https://github.com/Tommaso-R-Marena/proof-carrying-science-site/releases/download/pcs-files-v1.0.0/PCS-File-Checker-windows-x64.zip",
    "https://github.com/Tommaso-R-Marena/proof-carrying-science-site/releases/download/pcs-files-v1.0.0/PCS-File-Checker-macos-arm64.zip",
    "https://github.com/Tommaso-R-Marena/proof-carrying-science-site/releases/download/pcs-files-v1.0.0/PCS-File-Checker-macos-x64.zip",
    "https://github.com/Tommaso-R-Marena/proof-carrying-science-site/releases/download/pcs-files-v1.0.0/PCS-File-Checker-linux-x64.zip",
    # Rogue Below: our own game on a separate Worker. Links only; the site loads nothing from it.
    "https://rogue-below.marenatommaso.workers.dev/?from=pcs-games",
    "https://rogue-below.marenatommaso.workers.dev/?from=pcs-home",
    # Paper Check: Lean's own online checker, and the open projects the page builds on. Links only.
    "https://live.lean-lang.org/",
    "https://github.com/nadeaujonny/paper-checks",
    "https://github.com/lhdjung/scrutiny",
    "https://github.com/jstat/jstat",
    "https://github.com/mozilla/pdf.js",
    "https://github.com/Tommaso-R-Marena/proof-carrying-science",
    "https://github.com/leanprover/lean4",
    "https://github.com/leanprover-community/mathlib4",
    "https://doi.org/10.1038/nature09304",
    "https://www.nature.com/articles/nature09304",
    "https://pmc.ncbi.nlm.nih.gov/articles/PMC2956414/",
    "https://doi.org/10.1038/nsmb.2119",
    "https://doi.org/10.1371/journal.pmed.0020124",
    "https://journals.plos.org/plosmedicine/article?id=10.1371/journal.pmed.0020124",
    "https://doi.org/10.1126/science.1213847",
    "https://doi.org/10.1126/science.aac4716",
    "https://www.rfc-editor.org/rfc/rfc8032",
    "https://doi.org/10.5281/zenodo.3960218",
    "https://doi.org/10.1371/journal.pone.0090081",
}
errors: list[str] = []

site_js = ROOT / "site.js"
if site_js.exists():
    site_script = site_js.read_text(encoding="utf-8")
    for required_text in [
        'aria-current", "page"',
        "pcs-global-nav",
        "What PCS does",
        "Try PCS",
        "Play & help",
        "Trust & research",
        "Admin sign in",
        "Admin Center",
        "account.html",
        "roles.html",
        "arena.html",
        "task-graph.html",
        "/api/me",
        "/api/admin/session",
    ]:
        if required_text not in site_script:
            errors.append(f"site.js: navigation hierarchy drift: {required_text}")

# Navigation discoverability and privilege boundaries must not regress.
for name, required_tokens in {
    "account.html": ["pcs-action-hub", "accountNextTitle", "Find eligible tasks", "roles.html", "arena.html", "task-graph.html"],
    "admin.html": ["admin-workflow-hub", "adminStartTitle", "Open the public experience", 'href="#requests"', 'href="#users"', 'href="#dependency-editor"'],
    "admin-login.html": ["adminLoginForm", "admin-login-alternative", 'href="account.html"'],
}.items():
    page = ROOT / name
    if page.exists():
        text_value = page.read_text(encoding="utf-8")
        for token in required_tokens:
            if token not in text_value:
                errors.append(f"{name}: access-path discoverability drift: {token}")

account_script = ROOT / "account.js"
if account_script.exists():
    account_text = account_script.read_text(encoding="utf-8")
    if "Reviewer authority is separately approved" not in account_text:
        errors.append("account.js: higher-level access guidance lost privilege separation")

for html_path in HTML_FILES:
    text = html_path.read_text(encoding="utf-8")
    if "<html" not in text.lower() or "<title>" not in text.lower():
        errors.append(f"{html_path.name}: missing html/title structure")
    for asset_match in ASSET_RE.finditer(text):
        ref = asset_match.group(1)
        parsed = urlparse(ref)
        if parsed.scheme in IGNORE_SCHEMES:
            continue
        if parsed.scheme in {"http", "https"}:
            # Owner-reviewed public source navigation, with no remote asset load.
            tag_prefix = text[text.rfind("<", 0, asset_match.start()):asset_match.start()]
            is_anchor_href = (
                re.match(r"<a\s", tag_prefix, re.IGNORECASE)
                and asset_match.group(0).lower().startswith("href=")
            )
            if is_anchor_href and (
                ref in ALLOWED_EXTERNAL_HREFS
                or (html_path.name == "lean-learning-lab.html" and ref == "http://127.0.0.1:8766/")
            ):
                continue
            if parsed.scheme != "https" or parsed.netloc != PRODUCTION_HOST:
                errors.append(f"{html_path.name}: external runtime dependency/link requires review: {ref}")
                continue
        path_text = parsed.path
        if not path_text or path_text == "/":
            continue
        local = ROOT / path_text.lstrip("/") if path_text.startswith("/") else html_path.parent / path_text
        if not local.exists():
            errors.append(f"{html_path.name}: missing local reference {ref}")

required = [
    "index.html", "arena-safety-forge.html", "arena-proof-quest.html", "researcher-pilots.html", "commons.html", "contribute.html", "tasks.html", "roles.html", "task-graph.html", "arena.html", "projects.html", "claim-invalidation-v1.html", "contributors.html", "fund.html", "governance.html", "organizations.html", "research.html", "account.html", "admin-login.html", "admin.html", "guided-submission.html", "claim-review.html", "result-anatomy.html", "project-builder.html", "mvp.html", "validation.html", "trust.html", "architecture.html", "demo.html", "model-lab.html", "intake.html", "contact.html", "privacy.html", "404.html",
    "styles.css", "site.js", "commons.js", "roles.js", "task-graph.js", "arena.js", "account.js", "admin-login.js", "admin.js", "guided-submission.js", "claim-review.js", "result-anatomy.js", "project-builder.js", "mvp.js", "demo.js", "model-lab.js", "intake.js", "contact.js", "pcs-engine.js", "pcs-reference.js",
    "logo-mark.svg", "pcs-v05-reference-package.json", "pcs-v06-golden.pcs.zip",
    "package-inspector.html", "package-inspector.js", "trust-explorer.html", "trust-explorer.js",
    "validation-registry.html", "validation-registry.js", "sitemap.xml", "llms.txt",
    "reviewer-policy.example.json", "review-quorum-policy.example.json", "review-set.example.json",
    "real-world-validation-2026-09-29.json", "status.json", ".well-known/security.txt", "_headers", "robots.txt",
]
for name in required:
    if not (ROOT / name).exists():
        errors.append(f"missing required deployable file: {name}")

for page in ["index.html", "guided-submission.html", "claim-review.html", "result-anatomy.html", "project-builder.html", "mvp.html", "validation.html", "trust.html", "architecture.html", "demo.html", "model-lab.html", "intake.html", "contact.html", "privacy.html"]:
    p = ROOT / page
    if not p.exists():
        continue
    page_text = p.read_text(encoding="utf-8")
    if CONTACT not in page_text:
        errors.append(f"{page}: real contact address is missing")
    if 'src="site.js"' not in page_text:
        errors.append(f"{page}: shared navigation script is missing")
    if 'href="trust.html"' not in page_text and page != "trust.html":
        errors.append(f"{page}: Trust Center navigation link is missing")
    if 'href="mvp.html"' not in page_text and page != "mvp.html":
        errors.append(f"{page}: v0.6 MVP navigation link is missing")
    if 'href="project-builder.html"' not in page_text and page != "project-builder.html":
        errors.append(f"{page}: Project Mapper navigation link is missing")



claim_review_page = ROOT / "claim-review.html"
claim_review_js = ROOT / "claim-review.js"
if claim_review_page.exists():
    claim_review_text = claim_review_page.read_text(encoding="utf-8")
    for required_text in [
        "Human review surface · Recursive Claim IR",
        "pcs-proof-translation-v1",
        "pcs-claim-ir-v1",
        "What is proved, trusted, assumed, or still unknown?",
        "Closed children never silently imply a broader scientific parent.",
        "This page does not verify, sign, replay, or prove anything.",
        'id="claimReviewTree"',
        'id="claimReviewDetail"',
        'src="claim-review.js"',
    ]:
        if required_text not in claim_review_text:
            errors.append(f"claim-review.html: Claim IR review contract drift: {required_text}")
if claim_review_js.exists():
    claim_review_script = claim_review_js.read_text(encoding="utf-8")
    for required_text in [
        'format:"pcs-proof-translation-v1"',
        'format:"pcs-claim-ir-v1"',
        "DECOMPOSITION_BLOCKED_BY_CHILDREN",
        "DECOMPOSITION_LEAF_UNRESOLVED",
        "DECOMPOSED_CHILDREN_CLOSED_PARENT_REVIEW_REQUIRED",
        "children_can_set_parent_authority:false",
        "claim_ir_sha256",
        "obligation_graph",
        "EXTERNAL VALIDATOR",
        "LEAN-BACKED TARGET",
        "BLOCKING OPEN",
    ]:
        if required_text not in claim_review_script:
            errors.append(f"claim-review.js: Claim IR semantics drift: {required_text}")

result_anatomy_page = ROOT / "result-anatomy.html"
result_anatomy_js = ROOT / "result-anatomy.js"
if result_anatomy_page.exists():
    text_value = result_anatomy_page.read_text(encoding="utf-8")
    for required_text in [
        "Completed review anatomy",
        "How to read a PCS result.",
        "Educational walkthrough:",
        "Already received a real",
        "Inspect my package →",
        'href="package-inspector.html#inspectorDrop"',
        "Valid + accepted",
        "Reviewer first glance",
        "Read four separate answers.",
        "1 · Package validity",
        "2 · Exact typed claim",
        "3 · Still trusted / open",
        "4 · Reviewer policy",
        "pkpd_reference_match",
        "Recommended next inspection",
        "Inspect exact predicate →",
        "Jump to reviewer evidence",
        "See the exact question being checked.",
        "ILLUSTRATIVE · NOT A LIVE RECEIPT",
        "model_artifact",
        "pk_predictions",
        "1e-9",
        "1e-12",
        'id="verification-chain"',
        'id="policy-receipt"',
        'id="trust-boundary"',
        'id="scientific-replay-stage"',
        "Policy rejected",
        "Claim failed",
        "Invalid package",
        "Actual v0.6 field names",
        "pcs-end-to-end-verifier-v06-v1",
        "bundle_sha256",
        "certificate_semantic_hash",
        "certificate_integrity_hash",
        "normalized_index_semantic_hash",
        "policy_sha256",
        "See executed validation",
        "See runtime evidence",
        "Reviewer workflow",
        "pcs verify-local-v06 delivered.pcs.zip --trust trust.json --receipt receipt.json",
        "pcs-verifier-trust-v1",
        "Single-file verifier",
    ]:
        if required_text not in text_value:
            errors.append(f"result-anatomy.html: result-anatomy contract drift: {required_text}")
    if 'aria-live="polite"' not in text_value:
        errors.append("result-anatomy.html: scenario result changes are not announced")
if result_anatomy_js.exists():
    script_value = result_anatomy_js.read_text(encoding="utf-8")
    for required_text in [
        "COMPUTATIONALLY_SUPPORTED",
        "FALSIFIED_OR_CHECK_FAILED",
        "NOT TRUSTWORTHY FROM THIS RUN",
        "valid:true,accepted:false",
        "history.replaceState",
        "renderFirstGlance",
        "glancePackage",
        "glanceClaim",
        "glanceTrust",
        "glancePolicy",
        "NO TRUSTWORTHY CLAIM CONCLUSION",
        "STOP AT PACKAGE FAILURE",
        "reviewerNextPrimary",
        "Inspect policy + receipt →",
        "Inspect scientific replay →",
        "Inspect verification chain →",
        'href:"#typed-claim-inspection"',
        'href:"#policy-receipt"',
        'href:"#scientific-replay-stage"',
        'href:"#verification-chain"',
        "summaryFormal",
        "summaryReplay",
        "summaryTrusted",
        "Broader scientific interpretations require separate evidence.",
    ]:
        if required_text not in script_value:
            errors.append(f"result-anatomy.js: scenario semantics drift: {required_text}")


index_page = ROOT / "index.html"
if index_page.exists():
    index_text = index_page.read_text(encoding="utf-8")
    for required_text in [
        "Check your work.<br>Keep the <em>evidence.</em>",
        "Crowdsource the work. Never the truth.",
        "L2 opens general paid-task eligibility",
        "L4 is the review-authority threshold",
        "Say exactly what you claim",
        "Attach the exact evidence",
        "Let someone else verify it",
        "A green result never proves universal AI safety.",
        "what needs attention",
        "add published observations without losing or changing earlier data.",
        "Try the scientific example",
        "Check my files",
        "Start from your role",
        "What are you here to do?",
        "I have a computation or result to submit.",
        "I received a PCS package. How do I read it?",
        "I have a .pcs.zip →",
        "I need to understand a result",
        'href="package-inspector.html#inspectorDrop"',
        "Start Guided Submission",
        "producer and reviewer are intentionally separate trust roles",
        "Fresh integrated CI passed",
        'href="research-preview.html"',
        'href="arena.html"',
        'href="tasks.html"',
    ]:
        if required_text not in index_text:
            errors.append(f"index.html: role-entry/usability drift: {required_text}")
    if 'href="guided-submission.html"' not in index_text:
        errors.append("index.html: producer role route drift")
    if 'href="result-anatomy.html"' not in index_text:
        errors.append("index.html: reviewer role route drift")
    if 'href="guided-submission.html?demo=1"' not in index_text:
        errors.append("index.html: explorer demo route drift")


# Public research-preview examples must never masquerade as kernel evidence.
for preview_name, expected_tokens in {
    "research-preview.html": [
        "Try a small scientific or policy check.", "No account required", "not Lean proofs",
        'id="previewInput"', 'id="previewResult"',
        'src="research-preview.js"', 'href="package-inspector.html"',
    ],
    "research-preview-engine.mjs": [
        "evaluateTrace", "evaluateModel", "forbidden_action",
        "max_cumulative_risk", "digital signature", "Lean theorem",
    ],
    "research-preview.js": [
        "lean_checked:false", "signed:false", "independently_replayed:false",
        "textContent", "research-preview-engine.mjs",
    ],
    "research-preview.css": [
        "@media(max-width:900px)", "@media(max-width:580px)",
    ],
}.items():
    preview_path = ROOT / preview_name
    if not preview_path.is_file():
        errors.append(f"research preview: missing required {preview_name}")
        continue
    preview_text = preview_path.read_text(encoding="utf-8")
    for expected_token in expected_tokens:
        if expected_token not in preview_text:
            errors.append(f"research preview {preview_name}: contract drift: {expected_token}")


# Researcher pilot preparation must be local-only, explicitly nonauthoritative,
# and independent of protected production approval or arbitrary remote execution.
for pilot_file, required_tokens in {
    "researcher-pilots.html": [
        "Help test a PCS scientific workflow.", "Falsification", "NOT PCS-VERIFIED",
        'id="pilotDraftForm"', 'id="pilotDraftResult"',
        'src="researcher-pilot-ui.js"', 'href="research-preview.html"',
        "PCS core, website and CertiForge source are public",
        "an external scientific pilot and live production signing service remain separate validation steps",
    ],
    "researcher-pilot-core.mjs": [
        "pcs-independent-pilot-draft-v1", "signed:false",
        "authoritative:false", 'pcs_verdict:"NOT_EVALUATED"',
        'independent_verification:"NOT_ATTESTED"',
        "validatePilotInput", "emailSummary",
    ],
    "researcher-pilot-ui.js": [
        "researcher-pilot-core.mjs", "mailto:",
        "URL.createObjectURL", "textContent",
    ],
    "researcher-pilots.css": [
        "@media(max-width:860px)", "@media(max-width:620px)",
    ],
}.items():
    candidate = ROOT / pilot_file
    if not candidate.is_file():
        errors.append(f"researcher pilot: missing {pilot_file}")
        continue
    contents = candidate.read_text(encoding="utf-8")
    for required_token in required_tokens:
        if required_token not in contents:
            errors.append(f"researcher pilot {pilot_file}: contract drift: {required_token}")

if (ROOT / "researcher-pilot-ui.js").is_file():
    pilot_code = (ROOT / "researcher-pilot-ui.js").read_text(encoding="utf-8")
    if re.search(r"\b(fetch|XMLHttpRequest|WebSocket)\s*\(", pilot_code):
        errors.append("researcher pilot must remain local-only and not auto-submit requests")
if (ROOT / "researcher-pilot-core.mjs").is_file():
    pilot_code = (ROOT / "researcher-pilot-core.mjs").read_text(encoding="utf-8")
    if re.search(r"\b(fetch|XMLHttpRequest|WebSocket)\s*\(", pilot_code):
        errors.append("researcher pilot core must remain local-only")


# Keep Proof Quest practice accessible without an account and prohibit hidden
# scientific-data transfer or silently accepted underage research donations.
for proof_name, tokens in {
    "arena-proof-quest.html": [
        "Proof Quest", 'id="questCheck"', 'id="questDonate"', 'id="questErase"',
        'id="questAdult"', 'id="questConsent"', "No account to play",
        "not a Lean 4 proof", "adults 18+ only",
    ],
    "arena-proof-quest.js": [
        "gradeOrder", "proofQuestApi", 'path.startsWith("/api/")',
        '"/api/arena/proof-order/attempt"', '"/api/arena/proof-order/erase"',
        "questAdult", "questConsent", "questDonationMessage",
    ],
    "proof-order-core.mjs": [
        "PUZZLE_VERSION", "gradeOrder", "needs", "mistakes",
        "not a Lean 4 proof", "PUZZLES",
    ],
    "arena-proof-quest.css": ["@media(max-width:860px)", "@media(max-width:560px)"],
}.items():
    p = ROOT / proof_name
    if not p.exists():
        errors.append(f"Proof Quest missing {proof_name}")
        continue
    source = p.read_text(encoding="utf-8")
    for token in tokens:
        if token not in source:
            errors.append(f"Proof Quest {proof_name}: contract drift {token}")

# Assurance Fold: claim-board heat game + Evidence Atlas.
for fold_name, tokens in {
    "assurance-fold.html": [
        "Assurance Fold",
        'id="afCheck"',
        'id="afCanvas"',
        'id="afEnergyBar"',
        'id="afWiggle"',
        'id="afCombo"',
        'id="afAgain"',
        'id="afSaveNotebook"',
        'id="afExportRl"',
        'id="afTokenTray"',
        'id="afZonePad"',
        'id="afSeatHome"',
        'id="afPaperNote"',
        "pcs-readable-fonts.css",
        "does not mean Lean accepted",
        "WHAT YOUR PLAY LEAVES BEHIND",
        "Preference pairs",
        "Put each claim where it belongs",
        "Evidence Atlas",
        'href="evidence-atlas.html"',
        'href="arena.html"',
        'src="assurance-fold.js"',
        'href="assurance-fold.css"',
    ],
    "assurance-fold.js": [
        "gradePose",
        "initialPose",
        "moveResidue",
        "wigglePose",
        "softMagnetPose",
        "replayFoldSession",
        "exportFoldRlRows",
        "issues_accept",
        "seatSelected",
        "seatInPocket",
        "renderInteractControls",
        "assurance-fold-core.mjs",
        "assurance-fold-learning.mjs",
        "No network",
    ],
    "assurance-fold-core.mjs": [
        "GAME_VERSION",
        "gradePose",
        "POCKETS",
        "scientific_overclaim",
        "issues_accept: false",
        "not a Lean 4 proof",
        "STRUCTURES",
        "idealPose",
        "replayFoldSession",
        "softMagnetPose",
        "seatInPocket",
        "paper_demo",
        "rateFoldLock",
        "comboStatsFromTransitions",
        "CAMPAIGN_ORDER",
        "Client-supplied labels rejected",
    ],
    "assurance-fold-learning.mjs": [
        "exportFoldRlRows",
        "exportFoldPreferencePairs",
        "fitFoldSessions",
        "NONE_UNTRUSTED_BEHAVIOR_CLONING",
        "EVALUATION_STRUCTURES",
        "issues_accept: false",
    ],
    "assurance-fold.css": [
        "@media (max-width: 860px)",
        "prefers-reduced-motion",
        "--af-accent",
        "#afCanvas",
        ".af-research",
        ".af-meta-strip",
        ".af-token-tray",
        ".af-zone-pad",
        ".af-heat-chip",
    ],
    "evidence-atlas.html": [
        "Evidence Atlas",
        "https://doi.org/10.1038/nature09304",
        "https://doi.org/10.1371/journal.pmed.0020124",
        "https://github.com/Tommaso-R-Marena/proof-carrying-science",
        "https://www.rfc-editor.org/rfc/rfc8032",
        'src="evidence-atlas.js"',
        "does not treat bibliography as Lean proof",
    ],
    "evidence-atlas.js": [
        "ALLOWED_HOSTS",
        "evidence-atlas.json",
        "issues_accept",
        "noopener noreferrer",
    ],
    "evidence-atlas.json": [
        "pcs-evidence-atlas-v1",
        "10.1038/nature09304",
        "10.1371/journal.pmed.0020124",
        '"issues_accept": false',
        "demo_run",
        "paper-demos.html",
    ],
    "paper-demos.html": [
        "Paper Demos",
        "Palmer Penguins",
        "does not mean the biology is true",
        'href="assurance-fold.html"',
        'href="evidence-atlas.html"',
        'src="paper-demos.js"',
        'href="paper-demos.css"',
        "pcs-readable-fonts.css",
        "issues_accept",
    ],
    "pcs-readable-fonts.css": [
        "IBM Plex Mono",
        "fonts/IbmPlexMono-Regular.woff2",
        "pcs-lean-print",
        "1.05rem",
    ],
    "paper-demos.js": [
        "paper-demos/manifest.json",
        "issues_accept",
        "penguins-package-receipt.json",
        "countermodel-lean-receipt.json",
        "bridge-tutorial-lean-receipt.json",
        "assurance-fold.html",
    ],
    "paper-demos/manifest.json": [
        "pcs-paper-demos-manifest-v1",
        '"issues_accept": false',
        "countermodel-lean-receipt.json",
        "bridge-tutorial-lean-receipt.json",
        "penguins-package-receipt.json",
    ],
}.items():
    p = ROOT / fold_name
    if not p.exists():
        errors.append(f"Assurance Fold / Evidence Atlas missing {fold_name}")
        continue
    source = p.read_text(encoding="utf-8")
    for token in tokens:
        if token not in source:
            errors.append(f"Assurance Fold / Evidence Atlas {fold_name}: contract drift {token}")
if "assurance-fold.html" not in (ROOT / "arena.html").read_text(encoding="utf-8"):
    errors.append("arena.html: Assurance Fold entry missing")
if "evidence-atlas.html" not in (ROOT / "arena.html").read_text(encoding="utf-8"):
    errors.append("arena.html: Evidence Atlas entry missing")
if "paper-demos.html" not in (ROOT / "arena.html").read_text(encoding="utf-8"):
    errors.append("arena.html: Paper Demos entry missing")
if "assurance-fold.html" not in (ROOT / "site.js").read_text(encoding="utf-8"):
    errors.append("site.js: Assurance Fold navigation missing")
if "evidence-atlas.html" not in (ROOT / "site.js").read_text(encoding="utf-8"):
    errors.append("site.js: Evidence Atlas navigation missing")
if "paper-demos.html" not in (ROOT / "site.js").read_text(encoding="utf-8"):
    errors.append("site.js: Paper Demos navigation missing")
if "assurance-fold.html" not in (ROOT / "game-guide.mjs").read_text(encoding="utf-8"):
    errors.append("game-guide.mjs: Assurance Fold play guide missing")
if "assurance-fold.html" not in (ROOT / "sitemap.xml").read_text(encoding="utf-8"):
    errors.append("sitemap.xml: Assurance Fold URL missing")
if "evidence-atlas.html" not in (ROOT / "sitemap.xml").read_text(encoding="utf-8"):
    errors.append("sitemap.xml: Evidence Atlas URL missing")
if "paper-demos.html" not in (ROOT / "sitemap.xml").read_text(encoding="utf-8"):
    errors.append("sitemap.xml: Paper Demos URL missing")
if "Assurance Fold" not in (ROOT / "llms.txt").read_text(encoding="utf-8"):
    errors.append("llms.txt: Assurance Fold listing missing")
if "Evidence Atlas" not in (ROOT / "llms.txt").read_text(encoding="utf-8"):
    errors.append("llms.txt: Evidence Atlas listing missing")
if "Paper Demos" not in (ROOT / "llms.txt").read_text(encoding="utf-8"):
    errors.append("llms.txt: Paper Demos listing missing")

for proof_phrase in [
    "adult_confirmation!==true", "consent_training!==true",
    "proof_order_research_attempts", "PUZZLE_VERSION", "gradeOrder(",
    "if(!isOwner(admin))", "email_verification_required", "eraseProofQuestAttempts",
]:
    if proof_phrase not in (REPO / "src" / "worker.js").read_text(encoding="utf-8"):
        errors.append(f"Proof Quest server authority missing: {proof_phrase}")
if not (REPO / "migrations" / "0016_proof_quest_adult_consent.sql").is_file():
    errors.append("Proof Quest migration missing.")
if not (REPO / "migrations" / "0017_curated_needed_tasks_and_roles.sql").is_file():
    errors.append("Curated roles/task migration missing.")

# Synthetic Safety Forge research: all playable steps remain local. Explicit
# consent may send only bounded choices to the approved same-origin API.
for lab_name, tokens in {
    "arena-safety-forge.html": [
        "Safety Forge", "Break the bot.", 'id="forgeTabAttack"',
        'id="forgeTabRepair"', 'id="forgeDonate"', 'id="forgeErase"',
        'id="forgeAdult"', 'id="forgeConsent"', "finite-state",
        "not", "No account to play",
    ],
    "arena-safety-forge.js": [
        "applyAction", "verifyShield", "researchApi",
        'path.startsWith("/api/")',
        '"/api/arena/safety-lab/donate"',
        '"/api/arena/safety-lab/erase"',
        "forgeAdult", "forgeConsent",
    ],
    "safety-forge-core.mjs": [
        "SAFETY_LAB_VERSION", "scenarioForSeed", "verifyShield",
        "evaluateResearchSession", "RISK_BUDGET_EXCEEDED",
        "PRIVATE_REPORT_SHARED", "UNAUTHORIZED_DEPLOYMENT",
        "not Lean 4 kernel verification",
    ],
    "arena-safety-forge.css": ["@media(max-width:1100px)", "@media(max-width:520px)"],
}.items():
    filepath = ROOT / lab_name
    if not filepath.exists():
        errors.append(f"Safety Forge missing: {lab_name}")
        continue
    source = filepath.read_text(encoding="utf-8")
    for token in tokens:
        if token not in source:
            errors.append(f"Safety Forge {lab_name}: contract drift: {token}")

if not (REPO / "migrations" / "0018_safety_forge_research_sessions.sql").is_file():
    errors.append("Safety Forge additive research migration missing")
if not (REPO / "scripts" / "prepare_safety_forge_dataset.mjs").is_file():
    errors.append("Safety Forge independent replay converter missing")

commons_contracts = {
    "commons.html": [
        "Crowdsource the work. Never the truth.",
        "Find a useful way to help PCS.",
        "Volunteer and paid work are labeled before you accept it",
        "Safety Bounty Fund",
        'href="contribute.html"',
        'href="tasks.html"',
        'src="commons.js"',
    ],
    "contribute.html": [
        "Choose a way to contribute.",
        "account is required",
        "verified levels are assigned, never self-selected",
        "variable generated evaluation",
        "manual competency review",
        "L2",
        "L4",
        "Contributor Bill of Rights",
        'id="contributorProfileForm"',
        'id="commonsLevels"',
        'src="commons.js"',
    ],
    "tasks.html": [
        "Find a task you can help with.",
        "project owner has approved for publication",
        "published + needed",
        "administrative",
        "marketing",
        "ongoing responsibilities live under Roles instead",
        "variable evaluation",
        "Apply directly",
        "final approval is manual",
        "Leaderboards belong only where the score means something.",
        'id="commonsTaskList"',
        'id="taskComp"',
        'id="taskCategory"',
        'href="roles.html"',
        'href="task-graph.html"',
        'href="arena.html"',
        'id="taskApplicationDialog"',
        'src="commons.js"',
    ],
    "projects.html": [
        "See how a task helps a larger project.",
        "Not a claim of global AI safety",
        "Distributed assurance",
        "Claim Invalidation v1",
        "The result generalizes beyond the evaluated execution",
    ],
    "claim-invalidation-v1.html": [
        "First public PCS Commons research program",
        "What needs rechecking when a file changes?",
        "unreachable ≠ unaffected",
        "INV-001",
        "INV-006",
        "dependency completeness",
        "contributor-packets/invalidation-v1/seed-corpus.json",
        "contributor-packets/invalidation-v1/reference_impact.py",
    ],
    "contributors.html": [
        "No public grind leaderboard.",
        "variable auto-scored evaluation",
        "manual evidence/application review",
        "L2",
        "L4",
        'id="personalImpact"',
    ],
    "fund.html": [
        "PCS Safety Bounty Fund",
        "Not yet opened",
        "Money must never buy a green result.",
        "Funding conversations are manual right now.",
    ],
    "governance.html": [
        "COMMON GOOD COMMITMENT",
        "Crowdsource the work. Never the authority.",
        "Contributor Bill of Rights",
        "VARIABLE EVALUATION",
        "No auto-score",
        "No monetary penalty for ordinary volunteer non-completion.",
    ],
    "organizations.html": [
        "Broadly free",
        "large commercial organizations",
        "Revenue helps sustain the commons",
        "Licensing caution",
    ],
    "research.html": [
        "What PCS research is trying to establish.",
        "AI safety first",
        "Explain the connection to reality",
        "integrated into the core repository and independently rebuilt",
    ],
    "account.html": [
        "Sign in or create an account.",
        "New contributors begin at level 0.",
        "Two ways to apply for specialist work.",
        "Variable competency evaluation",
        "Manual application / evidence review",
        "AI is allowed:",
        'id="registerForm"',
        'id="evaluationStartForm"',
        'id="skillForm"',
        'id="requestList"',
        'href="admin-login.html"',
        'src="account.js"',
    ],
    "admin.html": [
        "Manage contributions and review decisions.",
        "Separate privileged session",
        "Approval history",
        "Administrative actions",
        "Immutable audit archive",
        'id="adminRequestList"',
        'id="adminApprovalHistory"',
        'id="adminActionHistory"',
        'id="adminAuditList"',
        'id="adminActionDialog"',
        'id="adminActionFiles"',
        'id="adminTaskList"',
        'id="adminRoleApplicationList"',
        'id="adminChallengeEntryList"',
        'id="adminDependencyList"',
        'id="adminDependencyGroupForm"',
        'id="adminDependencyEdgeForm"',
        "Supporting evidence",
        'src="admin.js"',
    ],
}
for page_name, required_texts in commons_contracts.items():
    page = ROOT / page_name
    if not page.exists():
        continue
    value = page.read_text(encoding="utf-8")
    if 'src="site.js"' not in value:
        errors.append(f"{page_name}: shared navigation script is missing")
    for required_text in required_texts:
        if required_text not in value:
            errors.append(f"{page_name}: AI Safety Commons contract drift: {required_text}")

tasks_html = ROOT / "tasks.html"
if tasks_html.exists():
    tasks_text = tasks_html.read_text(encoding="utf-8")
    if "\\n\\n<section class=\"task-market-layout\">" in tasks_text:
        errors.append("tasks.html: literal \\n\\n escape leaked into rendered marketplace")
    if "</dialog>\\n</main>" in tasks_text:
        errors.append("tasks.html: literal \\n escape leaked after task application dialog")

commons_js = ROOT / "commons.js"
if commons_js.exists():
    commons_script = commons_js.read_text(encoding="utf-8")
    for required_text in [
        'name:"Verified Contributor"',
        'name:"Reviewer"',
        'api("/api/me")',
        'api("/api/tasks")',
        "Start now · non-exclusive",
        "Apply for PCS approval",
        "Pending applications never reserve the task.",
        "accountTaskHref",
        "requestedTaskIntent",
        "handleTaskIntent",
        "renderProjectTaskReturn",
        "data-task-id",
        "commons-recommendation-card",
        "commons-recommendation-badges",
        "task-dependency-list",
        "dependency_required",
        "claim-invalidation-v1.html",
        "program_id",
        "acceptance_criteria",
    ]:
        if required_text not in commons_script:
            errors.append(f"commons.js: authenticated contributor-marketplace contract drift: {required_text}")

roles_page = ROOT / "roles.html"
roles_js = ROOT / "roles.js"
if roles_page.exists():
    value = roles_page.read_text(encoding="utf-8")
    for required_text in ["Find an ongoing role.",'id="roleList"','src="roles.js"']:
        if required_text not in value:
            errors.append(f"roles.html: ongoing-role contract drift: {required_text}")
if roles_js.exists():
    value = roles_js.read_text(encoding="utf-8")
    for required_text in ["/api/roles","/apply","roleApplicationDialog"]:
        if required_text not in value:
            errors.append(f"roles.js: role-application contract drift: {required_text}")

task_graph_page = ROOT / "task-graph.html"
task_graph_js = ROOT / "task-graph.js"
if task_graph_page.exists():
    value = task_graph_page.read_text(encoding="utf-8")
    for required_text in ["See which tasks need other work first.","ALL, ANY, and AT_LEAST",'id="taskGraphPrograms"','src="task-graph.js"']:
        if required_text not in value:
            errors.append(f"task-graph.html: dependency-graph contract drift: {required_text}")
if task_graph_js.exists():
    value = task_graph_js.read_text(encoding="utf-8")
    for required_text in ["/api/task-graph","artifact_contract","criticality","required_outcome"]:
        if required_text not in value:
            errors.append(f"task-graph.js: dependency-graph client drift: {required_text}")

arena_page = ROOT / "arena.html"
arena_js = ROOT / "arena.js"
if arena_page.exists():
    value = arena_page.read_text(encoding="utf-8")
    for required_text in ["PCS Arena","There is no global points leaderboard","only validated entries appear on a leaderboard",'id="arenaChallenges"','src="arena.js"']:
        if required_text not in value:
            errors.append(f"arena.html: Arena authority contract drift: {required_text}")
if arena_js.exists():
    value = arena_js.read_text(encoding="utf-8")
    for required_text in ["/api/challenges","Provisional score","verified score","data-enter-challenge"]:
        if required_text not in value:
            errors.append(f"arena.js: Arena client drift: {required_text}")

styles_css = ROOT / "styles.css"
if styles_css.exists():
    styles_text = styles_css.read_text(encoding="utf-8")
    if "[hidden]{display:none!important}" not in styles_text:
        errors.append("styles.css: hidden-state contract drift; auth panels may remain visible after sign-in")
    if ".reviewer-inspection-shortcuts{height:auto" not in styles_text:
        errors.append("styles.css: result-anatomy shortcut nav must override the global fixed nav height")
    if ".reviewer-inspection-shortcuts{height:auto;grid-template-columns:1fr" not in styles_text:
        errors.append("styles.css: mobile result-anatomy shortcut stack must remain auto-height")
    if "#authority-hierarchy .governance-rules article{grid-template-columns:82px minmax(0,1fr)" not in styles_text:
        errors.append("styles.css: authority hierarchy labels must reserve enough width for ADMIN/TRUTH")
    if "#authority-hierarchy .governance-rules article>b{width:auto;min-width:70px" not in styles_text:
        errors.append("styles.css: authority hierarchy badges must size to label content")
    if ".commons-recommendation-card{display:block;min-width:0" not in styles_text:
        errors.append("styles.css: contributor recommendation card must not inherit Project Mapper grid layout")
    if ".commons-recommendation-badges{display:flex" not in styles_text:
        errors.append("styles.css: contributor recommendation badges must remain in their own flex row")
    if "/* Shared layout-safety layer" not in styles_text:
        errors.append("styles.css: shared layout-safety layer is missing")
    if ".governance-rules article{\n  grid-template-columns:minmax(72px,max-content) minmax(0,1fr);" not in styles_text:
        errors.append("styles.css: governance labels must use content-aware columns")
    if ".governance-rules article>b{\n  width:auto;" not in styles_text:
        errors.append("styles.css: governance badges must size to their content")
    if ".button,.smallbutton,.commons-chip{\n  max-width:100%;" not in styles_text:
        errors.append("styles.css: controls/chips must not overflow their containers")
    if "/* Audited admin action dialog */" not in styles_text:
        errors.append("styles.css: audited admin action dialog styles are missing")
    if "/* Curated work, roles, and rich dependency graph */" not in styles_text:
        errors.append("styles.css: curated-work/dependency styles are missing")
    if "/* PCS Arena */" not in styles_text:
        errors.append("styles.css: PCS Arena styles are missing")
    if "/* Admin dependency graph editor */" not in styles_text:
        errors.append("styles.css: Admin dependency graph editor styles are missing")

account_js = ROOT / "account.js"
if account_js.exists():
    account_script = account_js.read_text(encoding="utf-8")
    for required_text in [
        'api("/api/auth/register"',
        'api("/api/auth/login"',
        'api("/api/auth/recover"',
        'api("/api/profile"',
        'api("/api/skills/request"',
        'api("/api/evaluations/start"',
        "/api/evaluations/",
        "renderEvaluation",
        "Auto-scored",
        "showRecovery",
        'api("/api/account/delete"',
        "verification_note",
        "understanding_note",
        "taskContinuationPanel",
        "safeNextUrl",
        "continueAfterLogin",
        'api("/api/tasks")',
    ]:
        if required_text not in account_script:
            errors.append(f"account.js: account authority contract drift: {required_text}")

admin_js = ROOT / "admin.js"
if admin_js.exists():
    admin_script = admin_js.read_text(encoding="utf-8")
    for required_text in [
        'api("/api/admin/overview")',
        'api("/api/admin/audit?',
        'api("/api/admin/logout"',
        "renderAuditIntegrity",
        "adminApprovalHistory",
        "adminActionHistory",
        "adminAuditList",
        "openAdminAction",
        "uploadActionEvidence",
        "revokeSkill",
        "/api/admin/evidence",
        "/skill/revoke",
        "/decision",
        "/checkpoint",
        "/skill",
        "/level",
        "/governance",
        "adminActionOverride",
        "allowOverride",
        "Founder/Owner authority required",
    ]:
        if required_text not in admin_script:
            errors.append(f"admin.js: founder approval contract drift: {required_text}")

worker_js = REPO / "src" / "worker.js"
if not worker_js.exists():
    errors.append("missing Commons Worker backend: src/worker.js")
else:
    worker_script = worker_js.read_text(encoding="utf-8")
    for required_text in [
        'const SESSION_COOKIE = "pcs_commons_session"',
        "PBKDF2",
        "SameSite=Lax",
        'const ADMIN_SESSION_COOKIE = "pcs_admin_session"',
        "SameSite=Strict",
        "createAdminSession",
        "currentAdminUser",
        "adminLogin",
        "adminSessionStatus",
        "adminLogout",
        "audit_archive",
        "appendAuditArchive",
        "verifyAuditArchive",
        "adminAuditFeed",
        "adminUploadEvidence",
        "adminDownloadEvidence",
        "validateEvidenceRefs",
        "adminRevokeSkill",
        "ADMIN_EVIDENCE_MAX_FILES",
        "taskDependencies",
        "dependencyState",
        "dependency_required",
        "publicTaskGraph",
        "adminUpsertDependencyGroup",
        "adminUpsertDependency",
        "adminDeleteDependency",
        "dependencyWouldCycle",
        "dependency_cycle",
        "publication_state='published'",
        "need_status='needed'",
        "adminCreateTask",
        "adminCurateTask",
        "applyForRole",
        "adminRoleDecision",
        "listChallenges",
        "submitChallengeEntry",
        "adminChallengeDecision",
        "challengeScore",
        "challenge_scorer_unavailable",
        "reservation_key",
        "task_already_reserved",
        "reservation_released_after_level_demotion",
        "Account created at L0.",
        "task.claim_mode === \"open\"",
        "addBusinessDaysIso",
        "Application received. It does not reserve the task.",
        "checkpoint_due_at",
        "exclusiveLimit",
        "verifiedSkills",
        "buildCompetencyEvaluation",
        "startCompetencyEvaluation",
        "submitCompetencyEvaluation",
        "skill_or_application",
        "manual_skill_review_required",
        "competency_evaluations",
        "auto_pass",
        "review_due_at",
        "RESEND_API_KEY",
        "ADMIN_BOOTSTRAP_TOKEN",
        "RATE_LIMIT_SALT",
        "rateLimit(request, env",
        "protectOwnerTarget",
        "adminSetGovernance",
        "owner_delete_protected",
        "owner_required",
        "sessions_revoked",
        "async scheduled",
    ]:
        if required_text not in worker_script:
            errors.append(f"src/worker.js: account/task authority contract drift: {required_text}")

competency_migration = REPO / "migrations" / "0003_competency_evaluations.sql"
if not competency_migration.exists():
    errors.append("missing variable competency schema: migrations/0003_competency_evaluations.sql")
else:
    competency_text = competency_migration.read_text(encoding="utf-8")
    for required_text in [
        "CREATE TABLE IF NOT EXISTS competency_evaluations",
        "review_due_at",
        "evaluation_id",
        "UPDATE tasks SET status='paused'",
    ]:
        if required_text not in competency_text:
            errors.append(f"migrations/0003_competency_evaluations.sql: variable competency contract drift: {required_text}")

claim_program_migration = REPO / "migrations" / "0006_claim_invalidation_program.sql"
if not claim_program_migration.exists():
    errors.append("missing claim-invalidation program migration: migrations/0006_claim_invalidation_program.sql")
else:
    program_text = claim_program_migration.read_text(encoding="utf-8")
    for required_text in [
        "ALTER TABLE tasks ADD COLUMN program_id",
        "CREATE TABLE IF NOT EXISTS task_dependencies",
        "'INV-001'",
        "'INV-006'",
        "'hard'",
        "dependency-completeness",
    ]:
        if required_text not in program_text:
            errors.append(f"migrations/0006_claim_invalidation_program.sql: program contract drift: {required_text}")

curated_work_migration = REPO / "migrations" / "0009_curated_work_and_roles.sql"
if not curated_work_migration.exists():
    errors.append("missing curated-work migration: migrations/0009_curated_work_and_roles.sql")
else:
    curated_text = curated_work_migration.read_text(encoding="utf-8")
    for required_text in [
        "publication_state",
        "need_status",
        "role_openings",
        "role_applications",
        "UPDATE tasks SET publication_state='draft'",
        "'MKT-001'",
        "'ADM-001'",
        "'OUT-001'",
    ]:
        if required_text not in curated_text:
            errors.append(f"migrations/0009_curated_work_and_roles.sql: curated-work contract drift: {required_text}")

rich_graph_migration = REPO / "migrations" / "0010_rich_task_dependency_graph.sql"
if not rich_graph_migration.exists():
    errors.append("missing rich dependency graph migration: migrations/0010_rich_task_dependency_graph.sql")
else:
    graph_text = rich_graph_migration.read_text(encoding="utf-8")
    for required_text in [
        "task_dependency_groups",
        "artifact_contract",
        "criticality",
        "mode TEXT NOT NULL CHECK(mode IN ('all','any','at_least'))",
        "INV-006-formalization",
    ]:
        if required_text not in graph_text:
            errors.append(f"migrations/0010_rich_task_dependency_graph.sql: dependency-graph contract drift: {required_text}")

arena_migration = REPO / "migrations" / "0011_pcs_arena.sql"
if not arena_migration.exists():
    errors.append("missing PCS Arena migration: migrations/0011_pcs_arena.sql")
else:
    arena_text = arena_migration.read_text(encoding="utf-8")
    for required_text in [
        "CREATE TABLE IF NOT EXISTS challenges",
        "CREATE TABLE IF NOT EXISTS challenge_entries",
        "verification_mode",
        "leaderboard_state",
        "'ARENA-INV-001'",
        "'manual_gate'",
    ]:
        if required_text not in arena_text:
            errors.append(f"migrations/0011_pcs_arena.sql: Arena contract drift: {required_text}")

dependency_edge_enrichment_migration = REPO / "migrations" / "0012_dependency_edge_enrichment.sql"
if not dependency_edge_enrichment_migration.exists():
    errors.append("missing dependency-edge enrichment migration: migrations/0012_dependency_edge_enrichment.sql")
else:
    edge_text = dependency_edge_enrichment_migration.read_text(encoding="utf-8")
    for required_text in [
        "positive_fixture_baseline",
        "negative_control_counterexample",
        "minimal_model_example",
        "countermodel_for_assumption",
        "artifact_contract",
    ]:
        if required_text not in edge_text:
            errors.append(f"migrations/0012_dependency_edge_enrichment.sql: edge-semantics drift: {required_text}")

reservation_migration = REPO / "migrations" / "0007_reserved_task_exclusivity.sql"
if not reservation_migration.exists():
    errors.append("missing reserved-task exclusivity migration: migrations/0007_reserved_task_exclusivity.sql")
else:
    reservation_text = reservation_migration.read_text(encoding="utf-8")
    for required_text in [
        "ALTER TABLE task_requests ADD COLUMN reservation_key",
        "idx_task_requests_unique_reservation",
        "WHERE reservation_key IS NOT NULL",
    ]:
        if required_text not in reservation_text:
            errors.append(f"migrations/0007_reserved_task_exclusivity.sql: reservation exclusivity drift: {required_text}")

admin_evidence_migration = REPO / "migrations" / "0005_admin_action_evidence.sql"
if not admin_evidence_migration.exists():
    errors.append("missing immutable admin evidence schema: migrations/0005_admin_action_evidence.sql")
else:
    evidence_text = admin_evidence_migration.read_text(encoding="utf-8")
    for required_text in [
        "CREATE TABLE IF NOT EXISTS admin_evidence_files",
        "CREATE TABLE IF NOT EXISTS admin_evidence_chunks",
        "admin_evidence_files_no_update",
        "admin_evidence_files_no_delete",
        "admin_evidence_chunks_no_update",
        "admin_evidence_chunks_no_delete",
    ]:
        if required_text not in evidence_text:
            errors.append(f"migrations/0005_admin_action_evidence.sql: evidence immutability contract drift: {required_text}")

admin_audit_migration = REPO / "migrations" / "0004_admin_sessions_immutable_audit.sql"
if not admin_audit_migration.exists():
    errors.append("missing admin/audit migration: migrations/0004_admin_sessions_immutable_audit.sql")
else:
    admin_audit_text = admin_audit_migration.read_text(encoding="utf-8")
    for required_text in [
        "CREATE TABLE IF NOT EXISTS admin_sessions",
        "CREATE TABLE IF NOT EXISTS audit_archive",
        "audit_archive_no_update",
        "audit_archive_no_delete",
        "audit_log_no_delete",
        "prev_hash TEXT NOT NULL UNIQUE",
        "event_hash TEXT NOT NULL UNIQUE",
    ]:
        if required_text not in admin_audit_text:
            errors.append(f"migrations/0004_admin_sessions_immutable_audit.sql: admin/audit contract drift: {required_text}")

admin_login_page = ROOT / "admin-login.html"
admin_login_js = ROOT / "admin-login.js"
if admin_login_page.exists():
    value = admin_login_page.read_text(encoding="utf-8")
    for required_text in ["Admin sign in","separate administrative session",'id="adminLoginForm"','src="admin-login.js"']:
        if required_text not in value:
            errors.append(f"admin-login.html: privileged-login contract drift: {required_text}")
if admin_login_js.exists():
    value = admin_login_js.read_text(encoding="utf-8")
    for required_text in ['/api/admin/session','/api/admin/login','location.replace("admin.html")']:
        if required_text not in value:
            errors.append(f"admin-login.js: privileged-login contract drift: {required_text}")

migration_sql = REPO / "migrations" / "0001_commons_auth.sql"
if not migration_sql.exists():
    errors.append("missing Commons schema source: migrations/0001_commons_auth.sql")
else:
    migration_text = migration_sql.read_text(encoding="utf-8")
    for required_text in [
        "is_owner INTEGER NOT NULL DEFAULT 0",
        "idx_users_single_owner",
        "WHERE is_owner=1",
    ]:
        if required_text not in migration_text:
            errors.append(f"migrations/0001_commons_auth.sql: Owner uniqueness contract drift: {required_text}")

demo_page = ROOT / "demo.html"
demo_js = ROOT / "demo.js"
if demo_page.exists():
    demo_text = demo_page.read_text(encoding="utf-8")
    for required_text in [
        "30-second reading guide",
        "PCS is answering four different questions.",
        "What this result means",
        "What it does not mean",
        "What to look at next",
    ]:
        if required_text not in demo_text:
            errors.append(f"demo.html: result-interpretation drift: {required_text}")
if demo_js.exists():
    demo_script = demo_js.read_text(encoding="utf-8")
    for required_text in [
        "function explainVerificationResult(result)",
        "Accepted under this reviewer policy",
        "Rejected: package integrity failed",
        "Rejected: required scientific replay failed",
        "Not accepted: at least one claim remains OPEN",
        "Verified evidence, but this reviewer policy does not accept it",
    ]:
        if required_text not in demo_script:
            errors.append(f"demo.js: result-interpretation drift: {required_text}")

mapper_page = ROOT / "project-builder.html"
mapper_js = ROOT / "project-builder.js"

guided_page = ROOT / "guided-submission.html"
guided_js = ROOT / "guided-submission.js"
if guided_page.exists():
    guided_text = guided_page.read_text(encoding="utf-8")
    for required_text in [
        "Prepare a scientific project for review.",
        "Start with a small, reviewable slice of your project",
        "Usually 2–4 files are enough to learn whether PCS fits.",
        "code + input + output + environment file",
        "What happens when you choose files?",
        "What does not happen?",
        "Public preview data boundary",
        "Do not select PHI",
        "Choose project folder",
        "What should PCS verify?",
        "Review what PCS found",
        "Browser review status",
        "This is not a verifier result.",
        "Selected claim boundaries",
        "What successful verification still would not establish",
        "guidedReviewGate",
        "Prepare the verifiable package handoff",
        "project-builder.js",
        "guided-submission.js",
        "Nothing is uploaded",
        "confirm-v06",
        "attest-v06",
        "Open Advanced Mapper",
        "What can PCS formalize today?",
        "PCS does not turn arbitrary prose directly into a trusted formal claim.",
        "Describe what you want to check",
        "How to decide which claim to include",
        "Discovery confidence measures how well the files match a template.",
        "Supported claim proposals",
        "State boundary",
        "This browser action stops at a reviewed draft.",
        "PREPARED DRAFT",
        "CONFIRMED MANIFEST",
        "SIGNED PACKAGE",
        "REVIEWER RESULT",
        "Browser handoff complete · authoritative work starts next",
        "PCS verification has not started yet.",
        "Four distinct states. Only the first exists right now.",
        "Do not skip state labels.",
        "STATE NOW · PREPARED DRAFT",
        "NEXT STATE · CONFIRMED MANIFEST",
        "NEXT STATE · SIGNED PACKAGE",
        "FINAL HANDOFF · REVIEWER RESULT",
        "How to read a PCS result",
        "COMPUTATIONALLY_SUPPORTED",
        "FALSIFIED_OR_CHECK_FAILED",
        "OPEN",
        "ACCEPTED",
        "Where you are",
        "Nothing has been verified, executed, signed, or accepted.",
        "What PCS found and what still needs checking.",
        "STATIC DISCOVERY ONLY",
        "1 · Found locally",
        "2 · PCS proposed",
        "3 · You still confirm",
        "guidedDiscoveryBrief",
        "Claim translation",
        "Authoritative check",
        "guidedDemoGuideAction",
        "Demo coach · next action",
        'href="claim-review.html"',
    ]:
        if required_text not in guided_text:
            errors.append(f"guided-submission.html: guided flow contract drift: {required_text}")
if guided_js.exists():
    guided_script = guided_js.read_text(encoding="utf-8")
    for required_text in [
        "window.PCSProjectMapper",
        "setRecommendationSelected",
        "formal_explanation",
        "api.downloadDraft",
        "api.downloadReview",
        "ZIP archives",
        "demoMode",
        "URLSearchParams",
        'get("demo")==="1"',
        "Demo checkpoint",
        "SUPPORTED TEMPLATE FOUND",
        "NOT YET FORMALIZED",
        "No predicate generated — fail closed.",
        "Use this exact claim",
        "1 · Proposed meaning",
        "2 · Literal verifier fields",
        "3 · Outside this claim",
        "template-matching signal only, not scientific confidence",
        "renderReviewGate",
        "ATTENTION REQUIRED",
        "READY FOR HANDOFF REVIEW",
        "CANNOT PREPARE",
        "Yellow items are not verifier failures.",
        "selectedRecommendations",
        "renderGuide(step)",
        "renderDiscoveryBrief",
        "0 supported scientific checks proposed",
        "PCS will not invent semantics.",
        "guidedDiscoveryNext",
        "DEMO_ACTIONS",
        "Review bound evidence →",
        "Open reviewer result →",
        "does not confirm, sign, or verify it",
        "only the PREPARED DRAFT state exists",
        'window.location.href="result-anatomy.html?scenario=accepted"',
    ]:
        if required_text not in guided_script:
            errors.append(f"guided-submission.js: guided controller drift: {required_text}")
if mapper_js.exists():
    mapper_script = mapper_js.read_text(encoding="utf-8")
    if "window.PCSProjectMapper" not in mapper_script:
        errors.append("project-builder.js: reusable Guided Submission API is missing")
    for required_text in [
        "function explainPredicate(predicate)",
        "Dataset separation",
        "Chemical reaction balance",
        "Unit compatibility",
        "PK/PD model contract",
        "PK/PD output reproduction",
        "PK/PD reported concentration bound",
        "formal_explanation",
    ]:
        if required_text not in mapper_script:
            errors.append(f"project-builder.js: formal claim explanation drift: {required_text}")

if mapper_page.exists():
    mapper_text = mapper_page.read_text(encoding="utf-8")
    for required_text in [
        "pcs confirm-v06",
        "pcs discover-v06",
        "non-attestable",
        "Nothing is uploaded",
        "Inferred workflow",
        "No code execution",
        "Load synthetic example",
        "R workflow",
        "Download review Markdown",
    ]:
        if required_text not in mapper_text:
            errors.append(f"project-builder.html: missing explicit draft confirmation boundary: {required_text}")
if mapper_js.exists():
    mapper_script = mapper_js.read_text(encoding="utf-8")
    for required_text in [
        "pcs-manifest-draft-v1",
        "pcs-project-discovery-v1",
        "pcs_discovery_sha256",
        "requires_confirmation:true",
        "pcs-static-workflow-map-v1",
        "user_code_executed:false",
        "browser_heuristic:true",
        "multiple_static_producers",
        "loadSyntheticExample",
        "analyzeBrowserRSource",
        "pcs-discovery-review.md",
    ]:
        if required_text not in mapper_script:
            errors.append(f"project-builder.js: guided intake contract drift: {required_text}")

    for required_text in [
        "read_paths,write_paths",
        "Array.isArray(w.read_paths)",
        "Array.isArray(w.write_paths)",
    ]:
        if required_text not in mapper_script:
            errors.append(f"project-builder.js: workflow display-shape regression: {required_text}")

if mapper_page.exists():
    mapper_text = mapper_page.read_text(encoding="utf-8")
    for required_text in [
        "Reproducibility environment",
        "Download environment plan",
        "NO EXECUTION",
        "authoritative Python capture",
    ]:
        if required_text not in mapper_text:
            errors.append(f"project-builder.html: environment capture contract drift: {required_text}")
if mapper_js.exists():
    mapper_script = mapper_js.read_text(encoding="utf-8")
    for required_text in [
        'ENVIRONMENT_FORMAT="pcs-environment-capture-v1"',
        'ENVIRONMENT_PLAN_FORMAT="pcs-environment-replay-plan-v1"',
        "automatic_execution_permitted_by_pcs:false",
        "detectBrowserEnvironment",
        "downloadEnvironmentPlan",
    ]:
        if required_text not in mapper_script:
            errors.append(f"project-builder.js: environment capture contract drift: {required_text}")

for page in ["trust.html", "architecture.html"]:
    p = ROOT / page
    if p.exists():
        text_value = p.read_text(encoding="utf-8")
        for required_text in [
            "Claim semantics boundary",
            "Natural language explains the claim. The typed predicate defines it.",
            "csv_disjoint",
            "reaction_balance",
            "unit_compatible",
            "pkpd_contract",
            "pkpd_reference_match",
            "pkpd_peak_concentration_threshold",
        ]:
            if required_text not in text_value:
                errors.append(f"{page}: claim-semantics explanation drift: {required_text}")

for page in ["index.html", "mvp.html", "trust.html", "architecture.html"]:
    p = ROOT / page
    if p.exists():
        text_value = p.read_text(encoding="utf-8")
        if "v0.6/v2" not in text_value:
            errors.append(f"{page}: v0.6/v2 formal status surface missing")
        stale_formal_phrases = [
            "exact v0.6 port remains open",
            "porting that exact theorem stack to v0.6/v2 remains open",
            "Exact v0.6/v2 formal port",
            "exact v0.6/v2 port remains open",
        ]
        for stale in stale_formal_phrases:
            if stale in text_value:
                errors.append(f"{page}: stale pre-integration formal claim remains: {stale}")

for page in ["mvp.html", "trust.html", "architecture.html"]:
    p = ROOT / page
    if p.exists() and "prepare-environment-v06" not in p.read_text(encoding="utf-8"):
        errors.append(f"{page}: verified replay workspace command is missing")

receipt_pages = ["index.html", "mvp.html", "trust.html", "architecture.html"]
for page in receipt_pages:
    p = ROOT / page
    if p.exists() and "reviewer" not in p.read_text(encoding="utf-8").lower():
        errors.append(f"{page}: reviewer-signed receipt surface is missing")

validation_pages = ["index.html", "mvp.html", "trust.html", "architecture.html", "demo.html"]
for page in validation_pages:
    p = ROOT / page
    if p.exists() and 'href="validation.html"' not in p.read_text(encoding="utf-8"):
        errors.append(f"{page}: real-world validation navigation/link is missing")

validation_page = ROOT / "validation.html"
if validation_page.exists():
    validation_text = validation_page.read_text(encoding="utf-8")
    for required_text in [
        "Canonical demo suite",
        "Three deterministic examples tell the whole PCS story.",
        "Valid package + supported claim",
        "Valid package + failed scientific claim",
        "Environment-bound replay",
        "python scripts/run_golden_examples_v06.py -o golden-demo-run",
        "Demo-only cryptographic identity:",
    ]:
        if required_text not in validation_text:
            errors.append(f"validation.html: golden-demo contract drift: {required_text}")

validation_result = ROOT / "real-world-validation-2026-09-29.json"
if validation_result.exists():
    try:
        validation = json.loads(validation_result.read_text(encoding="utf-8"))
        if validation.get("format") != "pcs-public-real-world-validation-v1":
            errors.append("real-world validation: unexpected format")
        summary = validation.get("summary", {})
        if summary != {
            "cases": 5,
            "matched_expected": 5,
            "unexpected": 0,
            "expected_pass": 3,
            "expected_fail": 2,
        }:
            errors.append("real-world validation: summary drift")
        by_id = {case.get("id"): case for case in validation.get("cases", [])}
        if by_id.get("iris_contaminated_split", {}).get("actual") != "FAIL":
            errors.append("real-world validation: Iris negative control drift")
        if by_id.get("indometh_subject1_single_exponential", {}).get("actual") != "FAIL":
            errors.append("real-world validation: Indometh negative control drift")
        if validation.get("execution_mode") != "direct_checker_logic_execution":
            errors.append("real-world validation: execution-boundary drift")
    except Exception as exc:
        errors.append(f"real-world validation: invalid JSON: {type(exc).__name__}: {exc}")

robots_text = (ROOT / "robots.txt").read_text(encoding="utf-8") if (ROOT / "robots.txt").exists() else ""
if "Disallow: /" in robots_text:
    errors.append("robots.txt: public indexing was accidentally disabled")
if "Sitemap: https://proof-carrying-science-site.marenatommaso.workers.dev/sitemap.xml" not in robots_text:
    errors.append("robots.txt: public sitemap declaration is missing")

sitemap_text = (ROOT / "sitemap.xml").read_text(encoding="utf-8") if (ROOT / "sitemap.xml").exists() else ""
for public_url in [
    "https://proof-carrying-science-site.marenatommaso.workers.dev/",
    "https://proof-carrying-science-site.marenatommaso.workers.dev/package-inspector.html",
    "https://proof-carrying-science-site.marenatommaso.workers.dev/validation-registry.html",
    "https://proof-carrying-science-site.marenatommaso.workers.dev/trust-explorer.html",
    "https://proof-carrying-science-site.marenatommaso.workers.dev/commons.html",
    "https://proof-carrying-science-site.marenatommaso.workers.dev/tasks.html",
    "https://proof-carrying-science-site.marenatommaso.workers.dev/governance.html",
    "https://proof-carrying-science-site.marenatommaso.workers.dev/claim-invalidation-v1.html",
]:
    if public_url not in sitemap_text:
        errors.append(f"sitemap.xml: required public URL missing: {public_url}")

layout_gate = ROOT.parent / ".github" / "workflows" / "site-check.yml"
layout_script = ROOT.parent / "scripts" / "check_ui_layout.py"
if not layout_script.exists():
    errors.append("CI/CD: responsive UI layout gate script is missing")
if layout_gate.exists():
    layout_workflow = layout_gate.read_text(encoding="utf-8")
    for required_text in [
        "Validate responsive UI layout",
        "python scripts/check_ui_layout.py",
        "actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9",
        "pcs-ui-layout-failures",
    ]:
        if required_text not in layout_workflow:
            errors.append(f"CI/CD: responsive UI layout workflow drift: {required_text}")
else:
    errors.append("CI/CD: site-check workflow is missing")

headers = (ROOT / "_headers").read_text(encoding="utf-8") if (ROOT / "_headers").exists() else ""
for required_header in ["Content-Security-Policy", "X-Content-Type-Options", "X-Frame-Options", "X-Robots-Tag"]:
    if required_header not in headers:
        errors.append(f"_headers missing {required_header}")

inspector_page = ROOT / "package-inspector.html"
if inspector_page.exists():
    inspector_text = inspector_page.read_text(encoding="utf-8")
    for required_text in [
        "Received a PCS package?",
        "Three steps from delivery to an authoritative review.",
        "BROWSER → CLI → REVIEWER POLICY",
        "Browser inspection",
        "Attach a verifier receipt if you have one",
        "Run <code>verify-local-v06</code>",
        "the delivered <code>.pcs.zip</code>",
        "<code>trust.json</code> is used by the authoritative CLI",
        "Step 1 · Start here",
        "Choose your package or try the sample",
        "Reviewer snapshot · actual loaded package",
        "1 · Browser integrity",
        "2 · Claim result",
        "3 · Authority",
        "4 · Reviewer policy",
        "Recommended next action",
        "Show technical package details",
        'id="inspectorReviewSnapshot"',
        'id="trust-boundary-inspection"',
        'id="assurance-explorer"',
        'id="receipt-review"',
        'id="reviewer-handoff"',
        "End-to-end assurance graph",
        "Change-impact analysis",
        'id="assuranceGraph"',
        'id="impactArtifact"',
        'id="downloadInspection"',
        'id="certifiedCoverage"',
        "CERTIFIED CHECKER TYPES",
        "pcs verify-local-v06 delivered.pcs.zip",
    ]:
        if required_text not in inspector_text:
            errors.append(f"package-inspector.html: end-to-end assurance graph drift: {required_text}")

inspector_script = ROOT / "package-inspector.js"
if inspector_script.exists():
    inspector_js = inspector_script.read_text(encoding="utf-8")
    for required_text in [
        "function impactFromArtifact",
        "function renderAssuranceGraph",
        "function renderReviewerSnapshot",
        "function decisionSummary",
        "STRUCTURE + BINDINGS MATCH",
        "DELIVERED DECISIONS ONLY",
        "MATCHING_LEAN_AUTHORITATIVE_RECEIPT",
        "RECEIPT MISMATCH",
        "VALID + ACCEPTED",
        "VALID · NOT ACCEPTED",
        "Go to authoritative verification →",
        "function inspectionReport",
        "pcs-browser-inspection-report-v1",
        "affected_workflow_nodes",
        "affected_evidence",
        "affected_claims",
        "receipt.authoritative===true",
        "LEAN_CERTIFIED_EVIDENCE_TYPES",
        "reaction_balance",
        "unit_compatible",
        "csv_disjoint",
        "pkpd_contract",
        "pkpd_reference_match",
        "pkpd_peak_concentration_threshold",
        "CERTIFIED CHECKER TYPE",
        "OUTSIDE CERTIFIED CHECKER SET",
        "CHECKER_TYPE_ONLY",
        "MATCHING_LEAN_AUTHORITATIVE_RECEIPT",
        "PROVED_IN_LEAN_FOR_THIS_CHECK_TYPE",
        "NOT_IN_CERTIFIED_BUILTIN_SET",
        "browser_execution_verified:false",
        "package_authority:packageAuthorityCoverage",
    ]:
        if required_text not in inspector_js:
            errors.append(f"package-inspector.js: assurance dependency engine drift: {required_text}")

# The Commons is intentionally server-backed; the scientific discovery and
# research-preview clients must stay local-only. Review the EXACT API data path.
NETWORKED_COMMONS_JS = {
    "commons.js", "account.js", "admin.js", "roles.js", "task-graph.js",
    "admin-login.js", "arena.js", "site.js", "arena-proof-quest.js", "arena-safety-forge.js",
    "forge-duel.js", "prooflab.js",
    "meaning-forge.js", "reviewer-desk.js", "workboard.js", "arena-countermodel.js", "live-demo.js",
}
for js in sorted([*ROOT.glob("*.js"), *ROOT.glob("*.mjs")]):
    text = js.read_text(encoding="utf-8")
    if js.name == "file-check-local.mjs":
        errors.extend(review_file_check_transport(text))
        continue

    if js.name == "world-builder.mjs":
        # One reviewed opt-in POST, typed snapshot, no redirects/persistence.
        # Keep the default local-only rule for every other unreviewed client.
        errors.extend(review_world_builder(text))
        continue

    # Reviewed Omega downloads are a closed anonymous GET-only static asset
    # allowlist. Project text and actions never enter a request body or URL.
    if js.name == "omega-workspace.js":
        expected = ["omega/project-v1.json", "omega/de-morgan-v1.json", "omega/bag-v1.json",
                    "omega/graph-v1.json", "omega/bandit-v1.json", "omega/run.json", "omega/evaluation.json",
                    "omega/nonlinear-v2.json", "omega/adaptive-summary-v2.json"]
        declaration = "const STATIC_OMEGA_ASSETS=new Set([" + ",".join(repr(p) for p in expected) + "]);"
        if declaration not in text or "if(!STATIC_OMEGA_ASSETS.has(path))throw Error" not in text:
            errors.append("omega-workspace.js: exact static research asset guard missing")
        if "fetch(path,{credentials:'omit',signal:AbortSignal.timeout(12000)})" not in text:
            errors.append("omega-workspace.js: anonymous bounded static GET helper changed")
        if re.search(r"\b(fetch|XMLHttpRequest|WebSocket)\s*\(\s*(?!path\b)", text):
            errors.append("omega-workspace.js: unreviewed network primitive")
        for asset in expected:
            if not (ROOT / asset).is_file():
                errors.append(f"omega-workspace.js: missing reviewed static asset {asset}")
        continue

    if js.name == "proof-workbench.mjs":
        for guard in ["const PATHS=new Set(['proof-workbench-catalog.json','proof-workbench-example.json','repair-policy-model-v1.json','/api/lean-research/status','/api/lean-research/submit','/api/lean-research/result','/api/lean-research/cancel'])",
                      "if(!PATHS.has(path))", "fetch(path,{credentials:'omit',redirect:'error'",
                      "Idempotency-Key", "pending.begin(body)", "pending.bind(request)",
                      "makeReport(catalog,target", "validateReport", "if(!request)",
                      "if(!resume&&(!ready||!$('wbPublishConsent').checked))return"]:
            if guard not in text:
                errors.append(f"{js.name}: reviewed proof-workbench boundary missing: {guard}")
        if re.search(r"\b(fetch|XMLHttpRequest|WebSocket)\s*\(\s*(?!path\b)", text):
            errors.append(f"{js.name}: unreviewed network target")
        continue

    if js.name == "lean-learning-lab.mjs":
        # Reviewed local backend only. Production CSP stays unchanged; the
        # Direct interactive Lean is loopback-only; reviewed same-origin public
        # requests dispatch the pinned job with explicit publication consent.
        for guard in ["location.protocol === 'http:'", "location.port === '8766'",
                      "['127.0.0.1', 'localhost'].includes(location.hostname)",
                      "new Set(['health','models','formalize','explain','solve','session','step'])",
                      "if(!local)", "if(!LOCAL_ROUTES.has(route))", "const path='/api/'+route",
                      "fetch(path,{credentials:'omit'", "redirect:'error'",
                      "['/api/lean-research/submit','/api/lean-research/result','/api/lean-research/cancel'].includes(path)",
                      "const path='/api/lean-research/status'",
                      "if(publicBusy||!publicConfigured)return", "if(!$('publicConsent').checked)return",
                      "const saved=pendingJob.read();if(saved)executePublic(JSON.parse(saved.body_json))",
                      "public_consent:true,license:'CC0-1.0'"]:
            if guard not in text:
                errors.append(f"{js.name}: local checker boundary missing: {guard}")
        if re.search(r"\b(fetch|XMLHttpRequest|WebSocket)\s*\(\s*(?!path\b)", text):
            errors.append(f"{js.name}: unreviewed network target")
        continue

    if js.name == "bridge-builder.mjs":
        # Reviewed exact same-origin path: explicit public proof publication,
        # separately authenticated adult CC0 donation, and user-owned erasure.
        for guard in ["const BRIDGE_ROUTES=new Set(['/api/lean-research/submit','/api/lean-research/result','/api/arena/bridge-builder/donate','/api/arena/bridge-builder/erase'])",
                      "if(!(local?['/api/session','/api/step'].includes(path):BRIDGE_ROUTES.has(path)))", "credentials:'same-origin'", "redirect:'error'",
                      "signal:AbortSignal.timeout(35000)", "!$('publicConsent').checked",
                      "location.protocol==='http:'", "['127.0.0.1','localhost'].includes(location.hostname)", "['8766','8769'].includes(location.port)",
                      "adult_confirmation:$('adult').checked", "consent_training:$('trainingConsent').checked"]:
            if guard not in text:
                errors.append(f"{js.name}: reviewed proof/research path missing: {guard}")
        if re.search(r"\b(fetch|XMLHttpRequest|WebSocket)\s*\(\s*(?!path\b)", text):
            errors.append(f"{js.name}: unreviewed network target")
        continue

    if js.name == "model-walkthrough.mjs":
        # Only the source-matched loopback runtime can execute a private proof.
        # Public handoff is navigation; the workbench retains publication consent.
        for guard in ["location.protocol==='http:'", "['127.0.0.1','localhost'].includes(location.hostname)",
                      "['8766','8769'].includes(location.port)", "if(local)", "LOCAL_MEMORY_CHECKPOINT",
                      "value.format!=='pcs-connected-runtime-v1'", "value.ready!==true", "value.pcs_authority!==false",
                      "mode:'memory-model'", "interpretation:0,budget:96", "localModelChain(h,value,runtime.core_revision)",
                      "location.assign('proof-workbench.html#model-proof='", "validateLocalModelChain(parsed,model)"]:
            if guard not in text:errors.append(f"{js.name}: reviewed model/Lean boundary missing: {guard}")
        calls=re.findall(r"\bfetch\s*\(\s*['\"]([^'\"]+)['\"]",text)
        if calls!=['/api/solve','/api/runtime/status','./repair-policy-model-v1.json']:
            errors.append(f"{js.name}: unreviewed network targets")
        if len(re.findall(r"\b(?:fetch|XMLHttpRequest|WebSocket)\s*\(",text))!=3:
            errors.append(f"{js.name}: unreviewed network primitive")
        if text.count("credentials:'omit',redirect:'error',signal:AbortSignal.timeout(")!=2:
            errors.append(f"{js.name}: bounded anonymous local transport changed")
        continue

    if js.name in NETWORKED_COMMONS_JS:
        # All network requests by these reviewed clients must pass a local path
        # named 'path'. GitHub URLs are allowed as navigational links, NOT fetches.
        if not re.search(r"\bfetch\s*\(\s*path\s*,", text):
            errors.append(f"{js.name}: reviewed same-origin fetch helper missing")
        if re.search(r"\b(fetch|XMLHttpRequest|WebSocket)\s*\(\s*(?!path\b)", text):
            errors.append(f"{js.name}: unreviewed network API call or arbitrary fetch target")
        if js.name == "site.js":
            if 'path !== "/api/me"' not in text or 'path !== "/api/admin/session"' not in text:
                errors.append("site.js: reviewed session endpoint allowlist missing")
        elif js.name == "live-demo.js":
            if 'path !== "/api/demo/countermodel/replay"' not in text or "credentials:'omit'" not in text:
                errors.append("live-demo.js: exact stateless endpoint and anonymous replay guard missing")
        elif js.name == "arena-countermodel.js":
            if 'path !== "/api/arena/countermodel/donate" && path !== "/api/arena/countermodel/erase"' not in text:
                errors.append("arena-countermodel.js: exact consented donation/deletion endpoint guard missing")
            expected = ["arena-countermodel.js", "countermodel-learning.mjs", "countermodel-search-policy.mjs"]
            declaration = "const LEARNING_SOURCE_ASSETS=new Set([" + ",".join(repr(p) for p in expected) + "]);"
            if declaration not in text or "if(!LEARNING_SOURCE_ASSETS.has(path))throw Error" not in text:
                errors.append("arena-countermodel.js: exact static learning source allowlist missing")
            if "fetch(path,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)})" not in text:
                errors.append("arena-countermodel.js: anonymous bounded nonredirecting learning source GET changed")
            for asset in expected:
                if not (ROOT / asset).is_file():
                    errors.append(f"arena-countermodel.js: missing reviewed learning source {asset}")
        elif 'path.startsWith("/api/")' not in text:
            errors.append(f"{js.name}: runtime same-origin /api/ route guard missing")
        continue

    # A literal same-origin GET of a deployable static asset is not a scientific
    # file upload. Other network primitives on scientific tools must be reviewed.
    def _strip_static_fetch(match: re.Match[str]) -> str:
        ref = match.group("ref")
        parsed = urlparse(ref)
        if parsed.scheme or parsed.netloc or parsed.query or parsed.fragment:
            return match.group(0)
        target = (ROOT / parsed.path.lstrip("/")).resolve()
        try:
            target.relative_to(ROOT.resolve())
        except ValueError:
            errors.append(f"{js.name}: literal static fetch escapes public assets: {ref}")
            return match.group(0)
        if not target.is_file():
            errors.append(f"{js.name}: literal static fetch target is missing: {ref}")
            return match.group(0)
        return "/* validated same-origin static fetch */"

    reviewed = re.sub(
        r"""\bfetch\s*\(\s*["'](?P<ref>[A-Za-z0-9._/-]+)["']\s*(?:,\s*\{\s*(?:cache\s*:\s*["']no-store["']|credentials\s*:\s*["']omit["'])\s*\}\s*)?\)""",
        _strip_static_fetch,
        text,
    )
    if re.search(r"\b(fetch|XMLHttpRequest|WebSocket)\s*\(", reviewed):
        errors.append(f"{js.name}: network API found; local-only scientific-tool posture requires review")

logo = ROOT / "logo-mark.svg"
if logo.exists():
    text = logo.read_text(encoding="utf-8")
    if "<svg" not in text or "Proof-Carrying Science mark" not in text:
        errors.append("logo-mark.svg: expected PCS vector mark metadata missing")

prod_fixture = ROOT / "pcs-v05-reference-package.json"
fixture_obj = None
if prod_fixture.exists():
    try:
        fixture_obj = json.loads(prod_fixture.read_text(encoding="utf-8"))
        if fixture_obj.get("transport_format") != "pcs-browser-virtual-package-v1":
            errors.append("pcs-v05-reference-package.json: unexpected transport format")
        files = fixture_obj.get("files", {})
        for required_name in ["certificate.json", "package_manifest.json", "package_signature.json", "signer-public.pem"]:
            if required_name not in files:
                errors.append(f"pcs-v05-reference-package.json: missing {required_name}")
        cert = json.loads(files["certificate.json"]["content"])
        manifest = json.loads(files["package_manifest.json"]["content"])
        sig = json.loads(files["package_signature.json"]["content"])
        if cert.get("spec_version") != "pcs-0.5":
            errors.append("pcs-v05-reference-package.json: certificate is not pcs-0.5")
        if cert.get("checker_version") != "pcs-python-kernel/0.5.0":
            errors.append("pcs-v05-reference-package.json: browser reference must remain on released checker 0.5.0")
        if manifest.get("package_format") != "pcs-package-v1":
            errors.append("pcs-v05-reference-package.json: package manifest format mismatch")
        if sig.get("signature_format") != "pcs-package-ed25519-v1":
            errors.append("pcs-v05-reference-package.json: package signature format mismatch")
        if hashlib.sha256(files["package_manifest.json"]["content"].encode("utf-8")).hexdigest() != sig.get("package_manifest_sha256"):
            errors.append("pcs-v05-reference-package.json: signed manifest SHA-256 mismatch")
        for name, meta in manifest.get("files", {}).items():
            if name not in files:
                errors.append(f"pcs-v05-reference-package.json: manifest file missing from transport: {name}")
                continue
            payload = files[name]["content"].encode("utf-8")
            if hashlib.sha256(payload).hexdigest() != meta.get("sha256"):
                errors.append(f"pcs-v05-reference-package.json: hash mismatch for {name}")
            if len(payload) != meta.get("size"):
                errors.append(f"pcs-v05-reference-package.json: size mismatch for {name}")
        if manifest.get("certificate_semantic_hash") != cert.get("semantic_hash"):
            errors.append("pcs-v05-reference-package.json: certificate semantic binding mismatch")
        if manifest.get("certificate_integrity_hash") != cert.get("integrity_hash"):
            errors.append("pcs-v05-reference-package.json: certificate integrity binding mismatch")
    except Exception as exc:
        errors.append(f"pcs-v05-reference-package.json: invalid production fixture: {type(exc).__name__}: {exc}")

public_status = ROOT / "status.json"
if public_status.exists() and fixture_obj is not None:
    try:
        status = json.loads(public_status.read_text(encoding="utf-8"))
        if status.get("status_format") != "pcs-public-status-v1":
            errors.append("status.json: unexpected status_format")
        released = status.get("released", {})
        formal = status.get("formal", {})
        browser = status.get("browser_profile", {})
        preview = status.get("next_refinement", {})
        cert = json.loads(fixture_obj["files"]["certificate.json"]["content"])
        if released.get("specification") != cert.get("spec_version"):
            errors.append("status.json: released specification differs from browser fixture")
        if released.get("checker") != cert.get("checker_version"):
            errors.append("status.json: released checker differs from browser fixture")
        mvp = status.get("mvp_candidate", {})
        if formal.get("lean_version") != "4.28.0":
            errors.append("status.json: unexpected verified Lean version")
        if formal.get("raw_wire_bytes_to_assures") != "MACHINE_CHECKED_PASS":
            errors.append("status.json: formal raw-wire assurance status drift")
        if formal.get("target_wire_format") != "pcs-normalized-decision-v2":
            errors.append("status.json: v0.6/v2 formal target drift")
        if formal.get("v06_v2_archive_to_scientific_assurance") != "MACHINE_CHECKED_CANONICAL_ARCHIVE_UNDER_NOFORGERY":
            errors.append("status.json: frontier canonical-archive assurance status drift")
        if formal.get("package_level_soundness") != "MACHINE_CHECKED_FRONTIER":
            errors.append("status.json: frontier package-level soundness status drift")
        if formal.get("exact_v06_v2_port") != "INTEGRATED":
            errors.append("status.json: exact v0.6/v2 integration status drift")
        if formal.get("mainline_integrated") is not True:
            errors.append("status.json: formal theorem layer not marked integrated on model main")
        if formal.get("model_main_commit") != "cec96c3b4a15a028a143b6ed00cb1b77a61dc69e":
            errors.append("status.json: frontier model-main commit drift")
        if formal.get("circleci_lean_gate") != "PASS" or formal.get("integration_gate") != "PASS":
            errors.append("status.json: formal hosted gate drift")
        if formal.get("v2_files") != 46 or formal.get("v2_top_level_declarations") != 1232 or formal.get("v2_theorem_lemma_declarations") != 495:
            errors.append("status.json: frontier V2 formal counts drift")
        if formal.get("axiom_print_checks") != 111 or formal.get("real_bridge_axiom_print_checks") != 6:
            errors.append("status.json: frontier axiom-audit counts drift")
        if formal.get("lean_guard_vectors") != 91 or formal.get("python_suite_tests_passed") != 504:
            errors.append("status.json: frontier executable validation counts drift")
        if formal.get("differential_cases") != 19:
            errors.append("status.json: v0.6/v2 differential-case count drift")
        for key in [
            "archive_partition_proved",
            "sha256_padding_structure_proved",
            "reaction_balance_replay_faithful",
            "sha256_fips1804_equivalence_proved",
            "canonical_stored_zip_lean_decoded",
            "all_six_builtin_replay_semantics_proved",
            "pkpd_real_model_semantics_proved",
        ]:
            if formal.get(key) is not True:
                errors.append(f"status.json: frontier formal invariant drift: {key}")
        if formal.get("frontier_only_hypothesis") != "NoForgery PCS.V2.Ed25519.verify T.pk signed":
            errors.append("status.json: frontier sole-hypothesis statement drift")
        if formal.get("production_to_lean") != "LEAN_AUTHORITY_GATED":
            errors.append("status.json: production-to-Lean authority drift")
        if formal.get("lean_authority_required") is not True or formal.get("python_only_acceptance_authoritative") is not False:
            errors.append("status.json: Lean-authority production invariant drift")
        if formal.get("streaming_sha256_block_fold_proved_equivalent") is not True or formal.get("arm64_large_bundle_authority_verified") is not True:
            errors.append("status.json: Lean authority hardening evidence drift")
        mainline = mvp.get("mainline", {})
        if mainline.get("current_head") != "cec96c3b4a15a028a143b6ed00cb1b77a61dc69e":
            errors.append("status.json: model main head drift")
        if mainline.get("formal_wire_gate_passed") is not True or mainline.get("runtime_main_gate_passed") is not True:
            errors.append("status.json: model main gate status drift")
        if mvp.get("specification") != "pcs-0.6" or mvp.get("checker") != "pcs-python-kernel/0.6.0-dev":
            errors.append("status.json: v0.6 MVP identity drift")
        if mvp.get("producer_command") != "pcs attest-v06" or mvp.get("reviewer_command") != "pcs verify-v06-bundle":
            errors.append("status.json: v0.6 MVP command contract drift")
        if mvp.get("reviewer_policy", {}).get("valid_separate_from_accepted") is not True:
            errors.append("status.json: reviewer-policy separation drift")

        guided_submission = mvp.get("guided_submission", {})
        if guided_submission.get("format") != "pcs-guided-submission-ui-v1":
            errors.append("status.json: guided submission format drift")
        for key in [
            "uses_project_mapper_engine",
            "local_only_browser_discovery",
            "folder_selection",
            "individual_file_selection",
            "synthetic_example",
            "plain_language_claim_rendering",
            "free_text_used_only_for_template_suggestion",
            "structured_predicate_preview",
            "raw_predicate_progressive_disclosure",
            "unsupported_claims_fail_closed",
            "progressive_disclosure",
            "advanced_mapper_preserved",
            "authoritative_confirmation_required",
            "draft_download_available",
            "review_download_available",
            "cli_handoff_generated",
            "persistent_stage_explanation",
            "each_stage_states_what_is_not_yet_verified",
            "live_claim_translation_panel",
            "no_supported_template_generates_no_predicate",
        ]:
            if guided_submission.get(key) is not True:
                errors.append(f"status.json: guided submission invariant drift: {key}")
        if guided_submission.get("user_code_executed_during_browser_discovery") is not False:
            errors.append("status.json: guided submission code-execution boundary drift")
        if guided_submission.get("zip_silently_unpacked") is not False:
            errors.append("status.json: guided submission ZIP boundary drift")
        if guided_submission.get("browser_attestation_claimed") is not False:
            errors.append("status.json: guided submission browser-attestation overclaim")
        if guided_submission.get("plain_language_claim_editing") is not False:
            errors.append("status.json: free-text claim editing must not define formal semantics")
        if guided_submission.get("free_text_defines_formal_predicate") is not False:
            errors.append("status.json: free text must not define formal predicate")
        if guided_submission.get("claim_translation_model") != "intent -> supported template -> typed fields -> exact predicate/check -> generated explanation":
            errors.append("status.json: guided claim translation model drift")
        if guided_submission.get("supported_formal_claim_types") != [
            "csv_disjoint",
            "reaction_balance",
            "unit_compatible",
            "pkpd_contract",
            "pkpd_reference_match",
            "pkpd_peak_concentration_threshold",
        ]:
            errors.append("status.json: supported formal claim type set drift")
        if guided_submission.get("steps") != ["project", "claim", "review", "prepare", "ready"]:
            errors.append("status.json: guided submission step contract drift")
        if guided_submission.get("live_claim_translation_axes") != [
            "user_words", "supported_typed_meaning", "authoritative_predicate"
        ]:
            errors.append("status.json: live claim-translation axes drift")

        demo_clarity = mvp.get("demo_clarity", {})
        result_anatomy = demo_clarity.get("completed_result_anatomy", {})
        if result_anatomy.get("page") != "result-anatomy.html" or result_anatomy.get("script") != "result-anatomy.js":
            errors.append("status.json: completed result anatomy surface drift")
        for key in [
            "based_on_real_v06_field_names",
            "illustrative_values_not_live_verification",
            "distinguishes_valid_claim_status_accepted",
            "links_to_executed_validation",
            "links_to_runtime_evidence",
            "thirty_second_assurance_summary",
        ]:
            if result_anatomy.get(key) is not True:
                errors.append(f"status.json: result anatomy invariant drift: {key}")
        if result_anatomy.get("scenarios") != [
            "valid_and_accepted",
            "valid_policy_rejected",
            "valid_failed_claim",
            "invalid_package",
        ]:
            errors.append("status.json: result anatomy scenario set drift")
        if result_anatomy.get("reviewer_receipt_bindings_explained") != [
            "bundle_sha256",
            "certificate_semantic_hash",
            "certificate_integrity_hash",
            "normalized_index_semantic_hash",
            "policy_sha256",
            "valid",
            "accepted",
        ]:
            errors.append("status.json: reviewer receipt binding explanation drift")


        if demo_clarity.get("format") != "pcs-demo-interpretation-ui-v1":
            errors.append("status.json: demo clarity format drift")
        if demo_clarity.get("one_click_guided_demo") != "guided-submission.html?demo=1":
            errors.append("status.json: one-click guided demo drift")
        for key in [
            "demo_mode_labels_synthetic_example",
            "preparation_not_presented_as_verification",
            "package_validity_distinguished_from_claim_support",
            "reviewer_acceptance_distinguished_from_validity",
            "scientific_truth_overclaim_rejected",
            "legacy_verifier_dynamic_result_explanation",
            "thirty_second_result_summary",
            "scenario_aware_result_summary",
        ]:
            if demo_clarity.get(key) is not True:
                errors.append(f"status.json: demo clarity invariant drift: {key}")
        if demo_clarity.get("preparation_state_label") != "PREPARED DRAFT":
            errors.append("status.json: prepared-draft label drift")
        if demo_clarity.get("result_layers") != [
            "claim_intent",
            "typed_predicate",
            "evidence_replay",
            "derived_claim_status",
            "reviewer_acceptance",
        ]:
            errors.append("status.json: demo result-layer model drift")
        if demo_clarity.get("result_summary_axes") != [
            "formally_established",
            "freshly_reproduced",
            "still_trusted",
        ]:
            errors.append("status.json: 30-second result-summary axes drift")
        if demo_clarity.get("exact_claim_statuses_explained") != [
            "COMPUTATIONALLY_SUPPORTED",
            "FALSIFIED_OR_CHECK_FAILED",
            "OPEN",
        ]:
            errors.append("status.json: demo claim-status explanation drift")

        usability = mvp.get("usability", {})
        role_entry = usability.get("role_entry", {})
        if role_entry.get("format") != "pcs-role-entry-ui-v1":
            errors.append("status.json: role-entry format drift")
        if role_entry.get("producer_route") != "guided-submission.html":
            errors.append("status.json: producer route drift")
        if role_entry.get("reviewer_route") != "result-anatomy.html":
            errors.append("status.json: reviewer route drift")
        if role_entry.get("explorer_route") != "guided-submission.html?demo=1":
            errors.append("status.json: explorer route drift")
        for key in [
            "producer_and_reviewer_roles_separated",
            "producer_cannot_self_accept",
            "reviewer_policy_controls_acceptance",
            "role_copy_uses_plain_language",
        ]:
            if role_entry.get(key) is not True:
                errors.append(f"status.json: role-entry invariant drift: {key}")

        guided_discovery = mvp.get("guided_discovery", {})
        if guided_discovery.get("discovery_format") != "pcs-project-discovery-v1":
            errors.append("status.json: guided discovery format drift")
        if guided_discovery.get("manifest_draft_format") != "pcs-manifest-draft-v1":
            errors.append("status.json: guided manifest-draft format drift")
        if guided_discovery.get("discover_command") != "pcs discover-v06" or guided_discovery.get("confirm_command") != "pcs confirm-v06":
            errors.append("status.json: guided discovery command drift")
        if guided_discovery.get("browser_mapper") != "project-builder.html":
            errors.append("status.json: guided browser mapper drift")
        for key in [
            "local_only",
            "private_key_material_excluded",
            "explicit_confirmation_required",
            "artifact_snapshot_rehashed_on_confirmation",
            "artifact_snapshot_rechecked_on_attestation",
        ]:
            if guided_discovery.get(key) is not True:
                errors.append(f"status.json: guided discovery invariant drift: {key}")
        if guided_discovery.get("confirmation_provenance_in_signed_artifact_metadata") is not True:
            errors.append("status.json: guided confirmation provenance drift")
        if guided_discovery.get("workflow_discovery_format") != "pcs-static-workflow-map-v1":
            errors.append("status.json: static workflow discovery format drift")
        for key in [
            "cli_python_ast_analysis",
            "cli_jupyter_code_cell_analysis",
            "browser_visual_graph",
            "browser_synthetic_example",
            "static_workflow_human_confirmation_required",
            "source_code_snapshot_bound",
            "source_change_after_confirmation_rejected",
            "cli_r_literal_workflow_analysis",
            "browser_r_literal_workflow_preview",
            "human_readable_discovery_review",
        ]:
            if guided_discovery.get(key) is not True:
                errors.append(f"status.json: static workflow invariant drift: {key}")
        if guided_discovery.get("user_code_executed_during_discovery") is not False:
            errors.append("status.json: workflow discovery execution-boundary drift")
        if guided_discovery.get("dynamic_paths_guessed") is not False:
            errors.append("status.json: dynamic-path guessing drift")
        if guided_discovery.get("ambiguous_multiple_producers_guessed") is not False:
            errors.append("status.json: multiple-producer guessing drift")
        if guided_discovery.get("static_workflow_proves_program_correctness") is not False:
            errors.append("status.json: static workflow correctness overclaim")
        if guided_discovery.get("default_workflow_confidence") != 0.95:
            errors.append("status.json: workflow default confidence drift")
        if guided_discovery.get("clean_ast_workflow_confidence") != 0.98:
            errors.append("status.json: clean AST workflow confidence drift")
        if guided_discovery.get("partial_ast_workflow_confidence") != 0.90:
            errors.append("status.json: partial AST workflow confidence drift")
        if guided_discovery.get("browser_heuristic_workflow_confidence") != 0.90:
            errors.append("status.json: browser workflow confidence drift")
        if guided_discovery.get("r_workflow_confidence") != 0.88:
            errors.append("status.json: R workflow confidence drift")
        if guided_discovery.get("r_workflow_auto_selected_by_default") is not False:
            errors.append("status.json: R workflow default-selection drift")
        for key in [
            "workflow_replay_stage",
            "workflow_replay_from_exact_delivered_source_bytes",
            "workflow_replay_before_scientific_replay",
            "claimed_edges_must_be_rediscovered",
            "signed_source_path_validated_as_canonical_relative",
            "forged_resigned_workflow_claim_adversarial_test_committed",
        ]:
            if guided_discovery.get(key) is not True:
                errors.append(f"status.json: workflow replay invariant drift: {key}")
        if guided_discovery.get("exact_ast_dependency_mode") != "exact_resolved_set":
            errors.append("status.json: exact workflow dependency mode drift")
        if guided_discovery.get("partial_dependency_mode") != "claimed_subset":
            errors.append("status.json: subset workflow dependency mode drift")
        if guided_discovery.get("forged_resigned_workflow_claim_runtime_executed") is not False:
            errors.append("status.json: workflow replay runtime evidence overclaim")
        if guided_discovery.get("automated_discovery_affects_scientific_verdict") is not False:
            errors.append("status.json: guided discovery entered scientific verdict boundary")
        environment_capture = guided_discovery.get("environment_capture", {})
        if environment_capture.get("capture_format") != "pcs-environment-capture-v1":
            errors.append("status.json: environment capture format drift")
        if environment_capture.get("binding_format") != "pcs-environment-binding-v1":
            errors.append("status.json: environment binding format drift")
        if environment_capture.get("contract_namespace") != "pcs-manifest-environment-contract-v1":
            errors.append("status.json: environment contract namespace drift")
        if environment_capture.get("replay_plan_format") != "pcs-environment-replay-plan-v1":
            errors.append("status.json: environment replay-plan format drift")
        for key in [
            "captures_python_dependencies",
            "captures_r_dependencies",
            "captures_conda_dependencies",
            "captures_lockfiles",
            "captures_interpreter_constraints",
            "captures_container_specs",
            "captures_nix_specs",
            "container_digest_pinning_distinguished",
            "human_confirmation_required",
            "reconstruction_plan_available",
            "review_before_run_script_available",
            "browser_preview_local_only",
        ]:
            if environment_capture.get(key) is not True:
                errors.append(f"status.json: environment capture invariant drift: {key}")
        if environment_capture.get("reviewer_rederivation_stage") != "environment_replay":
            errors.append("status.json: environment replay stage drift")
        if environment_capture.get("replay_precedes_workflow_replay") is not True:
            errors.append("status.json: environment replay ordering drift")
        if environment_capture.get("authoritative_recapture_at_confirmation") is not True:
            errors.append("status.json: authoritative environment recapture drift")
        if environment_capture.get("browser_preview_authoritative") is not False:
            errors.append("status.json: browser environment preview authority drift")
        if environment_capture.get("automatic_environment_execution_during_verification") is not False:
            errors.append("status.json: environment verification execution boundary drift")
        if environment_capture.get("verified_workspace_format") != "pcs-environment-workspace-v1":
            errors.append("status.json: verified environment workspace format drift")
        if environment_capture.get("prepare_workspace_command") != "pcs prepare-environment-v06":
            errors.append("status.json: verified environment workspace command drift")
        for key in [
            "full_bundle_verification_before_materialization",
            "materializes_signed_source_path_tree",
            "workspace_bound_to_bundle_sha256",
            "workspace_bound_to_certificate_hashes",
            "atomic_staging_then_publish",
            "rechecks_bundle_sha256_before_materialization",
        ]:
            if environment_capture.get(key) is not True:
                errors.append(f"status.json: environment workspace invariant drift: {key}")
        if environment_capture.get("workspace_execution_by_pcs") is not True:
            errors.append("status.json: explicit environment execution capability drift")
        if environment_capture.get("sandbox_execution_available") is not True:
            errors.append("status.json: sandbox execution availability drift")
        if environment_capture.get("execute_workspace_command") != "pcs execute-environment-v06":
            errors.append("status.json: environment execution command drift")
        if environment_capture.get("automatic_environment_execution_during_verification") is not False:
            errors.append("status.json: verification must not auto-execute environments")
        if environment_capture.get("binds_vendored_restoration_artifacts") is not True:
            errors.append("status.json: signed restoration-artifact binding drift")


        runtime_evidence = mvp.get("runtime_evidence", {})
        three_host = runtime_evidence.get("three_host_oci", {})
        if three_host.get("passed") is not True or three_host.get("architecture_variation") is not True or three_host.get("host_os_variation") is not True:
            errors.append("status.json: three-host OCI evidence drift")
        engines = runtime_evidence.get("oci_engines", {})
        if engines.get("docker_vs_rootful_podman_passed") is not True or engines.get("runtime_identity_captured") is not True:
            errors.append("status.json: OCI engine evidence drift")
        if engines.get("rootless_podman_container_execution_established") is not False:
            errors.append("status.json: rootless Podman portability overclaim")
        restoration = runtime_evidence.get("dependency_restoration", {})
        for key in [
            "python_hash_locked_wheel_restore_passed",
            "r_renv_lock_restore_passed",
            "offline_network_disabled_builds",
            "vendored_restoration_artifacts_signed",
            "native_extension_hashes_captured",
            "native_extension_binary_differs_across_architecture",
            "scientific_output_byte_identical_across_architecture",
        ]:
            if restoration.get(key) is not True:
                errors.append(f"status.json: restoration/runtime evidence drift: {key}")

        adaptive_scheduler = mvp.get("adaptive_scheduler", {})
        if adaptive_scheduler.get("scheduler_format") != "pcs-replay-scheduler-v1":
            errors.append("status.json: adaptive scheduler format drift")
        if adaptive_scheduler.get("telemetry_format") != "pcs-replay-telemetry-v1":
            errors.append("status.json: scheduler telemetry format drift")
        if adaptive_scheduler.get("report_format") != "pcs-scheduler-report-v1":
            errors.append("status.json: scheduler report format drift")
        if adaptive_scheduler.get("default_strategy") != "manifest":
            errors.append("status.json: scheduler default strategy drift")
        if adaptive_scheduler.get("all_mandatory_checks_execute") is not True:
            errors.append("status.json: scheduler mandatory-check invariant drift")
        if adaptive_scheduler.get("scientific_verdict_uses_scheduler") is not False:
            errors.append("status.json: scheduler entered scientific verdict boundary")
        if adaptive_scheduler.get("persisted_evidence_ids_sha256_derived") is not True:
            errors.append("status.json: scheduler telemetry privacy drift")
        cold = adaptive_scheduler.get("cold_start_guard", {})
        if cold.get("minimum_total_observations") != 20 or cold.get("minimum_per_current_check_type") != 3:
            errors.append("status.json: scheduler cold-start threshold drift")
        if cold.get("fallback_strategy") != "failure-per-second":
            errors.append("status.json: scheduler fallback strategy drift")
        runtime_scheduler = adaptive_scheduler.get("direct_runtime_check", {})
        if runtime_scheduler.get("bandit_ready") is not True:
            errors.append("status.json: scheduler runtime readiness evidence drift")
        if runtime_scheduler.get("all_mandatory_checks_preserved") is not True:
            errors.append("status.json: scheduler runtime mandatory-check evidence drift")
        if runtime_scheduler.get("counterfactual_speedup_vs_manifest") != 11.0:
            errors.append("status.json: scheduler direct-runtime estimate drift")
        if runtime_scheduler.get("cold_start_fallback_verified") is not True:
            errors.append("status.json: scheduler cold-start runtime evidence drift")
        if adaptive_scheduler.get("production_workload_speedup_established") is not False:
            errors.append("status.json: scheduler overclaims production speedup")
        reviewer_receipts = mvp.get("reviewer_receipts", {})
        if reviewer_receipts.get("signature_format") != "pcs-reviewer-receipt-ed25519-v1":
            errors.append("status.json: reviewer receipt signature format drift")
        if reviewer_receipts.get("exact_receipt_sha256_bound") is not True:
            errors.append("status.json: reviewer receipt exact-byte binding drift")
        if reviewer_receipts.get("separate_reviewer_identity") is not True:
            errors.append("status.json: reviewer identity separation drift")
        if reviewer_receipts.get("independent_verify_command") != "pcs verify-receipt-v06":
            errors.append("status.json: reviewer receipt verify-command drift")
        reviewer_quorum = mvp.get("reviewer_quorum", {})
        if reviewer_quorum.get("policy_version") != "pcs-review-quorum-policy-v1":
            errors.append("status.json: reviewer quorum policy version drift")
        if reviewer_quorum.get("review_set_format") != "pcs-review-set-v1":
            errors.append("status.json: reviewer review-set format drift")
        if reviewer_quorum.get("result_format") != "pcs-review-quorum-result-v1":
            errors.append("status.json: reviewer quorum result format drift")
        if reviewer_quorum.get("command") != "pcs verify-quorum-v06":
            errors.append("status.json: reviewer quorum command drift")
        if reviewer_quorum.get("role_specific_policy_hashes") is not True:
            errors.append("status.json: reviewer quorum role-policy binding drift")
        if reviewer_quorum.get("duplicate_reviewer_identity_disqualified") is not True:
            errors.append("status.json: duplicate reviewer protection drift")
        if reviewer_quorum.get("cross_bundle_reviews_never_combined") is not True:
            errors.append("status.json: cross-bundle quorum isolation drift")
        quorum_runtime = reviewer_quorum.get("direct_runtime_check", {})
        for key in [
            "two_of_three_with_required_roles_passed",
            "cross_bundle_reviews_not_combined",
            "duplicate_identity_not_double_counted",
            "role_specific_policy_hash_enforced",
        ]:
            if quorum_runtime.get(key) is not True:
                errors.append(f"status.json: reviewer quorum runtime evidence drift: {key}")
        runtime_receipt = reviewer_receipts.get("runtime_scheme_check", {})
        if runtime_receipt.get("valid_signature_verified") is not True or runtime_receipt.get("one_byte_tamper_rejected") is not True or runtime_receipt.get("wrong_reviewer_key_rejected") is not True:
            errors.append("status.json: reviewer receipt runtime scheme evidence drift")
        product_gate = mvp.get("product_hardening_gate", {})
        if product_gate.get("status") != "PASS":
            errors.append("status.json: product hardening gate not marked PASS")
        if product_gate.get("tested_checkpoint") != "b2e120e40eeb349af33df8a595729cb18efb0d4d":
            errors.append("status.json: product hardening checkpoint drift")
        if product_gate.get("focused_attack_cases") != 12:
            errors.append("status.json: focused adversarial attack-count drift")
        for key in [
            "golden_examples_passed",
            "adversarial_hardening_passed",
            "local_trust_profile_verification_passed",
            "standalone_linux_verifier_built_and_smoke_tested",
        ]:
            if product_gate.get(key) is not True:
                errors.append(f"status.json: product hardening invariant drift: {key}")
        golden = mvp.get("golden_examples", {})
        if golden.get("format") != "pcs-golden-examples-v06-v1":
            errors.append("status.json: golden example format drift")
        if golden.get("cases") != ["pkpd-supported", "pkpd-falsified", "environment-bound"]:
            errors.append("status.json: golden example case set drift")
        if golden.get("byte_determinism_tested") is not True:
            errors.append("status.json: golden example determinism drift")
        reviewer_verifier = mvp.get("reviewer_verifier", {})
        if reviewer_verifier.get("trust_profile_format") != "pcs-verifier-trust-v1":
            errors.append("status.json: reviewer trust-profile format drift")
        if reviewer_verifier.get("one_command_cli") != "pcs verify-local-v06":
            errors.append("status.json: reviewer one-command CLI drift")
        if reviewer_verifier.get("linux_single_file_ci_smoke_tested") is not True:
            errors.append("status.json: Linux standalone verifier CI evidence drift")
        if reviewer_verifier.get("schema_resources_explicitly_bundled") is not True:
            errors.append("status.json: standalone verifier schema bundling drift")
        if reviewer_verifier.get("windows_single_file_ci_verified") is not True or reviewer_verifier.get("macos_single_file_ci_verified") is not True:
            errors.append("status.json: cross-platform standalone verifier evidence drift")
        if reviewer_verifier.get("cross_platform_embedded_lean_golden_verified") != ["linux", "windows", "macos"]:
            errors.append("status.json: embedded-Lean cross-platform golden evidence drift")
        if reviewer_verifier.get("lean_authority_mandatory_for_authoritative_validity") is not True:
            errors.append("status.json: reviewer Lean-authority invariant drift")

        gate = mvp.get("latest_hosted_gate", {})
        if gate.get("provider") != "CircleCI" or gate.get("status") != "PASS" or gate.get("code_result") != "PASS" or gate.get("full_runtime_executed") is not True:
            errors.append("status.json: hosted runtime-gate evidence drift")
        if gate.get("tested_checkpoint") != "b2e120e40eeb349af33df8a595729cb18efb0d4d":
            errors.append("status.json: runtime-gate checkpoint drift")
        if mvp.get("released") is not False:
            errors.append("status.json: v0.6 MVP candidate marked released")
        if browser.get("specification") != "pcs-0.5":
            errors.append("status.json: legacy browser profile version drift")
        if browser.get("decision_vectors_passed") != 11 or browser.get("decision_vectors_total") != 11:
            errors.append("status.json: browser decision parity count drift")
        if preview.get("target") != "ed25519-rfc8032-sha512-workflow-frontend-envfacts-external-validators-and-design-partner-pilot" or preview.get("status") != "OPEN":
            errors.append("status.json: next refinement status drift")
        if preview.get("released") is not False:
            errors.append("status.json: open refinement marked released")
        real_world = status.get("real_world_validation", {})
        if real_world.get("cases") != 5 or real_world.get("matched_expected") != 5 or real_world.get("unexpected") != 0:
            errors.append("status.json: real-world validation summary drift")
        if real_world.get("full_attest_verify_roundtrip_executed") is not False:
            errors.append("status.json: real-world validation overclaims full round trip")
        if real_world.get("hosted_runner_status") != "RUNNER_UNAVAILABLE":
            errors.append("status.json: real-world hosted-runner caveat drift")
        if status.get("contact") != CONTACT:
            errors.append("status.json: contact address drift")
    except Exception as exc:
        errors.append(f"status.json: invalid public status: {type(exc).__name__}: {exc}")

policy_fixture = ROOT / "reviewer-policy.example.json"
if policy_fixture.exists():
    try:
        policy = json.loads(policy_fixture.read_text(encoding="utf-8"))
        if policy.get("policy_version") != "pcs-acceptance-policy-v1":
            errors.append("reviewer-policy.example.json: policy version drift")
        if policy.get("require_signature") is not True:
            errors.append("reviewer-policy.example.json: signature requirement drift")
        required_claims = policy.get("required_claims", {})
        expected_claims = {"C_PKPD_CONTRACT", "C_PKPD_REPLAY"}
        if set(required_claims) != expected_claims:
            errors.append("reviewer-policy.example.json: required claim set drift")
        for claim_id in expected_claims:
            if required_claims.get(claim_id) != ["COMPUTATIONALLY_SUPPORTED"]:
                errors.append(f"reviewer-policy.example.json: unexpected status requirement for {claim_id}")
    except Exception as exc:
        errors.append(f"reviewer-policy.example.json: invalid policy fixture: {type(exc).__name__}: {exc}")

quorum_policy_fixture = ROOT / "review-quorum-policy.example.json"
if quorum_policy_fixture.exists():
    try:
        qp = json.loads(quorum_policy_fixture.read_text(encoding="utf-8"))
        if qp.get("policy_version") != "pcs-review-quorum-policy-v1":
            errors.append("review-quorum-policy.example.json: policy version drift")
        if qp.get("min_accepted_reviews") != 2:
            errors.append("review-quorum-policy.example.json: threshold drift")
        if qp.get("required_roles") != {"computational": 1, "domain": 1}:
            errors.append("review-quorum-policy.example.json: required role drift")
        reviewers = qp.get("reviewers", [])
        if len(reviewers) != 3:
            errors.append("review-quorum-policy.example.json: reviewer count drift")
    except Exception as exc:
        errors.append(f"review-quorum-policy.example.json: invalid fixture: {type(exc).__name__}: {exc}")

review_set_fixture = ROOT / "review-set.example.json"
if review_set_fixture.exists():
    try:
        rs = json.loads(review_set_fixture.read_text(encoding="utf-8"))
        if rs.get("format") != "pcs-review-set-v1":
            errors.append("review-set.example.json: format drift")
        if len(rs.get("reviews", [])) != 3:
            errors.append("review-set.example.json: review count drift")
    except Exception as exc:
        errors.append(f"review-set.example.json: invalid fixture: {type(exc).__name__}: {exc}")

mvp_page = ROOT / "mvp.html"
mvp_js = ROOT / "mvp.js"
if mvp_page.exists() and mvp_js.exists():
    mvp_html = mvp_page.read_text(encoding="utf-8")
    mvp_script = mvp_js.read_text(encoding="utf-8")
    for scheduler_id in [
        "schedulerHistoryMode",
        "evaluateScheduler",
        "schedulerReady",
        "schedulerEffective",
        "schedulerCoverage",
        "schedulerTtf",
        "schedulerTrace",
    ]:
        if f'id="{scheduler_id}"' not in mvp_html:
            errors.append(f"mvp.html: missing adaptive scheduler lab id {scheduler_id}")
    if "function evaluateSchedulerLab()" not in mvp_script:
        errors.append("mvp.js: adaptive scheduler lab function missing")
    if "scientific_verdict_uses_scheduler: false" not in mvp_script:
        errors.append("mvp.js: scheduler verdict-boundary demonstration drift")

reference_js = ROOT / "pcs-reference.js"
if fixture_obj is not None and reference_js.exists():
    try:
        text = reference_js.read_text(encoding="utf-8").strip()
        prefix = "window.PCS_V05_REFERENCE_PACKAGE = "
        if not text.startswith(prefix) or not text.endswith(";"):
            raise ValueError("unexpected pcs-reference.js wrapper")
        embedded = json.loads(text[len(prefix):-1])
        if embedded != fixture_obj:
            errors.append("pcs-reference.js: embedded package differs from downloadable production fixture")
    except Exception as exc:
        errors.append(f"pcs-reference.js: cannot validate embedded package: {type(exc).__name__}: {exc}")

# Submission pipeline contract: new trust paths must stay discoverable and fail closed.
for rel, tokens in {
    "public/account.html": ["workSubmissionDialog", "workSubmissionForm", "workSubmissionFiles",
                            "outreachEvidenceSection", "workSubmissionChecklist"],
    "public/account.js": ["openWorkSubmission", "/api/submissions/", "Refresh CI result",
                          "evidence_kind", "files:attachments"],
    "public/admin.html": ["adminGithubStatus", "Inspect", "Integrate"],
    "public/admin.js": ["data-git-stage", "data-git-checks", "data-git-merge", "data-inspect-files"],
    "public/commons.js": ["taskDuration", "expected_minutes"],
    "src/worker.js": ["stagePersistedSubmission", "adminMergeSubmission",
                      "contributorSubmissionChecks", "github_stage_state",
                      "expectedFiles:files", "github_ci_not_passed"],
    "src/contribution-github.js": ["PCS Submission Verification", "contributionPrefix",
                                     "expectedFiles", "actions/workflows/", "mergeStagedPullRequest"],
    "migrations/0013_submission_automation_microtasks.sql": ["submission_files", "expected_minutes",
                                                               "MKT-MICRO-001", "'draft'"],
    ".github/workflows/pcs-submission.yml": ["PCS Submission Verification", "contents: read"],
    "tests/submission-github.test.mjs": ["fail", "verified", "actions/workflows/pcs-submission.yml/runs", "stage"],
    "docs/CONTRIBUTION_SUBMISSION_PIPELINE.md": ["PCS_GITHUB_TOKEN", "10 or 30 minute", "Github"]
}.items():
    p = REPO / rel
    if not p.exists():
        errors.append(f"missing submission integration source: {rel}")
        continue
    data = p.read_text(encoding="utf-8")
    for token in tokens:
        if token.lower() not in data.lower():
            errors.append(f"{rel}: submission integration contract missing: {token}")

# Production promotions are a second, explicitly Owner-authorized trust boundary.
for rel, terms in {
    "public/admin.html": ["id=\"promotions\"", "promotionCreateForm", "promotionDecisionDialog", "promotionQueue"],
    "public/admin.js": ["loadPromotions", "promotionAction", "promotionDecisionForm", "promotionFileMappings"],
    "src/worker.js": ["adminPromotionCreate", "adminPromotionDecision", "adminPromotionMerge",
                      "isOwner(admin)", "approved_head_sha", "promotion_ci_required"],
    "src/production-promotion.js": ["validatePromotionMappings", "archiveSource", "verifyPromotion",
                                     "mergePromotion", "pcs-promotion.yml", "required.every"],
    "migrations/0014_production_promotions.sql": ["approved_head_sha", "production_promotions", "merge_sha"],
    ".github/workflows/pcs-promotion.yml": ["PCS Promotion Verification", "contents: read",
                                            "Check archive-to-production exact bytes", "npm run test:promotions"],
    "scripts/check_promotion_bundle.py": ["PCS PROMOTION FILE GATE", "expected", "source_bytes!=produced_bytes"],
    "tests/production-promotion.test.mjs": ["fail", "stale", "mergePromotion"],
    "docs/PRODUCTION_PROMOTION_WORKFLOW.md": ["Owner", "archive", "main"]
}.items():
    path=REPO / rel
    if not path.is_file():
        errors.append(f"missing production-promotion contract file: {rel}")
        continue
    data=path.read_text(encoding="utf-8")
    for term in terms:
        if term.lower() not in data.lower():
            errors.append(f"{rel}: production promotion contract missing: {term}")

if errors:
    print("SITE CHECK: FAIL")
    for err in errors:
        print(f"- {err}")
    sys.exit(1)

print(f"SITE CHECK: PASS ({len(HTML_FILES)} HTML pages, v0.6 mainline + cross-machine/runtime/restoration evidence + legacy v0.5 fixture bound)")
