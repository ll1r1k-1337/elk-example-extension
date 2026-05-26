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
