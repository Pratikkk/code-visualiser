// ---------------------------------------------------------------------------
// JavaScript parser for the interpreter.
// ---------------------------------------------------------------------------

import type { Token, TokenType } from "./lexer";

export interface ASTNode {
  type: string;
  [key: string]: any;
}

export interface FuncDecl extends ASTNode {
  type: "FunctionDeclaration";
  name: string;
  params: string[];
  body: ASTNode[];
}

export interface Program extends ASTNode {
  type: "Program";
  body: ASTNode[];
}

export class Parser {
  private tokens: Token[];
  private pos = 0;

  constructor(tokens: Token[]) { this.tokens = tokens; }

parse(): Program {
    const body: ASTNode[] = [];
    while (!this.isAtEnd()) body.push(this.statement());
    return { type: "Program", body };
}

  private statement(): ASTNode {
    if (this.match("KEYWORD", "let") || this.match("KEYWORD", "const") || this.match("KEYWORD", "var")) {
      return this.variableDeclaration();
    }
    if (this.match("KEYWORD", "function")) return this.functionDeclaration();
    if (this.match("KEYWORD", "if")) return this.ifStatement();
    if (this.match("KEYWORD", "for")) return this.forStatement();
    if (this.match("KEYWORD", "while")) return this.whileStatement();
    if (this.match("KEYWORD", "return")) return this.returnStatement();
    if (this.match("KEYWORD", "break")) return { type: "BreakStatement" };
    if (this.match("KEYWORD", "continue")) return { type: "ContinueStatement" };
    if (this.match("PUNCTUATION", "{")) return this.blockStatement();
    return this.expressionStatement();
  }

  private variableDeclaration(): ASTNode {
    const kind = this.previous().value;
    const name = this.consume("IDENTIFIER", "Expected variable name").value;
    this.consume("OPERATOR", "=");
    const init = this.expression();
    this.consume("PUNCTUATION", ";");
    return { type: "VariableDeclaration", kind, name, init };
  }

  private functionDeclaration(): ASTNode {
    const name = this.consume("IDENTIFIER", "Expected function name").value;
    this.consume("PUNCTUATION", "(");
    const params: string[] = [];
    if (!this.check("PUNCTUATION", ")")) {
      do { params.push(this.consume("IDENTIFIER", "Expected parameter name").value); }
      while (this.match("PUNCTUATION", ","));
    }
    this.consume("PUNCTUATION", ")");
    this.consume("PUNCTUATION", "{");
    const body: ASTNode[] = [];
    while (!this.check("PUNCTUATION", "}") && !this.check("EOF")) body.push(this.statement());
    this.consume("PUNCTUATION", "}");
    return { type: "FunctionDeclaration", name, params, body };
  }

  private ifStatement(): ASTNode {
    this.consume("PUNCTUATION", "(");
    const test = this.expression();
    this.consume("PUNCTUATION", ")");
    const consequent = this.statement();
    let alternate: ASTNode | null = null;
    if (this.match("KEYWORD", "else")) alternate = this.statement();
    return { type: "IfStatement", test, consequent, alternate };
  }

  private forStatement(): ASTNode {
    this.consume("PUNCTUATION", "(");
    let init: ASTNode | null = null;
    if (!this.check("PUNCTUATION", ";")) init = this.statement();
    else this.consume("PUNCTUATION", ";");
    let test: ASTNode | null = null;
    if (!this.check("PUNCTUATION", ";")) test = this.expression();
    this.consume("PUNCTUATION", ";");
    let update: ASTNode | null = null;
    if (!this.check("PUNCTUATION", ")")) update = this.expression();
    this.consume("PUNCTUATION", ")");
    const body = this.statement();
    return { type: "ForStatement", init, test, update, body };
  }

  private whileStatement(): ASTNode {
    this.consume("PUNCTUATION", "(");
    const test = this.expression();
    this.consume("PUNCTUATION", ")");
    const body = this.statement();
    return { type: "WhileStatement", test, body };
  }

  private returnStatement(): ASTNode {
    const value = this.check("PUNCTUATION", ";") ? null : this.expression();
    this.consume("PUNCTUATION", ";");
    return { type: "ReturnStatement", value };
  }

  private blockStatement(): ASTNode {
    const body: ASTNode[] = [];
    while (!this.check("PUNCTUATION", "}") && !this.check("EOF")) body.push(this.statement());
    this.consume("PUNCTUATION", "}");
    return { type: "BlockStatement", body };
  }

  private expressionStatement(): ASTNode {
    const expr = this.expression();
    this.consume("PUNCTUATION", ";");
    return { type: "ExpressionStatement", expression: expr };
  }

  private expression(): ASTNode { return this.assignment(); }

