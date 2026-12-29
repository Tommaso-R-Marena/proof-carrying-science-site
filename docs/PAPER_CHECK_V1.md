# Paper Check, version 1

`public/paper-check.html` reads pasted text or a PDF and marks numbers that cannot be right or that
disagree with each other. It runs in the browser. It sends nothing, stores nothing and needs no
account. It opens on an invented example with mistakes planted in it.

## What it checks

| Check | Example | Label when it fails | How sure |
| --- | --- | --- | --- |
| Average and group size (GRIM) | `n = 28, M = 3.48` | can’t be right, if scores were whole numbers | exact arithmetic, Lean proof |
| Standard deviation and average (GRIMMER) | `n = 20, M = 4.15, SD = 1.16` | can’t be right, if scores were whole numbers | exact arithmetic, Lean proof |
| Count and percentage | `13/20 (62%)`, `Of 120 patients, 45 (37.5%)` | can’t be right | exact arithmetic, Lean proof |
| Percentage of a group | `45% of the 28 participants` | can’t be right | exact arithmetic, Lean proof |
| Test result and p-value (t, F, r, z, chi-square) | `t(46) = 1.91, p = .006` | doesn’t match | recalculated in floating point |
| 95% range and p-value | `OR = 1.20, 95% CI 0.80–1.80, p = .01` | doesn’t match | recalculated, approximate |
| Words and p-value | `a significant difference (p = 0.155)` | worth a look | reading rules, right about half the time |

Every rule accepts numbers that were rounded up, rounded to even or cut short. A third label,
“worth a look”, is used when an honest reason is likely: a correction for several tests, a one-sided
test, a last digit that is off by one, a rough or weighted percentage, or a percentage of a different
total. The user says whether scores were single whole numbers, averages of several questions, or
measured values; the averages and their proofs follow that answer.

## Proofs

`public/paper-check-lean.mjs` writes one Lean 4 file for the whole-number findings. It imports
nothing. The file holds only numbers from the findings, never the pasted words. The page itself does
not run Lean: it links to Lean’s own online checker, with the file in the part of the address after
`#`, and offers the file as a download. `scripts/verify_paper_check_lean.mjs` runs the pinned Lean
4.28.0 on the example and on 180 generated findings of every kind, checks the axioms used, and checks
that Lean refuses three false versions. A proof covers the arithmetic. It does not cover whether the
page copied the numbers correctly, whether the paper meant them that way, or whether the scores were
whole numbers.

## Results on real papers

Open-access articles from PubMed Central, downloaded on 28 December 2026. The rules were tuned on
two sets of 800 and then run once on a third set of 800 (one article of that set was also in an
earlier one). On the third set, before any further change: 3,765 numbers checked in 345 articles, 36
marked “can’t be right” or “doesn’t match”, and one average marked under the whole-number assumption.
Each of the 36 was read in its sentence by Claude, not by a person: 32 were disagreements between the
printed numbers and 4 were wrong marks. Three of those were percentages of a different total and one
was a garbled p-value; both causes were then fixed. Later the same day the wording “Of 120 patients, 45
(37.5%)” was added. On all 2,399 articles it brought 153 more numbers, 4 of them marked. The articles are not named here, because a mark is
a question and nobody has asked the authors. Counts are in
`docs/evidence/paper-check-v1/real-papers.json`.

### Words against their p-value (added 29 December 2026)

`public/paper-check-words.mjs` ties one claim (“significant”, “no significant …”, “did not differ”) to one
p-value in the same sentence and stays silent when a word allows another reading. It was built on 37,137
articles and then run once on 19,999 others: 31,644 claims with an exact p-value, 88 marks, of which Claude
read 46 as real clashes, 39 as wrong marks and 3 as unclear. Real clashes are rare in published papers, about
1.5 in 1,000 claims, so even a careful reader of sentences is wrong about half the time. The label is therefore
always “worth a look”. Counts are in `docs/evidence/paper-check-words-v1/real-papers.json`.

Fourteen of the articles were also read as PDFs. All opened. Every mark from the clean text
was also found in the PDF. The PDFs added numbers from tables and missed a few in the running text.

## What it builds on

The licences are in `public/paper-check-licenses.txt`.

* [paper-checks](https://github.com/nadeaujonny/paper-checks) (MIT): text patterns, p-value, range and
  percentage rules, and test cases. Rewritten in JavaScript.
* [scrutiny](https://github.com/lhdjung/scrutiny) (MIT): exact GRIM and GRIMMER rules and test cases.
* [jStat](https://github.com/jstat/jstat) (MIT): continued fractions for the beta and gamma functions.
* [PDF.js](https://github.com/mozilla/pdf.js) 6.5.438 (Apache-2.0): unchanged, in `public/vendor/`.

Read but not used: statcheck (GPL-3.0; the idea is credited, no code was copied) and
[sciproof](https://github.com/hayagrivai-labs/sciproof) (MIT), which records files and reruns
commands. sciproof fits a later step, where authors attach the run that produced a number.

## Limits

* It reads only the six patterns above. No marks does not mean that a paper is right.
* An average is tied to a group size only when both are in the same bracket or alone in one sentence.
* A mark says nothing about why a number is off, and nothing about the authors.
* No person outside the project has reviewed it, and no usability study has been run.
