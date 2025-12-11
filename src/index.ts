#!/usr/bin/env bun

import meow from "meow";

import { fail } from "./lib";
import { runInitCommand } from "./commands/init";
import { runFinishCommand } from "./commands/finish";

const cli = meow(
  `
  Usage
    $ branchkit <command>

  Commands
    init <path>                  Create a new worktree and print its path
    finish <path> [target]       Prepare feature worktree for merge into target branch (alias: merge)

  Options
    --skip-merge, -s             Skip running git merge after switching branches
    --keep-branch, -k            Keep the feature branch after merging
    --auto-commit-message, -c    Auto-commit dirty worktree before merging
  `,

  {
    importMeta: import.meta,
    flags: {
      skipMerge: {
        type: "boolean",
        shortFlag: "s",
        default: false,
      },
      keepBranch: {
        type: "boolean",
        shortFlag: "k",
        default: false,
      },
      autoCommitMessage: {
        type: "string",
        shortFlag: "c",
      },
    },
  },
);

const [command, path, target] = cli.input;

if (!command) {
  cli.showHelp();
}

switch (command) {
  case "init": {
    if (!path) fail("Error: init requires a [path] argument.");

    runInitCommand(path);
    break;
  }
  case "merge":
  case "finish": {
    if (!path) fail("Error: merge requires a [path] argument.");

    const skipMerge = cli.flags.skipMerge;
    const deleteBranchAfterMerge = !cli.flags.keepBranch;
    const autoCommitMessageInput = cli.flags.autoCommitMessage;

    runFinishCommand(
      path,
      target,
      skipMerge,
      deleteBranchAfterMerge,
      autoCommitMessageInput,
    );
    break;
  }
  default: {
    fail(`Error: unknown command '${command}'.`);
  }
}
