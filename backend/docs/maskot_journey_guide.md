# Mascot journey guide

## Shared behavior

Mascot journeys live in `frontend/features/guide/`. Desktop uses the floating character,
spotlight, and accessible dialog; mobile uses the compact accessible sheet. Both support
reduced motion, focus trapping, Escape/arrow-key controls, skip confirmation, a replay
launcher, a first-run activity guard, nudge/snooze behavior, and independent browser
storage for guests. Signed-in completion and hard dismissal are synchronized through the
preference endpoints documented in [user_preferences.md](user_preferences.md).

Guide copy is feature-local and must include both `en` and `bn` branches. Follow
`frontend_localization.md`: Bangla stays conversational, retains familiar product terms
such as FDR, DPS, and Zakat, and uses Western digits.

## Wealth Workspace overview

The Wealth tour runs only at `/wealth` and opens only from the mascot: the header button
below 1024px, the overview-nav button above it. It never starts by itself, shows no nudge
and stores no preference. The code is `components/wealth-overview-guide.tsx`; the copy is in
`dialogs/wealth-dialogs.ts`.

1. **Slider** — drag it and see how much less a late start pays.
2. **My Money** — the card where saved money appears.
3. **Questions** — pick DPS, FDR, Sanchayapatra or another tool.

The highlighted part stays usable. The cross, Escape or a tap on the dimmed page closes the
tour at once, with no confirm step.

## Tax Planner

The Tax Planner journey is version 1 and runs only at `/wealth/tools/tax-planner`.
Desktop has a replay launcher in the potential-savings preview; mobile uses the app-header
launcher. The same five steps render in the desktop bubble and mobile sheet:

1. **Welcome** — reduce last-minute surprises with a first picture.
2. **Quick Estimate** — reveal the existing three yearly-number form.
3. **Detailed Planner** — reveal the existing profile-first detailed form.
4. **Rebate Playground** — bring the existing rebate section into view after results are ready.
5. **Ending note** — summarize the Quick → Detailed → Rebate path.

Guide-owned mode changes only switch existing Quick/Detailed panels and reset the detailed
wizard to its first stage. They never alter entered income, investments, or the rebate
slider. The rebate step only scrolls to live, already-calculated outcomes; it does not
recommend an investment or simulate an amount.

## Testing and troubleshooting

Test both locales, route gating, separate desktop/mobile persistence, launcher replay,
keyboard and skip behavior, and reduced motion. For a fresh local
run, remove the relevant
`smart-stock-guide-tax-planner-*-v1` local-storage key and its matching session auto-start
key, or use a fresh browser profile.
