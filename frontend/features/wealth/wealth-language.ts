import type { AppLocale } from "@/lib/locale/app-locale";
import { DEFAULT_LOCALE } from "@/lib/locale/app-locale";

import type {
  WealthComparisonSlug,
  WealthInsightCard,
  WealthIntentHref,
  WealthScenarioId,
  WealthSeasonalContext,
} from "@/features/wealth/types/wealth-types";

type WealthLandingInsightId =
  | "snapshot-empty"
  | "monthly-savings"
  | "debt-ratio"
  | "goal-progress";

type WealthLandingLanguage = {
  nav: {
    ariaLabel: string;
    overview: string;
    globalMarkets: string;
    taxPlanner: string;
    snapshot: string;
    timeTravel: string;
    compare: string;
    calculators: string;
    localeSwitcherAria: string;
  };
  hero: {
    eyebrow: string;
    title: string;
    description: string;
    cta: string;
    timeline: {
      today: string;
      oneYear: string;
      fiveYears: string;
      tenYears: string;
    };
    intentLabels: Record<WealthIntentHref, string>;
  };
  seasonal: {
    eyebrow: string;
    bySeason: Record<
      string,
      {
        title: string;
        description: string;
        ctaLabel: string;
      }
    >;
  };
  scenarios: {
    eyebrow: string;
    title: string;
    description: string;
    items: Record<
      WealthScenarioId,
      {
        eyebrow: string;
        title: string;
        description: string;
        cue: string;
      }
    >;
  };
  comparison: {
    eyebrow: string;
    title: string;
    cardCta: string;
    items: Record<
      WealthComparisonSlug,
      {
        title: string;
        description: string;
        cue: string;
      }
    >;
  };
  snapshot: {
    guestEyebrow: string;
    guestTitle: string;
    guestDescription: string;
    localScenarioSingular: string;
    localScenarioPlural: string;
    addAssets: string;
    signInToSync: string;
    eyebrow: string;
    title: string;
    description: string;
    netWorth: string;
    monthlySavings: string;
    passiveIncome: string;
    savedScenarios: string;
    netWorthHint: string;
    updateAssets: string;
    clarity: string;
    clarityTitle: string;
    clarityDescription: string;
    growthHint: string;
    guideSteps: string[];
  };
  insights: {
    cardEyebrow: string;
    eyebrow: string;
    title: string;
    principlesEyebrow: string;
    principlesTitle: string;
    cards: Record<
      WealthLandingInsightId,
      {
        title: string;
        body: string;
      }
    >;
    actionLabels: Record<string, string>;
    education: string[];
  };
  states: {
    loading: string;
    empty: string;
    error: string;
  };
};

