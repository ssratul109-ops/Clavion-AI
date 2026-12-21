/**
 * Converts accidental LaTeX math delimiters ($...$, $$...$$, \(...\), \[...\])
 * and LaTeX commands (\frac, \sqrt, \times, \Rightarrow, etc.) into clean
 * handwritten-notebook ("khata") math notation using Unicode symbols.
 *
 * Preserves fenced code blocks, inline code spans, shell variables, and
 * real currency values (e.g. "$50", "$100 to $200") completely untouched.
 */

const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '−': '⁻',
  '=': '⁼',
  '(': '⁽',
  ')': '⁾',
  n: 'ⁿ',
  i: 'ⁱ',
};

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
  '−': '₋',
  '=': '₌',
  '(': '₍',
  ')': '₎',
};

const LATEX_SYMBOL_MAP: Array<[RegExp, string]> = [
  [/\\(?:Rightarrow|implies)\b/g, '⇒'],
  [/\\(?:Leftrightarrow|iff)\b/g, '⇔'],
  [/\\(?:Leftarrow)\b/g, '⇐'],
  [/\\(?:rightarrow|to)\b/g, '→'],
  [/\\leftarrow\b/g, '←'],
  [/\\therefore\b/g, '∴'],
  [/\\because\b/g, '∵'],
  [/\\times\b/g, '×'],
  [/\\div\b/g, '÷'],
  [/\\cdot\b/g, '·'],
  [/\\pm\b/g, '±'],
  [/\\mp\b/g, '∓'],
  [/\\(?:leq|le)\b/g, '≤'],
  [/\\(?:geq|ge)\b/g, '≥'],
  [/\\(?:neq|ne)\b/g, '≠'],
  [/\\approx\b/g, '≈'],
  [/\\equiv\b/g, '≡'],
  [/\\propto\b/g, '∝'],
  [/\\infty\b/g, '∞'],
  [/\\degree\b|\\circ\b/g, '°'],
  [/\\angle\b/g, '∠'],
  [/\\triangle\b/g, '△'],
  [/\\perp\b/g, '⊥'],
  [/\\parallel\b/g, '∥'],
  [/\\sim\b/g, '∼'],
  [/\\in\b/g, '∈'],
  [/\\notin\b/g, '∉'],
  [/\\subset\b/g, '⊂'],
  [/\\subseteq\b/g, '⊆'],
  [/\\cup\b/g, '∪'],
  [/\\cap\b/g, '∩'],
  [/\\emptyset\b/g, '∅'],
  [/\\forall\b/g, '∀'],
  [/\\exists\b/g, '∃'],
  [/\\sum\b/g, '∑'],
  [/\\prod\b/g, '∏'],
  [/\\int\b/g, '∫'],
  [/\\partial\b/g, '∂'],
  [/\\nabla\b/g, '∇'],
  [/\\alpha\b/g, 'α'],
  [/\\beta\b/g, 'β'],
  [/\\gamma\b/g, 'γ'],
  [/\\delta\b/g, 'δ'],
  [/\\Delta\b/g, 'Δ'],
  [/\\epsilon\b|\\varepsilon\b/g, 'ε'],
  [/\\theta\b/g, 'θ'],
  [/\\lambda\b/g, 'λ'],
  [/\\mu\b/g, 'μ'],
  [/\\pi\b/g, 'π'],
  [/\\rho\b/g, 'ρ'],
  [/\\sigma\b/g, 'σ'],
  [/\\Sigma\b/g, 'Σ'],
  [/\\phi\b|\\varphi\b/g, 'φ'],
  [/\\omega\b/g, 'ω'],
  [/\\Omega\b/g, 'Ω'],
  [/\\(?:cdots|ldots|dots)\b/g, '…'],
  [/\\sin\b/g, 'sin'],
  [/\\cos\b/g, 'cos'],
  [/\\tan\b/g, 'tan'],
  [/\\cot\b/g, 'cot'],
  [/\\sec\b/g, 'sec'],
  [/\\csc\b/g, 'csc'],
  [/\\log\b/g, 'log'],
  [/\\ln\b/g, 'ln'],
  [/\\lim\b/g, 'lim'],
  [/\\max\b/g, 'max'],
  [/\\min\b/g, 'min'],
  [/\\mod\b/g, 'mod'],
  [/\\(?:quad|qquad)\b/g, '  '],
  [/\\[,;:!]/g, ' '],
  [/\\left\s*/g, ''],
  [/\\right\s*/g, ''],
  [/\\displaylimits\b|\\limits\b/g, ''],
];

