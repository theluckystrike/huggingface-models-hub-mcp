import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getHfDatasetDetails,
  getHfModelDetails,
  InputError,
  listTrendingModelsByTask,
  normalizeRepoId,
  searchHfDatasets,
  searchHfModels,
} from '../dist/core.js';
import { createServer, TOOL_INFO } from '../dist/tools.js';

const MOCK_MODEL = {
  id: 'Qwen/Qwen2.5-7B-Instruct',
  author: 'Qwen',
  pipeline_tag: 'text-generation',
  library_name: 'transformers',
  downloads: 5100000,
  likes: 1850,
  gated: false,
  private: false,
  tags: ['transformers', 'license:apache-2.0', 'text-generation'],
  siblings: [{ rfilename: 'config.json' }, { rfilename: 'model.safetensors' }],
};

const MOCK_DATASET = {
  id: 'openai/gsm8k',
  author: 'openai',
  downloads: 900000,
  likes: 1200,
  gated: false,
  description: 'Grade school math word problems.',
  tags: ['license:mit', 'math'],
};

const mockFetch = async (url) => {
  if (url.startsWith('https://huggingface.co/api/models?')) return JSON.stringify([MOCK_MODEL]);
  if (url.endsWith('/api/models/Qwen/Qwen2.5-7B-Instruct')) return JSON.stringify(MOCK_MODEL);
  if (url.startsWith('https://huggingface.co/api/datasets?')) return JSON.stringify([MOCK_DATASET]);
  if (url.endsWith('/api/datasets/openai/gsm8k')) return JSON.stringify(MOCK_DATASET);
  throw new Error(`Unexpected mock URL: ${url}`);
};

test('normalizeRepoId validates Hugging Face repo slugs', () => {
  assert.equal(normalizeRepoId('Qwen/Qwen2.5-7B-Instruct'), 'Qwen/Qwen2.5-7B-Instruct');
  assert.throws(() => normalizeRepoId('bad repo id!!'), InputError);
});

test('searchHfModels extracts license and downloads', async () => {
  const res = await searchHfModels(mockFetch, { query: 'qwen', limit: 5 });
  assert.equal(res.count, 1);
  assert.equal(res.models[0].license, 'apache-2.0');
  assert.equal(res.models[0].downloads, 5100000);
});

test('getHfModelDetails returns file count and sample files', async () => {
  const res = await getHfModelDetails(mockFetch, { model_id: 'Qwen/Qwen2.5-7B-Instruct' });
  assert.equal(res.file_count, 2);
  assert.equal(res.license, 'apache-2.0');
});

test('searchHfDatasets returns dataset metadata', async () => {
  const res = await searchHfDatasets(mockFetch, { query: 'gsm8k' });
  assert.equal(res.count, 1);
  assert.equal(res.datasets[0].license, 'mit');
});

test('getHfDatasetDetails returns dataset detail record', async () => {
  const res = await getHfDatasetDetails(mockFetch, { dataset_id: 'openai/gsm8k' });
  assert.equal(res.author, 'openai');
  assert.equal(res.likes, 1200);
});

test('listTrendingModelsByTask validates task and returns ranked models', async () => {
  const res = await listTrendingModelsByTask(mockFetch, { pipeline_tag: 'text-generation', limit: 5 });
  assert.equal(res.count, 1);
  assert.equal(res.pipeline_tag, 'text-generation');
  await assert.rejects(() => listTrendingModelsByTask(mockFetch, { pipeline_tag: 'bad task!' }), InputError);
});

test('createServer registers 5 tools', () => {
  const server = createServer(mockFetch);
  assert.ok(server);
  assert.equal(TOOL_INFO.length, 5);
});
