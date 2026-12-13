import { notFound } from "next/navigation";
import { diaryId } from "@/lib/diary-server";
import { DiaryView } from "../DiaryView";

export const dynamic = "force-dynamic";
export const metadata = { title: "日记 · Wincy" };

export default async function DiaryDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!diaryId.test(id)) notFound();
  return <DiaryView id={id} />;
}
