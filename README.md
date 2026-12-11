# Git AutoWiki

Git AutoWiki is a repository-aware AI assistant that indexes GitHub codebases into Pinecone and answers technical questions using Retrieval-Augmented Generation (RAG).

It supports indexing any branch or commit SHA, preserving line-level metadata and immutable commit references. Answers include commit-pinned GitHub source links, allowing developers to trace explanations directly to the code.

## Features

- **Unified Next.js Architecture:** Frontend and server-side API routes in a single deployable Next.js App Router application.
- **Branch & Commit Indexing:** Index the default branch HEAD or specify a particular branch or commit SHA using GitHub Octokit.
- **Line-Aware Chunking:** Tracks exact `startLine`, `endLine`, and immutable `commitSha` metadata for every indexed code chunk.
- **Commit-Pinned Citations:** Generates direct GitHub links in the format `https://github.com/owner/repo/blob/COMMIT_SHA/path#Lstart-Lend`.
- **Code Inspection:** Provides an inline code inspector drawer for examining referenced source snippets.
- **Semantic Retrieval:** Uses OpenAI embeddings and Pinecone to retrieve relevant code context.
- **Asynchronous Indexing:** Uses Inngest to orchestrate background indexing workflows with `step.run`.
- **Repository-Scoped Storage:** Keeps vector embeddings isolated using repository-specific Pinecone namespaces.

## Tech Stack

| Category | Technologies |
|---|---|
| Framework | Next.js 16, React 19 |
| Language | TypeScript, JavaScript |
| Styling | Tailwind CSS v4 |
| Background Jobs | Inngest (`inngest/next`) |
| GitHub Integration | `@octokit/rest` |
| RAG & Chunking | LangChain |
| LLM & Embeddings | OpenAI (`text-embedding-3-small`, `gpt-5.6-luna`) |
| Vector Database | Pinecone |

## Architecture

Git AutoWiki uses a unified Next.js architecture. The frontend, API routes, and Inngest integration live within the same application.

The indexing and question-answering workflows are handled asynchronously through Inngest.

### Repository Indexing Flow

1. User submits a GitHub repository URL, optionally specifying a branch or commit SHA.
2. Next.js API route validates the repository information.
3. An Inngest event triggers the background indexing workflow.
4. GitHub Octokit fetches the repository tree and source files.
5. Files are filtered and split into line-aware chunks.
6. Each chunk receives metadata, including its file path, line range, repository identifier, and commit SHA.
7. OpenAI generates embeddings for the chunks.
8. Pinecone stores the embeddings in a repository-specific namespace.

### Question-Answering Flow

1. User submits a natural-language question about an indexed repository.
2. The API route retrieves relevant chunks from the repository's Pinecone namespace.
3. Retrieved code snippets and metadata are passed to the LLM as context.
4. The LLM generates an answer grounded in the retrieved source code.
5. The response includes source references with commit-pinned GitHub links and line ranges.
6. Users can inspect the referenced code through the inline code inspector.

## Environment Variables

Create a `.env.local` file in the project root:

```env
INNGEST_DEV=1

GITHUB_TOKEN=your_github_token
OPENAI_API_KEY=your_openai_api_key
PINECONE_API_KEY=your_pinecone_api_key
PINECONE_INDEX=git-wiki

# Optional: Require user-provided GitHub tokens for indexing
# Set to "true" on public deployments.
REQUIRE_USER_GITHUB_TOKEN=false
```

### Required Credentials

- **GitHub Token:** Access to the repositories being indexed.
- **OpenAI API Key:** Used for embeddings and LLM-powered responses.
- **Pinecone API Key:** Used to store and retrieve vector embeddings.
- **Inngest:** Used to orchestrate asynchronous background workflows.

## Local Development

### Prerequisites

- Node.js 18+
- pnpm (recommended)
- GitHub personal access token
- OpenAI API key
- Pinecone account and configured index

### Installation

Clone the repository and install dependencies:

```bash
git clone https://github.com/himanshubalani/git-autowiki.git
cd git-autowiki
pnpm install
```

### Start Next.js

```bash
pnpm dev
```

### Start the Inngest Dev Server

In a second terminal, run:

```bash
npx inngest-cli@latest dev -u http://localhost:3000/api/inngest
```

### Open the Application

Visit:

[http://localhost:3000](http://localhost:3000)

## Deploying for $0/month

Git AutoWiki can be deployed using the free tiers of Vercel, Inngest Cloud, and Pinecone, subject to their usage limits and current plan restrictions. OpenAI API usage is billed separately.

### 1. Pinecone

- Create a Pinecone account.
- Create a serverless index named `git-wiki`.
- Configure the index with:
  - Dimension: `1536`
  - Metric: `cosine`

The dimension must match the OpenAI `text-embedding-3-small` embedding output.

### 2. Vercel

- Push the repository to GitHub.
- Import the repository into [Vercel](https://vercel.com/).
- Configure the following environment variables:

```env
GITHUB_TOKEN=your_github_token
OPENAI_API_KEY=your_openai_api_key
PINECONE_API_KEY=your_pinecone_api_key
PINECONE_INDEX=git-wiki
REQUIRE_USER_GITHUB_TOKEN=false
```

**Important:** Do not set `INNGEST_DEV=1` in production.

### 3. Inngest Cloud

- Create an account on [Inngest](https://www.inngest.com/).
- Connect your Vercel project using the Inngest Vercel integration.
- Alternatively, configure the following environment variables:

```env
INNGEST_EVENT_KEY=your_inngest_event_key
INNGEST_SIGNING_KEY=your_inngest_signing_key
```

- Sync your deployed Inngest endpoint:

```text
https://your-app.vercel.app/api/inngest
```

### 4. OpenAI Usage Limits

Configure a monthly usage budget in your OpenAI billing dashboard to control API spending.

For example, a $5 monthly budget can serve as an initial spending target, depending on your indexing volume and model usage.

## Source Citations

Git AutoWiki uses immutable commit references to ensure that citations point to the exact version of the source code used during indexing.

A typical citation follows this structure:

```text
https://github.com/owner/repo/blob/COMMIT_SHA/path/to/file.ts#L12-L38
```

Each indexed chunk retains:

- `path`: Repository-relative file path.
- `startLine`: Starting line number of the chunk.
- `endLine`: Ending line number of the chunk.
- `commitSha`: Commit SHA associated with the indexed source.
- `repo`: Repository identifier.

This approach makes answers more traceable and helps developers verify explanations against the original implementation.

## Notes

- A repository must be indexed before semantic questions can be answered.
- Repository namespaces are used to isolate embeddings in Pinecone.
- Indexing and question-answering workflows are orchestrated through Inngest.
- Commit-pinned references ensure citations remain tied to the indexed version, even when the repository changes later.
- Public deployments can enable `REQUIRE_USER_GITHUB_TOKEN` to require users to provide their own GitHub credentials.
- OpenAI and Pinecone usage depends on repository size, indexing frequency, and query volume.

## Useful Commands

```bash
# Install dependencies
pnpm install

# Start Next.js development server
pnpm dev

# Start Inngest development server
npx inngest-cli@latest dev -u http://localhost:3000/api/inngest

# Build for production
pnpm build

# Start production server
pnpm start
```

## License

ISC