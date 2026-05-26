# ELK Example Extension Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a VSCode extension that right-click on a `*.json` file in Explorer runs `Hakan-6666.java-elk-extension`'s ELK layout on it and writes the result to `<stem>.layout.json` alongside.

**Architecture:** Single-file TypeScript extension (`src/extension.ts`). Bridges the callback-based `PyPTO.elkLayout` command to async/await via a module-scoped `Map<id, {resolve, reject, timer}>` and an internal `_elkResult` receiver command. Depends on the upstream extension via `extensionDependencies`.

**Tech Stack:** TypeScript, VSCode Extension API (^1.80.0), Node 18+ (for `crypto.randomUUID`), `tsc` only (no bundler for v1), manual testing only (no `@vscode/test-electron`).

**Reference spec:** `docs/superpowers/specs/2026-05-26-elk-example-extension-design.md`

**Platform note:** Working directory is Windows (PowerShell). Commands shown use cross-platform npm/git syntax. Where shell-specific syntax is needed it's marked.

---

## Task 1: Project scaffolding

**Files:**
- Create: `.gitignore`
- Create: `.vscodeignore`
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `src/extension.ts`
- Create: `README.md`
- Create: `examples/sample-graph.json`

- [ ] **Step 1: Initialize git repo** (skip if already initialized)

Run: `git init`
Expected: `Initialized empty Git repository in C:/Users/Huawei/Projects/elk-example-extension/.git/`

- [ ] **Step 2: Create `.gitignore`**

Contents:
```
node_modules/
out/
*.vsix
.vscode-test/
```

- [ ] **Step 3: Create `.vscodeignore`**

Contents:
```
.vscode/**
.vscode-test/**
src/**
docs/**
examples/**
node_modules/**
**/*.ts
**/*.map
.gitignore
tsconfig.json
```

- [ ] **Step 4: Create `package.json`**

```json
{
  "name": "elk-example-extension",
  "displayName": "ELK Example Extension",
  "description": "Programmatically invokes Hakan-6666.java-elk-extension to compute ELK layout and writes the result to a file.",
  "version": "0.0.1",
  "publisher": "elk-example-publisher",
  "engines": { "vscode": "^1.80.0" },
  "main": "./out/extension.js",
  "extensionDependencies": ["Hakan-6666.java-elk-extension"],
  "activationEvents": [],
  "contributes": {
    "commands": [
      { "command": "elk-example.runLayout", "title": "Run ELK Layout" },
      { "command": "elk-example._elkResult", "title": "ELK Example: Internal Result Handler" }
    ],
    "menus": {
      "commandPalette": [
        { "command": "elk-example._elkResult", "when": "false" },
        { "command": "elk-example.runLayout", "when": "false" }
      ],
      "explorer/context": [
        {
          "command": "elk-example.runLayout",
          "when": "resourceExtname == .json",
          "group": "7_modification"
        }
      ]
    },
    "configuration": {
      "title": "ELK Example",
      "properties": {
        "elkExample.timeoutMs": {
          "type": "number",
          "default": 60000,
          "minimum": 1000,
          "description": "Timeout in milliseconds for the ELK layout request."
        }
      }
    }
  },
  "scripts": {
    "compile": "tsc -p ./",
    "watch": "tsc -watch -p ./",
    "vscode:prepublish": "npm run compile"
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "@types/vscode": "^1.80.0",
    "typescript": "^5.0.0"
  }
}
```

- [ ] **Step 5: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "module": "commonjs",
    "target": "ES2020",
    "lib": ["ES2020"],
    "outDir": "out",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "sourceMap": true
  },
  "exclude": ["node_modules", ".vscode-test"]
}
```

- [ ] **Step 6: Create `src/extension.ts` (empty stub)**

```typescript
import * as vscode from "vscode";

export function activate(_context: vscode.ExtensionContext): void {
  // commands will be registered in Task 2
}

export function deactivate(): void {}
```

- [ ] **Step 7: Create `README.md`**

```markdown
# elk-example-extension

