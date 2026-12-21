import type { ReactNode } from "react";

import { DeliveryShell } from "@/components/delivery-shell";

export const metadata = {
  title: "Rider workspace",
};

export default function DeliveryLayout({ children }: { children: ReactNode }) {
  return <DeliveryShell>{children}</DeliveryShell>;
}
