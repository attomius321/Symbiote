# Journal: HV13 — Issues come in: a label watch and a start queue

[Index](../JOURNAL.md) · [Plan](../plan/hv13-issue-intake.md)

## HV13a spike — who set a label, and who may read who may write (2026-11-15, branch `feature/hv13a-label-watch`)

Read only, with the person's `gh`: vite's issue events on the 40 open issues most recently
updated, the collaborator permission read on vite and on the person's private scratch repository
(`symbiote-hv12-scratch`), conditional reads of its labelled list; gitlab-runner's labelled list
and label events with no token.

**Learned**:
- **GitHub says who may write only to a token that may push.** `GET
  /repos/vitejs/vite/collaborators/bluwy/permission` answered 403, "Must have push access to view
  collaborator permission". On the scratch repository it answered `admin` for the person and,
  for a stranger (octocat), 200 with `permission: none`, not a 404. A watch on a repository
  Symbiote cannot push to cannot check its labels: it stays off and says why (decision 1101).
- **Forms label at the issue's creation, as its author.** vite #24083: one `labeled` event,
  `pending triage`, by its author (`NONE`) in the second the issue was opened. #15410: the author's
  `pending triage`, then three labels by bluwy. 7 `labeled` events on the 40 issues, 4 of them
  forms'.
- **A 304 is free**: two conditional reads of the labelled list left `x-ratelimit-used` at 31.
- **GitLab**: `resource_label_events` answered 401 on gitlab-runner without a token (as on
  2026-11-12); the labelled list (`labels=type::bug`) read without one. No GitLab token on this
  machine: the 200 shapes of label events come from GitLab's documentation.
