import { dirname, relative } from "node:path";

import {
  addWorktree,
  deriveBranchName,
  ensureBranchAvailable,
  ensureDirectoryReady,
  ensureParentExists,
  ensurePathProvided,
  ensurePathWithinRepo,
  resolveAbsoluteTarget,
  resolveRepoRoot,
} from "../lib";

export function runInitCommand(rawPath: string): void {
  const providedInput = ensurePathProvided(rawPath);
  const absoluteTargetPath = resolveAbsoluteTarget(providedInput);
  const parentDir = dirname(absoluteTargetPath);

  ensureParentExists(absoluteTargetPath);

  const repoRoot = resolveRepoRoot(parentDir);
  ensurePathWithinRepo(absoluteTargetPath, repoRoot);

  ensureDirectoryReady(absoluteTargetPath);

  const repoRelativePath = relative(repoRoot, absoluteTargetPath);
  const branchName = deriveBranchName(repoRelativePath);
  ensureBranchAvailable(branchName, repoRoot);

  addWorktree(absoluteTargetPath, branchName, repoRoot);

  console.log(absoluteTargetPath);
}
