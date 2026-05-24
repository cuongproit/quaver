output "api_url" {
  value       = aws_apigatewayv2_api.http.api_endpoint
  description = "Base URL for the API (e.g. https://abc123.execute-api.us-east-1.amazonaws.com)"
}

output "table_name" {
  value       = aws_dynamodb_table.links.name
  description = "DynamoDB table name"
}

output "lambda_functions" {
  value       = { for k, v in aws_lambda_function.fn : k => v.function_name }
  description = "Map of logical handler name → Lambda function name"
}

output "test_commands" {
  value = <<-EOT

    # 1. Create a short link
    curl -X POST '${aws_apigatewayv2_api.http.api_endpoint}/links' \
      -H 'x-api-key: <YOUR_API_KEY>' \
      -H 'content-type: application/json' \
      -d '{"url":"https://example.com/very/long/path"}'

    # 2. Follow a short link (returns 302)
    curl -I '${aws_apigatewayv2_api.http.api_endpoint}/<SLUG>'

    # 3. Get stats
    curl '${aws_apigatewayv2_api.http.api_endpoint}/links/<SLUG>/stats?days=7' \
      -H 'x-api-key: <YOUR_API_KEY>'
  EOT
  description = "Example curl commands"
}
