import path from "path";
import fs from "fs-extra";
import {
  copyTemplate,
  updateAppJson,
  updatePackageJson,
  updateEasJson,
  setupI18n,
  initGitRepo,
  getWorksDir,
  type ScaffoldOptions,
} from "../utils/template.js";

export interface ScaffoldAppInput {
  app_name: string;
  slug: string;
  bundle_id?: string;
  theme_color?: string;
  description?: string;
  languages?: string[];
}

export async function scaffoldApp(input: ScaffoldAppInput): Promise<string> {
  const {
    app_name,
    slug,
    bundle_id,
    theme_color = "#6366f1",
    description = "",
    languages = ["ko", "en"],
  } = input;

  // Validate slug format
  if (!/^[a-z0-9-]+$/.test(slug)) {
    throw new Error(
      `Invalid slug "${slug}". Slug must contain only lowercase letters, numbers, and hyphens.`
    );
  }

  // Derive bundle ID from slug if not provided
  const slugNoDots = slug.replace(/-/g, "");
  const resolvedBundleId = bundle_id || `com.seungmanchoi.${slugNoDots}`;

  const targetPath = path.join(getWorksDir(), slug);

  // Check if directory already exists
  if (await fs.pathExists(targetPath)) {
    throw new Error(
      `Directory already exists at ${targetPath}. Please choose a different slug or remove the existing directory.`
    );
  }

  const options: ScaffoldOptions = {
    appName: app_name,
    slug,
    bundleId: resolvedBundleId,
    themeColor: theme_color,
    description,
    languages,
  };

  const steps: string[] = [];

  // Step 1: Copy template
  steps.push(`Copying template to ${targetPath}...`);
  await copyTemplate(targetPath);
  steps.push("Template copied successfully.");

  // Step 2: Update app.json
  steps.push("Updating app.json...");
  await updateAppJson(targetPath, options);
  steps.push("app.json updated.");

  // Step 3: Update package.json
  steps.push("Updating package.json...");
  await updatePackageJson(targetPath, options);
  steps.push("package.json updated.");

  // Step 4: Update eas.json
  steps.push("Updating eas.json...");
  await updateEasJson(targetPath, options);
  steps.push("eas.json updated.");

  // Step 5: Setup i18n
  steps.push(`Setting up i18n for languages: ${languages.join(", ")}...`);
  await setupI18n(targetPath, languages);
  steps.push("i18n configured.");

  // Step 6: Initialize git repo
  steps.push("Initializing git repository...");
  try {
    await initGitRepo(targetPath);
    steps.push("Git repository initialized with initial commit.");
  } catch (err) {
    steps.push(
      `Git init skipped (${err instanceof Error ? err.message : String(err)}).`
    );
  }

  const summary = [
    "=== Scaffold Complete ===",
    "",
    `App Name:      ${app_name}`,
    `Slug:          ${slug}`,
    `Bundle ID:     ${resolvedBundleId}`,
    `Theme Color:   ${theme_color}`,
    `Languages:     ${languages.join(", ")}`,
    `Project Path:  ${targetPath}`,
    "",
    "Next steps:",
    `  cd ${targetPath}`,
    "  npm install",
    "  npx expo start",
    "",
    "Log:",
    ...steps.map((s) => `  - ${s}`),
  ].join("\n");

  return summary;
}
