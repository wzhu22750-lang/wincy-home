export interface RawPostInput {
  dateLabel: string;
  content: string;
  sourceUrl?: string | null;
}

export interface CuratedResult {
  digest: {
    dateLabel: string;
    content: string;
    tag: string;
  } | null;
  picks: Array<{
    dateLabel: string;
    content: string;
    tag: string;
    sourceUrl?: string | null;
  }>;
  nowSuggestion: string[] | null;
}

export function isAiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY);
}

const SYSTEM_PROMPT = `你是 Wincy 个人极简黑白日记本的文字编辑。你的任务是从他最近的一组推文或碎碎念里，做“克制、低存在感、无 AI 腔”的整理。

严格遵守以下原则：
1. 隐私保护（最高优先级）：自动过滤或模糊处理任何可能暴露现实身份的细节（具体学校名称、真实人名、宿舍/院系具体信息、微信/小红书/抖音等墙内账号线索）。不要保留纯无上下文的“配图吐槽”或与他人对线的回复。
2. 语气克制、零 AI 腔：保留 Wincy 本人真实、内省、平淡中带点自嘲的口吻。禁止鸡汤、禁止感叹号堆砌、禁止“总而言之 / 这周收获满满 / 让我们期待”这类 AI 模板话术。
3. 输出严格 JSON（不要 markdown 代码块包裹，直接输出 JSON 对象），结构如下：
{
  "digest": {
    "dateLabel": "如 2026.12 · 近期切片",
    "content": "80-150字的一小段日记切片，用平淡自然的句子串联近期状态，保留原话味道",
    "tag": "周记"
  },
  "picks": [
    {
      "dateLabel": "YYYY.MM.DD",
      "content": "挑出 1-3 条最值得留存的原话（尽量一字不改，仅去除无意义的链接或隐私词）",
      "tag": "日常 或 思考 或 怀旧 或 运动",
      "sourceUrl": "原链接，没有则 null"
    }
  ],
  "nowSuggestion": [
    "根据最近动态草拟 3 行极简的首页「此刻 / Now」短句，每行 14-24 字，贴合 Wincy 风格"
  ]
}
如果输入内容太少，picks 可以为空数组，nowSuggestion 可以为 null。`;

function extractJsonObject(text: string): CuratedResult {
  const cleaned = text
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) {
    throw new Error("AI 返回格式不是有效 JSON");
  }
  const parsed = JSON.parse(cleaned.slice(start, end + 1)) as Partial<CuratedResult>;
  return {
    digest: parsed.digest && parsed.digest.content ? parsed.digest : null,
    picks: Array.isArray(parsed.picks)
      ? parsed.picks.filter((p) => p && typeof p.content === "string" && p.content.trim())
      : [],
    nowSuggestion:
      Array.isArray(parsed.nowSuggestion) && parsed.nowSuggestion.length > 0
        ? parsed.nowSuggestion.map((s) => String(s).trim()).filter(Boolean).slice(0, 4)
        : null,
  };
}

async function callGemini(userPrompt: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY!;
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API 失败 (${res.status}): ${errText.slice(0, 180)}`);
  }

  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text || "";
  if (!text) throw new Error("Gemini 返回内容为空");
  return text;
}

async function callOpenAICompatible(userPrompt: string): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY!;
  const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`AI API 失败 (${res.status}): ${errText.slice(0, 180)}`);
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = json.choices?.[0]?.message?.content || "";
  if (!text) throw new Error("AI 返回内容为空");
  return text;
}

export async function curatePostsWithAI(posts: RawPostInput[]): Promise<CuratedResult> {
  const formatted = posts
    .slice(0, 30)
    .map(
      (p, i) =>
        `[${i + 1}] (${p.dateLabel}${p.sourceUrl ? ` | ${p.sourceUrl}` : ""})\n${p.content}`
    )
    .join("\n\n");

  const userPrompt = `以下是最近的更新内容，请按要求整理并输出 JSON：\n\n${formatted}`;

  const rawOutput = process.env.GEMINI_API_KEY
    ? await callGemini(userPrompt)
    : await callOpenAICompatible(userPrompt);

  return extractJsonObject(rawOutput);
}
