import type { Dataset, DatasetPreview } from '../types/dataset';

export type CodeLoaderTab = 'hf' | 'pandas' | 'polars' | 'pytorch' | 'duckdb' | 'cli';

export interface CodeSnippet {
  id: CodeLoaderTab;
  label: string;
  language: string;
  code: string;
}

function pickPrimaryFile(
  ds: Dataset,
  preview?: DatasetPreview | null
): { url: string; format: string } {
  const files = preview?.files?.length ? preview.files : (ds.files ?? []);
  const tabular = files.find((f) =>
    ['parquet', 'csv', 'tsv', 'json', 'jsonl'].includes((f.format ?? '').toLowerCase())
  );
  if (tabular?.downloadUrl) {
    return {
      url: tabular.downloadUrl,
      format: (tabular.format ?? 'csv').toLowerCase(),
    };
  }
  if (files[0]?.downloadUrl) {
    return {
      url: files[0].downloadUrl,
      format: (files[0].format ?? ds.formats[0] ?? 'csv').toLowerCase(),
    };
  }
  if (ds.source === 'huggingface') {
    return {
      url: `hf://datasets/${ds.sourceId}/**/*.parquet`,
      format: 'parquet',
    };
  }
  return {
    url: ds.downloadUrl ?? ds.url,
    format: (ds.formats[0] ?? 'csv').toLowerCase(),
  };
}

