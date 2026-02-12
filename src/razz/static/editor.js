const editor = document.getElementById("editor");
const consoleEl = document.getElementById("console");
const runBtn = document.getElementById("run");

let buffer = ['']; // array of lines
let cursor = { line: 0, col: 0 };

let isEditorFocused = false;

// selection state
let selecting = false;
let anchor = null; // {line,col} where drag started
let selection = null; // {start:{line,col}, end:{line,col}} normalized

// focus tracking (so we only draw the caret when focused)
editor.addEventListener("focus", () => {
  isEditorFocused = true;
  render();
});

editor.addEventListener("blur", () => {
  isEditorFocused = false;
  selecting = false;
  anchor = null;
  selection = null;
  render(); // removes caret + selection highlight
});

// click outside: blur editor (hides caret)
document.addEventListener("mousedown", (e) => {
  if (!editor.contains(e.target)) {
    editor.blur();
  }
});
// send heartbeat every 2 seconds
const heartbeatInterval = setInterval(() => {
  fetch("/heartbeat", { method: "POST" });
}, 5000);

// when tab/window is closed, stop heartbeats immediately
window.addEventListener("beforeunload", () => {
  clearInterval(heartbeatInterval);
  navigator.sendBeacon("/heartbeat");
});

// --- helpers ---
function escapeHtml(s) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
function clampCursor() {
  cursor.line = Math.max(0, Math.min(cursor.line, buffer.length - 1));
  cursor.col = Math.max(0, Math.min(cursor.col, buffer[cursor.line].length));
}

function samePos(a, b) {
  return a && b && a.line === b.line && a.col === b.col;
}

function comparePos(a, b) {
  if (a.line !== b.line) return a.line - b.line;
  return a.col - b.col;
}

function normalizeSelection(a, b) {
  if (!a || !b) return null;
  return comparePos(a, b) <= 0 ? { start: a, end: b } : { start: b, end: a };
}

// --- text editing ---
function insertChar(ch) {
  const line = buffer[cursor.line];
  buffer[cursor.line] = line.slice(0, cursor.col) + ch + line.slice(cursor.col);
  cursor.col += ch.length;
}

function backspace() {
  if (cursor.col > 0) {
    const line = buffer[cursor.line];
    buffer[cursor.line] = line.slice(0, cursor.col - 1) + line.slice(cursor.col);
    cursor.col--;
    return;
  }
  if (cursor.line > 0) {
    const prevLine = buffer[cursor.line - 1];
    const currentLine = buffer[cursor.line];
    cursor.col = prevLine.length;
    buffer[cursor.line - 1] = prevLine + currentLine;
    buffer.splice(cursor.line, 1);
    cursor.line--;
  }
}

function newline() {
  const line = buffer[cursor.line];
  const before = line.slice(0, cursor.col);
  const after = line.slice(cursor.col);
  buffer[cursor.line] = before;
  buffer.splice(cursor.line + 1, 0, after);
  cursor.line++;
  cursor.col = 0;
}

// movement
function moveLeft() {
  if (cursor.col > 0) cursor.col--;
  else if (cursor.line > 0) {
    cursor.line--;
    cursor.col = buffer[cursor.line].length;
  }
}
function moveRight() {
  const len = buffer[cursor.line].length;
  if (cursor.col < len) cursor.col++;
  else if (cursor.line < buffer.length - 1) {
    cursor.line++;
    cursor.col = 0;
  }
}
function moveUp() {
  if (cursor.line > 0) {
    cursor.line--;
    cursor.col = Math.min(cursor.col, buffer[cursor.line].length);
  }
}
function moveDown() {
  if (cursor.line < buffer.length - 1) {
    cursor.line++;
    cursor.col = Math.min(cursor.col, buffer[cursor.line].length);
  }
}

// --- measuring + mouse → (line,col) ---
// Assumption (for now): monospace font + fixed line-height (we set it in CSS)
function getMetrics() {
  const cs = window.getComputedStyle(editor);
  const lineHeight = parseFloat(cs.lineHeight); // from CSS
  const paddingLeft = parseFloat(cs.paddingLeft);
  const paddingTop = parseFloat(cs.paddingTop);

  // Measure one monospace character width using a hidden span
  const probe = document.createElement("span");
  probe.style.visibility = "hidden";
  probe.style.position = "absolute";
  probe.style.whiteSpace = "pre";
  probe.style.fontFamily = cs.fontFamily;
  probe.style.fontSize = cs.fontSize;
  probe.textContent = "M"; // monospace width proxy
  document.body.appendChild(probe);
  const charWidth = probe.getBoundingClientRect().width;
  document.body.removeChild(probe);

  return { lineHeight, charWidth, paddingLeft, paddingTop };
}