const wealthLanguage = {
  en: {
    nav: {
      ariaLabel: "Wealth workspace",
      globalMarkets: "Global Markets",
      overview: "Overview",
      taxPlanner: "Tax Planner",
      snapshot: "Snapshot",
      timeTravel: "Time Travel",
      compare: "DPS vs FDR",
      calculators: "Calculators",
      localeSwitcherAria: "Wealth Workspace language",
    },
    hero: {
      eyebrow: "My Money",
      title: "Understand your money decisions before you make them.",
      description:
        "Understand today's choice. See tomorrow's impact.\nNo forms. No accounting. Just clarity.",
      cta: "Explore a decision",
      timeline: {
        today: "Today",
        oneYear: "1 year",
        fiveYears: "5 years",
        tenYears: "10 years",
      },
      intentLabels: {
        "/wealth/tools/tax-planner": "Tax Planner",
        "/wealth/tools/dps": "DPS — save monthly",
        "/wealth/tools/fdr": "FDR — lock money",
        "/wealth/tools/sanchayapatra": "Sanchayapatra",
        "/tools/invest": "Invest",
        "/wealth/tools/emi": "Loan / EMI",
        "/wealth/tools/zakat": "Zakat",
        "/wealth/tools/retirement": "Retirement goal",
      },
    },
    seasonal: {
      eyebrow: "Today's Money Lens",
      bySeason: {
        income_tax_season: {
          title: "Income tax season — get your estimate in order",
          description:
            "See how salary, investments, and rebates may shape your return before deadline pressure kicks in.",
          ctaLabel: "Open Tax Planner",
        },
        // Future seasonal lens — enable when `season_key` is `ramadan` in wealth_guide_service.py
        ramadan: {
          title: "A calm moment for Zakat and giving",
          description:
            "Use this season to understand eligible wealth, obligations, and what matters most to you.",
          ctaLabel: "Calculate Zakat",
        },
      },
    },
    scenarios: {
      eyebrow: "Start with your question",
      title: "What are you trying to understand?",
      description:
        "Choose the money story that feels closest to today's decision.",
      items: {
        "global-markets": {
          eyebrow: "Follow market prices",
          title: "Global Markets",
          description: "Gold, dollars and Bitcoin, all in one place.",
          cue: "markets",
        },
        "tax-planning": {
          eyebrow: "I want to plan taxes",
          title: "Reduce my tax",
          description:
            "See how income and investments can change your tax.",
          cue: "planning",
        },
        "extra-savings": {
          eyebrow: "I have extra savings",
          title: "Lock money in FDR",
          description:
            "See your potential returns and how long your money stays locked.",
          cue: "steady",
        },
        "passive-income": {
          eyebrow: "I want passive income",
          title: "Plan Sanchaypatra income",
          description:
            "See your regular income and what you could get at maturity.",
          cue: "income",
        },
        "retire-earlier": {
          eyebrow: "I want to retire earlier",
          title: "Grow a monthly habit",
          description:
            "See how a little saved each month can grow over time.",
          cue: "habit",
        },
        loan: {
          eyebrow: "I have a loan to plan",
          title: "Understand loan pressure",
          description:
            "See monthly EMI, total interest, and what prepaying could change.",
          cue: "loan",
        },
        zakat: {
          eyebrow: "I need to calculate Zakat",
          title: "Prepare my Zakat",
          description:
            "Work out which assets count and estimate your Zakat.",
          cue: "care",
        },
        compare: {
          eyebrow: "I want to compare my options",
          title: "Compare my options",
          description:
            "Compare returns and choices side by side.",
          cue: "choice",
        },
        inflation: {
          eyebrow: "Prices may keep rising",
          title: "Protect purchasing power",
          description:
            "See the headline number beside what it may feel like later.",
          cue: "real",
        },
      },
    },
    comparison: {
      eyebrow: "Compare choices",
      title: "Which path feels more interesting?",
      cardCta: "Open the story",
      items: {
        "dps-vs-fdr": {
          title: "Two paths. Different futures.",
          description:
            "One path rewards consistency. One path rewards certainty. Visit your future and see where each decision leads.",
          cue: "Recommended first",
        },
        "fdr-vs-stocks": {
          title: "Steady deposit or market growth?",
          description:
            "Compare predictability with the patience needed for investing.",
          cue: "Growth path",
        },
        "save-vs-spend": {
          title: "Enjoy today or keep future options?",
          description:
            "See the quiet opportunity cost behind a spending choice.",
          cue: "Life choice",
        },
        "loan-prepayment-vs-investing": {
          title: "Clear debt or invest instead?",
          description:
            "Compare the comfort of certainty with possible upside.",
          cue: "Debt decision",
        },
        "inflation-impact": {
          title: "Headline money or real value?",
          description:
            "See how inflation quietly changes what money feels like.",
          cue: "Reality check",
        },
      },
    },
    snapshot: {
      guestEyebrow: "My Financial Picture",
      guestTitle: "Build your Money Snapshot over time",
      guestDescription:
        "Start small—save a scenario, asset, or goal when it matters.",
      localScenarioSingular:
        "You already have {count} saved scenario locally.",
      localScenarioPlural:
        "You already have {count} saved scenarios locally.",
      addAssets: "Add assets & liabilities",
      signInToSync: "Sign in to sync later",
      eyebrow: "Money Snapshot",
      title: "Your financial picture",
      description: "A simple view of what you’ve saved so far.",
      netWorth: "Net worth",
      monthlySavings: "Monthly savings",
      passiveIncome: "Passive income",
      savedScenarios: "Saved scenarios",
      netWorthHint: "Assets minus liabilities you have saved",
      updateAssets: "Add or update assets & liabilities",
      clarity: "Clarity",
      clarityTitle: "Based on useful context, not wealth size",
      clarityDescription:
        "Clarity grows as you save context—monthly savings, assets, liabilities, goals, and scenarios.",
      growthHint: "Your picture grows one useful detail at a time.",
      guideSteps: ["Save what matters", "See the full picture", "Choose your next step"],
    },
    insights: {
      cardEyebrow: "Insight",
      eyebrow: "Gentle observations",
      title: "What your picture suggests so far",
      principlesEyebrow: "A few ideas worth keeping in mind",
      principlesTitle: "Small choices can create more room tomorrow",
      cards: {
        "snapshot-empty": {
          title: "Your picture can grow over time",
          body:
            "Use any calculator and save what matters. Your Money Snapshot will build itself gradually.",
        },
        "monthly-savings": {
          title: "Savings rhythm is visible",
          body:
            "You are currently tracking about {amount}/month in savings capacity.",
        },
        "debt-ratio": {
          title: "Debt is part of the picture",
          body:
            "Liabilities are about {ratio}% of total assets in this snapshot.",
        },
        "goal-progress": {
          title: "Goal in motion: {goal}",
          body:
            "You are about {progress}% toward this goal in the current snapshot.",
        },
      },
      actionLabels: {
        "Explore scenarios": "Explore scenarios",
      },
      education: [
        "Inflation can make a fixed return feel smaller than it looks.",
        "Liquidity often matters before headline return.",
        "Comparing paths is usually more useful than one isolated number.",
        "Your Money Snapshot can grow gradually—no big setup required.",
      ],
    },
    states: {
      loading: "Your Wealth Workspace is getting ready…",
      empty:
        "No saved picture yet. Start with one question and add context when it feels useful.",
      error:
        "Wealth data is unavailable right now. You can still explore the calculators below.",
    },
  },

    bn: {
    nav: {
      ariaLabel: "Wealth Workspace",
      globalMarkets: "বিশ্ববাজার",
      overview: "এক নজরে",
      taxPlanner: "কর পরিকল্পনা",
      snapshot: "সম্পদের হিসাব",
      timeTravel: "সময় ভ্রমণ",
      compare: "ডিপিএস ও এফডিআর",
      calculators: "হিসাব করুন",
      localeSwitcherAria: "Wealth Workspace-এর ভাষা",
    },

    hero: {
      eyebrow: "My Money",
      title: "সিদ্ধান্ত নেওয়ার আগে ভবিষ্যৎটা দেখে নিন",
      description:
        "আজকের সিদ্ধান্তে আগামীকাল কী বদলাবে—দেখুন।\nকোনো form নয়, জটিল হিসাবও নয়।",
      cta: "একটা সিদ্ধান্ত দেখুন",
      timeline: {
        today: "আজ",
        oneYear: "1 বছর",
        fiveYears: "5 বছর",
        tenYears: "10 বছর",
      },
      intentLabels: {
        "/wealth/tools/tax-planner": "Tax Planner",
        "/wealth/tools/dps": "DPS — মাসে মাসে savings",
        "/wealth/tools/fdr": "FDR — নির্দিষ্ট সময়ের জন্য টাকা রাখুন",
        "/wealth/tools/sanchayapatra": "Sanchayapatra",
        "/tools/invest": "Invest",
        "/wealth/tools/emi": "Loan / EMI",
        "/wealth/tools/zakat": "Zakat",
        "/wealth/tools/retirement": "Retirement Goal",
      },
    },

    seasonal: {
      eyebrow: "আজকের Money Lens",
      bySeason: {
        income_tax_season: {
          title: "এই কর বছরে tax-এর ছবিটা আগে বুঝে নিন",
          description:
            "বেতন, investment আর rebate মিলে আপনার return কীভাবে বদলাতে পারে—deadline আসার আগেই দেখে নিন।",
          ctaLabel: "Tax estimate দেখুন",
        },
        // Future seasonal lens — enable when `season_key` is `ramadan` in wealth_guide_service.py
        ramadan: {
          title: "Zakat-এর হিসাবটা শান্তভাবে গুছিয়ে নিন",
          description:
            "কোন সম্পদ Zakat-এর মধ্যে আসবে, কত হতে পারে, আর কীভাবে প্রস্তুতি নেবেন—সহজভাবে দেখে নিন।",
          ctaLabel: "Zakat হিসাব করুন",
        },
      },
    },

    scenarios: {
      eyebrow: "প্রশ্ন থেকেই শুরু করুন",
      title: "কোন বিষয়টা বুঝতে চান?",
      description:
        "আজকের সিদ্ধান্তের সঙ্গে যে প্রশ্নটা সবচেয়ে মেলে, সেখান থেকেই শুরু করুন।",
      items: {
        "global-markets": {
          eyebrow: "বাজারদর দেখুন",
          title: "বিশ্ববাজার",
          description: "স্বর্ণ, ডলার, বিটকয়েন—সব মিলিয়ে এক নজরে দেখুন।",
          cue: "বাজার",
        },
        "tax-planning": {
          eyebrow: "Tax নিয়ে আগে থেকে গুছাতে চাই",
          title: "Tax কীভাবে কমানো যায়?",
          description:
            "Income আর investment বদলালে tax কত হতে পারে, দেখে নিন।",
          cue: "পরিকল্পনা",
        },

        "extra-savings": {
          eyebrow: "হাতে কিছু extra savings আছে",
          title: "FDR-এ টাকা রাখুন",
          description:
            "কত return পেতে পারেন আর টাকা কতদিন আটকে থাকবে, দেখুন।",
          cue: "স্থিরতা",
        },

        "passive-income": {
          eyebrow: "নিয়মিত income চাই",
          title: "Sanchayapatra income প্ল্যান করুন",
          description:
            "নিয়মিত কত income আর মেয়াদ শেষে কত পাবেন, দেখুন।",
          cue: "আয়",
        },

        "retire-earlier": {
          eyebrow: "Future আগে থেকেই গুছাতে চাই",
          title: "নিয়মিত savings habit গড়ুন",
          description:
            "প্রতি মাসের ছোট savings সময়ের সঙ্গে কত বাড়ে, দেখুন।",
          cue: "অভ্যাস",
        },

        loan: {
          eyebrow: "Loan-এর চাপ বুঝতে চাই",
          title: "EMI আর total interest পরিষ্কার করুন",
          description:
            "মাসে কত যাবে, মোট কত দিতে হবে, আর আগে শোধ করলে কী বদলাবে—সব এক জায়গায় দেখুন।",
          cue: "ঋণ",
        },

        zakat: {
          eyebrow: "Zakat হিসাব করতে চাই",
          title: "নিজের Zakat প্রস্তুত করুন",
          description:
            "কোন সম্পদ ধরবেন আর Zakat কত হতে পারে, হিসাব করুন।",
          cue: "যত্ন",
        },

        compare: {
          eyebrow: "দুইটা option পাশাপাশি দেখতে চাই",
          title: "দুইটা option তুলনা করুন",
          description:
            "দুইটি পথ পাশাপাশি রেখে return আর সুবিধা তুলনা করুন।",
          cue: "পছন্দ",
        },

        inflation: {
          eyebrow: "দাম তো বাড়তেই থাকে",
          title: "ভবিষ্যতে টাকার আসল মূল্য কত থাকবে?",
          description:
            "আজকের বড় number কয়েক বছর পর বাস্তবে কতটা কাজে আসবে, সেটা দেখে নিন।",
          cue: "বাস্তব হিসাব",
        },
      },
    },

    comparison: {
      eyebrow: "Compare choices",
      title: "দুই পথের ভবিষ্যৎ পাশাপাশি দেখুন",
      cardCta: "গল্পটা খুলুন →",
      items: {
        "dps-vs-fdr": {
          title: "DPS না FDR—কোনটা আপনার জন্য?",
          description:
            "একটায় মাসে মাসে saving-এর অভ্যাস, আরেকটায় শুরুতেই টাকা রেখে নির্দিষ্ট return-এর পথ। দুটো কোথায় নিয়ে যায়, দেখে নিন।",
          cue: "শুরু করার মতো",
        },

        "fdr-vs-stocks": {
          title: "FDR-এর স্থিরতা, নাকি Stocks-এর growth?",
          description:
            "একদিকে স্থির return, অন্যদিকে ওঠানামার সঙ্গে বেশি growth-এর সম্ভাবনা। কোনটা আপনার পরিকল্পনার সঙ্গে মেলে?",
          cue: "Growth-এর পথ",
        },

        "save-vs-spend": {
          title: "আজ খরচ করবেন, নাকি future option রাখবেন?",
          description:
            "আজকের আনন্দ আর আগামী দিনের সুযোগ—দুটোর trade-off সহজভাবে দেখুন।",
          cue: "জীবনের পছন্দ",
        },

        "loan-prepayment-vs-investing": {
          title: "Loan আগে কমাবেন, নাকি invest করবেন?",
          description:
            "এক পথে ঋণের চাপ কমে, অন্য পথে growth-এর সুযোগ থাকে। আপনার জন্য কোনটা বেশি স্বস্তির, দেখুন।",
          cue: "ঋণের সিদ্ধান্ত",
        },

        "inflation-impact": {
          title: "টাকার অঙ্ক বাড়ছে, কিন্তু value?",
          description:
            "Inflation কীভাবে ধীরে ধীরে টাকার buying power কমায়, সেটা বাস্তব সংখ্যায় দেখুন।",
          cue: "বাস্তবতা দেখুন",
        },
      },
    },

    snapshot: {
      guestEyebrow: "My Financial Picture",
      guestTitle: "ধীরে ধীরে নিজের Money Snapshot বানান",
      guestDescription:
        "ছোট করে শুরু করুন—scenario, asset বা goal দরকারমতো save করুন।",
      localScenarioSingular:
        "এই device-এ {count}টি scenario save করা আছে।",
      localScenarioPlural:
        "এই device-এ {count}টি scenario save করা আছে।",
      addAssets: "Assets & liabilities যোগ করুন",
      signInToSync: "Sync করতে Sign in করুন",
      eyebrow: "Money Snapshot",
      title: "আপনার টাকার পুরো ছবি",
      description: "এখন পর্যন্ত save করা তথ্যের সহজ ছবি।",
      netWorth: "Net Worth",
      monthlySavings: "Monthly Savings",
      passiveIncome: "Passive Income",
      savedScenarios: "Saved Scenarios",
      netWorthHint: "মোট assets থেকে liabilities বাদ দিলে",
      updateAssets: "Assets & liabilities update করুন",
      clarity: "Clarity",
      clarityTitle: "টাকার size নয়, context-টাই আসল",
      clarityDescription:
        "Savings, assets, liabilities, goals আর scenarios যোগ করলে আপনার financial picture আরও পরিষ্কার হবে।",
      growthHint: "একবারে একটি দরকারি তথ্য যোগ করুন—picture ধীরে পরিষ্কার হবে।",
      guideSteps: ["দরকারি তথ্য save করুন", "পুরো picture দেখুন", "পরের সিদ্ধান্ত নিন"],
    },

    insights: {
      cardEyebrow: "Insight",
      eyebrow: "আপনার টাকার গল্প",
      title: "এখন পর্যন্ত কী বোঝা যাচ্ছে",
      principlesEyebrow: "মনে রাখার মতো কয়েকটি কথা",
      principlesTitle: "ছোট সিদ্ধান্তই আগামীকালকে একটু বেশি স্বচ্ছন্দ করে",
      cards: {
        "snapshot-empty": {
          title: "শুরুটা ছোট হতে পারে",
          body:
            "যেকোনো calculator দিয়ে শুরু করুন। দরকারি তথ্য save করতে থাকলে Money Snapshot নিজে থেকেই গড়ে উঠবে।",
        },

        "monthly-savings": {
          title: "আপনার savings habit দেখা যাচ্ছে",
          body:
            "বর্তমান হিসাব বলছে, মাসে প্রায় {amount} save করার capacity আছে।",
        },

        "debt-ratio": {
          title: "Debt-ও picture-এর অংশ",
          body:
            "এই snapshot-এ total assets-এর প্রায় {ratio}% liabilities হিসেবে ধরা আছে।",
        },

        "goal-progress": {
          title: "Goal এগোচ্ছে: {goal}",
          body:
            "বর্তমান snapshot অনুযায়ী goal-এর প্রায় {progress}% পথ এগিয়েছেন।",
        },
      },

      actionLabels: {
        "Explore scenarios": "Scenario দিয়ে শুরু করুন",
      },

      education: [
        "Fixed return দেখতে ভালো লাগলেও Inflation-এর পর আসল লাভ কম হতে পারে।",
        "শুধু return নয়—প্রয়োজনে কত দ্রুত টাকা পাওয়া যাবে, সেটাও দেখুন।",
        "একটা number-এর বদলে দুই-তিনটা পথ পাশাপাশি দেখলে সিদ্ধান্ত পরিষ্কার হয়।",
        "Money Snapshot একদিনে পূর্ণ করতে হবে না। প্রয়োজনমতো ধীরে ধীরে তথ্য যোগ করুন।",
      ],
    },

    states: {
      loading: "আপনার Wealth Workspace তৈরি হচ্ছে…",
      empty:
        "এখনো কোনো financial picture নেই। একটা প্রশ্ন দিয়ে শুরু করুন, পরে দরকারমতো তথ্য যোগ করবেন।",
      error:
        "এখন Wealth data আনা যাচ্ছে না। তবু নিচের calculators দেখে নিতে পারেন।",
    },
  },
} as const satisfies Record<AppLocale, WealthLandingLanguage>;

