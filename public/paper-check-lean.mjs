// Turns the whole-number findings of Paper Check into proofs that Lean, a separate proof checker,
// can check without trusting this site. Core Lean only: no Mathlib, no imports.
import { decimal } from './paper-check-core.mjs';

const RULE = `/-- When can a / b be printed as k / scale?
Rounding up, rounding to even and cutting
short are all allowed. -/
def PrintsAs (a b k scale : Int) : Prop :=
  (2 * k - 1) * b ≤ 2 * scale * a ∧
  2 * scale * a < (2 * k + 2) * b
`;

const SPREAD_RULE = `def sumSq (xs : List Int) : Int :=
  (xs.map (fun x => x * x)).sum

/-- When can the standard deviation of these
points, divided by \`items\`, be printed as
k / scale? Dividing by n - 1 and dividing by n
are both allowed. -/
def SpreadPrintsAs (xs : List Int)
    (items k scale : Int) : Prop :=
  let n : Int := xs.length
  let v : Int := n * sumSq xs - xs.sum * xs.sum
  let fits (d : Int) : Prop :=
    (2 * k - 1) * (2 * k - 1) *
        (d * (items * items))
      ≤ 4 * (scale * scale) * v ∧
    4 * (scale * scale) * v
      < (2 * k + 2) * (2 * k + 2) *
        (d * (items * items))
  fits (n * (n - 1)) ∨ fits (n * n)

/-- Whole numbers and their squares add up to
two totals that are both odd or both even. -/
theorem sumSq_parity (xs : List Int) :
    (sumSq xs - xs.sum) % 2 = 0 := by
  induction xs with
  | nil => rfl
  | cons x xs ih =>
    have hx : (x * x - x) % 2 = 0 := by
      rcases Int.emod_two_eq x with h | h
      · obtain ⟨k, hk⟩ : ∃ k, x = 2 * k :=
          ⟨x / 2, by omega⟩
        subst hk
        have : 2 * k * (2 * k)
            = 2 * (k * (2 * k)) := by
          rw [Int.mul_assoc]
        rw [this]; omega
      · obtain ⟨k, hk⟩ : ∃ k, x = 2 * k + 1 :=
          ⟨x / 2, by omega⟩
        subst hk
        have : (2 * k + 1) * (2 * k + 1)
            = 2 * (k * (2 * k + 1))
              + (2 * k + 1) := by
          rw [Int.add_mul, Int.one_mul,
            Int.mul_assoc]
        rw [this]; omega
    unfold sumSq at ih ⊢
    simp only [List.map_cons, List.sum_cons]
    omega

/-- The squares cannot add up to less than when
all scores are as equal as possible. -/
theorem sumSq_least (q : Int) (xs : List Int) :
    (2 * q + 1) * xs.sum
      - xs.length * (q * (q + 1)) ≤ sumSq xs := by
  induction xs with
  | nil => simp [sumSq]
  | cons x xs ih =>
    have hx : (2 * q + 1) * x - q * (q + 1)
        ≤ x * x := by
      obtain ⟨d, hd⟩ : ∃ d, x = q + d :=
        ⟨x - q, by omega⟩
      subst hd
      have h1 : d ≤ d * d := by
        rcases (show d ≤ 0 ∨ 1 ≤ d by omega)
          with h | h
        · have := Int.mul_nonneg_of_nonpos_of_nonpos
            (show d ≤ 0 by omega)
            (show d ≤ 0 by omega)
          omega
        · have := Int.mul_le_mul_of_nonneg_left
            h (show 0 ≤ d by omega)
          omega
      have h2 : (2 * q + 1) * (q + d) = 2 * (q * q)
          + 2 * (q * d) + q + d := by
        rw [Int.add_mul, Int.one_mul,
          Int.mul_assoc, Int.mul_add]
        omega
      have h3 : (q + d) * (q + d) = q * q
          + 2 * (q * d) + d * d := by
        rw [Int.add_mul, Int.mul_add, Int.mul_add,
          Int.mul_comm d q]
        omega
      have h4 : q * (q + 1) = q * q + q := by
        rw [Int.mul_add, Int.mul_one]
      rw [h2, h3, h4]; omega
    unfold sumSq at ih ⊢
    simp only [List.map_cons, List.sum_cons,
      List.length_cons]
    have h5 : (2 * q + 1) * (x + xs.sum)
        = (2 * q + 1) * x + (2 * q + 1) * xs.sum := by
      rw [Int.mul_add]
    have h6 : ((xs.length + 1 : Nat) : Int)
          * (q * (q + 1))
        = xs.length * (q * (q + 1)) + q * (q + 1) := by
      rw [Int.natCast_add, Int.add_mul]
      simp
    rw [h5, h6]; omega
`;

