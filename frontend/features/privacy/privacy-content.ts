import type { AppLocale } from "@/lib/locale/app-locale";

export const PRIVACY_EMAIL = "privacy@stockwealthbd.com";

/** Keep this true to what the site does. Change it when data, cookies or outside services change. */
export const PRIVACY_CONTENT: Record<AppLocale, {
  title: string;
  updated: string;
  intro: string;
  contact: string;
  sections: Array<{ heading: string; points: string[] }>;
}> = {
  en: {
    title: "Privacy policy",
    updated: "Last updated: 28 December 2026",
    intro: "This page says what StockWealth BD (stockwealthbd.com) collects, why, and what you can do about it. You can use the calculators without an account.",
    contact: "To ask what we hold about you, correct it or have your account deleted, write to",
    sections: [
      { heading: "What you give us", points: [
        "An account: your name, email and password (stored only as a scrambled hash), or your name, email and picture from Google if you sign in with it.",
        "Profile details you choose to add, such as mobile number, gender and address.",
        "What you save while signed in: money records, goals, portfolio and watchlist.",
      ] },
      { heading: "What is kept on your own device", points: [
        "Language, theme, sign-in and unfinished drafts are kept in your browser. My Money entries stay on your device until you sign in and save them.",
        "Some calculators send the numbers you type to our server to work out the answer.",
      ] },
      { heading: "What is collected automatically", points: [
        "For signed-in accounts we keep the last IP address, browser type and time of use, to protect the account. Our servers and Cloudflare also keep ordinary access logs.",
        "Google Analytics measures how the site is used.",
        "The Meta (Facebook) Pixel, on public pages only, tells Meta that a page was visited or a calculator or share button was used, so we can measure our ads. We do not send Meta what you type or your results, and it does not run on account, My Money, portfolio or watchlist pages.",
        "Google and Meta use cookies and may connect a visit to your account with them. You can block cookies in your browser, and change ad settings in your Google and Facebook accounts.",
      ] },
      { heading: "How we use it", points: [
        "To run your account, show your saved information, send the emails you turned on and important account emails, and improve the site.",
        "We do not sell your personal information. We share it only with the services that run the site, or when the law requires it.",
      ] },
      { heading: "Please note", points: [
        "StockWealth BD gives estimates and information, not investment, tax or legal advice.",
        "If this page changes, the date above changes.",
      ] },
    ],
  },
  bn: {
    title: "Privacy policy",
    updated: "শেষ update: ২৮ ডিসেম্বর ২০২৬",
    intro: "StockWealth BD (stockwealthbd.com) কী তথ্য নেয়, কেন নেয় আর আপনি কী করতে পারেন, সেটা এখানে বলা আছে। Calculator ব্যবহার করতে account লাগে না।",
    contact: "আপনার কী তথ্য আছে জানতে, ঠিক করতে বা account মুছতে লিখুন",
    sections: [
      { heading: "আপনি যা দেন", points: [
        "Account: আপনার নাম, email আর password (শুধু hash করে রাখা হয়)। Google দিয়ে sign in করলে Google থেকে নাম, email আর ছবি।",
        "Profile-এ নিজে যা যোগ করেন, যেমন mobile number, gender আর ঠিকানা।",
        "Sign in করে যা save করেন: টাকার হিসাব, goal, portfolio আর watchlist।",
      ] },
      { heading: "আপনার নিজের device-এ যা থাকে", points: [
        "ভাষা, theme, sign-in আর অসম্পূর্ণ draft আপনার browser-এ থাকে। Sign in করে save না করা পর্যন্ত My Money-র তথ্য আপনার device-এই থাকে।",
        "কিছু calculator উত্তর বের করতে আপনার লেখা সংখ্যা আমাদের server-এ পাঠায়।",
      ] },
      { heading: "যা আপনা থেকে জমা হয়", points: [
        "Sign in করা account-এর নিরাপত্তার জন্য শেষ IP address, browser-এর ধরন আর সময় রাখা হয়। আমাদের server আর Cloudflare সাধারণ access log-ও রাখে।",
        "Site কীভাবে ব্যবহার হচ্ছে মাপতে Google Analytics।",
        "Meta (Facebook) Pixel শুধু public page-এ চলে। কোন page দেখা হলো বা calculator বা share button ব্যবহার হলো, সেটা Meta জানে, যাতে আমরা বিজ্ঞাপনের ফল মাপতে পারি। আপনি যা লেখেন বা যে ফল পান তা Meta-কে পাঠানো হয় না। Account, My Money, portfolio আর watchlist page-এ Pixel চলে না।",
        "Google আর Meta cookie ব্যবহার করে এবং আপনার তাদের account-এর সাথে visit মেলাতে পারে। Browser-এ cookie বন্ধ করা যায়, আর Google ও Facebook account থেকে ad setting বদলানো যায়।",
      ] },
      { heading: "কী কাজে লাগে", points: [
        "আপনার account চালানো, save করা তথ্য দেখানো, আপনি চালু করা আর জরুরি account email পাঠানো, আর site ভালো করা।",
        "আমরা আপনার ব্যক্তিগত তথ্য বিক্রি করি না। Site চালানোর service-গুলোর সাথে বা আইন চাইলে ছাড়া কাউকে দিই না।",
      ] },
      { heading: "মনে রাখবেন", points: [
        "StockWealth BD আনুমানিক হিসাব আর তথ্য দেয়; investment, ট্যাক্স বা আইনি পরামর্শ নয়।",
        "এই page বদলালে উপরের তারিখ বদলাবে।",
      ] },
    ],
  },
};