export function getWealthLandingLanguage(
  locale: AppLocale = DEFAULT_LOCALE,
): WealthLandingLanguage {
  return wealthLanguage[locale] ?? wealthLanguage[DEFAULT_LOCALE];
}

export function getWealthSeasonalCopy(
  context: WealthSeasonalContext,
  locale: AppLocale,
) {
  const copy =
    getWealthLandingLanguage(locale).seasonal.bySeason[
      context.season_key
    ];

  return copy
    ? {
        ...context,
        title: copy.title,
        description: copy.description,
        cta_label: copy.ctaLabel,
      }
    : context;
}

export function getWealthSavedScenarioNote(
  count: number,
  locale: AppLocale,
) {
  const snapshot = getWealthLandingLanguage(locale).snapshot;
  const template =
    count === 1
      ? snapshot.localScenarioSingular
      : snapshot.localScenarioPlural;

  return template.replace("{count}", String(count));
}

export function getWealthInsightCopy(
  insight: WealthInsightCard,
  locale: AppLocale,
): WealthInsightCard {
  const language = getWealthLandingLanguage(locale);

  const actionLabel = insight.action_label
    ? language.insights.actionLabels[insight.action_label] ??
      insight.action_label
    : insight.action_label;

  if (locale === "en") {
    return actionLabel === insight.action_label
      ? insight
      : {
          ...insight,
          action_label: actionLabel,
        };
  }

  const card =
    language.insights.cards[
      insight.id as WealthLandingInsightId
    ];

  if (!card) {
    return actionLabel === insight.action_label
      ? insight
      : {
          ...insight,
          action_label: actionLabel,
        };
  }

  const values = getInsightTemplateValues(insight);
  const title = replaceInsightTemplate(card.title, values);
  const body = replaceInsightTemplate(card.body, values);

  return {
    ...insight,
    title: title ?? insight.title,
    body: body ?? insight.body,
    action_label: actionLabel,
  };
}

function getInsightTemplateValues(
  insight: WealthInsightCard,
) {
  const monthlySavings =
    insight.body.match(
      /about\s+([\d,.]+)\/month/i,
    )?.[1];

  const debtRatio =
    insight.body.match(
      /about\s+([\d.]+)%\s+of total assets/i,
    )?.[1];

  const progress =
    insight.body.match(
      /about\s+([\d.]+)%\s+toward/i,
    )?.[1];

  const goal =
    insight.title.match(
      /^Goal in motion:\s*(.+)$/i,
    )?.[1];

  return {
    amount: monthlySavings,
    ratio: debtRatio,
    progress,
    goal,
  };
}

function replaceInsightTemplate(
  template: string,
  values: Record<string, string | undefined>,
) {
  const replaced = template.replace(
    /\{(amount|ratio|progress|goal)\}/g,
    (_, key: string) => values[key] ?? `{${key}}`,
  );

  return replaced.includes("{") ? null : replaced;
}

export type { WealthLandingLanguage };
