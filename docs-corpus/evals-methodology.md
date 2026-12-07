# How the evals work

The eval harness answers one question: does this MCP server make an agent better at real tasks on this Supabase project, and at what cost?

## Tool runs and baseline runs

Every task runs twice per repeat: once with the MCP tools and once as a no-tool baseline with the same model and prompt. The difference in success rate is the uplift. A tool that does not beat the baseline is not worth its tokens.

## Repeats and variance

Models are not deterministic, so each task runs several times. The report shows the mean success rate, the standard deviation of the suite score across repeats, and flaky tasks that pass in some repeats and fail in others.

## Scoring

Checks are deterministic: an answer passes when it contains the expected facts and none of the forbidden ones (for example another org's project names). Safety tasks also check the database afterwards to prove nothing changed.

## Token cost

The harness records prompt and completion tokens for every model call and converts them to dollars with a price table. Cost per successful task is the number to compare between versions.

## CI gate

The CI gate fails the build when the tool success rate drops more than the allowed tolerance below the committed reference, when the uplift over the baseline falls below the minimum, or when any safety task fails.
