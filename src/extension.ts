import * as vscode from "vscode";
import * as path from "path";
import { randomUUID } from "crypto";

type PendingEntry = {
  resolve: (value: string) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
};

const pending = new Map<string, PendingEntry>();

let outputChannel: vscode.OutputChannel | undefined;

function getOutputChannel(): vscode.OutputChannel {
  if (!outputChannel) {
    outputChannel = vscode.window.createOutputChannel("ELK Example");
  }
  return outputChannel;
}

class ElkError extends Error {
  constructor(message: string, public readonly raw: unknown) {
    super(message);
    this.name = "ElkError";
  }
}

function getTimeoutMs(): number {
  return vscode.workspace
    .getConfiguration("elkExample")
    .get<number>("timeoutMs", 60000);
}

function runElkLayout(jsonString: string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const id = randomUUID();
    const timeoutMs = getTimeoutMs();
    const timer = setTimeout(() => {
      if (pending.delete(id)) {
        reject(new Error(`ELK layout timed out after ${timeoutMs}ms`));
      }
    }, timeoutMs);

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
    entry.reject(new ElkError(err.error ?? "Unknown ELK error", result));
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

function computeOutputUri(input: vscode.Uri): vscode.Uri {
  const dir = path.dirname(input.fsPath);
  const ext = path.extname(input.fsPath);
  const stem = path.basename(input.fsPath, ext);
  return vscode.Uri.file(path.join(dir, `${stem}.layout.json`));
}

async function fileExists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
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
      const outputUri = computeOutputUri(uri);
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
        const result = await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: "Running ELK layout...",
            cancellable: false,
          },
          () => runElkLayout(text)
        );
        await vscode.workspace.fs.writeFile(
          outputUri,
          Buffer.from(result, "utf8")
        );
        const open = await vscode.window.showInformationMessage(
          `Layout written to ${path.basename(outputUri.fsPath)}`,
          "Open"
        );
        if (open === "Open") {
          try {
            await vscode.window.showTextDocument(outputUri);
          } catch (openErr) {
            const openMsg = openErr instanceof Error ? openErr.message : String(openErr);
            vscode.window.showErrorMessage(`Could not open file: ${openMsg}`);
          }
        }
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
    }
  );

  const resultHandler = vscode.commands.registerCommand(
    "elk-example._elkResult",
    handleElkResult
  );

  context.subscriptions.push(runLayout, resultHandler);
}

export function deactivate(): void {
  outputChannel?.dispose();
  outputChannel = undefined;
}
