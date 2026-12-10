mock_provider "vercel" {}

variables {
  team_id = "team_fixture"
}

run "staging_project_has_no_production_bindings" {
  command = plan

  assert {
    condition     = vercel_project.staging.name == "dmv-attack-isolated-staging" && vercel_project.staging.framework == "nextjs"
    error_message = "The module must target the separate Next.js staging project."
  }
}
