// Free-tier Gemini streaming (replaces the paid Anthropic API).
// Tries each model in order until one starts streaming.

const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.5-flash'];

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

interface StreamOptions {
  system: string;
  messages: ChatTurn[];
  maxTokens: number;
  onText: (text: string) => void;
  signal?: AbortSignal;
}

export async function streamText({ system, messages, maxTokens, onText, signal }: StreamOptions): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('AI analysis is not configured (missing GEMINI_API_KEY).');

  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: system }] },
    contents: messages.map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    // Thinking tokens count toward the output cap, so leave headroom.
    generationConfig: { maxOutputTokens: maxTokens + 1024, thinkingConfig: { thinkingLevel: 'LOW' } },
  });

  let lastErr: Error = new Error('AI analysis unavailable.');
  for (const model of MODELS) {
    let full = '';
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
          body,
          signal: signal ?? AbortSignal.timeout(30_000),
        },
      );
      if (!res.ok || !res.body) {
        lastErr = new Error(`AI analysis unavailable (${res.status}).`);
        continue;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line.startsWith('data:')) continue;
          try {
            const json = JSON.parse(line.slice(5));
            const parts = json?.candidates?.[0]?.content?.parts ?? [];
            for (const p of parts) {
              if (typeof p.text === 'string' && p.text && !p.thought) {
                full += p.text;
                onText(p.text);
              }
            }
          } catch {
            // ignore partial or non-JSON lines
          }
        }
      }
      if (full) return full;
      lastErr = new Error('AI analysis returned nothing.');
    } catch (err) {
      if (full) return full; // already streamed part of an answer: keep it
      if (signal?.aborted) throw err;
      lastErr = err as Error;
    }
  }
  throw lastErr;
}
