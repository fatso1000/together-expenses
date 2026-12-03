# General Code Style Principles

This document outlines general coding principles that apply across all languages
and frameworks used in this project. For detailed rules and examples tailored to
both humans and AI coding agents, follow
[Human-Readable Code Guidelines](./human-readable-code.md).

## Readability

-   Code must be written for the next human reader, not compressed to the fewest
    lines or characters.
-   Prefer explicit control flow, descriptive intermediate variables, and
    early-return guard clauses over nested ternaries or dense one-liners.
-   Avoid overly clever or obscure constructs.

## Consistency

-   Follow existing patterns in the codebase (such as double quotes, integer
    cents for money, and PrimeVue 5 + Tailwind 4 UI conventions).
-   Maintain consistent formatting, naming, and structure.

## Simplicity

-   Prefer simple, transparent solutions over clever or over-abstracted ones.
-   Simplify what is obviously messy (dead code, real duplication, unnecessary
    wrappers) without stripping clear, readable steps down to terse code golf.
-   Break down complex problems into smaller, manageable parts.

## Maintainability

-   Write code that is easy to modify and extend.
-   Minimize dependencies and coupling.

## Documentation & Connected Comments

-   Start code files with a short header comment explaining what the file owns
    and how it connects to other parts of the codebase.
-   Add brief comments explaining *why* non-obvious rules exist and *how modules
    connect* (store ↔ cloud sync ↔ security rules / Cloud Functions), not what
    self-explanatory syntax does.
-   Keep documentation up-to-date with code changes.
