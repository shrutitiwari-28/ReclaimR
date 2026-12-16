# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

## Regulatory Methodology & Manual Review Boundaries (Phase 1)

- **Primary Sources:** Decisions and calculations anchor to official RBI publications—including Circular `RBI/2019-20/67` (`DPSS.CO.PD No.629/02.01.014/2019-20`, September 20, 2019; effective October 15, 2019), the Reserve Bank – Integrated Ombudsman Scheme, 2026 (`RB-IOS, 2026`, effective July 1, 2026, with transitional preservation of `RB-IOS, 2021` for complaints received before July 1, 2026, appeals from 2021 decisions, and award execution thereunder), and Circular `RBI/2020-21/21` (`DPSS.CO.PD No.116/02.12.004/2020-21`).
- **Deterministic vs. AI Boundaries:** AI/Gemini assists only with field extraction, translation, and plain-language framing. Applicability, calendar-day TAT deadlines, delay days, potential compensation (`₹100/day` where applicable), and Ombudsman timelines are evaluated deterministically in code without treating any calculated amount as guaranteed entitlement.
- **Cases Routed to Manual Review:** Sub-clauses where Annex text or recipient attribution requires verification (such as `AEPS` sub-rows, `PPI_OFF_US` underlying payment-rail TAT, `PPI_ON_US` sub-conditions, credit-push beneficiary vs. originator recipient nuances, or non-maintainability/exclusion grounds) return explicit manual-review or incomplete-evidence outcomes rather than guessed entitlements.
