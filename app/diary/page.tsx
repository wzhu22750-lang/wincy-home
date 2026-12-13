import { DiaryView } from "./DiaryView";

export const revalidate = 3600;
export const metadata = { title: "日记本 · Wincy" };

export default function DiaryPage() {
  return <DiaryView />;
}
