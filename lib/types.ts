export interface SiteSettings {
  name: string;
  bio: string;
  location: string;
  xUrl: string;
  xHandle: string;
  nowLines: string[];
}

export interface FragmentItem {
  id: string;
  dateLabel: string;
  content: string;
  source: "manual" | "x_highlight";
  sourceUrl: string | null;
  publishedAt: string;
}

export interface PublicQAItem {
  id: string;
  dateLabel: string;
  question: string;
  answer: string;
}

export interface InboxMessage {
  id: string;
  content: string;
  source: "home" | "ask";
  answer: string | null;
  is_public: boolean;
  answered_at: string | null;
  created_at: string;
}
