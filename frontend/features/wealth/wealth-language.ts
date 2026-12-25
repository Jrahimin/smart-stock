import type { AppLocale } from "@/lib/locale/app-locale";
import { DEFAULT_LOCALE } from "@/lib/locale/app-locale";

import type {
  WealthInsightCard,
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
  insights: {
    cardEyebrow: string;
    cards: Record<
      WealthLandingInsightId,
      {
        title: string;
        body: string;
      }
    >;
    actionLabels: Record<string, string>;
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
    insights: {
      cardEyebrow: "Insight",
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
    },
  },

    bn: {
    nav: {
      ariaLabel: "Wealth Workspace",
      globalMarkets: "Global Markets",
      overview: "Overview",
      taxPlanner: "Tax Planner",
      snapshot: "Snapshot",
      timeTravel: "Time Travel",
      compare: "DPS vs FDR",
      calculators: "Calculators",
      localeSwitcherAria: "Wealth Workspace-এর ভাষা",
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

    insights: {
      cardEyebrow: "Insight",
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
