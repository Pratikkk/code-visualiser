// ---------------------------------------------------------------------------
// JavaScript tracer: executes AST and produces step-by-step trace.
// ---------------------------------------------------------------------------

import type { ASTNode, FuncDecl, Program } from "./parser";

export interface TraceStep {
  id: string;
  nodeId: string;
  desc: string;
  line: number;
  vars: { name: string; value: string; scope: string }[];
  output?: string;
  edgeId?: string;
  kind?: string;
}

export interface CallFrame {
  funcName: string;
  params: string[];
  locals: Map<string, any>;
  returnAddr: number;
}

export interface VarSnapshot {
  name: string;
  value: string;
  scope: string;
}

export class Tracer {
  private ast: Program;
  private steps: TraceStep[] = [];
  private globals = new Map<string, any>();
  private callStack: CallFrame[] = [];
  private currentLine = 0;
  private stepCounter = 0;
  private funcMap = new Map<string, FuncDecl>();
  
  // Optimization: track variable changes to avoid full snapshot on every step
  private prevGlobals = new Map<string, string>();
  private prevLocals = new Map<string, Map<string, string>>();

  constructor(ast: Program) {
    this.ast = ast;
    for (const node of ast.body) {
      if (node.type === "FunctionDeclaration") this.funcMap.set(node.name, node);
    }
  }

  trace(): TraceStep[] {
    this.executeBlock(this.ast.body, "global");
    return this.steps;
  }

  private executeBlock(body: ASTNode[], scope: string): any {
    for (const stmt of body) {
      const result = this.executeStatement(stmt, scope);
      if (result?.type === "return") return result.value;
    }
    return undefined;
  }

  private executeStatement(stmt: ASTNode, scope: string): any {
    this.currentLine = (stmt as any).line ?? this.currentLine;

    switch (stmt.type) {
      case "VariableDeclaration":
        this.globals.set(stmt.name, this.evaluate(stmt.init, scope));
        this.recordStep(stmt, scope, `declare ${stmt.kind} ${stmt.name} = ${this.formatValue(this.globals.get(stmt.name))}`);
        break;
      case "FunctionDeclaration":
        this.globals.set(stmt.name, { type: "function", decl: stmt });
        break;
      case "IfStatement":
        this.recordStep(stmt, scope, `if (${this.formatValue(this.evaluate(stmt.test, scope))})`);
        const testVal = this.evaluate(stmt.test, scope);
        if (testVal) this.executeStatement(stmt.consequent, scope);
        else if (stmt.alternate) this.executeStatement(stmt.alternate, scope);
        break;
      case "ForStatement":
        if (stmt.init) this.executeStatement(stmt.init, scope);
        while (this.evaluate(stmt.test, scope)) {
          this.executeStatement(stmt.body, scope);
          if (stmt.update) this.executeStatement(stmt.update, scope);
        }
        break;
      case "WhileStatement":
        while (this.evaluate(stmt.test, scope)) {
          this.executeStatement(stmt.body, scope);
        }
        break;
      case "ReturnStatement":
        return { type: "return", value: stmt.value ? this.evaluate(stmt.value, scope) : undefined };
      case "BlockStatement":
        this.executeBlock(stmt.body, scope);
        break;
      case "ExpressionStatement":
        this.evaluate(stmt.expression, scope);
        break;
      case "BreakStatement":
        return { type: "break" };
      case "ContinueStatement":
        return { type: "continue" };
    }
    return undefined;
  }

  private evaluate(node: ASTNode, scope: string): any {
    if (!node) return undefined;
    switch (node.type) {
      case "Literal": return node.value;
      case "Identifier": return this.globals.get(node.name) ?? this.findInScope(node.name, scope);
      case "BinaryExpression": {
        const left = this.evaluate(node.left, scope);
        const right = this.evaluate(node.right, scope);
        return this.applyBinary(node.operator, left, right);
      }
      case "UnaryExpression": {
        const arg = this.evaluate(node.argument, scope);
        return this.applyUnary(node.operator, arg);
      }
      case "CallExpression": return this.callFunction(node.callee, node.arguments, scope);
      case "AssignmentExpression": {
        const value = this.evaluate(node.right, scope);
        if (node.left.type === "Identifier") this.globals.set(node.left.name, value);
        return value;
      }
      case "LogicalExpression": {
        const left = this.evaluate(node.left, scope);
        if (node.operator === "&&") return left && this.evaluate(node.right, scope);
        if (node.operator === "||") return left || this.evaluate(node.right, scope);
        return left;
      }
      case "MemberExpression": {
        const obj = this.evaluate(node.object, scope);
        return obj?.[node.property.name];
      }
    }
    return undefined;
  }

