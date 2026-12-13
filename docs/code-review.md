# Claude code review

Claude reviews a pull request only when you ask. Nothing runs on open or push.

## Get a structured review

Add the **`claude-review`** label to the PR. The _Claude Code Review_ workflow
(`.github/workflows/claude-code-review.yml`) runs the `/code-review` plugin and posts
its findings as inline comments.

To review again after more pushes, remove the label and add it back.

From the command line:

```bash
gh pr edit <number> --add-label claude-review
gh pr edit <number> --remove-label claude-review   # before re-adding
```

## Mention Claude in a comment

Write `@claude` followed by your request. The _Claude Code_ workflow
(`.github/workflows/claude.yml`) picks it up and replies in the same thread. It works
in:

- a comment on the PR's **Conversation** tab, for questions about the whole PR;
- an inline comment on a line in **Files changed**, for that line;
- the body of a submitted **review**;
- an issue's title or body when it is opened, or a comment on an issue.

Examples:

```text
@claude review this PR and focus on the MQTT handling
@claude why could this line break the socket contract?
@claude the Tests check failed — what went wrong?
```

Claude can read the code, the PR and its CI results. It cannot push commits: the
workflow grants read-only repository access. A comment without `@claude` does nothing,
and so does editing an old comment to add it, because only new comments trigger it.

## One-time setup

- The repository secret `CLAUDE_CODE_OAUTH_TOKEN` must be set.
- The `claude-review` label must exist:
  `gh label create claude-review --description "Run a Claude code review"`.
