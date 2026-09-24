# Grokbot original-only default

## Goal and decisions
Default to importing original text only. Preserve the sourcing rules from concurrent commit 17a4693; clarify that factory rewriting is manual, not automatic after import. Preserve existing rewrite versions and explicit rewrite tools.

## Files changed
public/psychology-copy-library.html, public/psychology-peer-hits.js, docs/psychology-peer-hits-api.md, docs/CURRENT_STATE.md.

## Validation
JavaScript syntax, diff whitespace and factory-cloud test suite.

## Next step
Ship through the guarded factory-cloud deploy command. User must copy the revised writing rules into their manually operated Grokbot task.
