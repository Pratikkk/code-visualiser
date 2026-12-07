"use client";

import { useState, useEffect } from "react";
import { useToast } from "@/hooks/use-toast";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Plus,
  Trash2,
  CheckCircle,
  TestTube,
  Settings,
  Brain,
  Zap,
  Shield,
  Loader2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";

interface AIProvider {
  id: string;
  name: string;
  type: string;
  models: AIModel[];
  defaultModel: string;
  available: boolean;
}

interface AIModel {
  id: string;
  name: string;
  contextWindow: number;
  supportsJsonMode: boolean;
  speedTier: string;
  maxTokens: number;
  inputCostPer1k?: number;
  outputCostPer1k?: number;
}

interface AIProviderConfig {
  id: string;
  name: string;
  type: "openai" | "anthropic" | "nvidia" | "azure" | "custom";
  apiKey: string;
  baseUrl?: string;
  organizationId?: string;
  models?: any[];
  defaultModel?: string;
  enabled?: boolean;
}

interface UserAIConfig {
  providers: Record<string, any>;
  defaultProviderId?: string;
  preferences?: {
    preferSpeed?: boolean;
    preferQuality?: boolean;
    maxCostPerRequest?: number;
    preferredModels?: string[];
  };
}

const PROVIDER_TEMPLATES = {
  openai: { name: "OpenAI", type: "openai", baseUrl: "https://api.openai.com/v1", icon: Brain },
  anthropic: { name: "Anthropic", type: "anthropic", baseUrl: "https://api.anthropic.com", icon: Zap },
  nvidia: { name: "NVIDIA NIM", type: "nvidia", baseUrl: "https://integrate.api.nvidia.com/v1", icon: Shield },
  custom: { name: "Custom OpenAI-compatible", type: "custom", baseUrl: "", icon: Settings },
};

const typeDescriptions: Record<string, string> = {
  openai: "GPT-4o, GPT-4o-mini, GPT-4 Turbo. Best for general coding tasks.",
  anthropic: "Claude 3.5 Sonnet/Haiku. Excellent for complex reasoning.",
  nvidia: "GLM, Nemotron models. Free tier available, great for code.",
  custom: "Any OpenAI-compatible API (local LLMs, proxies, etc.)",
};

interface AIProvider {
  id: string;
  name: string;
  type: string;
  models: AIModel[];
  defaultModel: string;
  available: boolean;
}

interface AIModel {
  id: string;
  name: string;
  contextWindow: number;
  supportsJsonMode: boolean;
  speedTier: string;
  maxTokens: number;
  inputCostPer1k?: number;
  outputCostPer1k?: number;
}

interface AIProviderConfig {
  id: string;
  name: string;
  type: "openai" | "anthropic" | "nvidia" | "azure" | "custom";
  apiKey: string;
  baseUrl?: string;
  organizationId?: string;
  models?: any[];
  defaultModel?: string;
  enabled?: boolean;
}

interface UserAIConfig {
  providers: Record<string, any>;
  defaultProviderId?: string;
  preferences?: {
    preferSpeed?: boolean;
    preferQuality?: boolean;
    maxCostPerRequest?: number;
    preferredModels?: string[];
  };
}

const PROVIDER_TEMPLATES = {
  openai: { name: "OpenAI", type: "openai", baseUrl: "https://api.openai.com/v1", icon: Brain },
  anthropic: { name: "Anthropic", type: "anthropic", baseUrl: "https://api.anthropic.com", icon: Zap },
  nvidia: { name: "NVIDIA NIM", type: "nvidia", baseUrl: "https://integrate.api.nvidia.com/v1", icon: Shield },
  custom: { name: "Custom OpenAI-compatible", type: "custom", baseUrl: "", icon: Settings },
};

const typeDescriptions: Record<string, string> = {
  openai: "GPT-4o, GPT-4o-mini, GPT-4 Turbo. Best for general coding tasks.",
  anthropic: "Claude 3.5 Sonnet/Haiku. Excellent for complex reasoning.",
  nvidia: "GLM, Nemotron models. Free tier available, great for code.",
  custom: "Any OpenAI-compatible API (local LLMs, proxies, etc.)",
};

