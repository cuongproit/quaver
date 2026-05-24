variable "project" {
  type        = string
  default     = "quaver"
  description = "Project name (used in resource naming)"
}

variable "env" {
  type        = string
  default     = "prod"
  description = "Environment (prod, staging, dev)"
}

variable "region" {
  type        = string
  default     = "us-east-1"
  description = "AWS region"
}

variable "api_key" {
  type        = string
  sensitive   = true
  description = "API key for /links endpoints. Generate with `openssl rand -hex 32`."
}

variable "event_ttl_days" {
  type        = number
  default     = 90
  description = "Days to retain click events (DynamoDB TTL)"
}

variable "lambda_memory_mb" {
  type        = number
  default     = 256
  description = "Lambda memory (MB). 256 is a good cost/perf balance."
}

variable "lambda_log_retention_days" {
  type        = number
  default     = 14
  description = "CloudWatch log retention for Lambda functions"
}

variable "base_url" {
  type        = string
  default     = "https://qvr.example.com"
  description = "Public base URL (without trailing slash) — used in shortUrl response. Wire your own domain or CloudFront."
}