function readBraceGroup(str: string, openIdx: number): { content: string; endIdx: number } | null {
  if (str[openIdx] !== '{') return null;
  let depth = 0;
  for (let i = openIdx; i < str.length; i += 1) {
    if (str[i] === '{' && str[i - 1] !== '\\') {
      depth += 1;
    } else if (str[i] === '}' && str[i - 1] !== '\\') {
      depth -= 1;
      if (depth === 0) {
        return { content: str.slice(openIdx + 1, i), endIdx: i };
      }
    }
  }
  return null;
}

function wrapIfComplex(expr: string): string {
  const trimmed = expr.trim();
  if (!trimmed) return '';
  if (/^[a-zA-Z0-9\u0980-\u09FFπθ√⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉.]+$/.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('(') && trimmed.endsWith(')')) {
    return trimmed;
  }
  return `(${trimmed})`;
}

function toSuperscript(text: string): string | null {
  const chars = text.split('');
  if (chars.length === 0) return null;
  const out: string[] = [];
  for (const ch of chars) {
    const mapped = SUPERSCRIPT_MAP[ch];
    if (!mapped) return null;
    out.push(mapped);
  }
  return out.join('');
}

function toSubscript(text: string): string | null {
  const chars = text.split('');
  if (chars.length === 0) return null;
  const out: string[] = [];
  for (const ch of chars) {
    const mapped = SUBSCRIPT_MAP[ch];
    if (!mapped) return null;
    out.push(mapped);
  }
  return out.join('');
}

function replaceLatexCommandWithBraces(input: string, cmdNames: string[], replacer: (args: string[]) => string, argCount: number): string {
  let result = '';
  let i = 0;
  const regex = new RegExp(`\\\\(?:${cmdNames.join('|')})\\b`);

  while (i < input.length) {
    const slice = input.slice(i);
    const match = regex.exec(slice);
    if (!match) {
      result += slice;
      break;
    }
    const start = i + match.index;
    result += input.slice(i, start);
    let cursor = start + match[0].length;
    const args: string[] = [];
    let ok = true;

    for (let a = 0; a < argCount; a += 1) {
      while (cursor < input.length && /\s/.test(input[cursor])) cursor += 1;
      const grp = readBraceGroup(input, cursor);
      if (!grp) {
        ok = false;
        break;
      }
      args.push(grp.content);
      cursor = grp.endIdx + 1;
    }

    if (ok) {
      result += replacer(args);
      i = cursor;
    } else {
      result += match[0];
      i = start + match[0].length;
    }
  }
  return result;
}