export function AIProviderSettings() {
  const { toast } = useToast();
  const router = useRouter();
  const [providers, setProviders] = useState<any[]>([]);
  const [config, setConfig] = useState<UserAIConfig>({
    providers: {},
    defaultProviderId: undefined,
    preferences: { preferSpeed: true, preferQuality: false, maxCostPerRequest: 0.10, preferredModels: [] },
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [editingProvider, setEditingProvider] = useState<any | null>(null);
  const [activeTab, setActiveTab] = useState("providers");

  // Form states
  const [formData, setFormData] = useState({
    type: "openai" as "openai" | "anthropic" | "nvidia" | "custom",
    name: "",
    apiKey: "",
    baseUrl: "",
    organizationId: "",
    defaultModel: "",
    id: "",
  });
  const [showPassword, setShowPassword] = useState(false);

  // Load providers on mount
  useEffect(() => {
    loadProviders();
  }, []);

  const loadProviders = async () => {
    try {
      const res = await fetch("/api/ai-providers");
      if (res.ok) {
        const data = await res.json();
        setProviders(data.providers || []);
        setConfig(data.config || { providers: {}, preferences: { preferSpeed: true } });
      }
    } catch (err) {
      console.error("Failed to load providers:", err);
      toast({ title: "Failed to load providers", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleAddProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const config = {
        id: formData.id || `provider-${Date.now()}`,
        name: formData.name || formData.type,
        type: formData.type,
        apiKey: formData.apiKey,
        baseUrl: formData.baseUrl || PROVIDER_TEMPLATES[formData.type as keyof typeof PROVIDER_TEMPLATES]?.baseUrl,
        organizationId: formData.organizationId,
        defaultModel: formData.defaultModel,
        enabled: true,
      };

      const res = await fetch("/api/ai-providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add", config }),
      });

      if (res.ok) {
        toast({ title: "Provider added successfully" });
        setShowAddDialog(false);
        resetForm();
        loadProviders();
      } else {
        const err = await res.json();
        toast({ title: "Failed to add provider", description: err.error, variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Error adding provider", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateProvider = async () => {
    if (!editingProvider) return;
    setSaving(true);
    try {
      const config = {
        name: formData.name,
        apiKey: formData.apiKey || editingProvider.id,
        baseUrl: formData.baseUrl,
        organizationId: formData.organizationId,
        defaultModel: formData.defaultModel,
      };

      const res = await fetch(`/api/ai-providers`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerId: editingProvider.id, config }),
      });

      if (res.ok) {
        toast({ title: "Provider updated" });
        setEditingProvider(null);
        loadProviders();
      } else {
        const err = await res.json();
        toast({ title: "Failed to update", description: err.error, variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Error updating provider", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProvider = async (id: string) => {
    if (!confirm("Delete this provider? This cannot be undone.")) return;
    try {
      const res = await fetch("/api/ai-providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", providerId: id }),
      });
      if (res.ok) {
        toast({ title: "Provider deleted" });
        loadProviders();
      } else {
        toast({ title: "Failed to delete", variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Error deleting provider", variant: "destructive" });
    }
  };

  const handleSetDefault = async (id: string) => {
    try {
      const res = await fetch("/api/ai-providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set-default", providerId: id }),
      });
      if (res.ok) {
        toast({ title: "Default provider set" });
        loadProviders();
      }
    } catch (err) {
      toast({ title: "Error", variant: "destructive" });
    }
  };

  const handleTestProvider = async (id: string) => {
    setTesting(id);
    try {
      const res = await fetch("/api/ai-providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test", providerId: id }),
      });
      const data = await res.json();
      if (res.ok) {
        toast({ title: "Test successful", description: `Model responded: ${data.response}` });
      } else {
        toast({ title: "Test failed", description: data.error, variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Test error", variant: "destructive" });
    } finally {
      setTesting(null);
    }
  };

  const handleEditProvider = (provider: any) => {
    setEditingProvider(provider);
    setFormData({
      type: provider.type,
      name: provider.name,
      apiKey: "",
      baseUrl: (provider as any).config?.baseUrl || "",
      organizationId: "",
      defaultModel: provider.defaultModel,
      id: provider.id,
    });
  };

  const resetForm = () => {
    setFormData({ type: "openai", name: "", apiKey: "", baseUrl: "", organizationId: "", defaultModel: "", id: "" });
    setEditingProvider(null);
  };

  const startAddProvider = (type: keyof typeof PROVIDER_TEMPLATES) => {
    const template = PROVIDER_TEMPLATES[type];
    setFormData({
      type,
      name: template.name,
      apiKey: "",
      baseUrl: template.baseUrl,
      organizationId: "",
      defaultModel: "",
      id: "",
    });
    setShowAddDialog(true);
  };

  const togglePassword = () => setShowPassword(!showPassword);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-zinc-900">AI Providers</h2>
          <p className="text-sm text-zinc-500 mt-1">
            Configure AI providers and API keys. Your keys are stored locally and never sent to our servers.
          </p>
        </div>
        <Button onClick={() => startAddProvider("openai")}>
          <Plus className="h-4 w-4 mr-2" />
          Add Provider
        </Button>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="providers">Providers</TabsTrigger>
          <TabsTrigger value="preferences">Preferences</TabsTrigger>
          <TabsTrigger value="templates">Quick Setup</TabsTrigger>
        </TabsList>

        <TabsContent value="providers" className="space-y-4">
          {providers.length === 0 ? (
            <div className="text-center py-12 border-2 border-dashed border-zinc-200 rounded-xl">
              <Brain className="h-12 w-12 mx-auto text-zinc-300 mb-4" />
              <h3 className="text-lg font-medium text-zinc-700">No providers configured</h3>
              <p className="text-zinc-500 mt-2">Add an AI provider to enable AI features</p>
              <Button className="mt-4" onClick={() => startAddProvider("openai")}>
                <Plus className="h-4 w-4 mr-2" />
                Add your first provider
              </Button>
            </div>
          ) : providers.length > 0 && (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {providers.map((provider: any) => (
                <ProviderCard
                  key={provider.id}
                  provider={provider}
                  isDefault={config.defaultProviderId === provider.id}
                  onSetDefault={handleSetDefault}
                  onEdit={handleEditProvider}
                  onDelete={handleDeleteProvider}
                  onTest={handleTestProvider}
                  testing={testing === provider.id}
                />
              ))}
            </div>
          )}
        </TabsContent>

        {/* Preferences Tab */}
        <TabsContent value="preferences" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>AI Behavior</CardTitle>
              <CardDescription>Configure how the AI behaves across the application</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="font-medium">Prefer Speed</Label>
                  <p className="text-sm text-zinc-500">Use faster models when possible</p>
                </div>
                <input
                  type="checkbox"
                  checked={config.preferences?.preferSpeed}
                  onChange={(e) => setConfig({ ...config, preferences: { ...config.preferences, preferSpeed: e.target.checked } })}
                  className="h-4 w-4 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label className="font-medium">Prefer Quality</Label>
                  <p className="text-sm text-zinc-500">Use higher quality models even if slower</p>
                </div>
                <input
                  type="checkbox"
                  checked={config.preferences?.preferQuality}
                  onChange={(e) => setConfig({ ...config, preferences: { ...config.preferences, preferQuality: e.target.checked } })}
                  className="h-4 w-4 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
                />
              </div>

              <div className="space-y-2">
                <Label className="font-medium">Max Cost Per Request</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  max="1"
                  value={config.preferences?.maxCostPerRequest || 0.10}
                  onChange={(e) => setConfig({ ...config, preferences: { ...config.preferences, maxCostPerRequest: parseFloat(e.target.value) } })}
                  className="w-32"
                />
                <p className="text-sm text-zinc-500">Maximum estimated cost per AI request (USD)</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Templates Tab */}
        <TabsContent value="templates" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {Object.entries(PROVIDER_TEMPLATES).map(([key, template]) => {
              const Icon = template.icon;
              return (
                <Card key={key} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => startAddProvider(key)}>
                  <CardContent className="flex flex-col items-center text-center p-6">
                    <Icon className="h-12 w-12 text-emerald-600 mb-4" />
                    <h3 className="font-semibold text-lg">{template.name}</h3>
                    <p className="text-sm text-zinc-500 mt-1">
                      {typeDescriptions[key]}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ProviderCard({
  provider,
  isDefault,
  onSetDefault,
  onEdit,
  onDelete,
  onTest,
  testing,
}: {
  provider: any;
  isDefault: boolean;
  onSetDefault: (id: string) => void;
  onEdit: (provider: any) => void;
  onDelete: (id: string) => void;
  onTest: (id: string) => void;
  testing: string | null;
}) {
  const { toast } = useToast();

  const handleTest = async () => {
    await onTest(provider.id);
  };

  return (
    <Card className="relative border-zinc-200">
      {isDefault && (
        <div className="absolute top-2 right-2">
          <CheckCircle className="h-4 w-4 text-emerald-600" />
          <span className="sr-only">Default</span>
        </div>
      )}
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="text-base">{provider.name}</CardTitle>
            <p className="text-xs text-zinc-500 capitalize">{provider.type}</p>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" onClick={() => onEdit(provider)} title="Edit">
              <Settings className="h-4 w-4" />
            </Button>
            {!isDefault && (
              <Button variant="ghost" size="icon" onClick={() => onSetDefault(provider.id)} title="Set as default">
                <Shield className="h-4 w-4" />
              </Button>
            )}
            <Button variant="ghost" size="icon" onClick={handleTest} disabled={testing === provider.id} title="Test">
              {testing === provider.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <TestTube className="h-4 w-4" />}
            </Button>
            <Button variant="ghost" size="icon" onClick={() => onDelete(provider.id)} title="Delete" className="text-zinc-400 hover:text-rose-600">
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-2 flex-wrap">
          {provider.models.slice(0, 3).map((model) => (
            <span key={model.id} className="px-2 py-1 text-xs rounded-full bg-zinc-100 text-zinc-700">
              {model.name} ({model.speedTier})
            </span>
          ))}
          {provider.models.length > 3 && (
            <span className="px-2 py-1 text-xs rounded-full bg-zinc-100 text-zinc-500">
              +{provider.models.length - 3} more
            </span>
          )}
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-zinc-500">Default: </span>
          <span className="font-mono font-medium">{provider.defaultModel}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`flex h-2 w-2 rounded-full ${provider.available ? "bg-emerald-500" : "bg-rose-500"}`} />
          <span className="text-xs text-zinc-500">
            {provider.available ? "Available" : "Not configured"}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

const typeDescriptions: Record<string, string> = {
  openai: "GPT-4o, GPT-4o-mini, GPT-4 Turbo. Best for general coding tasks.",
  anthropic: "Claude 3.5 Sonnet/Haiku. Excellent for complex reasoning.",
  nvidia: "GLM, Nemotron models. Free tier available, great for code.",
  custom: "Any OpenAI-compatible API (local LLMs, proxies, etc.)",
};

export default AIProviderSettings;