import type { AppLocale } from "@/lib/locale/app-locale";

import type { AskKey, AskUnit } from "./money-asks";
import type { CertificateType, GoldPurity, HoldingType, ItemStatus, ScheduleItem } from "./money-types";

/** Every sentence of My Money, Bangla and English side by side. Numbers arrive already formatted. */
function build(locale: AppLocale) {
  const bn = locale === "bn";
  const L = (bangla: string, english: string) => (bn ? bangla : english);
  const types: Record<HoldingType, string> = {
    cash: L("হাতে ও ব্যাংকে", "In hand and bank"), dps: "DPS", fdr: "FDR", gold: L("গোল্ড", "Gold"), loan: L("লোন", "Loan"),
    other: L("অন্য কিছু", "Something else"), property: L("জমি / ফ্ল্যাট", "Property"),
    sanchayapatra: L("সঞ্চয়পত্র", "Sanchayapatra"), stock: L("শেয়ার", "Stocks"),
  };
  const papers: Record<HoldingType, string> = {
    ...types, dps: L("DPS বই", "DPS book"), fdr: L("FDR রসিদ", "FDR receipt"), loan: L("লোনের কাগজ", "Loan slips"),
  };
  const kind = (type: HoldingType, item: Pick<ScheduleItem, "kind" | "last">) =>
    item.kind === "mature" ? L("ম্যাচিওরিটি", "matures")
      : item.last ? L("শেষ EMI", "last EMI")
      : type === "loan" ? "EMI"
      : item.kind === "pay" ? L("কিস্তি", "instalment") : L("লাভ", "profit");

  return {
    add: L("যোগ করুন", "Add"), amount: L("অঙ্ক", "Amount"),
    certificates: {
      "family-savings": L("পরিবার", "Family"), "five-year-bangladesh": L("৫ বছর মেয়াদি", "5-year"),
      "pensioner-savings": L("পেনশনার", "Pensioner"), "three-month-profit": L("৩ মাস অন্তর", "3-monthly"),
    } satisfies Record<CertificateType, string>,
    close: L("বন্ধ করুন", "Close"), complete: L("সম্পন্ন", "Complete"), delete: L("মুছে ফেলুন", "Delete"), done: L("ঠিক আছে", "Done"),
    errors: {
      load: L("হিসাবটা আনতে পারিনি।", "We could not load this."),
      retry: L("আবার চেষ্টা করুন", "Try again"),
      save: L("রাখা যায়নি। অঙ্কগুলো দেখে আবার চেষ্টা করুন।", "That was not saved. Check the figures and try again."),
    },
    /** "in 12 days", counted from today. */
    inDays(days: number, digits: (value: number) => string) {
      if (days <= 0) return L("আজ", "today");
      if (days === 1) return L("কাল", "tomorrow");
      if (days < 75) return L(`${digits(days)} দিন পর`, `in ${days} days`);
      if (days < 640) return L(`${digits(Math.round(days / 30.4))} মাস পর`, `in ${Math.round(days / 30.4)} months`);
      return L(`প্রায় ${digits(Math.round(days / 365.25))} বছর পর`, `in about ${Math.round(days / 365.25)} years`);
    },
    /** One date of one paper. A named paper leads with its name. */
    itemName(name: string, type: HoldingType, item: Pick<ScheduleItem, "kind" | "last">) {
      if (name) return `${name}, ${kind(type, item)}`;
      if (item.kind === "mature") return L(`${types[type]} ম্যাচিওরিটি`, `${types[type]} matures`);
      if (item.last) return L("শেষ EMI", "Last EMI");
      if (type === "loan") return L("লোনের EMI", "Loan EMI");
      if (type === "dps") return L("DPS কিস্তি", "DPS instalment");
      return L(`${type === "sanchayapatra" ? "সঞ্চয়পত্রের" : `${types[type]}-এর`} লাভ`, `${types[type]} profit`);
    },
    kind,
    agoShort: (days: number, digits: (value: number) => string) => days < 60 ? L(`${digits(days)} দিন আগে`, `${days} ${days === 1 ? "day" : "days"} ago`)
      : days < 731 ? L(`${digits(Math.floor(days / 30.4))} মাস আগে`, `${Math.floor(days / 30.4)} months ago`) : L(`${digits(Math.floor(days / 365.25))} বছরের বেশি আগে`, `over ${Math.floor(days / 365.25)} years ago`),
    /** A day worked out from a guessed start. */
    guess: (day: string) => L(`আনুমানিক ${day}`, `about ${day}`), guessed: L("তারিখটা আনুমানিক", "date is approximate"), guessFix: L("তারিখ আন্দাজে ধরা, ঠিক তারিখ দিন", "The date is a guess, add the right one"),
    menu: L("আরও", "More"),
    months: (months: number, digits: (value: number) => string) => months % 12
      ? L(`${digits(months)} মাস`, `${months} ${months === 1 ? "month" : "months"}`)
      : L(`${digits(months / 12)} বছর`, `${months / 12} ${months === 12 ? "year" : "years"}`),
    papers,
    save: L("রাখুন", "Save"), saved: L("রাখা হলো", "Saved"),
    status: {
      ahead: L("সামনে", "Ahead"), due: L("জানাননি", "To confirm"), no: L("বাদ গেছে", "Missed"), ok: L("দেওয়া হয়েছে", "Paid"),
      unchecked: L("মেলানো হয়নি", "Not checked"),
    } satisfies Record<ItemStatus, string>,
    title: "My Money", types, undo: L("ফেরান", "Undo"),
    when: L("কবে?", "When?"),

    page: {
      hide: L("টাকার অঙ্ক লুকান", "Hide amounts"),
    },

    /** The page itself. Words between two stars are bold. */
    home: {
      add: {
        put: L("আমার পাতায় রাখি", "Put it on my page"), title: (type: string) => L(`${type} যোগ`, `Add ${type}`),
        twice: L("DPS বা FDR-এর টাকা এখানে নয়, নইলে দুবার ধরা হবে।", "Leave out DPS and FDR money, or it is counted twice."),
      },
      again: L("আর কী আছে আপনার?", "What else do you have?"),
      ask: { early: L("আজ সেই দিন", "Today is the day"), got: (amount: string) => L(`${amount} আসার কথা।`, `${amount} should come to you.`), no: L("দিইনি", "Not paid"), notYet: L("এখনো পাইনি", "Not yet"), one: L("একটা কথা জানা বাকি", "Just one thing to tell us"),
        paid: (name: string, day: string, amount: string) => L(`${day}-এর ${name} ${amount} দিয়েছেন?`, `${name}: did you pay ${amount} on ${day}?`),
        received: (name: string, day: string, amount: string) => L(`${day}-এর ${name} ${amount} পেয়েছেন?`, `${name}: did you get ${amount} on ${day}?`),
        yes: L("হ্যাঁ, দিয়েছি", "Yes, paid"), yesGot: L("হ্যাঁ, পেয়েছি", "Yes, I got it") },
      back: L("আজ-এ ফিরি", "Back to today"), all: L("সব দেখি", "See all"),
      book: { expected: L("লাভ আসার কথা, মোটে ধরা নেই", "Expected profit, not in the total"), have: L("আজ যা আছে", "What you have today"), left: L("লোন বাদে থাকে", "After the loan"), owe: L("যা শোধ দিতে বাকি", "What you owe"), title: L("আমার খাতা", "My book"), total: L("মোট আছে", "In total") },
      details: L("বিস্তারিত", "Details"), earlier: L("আগের দিন", "Earlier"), example: L("উদাহরণ", "Example"),
      first: {
        ask: L("হাতে আর ব্যাংকে এখন কত আছে?", "How much is in hand and in the bank?"), guess: L("DPS, FDR বাদে। আন্দাজে দিলেই হবে।", "Without DPS and FDR. A guess is fine."),
        kept: L("শুধু এই ব্রাউজারে সেভ থাকে।", "Saved only in this browser."), keptAccount: L("আপনার account-এ সেভ থাকে।", "Saved in your account."), lead: L("কিছু হাতে, কিছু DPS-এ, কিছু গোল্ডে। *সব মিলিয়ে কত?*", "Some in hand, some in a DPS, some in gold. *How much is it all together?*"),
        other: L("অন্য কিছু দিয়ে শুরু করি", "Start with something else"), crore: (count: string) => L(`${count} কোটি`, `${count} crore`), quick: (amount: number, count: string) => amount >= 100_000 ? L(`${count} লাখ`, `${count} lakh`) : L(`${count} হাজার`, `${count}k`),
        start: L("শুরু করি", "Start"), sample: L("এটা আপনার হিসাব না", "This isn’t your money"), title: [L("আপনার সব টাকা,", "All your money,"), L("এক পাতায়", "on one page")] as const,
        yours: L("টাকার অঙ্ক দিন, আপনারটা চলে আসবে", "Type an amount and yours shows up"), typed: L("এভাবেই শুরু", "It starts like this"),
      },
      have: L("আজ আপনার আছে", "Today you have"), intoDps: L("DPS-এ মাসে রাখছেন", "Into your DPS each month"), later: L("পরের দিন", "Later"),
      line: { done: L("হয়ে গেছে", "Done"), empty: L("সামনে কী আছে?", "What is ahead?"), again: L("আবার দেখি", "Play again"), play: L("চালিয়ে দেখি", "Play it"), stop: L("থামাই", "Pause"), strip: L("দিনের ফিতা, পাশে টানুন", "Strip of days, drag sideways"), title: L("কী হলো, সামনে কী আসছে", "What happened, and what is coming"), today: L("আজ", "Today") },
      /** A day ahead on the strip. Everything here is only expected. */
      flow: {
        between: {
          nothing: L("মাঝে কোনো লেনদেন নেই।", "Nothing moves in between."), received: (amount: string) => L(`লাভ আসবে ${amount}`, `${amount} profit comes in`), repaid: (amount: string) => L(`লোন শোধে ${amount}`, `${amount} to the loan`),
          saved: (amount: string) => L(`DPS\u2011এ যাবে ${amount}`, `${amount} into the DPS`), span: (from: string, to: string) => L(`${from} থেকে ${to}:`, `${from} to ${to}:`),
        },
        change: (amount: string) => L(`আজকের চেয়ে ${amount}`, `vs today ${amount}`), earn: (amount: string) => L(`নতুন আয় লাগবে ${amount}`, `Needs ${amount} of new income`),
        extra: (amount: string) => L(`হাতের টাকায় কুলাবে না, ${amount} লাগবে নতুন আয় থেকে।`, `Cash is not enough, so ${amount} has to come from new income.`),
        gain: L("লাভ", "Profit"), hint: L("তারিখ টানুন, কোন টাকা কোথায় যাবে দেখুন।", "Drag the dates and see where your money goes."), last: (amount: string) => L(`লোন শেষ! এরপর মাসে ${amount} হাতেই থাকবে।`, `The loan is over! After that ${amount} a month stays in hand.`),
        mature: (name: string, own: string, gain: string | null) => L(`${name} শেষ। নিজের ${own} ফিরবে${gain ? `, নতুন লাভ শুধু ${gain}` : ""}।`, `${name} ends. ${own} of your own comes back${gain ? `, only ${gain} is new` : ""}.`),
        over: L("লোন শেষ", "Loan finished"), owe: L("লোন বাকি", "Loan left"), own: L("নিজের", "Your own"), paid: (paid: string, total: string) => L(`নিজের জমা, ${paid}/${total}`, `paid in, ${paid} of ${total}`), paidIn: L("নিজের জমা", "paid in"), ended: L("শেষ", "Done"),
        renews: (name: string, amount: string) => L(`${name}-এর এই মেয়াদ শেষ। নিজে renew হয়ে ${amount} ওখানেই থাকবে।`, `${name} ends this term and renews by itself. ${amount} stays there.`),
        plain: L("বেতন ও খরচ ধরা নেই", "Without salary or spending"), receive: (amount: string) => L(`${amount} লাভ হাতে আসবে।`, `${amount} profit comes to you.`),
        repay: (amount: string, tell: boolean) => L(`${amount} লোন শোধে যাবে।${tell ? " হাতের টাকা কমবে, লোনও কমবে।" : ""}`, `${amount} goes to the loan.${tell ? " Cash goes down, and so does the loan." : ""}`),
        save: (amount: string, tell: boolean) => L(`${amount} হাত থেকে DPS\u2011এ যাবে।${tell ? " মোট একই থাকবে।" : ""}`, `${amount} moves from cash into the DPS.${tell ? " The total stays the same." : ""}`),
        then: (day: string) => L(`${day}, থাকার কথা`, `Expected on ${day}`), without: L("বেতন, খরচ আর তারিখ ছাড়া কিস্তি ধরা নেই", "Without salary, spending or undated payments"),
      },
      loanOnly: L("লোন শোধ বাকি", "Loan left to repay"), loanNoted: L("লোন লেখা হলো", "Loan noted"),
      net: (loan: string, left: string) => L(`লোন বাকি _${loan}_, বাদ দিলে থাকে *${left}*`, `Loan left _${loan}_, which leaves *${left}*`),
      places: (count: string, one: boolean) => L(`${count} জায়গার টাকা`, one ? "Money in 1 place" : `Money in ${count} places`),
      since: (day: string, amount: string, more: boolean) => L(`${day}-এর চেয়ে *${amount}* ${more ? "বেশি" : "কম"}`, `*${amount}* ${more ? "more" : "less"} than on ${day}`),
      spend: {
        enough: (time: string) => L(`প্রায় ${time} চলবে`, `lasts about ${time}`),
        lasts: (monthly: string, time: string) => L(`মাসে ${monthly} খরচ হলে এই টাকায় চলবে প্রায় *${time}*।`, `Spending ${monthly} a month, this lasts about *${time}*.`),
        time: (count: string, unit: "day" | "month" | "year", one: boolean) => L(`${count} ${{ day: "দিন", month: "মাস", year: "বছর" }[unit]}`, `${count} ${unit}${one ? "" : "s"}`) },
      stage: { coming: L("আসবে", "coming"), firstOne: L("আপনার প্রথমটা", "Your first one"), new: L("লাভ, নতুন", "Profit, new"), own: L("নিজের জমা", "Your own"), waiting: L("মেলানো বাকি", "to check"), where: [L("আর কোথায়", "Where"), L("আছে?", "else?")] as const, yours: L("আগে থেকেই আছে", "Already yours") },
      state: { ask: L("জানাননি", "Not told yet"), in: L("আসার কথা", "Expected"), mark: L("সামনে", "Ahead"), past: L("হয়ে গেছে", "Done"), pay: L("শোধের দিন", "To repay"), put: L("জমার দিন", "To save"), today: "" },
      story: {
        ask: L("আপনি না বলা পর্যন্ত এটা কোথাও ধরা হয় না।", "It is not counted anywhere until you say so."), coin: L("একটা কয়েন মানে একটা কিস্তি।", "Each coin is one instalment."),
        finished: L("এই লাভটুকু আপনার হয়ে গেছে।", "This profit is already yours."), free: (amount: string) => L(`এরপর মাসে ${amount} আপনার হাতেই থাকবে।`, `After that ${amount} a month stays with you.`),
        fromHere: L("এখান থেকেই শুরু।", "It began here."), mature: (own: string, gain: string) => L(`${own} আপনার নিজেরই টাকা। নতুন যোগ হবে শুধু ${gain}।`, `${own} is your own money. Only ${gain} will be new.`),
        renews: L("নিজে renew হবে, তাই টাকাটা FDR-এই থাকবে।", "It renews by itself, so the money stays in the FDR."),
        noRate: L("রেট দিলে শেষে কত পাবেন, সেটাও দেখাব।", "Add the rate to see how much you will get."), pay: L("হাতের টাকা কমবে, সাথে লোনও কমবে।", "Your cash goes down, and so does the loan."),
        place: L("আপনার মনে রাখা দিন।", "A day you wanted to remember."), put: L("খরচ হয় না, হাত থেকে জমায় যায়। তাই মোট একই থাকে।", "It is not spent. It moves from cash into savings, so your total stays the same."),
        receive: L("লাভটা হাতে এলে মোট বাড়বে।", "Your total grows when this profit reaches you."),
      },
      tell: {
        dps: (day: string, amount: string) => L(`এভাবে চললে *${day}* DPS থেকে আসবে *${amount}*।`, `Keep going and the DPS brings *${amount}* on *${day}*.`), fdrRenews: (when: string, amount: string) => L(`*${when}* বেড়ে হবে *${amount}*, তারপর নিজে renew।`, `Grows to *${amount}* *${when}*, then renews by itself.`), fdr: (when: string, amount: string) => L(`*${when}* হাতে আসবে *${amount}*।`, `*${amount}* comes to you *${when}*.`),
        gold: (amount: string) => L(`আজকের দামে আপনার গোল্ড *${amount}*।`, `Your gold is worth *${amount}* at today’s price.`), loan: (count: string, amount: string) => L(`আর *${count}টা* EMI, তারপর মাসে *${amount}* আপনার।`, `*${count}* more EMIs, then *${amount}* a month is yours.`),
        own: (count: string, amount: string) => L(`${count}টা কিস্তিতে নিজেই জমিয়েছেন *${amount}*।`, `You saved *${amount}* yourself in ${count} instalments.`), payout: (line: string, day: string) => L(`${line}। আসল ফেরত *${day}*।`, `${line}. Your own money is back on *${day}*.`),
        place: (name: string, count: string) => L(`${name} যোগ হলো। এখন *${count} জায়গার* টাকা একসাথে।`, `${name} added. Money from *${count} places* is now together.`),
      },
      trio: { far: L("কতদূর এলেন", "How far you have come"), instalments: (total: string, paid: string) => L(`${total}টার মধ্যে ${paid}টা কিস্তি`, `${paid} of ${total} instalments`), next: L("এরপর", "Coming next"), way: (name: string, percent: string) => L(`${name}: ${percent}% পথ`, `${name}: ${percent}% done`) },
      where: { add: L("যোগ করি", "Add"), more: L("আর কোথায় টাকা আছে?", "Where else is your money?"), moreLead: L("যেটা যোগ করবেন, উপরের ছবিতে এসে বসবে।", "Whatever you add lands in the picture above."), title: L("টাকা কোথায় কোথায় আছে?", "Where is your money?") },
      wonder: {
        cash: L("হাতের কাছে কত?", "What is within reach?"), dps: L("শেষে কত পাব?", "What will I get?"), fdr: L("কবে, কত আসবে?", "When, how much?"), gold: L("আজ দাম কত?", "Worth today?"), loan: L("কবে শেষ হবে?", "When does it end?"),
        other: L("পাওনা, ডলার, যা আছে", "Money owed, dollars"), property: L("মোটে কত যোগ হয়?", "What does it add?"), sanchayapatra: L("লাভ কবে, কত?", "Which profit, when?"), stock: L("এখন কত হলো?", "Worth now?"),
      } satisfies Record<HoldingType, string>,
    },

    /** One question at a time: what is asked, what the answer gives, and how My book words it. */
    asks: {
      of(key: AskKey, type: HoldingType): { ask: string; gain: string; slot: string } {
        const loan = type === "loan";
        switch (key) {
          case "bought": return { ask: L("কবে কিনেছেন?", "When did you buy it?"), gain: L("লাভ কবে কত, আর কবে শেষ, দেখাব।", "See when profit comes, how much, and the last day."), slot: L("লাভ কবে, কত?", "Which profit, when?") };
          case "cost": return { ask: L("কিনতে কত লেগেছিল?", "What did it cost you?"), gain: L("লাভে না লোকসানে আছেন, দেখাব।", "See if you are up or down."), slot: L("লাভ কত?", "How much profit?") };
          case "day": return loan
            ? { ask: L("মাসের কত তারিখে EMI দেন?", "Which day of the month is the EMI?"), gain: L("সামনের দিনগুলো দেখতে পাবেন।", "See the days ahead."), slot: L("পরের EMI কবে?", "When is the next EMI?") }
            : { ask: L("মাসের কত তারিখে কিস্তি দেন?", "Which day of the month do you pay?"), gain: L("সামনের দিনগুলো দেখতে পাবেন।", "See the days ahead."), slot: L("পরের কিস্তি কবে?", "When is the next one?") };
          case "emi": return { ask: L("মাসে EMI কত?", "What is the monthly EMI?"), gain: L("সামনে কত দিতে হবে, আগেই দেখবেন।", "See what you have to pay ahead of time."), slot: L("মাসে কত যায়?", "How much a month?") };
          case "end": return { ask: L("কবে শেষ হবে?", "When does it end?"), gain: L("শেষ দিনটা আগে থেকেই চোখে থাকবে।", "The last day stays in sight."), slot: L("কবে শেষ?", "When does it end?") };
          case "months": return { ask: L("কত মাসের FDR?", "How many months is it for?"), gain: L("এরপর শেষ দিনটা বললেই দিন গোনা শুরু।", "Then the last day starts the countdown."), slot: L("মেয়াদ কত?", "How long is it?") };
          case "name": return type === "other"
            ? { ask: L("টাকাটা কোথায়?", "Where is this money?"), gain: L("খাতায় দেখেই চিনবেন।", "You will know it at a glance in your book."), slot: L("টাকাটা কোথায়?", "Where is it?") }
            : { ask: L("এটা কী?", "What is it?"), gain: L("খাতায় দেখেই চিনবেন।", "You will know it at a glance in your book."), slot: L("কোনটা এটা?", "Which one is it?") };
          case "paid": return { ask: L("এ পর্যন্ত কয়টা কিস্তি দিয়েছেন?", "How many have you paid so far?"), gain: L("জমা টাকাটা আপনার মোটে যোগ হবে।", "What you saved joins your total."), slot: L("কত জমেছে?", "How much is saved?") };
          case "purity": return { ask: L("কোন ক্যারেট?", "Which carat?"), gain: L("এখন ২২K ধরেছি। বললে দামটা ঠিকঠাক হবে।", "We used 22K. Tell us and the value will be right."), slot: "" };
          case "rate": return loan ? { ask: L("রেট কত?", "What is the rate?"), gain: L("লোনটা কবে শেষ হবে, দেখাব।", "See when the loan ends."), slot: L("কবে মুক্ত?", "When am I free?") }
            : type === "sanchayapatra" ? { ask: L("কাগজে রেট কত লেখা?", "What rate does the paper say?"), gain: L("এই তারিখের সরকারি রেট আমাদের কাছে নেই।", "We do not have the official rate for that date."), slot: L("লাভ কত?", "How much profit?") }
            : { ask: L("রেট কত?", "What is the rate?"), gain: L("শেষে কত হাতে আসবে, দেখাব।", "See how much you get at the end."), slot: L("শেষে কত পাব?", "What will I get?") };
          case "spend": return { ask: L("মাসে মোটামুটি কত খরচ হয়?", "About how much do you spend a month?"), gain: L("এই টাকায় কত দিন চলবে, দেখাব।", "See how long this money lasts."), slot: L("কত দিন চলবে?", "How long will it last?") };
          case "start": return { ask: L("কবে শুরু করেছিলেন?", "When did you start it?"), gain: L("কয়টা কিস্তি হলো, আমরাই গুনে নেব।", "We will count the instalments for you."), slot: "" };
          case "years": return { ask: L("কত বছরের DPS?", "How many years is it for?"), gain: L("আর কয়টা বাকি, কবে শেষ, দেখাব।", "See how many are left and when it ends."), slot: L("কবে শেষ?", "When does it end?") };
        }
      },
      /** The optional boxes while adding, and what their answers open. */
      details: {
        label: (key: AskKey, type: HoldingType) => ({
          bought: L("কেনার তারিখ", "Bought on"), cost: L("কেনা দাম", "Cost"), day: type === "loan" ? L("EMI-র তারিখ", "EMI day") : L("কিস্তির তারিখ", "Pay day"), emi: L("মাসে EMI", "Monthly EMI"), end: L("শেষ তারিখ", "Ends on"),
          months: L("মেয়াদ", "Term"), name: "", paid: L("দেওয়া কিস্তি", "Paid so far"), purity: L("ক্যারেট", "Carat"), rate: L("রেট", "Rate"), spend: L("মাসে খরচ", "Monthly spending"), start: "", years: L("মেয়াদ", "Term"),
        })[key],
        note: L("না দিলেও চলবে", "Fine to skip"), title: L("মনে থাকলে এগুলোও দিন", "Add these if you remember"), yearly: L("বছরে কত যায়?", "How much a year?"),
      },
      seal: {
        all: L("সবগুলোর পুরো হিসাব খোলা", "Everything here is fully opened"), done: L("পুরো হিসাব খোলা", "Fully opened"),
        some: (done: string, all: string) => L(`${all}টার মধ্যে ${done}টার পুরো হিসাব খোলা`, `${done} of ${all} fully opened`),
      },
      added: (type: HoldingType, amount: string) => type === "loan" ? L("লোনটা আলাদা করে রাখলাম।", "The loan is noted on its own.")
        : type === "dps" ? L(`DPS রাখা হলো, মাসে ${amount}।`, `DPS added, ${amount} a month.`) : type === "cash" ? L("হাতের টাকা রাখা হলো।", "Your cash is in.") : L(`${types[type]} রাখা হলো।`, `${types[type]} added.`),
      named: (name: string) => L(`${name} রাখা হলো।`, `${name} added.`),
      another: L("আরেকটা রাখি", "Add another"),
      clash: {
        early: L("এত পরে শেষ হলে FDR এখনো শুরুই হয়নি। তারিখটা আরেকবার দেখুন", "That is too far away for this term. Please check the date"),
        interest: L("এই EMI-তে শুধু সুদটাও ওঠে না। অঙ্ক দুটো আরেকবার দেখুন", "This EMI does not even cover the interest. Please check both figures"),
        short: L("দেওয়া কিস্তি এর চেয়ে বেশি। আরেকবার দেখুন", "You have already paid more than that. Please check again"),
      },
      carat: (purity: GoldPurity) => L({ "18k": "১৮K", "21k": "২১K", "22k": "২২K" }[purity], purity.toUpperCase()),
      cost: (amount: string, up: boolean) => up ? L(`লাভে আছেন ${amount}`, `You are up ${amount}`) : L(`কেনা দামের চেয়ে ${amount} কম`, `${amount} below what you paid`),
      dots: (known: string, all: string) => L(`${all}টার মধ্যে ${known}টা খোলা`, `${known} of ${all} opened`), enough: L("এখন থাক", "That is all for now"),
      fdr: (left: string, way: string | null) => way ? L(`${left}, ${way}% পথ পেরিয়েছে`, `${left}, ${way}% of the way done`) : left,
      later: L("বাকিটা পরে", "Rest later"),
      monthly: (amount: string, year: string) => L(`মাসে ${amount}, বছরে ${year}`, `${amount} a month, ${year} a year`),
      next: (type: HoldingType, day: string) => type === "loan" ? L(`পরের EMI ${day}`, `Next EMI ${day}`) : L(`পরের কিস্তি ${day}`, `Next instalment ${day}`),
      paid: (count: string, each: string, total: string) => L(`${count} × ${each} = ${total} যোগ হবে`, `${count} × ${each} = ${total} joins your total`),
      paper: L("কাগজ হাতে আছে, সব একসাথে দিই", "I have the paper here, let me fill it all in"),
      pickLead: L("একটা প্রশ্নেই রাখা যাবে", "One question is enough to add it"),
      properties: [L("জমি", "Land"), L("ফ্ল্যাট", "Flat"), L("বাড়ি", "House"), L("দোকান", "Shop")],
      put: L("পাতায় রাখি", "Put it on my page"), restLater: L("বাকিটা যখন খুশি খাতা থেকে বলবেন।", "Tell the rest from your book whenever you like."),
      set: L("বসাই", "Set"), skip: L("জানি না", "Not sure"),
      split: (amount: string) => L(`মোট থেকে ${amount} আলাদা করে দেখাব`, `${amount} is shown apart from your total`),
      term: (all: string, left: string) => L(`মোট ${all}টা কিস্তি, আর ${left}টা বাকি`, `${all} instalments in all, ${left} to go`),
      times: L("টা", ""), type: L("লিখুন", "Type here"),
      unit: { bhori: L("ভরি", "bhori"), date: L("তারিখ", "of the month"), month: L("মাস", "months"), percent: "%", time: L("টা", "paid"), year: L("বছর", "years") } satisfies Record<AskUnit, string>,
    },

    /** The one line under the total. Facts first, never advice. */
    tips: {
      act: L("বলি", "Answer"), another: L("আরেকটা দেখি", "Show another"),
      ends: (name: string, days: string, amount: string | null, stays: boolean) => L(`${name} শেষ হবে ${days} দিন পরে।${amount ? (stays ? ` নিজে renew হয়ে হবে ${amount}।` : ` হাতে আসবে ${amount}।`) : ""}`, `${name} ends in ${days} days.${amount ? (stays ? ` It renews by itself at ${amount}.` : ` ${amount} comes to you.`) : ""}`),
      free: (month: string, amount: string) => L(`লোন শেষ হবে ${month}-এ। তারপর মাসে ${amount} আপনার হাতেই থাকবে।`, `The loan ends in ${month}. After that ${amount} a month stays with you.`),
      freeWhy: (count: string) => L(`আর ${count}টা EMI, এখনকার রেট একই থাকলে।`, `${count} more EMIs, if the rate stays the same.`),
      grows: (name: string, amount: string) => L(`${name} শেষে হাতে আসবে আনুমানিক ${amount}।`, `Your ${name} should bring about ${amount} at the end.`),
      growsWhy: (month: string, count: string) => L(`শেষ ${month}-এ, আর ${count}টা কিস্তি বাকি।`, `It ends in ${month}, with ${count} instalments to go.`),
      help: (name: string, days: string) => L(`${name}-এর টাকা আসবে ${days} দিন পরে।`, `Money from your ${name} comes ${days} days later.`),
      know: L("জেনে রাখা ভালো", "Good to know"), look: L("দিনটা দেখি", "See that day"), more: L("আরেকটু বললে", "With one more answer"),
      most: (type: HoldingType, percent: string) => L(`আপনার টাকার ${percent}% আছে ${{ cash: "হাতে ও ব্যাংকে", dps: "DPS-এ", fdr: "FDR-এ", gold: "গোল্ডে", loan: "", other: "অন্য জায়গায়", property: "জমি বা ফ্ল্যাটে", sanchayapatra: "সঞ্চয়পত্রে", stock: "শেয়ারে" }[type]}।`,
        `${percent}% of your money is in ${{ cash: "cash and the bank", dps: "your DPS", fdr: "your FDR", gold: "gold", loan: "", other: "other places", property: "property", sanchayapatra: "Sanchayapatra", stock: "stocks" }[type]}.`),
      mostWhy: L("এর দাম বদলালে মোটটাও বেশি বদলাবে।", "When its price moves, your total moves more."),
      noIncome: L("নতুন আয় ধরিনি।", "New income is not counted."),
      short: (day: string, amount: string) => L(`${day} হাতে ${amount} কম পড়তে পারে।`, `Cash may fall ${amount} short on ${day}.`),
    },

    today: {
      asOf: (day: string) => L(`${day} মিলিয়েছেন`, `checked ${day}`),
      all: L("সব হয়েছে", "all done"),
      answers: {
        all: L("হ্যাঁ, সব হয়েছে", "Yes, all of it"), change: L("অঙ্ক বা তারিখ বদলান", "Change amount or date"), done: L("হয়েছে", "Done"),
        gotIt: L("পেয়েছি", "received"), hint: L("আপনি না বলা পর্যন্ত এগুলো হিসাবে ধরা হয় না।", "None of this is counted until you say so."),
        leftOut: L("যেগুলোর উত্তর দেননি, সেগুলো “জানাননি” হয়েই থাকবে।", "Those without an answer stay marked “to confirm”."),
        missed: L("বাদ গেছে", "missed"), notYet: L("এখনো পাইনি", "not yet"), paid: L("দিয়েছি", "paid"),
        rest: L("বাকিগুলোও হয়েছে", "The rest went through too"),
        save: (count: string, one: boolean) => L(`${count}টার উত্তর রাখুন`, one ? "Save 1 answer" : `Save ${count} answers`),
        toPay: (amount: string) => L(`দেওয়ার ${amount}`, `${amount} to pay`),
        toReceive: (amount: string) => L(`পাওয়ার ${amount}`, `${amount} to receive`),
        title: (count: string, one: boolean, many: boolean) => many
          ? L(`অনেক দিন পর! ${count}টা তারিখ পার হয়েছে`, `Good to see you. ${count} dates have passed`)
          : L(`${count}টা তারিখ পার হলো। সব ঠিকঠাক?`, one ? "One date has passed. All good?" : `${count} dates have passed. All good?`),
      },
      card: {
        atEnd: (day: string) => L(`${day} হাতে আসবে`, `Comes on ${day}`),
        approxEnd: (day: string) => L(`${day} পর্যন্ত`, `until ${day}`),
        daysAgo: (days: string) => L(`${days} দিন আগে শেষ`, `ended ${days} days ago`),
        daysDone: (days: string) => L(`${days} দিন পার`, `${days} days done`),
        daysLeft: (days: string) => L(`${days} দিন বাকি`, `${days} days to go`),
        emisLeft: (count: string) => L(`আর ${count}টা EMI`, `${count} EMIs left`),
        ends: (month: string) => L(`শেষ ${month}`, `ends ${month}`), endsToday: L("আজ মেয়াদ শেষ", "ends today"),
        estimate: (month: string) => L(`আপনার ধারণা, ${month}`, `your estimate, ${month}`),
        gold: (weight: string, purity: string) => L(`${weight}, ${purity}, আজকের দামে`, `${weight}, ${purity}, today’s price`),
        goldOld: (weight: string, purity: string) => L(`${weight}, ${purity}, শেষ জানা দামে`, `${weight}, ${purity}, last known price`),
        left: (count: string) => L(`${count}টা বাকি`, `${count} to go`),
        missed: (count: string) => L(`${count}টা বাদ`, `${count} missed`),
        missing: {
          months: L("মেয়াদ দিন, শেষ দিনটা দেখাব", "Add the term to see the last day"),
          price: L("এখন গোল্ডের দাম পাচ্ছি না", "The gold price is not available now"),
          rate: L("রেট দিন, শেষে কত পাবেন দেখাব", "Add the rate to see what you get"),
          start: L("তারিখ দিন, সামনের দিনগুলো দেখাব", "Add the date to see what is ahead"),
        },
        moneyBack: (year: string) => L(`আসল ফেরত ${year}`, `money back ${year}`),
        monthly: (amount: string) => L(`মাসে ${amount}`, `${amount} a month`), noDate: L("তারিখ বাকি", "no date yet"),
        noEnd: L("মেয়াদ দেওয়া হয়নি", "no end date yet"),
        old: (days: string) => L(`${days} দিন আগের অঙ্ক, মিলিয়ে নিন`, `${days} days old, check it`),
        paid: (count: string) => L(`${count}টা দেওয়া`, `${count} paid`),
        payout: (amount: string, gap: number) => L(`${gap === 1 ? "মাসে" : gap === 12 ? "বছরে" : "৩ মাস পরপর"} লাভ ${amount}`, `${amount} profit ${gap === 1 ? "a month" : gap === 12 ? "a year" : "every 3 months"}`),
        payouts: (count: string) => L(`${count} বার লাভ পেয়েছেন`, `${count} profits taken`),
        portfolio: L("Portfolio থেকে, ক্যাশসহ", "from Portfolio, cash included"),
        profitAtEnd: L("লাভ মেয়াদ শেষে", "profit at the end"), toCheck: L("মেলানো বাকি", "to check"),
        waiting: (count: string) => L(`${count}টা জানাননি`, `${count} to confirm`),
      },
      cash: {
        about: (amount: string) => [L("তাহলে হাতে প্রায় ", "So about "), amount, L(" থাকার কথা।", " should be in hand.")] as const,
        different: L("আসলে অন্য", "It is different"), got: L("পেলেন", "Got"), had: L("ছিল", "Had"),
        matched: L("মিলে গেছে। বাকিটা অন্য খরচ বা আয়", "Matched. The rest is other spending or income"),
        now: L("এখন কত আছে?", "How much is there now?"), paid: L("দিলেন", "Paid"),
        short: L("হিসাবে টাকা কম পড়ছে। হাতে আসলে কত আছে?", "The sum comes out short. How much do you really have?"),
        title: L("হাতের টাকা মিলিয়ে নিন", "Check your cash"),
        why: L("বেতন বা খরচের জন্য কম-বেশি হতেই পারে। আলাদা করে কিছু লিখতে হবে না।", "Salary and spending make it differ. You never have to list them."),
        yes: L("হ্যাঁ, এমনই", "Yes, about that"),
      },
      phone: {
        save: L("রাখি", "Add"), saved: L("ফাইলটা খুললে তারিখগুলো calendar-এ যোগ হবে। কিছু app alarm নেয় না, একবার দেখে নিন।", "Open the file to add the dates to your calendar. Some apps skip the alarms, so check once."),
        text: L("কিস্তির আগের দিন, মেয়াদ শেষের ৭ দিন আগে alarm", "With an alarm a day before a payment and 7 days before a maturity"), title: L("তারিখগুলো ফোনে রাখুন", "Put the dates in your phone"),
      },
      keep: [L("সব এখন শুধু এই ব্রাউজারে আছে। হারাতে না চাইলে ", "This lives only in this browser. To keep it safe, "), L("account-এ রাখুন", "save it to an account")] as const,
      mature: {
        ago: (day: string, days: string) => `${day}, ${days}`,
        ask: L("টাকাটা কী করলেন, জানান", "Tell us what you did with it"),
        title: (name: string, type: HoldingType) => name
          ? L(`${name}, মেয়াদ শেষ`, `${name} has matured`)
          : L(`${type === "sanchayapatra" ? "সঞ্চয়পত্রের" : `${types[type]}-এর`} মেয়াদ শেষ`, `Your ${types[type]} has matured`),
      },
      next: {
        covers: L("হাতে যা আছে, কুলিয়ে যাবে।", "What you have to hand covers it."),
        have: (amount: string) => L(`হাতে আছে ${amount}।`, `You have ${amount} to hand.`),
        inn: L("আসার কথা", "Should come in"),
        need: (day: string, amount: string) => [L(`${day} টাকা আসার আগে লাগবে `, ""), amount, L("। ", ` goes out before money comes on ${day}. `)] as const,
        out: L("দিতে হবে", "To pay"),
        own: (amount: string) => L(`এর ${amount} নিজেরই টাকা`, `${amount} of it is your own`),
        title: L("সামনের ৩০ দিন", "Next 30 days"),
        undated: (part: string | null) => (part ? L(`এর ${part} কবে দেবেন, জানা নেই।`, `When ${part} of it is due is not known.`) : L("কবে দেবেন, জানা নেই।", "When it is due is not known.")), addDate: L("তারিখ দিন", "Add the date"),
      },
      stillLeft: (count: string) => L(`${count}টা এখনো জানাননি। সেগুলো হিসাবে নেই।`, `${count} still without an answer. They are not counted.`),
      updated: { dps: L("DPS-এ জমা", "In your DPS"), loan: L("লোন বাকি", "Loan left"), profit: L("মোট লাভ হাতে", "Profit received"), title: L("খাতা আপডেট হলো", "All up to date") },
      waiting: (amount: string) => L(`আরও ${amount} মেলানো বাকি। মেলালে এখানে যোগ হবে।`, `${amount} more is waiting to be checked. It joins once you confirm it.`),
    },

    ahead: {
      assumptions: L(
        "ধরে নিয়েছি সব কিস্তি সময়মতো দেবেন আর রেট বদলাবে না। লাভ ট্যাক্স বাদে, excise duty ধরা নেই। বেতন, খরচ, গোল্ড বা শেয়ারের ভবিষ্যৎ দাম আমরা আন্দাজ করি না। এসব টাকা আজকের হিসাবে যোগ হয়নি।",
        "We assume you pay on time and rates stay the same. Profit is after tax, without excise duty. We do not guess salary, spending, or future gold and share prices. None of this is in today’s total.",
      ),
      bundle: (year: string, what: string) => L(`${year}-এ আরও ${what}`, `More in ${year}: ${what}`),
      byThen: L("এর মধ্যে হাতে আসার কথা", "Should reach you by then"), comes: L("হাতে আসবে", "Comes to you"),
      counts: {
        emi: (count: string, one: boolean) => L(`${count}টা EMI`, `${count} ${one ? "EMI" : "EMIs"}`),
        pay: (count: string, one: boolean) => L(`${count}টা কিস্তি`, `${count} ${one ? "instalment" : "instalments"}`),
        receive: (count: string, one: boolean) => L(`${count} বার লাভ`, `${count} ${one ? "profit" : "profits"}`),
      },
      date: L("সামনের তারিখ", "Date ahead"), dpsOwn: L("DPS-এ নিজের জমা", "Paid into your DPS"),
      eid: L("কোরবানির ঈদ, আনুমানিক", "Eid al-Adha, approx."),
      endsWord: L("শেষ", "done"),
      from: (name: string) => L(`${name} থেকে আসার কথা`, `Should come from ${name}`),
      how: L("কীভাবে হিসাব করলাম", "How we worked it out"),
      look: L("দেখি", "Look"),
      keepDay: L("এই দিনের নাম, যেমন মেয়ের ভর্তি", "Name this day, e.g. school admission"),
      loanLeft: (name: string) => name ? L(`${name}, বাকি`, `${name}, left`) : L("লোন বাকি", "Loan left"),
      loanOver: L("লোন শেষ। এরপর মাসে হাতে থেকে যাবে", "The loan is over. Each month you keep"),
      none: L("এর মধ্যে কোনো তারিখ নেই", "No dates before then"),
      payByThen: L("এর মধ্যে দিতে হবে", "You pay by then"),
      profit: (amount: string) => L(`লাভ ${amount}`, `profit ${amount}`),
      removeDay: L("এই নামটা মুছুন", "Remove this name"),
      road: (day: string, count: string, one: boolean) => L(`আজ থেকে ${day}: ${count}টা তারিখ`, `Today to ${day}: ${count} ${one ? "date" : "dates"}`),
      title: L("অন্য কোনো দিনে কী থাকবে?", "What about another day?"),
      undated: (amount: string) => L(`মাসে ${amount} এখানে ধরা নেই, কারণ তারিখ দেননি।`, `${amount} a month is not counted here, because it has no date.`),
      unanswered: (count: string) => L(`${count}টা পার হওয়া তারিখ এখনো জানাননি। সেগুলো এখানে ধরা নেই।`, `${count} passed dates have no answer yet. They are not counted here.`),
      yearEnd: (year: string) => L(`${year}-এর শেষ`, `End of ${year}`),
      yourOwn: (amount: string) => L(`নিজের ${amount}`, `your own ${amount}`), youPay: L("দেবেন", "You pay"),
    },

    journey: {
      finished: L("শেষ হওয়া কাগজ", "Finished papers"), less: L("কম পেয়েছেন", "Short by"),
      lakh: (count: string) => L(`${count} লাখ`, `${count} lakh`),
      mark: {
        extra: (amount: string) => L(`লোনে বাড়তি ${amount} দিলেন`, `${amount} extra into the loan`),
        finished: (amount: string) => L(`সম্পন্ন, লাভ ${amount}`, `complete, profit ${amount}`), first: L("প্রথম কিস্তি", "first instalment"),
        half: L("অর্ধেক পথ", "half way"), halfLoan: L("লোনের অর্ধেক EMI শেষ", "half the loan EMIs paid"),
        hidden: L("পরের মাইলফলক", "the next mark"), lakh: (amount: string) => L(`নিজের জমা ${amount}`, `${amount} of your own`),
        opened: (type: HoldingType) => type === "sanchayapatra" ? L("কিনলেন", "bought") : L("শুরু", "started"),
        renewed: L("আবার রাখলেন", "renewed"),
      },
      paymentsLeft: (count: string, one: boolean) => L(`আর ${count}টা কিস্তি`, `${count} more ${one ? "instalment" : "instalments"}`),
      profit: L("লাভ", "Profit"),
      before: (count: string) => L(`আগের ${count}টা`, `${count} from before`), stamps: (count: string) => L(`${count}টা স্ট্যাম্প`, many(count, "stamp")),
      years: L("বছরের খাতা", "Your years"),
    },

    adding: {
      all: L("হ্যাঁ, সবগুলো", "Yes, all of them"),
      bhori: L("ভরি", "Bhori"), ana: L("আনা", "Ana"),
      ask: {
        amount: {
          cash: L("হাতে ও ব্যাংকে মিলিয়ে কত আছে?", "In hand and in the bank, how much?"), dps: L("মাসে কত করে রাখেন?", "How much each month?"),
          fdr: L("কত টাকার FDR?", "How much is the FDR for?"), gold: L("কত ভরি গোল্ড আছে?", "How many bhori of gold?"), loan: L("এখন কত টাকা শোধ বাকি?", "How much is left to repay?"),
          other: L("কত টাকা?", "How much is it?"), property: L("এখন বেচলে কত পাবেন? আন্দাজ হলেও চলবে", "What would it sell for now? A guess is fine"),
          sanchayapatra: L("কত টাকার সঞ্চয়পত্র?", "How much is it for?"), stock: L("সব শেয়ারের এখনকার দাম কত?", "What are all your shares worth now?"),
        } satisfies Record<HoldingType, string>,
        nowHolds: L("এখন FDR-এ মোট কত আছে?", "How much is in the FDR now?"), renewed: (day: string) => L(`${day} মেয়াদ শেষ হয়েছে। এখনো চলছে?`, `It ended on ${day}. Is it still running?`),
        certificate: L("কোন ধরনের?", "Which type?"), pickCertificate: L("কোন ধরনের, সেটা বেছে নিন।", "Choose which type it is."),
        name: L("টাকাটা কোথায়?", "Where is this money?"),
        paid: (count: string) => L(`এ পর্যন্ত ${count}টা কিস্তি। সবগুলো দিয়েছেন?`, `${count} instalments so far. All paid?`),
        portfolio: L("আপনার Portfolio লিংক করবেন?", "Link your Portfolio?"), 
        taken: (count: string) => L(`এ পর্যন্ত ${count} বার লাভ। সব তুলেছেন?`, `${count} profits so far. All taken?`),
      },
      certificateHints: {
        "family-savings": L("নারী ও ৬৫+, লাভ প্রতি মাসে", "Women and 65+, profit every month"), "five-year-bangladesh": L("সবাই, লাভ মেয়াদ শেষে", "Anyone, profit at the end"),
        "pensioner-savings": L("Retired সরকারি চাকরিজীবী", "Retired government staff"), "three-month-profit": L("সবাই কিনতে পারেন, লাভ ৩ মাস পরপর", "Anyone, profit every 3 months"),
      } satisfies Record<CertificateType, string>,
      goldNote: L("আজকের BAJUS দামে হিসাব হবে। বেচতে গেলে সাধারণত একটু কম পাওয়া যায়।", "Valued at today’s BAJUS price. Selling usually brings a little less."),
      linkYes: L("হ্যাঁ, লিংক করুন", "Yes, link it"), linkNote: L("শেয়ার আর Portfolio-র ক্যাশ একবারই গোনা হবে।", "Shares and Portfolio cash are counted once."),
      linkNo: L("না, নিজে লিখব", "No, I will type it"),
      missedSome: L("কয়েকটা বাদ গেছে", "I missed some"), missedTap: L("যেগুলো বাদ গেছে, সেগুলোতে ট্যাপ করুন।", "Tap the ones you missed."),
      others: [L("Provident fund", "Provident fund"), L("কাউকে ধার দেওয়া", "Money I lent"), L("ডলার", "Dollars"), L("সমিতির জমা", "Samity savings")],
      rateNote: L("এই তারিখের সরকারি রেট আমাদের কাছে নেই। তাই আন্দাজ না করে জিজ্ঞেস করছি।", "We do not have the official rate for this date, so we ask instead of guessing."),
      renewedNo: L("না, টাকা তুলেছি বা তুলব", "No, I took it out or will"),
      renewedNote: (day: string) => L(`এখনকার মেয়াদ ${day} থেকে ধরছি। আগের লাভ আন্দাজ করছি না।`, `The current term counts from ${day}. We do not guess earlier profit.`),
      renewedYes: L("হ্যাঁ, নিজে থেকেই renew হচ্ছে", "Yes, it renews by itself"),
      times: (count: string) => L(`${count}টা`, count),
      totalLow: (own: string) => L(`নিজের জমাই ${own}। এর চেয়ে বেশি হবে।`, `Your own money alone is ${own}. It should be more than that.`),
      totalNote: L("ব্যাংক সাধারণত ট্যাক্সের আগের অঙ্ক লেখে। আমরা লাভ থেকে ট্যাক্স বাদ দিয়ে দেখাব।", "Banks usually print the amount before tax. We take the tax off the profit."),
      rows: {
        amount: L("টাকা", "Amount"), monthly: L("মাসে", "Monthly"),
        opened: L("খোলা", "Opened"), purity: L("ক্যারেট", "Purity"), rate: L("রেট", "Rate"),
        term: L("মেয়াদ", "Term"),
      },
      dateParts: [L("দিন", "Day"), L("মাস", "Month"), L("বছর", "Year")] as const, typeAmount: L("টাকার অঙ্ক", "Amount"),
      typeName: L("অথবা নাম লিখুন", "or type a name"), unsure: L("নিশ্চিত না, পরে মেলাব", "Not sure, I’ll check later"),
    },

    /** The one form for adding and changing. */
    form: {
      atMost: (most: string) => L(`সর্বোচ্চ ${most}`, `${most} at most`), checkFigure: L("অঙ্কটা দেখুন", "Check this figure"), dayNotHere: L("এই তারিখটা এখানে হবে না", "That date does not fit here"), noSuchDay: L("এমন তারিখ নেই", "There is no such date"),
      about: L("আনুমানিক", "a guess"), either: L("তারিখ বা কিস্তির সংখ্যা, একটা দিলেই হবে", "The date or the count, either one is enough"),
      end: {
        goldToday: L("আজকের দাম", "Today’s value"), lastEmi: L("শেষ EMI", "Last EMI"), now: L("এখন", "Now"), ownBack: (day: string) => L(`আসল ফেরত ${day}`, `your money back ${day}`),
        profit: (amount: string) => L(`লাভ ${amount}, ট্যাক্স বাদে`, `Profit ${amount}, after tax`), renewed: L("বেড়ে হবে", "Grows to"), yours: L("হাতে আসবে", "You receive"),
      },
      hideNumber: L("ঢাকি", "Hide"), showNumber: L("দেখি", "Show"),
      hint: {
        emi: L("EMI দিলে সামনের তারিখগুলো দেখাব।", "Add the EMI to see the dates ahead."),
        months: L("মেয়াদ দিলে শেষ দিনটা জানা যাবে।", "Add the term to see the last day."),
        needed: (type: HoldingType) => type === "sanchayapatra" ? L("ধরন আর টাকার অঙ্ক দিলেই রাখা যাবে।", "The type and the amount are enough to save.")
          : type === "gold" ? L("ওজনটা দিলেই রাখা যাবে।", "The weight is enough to save.") : L("টাকার অঙ্কটা দিলেই রাখা যাবে।", "The amount is enough to save."),
        number: L("নম্বরটা রাখলে পরে খুঁজতে হবে না।", "Keep the number here and you won’t have to look for it later."),
        rate: L("রেট বা শেষের অঙ্ক, একটা দিলেই লাভ জানা যাবে।", "Add the rate or the final amount to see the profit."),
        start: L("তারিখ দিলে সামনের দিনগুলো দেখাব।", "Add the date to see what is ahead."),
      },
      ifKnown: L("জানা থাকলে", "If you know"),
      labels: {
        ana: L("সাথে কত আনা?", "Plus how many ana?"), atEnd: L("মেয়াদ শেষে", "At maturity"), back: L("কবে ফেরত পাবেন?", "When does it come back?"),
        bhori: L("কত ভরি?", "How many bhori?"), borrowed: L("শুরুতে কত ছিল?", "How much at the start?"),
        bought: L("কেনার তারিখ", "Bought on"), boughtWhen: L("কবে কেনা?", "Bought when?"), costAll: L("সব মিলিয়ে কত টাকায় কেনা?", "What did they cost in all?"),
        emi: L("মাসে EMI", "Monthly EMI"), emisLeft: L("EMI বাকি", "EMIs left"), first: L("প্রথম কিস্তি", "First instalment"),
        loanFor: L("কীসের লোন?", "What is it for?"),
        nextEmi: L("পরের EMI", "Next EMI"), note: L("নোট", "Note"), opened: L("খোলার তারিখ", "Opened on"), owner: L("কার নামে?", "In whose name?"), ownName: L("নিজের দেওয়া নাম", "Your own name for it"),
        paid: L("এ পর্যন্ত কিস্তি", "Paid so far"), paidFor: L("কত টাকায় কেনা?", "What did it cost?"), payout: L("লাভ কখন পান?", "Profit paid"), rate: L("রেট", "Rate"),
        size: L("মাপ", "Size"), tax: L("লাভে ট্যাক্স", "Tax on profit"), term: L("মেয়াদ", "Term"), thing: L("কী জিনিস?", "What is it?"),
        total: L("শেষের অঙ্ক", "Final amount"), weight: L("ওজন", "Weight"), which: L("কোনটা?", "Which one?"),
      },
      /** Short names, for the slip and an opened paper. */
      facts: { back: L("ফেরত", "Comes back"), borrowed: L("শুরুতে ছিল", "Borrowed"), bought: L("কেনার তারিখ", "Bought on"), cost: L("কেনা দাম", "Cost"), holder: L("যেখানে আছে", "Kept with") },
      number: {
        dps: L("একাউন্ট নম্বর", "Account number"), fdr: L("একাউন্ট নম্বর", "Account number"), loan: L("লোন নম্বর", "Loan number"),
        property: L("দলিল নম্বর", "Deed number"), sanchayapatra: L("রেজিস্ট্রেশন নম্বর", "Registration number"), stock: L("BO নম্বর", "BO number"),
      } as Partial<Record<HoldingType, string>>,
      place: {
        dps: [L("কোন ব্যাংকে?", "Which bank?"), L("নাম লিখুন", "Type a name")], fdr: [L("কোন ব্যাংকে?", "Which bank?"), L("নাম লিখুন", "Type a name")],
        loan: [L("কার কাছ থেকে?", "Who lent it?"), L("ব্যাংক বা মানুষ", "Bank or person")], other: [L("কার কাছে আছে?", "Who holds it?"), L("মানুষ, অফিস, সমিতি", "Person, office, samity")],
        sanchayapatra: [L("কোথা থেকে কেনা?", "Bought from"), L("ব্যাংক বা পোস্ট অফিস", "Bank or post office")], stock: [L("কোন ব্রোকার?", "Which broker?"), L("নাম লিখুন", "Type a name")],
      } as Partial<Record<HoldingType, [string, string]>>,
      addNumber: L("ব্যাংক ও একাউন্ট নম্বর রাখুন", "Add the bank and account number"),
      lastFour: L("শেষ ৪ সংখ্যাও চলবে", "Last 4 is enough"), months: L("মাস", "months"), more: L("আরও", "More"), official: L("সরকারি রেট", "official"),
      paper: L("কাগজে যা লেখা আছে", "What the paper says"), recognise: L("পরে চেনার জন্য", "To recognise it later"),
      renews: [["", L("নিশ্চিত না", "Not sure")], ["yes", L("নিজে renew হবে", "Renews by itself")], ["no", L("টাকা তুলব", "I will take it out")]] as Array<["" | "yes" | "no", string]>,
      such: {
        count: L("কয়টা", "How many"), dps: L("যেমন মেয়ের পড়ার DPS", "Such as school fund"), fdr: L("যেমন বাড়ির টাকা", "Such as house fund"),
        gold: L("যেমন চুড়ি, বার", "Such as bangles, a bar"), loan: L("বাড়ি, গাড়ি, পার্সোনাল", "Home, car, personal"),
        months: L("১২", "12"), note: L("নমিনি, শাখা, যা মনে রাখতে চান", "Nominee, branch, anything to remember"), official: L("নিজে বসবে", "Fills in itself"), owner: L("যেমন আম্মার নামে", "Such as my mother"),
        property: L("যেমন মিরপুরের ফ্ল্যাট", "Such as the Mirpur flat"), rate: L("যেমন ৯", "Such as 9"), size: L("যেমন ৫ কাঠা", "Such as 5 katha"),
        stock: L("যেমন নিজের শেয়ার", "Such as my shares"), years: L("৫", "5"),
      },
      beforeTax: L("ট্যাক্সের আগে", "before tax"), workedOut: L("হিসাব করা", "worked out"), years: L("বছর", "years"),
    },

    added: {
      fresh: [L("নতুন যাত্রা শুরু", "A fresh start"), L("প্রথম স্ট্যাম্পটা শিগগিরই।", "The first stamp is coming soon.")] as const,
      have: (amount: string) => L(`আপনার আছে ${amount}।`, `You now have ${amount}.`),
      laterRest: L("বাকি তথ্য যখন খুশি দিন।", "Add the rest whenever you like."),
      loanFree: L("যখন যা দেন, বাকিটা বদলে নিন।", "Update what is left whenever you pay."),
      matured: L("এটার মেয়াদ শেষ হয়ে গেছে", "This one has already matured"),
      startLater: L("শুরুর তারিখ দিলে বাকিটা নিজে থেকেই আসবে।", "Add the start date and the rest follows."),
      unchecked: (count: string) => L(`${count}টা কিস্তি মেলানো বাকি। না মেলানো পর্যন্ত হিসাবে ধরছি না।`, `${count} instalments still to check. They count once you confirm them.`),
    },

    paper: {
      allPaid: L("সব দিয়েছি", "All paid"), allStamped: L("সব স্ট্যাম্প পড়ল", "All stamped"), allTaken: L("সব তুলেছি", "All taken"),
      cashAsk: L("এখন হাতে আর ব্যাংকে মোট কত আছে? মাসে একবার ঠিক করলেই চলে।", "How much do you have now, in hand and in the bank? Once a month is enough."),
      cashNote: L("কিস্তি বা লাভ জানালে এই অঙ্ক নিজে থেকে কমে-বাড়ে। বেতন আর খরচ লিখতে হবে না।", "It moves by itself when you confirm a payment or profit. You never list salary or spending."),
      cashWait: (count: string) => L(`${count}টা তারিখ এখনো জানাননি। আগে সেগুলো জানালে হিসাব মিলবে ভালো।`, `${count} dates have no answer yet. Answer those first and this will match better.`),
      change: L("নাম ও তথ্য বদলান", "Change name or details"), closeEarly: L("আগেই ভেঙেছি", "Closed it early"),
      cutsLoan: L("লোন কমবে", "cuts the loan"),
      earlyLess: L("আগে ভাঙলে সাধারণত লাভ কম আসে।", "Closing early usually pays less profit."),
      earlyAsk: L("কত ফেরত পেলেন?", "How much came back?"),
      expected: L("শেষে আসার কথা", "Expected at the end"), extraAsk: L("বাড়তি কিছু শোধ করেছেন?", "Paid something extra?"),
      extraDone: L("লোন কমে গেল", "The loan went down"), finished: L("মেয়াদ শেষ", "Finished"),
      goldPrice: (price: string, day: string) => L(`প্রতি ভরি ${price}, ${day}-এর BAJUS দাম। বেচলে সাধারণত এর কম পাবেন।`, `${price} a bhori, the BAJUS price of ${day}. Selling usually brings less.`),
      interest: L("সুদ", "interest"), key: { ahead: L("সামনে", "Ahead"), due: L("জানাননি", "To confirm"), before: L("যোগ করার আগের", "Before you added it"), no: L("বাদ", "Missed"), ok: L("দেওয়া", "Paid") },
      lastDay: L("শেষ দিন", "Last day"), moneyBack: L("আসল ফেরত", "Money back"),
      nextEmi: (amount: string) => L(`পরের EMI ${amount}`, `Of the next EMI, ${amount}`), ownIn: L("নিজের জমা", "Your own money in"),
      ownMoney: L("নিজের টাকা", "your own money"), profitTaken: L("লাভ তুলেছেন", "Profit taken"), profitTaxed: (tax: string) => tax ? L(`লাভ, ${tax}% ট্যাক্স বাদে`, `profit after ${tax}% tax`) : L("লাভ, ট্যাক্স বাদে", "profit after tax"),
      stamp: { ask: L("দিয়েছেন?", "paid?"), askGot: L("পেয়েছেন?", "got it?"), before: L("আগের", "before"), no: L("বাদ", "missed"), noGot: L("পাইনি", "no"), paid: L("জমা", "paid"), taken: L("পেয়েছি", "taken") },
      stillOwe: L("এখনও বাকি", "still to pay"), tornOff: (paid: string, left: string) => L(`${paid}টা ছিঁড়েছেন, ${left}টা বাকি`, `${paid} torn off, ${left} left`),
      uncheckedPaid: (count: string) => L(`আগের ${count}টা কিস্তি এখনো মেলানো হয়নি।`, `${count} earlier instalments are not checked yet.`),
      uncheckedTaken: (count: string) => L(`আগের ${count} বারের লাভ মেলানো হয়নি।`, `${count} earlier profits are not checked yet.`),
    },

    edit: {
      answersStay: L("যেগুলোর উত্তর দিয়েছেন, সেগুলো যেমন আছে তেমনই থাকবে।", "Dates you already answered stay as they are."),
      deleteAsk: L("কাগজটা আর এর সব উত্তর মুছে যাবে।", "The paper and all its answers will go."),
      deleted: L("মুছে গেছে", "Deleted"), deletePaper: L("এই কাগজ মুছে ফেলুন", "Delete this paper"),
      fromNow: L("টাকার অঙ্ক এখন থেকে বদলেছে, আগেরগুলো ঠিকই ছিল", "The amount changed from now on, earlier ones were right"),
      payouts: [[0, L("মেয়াদ শেষে", "At the end")], [1, L("প্রতি মাসে", "Every month")], [3, L("৩ মাস পরপর", "Every 3 months")], [12, L("বছরে একবার", "Once a year")]] as Array<[0 | 1 | 3 | 12, string]>,
      taxes: [[10, L("১০%, TIN আছে", "10%, with TIN")], [15, L("১৫%, TIN নেই", "15%, no TIN")]] as Array<[number, string]>,
      title: L("নাম ও তথ্য", "Name and details"),
    },

    event: {
      askAgain: L("ঠিক আছে, ৭ দিন পর আবার মনে করাব", "OK, we will ask again in 7 days"),
      bankDiffers: L("ব্যাংকের হিসাবে একটু কমবেশি হতে পারে। Excise duty ধরা হয়নি।", "The bank’s figure can differ a little. Excise duty is not included."),
      cashDown: (amount: string) => L(`হাতের টাকা ${amount} কমবে।`, `Your cash goes down by ${amount}.`), cashUp: (amount: string) => L(`হাতের টাকা ${amount} বাড়বে।`, `Your cash goes up by ${amount}.`),
      cashSame: (day: string) => L(`হাতের টাকা ${day} মিলিয়েছেন, তাই তাতে আর বদলাবে না।`, `You checked your cash on ${day}, so it stays as it is.`),
      gotIt: L("পেয়েছি", "I received it"), gotLater: L("পেয়ে গেছি", "I have it now"), markedMissed: L("বাদ হিসেবে রাখা হলো", "Marked as missed"),
      missed: L("এটা বাদ গেছে", "I missed this one"), notPaid: L("আসলে দেওয়া হয়নি", "It was not paid"), notReceived: L("আসলে পাইনি", "I did not receive it"),
      notYet: L("এখনো পাইনি", "Not yet"), paidAlready: L("এর মধ্যেই দিয়ে দিয়েছি", "I already paid this"), paidIt: L("দিয়েছি", "I paid it"),
      paidLater: L("পরে দিয়ে দিয়েছি", "I paid it later"), received: L("পেয়েছেন", "Received"), receivedNo: L("পাননি", "Not received"),
      saveChange: L("বদল রাখুন", "Save change"), stamped: L("স্ট্যাম্প পড়ল", "Stamped"),
    },

    mature: {
      ago: (time: string, amount: string) => L(`${time} শুরু, নিজের টাকা ${amount}`, `Started ${time} with ${amount} of your own`),
      all: L("পুরোটা", "All of it"), byBank: L("ব্যাংক নিজে থেকেই renew করেছে", "The bank renewed it by itself"), byMe: L("টাকা পেয়েছি, বা নিজে আবার রেখেছি", "I got the money, or put it back myself"),
      compare: { ask: L("আবার কোথায় রাখবেন ভাবছেন?", "Thinking about where to keep it next?"), fdr: L("FDR-এ কত হবে", "What an FDR gives"), sanchayapatra: L("সঞ্চয়পত্রে কত হবে", "What Sanchayapatra gives") },
      complete: L("স্ট্যাম্প দিয়ে শেষ করি", "Stamp it complete"),
      earned: (time: string, amount: string) => L(`${time} ধৈর্যের লাভ ${amount}`, `${amount} earned over ${time}`), finished: L("কাগজটা শেষ হলো", "This paper is finished"),
      howMuch: L("মোট কত পেলেন?", "How much came?"), into: { fdr: L("নতুন FDR-এ", "into a new FDR"), sanchayapatra: L("নতুন সঞ্চয়পত্রে", "into a new certificate") },
      keepAsk: L("কতটা আবার রেখে দিলেন?", "How much did you put back in?"), keepValue: L("আবার রাখলেন", "Put back in"),
      less: (amount: string) => L(`নিজের টাকার চেয়ে ${amount} কম।`, `That is ${amount} less than you put in.`), none: L("কিছুই না", "None"),
      newMonths: L("কত মাস", "Months"), newRate: L("নতুন রেট %", "New rate %"), notYet: L("টাকা এখনো পাইনি, পরে জানাব", "It has not come yet, I’ll tell you later"),
      newTerm: (day: string, time: string) => L(`নতুন মেয়াদ ${day} থেকে, ${time}।`, `The new term is from ${day}, for ${time}.`),
      onlyOwn: (amount: string) => L(`শুধু আসল ${amount}`, `Own money ${amount}`), outside: (amount: string) => L(`বাকি ${amount} হাতে এসেছে ধরছি।`, `We take it that ${amount} came to hand.`),
      what: (day: string) => L(`${day} মেয়াদ শেষ হলো। তারপর?`, `It ended on ${day}. What happened then?`), withProfit: (amount: string) => L(`লাভসহ ${amount}`, `With profit ${amount}`),
      ownOnly: L("শুধু আসল", "Own money"), profitIn: (amount: string) => L(`এর মধ্যে লাভ ${amount}।`, `${amount} of it is profit.`), stays: L("পুরোনো কাগজটা “শেষ হওয়া কাগজ”-এ থাকল।", "The old paper stays under finished papers."),
      toHand: L("হাতে আসবে", "comes to hand"),
      use: {
        ask: (amount: string) => L(`হাতে এলো ${amount}। কিছু করেছেন এটা দিয়ে?`, `${amount} came to hand. Did you use any of it?`), fdr: L("নতুন FDR", "New FDR"),
        loan: L("লোনে দিয়েছি", "Paid the loan"), loanDone: L("লোনে দিলেন", "Paid to the loan"), loanSave: L("লোনে দিলাম", "Paid to loan"),
        rest: L("বাকিটা হাতেই আছে", "The rest is still with me"), sanchayapatra: L("সঞ্চয়পত্র কিনেছি", "Bought Sanchayapatra"), spent: L("খরচ হয়েছে", "Spent it"),
        spentDone: L("খরচ", "Spent"), spentSave: L("খরচ করলাম", "Spent"),
      },
    },

    year: {
      before: {
        big: L("যোগ করার আগের", "from before you added them"), part: (amount: string) => L(`এর মধ্যে ${amount} যোগ করার আগের।`, `${amount} of it is from before you added it.`),
        payouts: (count: string) => L(`আগের ${count} বার লাভ`, many(count, "earlier profit")), saved: (count: string) => L(`আগের ${count} বার জমা`, `saved ${many(count, "time")} before`),
      },
      brought: L("আপনার টাকা যা এনে দিল", "What your money brought you"), finished: (type: HoldingType) => L(`${types[type]} শেষ হলো`, `${types[type]} finished`),
      lastYear: (year: string, amount: string) => L(`${year}-এ ছিল ${amount}`, `${amount} in ${year}`), next: L("পাতা উল্টান", "Turn the page"),
      noAmounts: L("এই পাতায় টাকার কোনো অঙ্ক নেই। নিশ্চিন্তে কাউকে দেখাতে পারেন।", "No amounts on this page, so you can show it to anyone."),
      onlyReceived: L("সবটাই হাতে পাওয়া লাভ, ট্যাক্স বাদে।", "Only profit you actually received, after tax."),
      own: L("DPS-এ নিজের", "Your own, into the DPS"), payouts: (count: string) => L(`নিয়মিত লাভ, ${count} বার`, `Regular profit, ${many(count, "time")}`),
      previous: L("আগের পাতা", "Previous"), saved: (count: string) => L(`${count} বার মনে করে জমা`, `${many(count, "time")} you put money away`),
      slips: (count: string) => L(`লোনের ${count}টা স্লিপ ছিঁড়লেন`, `${many(count, "loan slip")} torn off`), stamp: L("স্ট্যাম্প", "stamp"), stamps: L("স্ট্যাম্প", "stamps"),
      tags: {
        emi: (count: string) => L(`${count}টা EMI`, `${count} EMIs`), finished: (count: string) => L(`${count}টা কাগজ সম্পন্ন`, `${count} completed`),
        payouts: (count: string) => L(`${count} বার লাভ`, many(count, "profit")), saved: (count: string) => L(`${count} বার জমা`, `saved ${many(count, "time")}`),
      },
      yours: L("আপনার বছর", "Your year"),
    },

    account: {
      calendar: L("ফোনের calendar-এ তারিখগুলো নিন", "Put the dates in my phone calendar"),
      deleteAll: L("My Money-র সব মুছে ফেলুন", "Delete everything in My Money"),
      deleteSure: L("সব কাগজ, উত্তর আর বছরের খাতা মুছে যাবে। আর ফেরানো যাবে না।", "Every paper, answer and yearbook goes. This cannot be undone."),
      deleteYes: L("হ্যাঁ, সব মুছুন", "Yes, delete everything"), download: L("আমার তথ্য নামিয়ে নিন", "Download my data"),
      emails: L("ইমেইলে মনে করিয়ে দিন", "Remind me by email"), emailsHint: L("মাসের শুরুতে তারিখগুলো, আর ম্যাচিওরিটির ৭ দিন আগে।", "Your dates at the start of a month, and 7 days before a maturity."),
      emailsStopped: L("My Money-র ইমেইল বন্ধ হয়েছে।", "My Money emails are off."), emailsStopFailed: L("লিংকটা কাজ করেনি। Login করে My Money থেকে ইমেইল বন্ধ করতে পারবেন।", "That link did not work. Log in and turn emails off from My Money."),
      login: L("Login করুন", "Log in"), register: L("নতুন account", "Create an account"),
      loginText: (count: string) => L(`আপনার ${count}টা কাগজ যেমন আছে তেমনই যাবে। আগে আপনাকে দেখিয়ে নেব।`, count === "1" ? "Your paper moves as it is. You will see it first." : `Your ${count} papers move as they are. You will see them first.`),
      loginPoints: [L("ফোন বদলালেও থাকবে", "Safe when you change phones"), L("যখন খুশি নামিয়ে নিন বা মুছে ফেলুন", "Download or delete it any time")],
      loginTitle: L("Account-এ রাখুন", "Save to an account"), privacy: L("আপনার তথ্য শুধু আপনিই দেখেন।", "Only you can see your data."),
    },

    moving: {
      again: L("DPS-এর মাসিক কিস্তি তখন রাখা হয়নি। এটা নতুন করে যোগ করুন।", "The monthly amount of a DPS was not saved then. Please add it again."),
      move: (count: string) => L(`${count}টা আনুন`, `Bring in ${count}`),
      drop: L("এই ব্রাউজার থেকে মুছুন", "Delete from this browser"), dropSure: (count: string) => L(`এই ব্রাউজারের ${count}টা কাগজ মুছে যাবে। আর ফেরানো যাবে না।`, `This deletes ${count} from this browser. It cannot be undone.`),
      moved: L("চলে এসেছে", "Moved in"), notNeeded: L("লাগবে না", "I don’t need these"),
      old: L("আগের Money Snapshot-এর হিসাব আনবেন?", "Bring in your old Money Snapshot?"),
      oldText: L("যেগুলো ঠিক আছে, রেখে দিন। তারিখ ছিল না, তাই পরে যোগ করতে পারবেন।", "Keep the ones that are right. Dates were not saved then, so you can add them later."),
      browser: L("এই ব্রাউজারের কাগজগুলো account-এ আনবেন?", "Bring this browser’s papers into your account?"),
      similar: L("এমন একটা আগে থেকেই আছে", "You already have one like this"),
      show: L("দেখি", "Show me"),
    },
  };
}

const LANGUAGES = { bn: build("bn"), en: build("en") } satisfies Record<AppLocale, ReturnType<typeof build>>;
const many = (count: string, one: string) => `${count} ${one}${count === "1" ? "" : "s"}`;

export type MoneyLanguage = ReturnType<typeof build>;
export const getMoneyLanguage = (locale: AppLocale): MoneyLanguage => LANGUAGES[locale];