const floorDiv = (a, b) => (a >= 0n ? a / b : -((-a + b - 1n) / b));
const name = (kind, i) => `${kind}_${i}`;
const people = (r) => (r.items > 1
  ? `${r.n} people, each with whole-number points\non ${r.items} questions`
  : `${r.n} people with whole-number scores`);

/** The proof of one finding, or null when it is not a whole-number fact. */
export function theorem(r, i) {
  if (r.verdict !== 'impossible') return null;
  if (r.kind === 'count') {
    const p = decimal(r.percent);
    return `/-- ${r.count} of ${r.n} is not ${r.percent}%. -/
theorem ${name('count', i)} :
    ¬ PrintsAs (100 * ${r.count}) ${r.n} ${p.k} ${p.scale} := by
  unfold PrintsAs; omega
`;
  }
  if (r.kind === 'share') {
    const p = decimal(r.percent);
    return `/-- No whole number of people out of ${r.n}
is ${r.percent}%. -/
theorem ${name('share', i)} (people : Int) :
    ¬ PrintsAs (100 * people) ${r.n} ${p.k} ${p.scale} := by
  unfold PrintsAs; omega
`;
  }
  const m = decimal(r.mean);
  if (r.kind === 'average') {
    return `/-- ${people(r)}
cannot average ${r.mean}. -/
theorem ${name('average', i)} (scores : List Int)
    (h : scores.length = ${r.n}) :
    ¬ PrintsAs scores.sum
        (scores.length * ${r.items}) ${m.k} ${m.scale} := by
  rw [h]; unfold PrintsAs
  generalize scores.sum = total
  omega
`;
  }
  if (r.kind === 'spread') {
    if (r.sums.length > 40) return null;
    const s = decimal(r.sd), n = BigInt(r.n);
    const each = r.sums.map((t) => `have least := sumSq_least ${floorDiv(BigInt(t), n)} scores`);
    const cases = r.sums.map((t) => `total = ${t}`).join(' ∨ ');
    const least = [...new Set(each)].map((line, k) => line.replace('least :=', `least${k} :=`));
    const names = least.map((_, k) => `least${k}`).join(' ');
    return `/-- ${people(r)}
cannot average ${r.mean} with a standard
deviation of ${r.sd}. -/
theorem ${name('spread', i)} (scores : List Int)
    (h : scores.length = ${r.n}) :
    ¬ (PrintsAs scores.sum
        (scores.length * ${r.items}) ${m.k} ${m.scale} ∧
      SpreadPrintsAs scores ${r.items} ${s.k} ${s.scale}) := by
  have parity := sumSq_parity scores
  ${least.join('\n  ')}
  unfold PrintsAs SpreadPrintsAs
  simp only [h] at ${names} ⊢
  generalize scores.sum = total at *
  generalize sumSq scores = squares at *
  intro ⟨mean, spread⟩
  have which : ${cases} := by
    omega
  rcases which with ${r.sums.map(() => 'rfl').join(' | ')} <;>
    omega
`;
  }
  return null;
}

/** A complete Lean file for these findings. Returns null when none of them can be proved. */
export function leanFile(results, { title = 'Paper Check' } = {}) {
  const proofs = [], names = [];
  for (const r of results) {
    const text = theorem(r, proofs.length + 1);
    if (text) { names.push(name(r.kind, proofs.length + 1)); proofs.push(text); }
  }
  if (!proofs.length) return null;
  const spread = names.some((n) => n.startsWith('spread'));
  return `/- ${title}

When Lean is done, "All Messages" shows ${names.length} blue ${names.length === 1 ? 'note' : 'notes'}, one for each proof. A red mark means that Lean refused a proof.

Lean checks the arithmetic. It cannot tell whether the numbers were copied correctly from the paper.

The average rule is GRIM (Brown and Heathers).${spread ? ' The spread rule is GRIMMER (Anaya; Allard).' : ''}
-/

${RULE}
${spread ? SPREAD_RULE + '\n' : ''}${proofs.join('\n')}
${names.map((n) => `#print axioms ${n}`).join('\n')}
`;
}

/** Opens the proof in Lean's own online checker. The text after # stays in the browser's address. */
export const LEAN_WEB = 'https://live.lean-lang.org/';
export const leanLink = (code) => `${LEAN_WEB}#code=${encodeURIComponent(code).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())}`;
