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
  runCommand,
  resolveAbsoluteTarget,
  resolveRepoRoot,
} from "../lib";

export function runFinishCommand(
  rawPath: string,
  toBranchInput: string | undefined,
  skipMergeFlag: boolean,
  deleteBranchAfterMerge: boolean,
  autoCommitMessageInput: string | undefined,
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
  maybeAutoCommitWorktree(featureWorktree.path, autoCommitMessageInput);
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
      if (deleteBranchAfterMerge) deleteBranch(featureBranch, repoRoot);
      console.log(
        `Finished merging '${featureBranch}' into '${targetBranch}'. ${deleteBranchAfterMerge ? "Deleted feature branch." : ""}`,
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

function maybeAutoCommitWorktree(
  worktreePath: string,
  commitMessageInput: string | undefined,
): void {
  const status = runCommand("git", ["status", "--porcelain"], {
    cwd: worktreePath,
  });

  if (!status.success) {
    fail(
      status.stderr.trim().length > 0
        ? status.stderr.trim()
        : "Error: unable to determine git status.",
    );
  }

  if (status.stdout.trim().length === 0) {
    return;
  }

  const commitMessage = commitMessageInput?.trim();

  if (!commitMessage) {
    fail(`Error: worktree '${worktreePath}' has uncommitted changes.`);
  }

  console.log(`Auto-committing changes in '${worktreePath}' before merge...`);

  const addResult = runCommand("git", ["add", "."], { cwd: worktreePath });

  if (!addResult.success) {
    fail(
      addResult.stderr.trim().length > 0
        ? addResult.stderr.trim()
        : "Error: failed to stage worktree changes before merge.",
    );
  }

  const commitResult = runCommand("git", ["commit", "-m", commitMessage], {
    cwd: worktreePath,
  });

  if (!commitResult.success) {
    fail(
      commitResult.stderr.trim().length > 0
        ? commitResult.stderr.trim()
        : "Error: failed to commit worktree changes before merge.",
    );
  }

  if (commitResult.stdout.trim().length > 0) {
    console.log(commitResult.stdout.trim());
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
