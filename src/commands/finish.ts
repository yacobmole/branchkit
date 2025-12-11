import { chdir, cwd } from "node:process";

import {
  checkoutBranch,
  deleteBranch,
  ensureBranchExists,
  ensureDirectoryExists,
  ensurePathProvided,
  ensurePathWithinRepo,
  ensureWorktreeClean,
  fail,
  findWorktreeByBranch,
  findWorktreeByPath,
  getCurrentBranch,
  listWorktrees,
  mergeBranch,
  normalizePath,
  removeWorktree,
  resolveAbsoluteTarget,
  resolveRepoRoot,
} from "../lib";

export function runFinishCommand(
  rawPath: string,
  toBranchInput: string | undefined,
  skipMergeFlag: boolean,
  deleteBranchFlag: boolean,
): void {
  // Repo
  const absoluteRawPath = resolveAbsoluteTarget(ensurePathProvided(rawPath));
  const absolutePath = normalizePath(absoluteRawPath);
  ensureDirectoryExists(absolutePath);
  const repoRoot = resolveRepoRoot(absolutePath);
  ensurePathWithinRepo(absolutePath, repoRoot);

  // Worktrees
  const worktrees = listWorktrees(repoRoot);

  // Target
  const targetBranch = toBranchInput
    ? toBranchInput.trim()
    : getCurrentBranch(cwd());
  ensureBranchExists(targetBranch, repoRoot);
  const targetWorktree = findWorktreeByBranch(worktrees, targetBranch);

  // Feature
  const featureWorktree = findWorktreeByPath(worktrees, absolutePath);
  if (!featureWorktree)
    fail(`Error: '${absolutePath}' is not registered as a git worktree.`);
  const featureBranch =
    extractBranchName(featureWorktree.branch) ??
    getCurrentBranch(featureWorktree.path);
  ensureWorktreeClean(featureWorktree.path);

  // Ensure different branches
  if (featureBranch === targetBranch)
    fail("Error: target branch must be different from the feature branch.");

  // If there is a target worktree
  if (targetWorktree) {
    const differentWorktree =
      normalizePath(featureWorktree.path) !==
      normalizePath(targetWorktree.path);

    if (differentWorktree) {
      removeWorktree(featureWorktree.path, repoRoot);
    }

    if (skipMergeFlag) {
      console.log(
        `Remove worktree for '${featureBranch}', Merge with 'git merge ${featureBranch}'`,
      );
    } else {
      mergeBranch(targetWorktree.path, featureBranch);
      if (deleteBranchFlag) deleteBranch(featureBranch, repoRoot);
      console.log(
        `Finished merging '${featureBranch}' into '${targetBranch}'. ${deleteBranchFlag ? "Deleted feature branch." : ""}`,
      );
    }
  } else {
    checkoutBranch(featureWorktree.path, targetBranch);

    if (skipMergeFlag) {
      console.log(`Merge with 'git merge ${featureBranch}'`);
    } else {
      console.log(`Merging '${featureBranch}' into '${targetBranch}'...`);
      mergeBranch(featureWorktree.path, featureBranch);
      console.log(
        `Merge command finished. Review the output above and resolve any conflicts before continuing.`,
      );
    }
  }
}

function extractBranchName(branchRef?: string): string | undefined {
  if (!branchRef) {
    return undefined;
  }

  const prefix = "refs/heads/";
  return branchRef.startsWith(prefix)
    ? branchRef.substring(prefix.length)
    : branchRef;
}
