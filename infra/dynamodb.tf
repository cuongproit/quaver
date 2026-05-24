resource "aws_dynamodb_table" "links" {
  name         = "${local.name_prefix}-links"
  billing_mode = "PAY_PER_REQUEST" # serverless — no provisioned capacity

  hash_key  = "PK"
  range_key = "SK"

  attribute {
    name = "PK"
    type = "S"
  }

  attribute {
    name = "SK"
    type = "S"
  }

  # TTL on EVENT rows — auto-cleanup old click events
  ttl {
    attribute_name = "ttl"
    enabled        = true
  }

  point_in_time_recovery {
    enabled = var.env == "prod"
  }

  server_side_encryption {
    enabled = true
  }
}
