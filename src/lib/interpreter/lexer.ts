// ---------------------------------------------------------------------------
// JavaScript lexer for the interpreter.
// ---------------------------------------------------------------------------

export type TokenType =
  | "NUMBER" | "STRING" | "IDENTIFIER" | "KEYWORD" | "OPERATOR" | "PUNCTUATION"
  | "EOF" | "COMMENT";

export interface Token {
  type: TokenType;
  value: string;
  line: number;
  col: number;
}

const KEYWORDS = new Set([
  "let", "const", "var", "function", "return", "if", "else", "for", "while",
  "break", "continue", "console", "log", "true", "false", "null", "undefined",
  "typeof", "instanceof", "new", "this", "class", "extends", "super",
  "try", "catch", "finally", "throw", "switch", "case", "default",
]);

const OPERATORS = new Set([
  "+", "-", "*", "/", "%", "**", "=", "+=", "-=", "*=", "/=", "%=",
  "==", "===", "!=", "!==", "<", ">", "<=", ">=", "&&", "||", "!",
  "++", "--", "?", ":", "=>", "...",
]);

const PUNCTUATION = new Set(["(", ")", "{", "}", "[", "]", ",", ";", ".", ":"]);

export function tokenize(code: string): Token[] {
  const tokens: Token[] = [];
  let line = 1, col = 1, i = 0;

  const advance = (n = 1) => { i += n; col += n; };
  const peek = (offset = 0) => code[i + offset] ?? "";
  const addToken = (type: TokenType, value: string) => tokens.push({ type, value, line, col: col - value.length });

  while (i < code.length) {
    const ch = code[i];

    if (ch === "\n") { line++; col = 1; advance(); continue; }
    if (ch === " " || ch === "\t" || ch === "\r") { advance(); continue; }

    // Comments
    if (ch === "/" && peek(1) === "/") {
      advance(2);
      while (i < code.length && code[i] !== "\n") advance();
      continue;
    }
    if (ch === "/" && peek(1) === "*") {
      advance(2);
      while (i < code.length && !(code[i] === "*" && peek(1) === "/")) {
        if (code[i] === "\n") { line++; col = 1; }
        advance();
      }
      advance(2);
      continue;
    }

    // Numbers
    if (/\d/.test(ch)) {
      let start = i;
      advance(); // consume current digit
      while (/\d/.test(peek())) advance();
      if (peek() === "." && /\d/.test(peek(1))) { advance(); while (/\d/.test(peek())) advance(); }
      addToken("NUMBER", code.slice(start, i));
      continue;
    }

    // Strings
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      let start = i;
      advance();
      while (i < code.length && code[i] !== quote) {
        if (code[i] === "\\") advance(2);
        else advance();
      }
      advance();
      addToken("STRING", code.slice(start, i));
      continue;
    }

    // Identifiers / Keywords
    if (/[a-zA-Z_$]/.test(ch)) {
      let start = i;
      advance(); // consume current char
      while (/[a-zA-Z0-9_$]/.test(peek())) advance();
      const value = code.slice(start, i);
      addToken(KEYWORDS.has(value) ? "KEYWORD" : "IDENTIFIER", value);
      continue;
    }

    // Operators (2-char first)
    const twoChar = ch + peek(1);
    if (OPERATORS.has(twoChar)) { advance(2); addToken("OPERATOR", twoChar); continue; }
    if (OPERATORS.has(ch)) { advance(); addToken("OPERATOR", ch); continue; }

    // Punctuation
    if (PUNCTUATION.has(ch)) { advance(); addToken("PUNCTUATION", ch); continue; }

    // Unknown
    advance();
  }

  tokens.push({ type: "EOF", value: "", line, col });
  return tokens;
}