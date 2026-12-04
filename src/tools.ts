import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  getHfDatasetDetails,
  getHfModelDetails,
  InputError,
  listTrendingModelsByTask,
  REPO,
  searchHfDatasets,
  searchHfModels,
} from './core.js';
import type { FetchText } from './types.js';

export const VERSION = '1.0.1';

export const META = {
  alias: 'huggingface-models-hub',
  metaDescription:
    'Zero-key Hugging Face Hub MCP server for searching open-weight AI models and datasets, downloads, likes, licenses, and pipeline tasks.',
  intro:
    'Live Hugging Face Hub API access for searching AI models and datasets, checking license tags, downloads, likes, gated status, and trending tasks.',
};

export const TOOL_INFO = [
  {
    name: 'search_hf_models',
    blurb: 'Search Hugging Face Hub models by keyword, pipeline task, library, or author, sorted by downloads or likes.',
  },
  {
    name: 'get_hf_model_details',
    blurb: 'Retrieve full model metadata including license, downloads, likes, gated status, tags, and sample files.',
  },
  {
    name: 'search_hf_datasets',
    blurb: 'Search Hugging Face Hub datasets by keyword or author with downloads, likes, license tags, and descriptions.',
  },
  {
    name: 'get_hf_dataset_details',
    blurb: 'Retrieve detailed metadata for a Hugging Face dataset ID including license, downloads, likes, and tags.',
  },
  {
    name: 'list_trending_models_by_task',
    blurb: 'List top-downloaded or top-liked Hugging Face models for a specific AI pipeline task.',
  },
];

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

function ok(data: Record<string, unknown> & { summary: string }) {
  return {
    content: [{ type: 'text' as const, text: `${data.summary}\n\n${JSON.stringify(data, null, 2)}` }],
    structuredContent: data,
  };
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: `${e instanceof InputError ? 'Error' : 'Upstream Hugging Face Hub error'}: ${msg}` }],
  };
}

const wrap = <A>(fn: (a: A) => Promise<Record<string, unknown> & { summary: string }>) => async (a: A) => {
  try {
    return ok(await fn(a));
  } catch (e) {
    return fail(e);
  }
};

export function createServer(fetchText: FetchText): McpServer {
  const server = new McpServer({ name: REPO, version: VERSION });

  server.registerTool(
    'search_hf_models',
    {
      title: 'Search Hugging Face Hub models',
      description:
        'Search public Hugging Face Hub models by keyword, pipeline task (e.g. text-generation), library (transformers, gguf), or author, sorted by downloads, likes, or trendingScore.',
      inputSchema: {
        query: z.string().optional().describe('Search keyword (e.g. "qwen", "llama", "whisper").'),
        pipeline_tag: z.string().optional().describe('Pipeline task filter (e.g. "text-generation", "feature-extraction").'),
        library: z.string().optional().describe('Library filter (e.g. "transformers", "gguf", "diffusers").'),
        author: z.string().optional().describe('Organization or user author (e.g. "Qwen", "meta-llama", "mistralai").'),
        sort: z.enum(['downloads', 'likes', 'lastModified', 'trendingScore']).optional().describe('Sort order (default "downloads").'),
        limit: z.number().int().min(1).max(30).optional().describe('Max models to return (default 10, max 30).'),
      },
      annotations: { title: 'Search Hugging Face Hub models', ...RO },
    },
    wrap((a: any) => searchHfModels(fetchText, a))
  );

  server.registerTool(
    'get_hf_model_details',
    {
      title: 'Get Hugging Face model metadata',
      description:
        'Retrieve full metadata for a Hugging Face model repository including license tag, downloads, likes, gated status, pipeline task, and repository files.',
      inputSchema: {
        model_id: z.string().min(2).describe('Hugging Face model ID (e.g. "Qwen/Qwen2.5-7B-Instruct").'),
      },
      annotations: { title: 'Get Hugging Face model metadata', ...RO },
    },
    wrap((a: any) => getHfModelDetails(fetchText, a))
  );

  server.registerTool(
    'search_hf_datasets',
    {
      title: 'Search Hugging Face Hub datasets',
      description:
        'Search public Hugging Face Hub datasets by keyword or author, sorted by downloads, likes, or lastModified.',
      inputSchema: {
        query: z.string().optional().describe('Dataset search keyword (e.g. "gsm8k", "code", "medical").'),
        author: z.string().optional().describe('Dataset author or org (e.g. "openai", "HuggingFaceFW").'),
        sort: z.enum(['downloads', 'likes', 'lastModified']).optional().describe('Sort order (default "downloads").'),
        limit: z.number().int().min(1).max(30).optional().describe('Max datasets to return (default 10, max 30).'),
      },
      annotations: { title: 'Search Hugging Face Hub datasets', ...RO },
    },
    wrap((a: any) => searchHfDatasets(fetchText, a))
  );

  server.registerTool(
    'get_hf_dataset_details',
    {
      title: 'Get Hugging Face dataset metadata',
      description:
        'Retrieve detailed metadata for a Hugging Face dataset repository including license, downloads, likes, gated status, description, and tags.',
      inputSchema: {
        dataset_id: z.string().min(2).describe('Hugging Face dataset ID (e.g. "openai/gsm8k").'),
      },
      annotations: { title: 'Get Hugging Face dataset metadata', ...RO },
    },
    wrap((a: any) => getHfDatasetDetails(fetchText, a))
  );

  server.registerTool(
    'list_trending_models_by_task',
    {
      title: 'List top Hugging Face models by pipeline task',
      description:
        'List the highest-downloaded, most-liked, or trending Hugging Face models for a specific AI task such as text-generation, feature-extraction, automatic-speech-recognition, or text-to-image.',
      inputSchema: {
        pipeline_tag: z.string().min(3).describe('Pipeline task slug (e.g. "text-generation", "feature-extraction").'),
        sort: z.enum(['downloads', 'likes', 'trendingScore']).optional().describe('Ranking metric (default "downloads").'),
        limit: z.number().int().min(1).max(25).optional().describe('Number of models to return (default 10, max 25).'),
      },
      annotations: { title: 'List top Hugging Face models by pipeline task', ...RO },
    },
    wrap((a: any) => listTrendingModelsByTask(fetchText, a))
  );

  return server;
}
