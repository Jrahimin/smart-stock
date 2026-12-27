import { useState } from "react";

import { calendarFile, datesAhead } from "./money-ahead";
import { nameOf, useMoneyPage } from "./money-context";

const TAKEN_KEY = "my-money-calendar";

export function saveFile(name: string, type: string, text: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** The dates ahead as a file for the phone's calendar, and whether this browser already took one. */
export function useCalendarFile() {
  const { say, t, view } = useMoneyPage();
  const [taken, setTaken] = useState(() => window.localStorage.getItem(TAKEN_KEY) !== null);
  function save() {
    saveFile("my-money.ics", "text/calendar", calendarFile(datesAhead(view), ({ holding, item }) => `${t.itemName(nameOf(t, holding), holding.type, item)}${holding.start_approx ? ` (${t.guessed})` : ""}`));
    window.localStorage.setItem(TAKEN_KEY, view.today);
    setTaken(true);
    say(t.today.phone.saved);
  }
  return { save, taken };
}
