import type { CompletionRequest, LLMProvider } from './llm.js';

/** Shared fake of LLMProvider for tests: returns the scripted text and records every request. */
export class MockLLMProvider implements LLMProvider {
  readonly calls: CompletionRequest[] = [];
  private readonly options: { completionText?: string };

  constructor(options: { completionText?: string } = {}) {
    this.options = options;
  }

  async complete(request: CompletionRequest): Promise<{ text: string }> {
    this.calls.push(request);
    return { text: this.options.completionText ?? '' };
  }
}
