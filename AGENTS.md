# Cymatica project guidance

The active browser source is `cymatica-studio/dist/`. Leave archive ZIPs untouched. Keep Cymatica responsible for generating patterns and Forma Sacra responsible for editing imported geometry; do not create a shared runtime without approval.

## Foxroar review workflow

Use an isolated review branch and unmerged PR. Run source checks and package the runnable GitHub Actions ZIP. When approved, use an existing protected Vercel preview for the same commit. Verify branch, app root, deployed SHA and download before reporting. Return the direct Safari preview with sign-in note, PR, build ZIP, commit SHA and one iPad check. If hosting is not configured, say so instead of using an older/live link. Ask before creating/linking hosting, changing access, merging or publishing.
