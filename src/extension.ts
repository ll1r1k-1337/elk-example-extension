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
