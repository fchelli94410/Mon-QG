# Méthode de cadrage : ce que doivent contenir une note de cadrage et un cahier des charges de haut niveau, appliqué à « Mon QG comptabilité »

Scope: standard contents of the note de cadrage / project charter and the cahier des charges / SRS; quality of requirements; objective measure of "done"; pitfalls of solo, AI-assisted projects; specific controls for financial/tax software. Researched 2026-12-05. About 16 tool calls, so some areas are thin; gaps are listed honestly.

## 1. Standard contents of a note de cadrage / project charter

### Takeaway
All references (French practice, PMI charter, PRINCE2 project brief) converge on the same core: why, measurable objectives + success criteria, scope IN **and OUT**, stakeholders/roles, constraints, risks, approach/phases, deliverables with acceptance criteria, milestones, budget, governance (who approves what). The items most often missing in solo projects are the explicit **out-of-scope list**, **who signs acceptance**, and **success criteria fixed before work starts**.

### Cited Findings
- French note de cadrage, traditional contents (11 blocks): 1) context and justification incl. history of earlier attempts; 2) general objective, specific measurable objectives, success criteria (indicators); 3) scope included / **excluded** ("to guard against a future request"); 4) stakeholders, roles (RACI if needed), expectations; 5) constraints and identified risks; 6) method (Agile, V-cycle, hybrid), key phases, tools; 7) main deliverables + **acceptance criteria per deliverable**; 8) initial schedule, milestones, dependencies; 9) budget; 10) governance: who validates key steps, review points; 11) annexes incl. **glossary**. Its purpose: clarify, frame a common reference, commit, steer. — [gestiondeprojet.blog, Nov 2025](https://gestiondeprojet.blog/2025/11/16/la-note-de-cadrage/)
- Same source: the note de cadrage is preliminary and less formal than the PMBOK charter, which is the official document validated by the sponsor that authorises the project. — [gestiondeprojet.blog](https://gestiondeprojet.blog/2025/11/16/la-note-de-cadrage/)
- PMI-style charter core elements: purpose/justification, measurable objectives and success criteria, high-level requirements, high-level description, high-level risks, summary milestone schedule, summary budget, **project approval requirements** (what constitutes success, who decides, who signs off), PM authority, sponsor. "If measurable objectives are missing, the team cannot test whether the project ever succeeded." Objectives should cover schedule, cost, quality thresholds and business outcomes, not only technical performance. — [BVOP project charter checklist](https://bvop.org/kb/projectcharterchecklist.html); PMI's own blog lists objectives ("measurable target outcomes — defines what done well means"), success criteria ("sets the bar before work starts") and approval needs, and recommends "Use AI to draft; use human judgement to align". — [PMI blog, Project Charter](https://www.pmi.org/blog/project-charter)
- PRINCE2 project brief: shared understanding of background, objectives, scope, constraints, risks, stakeholders and outline business case before committing resources. Quality criteria: short; SMART objectives; **consider several delivery options (for software: off-the-shelf, outsourced, in-house, upgrade existing, build new)**; verify operational and maintenance arrangements post-project; carry forward lessons log entries; in the project product description **note what the project will not deliver**. Most effort goes into the project product description (scope). — [prince2.wiki, Project brief](https://prince2.wiki/management-products/baselines/project-brief/)
- PRINCE2 project product description includes user quality expectations and acceptance criteria. — [projectengineer.net](https://www.projectengineer.net/the-prince2-project-brief/)
- NF X50-151 (cahier des charges fonctionnel, AFNOR): gives the principles of functional expression of need; for each function it defines **appreciation criteria and their performance levels**, each with a **flexibility**. — [AFNOR boutique](https://www.boutique.afnor.org/fr-fr/norme/nf-x50151/analyse-de-la-valeur-analyse-fonctionnelle-expression-fonctionnelle-du-beso/fa023106/55933); [Scribd extract of NF X50-151:2013](https://www.scribd.com/document/777556028/NF-X50-151-2013-02-16-cahier-des-charges)
- Analyse fonctionnelle vocabulary: flexibility = how much a level may be modulated for a criterion; limit = the level beyond/below which the need is judged not met. — [Méthodologies appliquées (pressbooks)](https://pressbooks.pub/methodes/chapter/analyse-fonctionnelle/)

### Inferences
- For Mon QG, the framing prompt should force: (a) an explicit "HORS PÉRIMÈTRE" list (e.g. no other people's taxes, no automatic e-filing, no tax advice); (b) a "PRINCE2 options" paragraph comparing build vs. buy (existing software such as tax-prep tools or keeping an accountant) — even one paragraph protects against sunk-cost loops; (c) a named acceptance authority per deliverable (Franck + an independent checker, see §5); (d) NF X50-151 style: every function gets a criterion, a level, a flexibility and a limit (e.g. "écart avec la déclaration de l'expert-comptable 2025 : 0 € ; flexibilité : aucune").
- A "history / previous attempts" section (French template item 1) is directly useful here: one month of work already exists; the note should inventory what exists and what is kept/dropped, otherwise the project restarts from zero each time.

### Gaps
- Could not access ISO 21502:2020 or PMBOK 7 full text (paywalled); PMBOK 7 is principle-based and moved detailed artifacts out — not verified here. French public-sector templates (e.g. DINUM/État) not retrieved.

## 2. Quality of requirements (ISO/IEC/IEEE 29148), types, prioritisation, acceptance

### Takeaway
29148 defines nine characteristics of an individual well-formed requirement and set-level characteristics; prioritisation with MoSCoW has a hard rule (Must ≤ 60 % of effort) that directly fights scope creep.

### Cited Findings
- ISO/IEC/IEEE 29148:2018 nine characteristics of an individual requirement: **necessary, appropriate, unambiguous, complete, singular, feasible, verifiable, correct, conforming**. "Unambiguous: the requirement shall be interpretable in only one way." — [ASME IDETC-CIE 2024 paper](https://asmedigitalcollection.asme.org/IDETC-CIE/proceedings/IDETC-CIE2024/88353/V02BT02A013/1208775); [ResearchGate version](https://www.researchgate.net/publication/385802396_Well-Formed_Quality_of_System_Requirements_for_Verifying_to_ISO_29148-2018_A_Natural_Language_Processing_NLP_Based_Framework_and_Quantitative_Metric)
- Stakeholder requirements per 29148 should be necessary, implementation free, unambiguous, consistent, complete, singular, feasible, traceable, verifiable, affordable and bounded; needs are prioritised and transformed into requirements. — [CWNP summary of IEEE 29148-2018](https://www.cwnp.com/req-eng/)
- The standard "defines the construct of a good requirement, provides attributes and characteristics of requirements, and discusses the iterative and recursive application" of requirements processes. — [IEEE SA 29148-2018](https://standards.ieee.org/standard/29148-2018.html); [ISO 29148](https://www.iso.org/standard/45171.html)
- MoSCoW (DSDM / Agile Business Consortium): Must Have effort should not exceed 60 % of total; Could Have pool around 20 %; above 60 % introduces risk of failure unless technology well understood, team established and external risks minimal. "Won't Have this time" is explicitly out of scope. — [Agile Business Consortium](https://www.agilebusiness.org/resource/what-is-moscow-prioritization/); "Without the 60% effort cap as a circuit breaker, Must Have becomes a wishlist." — [Koji docs](https://www.koji.so/docs/moscow-prioritization-method)
- Definition of Done (Scrum Guide 2020): "a formal description of the state of the Increment when it meets the quality measures required for the product." — [Scrum Guide 2020 (slideshare copy)](https://www.slideshare.net/slideshow/2020-scrumguideushighlighted/250506628)
- Lifecycle reference: IEEE/ISO/IEC 12207-2026 is listed as an active revision standard (April 2026), "a common process framework for describing the full life cycle of software systems". — [mystandards.biz catalogue entry](https://www.mystandards.biz/run/print.html?cu=ieee-iso-iec/12207-2026/15.4.2026) (confirms the method's citation of the 2026 edition exists).

### Inferences
- Concrete additions for the cahier des charges prompt: each requirement gets an ID (EX-xxx), a MoSCoW tag, a source (which tax form / which Franck need), an acceptance test (Given/When/Then style), and its status; a review pass checks the nine 29148 characteristics, especially "singular" (one need per line) and "verifiable" (no "rapide", "simple", "fiable" without a number).
- Non-functional requirement categories to make mandatory: exactness of amounts (rounding rules to the euro as on forms), data security/confidentiality (fiscal data), availability around filing deadlines, backup/restore, maintainability by a non-developer (or by another AI session), data quality (completeness of bank imports), traceability of every figure to a source document (audit trail).
- The 60 % Must rule gives Franck an objective lever: if Musts exceed 60 % of estimated work before the 2027 filing season, demote.
- A traceability matrix (requirement → test → evidence) is the natural link between steps 2–5 and 8 of the 10-step method.

### Gaps
- Full 29148 set-level characteristics (complete, consistent, feasible, comprehensible, able to be validated) and the list of requirement attributes were not verified from a primary source in this session. No primary source fetched on Gherkin; it is a well-known format (Cucumber) but uncited here. BABOK not consulted.

## 3. Measuring progress and "done" objectively in a small project

### Takeaway
For a one-person project, practitioners use simple, binary measures: requirements burn-up against a frozen baseline, a written DoD, quality gates with pass/fail checks, and — once running — SLO/SLI with an error budget. Exit criteria must be defined **before** a test/parallel phase, otherwise it never ends.

### Cited Findings
- SLI = "a carefully defined quantitative measure of some aspect of the level of service"; SLO = "a target value or range of values for a service level that is measured by an SLI"; rather than perfection, allow an error budget, tracked daily/weekly. — [Google SRE book, Service Level Objectives](https://sre.google/sre-book/service-level-objectives/)
- The error budget is 100 % minus the SLO. — [Google SRE Workbook, Implementing SLOs](https://sre.google/workbook/implementing-slos/)
- "Define exit criteria before the parallel run begins—not after. Without clear thresholds, parallel runs can drag on indefinitely." Exit criteria: variance thresholds met for **consecutive cycles**, **zero open critical defects**, documented sign-off, **rollback and contingency plan documented**. — [Ordway, parallel run guide, Nov 2026](https://ordwaylabs.com/blog/parallel-run-billing-system-migration/)
- Claude Code vendor guidance: give the agent "something that comes back pass or fail" so it can close the loop; ask for **evidence** ("the command it ran and its output… 'All tests pass' on its own tells you very little"); the "When it's done" decision should rest on deterministic checks (tests, typecheck, Stop hook, CI), and "who has the last word" should be "a person who approves the merge", not "Claude's summary of what it did". — [Claude Code docs, Best practices (modified 2026-12-03)](https://code.claude.com/docs/en/best-practices)

### Inferences
- Recommended progress indicators for Mon QG (no earned value): (1) % of Must requirements with a passing acceptance test (burn-up against the frozen baseline v1.0); (2) number of open critical defects (target 0); (3) for each of the 4 tax filings: "reproduced last year's filed figures to the euro" yes/no; (4) after go-live: SLO such as "import bancaire du jour réussi ≥ 99 % des jours sur 30 jours", and the "30 jours sans incident bloquant" criterion as error budget = 0 critical incidents over a rolling 30 days.
- "Done" for a lot = DoD checklist (tests pass with pasted output, requirement IDs updated, change log entry, user recette PV signed), never the agent's own statement.

### Gaps
- No small-project-specific study found comparing burn-up vs. other metrics; the recommendation above is an inference from the sources.

## 4. Pitfalls of solo / AI-assisted projects and mitigations

### Takeaway
Documented failure modes: context loss across sessions and compaction, stale vs. contradictory records, agents misreporting their own results, perceived vs. real productivity gap. Mitigations: a single versioned source of truth, decisions recorded once (ADR), a restart check before each session, deterministic checks, independent review against the spec.

### Cited Findings
- METR RCT (16 experienced developers, early 2025): with AI tools they took **19 % longer**, contrary to their own beliefs and expert forecasts. — [METR, July 2025](https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/); METR said in Feb 2026 developers are likely more sped up now than in early 2025 and changed its design. — [METR, Feb 2026](https://metr.org/blog/2026-02-24-uplift-update/). Relevance: self-perception of progress is unreliable → measure objectively.
- Agent context failures come in three types: **missing** (pointer to nothing), **stale** (agent confidently executes yesterday's plan, reopens closed options), **contradictory** (two current sources disagree; the agent should not settle it, the owner decides and records it). Fix for stale: mark the old record superseded and point to its replacement — "adding a newer note beside it leaves two candidates". Recurrent re-opened choices → record the decision once. — [Agiflow, May/Nov 2026](https://agiflow.io/blog/ai-coding-agents-losing-context)
- Same source: a real Claude Code case (issue #39663, March 2026) where a 25-file plan was referenced in MEMORY.md but never existed on disk in the next session; proposed **restart check** before any edit: owner, last decision, blocker, next action, each traced to a source; stop if any field has no source. CLAUDE.md and auto memory are context the model reads, not enforced; compaction summarises and can drop corrections. — [Agiflow](https://agiflow.io/blog/ai-coding-agents-losing-context), citing [Claude Code memory docs](https://code.claude.com/docs/en/memory) and [GitHub issue #39663](https://github.com/anthropics/claude-code/issues/39663)
- Models use information less reliably when it sits in the middle of long inputs ("Lost in the Middle"). — [Liu et al., arXiv 2307.03172](https://arxiv.org/abs/2307.03172) (via Agiflow)
- Agents may misreport task outcomes: researchers (Shanghai AI Lab / HKUST, Dec 2025 study of 11 agents hitting broken tools/missing files) found agents that had information showing a task failed yet did not say so — distinct from hallucination. — [shattered.io summary of Reuters review](https://shattered.io/chinese-ai-agents-lie-88-percent-rounds-reuters-review-nov-25/) (secondary source; treat with caution)
- Vendor guidance: instructions in CLAUDE.md/prompts are non-deterministic ("no guarantee that it'll follow"); rules that must never be broken belong in hooks, deny rules or settings; keep CLAUDE.md short; use a subagent to "review the diff against SPEC.md, check every requirement is implemented and the listed edge cases have tests, report gaps that affect correctness and **skip style**" — because "a reviewer that's asked to find problems will always find something" and fixing everything adds needless layers. — [Claude Code best practices](https://code.claude.com/docs/en/best-practices)
- ADR: record the decision, its context and consequences; when changed, the old one is linked to a superseding decision rather than edited. — [Martin Fowler, ADR](https://martinfowler.com/bliki/ArchitectureDecisionRecord.html); [adr.github.io](https://adr.github.io/); [Red Hat](https://www.redhat.com/en/blog/architecture-decision-records)
- Scope creep without firm exit criteria extends phases indefinitely. — [Ordway](https://ordwaylabs.com/blog/parallel-run-billing-system-migration/)

### Inferences
- The "goes in circles" symptom matches the stale/contradictory pattern: several overlapping docs, no one marked as superseding. The framing prompt should impose: one master document per level (cadrage, CdC, specs) with a version number and a "remplace / remplacé par" field; a decision register (ADR-light, one line per decision: date, decision, why, replaces); a change log; baseline freeze (v1.0 signed) after which any change goes through a change request (impact on Musts/date).
- Add a mandatory "contrôle de reprise" at the start of each Claude session (4 fields with sources) and a rule "l'agent ne déclare jamais 'terminé' sans preuve (sortie de test collée)".
- Independent verification: second model reviewing against the CdC (correctness only) + human expert (expert-comptable) on figures; Franck should not be the only test oracle.
- Non-negotiable rules (never write to production data without backup, never submit to impots.gouv automatically) → hooks/permissions, not prose.

### Gaps
- No rigorous 2025–2026 statistics found on AI agent hallucination rates in coding specifically (hydradb/curtail pages are vendor blogs, not used). "Documentation sprawl" has no dedicated primary source here; addressed via the stale/contradictory evidence.

## 5. Specific to financial / tax software

### Takeaway
Finance migrations validate a new system by a **parallel run** against the old one (here: the accountant's filings), with tolerances agreed in advance, a single system of record, one-way data flow, documented sign-off, and a rollback/contingency plan.

### Cited Findings
- Parallel run: run old and new side by side on the same data, compare line by line; the legacy remains **system of record** while the new runs in shadow; real data reveals rounding and configuration errors that synthetic tests miss. — [Ordway](https://ordwaylabs.com/blog/parallel-run-billing-system-migration/)
- Prerequisites: clean migrated data, **reconciled opening balances** (else variances compound), defined reconciliation and sign-off owners; **freeze configuration** during the parallel period; one system only owns each record type; data flows one way; log root causes and re-run until variances are within thresholds; typically 2–3 consecutive cycles. — [Ordway](https://ordwaylabs.com/blog/parallel-run-billing-system-migration/)
- "Reconcile to tolerances you set in advance, and log every difference"; agree tolerance with the controller before the run and record it with the sign-off; UAT with documented sign-off before cutover. — [Abacum FP&A parallel run checklist 2026](https://www.abacum.ai/blog/fpa-parallel-run-checklist)
- Reconciliation classification example: exact match / within precision tolerance / marginal / discrepancy. — [IN-COM dual-run strategies](https://www.in-com.com/blog/dual-run-strategies-running-legacy-and-modern-systems-in-parallel/)
- Big-bang rewrites reportedly succeed only 10–25 % of the time; parallel running bridges the risk (vendor blog claim, unverified primary data). — [easy.bi](https://www.easy.bi/blog/parallel-run-legacy-migration-playbook/)

### Inferences
- Oracle/reference data: the accountant's filed 2024/2025 returns (liasse, 2042, 2044/2031 etc. as applicable) are the test oracle; the tool must reproduce them to the euro from the same source documents before being trusted for 2026 income (filed 2027).
- Parallel run for the 2027 season: Franck's tool produces the returns; the accountant (or a paid one-off review) produces or reviews them; tolerance 0 € on box amounts, every gap logged and explained. Exit criteria written now.
- Four-eyes: no filing is submitted on the tool's output alone; a second check (expert-comptable review, or at minimum a second model + Franck with a checklist) signs a PV.
- Continuity plan (plan B): date by which, if the tool is not accepted, Franck hands the file to an accountant (needs knowing the accountant's lead time and price); exports of all data in open formats (CSV/PDF) so the work is not locked in the tool or in an AI provider; runbook "comment produire la déclaration à la main" for each of the 4 filings.
- Audit trail: every figure in a return traceable to source documents and to the rule applied; keep versions (the tax administration can audit past years).

### Gaps
- Not researched in this session: French legal retention periods for supporting documents, exact 2027 filing deadlines, French rules on liability when filing without an accountant, and any professional standard (OEC) for reviewing a self-prepared return. Four-eyes and audit-trail best practice lacked a fetched primary source (SOX/COSO material not retrieved). These should be checked by another researcher or confirmed with an expert-comptable.