VSCode extension that runs the [Hakan-6666.java-elk-extension](https://marketplace.visualstudio.com/items?itemName=Hakan-6666.java-elk-extension) ELK layout on a JSON file via right-click in Explorer, writing the result to `<stem>.layout.json` alongside.

## Develop

```
npm install
npm run compile
```

Press `F5` in VSCode to launch an Extension Development Host. Right-click any `.json` file in Explorer and pick **Run ELK Layout**.

## Configuration

- `elkExample.timeoutMs` (default `60000`) — abort the ELK request after this many ms.
```

- [ ] **Step 8: Create `examples/sample-graph.json`** (used for manual verification)

```json
{
  "id": "root",
  "layoutOptions": { "elk.algorithm": "layered" },
  "children": [
    { "id": "n1", "width": 30, "height": 30 },
    { "id": "n2", "width": 30, "height": 30 }
  ],
  "edges": [
    { "id": "e1", "sources": ["n1"], "targets": ["n2"] }
  ]
}
```

- [ ] **Step 9: Install dev dependencies**

Run: `npm install`
Expected: creates `node_modules/`, `package-lock.json`. No errors.

- [ ] **Step 10: Compile to verify the scaffold builds**

Run: `npm run compile`
Expected: exits 0. `out/extension.js` exists.

- [ ] **Step 11: Commit**

```
git add .gitignore .vscodeignore package.json package-lock.json tsconfig.json src/extension.ts README.md examples/sample-graph.json
git commit -m "chore: scaffold elk-example-extension"
```

---

## Task 2: Register Explorer context menu command with stub handler

**Files:**
- Modify: `src/extension.ts`

Verifies that `package.json` menu wiring is correct and our extension activates on right-click.

- [ ] **Step 1: Update `src/extension.ts`**

```typescript
import * as vscode from "vscode";

export function activate(context: vscode.ExtensionContext): void {
  const runLayout = vscode.commands.registerCommand(
    "elk-example.runLayout",
    async (uri: vscode.Uri | undefined) => {
      if (!uri) {
        vscode.window.showErrorMessage(
          "Run from Explorer right-click on a .json file."
        );
        return;
      }
      vscode.window.showInformationMessage(`Run ELK Layout on: ${uri.fsPath}`);
    }
  );

  context.subscriptions.push(runLayout);
}

export function deactivate(): void {}
```

- [ ] **Step 2: Compile**

Run: `npm run compile`
Expected: exits 0.

- [ ] **Step 3: Manual smoke test in Extension Development Host**

1. Open this project in VSCode.
2. Press `F5` → new "Extension Development Host" window opens.
3. In the new window, open the folder `examples/` from this project (or any folder with a `.json` file).
4. Right-click `sample-graph.json` in Explorer.
5. Expected: menu has **Run ELK Layout** entry.
6. Click it. Expected: information notification "Run ELK Layout on: …/sample-graph.json".

If menu entry is missing, double-check `contributes.menus.explorer/context` in `package.json` and that the file extension matches the `when` clause (`.json`).

- [ ] **Step 4: Commit**

```
git add src/extension.ts
git commit -m "feat: register runLayout command in Explorer context menu"
```

---

## Task 3: Promise wrapper around `PyPTO.elkLayout`

**Files:**
- Modify: `src/extension.ts`

Bridges the callback API to async/await. After this task we can `await runElkLayout(json)` and get the result string or a rejected promise.

- [ ] **Step 1: Replace `src/extension.ts`**

```typescript
import * as vscode from "vscode";
import { randomUUID } from "crypto";

type PendingEntry = {
  resolve: (value: string) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
};

const pending = new Map<string, PendingEntry>();

function getTimeoutMs(): number {
  return vscode.workspace
    .getConfiguration("elkExample")
    .get<number>("timeoutMs", 60000);
}

function runElkLayout(jsonString: string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const id = randomUUID();
    const timer = setTimeout(() => {
      if (pending.delete(id)) {
        reject(new Error(`ELK layout timed out after ${getTimeoutMs()}ms`));
      }
    }, getTimeoutMs());

    pending.set(id, { resolve, reject, timer });

    Promise.resolve(
      vscode.commands.executeCommand(
        "PyPTO.elkLayout",
        id,
        jsonString,
        "elk-example._elkResult"
      )
    ).then(
      () => {
        // upstream extension accepted the call; result comes via _elkResult
      },
      (err: unknown) => {
        const entry = pending.get(id);
        if (entry) {
          clearTimeout(entry.timer);
          pending.delete(id);
        }
        const msg = err instanceof Error ? err.message : String(err);
        reject(new Error(`Failed to invoke PyPTO.elkLayout: ${msg}`));
      }
    );
  });
}

