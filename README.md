# Quaver

> Serverless URL shortener with click analytics. Built on AWS Lambda + DynamoDB + API Gateway, IaC via Terraform. ~$0.10/month at 10k clicks.

A reference implementation of a production-grade serverless service. Single-table DynamoDB design, ARM64 Lambda runtime, per-stage throttling, scoped IAM, TTL'd analytics events, end-to-end IaC.

![Quaver](https://placehold.co/1200x600/0ea5e9/ffffff?text=Quaver+%E2%80%94+Serverless+URL+shortener&font=jetbrains-mono)

---

## What it does

```bash
# Create a short link
$ curl -X POST https://your-api/links \
    -H 'x-api-key: ...' \
    -d '{"url":"https://example.com/very/long/path"}'
{
  "slug": "k7Bm9Xq",
  "shortUrl": "https://qvr.yourdomain.com/k7Bm9Xq",
  "url": "https://example.com/very/long/path",
  "createdAt": "2026-05-25T08:00:00.000Z"
}

# Follow it (logs the click + redirects)
$ curl -I https://your-api/k7Bm9Xq
HTTP/2 302
location: https://example.com/very/long/path

# See analytics
$ curl https://your-api/links/k7Bm9Xq/stats?days=7 -H 'x-api-key: ...'
{
  "slug": "k7Bm9Xq",
  "totalClicks": 248,
  "byCountry": [{"key":"US","count":102}, {"key":"VN","count":47}, ...],
  "byReferer":  [{"key":"twitter.com","count":89}, {"key":"direct","count":71}, ...]
}
```

## Architecture

```
                    ┌──────────────────────┐
                    │  API Gateway (HTTP)  │   $1.00 / million requests
                    │  POST /links         │
                    │  GET  /{slug}        │
                    │  GET  /links/:slug/stats │
                    └──────────┬───────────┘
                               │
              ┌────────────────┼────────────────┐
              ▼                ▼                ▼
       ┌────────────┐  ┌────────────┐  ┌────────────┐
       │ create-link│  │  redirect  │  │  get-stats │   Lambda (arm64, 256MB)
       │   Lambda   │  │   Lambda   │  │   Lambda   │   $0.20 / million reqs
       └─────┬──────┘  └─────┬──────┘  └─────┬──────┘
             └────────────────┼────────────────┘
                              ▼
                  ┌──────────────────────┐
                  │  DynamoDB (PPR)      │   $1.25 / million writes
                  │  single-table        │   $0.25 / million reads
                  │  TTL on EVENT rows   │   no provisioned capacity
                  └──────────────────────┘
```

## Tech choices

| Choice | Why |
|--------|-----|
| **DynamoDB single-table** | One table holds links (`PK=LINK#<slug>`, `SK=META`) + click events (`PK=LINK#<slug>`, `SK=EVENT#<iso>#<uuid>`). Query by `PK` returns metadata + events in one call. |
| **TTL on EVENT rows** | DynamoDB auto-deletes events older than 90 days (configurable). Cost stays bounded forever. |
| **PAY_PER_REQUEST billing** | No provisioned capacity to forecast. Costs $1.25/M writes + $0.25/M reads. For 10k clicks/month → ~$0.02 DynamoDB. |
| **ARM64 (Graviton) Lambda** | ~20% cheaper than x86_64, identical perf for Node. Just set `architectures = ["arm64"]`. |
| **HTTP API (v2), not REST API** | 3.5× cheaper, lower latency, simpler config. REST API only needed for legacy SOAP/XML use cases. |
| **esbuild bundling** | Single-file Lambdas with `--minify` — sub-50ms cold start at 256MB. |
| **Scoped IAM** | Lambda role grants ONLY `GetItem`, `PutItem`, `Query` on the specific table ARN — nothing broader. |
| **CloudWatch log retention 14 days** | Default 7300 days = silent cost growth. Set explicitly. |

## Project layout

```
quaver/
├── src/
│   ├── handlers/
│   │   ├── create-link.ts   # POST /links — auth required
│   │   ├── redirect.ts      # GET /{slug} — logs click + 302
│   │   └── get-stats.ts     # GET /links/:slug/stats — auth required
│   └── lib/
│       ├── dynamo.ts        # Client + single-table schema doc
│       ├── slug.ts          # nanoid-based slug generator
│       └── response.ts      # API Gateway response helpers
├── infra/
│   ├── main.tf              # Provider + locals
│   ├── variables.tf
│   ├── outputs.tf
│   ├── dynamodb.tf
│   ├── iam.tf
│   ├── lambda.tf
│   ├── apigateway.tf
│   └── terraform.tfvars.example
├── scripts/
│   └── deploy.sh            # pnpm build → terraform plan → apply
├── esbuild.config.js
├── package.json
└── tsconfig.json
```

## Deploy

### Prerequisites
- AWS account + IAM credentials in `~/.aws/credentials` (or via `AWS_PROFILE`)
- Terraform 1.6+
- Node 18+ and pnpm

### Steps

```bash
# 1. Install + build
pnpm install
pnpm build

# 2. Configure
cp infra/terraform.tfvars.example infra/terraform.tfvars
# Edit terraform.tfvars: set api_key (`openssl rand -hex 32`), region, base_url

# 3. Deploy
pnpm deploy
# (or step through: cd infra && terraform init && terraform apply)
```

Outputs include the API URL and a ready-to-paste curl block:
```
api_url = "https://abc123.execute-api.us-east-1.amazonaws.com"
test_commands = <<EOT
  curl -X POST 'https://abc123.execute-api.us-east-1.amazonaws.com/links' ...
EOT
```

### Tear down
```bash
pnpm destroy
```

## Cost analysis (real numbers, May 2026 pricing)

**Workload: 10,000 clicks/month, 100 links created/month**

| Service | Usage | Cost |
|---------|-------|------|
| Lambda invocations | 10,200 × 256MB ARM @ avg 80ms | $0.0007 |
| API Gateway HTTP | 10,200 requests | $0.011 |
| DynamoDB writes | 10,100 (100 links + 10k events) | $0.013 |
| DynamoDB reads | 10,000 redirects | $0.003 |
| DynamoDB storage | <1GB | $0.30 |
| CloudWatch logs | ~50MB | $0.025 |
| **Total** | | **~$0.35/month** |

At 1M clicks/month → ~$10/month. Linear scaling — no surprises.

## Production hardening checklist

Already in this repo:
- [x] Scoped IAM (least privilege)
- [x] Encryption at rest (DynamoDB SSE)
- [x] CORS configured on API Gateway
- [x] Stage-level throttling (100 req/s burst 200)
- [x] CloudWatch log retention set explicitly
- [x] Point-in-time recovery for prod env
- [x] DynamoDB TTL on EVENT rows
- [x] `ConditionExpression` prevents slug collision

Still to add per use case:
- [ ] Custom domain via Route53 + ACM cert
- [ ] CloudFront in front for global CDN + WAF
- [ ] WAF rules (rate limit per IP, bot protection)
- [ ] DLQ for failed Lambda invocations
- [ ] Push events to SQS instead of synchronous write (lower redirect latency)
- [ ] X-Ray tracing
- [ ] Per-API-key rate limiting (currently global)

## Extending

**Add a UI:** drop a React app in `web/`, host on Cloudflare Pages or S3+CloudFront, point at the API URL.

**Add team auth:** swap the static `QUAVER_API_KEY` for Cognito User Pools + JWT authorizer on API Gateway.

**Add bulk import:** new Lambda `import-csv` triggered by S3 upload event. Parse CSV → batch-write to DynamoDB.

**Real-time analytics:** stream EVENT rows via DynamoDB Streams → Kinesis Firehose → S3 + Athena.

## License

MIT — use it freely.

## Author

Built by [Cuong Dao](https://github.com/cuongproit) — full-stack engineer specializing in cloud-native + serverless apps. Available for AWS infrastructure consulting.
