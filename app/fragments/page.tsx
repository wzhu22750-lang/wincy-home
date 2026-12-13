import { FragmentsView } from "@/components/FragmentsView";
import { getFragments, getSiteSettings } from "@/lib/data";
import { formatDateLabel } from "@/lib/supabase";

export const revalidate = 3600;

export default async function FragmentsPage() {
  const [fragments, settings] = await Promise.all([
    getFragments(),
    getSiteSettings(),
  ]);
  const today = formatDateLabel(new Date().toISOString()).replaceAll(".", "-");

  return <FragmentsView fragments={fragments} today={today} settings={settings} />;
}
