locals {
  handlers = {
    create_link = { file = "create-link", route = "POST /links" }
    redirect    = { file = "redirect",    route = "GET /{slug}" }
    get_stats   = { file = "get-stats",   route = "GET /links/{slug}/stats" }
  }
  build_dir = "${path.module}/../dist"
}

resource "aws_lambda_function" "fn" {
  for_each = local.handlers

  function_name = "${local.name_prefix}-${each.key}"
  filename      = "${local.build_dir}/${each.value.file}.zip"
  source_code_hash = filebase64sha256("${local.build_dir}/${each.value.file}.zip")
  handler       = "index.handler"
  runtime       = "nodejs22.x"
  role          = aws_iam_role.lambda.arn
  memory_size   = var.lambda_memory_mb
  timeout       = 10
  architectures = ["arm64"] # ~20% cheaper than x86_64, same perf for Node

  environment {
    variables = {
      QUAVER_TABLE     = aws_dynamodb_table.links.name
      QUAVER_API_KEY   = var.api_key
      QUAVER_BASE_URL  = var.base_url
      EVENT_TTL_DAYS   = tostring(var.event_ttl_days)
      NODE_OPTIONS     = "--enable-source-maps"
    }
  }
}

resource "aws_cloudwatch_log_group" "lambda" {
  for_each = local.handlers

  name              = "/aws/lambda/${local.name_prefix}-${each.key}"
  retention_in_days = var.lambda_log_retention_days
}

resource "aws_lambda_permission" "apigw" {
  for_each = local.handlers

  statement_id  = "AllowAPIGatewayInvoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.fn[each.key].function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.http.execution_arn}/*/*"
}
