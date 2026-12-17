import { BatchProcessConfig, BatchRecipe } from './batchProcessor';

/**
 * Zero-eval Sandboxed Per-Pixel Filter Script Compiler & Evaluator
 * Pure recursive-descent tokenizer/AST engine — NEVER calls eval() or new Function().
 */

export interface FilterScriptPreset {
  id: string;
  name: string;
  description: string;
  code: string;
}

export const FILTER_SCRIPT_PRESETS: FilterScriptPreset[] = [
  {
    id: 'split-tone-amber-slate',
    name: 'Amber / Slate Split-Tone',
    description: 'Warm amber highlights + cool slate shadows',
    code: [
      '// Normalized RGB/X/Y in [0..1], luma precomputed',
      'let hi = smoothstep(0.45, 0.9, luma);',
      'let sh = 1.0 - smoothstep(0.1, 0.55, luma);',
      'r = clamp(r + hi * 0.14 - sh * 0.08, 0, 1);',
      'g = clamp(g + hi * 0.05 - sh * 0.02, 0, 1);',
      'b = clamp(b - hi * 0.10 + sh * 0.12, 0, 1);',
    ].join('\n'),
  },
  {
    id: 'solarize-duotone',
    name: 'Silver Solarize',
    description: 'Sabattier darkroom tone inversion curve',
    code: [
      'let invR = r > 0.5 ? 1.0 - (r - 0.5) * 1.9 : r * 1.8;',
      'let invG = g > 0.5 ? 1.0 - (g - 0.5) * 1.9 : g * 1.8;',
      'let invB = b > 0.5 ? 1.0 - (b - 0.5) * 1.9 : b * 1.8;',
      'r = clamp(mix(r, invR, 0.85), 0, 1);',
      'g = clamp(mix(g, invG, 0.85), 0, 1);',
      'b = clamp(mix(b, invB, 0.85), 0, 1);',
    ].join('\n'),
  },
  {
    id: 'cyanotype-vignette',
    name: 'Cyanotype Darkroom',
    description: 'Prussian blue iron print with radial edge falloff',
    code: [
      'let dx = x - 0.5;',
      'let dy = y - 0.5;',
      'let vig = 1.0 - clamp((dx * dx + dy * dy) * 1.35, 0, 0.75);',
      'let tone = pow(luma * vig, 0.92);',
      'r = clamp(tone * 0.28, 0, 1);',
      'g = clamp(tone * 0.62, 0, 1);',
      'b = clamp(tone * 1.08 + 0.06, 0, 1);',
    ].join('\n'),
  },
  {
    id: 'thermal-infrared',
    name: 'False-Color Infrared',
    description: 'Aerochrome crimson foliage & cobalt skies',
    code: [
      'let vig = 1.0 - clamp(abs(x - 0.5) * 0.25, 0, 0.3);',
      'let newR = clamp(g * 1.15 + r * 0.2, 0, 1);',
      'let newG = clamp(b * 0.85, 0, 1);',
      'let newB = clamp(r * 0.72 * vig, 0, 1);',
      'r = newR;',
      'g = newG;',
      'b = newB;',
    ].join('\n'),
  },
];

type TokenKind = 'num' | 'ident' | 'op' | 'punct' | 'kw' | 'eof';

interface Token {
  kind: TokenKind;
  value: string;
  pos: number;
}

type ExprNode =
  | { type: 'num'; value: number }
  | { type: 'var'; name: string }
  | { type: 'unary'; op: '-' | '+'; arg: ExprNode }
  | { type: 'bin'; op: '+' | '-' | '*' | '/' | '%' | '>' | '<' | '>=' | '<='; left: ExprNode; right: ExprNode }
  | { type: 'ternary'; cond: ExprNode; thenExpr: ExprNode; elseExpr: ExprNode }
  | { type: 'call'; fn: string; args: ExprNode[] };

interface ScriptStatement {
  kind: 'let' | 'assign';
  target: string;
  expr: ExprNode;
}

