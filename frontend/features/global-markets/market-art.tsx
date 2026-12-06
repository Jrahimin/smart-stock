import Image from "next/image";

export function MarketArt({ name, icon = false }: { name: string; icon?: boolean }) {
  return (
    <Image
      className={icon ? "gm-icon" : "gm-feature-art"}
      src={`/wealth/global-markets/${name}.svg`}
      alt=""
      width={icon ? 28 : 126}
      height={icon ? 28 : 77}
      unoptimized
    />
  );
}
