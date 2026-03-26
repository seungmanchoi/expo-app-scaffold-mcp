import { scanExpoApps } from "../utils/template.js";

export async function listApps(): Promise<string> {
  const apps = await scanExpoApps();

  if (apps.length === 0) {
    return "No Expo apps found in ~/works/. Run scaffold_app to create your first app.";
  }

  const rows = apps.map((app) => {
    const bundleId = app.bundleId || "N/A";
    return [
      `Name:      ${app.name}`,
      `Slug:      ${app.slug}`,
      `Bundle ID: ${bundleId}`,
      `Version:   ${app.version}`,
      `Path:      ${app.path}`,
    ].join("\n  ");
  });

  const summary = [
    `=== Expo Apps in ~/works/ (${apps.length} found) ===`,
    "",
    ...rows.map((r, i) => `[${i + 1}] ${r}`).join("\n\n").split("\n"),
  ].join("\n");

  return summary;
}
