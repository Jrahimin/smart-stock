export function focusWorkspaceSearch(scrollOptions: ScrollIntoViewOptions = {
  behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
  block: "nearest",
}) {
  const input = document.querySelector<HTMLInputElement>(".explorer-command-search input");
  if (!input) return false;

  input.focus({ preventScroll: true });
  input.scrollIntoView(scrollOptions);
  return true;
}