export function convertLatexExprToNotebook(raw: string, options?: { preserveProse?: boolean }): string {
  const preserveProse = Boolean(options?.preserveProse);
  let s = raw;

  // Strip alignment/equation environments
  s = s.replace(/\\begin\{(?:aligned|align\*?|equation\*?|gather\*?|split|cases)\}/g, '');
  s = s.replace(/\\end\{(?:aligned|align\*?|equation\*?|gather\*?|split|cases)\}/g, '');
  if (!preserveProse) {
    s = s.replace(/\\\\/g, '\n');
    s = s.replace(/&\s*=/g, ' =');
    s = s.replace(/\s*&\s*/g, ' ');
  }

  // Convert nested commands iteratively (up to 6 passes for nested \frac/\sqrt)
  for (let pass = 0; pass < 6; pass += 1) {
    const before = s;
    s = replaceLatexCommandWithBraces(
      s,
      ['frac', 'dfrac', 'tfrac'],
      ([num, den]) => `${wrapIfComplex(num)} / ${wrapIfComplex(den)}`,
      2,
    );
    s = replaceLatexCommandWithBraces(
      s,
      ['sqrt'],
      ([inner]) => {
        const clean = inner.trim();
        return /^[a-zA-Z0-9πθ.]+$/.test(clean) ? `√${clean}` : `√(${clean})`;
      },
      1,
    );
    s = replaceLatexCommandWithBraces(
      s,
      ['text', 'textrm', 'mathrm', 'operatorname'],
      ([inner]) => inner,
      1,
    );
    s = replaceLatexCommandWithBraces(
      s,
      ['mathbf', 'textbf', 'boldsymbol', 'bm', 'boxed'],
      ([inner]) => inner.trim(),
      1,
    );
    s = replaceLatexCommandWithBraces(
      s,
      ['overline', 'bar'],
      ([inner]) => inner.trim(),
      1,
    );
    if (s === before) break;
  }

  // Handle \sqrt[n]{x}
  s = s.replace(/\\sqrt\s*\[([^\]]+)\]\s*\{([^{}]+)\}/g, (_m, root: string, val: string) => {
    const r = root.trim();
    const v = val.trim();
    if (r === '3') return `∛(${v})`;
    return `${toSuperscript(r) || `${r}-th`}√(${v})`;
  });

  // Replace standard LaTeX symbols
  for (const [pattern, replacement] of LATEX_SYMBOL_MAP) {
    s = s.replace(pattern, replacement);
  }

  // Convert escaped braces/percent/dollar
  s = s.replace(/\\([%{}])/g, '$1');
  s = s.replace(/\\\$/g, '$');

  // Superscripts: ^{...} and ^x
  s = s.replace(/\^\{([^{}]+)\}/g, (_m, exp: string) => {
    const sup = toSuperscript(exp.trim());
    return sup ?? `^(${exp.trim()})`;
  });
  s = s.replace(/\^([0-9ni+-])/g, (_m, ch: string) => SUPERSCRIPT_MAP[ch] ?? `^${ch}`);

  // Subscripts: _{...} and _d
  s = s.replace(/_\{([^{}]+)\}/g, (_m, sub: string) => {
    const mapped = toSubscript(sub.trim());
    return mapped ?? `_${sub.trim()}`;
  });
  s = s.replace(/_([0-9])/g, (_m, d: string) => SUBSCRIPT_MAP[d] ?? `_${d}`);

  if (preserveProse) {
    return s;
  }

  // Use clean minus sign between operands inside converted expressions
  s = s.replace(/(\S)\s-\s(\S)/g, '$1 − $2');
  // Clean excess spaces per line
  s = s
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
    .join('\n');

  return s.trim();
}

function isLikelyInlineLatexMath(inner: string): boolean {
  const trimmed = inner.trim();
  if (!trimmed) return false;
  // Never treat pure currency amounts or price ranges as math
  if (/^\d+(?:,\d{3})*(?:\.\d+)?$/.test(trimmed)) return false;
  if (/^\d+(?:,\d{3})*(?:\.\d+)?\s+(?:to|and|or|per|for|in|at|of)\b/i.test(trimmed)) return false;
  if (/^\d+(?:,\d{3})*(?:\.\d+)?\s*[-–—]$/.test(trimmed)) return false;
  if (trimmed.includes('\\')) return true;
  if (/[=+*/^_<>≤≥≠≈±×÷√πθ−]/.test(trimmed)) return true;
  // Subtraction expressions like $x - y$, $a-b$, $5 - 3$
  if (/[a-zA-Z0-9\u0980-\u09FF)]\s*-\s*[a-zA-Z0-9\u0980-\u09FF(]/.test(trimmed)) return true;
  // Single math variable like $x$, $y$, $n$, $a$
  if (/^[a-zA-Z]$/.test(trimmed)) return true;
  // Simple algebraic term like $2x$, $3ab$, $f(x)$
  if (/^(?:\d+[a-zA-Z]{1,3}|[a-zA-Z]\([a-zA-Z0-9,\s]+\))$/.test(trimmed)) return true;
  return false;
}

