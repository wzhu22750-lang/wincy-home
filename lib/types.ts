export interface SiteSettings {
  name: string;
  bio: string;
  location: string;
  xUrl: string;
  xHandle: string;
  nowLines: string[];
  nowSuggestion?: string[] | null;
}

export interface FragmentItem {
  id: string;
  dateLabel: string;
  content: string;
  source: "manual" | "x_highlight" | "ai_digest";
  status: "draft" | "published";
  tag: string | null;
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
  receipt_token?: string;
  diary_id?: string | null;
  diary_date?: string | null;
}

export interface VisitorReceiptItem {
  receiptToken: string;
  content: string;
  source: "home" | "ask";
  answer: string | null;
  isPublic: boolean;
  answeredAt: string | null;
  createdAt: string;
  dateLabel: string;
  answeredDateLabel: string | null;
}
