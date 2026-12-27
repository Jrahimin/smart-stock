# My Money

`/wealth/snapshot`. One page for a person's real DPS, FDR, Sanchayapatra, loans, cash, gold, stocks and property. Each is a paper. The page has three parts: a **picture** with one object for each kind of money, a **strip of days** from the first paper through today to the last maturity, and **My book** with the exact figures. Pulling the strip moves through time: the picture shows where the money should be on that day, and coins show each payment on the way. Any other future day can be opened by date. It replaced Money Snapshot and Time Travel in December 2026.

## Rules that must not change

1. **Nothing counts until the owner says it happened.** A date that has passed is "to confirm". It changes no total, however long it waits.
2. Dates before the paper was added are taken as done, unless the owner marks some as missed or says they are not sure.
3. A missing fact stays missing and is asked for later. It is never guessed or replaced with a default.
4. "You have" is own money put in, plus cash, gold at the latest price, stocks and property. Profit counts only once received. Loans are shown apart.
5. A calculator's example rate never becomes part of a real paper.
6. **An FDR past its end** may have been renewed by the bank. The owner is asked. If so, the current term starts on `renewal_on`, the last day a term of the same length ended, not today. Once, the new total is known. After several terms only the owner can say what the FDR holds; earlier profit is not guessed.
7. **A DPS without a known rate** can use `promised_total`, the final amount on the paper before tax. The engine finds the rate that gives that amount. A typed rate wins.

## Where things are

| Part | Place |
|---|---|
| All dates, values and totals | `backend/app/modules/wealth/money/money_engine.py` |
| Milestones, profit received, year books | `money_journey.py` |
| Saving, gold price, Sanchayapatra rate, Portfolio | `money_service.py` |
| Emails | `money_emails.py`, `app/jobs/money_email_scheduler.py` |
| Page | `frontend/features/wealth/money/` (`money-view.tsx` first) |
| Which days stand on the strip, and what the picture shows | `money-stops.ts` |
| Money on a day ahead, and the scale of the strip | `money-flow.ts` |
| Moving along the strip: drag, swipe, play, steps | `use-walk.ts` |
| Flying coins (decoration only) | `money-coins.ts` |
| Picture, strip, page and add form | `money-stage.tsx`, `money-later.tsx`, `money-line.tsx`, `money-home.tsx`, `sheet-form.tsx` (the one form, for adding and changing), `form-parts.tsx`; styles in `money-home.module.css` |
| Questions: their order, their ready answers and what they fill in | `money-asks.ts` |
| Optional details, result tiles, dots and gold seal | `money-details.tsx` |
| Follow-up card, dashed questions, "Good to know" | `money-next.tsx`; one question with its live result in `ask-box.tsx`; the small sheets in `sheet-ask.tsx` |
| Which facts are worth telling | `money-tips.ts` |
| "More than on …" since an earlier visit | `money-since.ts` |
| Object pictures | `frontend/public/wealth/money/` |
| Bangla and English words | `money-language.ts` |

The engine is the only place that works out a date or an amount. The page sorts and adds up the dates it is given.

## What the picture may say

- A loan is never an object among the owner's things. It is shown apart, in the total line and in My book.
- A DPS instalment moves from cash into the DPS, so the total stays the same. Only a loan repayment is red.
- When money comes back, the owner's own money and the new profit are two separate stacks. Expected profit is listed in My book but is not in the total.
- The first visit shows invented figures, with no name, framed and marked as an example on the picture and the timeline, worked out by `/preview` like any other. It goes away as soon as an amount is typed.
- The monthly spending asked for under cash (`money-spend.ts`) stays in this browser only, for guests and accounts alike, and changes no total. What each thing was worth on an earlier day, for "more than on 3 Dec", is kept in this browser only. "Delete everything" clears both.

## What the figures must admit

- **A guessed start date** (`start_approx`) shows as "আনুমানিক" / "about" on every day worked out from it, and is never counted down to the day. The paper asks for the right date.
- **A monthly payment without a date** is still in "Next 30 days", with a note that its day is not known. A chosen future day says that it is left out there.
- **"More than on …"** compares only things that were here on that day. Adding or deleting something is not a gain or a loss.
- **A date older than the paper's entry here** is taken as done (`assumed`). It counts in the amounts, but shows a dashed "from before" mark instead of a stamp, and the year book counts it apart. `stamps` holds confirmed dates only. Confirming such a date later gives it the real stamp.
- **An FDR shorter than a year** earns plain interest (rate × months / 12). From a year on it compounds yearly. The FDR page uses the same rule.
- **Tax on profit** is under "More" in the form for a DPS and an FDR (10% with TIN, 15% without). It starts at 10%.

## Adding: one answer is enough, a few more are invited

1. **One answer** puts a thing on the page (`FirstSheet`). Only Sanchayapatra needs two, its kind and amount.
2. **Up to three optional details** show with it (`DETAILS`). Each opens a result tile right there: a DPS's saved money, last month and final amount, for example. A tile that is still locked says which detail it needs.
3. **Follow-ups** come only for what was left blank, one at a time (`Follow`). Each says what its answer gives, and that line becomes the real result while typing, worked out by `/preview`. "Not sure" goes to the next question and "Rest later" stops.
4. **In the book** a row has at most one dashed question, the next useful one (`slotOf`). It opens a sheet with only that question.
5. **"Good to know"** shows one fact at a time (`tipsOf`), and open questions only after the facts. It gives no advice and no promises. A shortfall always says that new income is not counted.

