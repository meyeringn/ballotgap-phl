# Changelog

Notable changes to this project. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and each version matches a tag on [GitHub Releases](https://github.com/meyeringn/ballotgap-phl/releases).

## [Unreleased]

- v5.8: Fix the Council district comparison, which had silently fallen back to wards. The Council_Lookup24 layer now serves district polygons instead of division intersections, so the app places each division's centroid inside a district (`core.councilByDivision`, with unit and browser tests). The Access Count script uses the same function.
- v5.7: Polling Place Access Count page (`count.html`, EN/ES) with a dated, reproducible count of FH polling places by ward and Council district (`scripts/access-count.mjs`, `reports/2026-12/`). Static checks and the accessibility check now cover the new page.
- Pin every GitHub Action to an exact commit, add an OpenSSF Scorecard check, a standard row of README badges, and this changelog.

## [v5.6] - 2026-12-11

Find your Philadelphia polling place and see if it's accessible. Live data from the City Commissioners. Built for Disability Voting Rights Week 2026.

Live: https://meyeringn.github.io/ballotgap-phl/

Changes merged through pull requests:

- BallotGap 5.3: Claude-ready structure, tests, bug fixes, and Philly poll-sign redesign (#1, 2026-11-18)
- Remove REV UP references (v5.4) (#3, 2026-11-19)
- Restore AAPD link as Election Engagement Hub (v5.5) (#4, 2026-12-02)
- Link the voting plan to Ballot Route PA (v5.6) (#7, 2026-12-08)
- README: lead with the share card (#6, 2026-12-08)
- Add accessibility check on every pull request (WCAG 2.2 AA) (#8, 2026-12-10)
- Update GitHub Actions versions (Dependabot) (#5, 2026-12-10)

Earlier work was committed straight to main; the commit history has every change. Known accessibility issues are tracked in ACCESSIBILITY.md.

[Unreleased]: https://github.com/meyeringn/ballotgap-phl/compare/v5.6...HEAD
[v5.6]: https://github.com/meyeringn/ballotgap-phl/releases/tag/v5.6