  private assignment(): ASTNode {
    const left = this.logicalOr();
    if (this.match("OPERATOR", "=") || this.match("OPERATOR", "+=") || this.match("OPERATOR", "-=") ||
        this.match("OPERATOR", "*=") || this.match("OPERATOR", "/=") || this.match("OPERATOR", "%=")) {
      const operator = this.previous().value;
      const right = this.assignment();
      return { type: "AssignmentExpression", operator, left, right };
    }
    return left;
  }

  private logicalOr(): ASTNode {
    let left = this.logicalAnd();
    while (this.match("OPERATOR", "||")) {
      left = { type: "LogicalExpression", operator: "||", left, right: this.logicalAnd() };
    }
    return left;
  }

  private logicalAnd(): ASTNode {
    let left = this.equality();
    while (this.match("OPERATOR", "&&")) {
      left = { type: "LogicalExpression", operator: "&&", left, right: this.logicalAnd() };
    }
    return left;
  }

  private equality(): ASTNode {
    let left = this.comparison();
    while (this.match("OPERATOR", "==") || this.match("OPERATOR", "===") ||
           this.match("OPERATOR", "!=") || this.match("OPERATOR", "!==")) {
      left = { type: "BinaryExpression", operator: this.previous().value, left, right: this.comparison() };
    }
    return left;
  }

  private comparison(): ASTNode {
    let left = this.term();
    while (this.match("OPERATOR", "<") || this.match("OPERATOR", ">") ||
           this.match("OPERATOR", "<=") || this.match("OPERATOR", ">=")) {
      left = { type: "BinaryExpression", operator: this.previous().value, left, right: this.term() };
    }
    return left;
  }

  private term(): ASTNode {
    let left = this.factor();
    while (this.match("OPERATOR", "+") || this.match("OPERATOR", "-")) {
      left = { type: "BinaryExpression", operator: this.previous().value, left, right: this.factor() };
    }
    return left;
  }

  private factor(): ASTNode {
    let left = this.unary();
    while (this.match("OPERATOR", "*") || this.match("OPERATOR", "/") || this.match("OPERATOR", "%")) {
      left = { type: "BinaryExpression", operator: this.previous().value, left, right: this.unary() };
    }
    return left;
  }

  private unary(): ASTNode {
    if (this.match("OPERATOR", "!") || this.match("OPERATOR", "-") || this.match("OPERATOR", "++") || this.match("OPERATOR", "--")) {
      return { type: "UnaryExpression", operator: this.previous().value, argument: this.unary() };
    }
    return this.call();
  }

  private call(): ASTNode {
    let expr = this.primary();
    while (true) {
      if (this.match("PUNCTUATION", "(")) {
        const args: ASTNode[] = [];
        if (!this.check("PUNCTUATION", ")")) {
          do { args.push(this.expression()); } while (this.match("PUNCTUATION", ","));
        }
        this.consume("PUNCTUATION", ")");
        expr = { type: "CallExpression", callee: expr, arguments: args };
      }       else if (this.match("PUNCTUATION", ".")) {
        const propTok = this.consume(["IDENTIFIER", "KEYWORD"], "Expected property name");
        expr = { type: "MemberExpression", object: expr, property: { type: "Identifier", name: propTok.value } };
      } else break;
    }
    return expr;
  }

  private primary(): ASTNode {
    if (this.match("NUMBER")) return { type: "Literal", value: Number(this.previous().value) };
    if (this.match("STRING")) return { type: "Literal", value: this.previous().value.slice(1, -1) };
    if (this.match("KEYWORD", "true")) return { type: "Literal", value: true };
    if (this.match("KEYWORD", "false")) return { type: "Literal", value: false };
    if (this.match("KEYWORD", "null")) return { type: "Literal", value: null };
    if (this.match("IDENTIFIER")) return { type: "Identifier", name: this.previous().value };
    if (this.match("KEYWORD", "console")) return { type: "Identifier", name: "console" };
    if (this.match("PUNCTUATION", "(")) {
      const expr = this.expression();
      this.consume("PUNCTUATION", ")");
      return expr;
    }
    throw new Error(`Unexpected token: ${this.peek().value}`);
  }

  private match(type: TokenType, value?: string): boolean {
    if (this.check(type, value)) { this.pos++; return true; }
    return false;
  }

  private check(type: TokenType, value?: string): boolean {
    if (this.isAtEnd()) return false;
    const token = this.peek();
    return token.type === type && (value === undefined || token.value === value);
  }

  private consume(type: TokenType | TokenType[], message: string): Token {
    const types = Array.isArray(type) ? type : [type];
    if (!this.isAtEnd()) {
      const token = this.peek();
      if (types.some((t) => token.type === t)) return this.advance();
    }
    throw new Error(`${message} at line ${this.peek().line}`);
  }

  private advance(): Token { return this.tokens[this.pos++]; }
  private previous(): Token { return this.tokens[this.pos - 1]; }
  private peek(): Token { return this.tokens[this.pos]; }
  private isAtEnd(): boolean { return this.peek().type === "EOF"; }
}