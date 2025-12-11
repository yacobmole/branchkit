# branchkit

To install dependencies:

```bash
bun install
```

To run:

```bash
bun run index.ts
```

This project was created using `bun init` in bun v1.2.22. [Bun](https://bun.com) is a fast all-in-one JavaScript runtime.

## Merge options

`branchkit merge <path> [target]` supports the following flags:

- `--skip-merge, -s` Skip running `git merge` after switching branches.
- `--branch-delete, -d` Delete the feature branch after merging.
- `--auto-commit-message, -c <message>` Auto-commit dirty worktree changes before merging.
