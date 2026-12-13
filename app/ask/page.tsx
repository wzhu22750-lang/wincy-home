import { AskView } from "@/components/AskView";
import { getPublicQA, getSiteSettings } from "@/lib/data";
import { formatDateLabel } from "@/lib/supabase";

export const revalidate = 3600;

export default async function AskPage() {
  const [qaList, settings] = await Promise.all([
    getPublicQA(),
    getSiteSettings(),
  ]);
  const today = formatDateLabel(new Date().toISOString()).replaceAll(".", "-");

  return <AskView qaList={qaList} today={today} settings={settings} />;
}