const MAX_SCRIPT_CHARS = 2048;
const MAX_TOKENS = 280;
const ALLOWED_FUNCS = new Set([
  'sin',
  'cos',
  'abs',
  'min',
  'max',
  'clamp',
  'pow',
  'sqrt',
  'smoothstep',
  'mix',
  'lerp',
]);
const ALLOWED_OUTPUTS = new Set(['r', 'g', 'b', 'a']);
const BUILTIN_VARS = new Set(['r', 'g', 'b', 'a', 'x', 'y', 'luma', 'pi']);

function tokenizeScript(source: string): Token[] {
  if (source.length > MAX_SCRIPT_CHARS) {
    throw new Error(`Script exceeds maximum length of ${MAX_SCRIPT_CHARS} characters.`);
  }
  const tokens: Token[] = [];
  let i = 0;

  while (i < source.length) {
    const ch = source[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      const start = i;
      let dots = ch === '.' ? 1 : 0;
      i++;
      while (i < source.length && /[0-9.]/.test(source[i])) {
        if (source[i] === '.') dots++;
        i++;
      }
      const raw = source.slice(start, i);
      if (dots > 1 || raw === '.' || Number.isNaN(Number(raw))) {
        throw new Error(`Invalid numeric literal "${raw}" at position ${start}`);
      }
      tokens.push({ kind: 'num', value: raw, pos: start });
    } else if (/[a-zA-Z_]/.test(ch)) {
      const start = i;
      i++;
      while (i < source.length && /[a-zA-Z0-9_]/.test(source[i])) i++;
      const word = source.slice(start, i);
      if (word === 'let') {
        tokens.push({ kind: 'kw', value: 'let', pos: start });
      } else {
        tokens.push({ kind: 'ident', value: word, pos: start });
      }
    } else if ((ch === '>' || ch === '<') && source[i + 1] === '=') {
      tokens.push({ kind: 'op', value: ch + '=', pos: i });
      i += 2;
    } else if ('+-*/%><=?'.includes(ch)) {
      tokens.push({ kind: 'op', value: ch, pos: i });
      i++;
    } else if ('(),;:'.includes(ch)) {
      tokens.push({ kind: 'punct', value: ch, pos: i });
      i++;
    } else {
      throw new Error(`Disallowed character "${ch}" in sandbox script at position ${i}`);
    }

    if (tokens.length > MAX_TOKENS) {
      throw new Error(`Script exceeds maximum complexity (${MAX_TOKENS} tokens).`);
    }
  }

  tokens.push({ kind: 'eof', value: '', pos: source.length });
  return tokens;
}

class ScriptParser {
  private idx = 0;
  private depth = 0;
  private definedVars = new Set<string>(BUILTIN_VARS);

  constructor(private readonly tokens: Token[]) {}

  private peek(): Token {
    return this.tokens[this.idx] ?? this.tokens[this.tokens.length - 1];
  }

  private consume(): Token {
    const t = this.peek();
    if (t.kind !== 'eof') this.idx++;
    return t;
  }

  parseProgram(): ScriptStatement[] {
    const statements: ScriptStatement[] = [];
    while (this.peek().kind !== 'eof') {
      statements.push(this.parseStatement());
    }
    return statements;
  }

  private parseStatement(): ScriptStatement {
    const cur = this.peek();
    if (cur.kind === 'kw' && cur.value === 'let') {
      this.consume();
      const ident = this.consume();
      if (ident.kind !== 'ident') {
        throw new Error(`Expected variable name after "let" at position ${ident.pos}`);
      }
      if (BUILTIN_VARS.has(ident.value)) {
        throw new Error(`Cannot shadow built-in channel "${ident.value}" with let.`);
      }
      const eq = this.consume();
      if (eq.value !== '=') {
        throw new Error(`Expected "=" after "let ${ident.value}"`);
      }
      const expr = this.parseTernary();
      if (this.peek().value === ';') this.consume();
      this.definedVars.add(ident.value);
      return { kind: 'let', target: ident.value, expr };
    }

    if (cur.kind === 'ident') {
      const target = this.consume().value;
      if (!ALLOWED_OUTPUTS.has(target)) {
        throw new Error(`Can only assign to pixel outputs (r, g, b, a); got "${target}".`);
      }
      const eq = this.consume();
      if (eq.value !== '=') {
        throw new Error(`Expected "=" after "${target}"`);
      }
      const expr = this.parseTernary();
      if (this.peek().value === ';') this.consume();
      return { kind: 'assign', target, expr };
    }

    throw new Error(`Unexpected token "${cur.value}" at position ${cur.pos}`);
  }

