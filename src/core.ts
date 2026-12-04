import type { FetchText } from './types.js';

export const REPO = 'huggingface-models-hub-mcp';
export const BUNDLE_URL = `https://mcp.zovo.one/buy/bundle?src=gh.${REPO}`;
export const CHECK_URL = 'https://www.mcpstamp.com/check/';
export const SERVICES_URL = 'https://www.mcpstamp.com/services/#audit';
export const FREE_SERVERS_URL = 'https://www.mcpstamp.com/free-servers/';

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputError';
  }
}

const REPO_ID_RE = /^[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)?$/;

export function normalizeRepoId(raw: string): string {
  const id = String(raw ?? '').trim().replace(/^\/+|\/+$/g, '');
  if (!id || !REPO_ID_RE.test(id)) {
    throw new InputError(`Invalid Hugging Face repo ID "${raw}". Example: "Qwen/Qwen2.5-7B-Instruct" or "openai/gsm8k".`);
  }
  return id;
}

function clampLimit(n?: number, fallback = 10, max = 30): number {
  const val = Number.isFinite(n) ? Math.floor(Number(n)) : fallback;
  return Math.max(1, Math.min(max, val));
}

function extractLicense(tags: unknown): string | null {
  if (!Array.isArray(tags)) return null;
  const found = tags.find((t) => typeof t === 'string' && t.startsWith('license:'));
  return found ? String(found).slice('license:'.length) : null;
}

function summarizeModel(m: any) {
  const id = String(m.id ?? m.modelId ?? '');
  const tags = Array.isArray(m.tags) ? m.tags : [];
  return {
    id,
    url: `https://huggingface.co/${id}`,
    pipeline_tag: m.pipeline_tag ?? null,
    library_name: m.library_name ?? null,
    license: extractLicense(tags),
    downloads: Number(m.downloads ?? 0),
    likes: Number(m.likes ?? 0),
    trending_score: m.trendingScore ?? null,
    gated: Boolean(m.gated),
    created_at: m.createdAt ?? null,
    tags: tags.slice(0, 12),
  };
}

function summarizeDataset(d: any) {
  const id = String(d.id ?? '');
  const tags = Array.isArray(d.tags) ? d.tags : [];
  return {
    id,
    url: `https://huggingface.co/datasets/${id}`,
    author: d.author ?? null,
    license: extractLicense(tags),
    downloads: Number(d.downloads ?? 0),
    likes: Number(d.likes ?? 0),
    gated: Boolean(d.gated),
    last_modified: d.lastModified ?? null,
    description: typeof d.description === 'string' ? d.description.slice(0, 240) : null,
    tags: tags.slice(0, 12),
  };
}

export async function searchHfModels(
  fetchText: FetchText,
  args: { query?: string; pipeline_tag?: string; library?: string; author?: string; sort?: string; limit?: number }
) {
  const params = new URLSearchParams();
  if (args.query?.trim()) params.set('search', args.query.trim());
  if (args.pipeline_tag?.trim()) params.set('pipeline_tag', args.pipeline_tag.trim());
  if (args.library?.trim()) params.set('library', args.library.trim());
  if (args.author?.trim()) params.set('author', args.author.trim());
  const sort = args.sort && ['downloads', 'likes', 'lastModified', 'trendingScore'].includes(args.sort) ? args.sort : 'downloads';
  params.set('sort', sort);
  params.set('direction', '-1');
  params.set('limit', String(clampLimit(args.limit, 10, 30)));

  const url = `https://huggingface.co/api/models?${params.toString()}`;
  const raw = await fetchText(url, { cacheTtl: 180 });
  const list = JSON.parse(raw);
  const models = Array.isArray(list) ? list.map(summarizeModel) : [];
  const summary = `Found ${models.length} Hugging Face model(s)${args.query ? ` matching "${args.query}"` : ''} sorted by ${sort}.`;
  return {
    summary,
    query: args.query ?? null,
    sort,
    count: models.length,
    models,
    source: 'https://huggingface.co/api/models',
  };
}

