"use client";

import { useState, useEffect } from "react";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff, Save, Trash2, Loader2, Settings, Zap, Shield, Brain } from "lucide-react";
import { loadAISettings, saveAISettings, clearAISettings, hasAISettings, DEFAULT_AI_BASE_URL } from "@/lib/ai-settings";

interface AISettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const PROVIDER_TEMPLATES: Record<string, { name: string; baseUrl: string; icon: any }> = {
  nvidia: { name: "NVIDIA NIM", baseUrl: "https://integrate.api.nvidia.com/v1", icon: Shield },
  openai: { name: "OpenAI", baseUrl: "https://api.openai.com/v1", icon: Brain },
  anthropic: { name: "Anthropic", baseUrl: "https://api.anthropic.com", icon: Zap },
  custom: { name: "Custom / Local", baseUrl: "", icon: Settings },
};

export function AISettingsDialog({ open, onOpenChange }: AISettingsDialogProps) {
  const { toast } = useToast();
  const [providerType, setProviderType] = useState<string>("nvidia");
  const [providerName, setProviderName] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState(DEFAULT_AI_BASE_URL);
  const [model, setModel] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      const settings = loadAISettings();
      setApiKey(settings.apiKey);
      setBaseUrl(settings.baseUrl);
      setModel(settings.model);
      setError("");
      setSaved(false);
      // Detect provider type from base URL
      if (settings.baseUrl?.includes("api.openai.com")) setProviderType("openai");
      else if (settings.baseUrl?.includes("api.anthropic.com")) setProviderType("anthropic");
      else if (settings.baseUrl?.includes("api.nvidia.com")) setProviderType("nvidia");
      else setProviderType("custom");
    }
  }, [open]);

  const handleSave = async () => {
    setSaving(true);
    setError("");
    try {
      const template = PROVIDER_TEMPLATES[providerType];
      const resolvedBaseUrl = baseUrl || template.baseUrl;
      const resolvedName = providerName || template.name;

      // Try the multi-provider API first
      try {
        const res = await fetch("/api/ai-providers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "add",
            config: {
              id: `provider-${Date.now()}`,
              name: resolvedName,
              type: providerType,
              apiKey: providerType === "custom" && !apiKey ? "" : apiKey,
              baseUrl: resolvedBaseUrl,
              defaultModel: model || undefined,
              enabled: true,
            },
          }),
        });

        if (res.ok) {
          const data = await res.json();
          // Also save legacy settings for buildAIHeaders fallback
          saveAISettings({ apiKey, baseUrl: resolvedBaseUrl, model: model || "" });
          setSaved(true);
          setTimeout(() => setSaved(false), 2000);
          toast({ title: "Provider added", description: `${resolvedName} is now available` });
          return;
        }
      } catch {
        // Fall through to legacy save
      }

      // Fallback: save legacy single-provider settings
      saveAISettings({ apiKey, baseUrl: resolvedBaseUrl, model: model || "" });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setError("Failed to save settings. Check browser storage permissions.");
    } finally {
      setSaving(false);
    }
  };

  const handleClear = () => {
    setError("");
    clearAISettings();
    setApiKey("");
    setBaseUrl(DEFAULT_AI_BASE_URL);
    setModel("");
    setProviderType("nvidia");
    setProviderName("");
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleClose = () => {
    onOpenChange(false);
  };

  const template = PROVIDER_TEMPLATES[providerType];
  const keyRequired = providerType !== "custom";

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>AI Settings</DialogTitle>
          <DialogDescription>
            Configure your AI provider. Keys are stored locally in your browser, never sent to our servers.
            Use "Custom / Local" for local models (Ollama, LM Studio, etc.) or any OpenAI-compatible endpoint.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label htmlFor="providerType">Provider</Label>
            <select
              id="providerType"
              value={providerType}
              onChange={(e) => {
                const v = e.target.value;
                setProviderType(v);
                setBaseUrl(PROVIDER_TEMPLATES[v as keyof typeof PROVIDER_TEMPLATES].baseUrl);
                setProviderName(PROVIDER_TEMPLATES[v as keyof typeof PROVIDER_TEMPLATES].name);
              }}
              className="border border-zinc-300 rounded-md px-3 py-2 text-sm bg-white focus:ring-emerald-500 focus:border-emerald-500 w-[220px]"
            >
              {Object.entries(PROVIDER_TEMPLATES).map(([key]) => (
                <option key={key} value={key}>
                  {PROVIDER_TEMPLATES[key as keyof typeof PROVIDER_TEMPLATES].name}
                </option>
              ))}
            </select>
            <p className="text-xs text-zinc-500">
              {providerType === "custom"
                ? "Any OpenAI-compatible API (local LLMs, proxies, etc.)"
                : providerType === "nvidia"
                ? "NVIDIA Nemotron models via NIM API"
                : providerType === "openai"
                ? "OpenAI GPT models"
                : "Anthropic Claude models"}
            </p>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="providerName">Provider Name</Label>
            <Input
              id="providerName"
              value={providerName}
              onChange={(e) => setProviderName(e.target.value)}
              placeholder={template.name}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="apiKey">API Key</Label>
            <div className="relative">
              <Input
                id="apiKey"
                type={showKey ? "text" : "password"}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={keyRequired ? "sk-... or your provider key" : "optional for local models"}
                className="pr-10"
                autoComplete="off"
                disabled={!keyRequired}
              />
              {keyRequired && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8"
                  onClick={() => setShowKey(!showKey)}
                  aria-label={showKey ? "Hide API key" : "Show API key"}
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              )}
              {!keyRequired && (
                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
                  optional
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-500">
              {keyRequired ? "Your provider API key" : "Leave blank for local models that don't require authentication"}
            </p>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="baseUrl">Base URL</Label>
            <Input
              id="baseUrl"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder={template.baseUrl || "http://localhost:11434/v1"}
            />
            <p className="text-xs text-zinc-500">
              {providerType === "custom"
                ? "e.g., http://localhost:11434/v1 for Ollama or LM Studio"
                : "OpenAI-compatible endpoint"}
            </p>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="model">Model (optional)</Label>
            <Input
              id="model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder={providerType === "custom" ? "e.g., llama3.2, qwen2.5-coder" : "e.g., nvidia/nemotron-3-ultra-550b-a55b"}
            />
            <p className="text-xs text-zinc-500">
              Override model selection. If set, only this model is used (no fallback).
            </p>
          </div>

          {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={handleClear} disabled={saving || !hasAISettings()}>
            <Trash2 className="mr-2 h-4 w-4" />
            Clear
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : saved ? (
              <>
                <Save className="mr-2 h-4 w-4" />
                Saved
              </>
            ) : (
              <>
                <Save className="mr-2 h-4 w-4" />
                Save
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