- **Dots and the gold seal** (`revealsOf`, `isSealed`): one dot for each result, and a seal when all are open. The book says how many are fully opened. There is no percentage, score, streak or warning, and leaving things blank costs nothing.
- An FDR's last day is asked only after its term, so an answer is never dropped unseen.
- Every answer is saved at once, so leaving halfway loses nothing.
- The order in `money-asks.ts` follows what the engine needs. For example, an FDR's term is asked before its last day, because the first day is worked out from both.
- An answer that cannot be right with the others is refused with a reason (`clash`).
- A figure over its limit, or a date that does not exist, stays in its box with the reason and holds back the save. It is never changed into another one (`NumberBox`, `DayPick`).
- With only one thing on the page, the timeline, book and years wait until there is something to put in them.
- Whoever has the paper at hand can open the full form from the first question.

## The full form

One form, `PaperForm`, serves all nine kinds and both adding and changing. Every kind keeps the same order:

1. **Needed:** one or two answers. It can be saved right after them.
2. **What the paper says:** date, term, rate, final amount. All visible, none required.
3. **To recognise it later:** the bank, broker or lender and the number.
4. **More:** folded, with the names of what is inside.

- The final amount on a DPS or FDR paper (`promised_total`, before tax) goes before the typed rate. The rate box still shows what was typed.
- For a DPS, the first date gives the count and the count gives a guessed first date (`start_approx`).
- `institution`, `account_no`, `note`, `size`, `cost` and `noted_on` change no figure. `auto_renew` changes no value either: it only says that an FDR's money stays there at the end, so the page never counts it as cash.
- **The number is private.** The page shows its last four digits until tapped, and nothing at all while amounts are hidden. It is never put in an email. For a visitor, the bank, number and note stay in the browser and are left out of `/preview` (`withoutPrivate`).
- A renewed paper keeps its bank and note but not its number, because the bank gives a new one.
- A nominee belongs in the note: it is someone else's name and changes no figure.

## A day ahead on the strip

`moneyOn` only adds up dates and amounts the backend sent. It makes no new dates or rates.

- The big total on the left is always today's. The picture says "Expected on ..." for any later day.
- A DPS instalment moves money from cash to the DPS, so the total stays. An EMI leaves the total and lowers the loan. At maturity only the profit is new.
- Salary and spending are unknown, and gold and shares keep today's price.
- Cash never goes below zero. What it cannot pay is shown as new income still needed.
- If nobody told us the cash, only what comes in or goes out of it is shown.
- The first two years are drawn at 5 px a day and later years closer together. Days behind stand side by side.
- **Play** goes from one big day to the next and waits 3 seconds there. The regular dates on the way are added up in one line (`Between`).
- Let go anywhere, the strip comes to rest on the nearest day that has something to tell.
- A tick is only for what has happened. A milestone still ahead has a diamond.
- Play and the step buttons first bring the picture and the strip on the screen together.
- With reduced motion there are no coins, no leaning and no Play button; the amounts are the same.

## Data

`money_holdings` holds the facts of each paper. `money_events` holds the answers, one per paper and date (`pay:12`, `mature`, `open`, `closed`, `extra:...`). `money_settings` holds the email choice and named days. `money_email_log` stops an email going out twice. Everything else is worked out on each read, so undo is only the opposite change.

- **Cash** is the last figure the owner checked, plus answers recorded after that check for dates since then.
- **Two devices:** each holding has a version. A change made from an old copy gets 409; the page reads again and an open form starts over from the latest figures.
- **Sanchayapatra** uses the published rate for the purchase date. A rate typed from the paper wins.
- **Portfolio link:** shares at the last close plus Portfolio cash, counted once. The decision engine is not run.

## API (`/api/v1/wealth/money`)

| Route | Use |
|---|---|
| `GET /` | The account's My Money |
| `POST /preview` | Works out a visitor's papers; stores nothing |
| `POST /changes` | Papers, answers, removals and named days in one save |
| `DELETE /` | Deletes everything in My Money |
| `PUT /emails` | Turns emails on or off |
| `POST /emails/stop` | The link in an email; needs no login |

## Emails

Off by default for the server and for each person. `MONEY_EMAIL_SCHEDULER_ENABLED=true` starts the daily 9 AM job (Asia/Dhaka). Until then the page does not offer reminders. People who opt in, with a verified address, get the month's dates on the 1st, and a maturity 7 days before and on the day.

## Phone calendar

The page makes an `.ics` file in the browser (`calendarFile` in `money-ahead.ts`). It has names and dates but no amounts. Alarms are at 9 AM: the day before a payment, 7 days before a maturity and on the day. Some calendar apps ignore alarms in an imported file, and a file does not change after a paper is edited.

## Moving old data

After login the page offers the papers kept in the browser. With an empty account that list opens by itself. Only papers that were moved leave the browser; deleting the rest asks first. A login without a return address goes to My Money while papers wait there. It also offers old Money Snapshot entries once. Nothing moves unseen. An old DPS is not moved, because its monthly amount was never stored and its value was the maturity amount. The old tables are untouched.

## Yearly upkeep

Eid al-Adha dates are listed in `money-ahead.ts` until 2029, by calculation.

## Tests

```bash
.venv-qa-approved/Scripts/python.exe -B -m pytest app/tests/test_my_money.py
npm test -- features/wealth/money
```
