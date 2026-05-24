terraform {
  required_version = ">= 1.6"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.80"
    }
  }
  # Uncomment + configure for team use:
  # backend "s3" {
  #   bucket         = "your-tf-state-bucket"
  #   key            = "quaver/terraform.tfstate"
  #   region         = "us-east-1"
  #   dynamodb_table = "tf-state-lock"
  #   encrypt        = true
  # }
}

provider "aws" {
  region = var.region

  default_tags {
    tags = {
      Project   = "quaver"
      ManagedBy = "terraform"
      Env       = var.env
    }
  }
}

locals {
  name_prefix = "${var.project}-${var.env}"
}
