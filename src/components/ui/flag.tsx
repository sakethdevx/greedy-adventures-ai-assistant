import Image from "next/image";
import { flagUrl } from "@/lib/data";

/**
 * Country flag from the same CDN the real site uses (flag-icons). SVGs are served as is,
 * so they bypass the image optimizer.
 */
export function Flag({
  countryCode,
  shape = "1x1",
  size,
  className,
}: {
  countryCode: string;
  shape?: "1x1" | "4x3";
  size: number;
  className?: string;
}) {
  return (
    <Image
      className={className}
      src={flagUrl(countryCode, shape)}
      alt=""
      width={size}
      height={shape === "4x3" ? Math.round((size * 3) / 4) : size}
      unoptimized
    />
  );
}
