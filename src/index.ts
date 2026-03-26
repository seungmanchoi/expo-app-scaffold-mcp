#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  type Tool,
} from "@modelcontextprotocol/sdk/types.js";
import { scaffoldApp, type ScaffoldAppInput } from "./tools/scaffold-app.js";
import {
  setupStoreConfig,
  type SetupStoreConfigInput,
} from "./tools/setup-store-config.js";
import { listApps } from "./tools/list-apps.js";

const server = new Server(
  {
    name: "expo-app-scaffold-mcp",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

const TOOLS: Tool[] = [
  {
    name: "scaffold_app",
    description:
      "Scaffolds a new Expo + React Native app from the FSD template. Copies the template, updates app.json, package.json, eas.json, sets up i18n, and initializes a git repo.",
    inputSchema: {
      type: "object",
      properties: {
        app_name: {
          type: "string",
          description:
            'Display name of the app (e.g., "My Cool App"). Used in app.json as the expo name.',
        },
        slug: {
          type: "string",
          description:
            'URL-safe slug for the app (e.g., "my-cool-app"). Used as the directory name under ~/works/ and in app.json slug. Must be lowercase letters, numbers, and hyphens only.',
        },
        bundle_id: {
          type: "string",
          description:
            'Bundle identifier for iOS/Android (e.g., "com.seungmanchoi.mycoolapp"). Defaults to com.seungmanchoi.{slug with hyphens removed}.',
        },
        theme_color: {
          type: "string",
          description:
            'Primary theme color hex code (e.g., "#6366f1"). Defaults to "#6366f1".',
        },
        description: {
          type: "string",
          description: "Short description of the app. Added to package.json.",
        },
        languages: {
          type: "array",
          items: { type: "string" },
          description:
            'Supported language codes for i18n (e.g., ["ko", "en", "ja"]). Defaults to ["ko", "en"]. Creates locale JSON files under src/shared/config/i18n/.',
        },
      },
      required: ["app_name", "slug"],
    },
  },
  {
    name: "setup_store_config",
    description:
      "Configures App Store and Google Play submission settings for an existing Expo project. Sets up fastlane Appfile/Fastfile, updates eas.json submit section, and optionally configures AdMob.",
    inputSchema: {
      type: "object",
      properties: {
        project_path: {
          type: "string",
          description:
            "Absolute path to the Expo project directory (e.g., /Users/seungmanchoi/works/my-app).",
        },
        platforms: {
          type: "array",
          items: {
            type: "string",
            enum: ["ios", "android"],
          },
          description:
            'Platforms to configure. Use ["ios", "android"] for both, or specify one.',
        },
        admob_ios_id: {
          type: "string",
          description:
            'AdMob iOS app ID (e.g., "ca-app-pub-XXXXXXXX~XXXXXXXXXX"). If provided, configures react-native-google-mobile-ads plugin in app.json.',
        },
        admob_android_id: {
          type: "string",
          description:
            'AdMob Android app ID (e.g., "ca-app-pub-XXXXXXXX~XXXXXXXXXX"). If provided, configures react-native-google-mobile-ads plugin in app.json.',
        },
      },
      required: ["project_path", "platforms"],
    },
  },
  {
    name: "list_apps",
    description:
      "Lists all Expo apps found in ~/works/ by scanning for app.json files with expo configuration. Shows app name, slug, bundle ID, version, and path for each app.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
];

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return { tools: TOOLS };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    let result: string;

    switch (name) {
      case "scaffold_app": {
        result = await scaffoldApp(args as unknown as ScaffoldAppInput);
        break;
      }
      case "setup_store_config": {
        result = await setupStoreConfig(
          args as unknown as SetupStoreConfigInput
        );
        break;
      }
      case "list_apps": {
        result = await listApps();
        break;
      }
      default:
        throw new Error(`Unknown tool: ${name}`);
    }

    return {
      content: [
        {
          type: "text",
          text: result,
        },
      ],
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      content: [
        {
          type: "text",
          text: `Error: ${message}`,
        },
      ],
      isError: true,
    };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // Server is now listening on stdio
}

main().catch((err) => {
  console.error("Fatal error starting MCP server:", err);
  process.exit(1);
});