function handleElkResult(id: string, result: unknown): void {
  const entry = pending.get(id);
  if (!entry) {
    // late callback (e.g. after timeout) — ignore
    return;
  }
  clearTimeout(entry.timer);
  pending.delete(id);

  if (
    result &&
    typeof result === "object" &&
    (result as { type?: unknown }).type === "error"
  ) {
    const err = result as { error?: string };
    entry.reject(new Error(err.error ?? "Unknown ELK error"));
    return;
  }

  if (typeof result !== "string") {
    entry.reject(
      new Error(
        `Unexpected ELK result type: ${typeof result}. Expected string.`
      )
    );
    return;
  }

  entry.resolve(result);
}

export function activate(context: vscode.ExtensionContext): void {
  const runLayout = vscode.commands.registerCommand(
    "elk-example.runLayout",
    async (uri: vscode.Uri | undefined) => {
      if (!uri) {
        vscode.window.showErrorMessage(
          "Run from Explorer right-click on a .json file."
        );
        return;
      }
      try {
        const bytes = await vscode.workspace.fs.readFile(uri);
        const text = Buffer.from(bytes).toString("utf8");
        const result = await runElkLayout(text);
        vscode.window.showInformationMessage(
          `ELK returned ${result.length} chars`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(`ELK failed: ${msg}`);
      }
    }
  );

  const resultHandler = vscode.commands.registerCommand(
    "elk-example._elkResult",
    handleElkResult
  );

  context.subscriptions.push(runLayout, resultHandler);
}

export function deactivate(): void {}
```

- [ ] **Step 2: Compile**

Run: `npm run compile`
Expected: exits 0.

- [ ] **Step 3: Manual smoke test**

1. Press `F5` to launch the Extension Development Host.
2. Open `examples/sample-graph.json` in Explorer of the new window.
3. Right-click → **Run ELK Layout**.
4. Expected: notification "ELK returned N chars" with N > 0 (the laid-out graph JSON).

If notification says "ELK failed: …", check: is `Hakan-6666.java-elk-extension` actually installed in the Extension Development Host? It should be, because of `extensionDependencies`, but the dev host sometimes needs manual install of dependencies — install it from the Marketplace tab in the new window if needed.

- [ ] **Step 4: Commit**

```
git add src/extension.ts
git commit -m "feat: bridge PyPTO.elkLayout callback API to a Promise"
```

---

## Task 4: Write result to `<stem>.layout.json`

**Files:**
- Modify: `src/extension.ts`

Replaces the demo "ELK returned N chars" notification with actual file write and "Open" button.

- [ ] **Step 1: Update the `runLayout` handler in `src/extension.ts`**

Replace the entire `vscode.commands.registerCommand("elk-example.runLayout", ...)` block with:

```typescript
  const runLayout = vscode.commands.registerCommand(
    "elk-example.runLayout",
    async (uri: vscode.Uri | undefined) => {
      if (!uri) {
        vscode.window.showErrorMessage(
          "Run from Explorer right-click on a .json file."
        );
        return;
      }
      const outputUri = computeOutputUri(uri);
      try {
        const bytes = await vscode.workspace.fs.readFile(uri);
        const text = Buffer.from(bytes).toString("utf8");
        const result = await runElkLayout(text);
        await vscode.workspace.fs.writeFile(
          outputUri,
          Buffer.from(result, "utf8")
        );
        const open = await vscode.window.showInformationMessage(
          `Layout written to ${path.basename(outputUri.fsPath)}`,
          "Open"
        );
        if (open === "Open") {
          await vscode.window.showTextDocument(outputUri);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(`ELK failed: ${msg}`);
      }
    }
  );
```

- [ ] **Step 2: Add `path` import and `computeOutputUri` helper**

Add at the top of `src/extension.ts`, with the other imports:

```typescript
import * as path from "path";
```

Add after the `handleElkResult` function:

```typescript
function computeOutputUri(input: vscode.Uri): vscode.Uri {
  const dir = path.dirname(input.fsPath);
  const ext = path.extname(input.fsPath);
  const stem = path.basename(input.fsPath, ext);
  return vscode.Uri.file(path.join(dir, `${stem}.layout.json`));
}
```

- [ ] **Step 3: Compile**

Run: `npm run compile`
Expected: exits 0.

- [ ] **Step 4: Manual smoke test**

1. Delete `examples/sample-graph.layout.json` if it exists from a previous run.
2. Press `F5`.
3. Right-click `examples/sample-graph.json` → **Run ELK Layout**.
4. Expected: notification "Layout written to sample-graph.layout.json" with an "Open" button.
5. Click "Open" — verify the file opens and contains JSON with `x`/`y` coordinates on children and route data on edges.
6. Inspect file on disk: `examples/sample-graph.layout.json` exists.

- [ ] **Step 5: Commit**

```
git add src/extension.ts
git commit -m "feat: write ELK layout result to <stem>.layout.json"
```

---

## Task 5: Overwrite confirmation

**Files:**
- Modify: `src/extension.ts`

When the output file already exists, ask before overwriting.

- [ ] **Step 1: Add `fileExists` helper**

After the `computeOutputUri` function in `src/extension.ts`, add:

```typescript
async function fileExists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}
```

- [ ] **Step 2: Add the confirmation prompt before write**

In the `runLayout` handler, between reading the input file and calling `runElkLayout`, insert the existence check. The full updated `try` block:

```typescript
      try {
        if (await fileExists(outputUri)) {
          const choice = await vscode.window.showWarningMessage(
            `${path.basename(outputUri.fsPath)} already exists. Overwrite?`,
            { modal: true },
            "Overwrite"
          );
          if (choice !== "Overwrite") {
            return;
          }
        }
        const bytes = await vscode.workspace.fs.readFile(uri);
        const text = Buffer.from(bytes).toString("utf8");
        const result = await runElkLayout(text);
        await vscode.workspace.fs.writeFile(
          outputUri,
          Buffer.from(result, "utf8")
        );
        const open = await vscode.window.showInformationMessage(
          `Layout written to ${path.basename(outputUri.fsPath)}`,
          "Open"
        );
        if (open === "Open") {
          await vscode.window.showTextDocument(outputUri);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(`ELK failed: ${msg}`);
      }
```

Note: we check existence *before* running ELK so we don't waste time on a layout the user is going to cancel.

- [ ] **Step 3: Compile**

Run: `npm run compile`
Expected: exits 0.

- [ ] **Step 4: Manual smoke test**

1. Press `F5`. Make sure `examples/sample-graph.layout.json` exists from Task 4.
2. Right-click `sample-graph.json` → **Run ELK Layout**.
3. Expected: modal dialog "sample-graph.layout.json already exists. Overwrite?" with Overwrite/Cancel.
4. Click Cancel → no notification, file unchanged (check modification time).
5. Run again → click Overwrite → file is overwritten and "Layout written…" notification appears.

- [ ] **Step 5: Commit**

```
git add src/extension.ts
git commit -m "feat: prompt before overwriting existing layout file"
```

---

## Task 6: Progress notification

**Files:**
- Modify: `src/extension.ts`

Wrap the ELK call in `withProgress` so the user sees a spinner during the computation.

- [ ] **Step 1: Wrap `runElkLayout` call in `withProgress`**

In the `runLayout` handler, replace the line

```typescript
        const result = await runElkLayout(text);
```

with

```typescript
        const result = await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: "Running ELK layout...",
            cancellable: false,
          },
          () => runElkLayout(text)
        );