  private enterDepth(): void {
    this.depth++;
    if (this.depth > 24) throw new Error('Expression nesting limit exceeded.');
  }

  private exitDepth(): void {
    this.depth = Math.max(0, this.depth - 1);
  }

  private parseTernary(): ExprNode {
    const cond = this.parseComparison();
    if (this.peek().value === '?') {
      this.consume();
      const thenExpr = this.parseTernary();
      const colon = this.consume();
      if (colon.value !== ':') throw new Error('Expected ":" in ternary expression');
      const elseExpr = this.parseTernary();
      return { type: 'ternary', cond, thenExpr, elseExpr };
    }
    return cond;
  }

  private parseComparison(): ExprNode {
    let left = this.parseAdditive();
    while (['>', '<', '>=', '<='].includes(this.peek().value)) {
      const op = this.consume().value as '>' | '<' | '>=' | '<=';
      const right = this.parseAdditive();
      left = { type: 'bin', op, left, right };
    }
    return left;
  }

  private parseAdditive(): ExprNode {
    let left = this.parseMultiplicative();
    while (this.peek().value === '+' || this.peek().value === '-') {
      const op = this.consume().value as '+' | '-';
      const right = this.parseMultiplicative();
      left = { type: 'bin', op, left, right };
    }
    return left;
  }

  private parseMultiplicative(): ExprNode {
    let left = this.parseUnary();
    while (this.peek().value === '*' || this.peek().value === '/' || this.peek().value === '%') {
      const op = this.consume().value as '*' | '/' | '%';
      const right = this.parseUnary();
      left = { type: 'bin', op, left, right };
    }
    return left;
  }

