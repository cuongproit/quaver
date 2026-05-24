#!/usr/bin/env bash
# Build Lambda bundles + apply Terraform.
# Pre-requisites: AWS credentials configured, terraform installed, pnpm installed.

set -euo pipefail

cd "$(dirname "$0")/.."

if [ ! -f infra/terraform.tfvars ]; then
  echo "❌ infra/terraform.tfvars not found"
  echo "→ cp infra/terraform.tfvars.example infra/terraform.tfvars and fill it in"
  exit 1
fi

echo "🔨 Building Lambda bundles..."
pnpm build

echo "📦 Initializing Terraform..."
cd infra
terraform init -upgrade

echo "📋 Planning..."
terraform plan -out=tfplan

echo ""
read -rp "Apply this plan? [y/N] " confirm
if [[ "$confirm" =~ ^[Yy]$ ]]; then
  terraform apply tfplan
  echo ""
  echo "✅ Deployed. Run \`terraform output test_commands\` for example curls."
else
  echo "Aborted."
fi