  private callFunction(callee: ASTNode, args: ASTNode[], scope: string): any {
    if (callee.type === "MemberExpression" && callee.object.type === "Identifier" && callee.object.name === "console") {
      const method = callee.property.name;
      const values = args.map(a => this.evaluate(a, scope));
      if (method === "log") {
        const output = values.map(this.formatValue).join(" ");
        this.recordStep({ type: "CallExpression", line: this.currentLine } as any, scope, `console.log(${output})`, output);
        return undefined;
      }
    }
    if (callee.type === "Identifier") {
      const func = this.globals.get(callee.name);
      if (func?.type === "function" && func.decl) {
        const params = func.decl.params;
        const argValues = args.map(a => this.evaluate(a, scope));
        const newScope = `${func.decl.name}:${this.callStack.length}`;
        const frame: CallFrame = { funcName: func.decl.name, params, locals: new Map(), returnAddr: 0 };
        for (let i = 0; i < params.length; i++) frame.locals.set(params[i], argValues[i]);
        this.callStack.push(frame);
        this.recordStep({ type: "CallExpression", line: this.currentLine } as any, newScope, `call ${func.decl.name}(${argValues.map(this.formatValue).join(", ")})`);
        const result = this.executeBlock(func.decl.body, newScope);
        this.callStack.pop();
        return result?.value;
      }
    }
    return undefined;
  }

  private applyBinary(op: string, left: any, right: any): any {
    switch (op) {
      case "+": return left + right;
      case "-": return left - right;
      case "*": return left * right;
      case "/": return left / right;
      case "%": return left % right;
      case "==": return left == right;
      case "===": return left === right;
      case "!=": return left != right;
      case "!==": return left !== right;
      case "<": return left < right;
      case ">": return left > right;
      case "<=": return left <= right;
      case ">=": return left >= right;
      case "&&": return left && right;
      case "||": return left || right;
    }
    return undefined;
  }

  private applyUnary(op: string, arg: any): any {
    switch (op) {
      case "!": return !arg;
      case "-": return -arg;
      case "++": return ++arg;
      case "--": return --arg;
    }
    return undefined;
  }

  private formatValue(v: any): string {
    if (v === undefined) return "undefined";
    if (v === null) return "null";
    if (typeof v === "object") return JSON.stringify(v);
    return String(v);
  }

  private findInScope(name: string, scope: string): any {
    for (let i = this.callStack.length - 1; i >= 0; i--) {
      if (this.callStack[i].locals.has(name)) return this.callStack[i].locals.get(name);
    }
    return this.globals.get(name);
  }

  private recordStep(node: ASTNode, scope: string, desc: string, output?: string): void {
    // Optimization: only capture changed variables
    const vars: VarSnapshot[] = [];
    
    // Check globals for changes
    for (const [name, value] of this.globals) {
      if (typeof value !== "object" || value === null || value.type !== "function") {
        const formatted = this.formatValue(value);
        const prev = this.prevGlobals.get(name);
        if (prev !== formatted) {
          vars.push({ name, value: formatted, scope });
          this.prevGlobals.set(name, formatted);
        }
      }
    }
    
    // Check call stack locals for changes
    for (let i = 0; i < this.callStack.length; i++) {
      const frame = this.callStack[i];
      let prevFrame = this.prevLocals.get(frame.funcName);
      if (!prevFrame) {
        prevFrame = new Map();
        this.prevLocals.set(frame.funcName, prevFrame);
      }
      for (const [name, value] of frame.locals) {
        const formatted = this.formatValue(value);
        const prev = prevFrame.get(name);
        if (prev !== formatted) {
          vars.push({ name, value: formatted, scope: frame.funcName });
          prevFrame.set(name, formatted);
        }
      }
    }
    
    // If no changes but we need to record the step (e.g., control flow), include current state
    if (vars.length === 0 && this.steps.length > 0) {
      // Include a minimal snapshot for context
      for (const [name, value] of this.globals) {
        if (typeof value !== "object" || value === null || value.type !== "function") {
          vars.push({ name, value: this.formatValue(value), scope });
        }
      }
      for (const frame of this.callStack) {
        for (const [name, value] of frame.locals) {
          vars.push({ name, value: this.formatValue(value), scope: frame.funcName });
        }
      }
    }

    this.steps.push({
      id: String(this.stepCounter++),
      nodeId: `step-${this.stepCounter}`,
      desc,
      line: this.currentLine,
      vars,
      output,
      kind: node.type,
    });
  }
}