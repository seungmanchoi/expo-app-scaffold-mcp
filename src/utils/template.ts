import fs from "fs-extra";
import path from "path";
import { glob } from "glob";

const TEMPLATE_PATH = "/Users/seungmanchoi/works/react-native-fsd-template";
const WORKS_DIR = "/Users/seungmanchoi/works";

export interface ScaffoldOptions {
  appName: string;
  slug: string;
  bundleId: string;
  themeColor: string;
  description: string;
  languages: string[];
}

/**
 * Copies the template directory to target, excluding files that should not be copied.
 */
export async function copyTemplate(targetPath: string): Promise<void> {
  const excludeDirs = new Set([
    "node_modules",
    ".git",
    "dist",
    ".expo",
    "ios",
    "android",
  ]);

  await fs.ensureDir(targetPath);

  const entries = await fs.readdir(TEMPLATE_PATH);

  for (const entry of entries) {
    if (excludeDirs.has(entry)) continue;

    const srcEntry = path.join(TEMPLATE_PATH, entry);
    const destEntry = path.join(targetPath, entry);
    await fs.copy(srcEntry, destEntry, {
      overwrite: true,
      filter: (src) => {
        const relative = path.relative(TEMPLATE_PATH, src);
        const parts = relative.split(path.sep);
        return !parts.some((p) => excludeDirs.has(p));
      },
    });
  }
}

/**
 * Updates app.json with project-specific values.
 */
export async function updateAppJson(
  projectPath: string,
  options: ScaffoldOptions
): Promise<void> {
  const appJsonPath = path.join(projectPath, "app.json");
  const appJson = await fs.readJson(appJsonPath);

  const scheme = options.slug.replace(/-/g, "");

  appJson.expo.name = options.appName;
  appJson.expo.slug = options.slug;
  appJson.expo.scheme = scheme;

  appJson.expo.ios = {
    ...appJson.expo.ios,
    bundleIdentifier: options.bundleId,
    supportsTablet: true,
  };

  appJson.expo.android = {
    ...appJson.expo.android,
    package: options.bundleId,
  };

  // Update splash/background colors to match theme
  if (appJson.expo.splash) {
    appJson.expo.splash.backgroundColor = "#0a0a0a";
  }

  // Update plugins splash config
  if (Array.isArray(appJson.expo.plugins)) {
    appJson.expo.plugins = appJson.expo.plugins.map(
      (plugin: unknown) => {
        if (
          Array.isArray(plugin) &&
          plugin[0] === "expo-splash-screen" &&
          plugin[1]
        ) {
          return [
            plugin[0],
            {
              ...plugin[1],
              backgroundColor: "#0a0a0a",
            },
          ];
        }
        return plugin;
      }
    );
  }

  await fs.writeJson(appJsonPath, appJson, { spaces: 2 });
}

/**
 * Updates package.json with project-specific name and description.
 */
export async function updatePackageJson(
  projectPath: string,
  options: ScaffoldOptions
): Promise<void> {
  const pkgPath = path.join(projectPath, "package.json");
  const pkg = await fs.readJson(pkgPath);

  pkg.name = options.slug;
  if (options.description) {
    pkg.description = options.description;
  }

  await fs.writeJson(pkgPath, pkg, { spaces: 2 });
}

/**
 * Updates eas.json with production API URL and app-specific config.
 */
export async function updateEasJson(
  projectPath: string,
  options: ScaffoldOptions
): Promise<void> {
  const easPath = path.join(projectPath, "eas.json");
  const eas = await fs.readJson(easPath);

  // Update production API URL placeholder
  if (eas.build?.production?.env) {
    eas.build.production.env.API_URL = `https://api.${options.slug}.com/api/v1`;
  }

  // Ensure submit section exists
  if (!eas.submit) {
    eas.submit = {};
  }
  if (!eas.submit.production) {
    eas.submit.production = {};
  }

  await fs.writeJson(easPath, eas, { spaces: 2 });
}

/**
 * Sets up i18n locale files for the specified languages.
 * Creates src/shared/config/i18n/ directory with locale JSON files.
 */