  private parseUnary(): ExprNode {
    if (this.peek().value === '-' || this.peek().value === '+') {
      const op = this.consume().value as '-' | '+';
      return { type: 'unary', op, arg: this.parseUnary() };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): ExprNode {
    this.enterDepth();
    try {
      const tok = this.consume();
      if (tok.kind === 'num') {
        return { type: 'num', value: Number(tok.value) };
      }
      if (tok.value === '(') {
        const inner = this.parseTernary();
        const close = this.consume();
        if (close.value !== ')') throw new Error('Unclosed "(" in expression');
        return inner;
      }
      if (tok.kind === 'ident') {
        if (this.peek().value === '(') {
          if (!ALLOWED_FUNCS.has(tok.value)) {
            throw new Error(`Function "${tok.value}" is not permitted in the pixel sandbox.`);
          }
          this.consume(); // '('
          const args: ExprNode[] = [];
          if (this.peek().value !== ')') {
            args.push(this.parseTernary());
            while (this.peek().value === ',') {
              this.consume();
              args.push(this.parseTernary());
            }
          }
          const close = this.consume();
          if (close.value !== ')') throw new Error(`Expected ")" after ${tok.value}(...)`);
          return { type: 'call', fn: tok.value, args };
        }
        if (!this.definedVars.has(tok.value)) {
          throw new Error(`Unknown identifier "${tok.value}" at position ${tok.pos}`);
        }
        return { type: 'var', name: tok.value };
      }
      throw new Error(`Unexpected token "${tok.value}" at position ${tok.pos}`);
    } finally {
      this.exitDepth();
    }
  }
}

function evalExpr(node: ExprNode, env: Record<string, number>): number {
  switch (node.type) {
    case 'num':
      return node.value;
    case 'var':
      return env[node.name] ?? 0;
    case 'unary': {
      const v = evalExpr(node.arg, env);
      return node.op === '-' ? -v : v;
    }
    case 'ternary': {
      const c = evalExpr(node.cond, env);
      return c > 0.5 ? evalExpr(node.thenExpr, env) : evalExpr(node.elseExpr, env);
    }
    case 'bin': {
      const l = evalExpr(node.left, env);
      const r = evalExpr(node.right, env);
      switch (node.op) {
        case '+': return l + r;
        case '-': return l - r;
        case '*': return l * r;
        case '/': return Math.abs(r) < 1e-6 ? 0 : l / r;
        case '%': return Math.abs(r) < 1e-6 ? 0 : l % r;
        case '>': return l > r ? 1 : 0;
        case '<': return l < r ? 1 : 0;
        case '>=': return l >= r ? 1 : 0;
        case '<=': return l <= r ? 1 : 0;
      }
    }
    case 'call': {
      const a0 = node.args[0] ? evalExpr(node.args[0], env) : 0;
      const a1 = node.args[1] ? evalExpr(node.args[1], env) : 0;
      const a2 = node.args[2] ? evalExpr(node.args[2], env) : 0;
      switch (node.fn) {
        case 'sin': return Math.sin(a0);
        case 'cos': return Math.cos(a0);
        case 'abs': return Math.abs(a0);
        case 'min': return Math.min(a0, a1);
        case 'max': return Math.max(a0, a1);
        case 'clamp': return Math.max(a1, Math.min(a2, a0));
        case 'pow': return Math.pow(Math.max(0, a0), a1);
        case 'sqrt': return Math.sqrt(Math.max(0, a0));
        case 'mix':
        case 'lerp':
          return a0 + (a1 - a0) * Math.max(0, Math.min(1, a2));
        case 'smoothstep': {
          const span = Math.max(1e-5, a1 - a0);
          const t = Math.max(0, Math.min(1, (a2 - a0) / span));
          return t * t * (3 - 2 * t);
        }
        default:
          return 0;
      }
    }
  }
}

export function validateFilterScript(code: string): {
  valid: boolean;
  error?: string;
  statementCount: number;
} {
  try {
    const tokens = tokenizeScript(code);
    const parser = new ScriptParser(tokens);
    const stmts = parser.parseProgram();
    return { valid: stmts.length > 0, error: stmts.length === 0 ? 'Script has no statements.' : undefined, statementCount: stmts.length };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Invalid filter script',
      statementCount: 0,
    };
  }
}

export function runSafePixelScriptBuffer(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  code: string
): Uint8ClampedArray {
  const tokens = tokenizeScript(code);
  const parser = new ScriptParser(tokens);
  const statements = parser.parseProgram();
  if (statements.length === 0) {
    throw new Error('Filter script must contain at least one statement.');
  }

  const out = new Uint8ClampedArray(src.length);
  const wDen = Math.max(1, width - 1);
  const hDen = Math.max(1, height - 1);
  const env: Record<string, number> = {
    r: 0,
    g: 0,
    b: 0,
    a: 1,
    x: 0,
    y: 0,
    luma: 0,
    pi: Math.PI,
  };

  for (let py = 0; py < height; py++) {
    env.y = py / hDen;
    for (let px = 0; px < width; px++) {
      env.x = px / wDen;
      const i = (py * width + px) * 4;
      const r0 = src[i] / 255;
      const g0 = src[i + 1] / 255;
      const b0 = src[i + 2] / 255;
      const a0 = src[i + 3] / 255;
      env.r = r0;
      env.g = g0;
      env.b = b0;
      env.a = a0;
      env.luma = 0.2126 * r0 + 0.7152 * g0 + 0.0722 * b0;

      for (let s = 0; s < statements.length; s++) {
        const st = statements[s];
        const v = evalExpr(st.expr, env);
        env[st.target] = Number.isFinite(v) ? v : 0;
      }

      out[i] = Math.max(0, Math.min(255, Math.round(env.r * 255)));
      out[i + 1] = Math.max(0, Math.min(255, Math.round(env.g * 255)));
      out[i + 2] = Math.max(0, Math.min(255, Math.round(env.b * 255)));
      out[i + 3] = Math.max(0, Math.min(255, Math.round(env.a * 255)));
    }
  }

  return out;
}