```

- [ ] **Step 2: Compile**

Run: `npm run compile`
Expected: exits 0.

- [ ] **Step 3: Manual smoke test**

1. Press `F5`. Right-click `sample-graph.json` → **Run ELK Layout** → Overwrite.
2. Expected: progress notification "Running ELK layout..." appears briefly, then disappears, then success notification.

The progress notification may flash quickly on a tiny graph — that's expected. The point is verifying it shows up without errors.

- [ ] **Step 4: Commit**

```
git add src/extension.ts
git commit -m "feat: show progress notification while ELK is running"
```

---

## Task 7: Timeout configuration

**Files:**
- Modify: `src/extension.ts`

The `getTimeoutMs` and timer are already in place from Task 3. This task verifies the config works end-to-end and that a timeout produces a clean error.

- [ ] **Step 1: Verify the existing timeout logic compiles and runs**

No code changes needed — Task 3 already implemented `getTimeoutMs()`, the `setTimeout`, the `pending.delete` in `handleElkResult`, and the late-callback guard.

Re-read the relevant lines in `src/extension.ts` to confirm:
- `getTimeoutMs()` reads `elkExample.timeoutMs` (default 60000).
- `runElkLayout` calls `setTimeout(() => { if (pending.delete(id)) reject(...) }, getTimeoutMs())`.
- `handleElkResult` returns early if `pending.get(id)` is undefined (the late-callback case).

- [ ] **Step 2: Manual smoke test — happy path stays fine**

1. Press `F5`. Make sure no override of `elkExample.timeoutMs` is in settings.
2. Right-click `sample-graph.json` → **Run ELK Layout** → Overwrite. Should succeed normally (small graph completes in <1s).

- [ ] **Step 3: Manual smoke test — force a timeout**

1. In the Extension Development Host window, open Settings (Ctrl+,) and search "elk".
2. Set `Elk Example: Timeout Ms` to `1`.
3. Right-click `sample-graph.json` → **Run ELK Layout** → Overwrite.
4. Expected: error notification "ELK failed: ELK layout timed out after 1ms".
5. Restore the setting back to default (delete the override).

- [ ] **Step 4: Commit (no code change, but verify clean state)**

If you made any code edits during the verification (you shouldn't have), commit them. Otherwise skip the commit — Task 3 already covered this.

---

## Task 8: Error details via OutputChannel

**Files:**
- Modify: `src/extension.ts`

On error, offer a "Show Details" button that opens a dedicated OutputChannel with a structured dump (timestamp, error stack, and the raw ELK response if applicable).

- [ ] **Step 1: Distinguish ELK-error from other errors via a custom Error subclass**

Update `handleElkResult` in `src/extension.ts`. Replace the existing ELK-error branch:

```typescript
  if (
    result &&
    typeof result === "object" &&
    (result as { type?: unknown }).type === "error"
  ) {
    const err = result as { error?: string };
    entry.reject(new Error(err.error ?? "Unknown ELK error"));
    return;
  }
