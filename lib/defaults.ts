import type { FragmentItem, PublicQAItem, SiteSettings } from "./types";

export const DEFAULT_SETTINGS: SiteSettings = {
  name: "Wincy",
  bio: "別讓我飛，將我溫柔豢養",
  location: "北京 · 冬 · 我的日记本",
  xUrl: "https://x.com/wincy66",
  xHandle: "X / @wincy66",
  nowLines: [
    "北京很冷，最近退化到只在寝室待着。",
    "打羽毛球、重读历史、折腾一点匿名小工具。",
    "三十五岁想回江西，在书院学国画和毛笔字。",
  ],
};

export const DEFAULT_FRAGMENTS: FragmentItem[] = [
  {
    id: "default-1",
    dateLabel: "2026.12.08",
    content: "比较是偷走幸福的小偷。",
    source: "manual",
    status: "published",
    tag: null,
    sourceUrl: null,
    publishedAt: "2026-12-08T12:00:00+08:00",
  },
  {
    id: "default-2",
    dateLabel: "2026.12.07",
    content: "打球就是开心呀 ^ ^",
    source: "manual",
    status: "published",
    tag: null,
    sourceUrl: null,
    publishedAt: "2026-12-07T18:00:00+08:00",
  },
  {
    id: "default-3",
    dateLabel: "2026.12.06",
    content:
      "回寝室的路上一直在循环播放这首。几年前初雪那天，大家在课间打雪仗，把雪人堆好带到教室。虽然高中只有两年，但是真的很幸福。",
    source: "manual",
    status: "published",
    tag: null,
    sourceUrl: null,
    publishedAt: "2026-12-06T22:00:00+08:00",
  },
  {
    id: "default-4",
    dateLabel: "2026.11",
    content:
      "solo trip 真的很爽啊，我很喜欢一个人在一个陌生的城市租辆电瓶车到处骑。",
    source: "manual",
    status: "published",
    tag: null,
    sourceUrl: null,
    publishedAt: "2026-11-15T12:00:00+08:00",
  },
];

export const DEFAULT_QA: PublicQAItem[] = [
  {
    id: "qa-1",
    dateLabel: "2026.12.08",
    question: "为什么想做一个极简文字风格的个人主页？",
    answer:
      "推特的时间线刷得太快了，想留一页安静的白纸，放几句此刻的话，也留一个不用署名的信箱。",
  },
  {
    id: "qa-2",
    dateLabel: "2026.12.07",
    question: "最近在忙什么？",
    answer:
      "备考、打羽毛球、偶尔重读一点历史，顺便琢磨怎么把匿名空间做得轻盈一点。",
  },
];
