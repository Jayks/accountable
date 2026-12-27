# Coding standards

General guidelines for writing code. They apply to any language or framework.

## Writing code

- Follow the patterns already in the codebase. Introduce a new one only with a good reason.
- Write the simplest code that works. Don't build for needs that don't exist yet.
- Use a well-supported library rather than writing your own for common problems.
- Keep each rule or constant in one place, and reuse it instead of copying it.
- Use clear, descriptive names that match the words the business uses.
- Keep functions and files small and focused on one job.
- Write comments that explain why, not what.
- Remove dead code, commented-out code and debug output before you finish.

## Structure

- Group code by feature, not by technical layer.
- Keep dependencies flowing one way: features depend on shared code, never the reverse.
- Add an abstraction only when several places need it.

## Data and errors

- Validate input at the boundary, and trust it after that.
- Handle errors deliberately, and give users short, plain messages that say what to do.
- Never ignore an error silently.
- Make time and other outside inputs replaceable, so code can be tested.

## Security

- Never commit secrets. Read configuration from environment variables.
- Check that the user is allowed to do what they ask, on the server.
- Don't log or expose personal data.

## Types and style

- Use type hints or static types everywhere, and avoid escape hatches like `any`.
- Match the formatting of the surrounding code, or the project's formatter if it has one.

## Tests

- Every change comes with tests, and all tests pass before the work is done.
- Test at the lowest level that proves the behavior.
- Name each test after the behavior it checks.
- Tests set up their own data and don't depend on each other.
- Start a bug fix with a test that fails without the fix.

## Changes

- Keep each change small and focused on one thing.
- Update the docs in the same change as the code.
- Write commit messages that say what changed and why.
- Get every change reviewed before it merges.
