// ---------------------------------------------------------------------------
// Pyodide-based Python execution tracer
// Runs Python in the browser via WebAssembly and produces a trace compatible
// with aiTraceToResult (AiTraceJson format)
// ---------------------------------------------------------------------------

// Dynamic import to avoid "expression is too dynamic" errors in Next.js/Turbopack
let loadPyodideFn: ((options?: any) => Promise<any>) | null = null;

async function getLoadPyodide() {
  if (loadPyodideFn) return loadPyodideFn;
  const mod = await import("pyodide");
  loadPyodideFn = mod.loadPyodide;
  return loadPyodideFn;
}

interface PyTraceStep {
  nodeId: string;
  desc: string;
  line?: number;
  vars: Array<{ name: string; value: string; scope?: string }>;
  output?: string;
  error?: string;
}

interface PyTraceResult {
  nodes: Array<{ id: string; kind: string; label: string; line?: number; col?: number; row?: number; section?: string }>;
  edges: Array<{ id?: string; from: string; to: string; kind?: string; label?: string }>;
  steps: PyTraceStep[];
  error?: { message: string; line?: number };
}

let pyodideInstance: any = null;
let tracerModule: any = null;

async function initPyodide() {
  if (pyodideInstance) return pyodideInstance;
  const loadPyodide = await getLoadPyodide();
  pyodideInstance = await loadPyodide({
    indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.0/full/",
    stdout: () => {},
    stderr: () => {},
  });
  return pyodideInstance;
}

