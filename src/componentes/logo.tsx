import Image from "next/image";

/** The wordmark. The size comes from `.marca img`; its black body blends into the dark top bar, so one file serves both. */
export function Logo() {
  return <Image src="/logo.svg" alt="Uno a uno" width={485} height={111} loading="eager" />;
}