```

with:

```typescript
  if (
    result &&
    typeof result === "object" &&
    (result as { type?: unknown }).type === "error"
  ) {
    const err = result as { error?: string };
    entry.reject(new ElkError(err.error ?? "Unknown ELK error", result));
    return;
  }
```

And add the `ElkError` class near the top of the file, after the imports:

```typescript
class ElkError extends Error {
  constructor(message: string, public readonly raw: unknown) {
    super(message);
    this.name = "ElkError";
  }
}
```

- [ ] **Step 2: Add a lazy OutputChannel and update the error notification**

Add a module-scoped lazy channel below the `pending` map:

```typescript
let outputChannel: vscode.OutputChannel | undefined;

function getOutputChannel(): vscode.OutputChannel {
  if (!outputChannel) {
    outputChannel = vscode.window.createOutputChannel("ELK Example");
  }
  return outputChannel;
}
```

Replace the existing `catch` block of the `runLayout` handler:

```typescript
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(`ELK failed: ${msg}`);
      }
```

with:

```typescript
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const choice = await vscode.window.showErrorMessage(
          `ELK failed: ${msg}`,
          "Show Details"
        );
        if (choice === "Show Details") {
          const ch = getOutputChannel();
          ch.appendLine(`[${new Date().toISOString()}] ELK failed: ${msg}`);
          if (err instanceof ElkError) {
            ch.appendLine("Raw ELK response:");
            ch.appendLine(JSON.stringify(err.raw, null, 2));
          } else if (err instanceof Error && err.stack) {
            ch.appendLine(err.stack);
          }
          ch.appendLine("");
          ch.show();
        }
      }
