// Server-side only. Amazon Bedrock through the Amplify Gen 3 `bedrock` integration, set up as
// the aws-amplify skill's integration-aws.md describes: the integration injects BEDROCK_REGION
// (and BEDROCK_MODEL_ID when it pins a model with --arn); otherwise AI_MODEL_ID is set with
// `aws amplifygen3 var set`. The AI SDK's Bedrock provider calls the Converse API.
import { createAmazonBedrock } from "@ai-sdk/amazon-bedrock";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";

type Model = ReturnType<ReturnType<typeof createAmazonBedrock>>;
let cached: Model | undefined;

export function bedrockConfigured(): boolean {
  return Boolean(process.env.BEDROCK_REGION && (process.env.BEDROCK_MODEL_ID ?? process.env.AI_MODEL_ID));
}

/** The model, built on first use (never at import, so `next build` works without the variables). */
export function getModel(): Model | null {
  if (!bedrockConfigured()) return null;
  if (!cached) {
    const bedrock = createAmazonBedrock({ region: process.env.BEDROCK_REGION, credentialProvider: fromNodeProviderChain() });
    // e.g. apac.amazon.nova-lite-v1:0 (Nova Lite's inference profile id in APAC Regions; us.amazon... in US Regions)
    cached = bedrock((process.env.BEDROCK_MODEL_ID ?? process.env.AI_MODEL_ID)!);
  }
  return cached;
}