// ---------- PORTABLE BATCH STUDIO DROPLETS (.pmdroplet) ----------

export interface BatchDropletPackage {
  format: 'photomaster-droplet';
  version: 1;
  name: string;
  description: string;
  createdAt: string;
  config: Partial<BatchProcessConfig>;
}

export function serializeBatchDroplet(
  name: string,
  config: Partial<BatchProcessConfig>,
  description?: string
): string {
  const cleanName = name.trim().slice(0, 80) || 'Studio Batch Droplet';
  const payload: BatchDropletPackage = {
    format: 'photomaster-droplet',
    version: 1,
    name: cleanName,
    description:
      description?.trim() ||
      `${config.mode ?? 'preset'} · ${(config.exportFormat ?? 'jpeg').toUpperCase()}`,
    createdAt: new Date().toISOString(),
    config,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBatchDroplet(rawText: string): BatchRecipe {
  if (rawText.length > 65536) {
    throw new Error('Droplet file exceeds 64 KB safety limit.');
  }
  const parsed = JSON.parse(rawText) as Partial<BatchDropletPackage>;
  if (
    !parsed ||
    parsed.format !== 'photomaster-droplet' ||
    parsed.version !== 1 ||
    !parsed.config ||
    typeof parsed.config !== 'object'
  ) {
    throw new Error('Invalid .pmdroplet studio recipe file.');
  }

  const c = parsed.config;
  const safeConfig: Partial<BatchProcessConfig> = {
    mode: c.mode,
    presetId: typeof c.presetId === 'string' || c.presetId === null ? c.presetId : null,
    presetIntensity: typeof c.presetIntensity === 'number' ? c.presetIntensity : 85,
    autoEnhanceMode: c.autoEnhanceMode,
    manualAdjustments:
      c.manualAdjustments && typeof c.manualAdjustments === 'object'
        ? c.manualAdjustments
        : undefined,
    macroId: typeof c.macroId === 'string' || c.macroId === null ? c.macroId : null,
    aspectCrop: c.aspectCrop,
    resizeMode: c.resizeMode,
    resizePresetId: c.resizePresetId,
    maxLongEdge: typeof c.maxLongEdge === 'number' ? c.maxLongEdge : undefined,
    targetWidth: typeof c.targetWidth === 'number' ? c.targetWidth : undefined,
    targetHeight: typeof c.targetHeight === 'number' ? c.targetHeight : undefined,
    resolutionScale: c.resolutionScale,
    resolutionPresetId: c.resolutionPresetId,
    rotation90: c.rotation90,
    flipH: Boolean(c.flipH),
    flipV: Boolean(c.flipV),
    exportFormat: c.exportFormat ?? 'jpeg',
    exportQuality: typeof c.exportQuality === 'number' ? c.exportQuality : 92,
    outputSharpen: Boolean(c.outputSharpen),
    transparentBackground: Boolean(c.transparentBackground),
    iccProfile: c.iccProfile,
    bleedMm: typeof c.bleedMm === 'number' ? c.bleedMm : 0,
    cropMarks: Boolean(c.cropMarks),
    dpi: typeof c.dpi === 'number' ? c.dpi : 300,
    watermark: c.watermark,
    renameConfig: c.renameConfig,
  };

  return {
    id: `droplet-${Date.now().toString(36)}`,
    name: String(parsed.name || 'Imported Droplet').slice(0, 80),
    description: String(parsed.description || 'Imported .pmdroplet workflow').slice(0, 140),
    isBuiltin: false,
    config: safeConfig,
  };
}