export function generateCodeSnippets(ds: Dataset, preview?: DatasetPreview | null): CodeSnippet[] {
  const primary = pickPrimaryFile(ds, preview);
  const activeConfig = preview?.activeConfig;
  const activeSplit = preview?.activeSplit ?? preview?.splits?.[0]?.name ?? 'train';
  const firstCols = (preview?.columns ?? ds.columns ?? []).slice(0, 4).map((c) => c.name);
  const colHint = firstCols.length > 0 ? `# Detected columns: ${firstCols.join(', ')}\n` : '';

  // 1. Hugging Face datasets
  let hfCode: string;
  if (ds.source === 'huggingface') {
    const configArg = activeConfig && activeConfig !== 'default' ? `, "${activeConfig}"` : '';
    hfCode = `# pip install datasets
from datasets import load_dataset

${colHint}ds = load_dataset("${ds.sourceId}"${configArg}, split="${activeSplit}")
print(ds)
print(ds[0])`;
  } else if (
    primary.format === 'parquet' ||
    primary.format === 'csv' ||
    primary.format === 'json' ||
    primary.format === 'jsonl'
  ) {
    const loader = primary.format === 'jsonl' ? 'json' : primary.format;
    hfCode = `# pip install datasets
from datasets import load_dataset

${colHint}ds = load_dataset("${loader}", data_files="${primary.url}")
print(ds["train"][0])`;
  } else {
    hfCode = `# pip install datasets huggingface_hub
from datasets import load_dataset

# Download from ${ds.publisher}: ${ds.url}
# Once extracted locally to ./data/data.csv:
ds = load_dataset("csv", data_files="./data/data.csv")
print(ds["train"][0])`;
  }

  // 2. Pandas
  let pandasCode: string;
  if (ds.source === 'openml') {
    pandasCode = `# pip install pandas scikit-learn
from sklearn.datasets import fetch_openml

${colHint}bunch = fetch_openml(data_id=${ds.sourceId}, as_frame=True, parser="auto")
df = bunch.frame
print(df.shape)
print(df.head())`;
  } else if (ds.source === 'uci') {
    pandasCode = `# pip install ucimlrepo pandas
from ucimlrepo import fetch_ucirepo

${colHint}dataset = fetch_ucirepo(id=${ds.sourceId})
X = dataset.data.features
y = dataset.data.targets
print(X.shape)
print(X.head())`;
  } else if (ds.source === 'huggingface') {
    pandasCode = `# pip install pandas pyarrow huggingface_hub
import pandas as pd

${colHint}# Reads Parquet directly via Hugging Face Hub fsspec URI
df = pd.read_parquet("hf://datasets/${ds.sourceId}")
print(df.shape)
print(df.head())`;
  } else if (primary.format === 'parquet') {
    pandasCode = `# pip install pandas pyarrow
import pandas as pd

${colHint}df = pd.read_parquet("${primary.url}")
print(df.info())
print(df.head())`;
  } else if (primary.format === 'json' || primary.format === 'jsonl') {
    pandasCode = `# pip install pandas
import pandas as pd

${colHint}df = pd.read_json("${primary.url}"${primary.format === 'jsonl' ? ', lines=True' : ''})
print(df.head())`;
  } else {
    pandasCode = `# pip install pandas
import pandas as pd

${colHint}df = pd.read_csv("${primary.url}")
print(df.shape)
print(df.head())`;
  }

  // 3. Polars
  let polarsCode: string;
  if (ds.source === 'huggingface') {
    polarsCode = `# pip install polars
import polars as pl

${colHint}lf = pl.scan_parquet("hf://datasets/${ds.sourceId}/**/*.parquet")
print(lf.head(10).collect())`;
  } else if (primary.format === 'parquet') {
    polarsCode = `# pip install polars
import polars as pl

${colHint}df = pl.read_parquet("${primary.url}")
print(df.head(10))`;
  } else if (primary.format === 'json' || primary.format === 'jsonl') {
    polarsCode = `# pip install polars
import polars as pl

${colHint}df = pl.${primary.format === 'jsonl' ? 'read_ndjson' : 'read_json'}("${primary.url}")
print(df.head(10))`;
  } else {
    polarsCode = `# pip install polars
import polars as pl

${colHint}df = pl.read_csv("${primary.url}", ignore_errors=True)
print(df.head(10))`;
  }

  // 4. PyTorch DataLoader
  const pytorchCode =
    ds.source === 'huggingface'
      ? `# pip install torch datasets
from datasets import load_dataset
from torch.utils.data import DataLoader

${colHint}dataset = load_dataset("${ds.sourceId}"${activeConfig && activeConfig !== 'default' ? `, "${activeConfig}"` : ''}, split="${activeSplit}")
dataset = dataset.with_format("torch")

loader = DataLoader(dataset, batch_size=32, shuffle=True, num_workers=2)
batch = next(iter(loader))
print({k: type(v).__name__ for k, v in batch.items()})`
      : `# pip install torch pandas
import pandas as pd
import torch
from torch.utils.data import Dataset, DataLoader

${colHint}class DatagramDataset(Dataset):
    def __init__(self, url: str):
        self.df = pd.${primary.format === 'parquet' ? 'read_parquet' : 'read_csv'}(url)

    def __len__(self) -> int:
        return len(self.df)

    def __getitem__(self, idx: int) -> dict:
        return self.df.iloc[idx].to_dict()

ds = DatagramDataset("${primary.url}")
loader = DataLoader(ds, batch_size=32, shuffle=True)
print(next(iter(loader)))`;

  // 5. DuckDB SQL
  const duckdbReadFn =
    primary.format === 'parquet'
      ? `read_parquet('${primary.url}')`
      : primary.format === 'json' || primary.format === 'jsonl'
        ? `read_json_auto('${primary.url}')`
        : `read_csv_auto('${primary.url}', ignore_errors=true)`;

  const duckdbCode = `-- duckdb (CLI or Python: pip install duckdb)
INSTALL httpfs;
LOAD httpfs;

SELECT *
FROM ${duckdbReadFn}
LIMIT 25;`;

  // 6. curl / CLI
  let cliCode: string;
  if (ds.source === 'huggingface') {
    cliCode = `# Download full repository snapshot via Hugging Face CLI
pip install -U "huggingface_hub[cli]"
huggingface-cli download ${ds.sourceId} --repo-type dataset --local-dir ./${ds.sourceId.split('/').pop() ?? 'dataset'}`;
  } else if (ds.source === 'kaggle') {
    cliCode = `# Download via Kaggle CLI
pip install kaggle
kaggle datasets download -d ${ds.sourceId} --unzip -p ./data`;
  } else if (ds.source === 'openml') {
    cliCode = `# Download dataset #${ds.sourceId} from OpenML
curl -L -o "openml_${ds.sourceId}.${primary.format}" "${primary.url}"`;
  } else if (ds.source === 'openneuro') {
    cliCode = `# Download BIDS dataset via OpenNeuro CLI or AWS S3 (no account required)
pip install openneuro-py
openneuro-py download --dataset=${ds.sourceId} --target-dir=./${ds.sourceId}
# Or via AWS CLI:
aws s3 sync --no-sign-request s3://openneuro.org/${ds.sourceId} ./${ds.sourceId}`;
  } else {
    cliCode = `# Download from ${ds.publisher}${ds.doi ? ` (DOI: ${ds.doi})` : ''}
curl -L -o "${ds.id}.${primary.format || 'dat'}" "${primary.url}"`;
  }

  return [
    { id: 'hf', label: 'HF Datasets', language: 'python', code: hfCode },
    { id: 'pandas', label: 'Pandas', language: 'python', code: pandasCode },
    { id: 'polars', label: 'Polars', language: 'python', code: polarsCode },
    { id: 'pytorch', label: 'PyTorch', language: 'python', code: pytorchCode },
    { id: 'duckdb', label: 'DuckDB SQL', language: 'sql', code: duckdbCode },
    { id: 'cli', label: 'curl / CLI', language: 'bash', code: cliCode },
  ];
}
