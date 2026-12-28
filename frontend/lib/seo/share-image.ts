export type ShareImage =
  | "home" | "stocks" | "wealth" | "tax" | "sanchayapatra" | "dps" | "fdr" | "dps-vs-fdr"
  | "gold" | "zakat" | "loan" | "invest" | "retirement" | "cagr" | "my-money";

/** The picture Facebook, WhatsApp and X show for a shared link. Files are in public/share, 1200x630. */
export function shareImages(name: ShareImage, alt: string) {
  return [{ url: `/share/${name}.jpg`, width: 1200, height: 630, type: "image/jpeg", alt }];
}
