import { NextRequest, NextResponse } from "next/server";
export const dynamic = "force-static";
import { getProviderRegistry } from "@/lib/ai-providers/registry";
import type { AIProviderConfig } from "@/lib/ai-providers/types";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const registry = getProviderRegistry();
    const providers = registry.getAllProviders().map((p) => {
      const cfg = {
        id: p.id,
        name: p.name,
        type: p.type,
        baseUrl: (p as any).config?.baseUrl,
        enabled: true,
      };
      return {
        id: p.id,
        name: p.name,
        type: p.type,
        models: p.getModels(),
        defaultModel: p.getDefaultModel(),
        available: p.isAvailable(),
        config: cfg,
      };
    });

    const config = registry.getUserConfig();

    return NextResponse.json({
      providers,
      config: {
        defaultProviderId: config.defaultProviderId,
        preferences: config.preferences,
      },
    });
  } catch (err) {
    console.error("ai-providers GET error:", err);
    return NextResponse.json({ error: "Failed to get AI providers" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action: "add" | "update" | "delete" | "set-default" | "test";
      providerId?: string;
      config?: AIProviderConfig;
      modelId?: string;
    };

    const registry = getProviderRegistry();

    switch (body.action) {
      case "add": {
        if (!body.config) {
          return NextResponse.json({ error: "Provider config required" }, { status: 400 });
        }
        if (!body.config.apiKey && body.config.type !== "custom") {
          return NextResponse.json({ error: "API key is required" }, { status: 400 });
        }
        if (!body.config.type) {
          return NextResponse.json({ error: "Provider type is required" }, { status: 400 });
        }

        const provider = registry.registerProviderConfig(body.config);
        return NextResponse.json({
          success: true,
          provider: {
            id: provider.id,
            name: provider.name,
            type: provider.type,
            models: provider.getModels(),
            defaultModel: provider.getDefaultModel(),
            available: provider.isAvailable(),
          },
        });
      }

      case "update": {
        if (!body.providerId) {
          return NextResponse.json({ error: "Provider ID required" }, { status: 400 });
        }
        if (!body.config) {
          return NextResponse.json({ error: "Config required" }, { status: 400 });
        }

        registry.updateConfig(body.providerId, body.config);
        const provider = registry.getProvider(body.providerId);
        if (!provider) {
          return NextResponse.json({ error: "Provider not found" }, { status: 404 });
        }
        return NextResponse.json({
          success: true,
          provider: {
            id: provider.id,
            name: provider.name,
            type: provider.type,
            models: provider.getModels(),
            defaultModel: provider.getDefaultModel(),
            available: provider.isAvailable(),
          },
        });
      }

      case "delete": {
        if (!body.providerId) {
          return NextResponse.json({ error: "Provider ID required" }, { status: 400 });
        }
        registry.unregister(body.providerId);
        return NextResponse.json({ success: true });
      }

      case "set-default": {
        if (!body.providerId) {
          return NextResponse.json({ error: "Provider ID required" }, { status: 400 });
        }
        registry.setDefaultProvider(body.providerId);
        return NextResponse.json({ success: true });
      }

      case "test": {
        if (!body.providerId) {
          return NextResponse.json({ error: "Provider ID required" }, { status: 400 });
        }
        const provider = registry.getProvider(body.providerId);
        if (!provider) {
          return NextResponse.json({ error: "Provider not found" }, { status: 404 });
        }

        if (!provider.isAvailable()) {
          return NextResponse.json(
            { success: false, error: "Provider not available - check configuration" },
            { status: 400 },
          );
        }

        try {
          const result = await provider.chatCompletion({
            messages: [{ role: "user", content: "Reply with 'ok'" }],
            max_tokens: 10,
            temperature: 0,
            timeoutMs: 10_000,
          });
          return NextResponse.json({
            success: true,
            response: result,
            model: provider.getDefaultModel(),
          });
        } catch (err) {
          return NextResponse.json(
            { success: false, error: err instanceof Error ? err.message : "Test failed" },
            { status: 500 },
          );
        }
      }

      default:
        return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }
  } catch (err) {
    console.error("ai-providers POST error:", err);
    return NextResponse.json({ error: "Failed to process request" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = (await req.json()) as { providerId: string; config: Partial<AIProviderConfig> };
    const registry = getProviderRegistry();

    if (!body.providerId || !body.config) {
      return NextResponse.json({ error: "Provider ID and config required" }, { status: 400 });
    }

    registry.updateConfig(body.providerId, body.config);
    const provider = registry.getProvider(body.providerId);
    if (!provider) {
      return NextResponse.json({ error: "Provider not found" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      provider: {
        id: provider.id,
        name: provider.name,
        type: provider.type,
        models: provider.getModels(),
        defaultModel: provider.getDefaultModel(),
        available: provider.isAvailable(),
      },
    });
  } catch (err) {
    console.error("ai-providers PUT error:", err);
    return NextResponse.json({ error: "Failed to update provider" }, { status: 500 });
  }
}