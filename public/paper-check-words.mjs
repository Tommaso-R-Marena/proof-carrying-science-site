// Words against their own p-value: "a significant difference (p = 0.155)".
// Reads one sentence at a time and only speaks when one claim clearly belongs to one p-value.
// Runs on the reader's device. No network, no storage.

export const WORDS_VERSION = '1.2.0';

const ONE_P = String.raw`(?<![A-Za-z/])[pP]\s*(?:[- ]?[Vv]alues?)?\s*(?:of|was|is|were|:)?\s*(?<cmp>[=<>\u2264\u2265])\s*(?<val>0?\.\d+|1(?:\.0+)?|0)(?![\d.,\s]*(?:[\u00d7xX*]\s*10|[eE]\s*[-\u2013]?\s*\d))(?!\d|[.,]\s?\d)`;
const ANY_P = /(?<![A-Za-z])[pP]\s*(?:[- ]?[Vv]alues?)?\s*(?:of|was|is|were|:|s)?\s*[=<>\u2264\u2265]/g;

// A claim that there is no clear result. Only small words may stand between "no" and "significant".
const FILL = String.raw`(?:(?:a|an|any|the|be|been|being|have|has|had|was|were|is|are|did|do|does|show|showed|shown|showing|reach|reached|find|found|observe|observed|reveal|revealed|detect|detected|differ|vary|change|changed|other|overall|clear|such|to|statistically|statistical|yield|yielded|achieve|achieved|different|evidence|of|for|more|less|there|in|affect|influence|alter|by|vs|further)\s+){0,5}?`;
const NO_STRONG = new RegExp(String.raw`\b(?:no|not|nor|neither|never|without|cannot|didn['\u2019]t|wasn['\u2019]t|weren['\u2019]t|lack of|absence of|fail(?:ed|s|ing)? to)\s+` + FILL + String.raw`significan(?:t|tly|ce)\b|\bnon-?\s?(?:statistically[- ])?significan(?:t|tly|ce)\b|\binsignifican(?:t|tly)\b`, 'i');
const NO_PLAIN = /\b(?:did|do|does)(?: not|n['\u2019]t) (?:\w+ )?differ\b|\b(?:was|were|is|are) not (?:\w+ )?different\b|\b(?:there )?(?:was|were|is|are) no (?:\w+ ){0,2}?differences?\b|\b(?:found|showed|revealed|indicated|observed|detected) no (?:\w+ ){0,2}?differences?\b/i;
// A claim that there is one.
const YES = /\bsignifican(?:t|tly)\b/i;
const YES_PLAIN = /\bdiffered\b(?! (?:slightly|little))/i;
const ANY_NEGATION = /\b(?:no|not|nor|neither|never|none|without|cannot|lack\w*|absen\w+|fail\w*|unable|hardly|rarely|barely|nothing)\b|n['\u2019]t\b|\bnon-?\s?(?:statistically[- ])?signif|\binsignif/i;

// Words that give another reading, so nothing is said.
const HEDGE_YES = /less significant|least (?:\w+ )?signif|univaria|\bborder|other than|\bAUC\b|diagnostic accuracy|prediction of|risk factor|in both groups|all p|(?:genes?|drugs?|patients?) that were signif|\bedge of|ha?emodynamic|might|\bmay\b|could|\bbe (?:more |less )?signif|too (?:small|few|low|weak)|ceas|weakly|moderately|\bsub-?signif|to-signif|bordered|significantly similar|significant(?:ly)? (?:CAD|disease|stenosis|variables?|predictors?|parameters?|factors?|neurons?|genes?|pathways?|transcripts?|regression, incl|tumou?r regression|proteins?|SNPs?|loci|results?|digits)|most significant|above significant|to find|to (?:test|assess|examine|determine|check|see|detect|identify)|suggestive|besides|based on|non-?linear|fit(?:ted|ting)?\b|LT50|LD50|LC50|EC50|IC50|nott|non-allelic|selected|\buntil\b|\bi\.e\b|stepwise|marginal|slight|\btrend|\btend(?:ed|s|ing|ency)?\b|approach|\bnear|borderline|almost|close to|nominal|clinical(?:ly)? (?:\w+ )?signif|biological(?:ly)? signif|\bif\b|whether|unless|\blevels?\b[^.;]{0,20}(?:of|for) signif|signif\w+ (?:level|threshold|cut)|threshold|cut-?off|consider|criteri|defin|regard|deem|\bset (?:at|to)\b|\blos[et]\b|disappear|vanish|longer|less signif|least signif|un(?:likely|clear)|potential|possib|suggest\w* (?:a )?(?:possible|potential)|entered|candidate|variables? with|heterogen|homogene|normality|normal(?:ly)? distribut|Levene|Shapiro|Kolmogorov|Hosmer|goodness|sphericity|Mauchly|equivalen|inferior|one-?(?:tailed|sided)|90\s?%|Bonferroni|correct(?:ed|ion|ing)|\bFDR\b|adjust|q\s*[=<>]|hypothes[ie]s that|statistical(?:ly)? significance (?:was|is) (?:set|defin|accept|assum)|important|role|impact on (?:the )?(?:field|society)|proportion of|although|though|despite|however|whereas|while|\bbut\b|except|rather than|instead|only|interaction|respectively|between-study|I2|I\u00b2|publication bias|Egger|excluded|removed|threefold|clearly|covariate|propensity|balanc|equilibrium|reliab|\bICC\b|intraclass/i;
const HEDGE_NO = /marginal|borderline|\btrend|\buntil\b|\bi\.e\b|stepwise|\bbut\b|however|except|excepting|although|though|while|whereas|\bonly\b|apart from|aside from|unlike|other than|contrast|despite|\byet\b|still|after|correct(?:ed|ion|ing)|Bonferroni|\bFDR\b|adjust|threshold|cut-?off|consider|criteri|defin|\bset (?:at|to)\b|\blevels?\b[^.;]{0,20}(?:of|for) signif|signif\w+ level|clinical(?:ly)? (?:\w+ )?signif|biological(?:ly)? signif|heterogen|homogene|normality|normal(?:ly)? distribut|Levene|Shapiro|Kolmogorov|Hosmer|goodness|sphericity|Mauchly|equivalen|inferior|interaction|respectively|compared (?:to|with) (?:the )?(?:no|non)|than (?:the )?(?:no|non)|if\b|whether|unless|null hypothesis|hypothes[ie]s (?:of|that)|reject|one-?(?:tailed|sided)|not only|between-study|I2|I\u00b2|publication bias|Egger|significantly (?:higher|lower|greater|larger|longer|shorter|more|less|better|worse|increas|decreas|reduc|differ)[^.]*\bno\b|remain|reliab|\bICC\b|intraclass|agreement|correlation coefficient|although|baseline model|covariate|significance of the|insignificant (?:param|variab|predict|term|factor)|significant (?:param|variab|predict|term|factor)|elimination|raw p|among each other|difference between (?:the )?differences|AUC|area under|\bvaried\b|in univaria|not included|zero for/i;

// These count inside brackets too: they say that the p-value belongs to something else.
const IN_BRACKETS = /inter-?group|between-?group comparison|\bAUC\b|I\s?2\s*=|I\u00b2|\u03c4|\btau\b|random effects? model|common effect|fixed effects? model|raw p|p for|\bICC\b|intraclass|kappa|\balpha\b|marginal|\btrend|interaction|heterogen|\badj|Bonferroni|\bFDR\b|equivalen|inferior|one-?(?:tailed|sided)/i;

const num = (s) => Number(s);

/** What level a paper says it uses. Looks only at sentences that set one. */
export function levelOf(text) {
  const found = new Set();
  let strict = false;
  for (const s of String(text).split(/(?<=[.!?])\s+(?=[A-Z])/)) {
    if (!/signific|alpha|\u03b1/i.test(s) || !/consider|regard|deem|defin|accept|\bset\b|level|threshold|cut-?off|indicat|alpha|\u03b1|denot|represent/i.test(s)) continue;
    for (const m of s.matchAll(/(?<![\d.])0?\.\d+|(?<![\d.])\d+(?:\.\d+)?(?=\s*%)/g)) { let v = Number(m[0]); if (v >= 1) v /= 100; if (v <= 0.1) found.add(v); }
    if (/Bonferroni|corrected|FDR|false discovery|genome-?wide/i.test(s)) strict = true;
  }
  return { loose: found.has(0.1), strict: !found.has(0.05) && [...found].some((v) => v < 0.05), corrected: strict };
}

/** Which side of .05 a printed p-value is on: 'yes' (below), 'no' (above), or null when it can't be told. */
export function side(cmp, val) {
  const v = num(val);
  if (cmp === '=') return v < 0.05 ? 'yes' : v > 0.05 && v <= 1 ? 'no' : null;
  if (cmp === '<' || cmp === '\u2264') return v > 0 && v <= 0.05 ? 'yes' : null;
  return v >= 0.05 && v < 1 ? 'no' : null;
}

// Where one claim ends and the next begins.
const NEXT = /;|,?\s+\b(?:but|whereas|while|although|though|however|yet|with)\b|,\s+(?:and|or|which|suggesting|indicating)\b|\s+and\s+(?=(?:also|did|was|were|had|has|have|showed|raised|increased|decreased|significantly|no|not|there)\b)|\u2014|:\s|,\s+(?=(?:the|we|our|these|this|it|they)\s+(?:\w+\s+){0,3}?(?:was|were|is|are|had|did|showed|found)\b)/gi;
const AFTER = /^\s*[)\]]*(?:\s*,?\s*(?:which\s+)?(?:indicat|suggest|show|reveal|demonstrat|yield|confirm|reflect)|\s+(?:was\b|is\b|were\b|did\b|remain))/i;
const OTHER_CLAIM = /\b(?:higher|lower|greater|larger|smaller|longer|shorter|increas\w+|decreas\w+|rais\w+|reduc\w+|elevat\w+|more likely|less likely|positively|negatively|correlated|associated|improv\w+)\b/i;

// Keys to symbols in a table or figure, and sentences that only say how testing was done.
const LEGEND = /\*|\bns\b\s*[=,:]|denot|symbol|asterisk|superscript|letters?\b[^.]{0,40}\bindicat|hypothesis tests? (?:was|were)|statistical analys[ie]s (?:was|were) (?:done|performed|conducted)|considering where/i;
const depth = (t) => { let d = 0, low = 0; for (const c of t) { if (c === '(') d += 1; else if (c === ')') { d -= 1; low = Math.min(low, d); } } return low; };

/** The same text with everything inside brackets blanked out, so that a list in brackets is not read as a new clause. */
const blank = (t) => { let d = 0, out = ''; for (const c of t) { if (c === '(' || c === '[') { d += 1; out += c; } else if (c === ')' || c === ']') { d = Math.max(0, d - 1); out += c; } else out += d ? '_' : c; } return out; };

/** What stands in the bracket that is still open at the end of the text. */
const openBracket = (t) => { let d = 0; for (let i = t.length - 1; i >= 0; i -= 1) { if (t[i] === ')' || t[i] === ']') d += 1; else if (t[i] === '(' || t[i] === '[') { if (d === 0) return t.slice(i); d -= 1; } } return ''; };

/** "... behaviour (p = 0.521 between the two doses)": the bracket says which comparison the p-value is for. */
const opensBracket = (t) => /[([]\s*$/.test(t);

const lastClause = (part) => {
  // The claim has to sit in the last clause. "With the control group" is not a clause of its own.
  const cuts = [...blank(part).matchAll(NEXT)];
  const last = cuts.filter((m) => !(/with/i.test(m[0]) && !/\b(?:being|having|showing|similar|did|was|were|no|not|significan\w+)\b/i.test(part.slice(m.index)))).at(-1);
  return last ? part.slice(last.index) : part;
};

/** What one piece of text claims: 'yes', 'no' or null. */
function reads(part) {
  part = part.replace(/\bNO\b/g, 'N0');                                  // nitric oxide, not "no"
  const strongNo = NO_STRONG.exec(part), no = strongNo || NO_PLAIN.exec(part);
  if (no) {
    const rest = part.slice(0, no.index) + ' ' + part.slice(no.index + no[0].length);
    const tail = part.slice(no.index + no[0].length);
    if (depth(tail) < 0) return null;                                     // the claim sat in a bracket that has closed
    return YES.test(rest) || (OTHER_CLAIM.test(tail) && /\band\b|,/.test(tail)) ? null : { says: 'no', strong: Boolean(strongNo) };
  }
  const strong = [...part.matchAll(new RegExp(YES.source, 'gi'))].at(-1), yes = strong || YES_PLAIN.exec(part);
  return yes && !ANY_NEGATION.test(part) && depth(part.slice(yes.index)) >= 0 ? { says: 'yes', strong: Boolean(strong) } : null;
}

/**
 * The claims in one sentence that can be tied to one p-value.
 * Each: { at, end, cmp, val, side, says: 'yes'|'no', strong, clash }. Offsets are within the sentence.
 */
export function claimsIn(sentence, level = { loose: false, strict: false, corrected: false }) {
  const s = String(sentence), out = [];
  if (s.length > 1200 || LEGEND.test(s)) return out;
  const ps = [...s.matchAll(new RegExp(ONE_P, 'g'))], any = [...s.matchAll(ANY_P)].length;
  if (!ps.length || any !== ps.length) return out;                       // a p-value we can't read: stay silent
  if (/\brespectively\b/i.test(s) && ps.length > 1) return out;
  // p-values that share one claim ("X (p = .2) and Y (p = .01)") are read together.
  const groups = [];
  ps.forEach((m, i) => {
    const before = s.slice(i ? ps[i - 1].index + ps[i - 1][0].length : 0, m.index);
    if (i && !YES.test(before) && !YES_PLAIN.test(before) && !NO_PLAIN.test(before)) groups.at(-1).ps.push(m);
    else groups.push({ before, ps: [m] });
  });
  for (const g of groups) {
    const first = g.ps[0], last = g.ps.at(-1), stop = last.index + last[0].length, after = s.slice(stop);
    if (/^\s*(?:,|and|\/|;)\s*0?\.\d+/.test(after)) continue;            // "p = 0.04, 0.03": a list
    if (first.groups.cmp !== '=' && /\bat\s+(?:the\s+|a\s+)?$|\bwith\s+(?:a\s+)?$|signifi\w+\s*\(?\s*$/i.test(g.before)) continue;   // "at p < .05", "significant (p < .05) differences": the bar, not a result
    if (/^\s*<\s*0?\.10?\b/.test(after)) continue;                             // "p = 0.08 < 0.1": another cut-off
    if (/^\s*(?:for|between|among|across)\b[^()]*[)\]]/.test(after) && opensBracket(g.before)) continue;
    if (/^\s*[-\u2013]\s*[<=]?\s*0?\.\d/.test(after)) continue;                 // a range of p-values
    if (/\b(?:raw|unadjusted|nominal|GOF|fit|overall|trend|heterogeneity)\s*$/i.test(g.before)) continue;
    if (/[([]\s*[A-Z][\w/+-]*\s+vs\.?\s+[A-Z][\w/+-]*[^()[\]]*$/.test(g.before)) continue;   // names another pair
    if (/^[^()]{0,40}\bvs\b/.test(after)) continue;                       // says which pair it belongs to
    let part = lastClause(g.before), claim = reads(part), context = '';
    if (!claim && !YES.test(g.before) && !NO_PLAIN.test(g.before) && g.ps.length === 1 && AFTER.test(after)) { part = after.split(NEXT)[0]; claim = reads(part); context = g.before; if (claim?.says === 'yes' && ANY_NEGATION.test(s)) claim = null; }
    if (!claim) continue;
    if (!context && /^\s*[)\]]*\s+(?:was|were|is|are|had)\b/.test(after)) continue;         // the p-value belongs to what comes next
    if (claim.says === 'no' && !context && YES.test(g.before.slice(0, g.before.length - part.length)) && /^\s*,?\s*and\b/i.test(part)) continue;   // two claims, one p-value
    if (claim.says === 'yes' && ANY_NEGATION.test(s.slice(0, first.index) + ' ' + after.split(NEXT)[0])) continue;
    const sides = g.ps.map((m) => side(m.groups.cmp, m.groups.val));
    if (sides.includes(null)) continue;
    const agree = sides.some((x) => x === claim.says);
    const hedge = (claim.says === 'yes' ? HEDGE_YES : HEDGE_NO).test(blank(context + part) + ' ' + openBracket(g.before) + ' ' + s.slice(first.index, stop) + after.split(/[)\]]/)[0].slice(0, 40));
    if (!agree && (hedge || IN_BRACKETS.test(context + part + ' ' + s.slice(first.index, stop)))) continue;
    for (const [i, m] of g.ps.entries()) {
      const v = num(m.groups.val);
      if (agree && sides[i] !== claim.says) continue;
      let clash = !agree;
      if (clash && claim.says === 'yes' && (level.loose && m.groups.cmp === '=' && v <= 0.1)) clash = false;
      if (clash && claim.says === 'yes' && m.groups.cmp !== '=' && v !== 0.05) continue;
      if (clash && claim.says === 'no' && (level.strict || (level.corrected && v > 0.001))) continue;
      out.push({ at: m.index, end: m.index + m[0].length, cmp: m.groups.cmp, val: m.groups.val, side: sides[i], ...claim, clash });
    }
  }
  return out;
}
