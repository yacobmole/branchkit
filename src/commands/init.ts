import { relative } from "node:path";

import {
  addWorktree,
  deriveBranchName,
  ensureBranchAvailable,
  ensureDirectoryReady,
  ensureParentExists,
  ensurePathProvided,
  fail,
  findWorktreeByPath,
  launchOpencode,
  loadGitContext,
  normalizePath,
  resolveAbsoluteTarget,
} from "../lib";

export function runInitCommand(rawPath: string): void {
  const providedInput = ensurePathProvided(rawPath);
  const absoluteTargetPath = resolveAbsoluteTarget(providedInput);

  ensureParentExists(absoluteTargetPath);
  ensureDirectoryReady(absoluteTargetPath);

  const gitContext = loadGitContext();
  const normalizedTargetPath = normalizePath(absoluteTargetPath);

  const existingWorktree = findWorktreeByPath(
    gitContext.worktrees,
    normalizedTargetPath,
  );

  if (existingWorktree) {
    fail(
      `Error: '${normalizedTargetPath}' is already registered as a git worktree.`,
    );
  }

  const repoRelativePath = relative(gitContext.worktreeRoot, normalizedTargetPath);
  const branchName = deriveBranchName(repoRelativePath);
  ensureBranchAvailable(branchName, gitContext);

  addWorktree(normalizedTargetPath, branchName, gitContext);

  console.log(absoluteTargetPath);
}