const NOTEBOOK_LINE_START_RE =
  /^\s*(?:\*\*?)?(?:(?:দেওয়া আছে|দেওয়া আছে|আমরা জানি|সমাধান|ধরি|প্রমাণ|প্রশ্ন|সুতরাং|অতএব|যেখানে|এখানে|Deya ache|Amra jani|Somadhan|Sutotang|Sutorang|Given|Formula|Solution|Let|Therefore|Thus|Hence)(?=\s*[:*,]|$|\s)|(?:বা|Ba|Or),|∴|∵)/i;

const NOTEBOOK_HEADER_LINE_RE =
  /^\s*(?:\*\*)?(?:দেওয়া আছে|দেওয়া আছে|আমরা জানি|সমাধান|ধরি|প্রমাণ|Deya ache|Amra jani|Somadhan|Given|Formula|Solution):?(?:\*\*)?\s*$/i;

function isMathLikeLine(line: string): boolean {
  return (
    /[=²³⁴⁵⁶⁷⁸⁹⁰₀₁₂₃₄₅₆₇₈₉√∛÷×±−≤≥≠≈⇒∴∵]/.test(line) ||
    /(?:^|\s)(?:বা,|Ba,|Or,|∴)/.test(line)
  );
}

function polishNotebookLines(segment: string, hardBreaks: boolean): string {
  let out = segment;

  // 1) Simplify √(3) -> √3, √(x) -> √x (keep compound expressions like √(b² − 4ac) wrapped)
  out = out.replace(/√\(\s*([a-zA-Z0-9\u0980-\u09FFπθ]+)\s*\)/g, '√$1');

  // 2) Clean each line: replace spaced * multiplication on math lines & split crammed inline steps
  const expandedLines: string[] = [];
  for (const rawLine of out.split('\n')) {
    let line = rawLine;

    // Skip Markdown tables, headings, blockquotes, horizontal rules
    if (/^\s*(?:\||#{1,6}\s|>\s|---+$|\*\*\*+$)/.test(line)) {
      expandedLines.push(line);
      continue;
    }

    if (isMathLikeLine(line)) {
      // Replace spaced single-asterisk multiplication (never bullets or **bold** / *italic*)
      line = line.replace(/([a-zA-Z0-9\u0980-\u09FF²³⁴⁵⁶⁷⁸⁹⁰₀₁₂₃₄₅₆₇₈₉)\]])[ \t]+\*[ \t]+(?=[a-zA-Z0-9\u0980-\u09FF√∛(−-])/g, '$1 × ');

      // Split "সমাধান: বা, ..." onto its own vertical line
      line = line.replace(
        /((?:\*\*)?(?:সমাধান|Somadhan|Solution):(?:\*\*)?)[ \t]+((?:বা,|Ba,|Or,)\s+)/g,
        '$1\n$2',
      );

      // Split crammed inline "বা, ... বা, ..." / "Or, ... Or, ..." / "∴ উত্তর: ..." when equations are present
      if (line.includes('=')) {
        line = line.replace(/[ \t]+(বা,|Ba,|Or,|∴\s*(?:উত্তর|Uttor|Answer)\s*:)/g, '\n$1');
      }
    }

    expandedLines.push(...line.split('\n'));
  }

  if (!hardBreaks) {
    return expandedLines.join('\n');
  }

  // 3) Convert single newlines inside notebook math sequences into Markdown hard breaks (  \n)
  // so ReactMarkdown displays every step vertically beneath the previous one.
  const finalLines = expandedLines.map((line, idx) => {
    if (idx === expandedLines.length - 1) return line;
    const next = expandedLines[idx + 1];
    if (!line.trim() || !next.trim()) return line;
    if (/  $/.test(line)) return line;
    // Do not break list items, headings, tables, or blockquotes
    if (/^\s*(?:[-*+]\s|\d+[.)]\s|\||#{1,6}\s|>\s)/.test(next)) return line;

    const shouldBreak =
      NOTEBOOK_HEADER_LINE_RE.test(line) ||
      NOTEBOOK_LINE_START_RE.test(next) ||
      (NOTEBOOK_LINE_START_RE.test(line) && isMathLikeLine(next));

    return shouldBreak ? `${line}  ` : line;
  });

  return finalLines.join('\n');
}

function transformPlainTextSegment(segment: string, hardBreaks: boolean): string {
  let out = segment;

  // 1) Display math $$ ... $$
  out = out.replace(/\$\$([\s\S]+?)\$\$/g, (_m, inner: string) => {
    const converted = convertLatexExprToNotebook(inner);
    return converted ? `\n\n${converted}\n\n` : '';
  });

  // 2) Display math \[ ... \]
  out = out.replace(/\\\[([\s\S]+?)\\\]/g, (_m, inner: string) => {
    const converted = convertLatexExprToNotebook(inner);
    return converted ? `\n\n${converted}\n\n` : '';
  });

  // 3) Inline math \( ... \)
  out = out.replace(/\\\((.+?)\\\)/g, (_m, inner: string) => convertLatexExprToNotebook(inner));

  // 4) Inline math $ ... $ (guarded so real currency like $50 or $10 to $20 stays untouched)
  out = out.replace(/(^|[^\\$])\$([^\s$](?:[^\n$]*?[^\s$])?)\$(?!\d)/g, (full, prefix: string, inner: string) => {
    if (!isLikelyInlineLatexMath(inner)) {
      return full;
    }
    return `${prefix}${convertLatexExprToNotebook(inner)}`;
  });

  // 5) Catch stray bare LaTeX commands emitted without any $ wrapper
  if (/\\(?:frac|dfrac|tfrac|sqrt|times|div|cdot|pm|leq|geq|neq|approx|Rightarrow|rightarrow|therefore|because|boxed|left|right)\b/.test(out)) {
    out = convertLatexExprToNotebook(out, { preserveProse: true });
  }

  // 6) Teacher-style vertical notebook polish (handles plain non-LaTeX math too)
  out = polishNotebookLines(out, hardBreaks);

  return out;
}

/**
 * Formats Markdown text so math appears cleanly like a handwritten notebook page,
 * while leaving fenced code blocks and inline code spans completely untouched.
 */
export function formatNotebookMathMarkdown(
  content: string,
  options?: { hardBreaks?: boolean },
): string {
  if (!content) return content;

  const hasMathCue =
    content.includes('$') ||
    content.includes('\\') ||
    content.includes('√(') ||
    content.includes('বা,') ||
    content.includes('∴') ||
    content.includes('সমাধান:') ||
    content.includes('দেওয়া আছে:') ||
    content.includes('দেওয়া আছে:') ||
    content.includes('আমরা জানি:') ||
    content.includes(' * ') ||
    /\b(?:Somadhan|Deya ache|Amra jani|Or,):?/i.test(content);

  if (!hasMathCue) {
    return content;
  }

  const hardBreaks = Boolean(options?.hardBreaks);

  // Split by fenced code blocks first (``` ... ```)
  const fenceParts = content.split(/(```[\s\S]*?```)/g);
  return fenceParts
    .map((part, idx) => {
      if (idx % 2 === 1) return part; // Inside fenced code block
      // Split by inline code spans (`...`)
      const inlineParts = part.split(/(`[^`\n]+`)/g);
      return inlineParts
        .map((sub, sIdx) => {
          if (sIdx % 2 === 1) return sub; // Inside inline code span
          return transformPlainTextSegment(sub, hardBreaks);
        })
        .join('');
    })
    .join('');
}
