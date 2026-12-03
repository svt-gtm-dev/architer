import { redirect } from "next/navigation";

export default function LegacySdrQueuePage() {
  redirect("/leads?vista=sdr");
}
