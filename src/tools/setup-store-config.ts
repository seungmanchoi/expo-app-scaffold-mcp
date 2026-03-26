import path from "path";
import fs from "fs-extra";

const COMMON_DIR = "/Users/seungmanchoi/works/common";
const IOS_KEY_ID = "6FD6879KFW";
const IOS_ISSUER_ID = "69a6de87-13e2-47e3-e053-5b8c7c11a4d1";
const IOS_KEY_FILEPATH = `${COMMON_DIR}/AuthKey_6FD6879KFW.p8`;
const ANDROID_JSON_PATH = `${COMMON_DIR}/works-488915-4f58ab8044c4.json`;
const APPLE_ID = "blue_eng@hanmail.net";
const TEAM_ID = "6Y6T9LPHH3";
const ITC_TEAM_ID = "117885592";

export interface SetupStoreConfigInput {
  project_path: string;
  platforms: string[];
  admob_ios_id?: string;
  admob_android_id?: string;
}

async function readAppJson(
  projectPath: string
): Promise<{ expo: Record<string, unknown> }> {
  const appJsonPath = path.join(projectPath, "app.json");
  return fs.readJson(appJsonPath);
}

async function writeAppJson(
  projectPath: string,
  appJson: { expo: Record<string, unknown> }
): Promise<void> {
  await fs.writeJson(path.join(projectPath, "app.json"), appJson, {
    spaces: 2,
  });
}

async function configureiOS(projectPath: string): Promise<string[]> {
  const steps: string[] = [];

  // Update eas.json submit section for iOS
  const easPath = path.join(projectPath, "eas.json");
  if (await fs.pathExists(easPath)) {
    const eas = await fs.readJson(easPath);

    if (!eas.submit) eas.submit = {};
    if (!eas.submit.production) eas.submit.production = {};

    eas.submit.production.ios = {
      appleId: APPLE_ID,
      ascAppId: "",
      appleTeamId: TEAM_ID,
    };

    await fs.writeJson(easPath, eas, { spaces: 2 });
    steps.push("eas.json iOS submit config updated.");
  }

  // Create fastlane directory
  const fastlaneDir = path.join(projectPath, "fastlane");
  await fs.ensureDir(fastlaneDir);

  // Write Appfile
  const appJson = await readAppJson(projectPath);
  const bundleId =
    (appJson.expo.ios as Record<string, string> | undefined)
      ?.bundleIdentifier || "";

  const appfileContent = `# Appfile for iOS
app_identifier("${bundleId}")
apple_id("${APPLE_ID}")
team_id("${TEAM_ID}")
itc_team_id("${ITC_TEAM_ID}")
`;

  await fs.writeFile(path.join(fastlaneDir, "Appfile"), appfileContent, "utf-8");
  steps.push("fastlane/Appfile created.");

  // Write Fastfile
  const fastfileContent = `# Fastfile
default_platform(:ios)

platform :ios do
  desc "Upload to App Store"
  lane :release do
    api_key = app_store_connect_api_key(
      key_id: "${IOS_KEY_ID}",
      issuer_id: "${IOS_ISSUER_ID}",
      key_filepath: "${IOS_KEY_FILEPATH}",
      duration: 1200,
      in_house: false
    )

    deliver(
      api_key: api_key,
      skip_metadata: false,
      skip_screenshots: false,
      force: true
    )
  end

  desc "Upload metadata only"
  lane :metadata do
    api_key = app_store_connect_api_key(
      key_id: "${IOS_KEY_ID}",
      issuer_id: "${IOS_ISSUER_ID}",
      key_filepath: "${IOS_KEY_FILEPATH}",
      duration: 1200,
      in_house: false
    )

    deliver(
      api_key: api_key,
      skip_binary_upload: true,
      skip_screenshots: true,
      force: true
    )
  end
end
`;

  const fastfileAndroidContent = `

platform :android do
  desc "Upload to Google Play"
  lane :release do
    upload_to_play_store(
      track: "production",
      json_key: "${ANDROID_JSON_PATH}",
      aab: "../android/app/build/outputs/bundle/release/app-release.aab",
      skip_upload_metadata: false,
      skip_upload_screenshots: false,
      skip_upload_images: false
    )
  end

  desc "Upload to Google Play Internal Testing"
  lane :internal do
    upload_to_play_store(
      track: "internal",
      json_key: "${ANDROID_JSON_PATH}",
      aab: "../android/app/build/outputs/bundle/release/app-release.aab"
    )
  end
end
`;

  await fs.writeFile(
    path.join(fastlaneDir, "Fastfile"),
    fastfileContent + fastfileAndroidContent,
    "utf-8"
  );
  steps.push("fastlane/Fastfile created with iOS and Android lanes.");

  return steps;
}