export async function setupI18n(
  projectPath: string,
  languages: string[]
): Promise<void> {
  const i18nDir = path.join(projectPath, "src", "shared", "config", "i18n");
  await fs.ensureDir(i18nDir);

  const defaultMessages: Record<string, Record<string, string>> = {
    ko: {
      "common.ok": "확인",
      "common.cancel": "취소",
      "common.save": "저장",
      "common.delete": "삭제",
      "common.loading": "로딩 중...",
      "common.error": "오류가 발생했습니다",
      "common.retry": "다시 시도",
      "common.back": "뒤로",
    },
    en: {
      "common.ok": "OK",
      "common.cancel": "Cancel",
      "common.save": "Save",
      "common.delete": "Delete",
      "common.loading": "Loading...",
      "common.error": "An error occurred",
      "common.retry": "Retry",
      "common.back": "Back",
    },
    ja: {
      "common.ok": "OK",
      "common.cancel": "キャンセル",
      "common.save": "保存",
      "common.delete": "削除",
      "common.loading": "読み込み中...",
      "common.error": "エラーが発生しました",
      "common.retry": "再試行",
      "common.back": "戻る",
    },
    zh: {
      "common.ok": "确认",
      "common.cancel": "取消",
      "common.save": "保存",
      "common.delete": "删除",
      "common.loading": "加载中...",
      "common.error": "发生错误",
      "common.retry": "重试",
      "common.back": "返回",
    },
  };

  for (const lang of languages) {
    const messages = defaultMessages[lang] || defaultMessages["en"];
    await fs.writeJson(path.join(i18nDir, `${lang}.json`), messages, {
      spaces: 2,
    });
  }

  // Write i18n index config
  const i18nConfig = `import { I18n } from 'i18n-js';
${languages.map((lang) => `import ${lang} from './${lang}.json';`).join("\n")}

const i18n = new I18n({
${languages.map((lang) => `  ${lang},`).join("\n")}
});

i18n.locale = '${languages[0]}';
i18n.enableFallback = true;
i18n.defaultLocale = '${languages[0]}';

export default i18n;
export const t = (key: string, options?: object) => i18n.t(key, options);
`;

  await fs.writeFile(path.join(i18nDir, "index.ts"), i18nConfig, "utf-8");
}

/**
 * Initializes a git repository in the project directory.
 */
export async function initGitRepo(projectPath: string): Promise<void> {
  const { execSync } = await import("child_process");

  execSync("git init", { cwd: projectPath, stdio: "pipe" });
  execSync("git add -A", { cwd: projectPath, stdio: "pipe" });
  execSync(
    `git commit -m "feat: initial commit from react-native-fsd-template"`,
    {
      cwd: projectPath,
      stdio: "pipe",
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: "seungmanchoi",
        GIT_AUTHOR_EMAIL: "blue_eng@hanmail.net",
        GIT_COMMITTER_NAME: "seungmanchoi",
        GIT_COMMITTER_EMAIL: "blue_eng@hanmail.net",
      },
    }
  );
}

/**
 * Returns the default works directory.
 */
export function getWorksDir(): string {
  return WORKS_DIR;
}

/**
 * Returns the template path.
 */
export function getTemplatePath(): string {
  return TEMPLATE_PATH;
}

/**
 * Scans ~/works/ for Expo app projects by looking for app.json with expo config.
 */
export async function scanExpoApps(): Promise<
  Array<{
    name: string;
    slug: string;
    path: string;
    version: string;
    bundleId?: string;
  }>
> {
  const pattern = path.join(WORKS_DIR, "*/app.json");
  const files = await glob(pattern, { nodir: true });

  const apps: Array<{
    name: string;
    slug: string;
    path: string;
    version: string;
    bundleId?: string;
  }> = [];

  for (const file of files) {
    try {
      const json = await fs.readJson(file);
      if (json.expo) {
        const projectPath = path.dirname(file);
        apps.push({
          name: json.expo.name || path.basename(projectPath),
          slug: json.expo.slug || "",
          path: projectPath,
          version: json.expo.version || "1.0.0",
          bundleId:
            json.expo.ios?.bundleIdentifier ||
            json.expo.android?.package ||
            undefined,
        });
      }
    } catch {
      // Skip malformed JSON files
    }
  }

  return apps.sort((a, b) => a.name.localeCompare(b.name));
}
