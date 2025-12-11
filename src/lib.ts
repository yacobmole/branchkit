import { spawnSync, type SpawnSyncOptions } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { cwd as getCwd, exit } from "node:process";

export type CommandResult = {
  success: boolean;
  stdout: string;
  stderr: string;
  code: number;
};

export type RunCommandOptions = {
  cwd?: string;
  stdio?: SpawnSyncOptions["stdio"];
};

export type Worktree = {
  path: string;
  head: string;
  branch?: string;
};

export type GitContext = {
  worktreeRoot: string;
  commonDir: string;
  worktrees: Worktree[];
};

export function fail(message: string): never {
  console.error(message);
  exit(1);
}

export function runCommand(
  command: string,
  args: string[],
  options: RunCommandOptions = {},
): CommandResult {
  const result = spawnSync(command, args, {
    cwd: options.cwd,
    stdio: options.stdio ?? ["inherit", "pipe", "pipe"],
    encoding: "utf8",
  });

  return {
    success: result.status === 0,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    code: result.status ?? 1,
  };
}

export function ensureRelativePath(relativePath: string): string {
  if (relativePath.trim().length === 0) {
    fail("Error: [path] argument must not be empty.");
  }

  const sanitized = relativePath.replace(/\/+$/, "");

  return sanitized.length > 0 ? sanitized : relativePath;
}

export function ensurePathProvided(
  pathInput: string,
  errorMessage = "Error: [path] argument must not be empty.",
): string {
  if (pathInput.trim().length === 0) {
    fail(errorMessage);
  }

  return pathInput;
}

export function resolveAbsoluteTarget(relativePath: string): string {
  return resolve(getCwd(), relativePath);
}

export function ensureParentExists(targetPath: string): void {
  const parentDir = dirname(targetPath);

  if (!existsSync(parentDir)) {
    fail(`Error: parent directory '${parentDir}' does not exist.`);
  }

  if (!statSync(parentDir).isDirectory()) {
    fail(`Error: parent path '${parentDir}' is not a directory.`);
  }
}

export function ensureDirectoryReady(targetPath: string): void {
  if (!existsSync(targetPath)) {
    return;
  }

  if (!statSync(targetPath).isDirectory()) {
    fail(`Error: '${targetPath}' exists and is not a directory.`);
  }

  if (readdirSync(targetPath).length > 0) {
    fail(`Error: '${targetPath}' is not empty.`);
  }
}

export function ensureDirectoryExists(targetPath: string): void {
  if (!existsSync(targetPath) || !statSync(targetPath).isDirectory()) {
    fail(`Error: '${targetPath}' must be an existing directory.`);
  }
}

function resolveGitMetadata(flag: string, baseDir: string): string {
  const result = runCommand("git", ["rev-parse", flag], {
    cwd: baseDir,
  });

  if (!result.success) {
    fail("Error: directory is not inside a Git repository.");
  }

  const value = result.stdout.trim();

  if (value.length === 0) {
    fail(`Error: unable to determine git metadata for '${flag}'.`);
  }

  const resolvedValue = resolve(baseDir, value);

  return normalizePath(resolvedValue);
}

export function loadGitContext(baseDir = getCwd()): GitContext {
  const normalizedBase = normalizePath(baseDir);
  const worktreeRoot = resolveGitMetadata("--show-toplevel", normalizedBase);
  const commonDir = resolveGitMetadata("--git-common-dir", normalizedBase);
  const worktrees = listWorktrees(normalizedBase);

  return {
    worktreeRoot,
    commonDir,
    worktrees,
  };
}

export function deriveBranchName(relativePath: string): string {
  const normalizedPath = relativePath.replace(/\\/g, "/");
  const rawSegments = normalizedPath
    .split("/")
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);

  const sanitizedSegments = rawSegments
    .map(sanitizeBranchSegment)
    .filter((segment) => segment.length > 0);

  if (sanitizedSegments.length === 0) {
    const fallback = sanitizeBranchSegment(basename(normalizedPath));
    if (fallback.length > 0) {
      sanitizedSegments.push(fallback);
    }
  }

  if (sanitizedSegments.length === 0) {
    fail("Error: unable to derive branch name from provided path.");
  }

  return sanitizedSegments.join("-");
}

function sanitizeBranchSegment(segment: string): string {
  const trimmed = segment.trim();

  if (trimmed.length === 0 || trimmed === "." || trimmed === "..") {
    return "";
  }

  const cleaned = trimmed
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/--+/g, "-")
    .replace(/^-+|-+$/g, "");

  return cleaned;
}

export function ensureBranchAvailable(
  branchName: string,
  context: GitContext,
): void {
  const branchRef = `refs/heads/${branchName}`;
  const showRef = runCommand(
    "git",
    ["show-ref", "--verify", "--quiet", branchRef],
    { cwd: context.worktreeRoot },
  );

  if (showRef.success) {
    const existingWorktree = context.worktrees.find(
      (worktree) => worktree.branch === branchRef,
    );

    if (existingWorktree) {
      fail(
        `Error: branch '${branchName}' is already checked out in another worktree.`,
      );
    }

    fail(`Error: branch '${branchName}' already exists.`);
  }

  if (showRef.code !== 1) {
    fail(
      showRef.stderr.trim().length > 0
        ? showRef.stderr.trim()
        : `Error: unable to check branch '${branchName}'.`,
    );
  }
}

