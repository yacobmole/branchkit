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
    init <path>               Create a new worktree and launch opencode
    finish <path> [target]    Prepare feature worktree for merge into target branch (alias: merge)

  Options
    --skip-merge, -s             Skip running git merge after switching branches
    --branch-delete, -d          Delete the feature branch after merging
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
      branchDelete: {
        type: "boolean",
        shortFlag: "d",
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

    runFinishCommand(
      path,
      target,
      cli.flags.skipMerge,
      cli.flags.branchDelete,
      cli.flags.autoCommitMessage,
    );
    break;
  }
  default: {
    fail(`Error: unknown command '${command}'.`);
  }
}