function posFromMouseEvent(e) {
  const { lineHeight, charWidth, paddingLeft, paddingTop } = getMetrics();
  const rect = editor.getBoundingClientRect();

  // mouse coords inside editor content box
  const x = (e.clientX - rect.left) + editor.scrollLeft - paddingLeft;
  const y = (e.clientY - rect.top) + editor.scrollTop - paddingTop;

  let line = Math.floor(y / lineHeight);
  line = Math.max(0, Math.min(line, buffer.length - 1));

  let col = Math.floor(x / charWidth);
  col = Math.max(0, Math.min(col, buffer[line].length));

  return { line, col };
}

// --- rendering with caret + selection ---
function render() {
  clampCursor();

  const sel = selection; // may be null

  const linesHtml = buffer.map((line, i) => {
    const breaks = new Set([0, line.length]);

    // caret breakpoint
    if (i === cursor.line) breaks.add(cursor.col);

    // selection breakpoints
    if (sel) {
      if (i === sel.start.line) breaks.add(sel.start.col);
      if (i === sel.end.line) breaks.add(sel.end.col);
      if (i > sel.start.line && i < sel.end.line) {
        breaks.add(0);
        breaks.add(line.length);
      }
    }

    const pts = Array.from(breaks).sort((a, b) => a - b);

    // compute selection range for this line (if any)
    let lineSelStart = null;
    let lineSelEnd = null;
    if (sel && i >= sel.start.line && i <= sel.end.line) {
      lineSelStart = (i === sel.start.line) ? sel.start.col : 0;
      lineSelEnd = (i === sel.end.line) ? sel.end.col : line.length;
    }

    let out = "";

    for (let j = 0; j < pts.length; j++) {
      const p = pts[j];

      // Insert caret at this breakpoint (between characters)
      if (isEditorFocused && i === cursor.line && p === cursor.col) {
        out += '<span class="caret"></span>';
      }

      const next = pts[j + 1];
      if (next === undefined) break;

      const segmentRaw = line.slice(p, next);
      if (segmentRaw.length === 0) continue;

      const segmentHtml = escapeHtml(segmentRaw);

      const selected =
        lineSelStart !== null &&
        p >= lineSelStart &&
        next <= lineSelEnd;

      out += selected ? `<span class="sel">${segmentHtml}</span>` : segmentHtml;
    }

    return out;
  });

  editor.innerHTML = linesHtml.join("\n");
}

// --- mouse handlers: click to place caret + drag selection ---
editor.addEventListener("mousedown", (e) => {
  editor.focus();
  e.preventDefault();

  selecting = true;
  const p = posFromMouseEvent(e);

  cursor = { ...p };
  anchor = { ...p };
  selection = null; // cleared until we drag
  render();
});

editor.addEventListener("mousemove", (e) => {
  if (!selecting) return;
  e.preventDefault();

  const p = posFromMouseEvent(e);
  cursor = { ...p };

  const norm = normalizeSelection(anchor, p);
  // If selection is empty, don't show highlight
  if (norm && !samePos(norm.start, norm.end)) selection = norm;
  else selection = null;

  render();
});

window.addEventListener("mouseup", () => {
  selecting = false;
  anchor = null;
});

// --- keyboard handling ---
editor.addEventListener("keydown", (e) => {
  // Ignore shortcuts (Ctrl/Cmd/Alt combos)
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  // typing/editing clears selection for now (we’ll handle replace-selection later)
  selection = null;

  if (e.key.length === 1) {
    insertChar(e.key);
    e.preventDefault();
    render();
    return;
  }

  if (e.key === "Backspace") {
    backspace();
    e.preventDefault();
    render();
    return;
  }

  if (e.key === "Enter") {
    newline();
    e.preventDefault();
    render();
    return;
  }

  if (e.key === "Tab") {
    insertChar("    ");
    e.preventDefault();
    render();
    return;
  }

  if (e.key === "ArrowLeft") { moveLeft(); e.preventDefault(); render(); return; }
  if (e.key === "ArrowRight") { moveRight(); e.preventDefault(); render(); return; }
  if (e.key === "ArrowUp") { moveUp(); e.preventDefault(); render(); return; }
  if (e.key === "ArrowDown") { moveDown(); e.preventDefault(); render(); return; }
});

// initial render
render();

// Run button uses buffer, not DOM
runBtn.addEventListener("click", async () => {
  const code = buffer.join("\n");

  const response = await fetch("/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });

  const result = await response.json();
  consoleEl.textContent =
    "STDOUT:\n" + (result.stdout || "") +
    "\n\nSTDERR:\n" + (result.stderr || "");
});
