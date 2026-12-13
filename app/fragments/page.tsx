import { FragmentsView } from "@/components/FragmentsView";
import { getFragments, getSiteSettings } from "@/lib/data";

export const revalidate = 3600;

export default async function FragmentsPage() {
  const [fragments, settings] = await Promise.all([
    getFragments(),
    getSiteSettings(),
  ]);

  return <FragmentsView fragments={fragments} settings={settings} />;
}
