import { env, getModelPricing } from "../config/env.js";

export function estimateTokens(text = "") {
  return Math.ceil(String(text || "").length / 4);
}

function calculateCost(inputTokens, outputTokens, model) {
  const pricing = getModelPricing(model);
  const inputCost = (inputTokens / 1_000_000) * pricing.inputPerMillion;
  const outputCost = (outputTokens / 1_000_000) * pricing.outputPerMillion;
  const totalCost = inputCost + outputCost;
  return {
    amount: totalCost,
    formatted: `$${totalCost.toFixed(6)}`,
  };
}

export function createTokenTracker(model = env.llm.model) {
  const usage = {
    model,
    summary: { input: 0, output: 0, estimated: false },
    chunks: [],
    total: { input: 0, output: 0 },
  };

  function resolveCounts(apiUsage, fallbackInputText, fallbackOutputText) {
    if (
      apiUsage &&
      Number.isFinite(apiUsage.prompt_tokens) &&
      Number.isFinite(apiUsage.completion_tokens)
    ) {
      return {
        input: apiUsage.prompt_tokens,
        output: apiUsage.completion_tokens,
        estimated: false,
      };
    }
    return {
      input: estimateTokens(fallbackInputText),
      output: estimateTokens(
        typeof fallbackOutputText === "string"
          ? fallbackOutputText
          : JSON.stringify(fallbackOutputText)
      ),
      estimated: true,
    };
  }

  return {
    trackSummary({ apiUsage, promptText = "", outputText = "" }) {
      const counts = resolveCounts(apiUsage, promptText, outputText);
      const cost = calculateCost(counts.input, counts.output, model);
      usage.summary = { ...counts, cost: cost.formatted };
      usage.total.input += counts.input;
      usage.total.output += counts.output;
    },

    trackChunk({ index, filePath, apiUsage, promptText = "", outputText = "" }) {
      const counts = resolveCounts(apiUsage, promptText, outputText);
      const cost = calculateCost(counts.input, counts.output, model);
      usage.chunks.push({
        chunk: index + 1,
        filePath: filePath || null,
        ...counts,
        cost: cost.formatted,
      });
      usage.total.input += counts.input;
      usage.total.output += counts.output;
    },

    getReport() {
      const grand = usage.total.input + usage.total.output;
      const totalCost = calculateCost(usage.total.input, usage.total.output, model);
      const pricing = getModelPricing(model);
      return {
        model,
        pricing,
        summary: {
          ...usage.summary,
          cost:
            usage.summary.cost ||
            calculateCost(usage.summary.input, usage.summary.output, model).formatted,
        },
        chunks: usage.chunks,
        total: {
          input: usage.total.input,
          output: usage.total.output,
          grand,
          cost: totalCost.formatted,
        },
        estimated:
          usage.summary.estimated || usage.chunks.some((c) => c.estimated),
      };
    },
  };
}
