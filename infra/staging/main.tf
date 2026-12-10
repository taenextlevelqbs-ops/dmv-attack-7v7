terraform {
  required_version = ">= 1.10, < 2.0"

  required_providers {
    vercel = {
      source  = "vercel/vercel"
      version = "5.29.1"
    }
  }
}

variable "team_id" {
  description = "Vercel team ID for the isolated staging project."
  type        = string

  validation {
    condition     = can(regex("^team_[A-Za-z0-9]+$", var.team_id))
    error_message = "Provide a Vercel team ID."
  }
}

resource "vercel_project" "staging" {
  name      = "dmv-attack-isolated-staging"
  team_id   = var.team_id
  framework = "nextjs"

  lifecycle {
    prevent_destroy = true
  }
}

output "staging_project_id" {
  value = vercel_project.staging.id
}