const TRACER_PY = `
import sys
import ast
import json
from typing import Any, Dict, List, Optional

class ExecutionTracer:
    def __init__(self):
        self.nodes: List[Dict[str, Any]] = []
        self.edges: List[Dict[str, Any]] = []
        self.steps: List[Dict[str, Any]] = []
        self.node_counter = 0
        self.edge_counter = 0
        self.current_section = "main"
        self.call_stack: List[str] = []
        self.variable_snapshots: Dict[str, Any] = {}
        self.last_line = 0
        
    def new_node(self, kind: str, label: str, line: int, col: int = 0, row: int = 0, section: str = None) -> str:
        self.node_counter += 1
        node_id = f"n{self.node_counter}"
        self.nodes.append({
            "id": node_id,
            "kind": kind,
            "label": label[:60],
            "line": line,
            "col": col,
            "row": row,
            "section": section or self.current_section
        })
        return node_id
    
    def new_edge(self, from_id: str, to_id: str, kind: str = "main", label: str = None) -> str:
        self.edge_counter += 1
        edge_id = f"e{self.edge_counter}"
        self.edges.append({
            "id": edge_id,
            "from": from_id,
            "to": to_id,
            "kind": kind,
            "label": label
        })
        return edge_id
    
    def record_step(self, node_id: str, desc: str, line: int, vars_changed: Dict[str, Any], output: str = None, error: str = None):
        vars_list = []
        for name, value in vars_changed.items():
            if isinstance(value, str):
                val_str = f'"{value}"'
            elif isinstance(value, bool):
                val_str = str(value).lower()
            elif value is None:
                val_str = "null"
            elif isinstance(value, (list, dict)):
                import json
                val_str = json.dumps(value)
            else:
                val_str = str(value)
            vars_list.append({"name": name, "value": val_str, "scope": self.current_section})
        
        self.steps.append({
            "nodeId": node_id,
            "desc": desc,
            "line": line,
            "vars": vars_list,
            "output": output,
            "error": error
        })

# Build a flowchart from AST
def build_flowchart(code: str) -> ExecutionTracer:
    tracer = ExecutionTracer()
    tree = ast.parse(code)
    
    # Add start node for main
    start_id = tracer.new_node("start", "START", 1, 0, 0, "main")
    prev_id = start_id
    
    def get_kind(node: ast.AST) -> str:
        if isinstance(node, (ast.Assign, ast.AugAssign, ast.AnnAssign)):
            return "process"
        elif isinstance(node, (ast.If, ast.While, ast.For)):
            return "decision"
        elif isinstance(node, (ast.Expr,)) and isinstance(node.value, ast.Call):
            func = node.value.func
            if isinstance(func, ast.Name) and func.id == "print":
                return "io"
        elif isinstance(node, ast.Return):
            return "return"
        elif isinstance(node, ast.Break):
            return "break"
        elif isinstance(node, ast.Continue):
            return "continue"
        elif isinstance(node, ast.FunctionDef):
            return "process"
        return "process"
    
    def get_label(node: ast.AST) -> str:
        try:
            return ast.get_source_segment(code, node) or ""
        except:
            return ""
    
    def walk_body(body: List[ast.AST], section: str, parent_node: str = None, col: int = 0, row: int = 0) -> str:
        nonlocal prev_id
        first_id = None
        last_id = None
        
        for i, stmt in enumerate(body):
            line = stmt.lineno
            kind = get_kind(stmt)
            label = get_label(stmt).strip()
            if not label:
                label = stmt.__class__.__name__
            
            node_id = tracer.new_node(kind, label, line, col, row, section)
            
            if first_id is None:
                first_id = node_id
            
            if prev_id and prev_id != node_id:
                tracer.new_edge(prev_id, node_id, "main")
            
            prev_id = node_id
            last_id = node_id
            
            # Handle nested structures
            if isinstance(stmt, ast.FunctionDef):
                # Function definition - add define node in main, then create function section
                tracer.current_section = f"fn:{stmt.name}"
                fn_start = tracer.new_node("start", f"call {stmt.name}({', '.join(a.arg for a in stmt.args.args)})", line, 0, 0, tracer.current_section)
                fn_prev = fn_start
                
                for j, fn_stmt in enumerate(stmt.body):
                    fn_line = fn_stmt.lineno
                    fn_kind = get_kind(fn_stmt)
                    fn_label = get_label(fn_stmt).strip() or fn_stmt.__class__.__name__
                    fn_node = tracer.new_node(fn_kind, fn_label, fn_line, 0, j, tracer.current_section)
                    tracer.new_edge(fn_prev, fn_node, "main")
                    fn_prev = fn_node
                    
                    # Handle nested structures in function
                    if isinstance(fn_stmt, (ast.If, ast.While, ast.For)):
                        fn_prev = walk_body(fn_stmt.body, tracer.current_section, fn_node, col + 1, j + 1)
                
                fn_end = tracer.new_node("end", f"return {stmt.name}", fn_stmt.lineno if stmt.body else line, 0, len(stmt.body), tracer.current_section)
                tracer.new_edge(fn_prev, fn_end, "main")
                
                tracer.current_section = "main"
                # In main, add call node placeholder
                call_id = tracer.new_node("io", f"call {stmt.name}(...)", line, col, row + 1, "main")
                tracer.new_edge(prev_id, call_id, "main")
                prev_id = call_id
                
            elif isinstance(stmt, ast.If):
                # If statement - create decision node and branches
                test_label = get_label(stmt.test).strip() if hasattr(stmt, 'test') else "condition"
                decision_id = tracer.new_node("decision", test_label, line, col, row, section)
                if prev_id != decision_id:
                    tracer.new_edge(prev_id, decision_id, "main")
                
                # True branch
                tracer.current_section = section
                true_prev = walk_body(stmt.body, section, decision_id, col + 1, row + 1)
                
                # False branch
                if stmt.orelse:
                    false_prev = walk_body(stmt.orelse, section, decision_id, col + 1, row + 1 + len(stmt.body))
                    tracer.new_edge(decision_id, false_prev, "false", "false")
                
                tracer.new_edge(decision_id, true_prev, "main", "true")
                
                # Join node after if
                join_id = tracer.new_node("join", "", line, col, row + max(len(stmt.body), len(stmt.orelse)) + 1, section)
                if true_prev:
                    tracer.new_edge(true_prev, join_id, "main")
                if stmt.orelse and false_prev:
                    tracer.new_edge(false_prev, join_id, "main")
                prev_id = join_id
                
            elif isinstance(stmt, ast.While):
                test_label = get_label(stmt.test).strip() if hasattr(stmt, 'test') else "condition"
                decision_id = tracer.new_node("decision", test_label, line, col, row, section)
                if prev_id != decision_id:
                    tracer.new_edge(prev_id, decision_id, "main")
                
                body_prev = walk_body(stmt.body, section, decision_id, col + 1, row + 1)
                tracer.new_edge(decision_id, body_prev, "main", "true")
                
                # Loop back
                if body_prev:
                    tracer.new_edge(body_prev, decision_id, "loop")
                
                # Exit edge
                join_id = tracer.new_node("join", "", line, col, row + len(stmt.body) + 1, section)
                tracer.new_edge(decision_id, join_id, "false", "false")
                if body_prev:
                    tracer.new_edge(body_prev, join_id, "main")
                prev_id = join_id
                
            elif isinstance(stmt, ast.For):
                test_label = get_label(stmt.iter).strip() if hasattr(stmt, 'iter') else "iterable"
                init_label = f"for {get_label(stmt.target).strip()} in {test_label}"
                init_id = tracer.new_node("process", init_label, line, col, row, section)
                if prev_id != init_id:
                    tracer.new_edge(prev_id, init_id, "main")
                
                decision_id = tracer.new_node("decision", "has next?", line, col, row + 1, section)
                tracer.new_edge(init_id, decision_id, "main")
                
                body_prev = walk_body(stmt.body, section, decision_id, col + 1, row + 2)
                tracer.new_edge(decision_id, body_prev, "main", "true")
                
                if body_prev:
                    tracer.new_edge(body_prev, decision_id, "loop")
                
                join_id = tracer.new_node("join", "", line, col, row + len(stmt.body) + 2, section)
                tracer.new_edge(decision_id, join_id, "false", "false")
                if body_prev:
                    tracer.new_edge(body_prev, join_id, "main")
                prev_id = join_id
        
        return last_id
    
    walk_body(tree.body, "main")
    
    # Add end node
    end_id = tracer.new_node("end", "END", tree.body[-1].lineno if tree.body else 1, 0, 999, "main")
    if prev_id and prev_id != end_id:
        tracer.new_edge(prev_id, end_id, "main")
    
    return tracer

# Execution simulator
class PythonSimulator:
    def __init__(self, tracer: ExecutionTracer, code: str):
        self.tracer = tracer
        self.code = code
        self.globals: Dict[str, Any] = {}
        self.locals_stack: List[Dict[str, Any]] = [{}]
        self.output_buffer: List[str] = []
        self.step_limit = 60
        self.steps_executed = 0
        self.node_visit_order: List[str] = []
        self.node_to_ast: Dict[str, ast.AST] = {}
        self._map_nodes_to_ast(tracer.nodes)
    
    def _map_nodes_to_ast(self, nodes):
        # Simple mapping - in reality would need more sophisticated mapping
        pass
    
    def _get_scope_vars(self, scope: str) -> Dict[str, Any]:
        if scope == "main" or scope == "global":
            return self.globals
        # Function scope
        for local in reversed(self.locals_stack):
            if "__fn_name__" in local and local["__fn_name__"] == scope.replace("fn:", ""):
                return local
        return self.globals
    
    def _format_value(self, val: Any) -> str:
        if isinstance(val, str):
            return f'"{val}"'
        elif isinstance(val, bool):
            return str(val).lower()
        elif val is None:
            return "null"
        elif isinstance(val, (list, dict)):
            import json
            return json.dumps(val)
        return str(val)
    
    def _record_vars(self, changed: Dict[str, Any], scope: str):
        vars_list = []
        for name, value in changed.items():
            vars_list.append({"name": name, "value": self._format_value(value), "scope": scope})
        return vars_list
    
    def execute(self) -> Dict[str, Any]:
        tree = ast.parse(self.code)
        self._execute_body(tree.body, "main")
        
        # Add final step at END node
        end_nodes = [n for n in self.tracer.nodes if n["kind"] == "end" and n["section"] == "main"]
        if end_nodes:
            self.tracer.record_step(end_nodes[0]["id"], "(trace truncated at 60 steps; program continues)" if self.steps_executed >= self.step_limit else "Program finished", 0, {})
        
        return {
            "nodes": self.tracer.nodes,
            "edges": self.tracer.edges,
            "steps": self.tracer.steps,
            "error": None
        }
    
    def _execute_body(self, body: List[ast.AST], section: str):
        for stmt in body:
            if self.steps_executed >= self.step_limit:
                break
            self._execute_stmt(stmt, section)
    
    def _execute_stmt(self, stmt: ast.AST, section: str):
        line = stmt.lineno
        
        # Find corresponding node
        node_id = self._find_node_id(stmt, section)
        if not node_id:
            return
        
        if isinstance(stmt, ast.Assign):
            for target in stmt.targets:
                if isinstance(target, ast.Name):
                    value = self._eval_expr(stmt.value)
                    self.globals[target.id] = value
                    self._record_step(node_id, f"{target.id} = {self._format_value(value)}", line, {target.id: value}, section)
        
        elif isinstance(stmt, ast.AugAssign):
            if isinstance(stmt.target, ast.Name):
                old_val = self.globals.get(stmt.target.id, 0)
                new_val = self._apply_aug(old_val, stmt.op, self._eval_expr(stmt.value))
                self.globals[stmt.target.id] = new_val
                self._record_step(node_id, f"{stmt.target.id} {self._op_to_str(stmt.op)}= {self._eval_expr(stmt.value)} -> {self._format_value(new_val)}", line, {stmt.target.id: new_val}, section)
        
        elif isinstance(stmt, ast.Expr) and isinstance(stmt.value, ast.Call):
            func = stmt.value.func
            if isinstance(func, ast.Name) and func.id == "print":
                args = [self._eval_expr(arg) for arg in stmt.value.args]
                output = " ".join(str(a) for a in args)
                self.output_buffer.append(output)
                self._record_step(node_id, f"print({', '.join(self._format_value(a) for a in args)})", line, {}, section, output)
        
        elif isinstance(stmt, ast.If):
            test_val = self._eval_expr(stmt.test)
            branch = "true" if test_val else "false"
            self._record_step(node_id, f"{self._get_source(stmt.test)} -> {branch}", line, {}, section)
            if test_val:
                self._execute_body(stmt.body, section)
            else:
                self._execute_body(stmt.orelse, section)
        
        elif isinstance(stmt, ast.While):
            while self._eval_expr(stmt.test) and self.steps_executed < self.step_limit:
                test_val = self._eval_expr(stmt.test)
                self._record_step(node_id, f"{self._get_source(stmt.test)} -> true", line, {}, section)
                self._execute_body(stmt.body, section)
            self._record_step(node_id, f"{self._get_source(stmt.test)} -> false", line, {}, section)
        
        elif isinstance(stmt, ast.For):
            iter_val = self._eval_expr(stmt.iter)
            if isinstance(stmt.target, ast.Name):
                for item in iter_val:
                    if self.steps_executed >= self.step_limit:
                        break
                    self.globals[stmt.target.id] = item
                    self._record_step(node_id, f"for {stmt.target.id} in {self._get_source(stmt.iter)} -> {self._format_value(item)}", line, {stmt.target.id: item}, section)
                    self._execute_body(stmt.body, section)
        
        elif isinstance(stmt, ast.FunctionDef):
            # Function definitions don't execute body, just record define
            self._record_step(node_id, f"define {stmt.name}", line, {}, section)
        
        elif isinstance(stmt, ast.Return):
            val = self._eval_expr(stmt.value) if stmt.value else None
            self._record_step(node_id, f"return {self._format_value(val)}", line, {}, section)
        
        self.steps_executed += 1
    
    def _find_node_id(self, stmt: ast.AST, section: str) -> Optional[str]:
        for node in self.tracer.nodes:
            if node["section"] == section and node["line"] == stmt.lineno:
                return node["id"]
        return None
    
    def _eval_expr(self, expr: ast.AST) -> Any:
        if isinstance(expr, ast.Constant):
            return expr.value
        elif isinstance(expr, ast.Name):
            return self.globals.get(expr.id, 0)
        elif isinstance(expr, ast.BinOp):
            left = self._eval_expr(expr.left)
            right = self._eval_expr(expr.right)
            return self._apply_binop(left, expr.op, right)
        elif isinstance(expr, ast.Compare):
            left = self._eval_expr(expr.left)
            for op, right in zip(expr.ops, expr.comparators):
                right_val = self._eval_expr(right)
                if not self._apply_cmp(left, op, right_val):
                    return False
                left = right_val
            return True
        elif isinstance(expr, ast.Call):
            if isinstance(expr.func, ast.Name) and expr.func.id == "range":
                args = [self._eval_expr(a) for a in expr.args]
                return list(range(*args))
            elif isinstance(expr.func, ast.Name) and expr.func.id == "len":
                return len(self._eval_expr(expr.args[0]))
        elif isinstance(expr, ast.List):
            return [self._eval_expr(e) for e in expr.elts]
        elif isinstance(expr, ast.Subscript):
            obj = self._eval_expr(expr.value)
            idx = self._eval_expr(expr.slice)
            return obj[idx]
        return None
    
    def _apply_binop(self, left: Any, op: ast.AST, right: Any) -> Any:
        import operator
        ops = {
            ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul,
            ast.Div: operator.truediv, ast.FloorDiv: operator.floordiv,
            ast.Mod: operator.mod, ast.Pow: operator.pow
        }
        return ops[type(op)](left, right)
    
    def _apply_cmp(self, left: Any, op: ast.AST, right: Any) -> bool:
        import operator
        ops = {
            ast.Eq: operator.eq, ast.NotEq: operator.ne, ast.Lt: operator.lt,
            ast.LtE: operator.le, ast.Gt: operator.gt, ast.GtE: operator.ge
        }
        return ops[type(op)](left, right)
    
    def _apply_aug(self, left: Any, op: ast.AST, right: Any) -> Any:
        return self._apply_binop(left, op, right)
    
    def _op_to_str(self, op: ast.AST) -> str:
        ops = {
            ast.Add: "+", ast.Sub: "-", ast.Mult: "*", ast.Div: "/",
            ast.FloorDiv: "//", ast.Mod: "%", ast.Pow: "**"
        }
        return ops.get(type(op), "?")
    
    def _get_source(self, node: ast.AST) -> str:
        try:
            return ast.get_source_segment(self.code, node) or ""
        except:
            return ""

# Main entry point
def trace_python(code: str) -> str:
    try:
        tracer = build_flowchart(code)
        simulator = PythonSimulator(tracer, code)
        result = simulator.execute()
        return json.dumps(result)
    except SyntaxError as e:
        return json.dumps({"nodes": [], "edges": [], "steps": [], "error": {"message": str(e.msg), "line": e.lineno or 0}})
    except Exception as e:
        return json.dumps({"nodes": [], "edges": [], "steps": [], "error": {"message": str(e), "line": 0}})
`

async function ensureTracerLoaded() {
  if (tracerModule) return;
  const pyodide = await initPyodide();
  await pyodide.runPythonAsync(TRACER_PY);
  tracerModule = pyodide.globals.get("trace_python");
}

export async function tracePythonLocal(code: string): Promise<PyTraceResult> {
  await ensureTracerLoaded();
  const pyodide = await initPyodide();
  
  // Pass code to Python and get JSON result
  const resultJson = await pyodide.runPythonAsync(`
import json
code = ${JSON.stringify(code)}
result = trace_python(code)
result
  `);
  
  const result = resultJson.toJs({ dict_converter: Object.fromEntries });
  return result as PyTraceResult;
}

export function isPyodideReady(): boolean {
  return pyodideInstance !== null;
}