```

- [ ] **Step 3: Dispose the OutputChannel on deactivate**

Update `deactivate`:

```typescript
export function deactivate(): void {
  outputChannel?.dispose();
  outputChannel = undefined;
}
```

- [ ] **Step 4: Compile**

Run: `npm run compile`
Expected: exits 0.

- [ ] **Step 5: Manual smoke test — ELK error**

1. Create `examples/bad-graph.json` with contents `{not json` (intentionally invalid).
2. Press `F5`. Right-click `bad-graph.json` → **Run ELK Layout**.
3. Expected: error notification "ELK failed: …" with "Show Details" button.
4. Click "Show Details" → OutputChannel "ELK Example" opens with timestamp + raw response JSON.
5. Delete `examples/bad-graph.json` (don't commit it).

- [ ] **Step 6: Manual smoke test — timeout error**

1. Set `elkExample.timeoutMs` to `1` in settings.
2. Right-click `sample-graph.json` → **Run ELK Layout** → Overwrite.
3. Expected: error notification with "Show Details" → opens channel showing timestamp + the timeout error stack (no raw response).
4. Restore `elkExample.timeoutMs` to default.

- [ ] **Step 7: Commit**

```
git add src/extension.ts
git commit -m "feat: add Show Details button and OutputChannel for errors"
```

---

## Task 9: Final manual test pass

**Files:** none (verification only)

Walk through the full checklist from the spec. Any failure means a fix needed in the relevant earlier task — do not paper over.

- [ ] **Step 1: Clean build**

Run:
```
git status
```
Expected: clean working tree (all prior tasks committed).

Run:
```
npm run compile
```
Expected: exits 0.

- [ ] **Step 2: Run the full manual checklist from the spec**

From `docs/superpowers/specs/2026-05-26-elk-example-extension-design.md` § Manual test checklist (v1):

1. `npm install && npm run compile` without errors.
2. F5 opens Extension Development Host with `java-elk-extension` available.
3. Open a valid ELK JSON example. Right-click → "Run ELK Layout" entry appears.
4. Click → progress notification → `<stem>.layout.json` is created with coordinates.
5. Success notification with "Open" button → opens the file.
6. Re-run on same file → Overwrite/Cancel modal; both branches work.
7. Invalid JSON → error notification; "Show Details" opens OutputChannel.
8. Temporarily set `elkExample.timeoutMs: 100` → run on a graph → timeout error.
9. Two parallel runs on two files (right-click both in quick succession) → both finish, results not mixed up.

Tick each item. If any fails, open a bug — do not declare done.

- [ ] **Step 3: Final commit (if any cleanup needed)**

If the manual pass uncovered a typo or minor fix:

```
git add <changed files>
git commit -m "fix: <what you fixed>"
```

Otherwise the plan is complete.