export function ensureBranchExists(
  branchName: string,
  context: GitContext,
): void {
  const branchRef = `refs/heads/${branchName}`;
  const showRef = runCommand(
    "git",
    ["show-ref", "--verify", "--quiet", branchRef],
    { cwd: context.worktreeRoot },
  );

  if (showRef.success) {
    return;
  }

  if (showRef.code !== 1) {
    fail(
      showRef.stderr.trim().length > 0
        ? showRef.stderr.trim()
        : `Error: unable to check branch '${branchName}'.`,
    );
  }

  fail(`Error: branch '${branchName}' does not exist.`);
}

export function branchMustExist(
  branchName: string,
  context: GitContext,
): void {
  ensureBranchExists(branchName, context);
}

export function addWorktree(
  targetPath: string,
  branchName: string,
  context: GitContext,
): void {
  const result = runCommand(
    "git",
    ["worktree", "add", "-b", branchName, targetPath, "HEAD"],
    { cwd: context.worktreeRoot, stdio: "inherit" },
  );

  if (!result.success) {
    fail(
      result.stderr.trim().length > 0
        ? result.stderr.trim()
        : "Error: failed to create git worktree.",
    );
  }
}

export function listWorktrees(repoRoot: string): Worktree[] {
  const result = runCommand("git", ["worktree", "list", "--porcelain"], {
    cwd: normalizedBase,
  });

  if (!result.success) {
    fail(
      result.stderr.trim().length > 0
        ? result.stderr.trim()
        : "Error: unable to list git worktrees.",
    );
  }

  const worktrees: Worktree[] = [];
  const lines = result.stdout.split(/\r?\n/);
  let current: Partial<Worktree> | null = null;

  for (const line of lines) {
    if (line.startsWith("worktree ")) {
      if (current?.path && current.head) {
        worktrees.push(current as Worktree);
      }
      current = { path: line.substring("worktree ".length) };
      continue;
    }

    if (!current) {
      continue;
    }

    if (line.startsWith("HEAD ")) {
      current.head = line.substring("HEAD ".length);
      continue;
    }

    if (line.startsWith("branch ")) {
      current.branch = line.substring("branch ".length);
      continue;
    }

    if (line.trim().length === 0) {
      if (current.path && current.head) {
        worktrees.push(current as Worktree);
      }
      current = null;
    }
  }

  if (current?.path && current.head) {
    worktrees.push(current as Worktree);
  }

  return worktrees;
}

export function normalizePath(path: string): string {
  return resolve(path);
}

export function findWorktreeByBranch(
  worktrees: Worktree[],
  branchName: string,
): Worktree | undefined {
  const branchRef = `refs/heads/${branchName}`;
  return worktrees.find((worktree) => worktree.branch === branchRef);
}

export function findWorktreeByPath(
  worktrees: Worktree[],
  path: string,
): Worktree | undefined {
  const normalized = normalizePath(path);
  return worktrees.find(
    (worktree) => normalizePath(worktree.path) === normalized,
  );
}

export function ensureWorktreeClean(worktreePath: string): void {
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

  if (status.stdout.trim().length > 0) {
    fail(`Error: worktree '${worktreePath}' has uncommitted changes.`);
  }
}

export function getCurrentBranch(worktreePath: string): string {
  const result = runCommand("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
    cwd: worktreePath,
  });

  if (!result.success) {
    fail(
      result.stderr.trim().length > 0
        ? result.stderr.trim()
        : "Error: unable to determine current branch.",
    );
  }

  return result.stdout.trim();
}

export function checkoutBranch(worktreePath: string, branchName: string): void {
  const result = runCommand("git", ["checkout", branchName], {
    cwd: worktreePath,
    stdio: "inherit",
  });

  if (!result.success) {
    fail("Error: git checkout failed.");
  }
}

export function mergeBranch(worktreePath: string, sourceBranch: string): void {
  const result = runCommand("git", ["merge", sourceBranch], {
    cwd: worktreePath,
    stdio: "inherit",
  });

  if (!result.success) {
    fail("Error: git merge failed.");
  }
}

export function removeWorktree(path: string, context: GitContext): void {
  const result = runCommand("git", ["worktree", "remove", path], {
    cwd: context.worktreeRoot,
    stdio: "inherit",
  });

  if (!result.success) {
    fail("Error: unable to remove git worktree.");
  }
}

export function deleteBranch(branchName: string, context: GitContext): void {
  const result = runCommand("git", ["branch", "-d", branchName], {
    cwd: context.worktreeRoot,
    stdio: "inherit",
  });

  if (!result.success) {
    fail("Error: unable to delete branch.");
  }
}