async function configureAndroid(projectPath: string): Promise<string[]> {
  const steps: string[] = [];

  // Update eas.json submit section for Android
  const easPath = path.join(projectPath, "eas.json");
  if (await fs.pathExists(easPath)) {
    const eas = await fs.readJson(easPath);

    if (!eas.submit) eas.submit = {};
    if (!eas.submit.production) eas.submit.production = {};

    eas.submit.production.android = {
      serviceAccountKeyPath: ANDROID_JSON_PATH,
      track: "production",
    };

    await fs.writeJson(easPath, eas, { spaces: 2 });
    steps.push("eas.json Android submit config updated.");
  }

  return steps;
}

async function configureAdMob(
  projectPath: string,
  iosId?: string,
  androidId?: string
): Promise<string[]> {
  const steps: string[] = [];

  if (!iosId && !androidId) return steps;

  const appJson = await readAppJson(projectPath);

  if (!Array.isArray(appJson.expo.plugins)) {
    appJson.expo.plugins = [];
  }

  const plugins = appJson.expo.plugins as unknown[];

  // Remove existing admob plugin if present
  const filtered = plugins.filter((p) => {
    if (typeof p === "string") return p !== "react-native-google-mobile-ads";
    if (Array.isArray(p)) return p[0] !== "react-native-google-mobile-ads";
    return true;
  });

  const admobConfig: Record<string, string> = {};
  if (iosId) admobConfig.androidAppId = androidId || "";
  if (androidId) admobConfig.androidAppId = androidId;
  if (iosId) admobConfig.iosAppId = iosId;

  filtered.push(["react-native-google-mobile-ads", admobConfig]);

  appJson.expo.plugins = filtered;
  await writeAppJson(projectPath, appJson);

  steps.push(
    `AdMob configured in app.json (iOS: ${iosId || "N/A"}, Android: ${androidId || "N/A"}).`
  );
  steps.push(
    "Note: Run `npx expo install react-native-google-mobile-ads` to install AdMob package."
  );

  return steps;
}

export async function setupStoreConfig(
  input: SetupStoreConfigInput
): Promise<string> {
  const { project_path, platforms, admob_ios_id, admob_android_id } = input;

  const resolvedPath = path.resolve(project_path);

  if (!(await fs.pathExists(resolvedPath))) {
    throw new Error(`Project path does not exist: ${resolvedPath}`);
  }

  if (!platforms || platforms.length === 0) {
    throw new Error('At least one platform must be specified: "ios" or "android".');
  }

  const invalidPlatforms = platforms.filter(
    (p) => p !== "ios" && p !== "android"
  );
  if (invalidPlatforms.length > 0) {
    throw new Error(
      `Invalid platforms: ${invalidPlatforms.join(", ")}. Must be "ios" or "android".`
    );
  }

  const allSteps: string[] = [];

  if (platforms.includes("ios")) {
    const iosSteps = await configureiOS(resolvedPath);
    allSteps.push(...iosSteps);
  }

  if (platforms.includes("android")) {
    const androidSteps = await configureAndroid(resolvedPath);
    allSteps.push(...androidSteps);
  }

  if (admob_ios_id || admob_android_id) {
    const admobSteps = await configureAdMob(
      resolvedPath,
      admob_ios_id,
      admob_android_id
    );
    allSteps.push(...admobSteps);
  }

  const appJson = await readAppJson(resolvedPath);
  const bundleId =
    (appJson.expo.ios as Record<string, string> | undefined)
      ?.bundleIdentifier ||
    (appJson.expo.android as Record<string, string> | undefined)?.package ||
    "N/A";

  const summary = [
    "=== Store Config Setup Complete ===",
    "",
    `Project:    ${resolvedPath}`,
    `Platforms:  ${platforms.join(", ")}`,
    `Bundle ID:  ${bundleId}`,
    ...(admob_ios_id ? [`AdMob iOS:  ${admob_ios_id}`] : []),
    ...(admob_android_id ? [`AdMob Android: ${admob_android_id}`] : []),
    "",
    "Key References:",
    `  iOS API Key:       ${IOS_KEY_FILEPATH}`,
    `  Android JSON:      ${ANDROID_JSON_PATH}`,
    `  Apple Team ID:     ${TEAM_ID}`,
    `  App Store Issuer:  ${IOS_ISSUER_ID}`,
    "",
    "Log:",
    ...allSteps.map((s) => `  - ${s}`),
  ].join("\n");

  return summary;
}