export async function getHfModelDetails(fetchText: FetchText, args: { model_id: string }) {
  const modelId = normalizeRepoId(args.model_id);
  const encoded = modelId.split('/').map(encodeURIComponent).join('/');
  const url = `https://huggingface.co/api/models/${encoded}`;
  const raw = await fetchText(url, { cacheTtl: 300 });
  const m = JSON.parse(raw);
  const tags = Array.isArray(m.tags) ? m.tags : [];
  const license = extractLicense(tags) ?? m.cardData?.license ?? null;
  const siblings = Array.isArray(m.siblings) ? m.siblings : [];
  const summary = `${modelId} (${m.pipeline_tag ?? 'untagged'}, license=${license ?? 'unspecified'}): ${Number(m.downloads ?? 0)} downloads, ${Number(m.likes ?? 0)} likes.`;
  return {
    summary,
    id: m.id ?? modelId,
    url: `https://huggingface.co/${m.id ?? modelId}`,
    author: m.author ?? null,
    pipeline_tag: m.pipeline_tag ?? null,
    library_name: m.library_name ?? null,
    license,
    downloads: Number(m.downloads ?? 0),
    likes: Number(m.likes ?? 0),
    gated: Boolean(m.gated),
    private: Boolean(m.private),
    created_at: m.createdAt ?? null,
    last_modified: m.lastModified ?? null,
    file_count: siblings.length,
    sample_files: siblings.slice(0, 15).map((s: any) => s.rfilename),
    tags: tags.slice(0, 20),
  };
}

export async function searchHfDatasets(
  fetchText: FetchText,
  args: { query?: string; author?: string; sort?: string; limit?: number }
) {
  const params = new URLSearchParams();
  if (args.query?.trim()) params.set('search', args.query.trim());
  if (args.author?.trim()) params.set('author', args.author.trim());
  const sort = args.sort && ['downloads', 'likes', 'lastModified'].includes(args.sort) ? args.sort : 'downloads';
  params.set('sort', sort);
  params.set('direction', '-1');
  params.set('limit', String(clampLimit(args.limit, 10, 30)));

  const url = `https://huggingface.co/api/datasets?${params.toString()}`;
  const raw = await fetchText(url, { cacheTtl: 180 });
  const list = JSON.parse(raw);
  const datasets = Array.isArray(list) ? list.map(summarizeDataset) : [];
  const summary = `Found ${datasets.length} Hugging Face dataset(s)${args.query ? ` matching "${args.query}"` : ''} sorted by ${sort}.`;
  return {
    summary,
    query: args.query ?? null,
    sort,
    count: datasets.length,
    datasets,
    source: 'https://huggingface.co/api/datasets',
  };
}

export async function getHfDatasetDetails(fetchText: FetchText, args: { dataset_id: string }) {
  const datasetId = normalizeRepoId(args.dataset_id);
  const encoded = datasetId.split('/').map(encodeURIComponent).join('/');
  const url = `https://huggingface.co/api/datasets/${encoded}`;
  const raw = await fetchText(url, { cacheTtl: 300 });
  const d = JSON.parse(raw);
  const tags = Array.isArray(d.tags) ? d.tags : [];
  const license = extractLicense(tags) ?? d.cardData?.license ?? null;
  const summary = `Dataset ${datasetId} (license=${license ?? 'unspecified'}): ${Number(d.downloads ?? 0)} downloads, ${Number(d.likes ?? 0)} likes.`;
  return {
    summary,
    id: d.id ?? datasetId,
    url: `https://huggingface.co/datasets/${d.id ?? datasetId}`,
    author: d.author ?? null,
    license,
    downloads: Number(d.downloads ?? 0),
    likes: Number(d.likes ?? 0),
    gated: Boolean(d.gated),
    last_modified: d.lastModified ?? null,
    description: typeof d.description === 'string' ? d.description.slice(0, 400) : null,
    tags: tags.slice(0, 20),
  };
}

export async function listTrendingModelsByTask(
  fetchText: FetchText,
  args: { pipeline_tag: string; sort?: string; limit?: number }
) {
  const task = String(args.pipeline_tag ?? '').trim().toLowerCase();
  if (!task || !/^[a-z0-9-]+$/.test(task)) {
    throw new InputError(`Invalid pipeline_tag "${args.pipeline_tag}". Example: "text-generation", "feature-extraction", "text-to-image".`);
  }
  const sort = args.sort && ['downloads', 'likes', 'trendingScore'].includes(args.sort) ? args.sort : 'downloads';
  const limit = clampLimit(args.limit, 10, 25);
  const url = `https://huggingface.co/api/models?pipeline_tag=${encodeURIComponent(task)}&sort=${encodeURIComponent(sort)}&direction=-1&limit=${limit}`;
  const raw = await fetchText(url, { cacheTtl: 180 });
  const list = JSON.parse(raw);
  const models = Array.isArray(list) ? list.map(summarizeModel) : [];
  const summary = `Top ${models.length} Hugging Face model(s) for task "${task}" sorted by ${sort}.`;
  return {
    summary,
    pipeline_tag: task,
    sort,
    count: models.length,
    models,
  };
}
