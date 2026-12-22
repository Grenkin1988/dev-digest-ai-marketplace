export interface CompletionRequest {
  model: string;
  temperature?: number;
  maxTokens?: number;
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[];
}

export interface LLMProvider {
  complete(request: CompletionRequest): Promise<{ text: string }>;
}
