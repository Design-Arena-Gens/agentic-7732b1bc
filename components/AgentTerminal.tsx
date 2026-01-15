"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { bootstrapContext, createKernel } from "@/lib/kernel";
import { getBuiltinPlugins } from "@/lib/plugins";
import type { CommandResult, KernelContext, MemoryEntry, PluginState, TranscriptEntry } from "@/lib/types";
import { createId, timestamp } from "@/lib/utils";

const STORAGE = {
  memory: "agentic-cli-memory",
  config: "agentic-cli-config",
  plugins: "agentic-cli-plugins"
};

type SerializablePlugins = Record<string, { active: boolean; lastUsedAt: string | null; installedAt: string }>; 

export function AgentTerminal(): JSX.Element {
  const builtinPlugins = useMemo(() => getBuiltinPlugins(), []);
  const [memory, setMemory] = useState<MemoryEntry[]>(bootstrapContext().memory);
  const [config, setConfig] = useState<KernelContext["config"]>(bootstrapContext().config);
  const [plugins, setPlugins] = useState<Record<string, PluginState>>(builtinPlugins);
  const [history, setHistory] = useState<TranscriptEntry[]>([]);
  const [input, setInput] = useState("");
  const [processing, setProcessing] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const storedMemory = window.localStorage.getItem(STORAGE.memory);
      if (storedMemory) {
        const parsed: MemoryEntry[] = JSON.parse(storedMemory);
        setMemory(parsed);
      }
    } catch (error) {
      console.warn("Failed to load memory store", error);
    }

    try {
      const storedConfig = window.localStorage.getItem(STORAGE.config);
      if (storedConfig) {
        const parsed = JSON.parse(storedConfig) as KernelContext["config"];
        setConfig(parsed);
      }
    } catch (error) {
      console.warn("Failed to load configuration", error);
    }

    try {
      const storedPlugins = window.localStorage.getItem(STORAGE.plugins);
      if (storedPlugins) {
        const parsed = JSON.parse(storedPlugins) as SerializablePlugins;
        const next = { ...builtinPlugins };
        Object.keys(next).forEach((slug) => {
          if (parsed[slug]) {
            next[slug] = {
              ...next[slug],
              active: parsed[slug].active,
              lastUsedAt: parsed[slug].lastUsedAt,
              installedAt: parsed[slug].installedAt || next[slug].installedAt
            };
          }
        });
        setPlugins(next);
      }
    } catch (error) {
      console.warn("Failed to load plugins", error);
    }

    setHydrated(true);
  }, [builtinPlugins]);

  const persistMemory = useCallback(
    (entries: MemoryEntry[]) => {
      if (!hydrated || typeof window === "undefined") return;
      window.localStorage.setItem(STORAGE.memory, JSON.stringify(entries));
    },
    [hydrated]
  );

  const persistConfig = useCallback(
    (value: KernelContext["config"]) => {
      if (!hydrated || typeof window === "undefined") return;
      window.localStorage.setItem(STORAGE.config, JSON.stringify(value));
    },
    [hydrated]
  );

  const persistPlugins = useCallback(
    (value: Record<string, PluginState>) => {
      if (!hydrated || typeof window === "undefined") return;
      const serializable = Object.keys(value).reduce<SerializablePlugins>((acc, slug) => {
        acc[slug] = {
          active: value[slug].active,
          lastUsedAt: value[slug].lastUsedAt,
          installedAt: value[slug].installedAt
        };
        return acc;
      }, {});
      window.localStorage.setItem(STORAGE.plugins, JSON.stringify(serializable));
    },
    [hydrated]
  );

  const updateMemory = useCallback(
    (next: MemoryEntry[]) => {
      setMemory(next);
      persistMemory(next);
    },
    [persistMemory]
  );

  const updateConfig = useCallback(
    (next: KernelContext["config"]) => {
      setConfig(next);
      persistConfig(next);
    },
    [persistConfig]
  );

  const updatePlugins = useCallback(
    (next: Record<string, PluginState>) => {
      setPlugins(next);
      persistPlugins(next);
    },
    [persistPlugins]
  );

  const getContext = useCallback<() => KernelContext>(
    () => ({ memory, config, plugins }),
    [memory, config, plugins]
  );

  const kernel = useMemo(
    () =>
      createKernel(getContext, {
        updateMemory,
        updateConfig,
        updatePlugins
      }),
    [getContext, updateMemory, updateConfig, updatePlugins]
  );

  useEffect(() => {
    if (!viewportRef.current) return;
    viewportRef.current.scrollTop = viewportRef.current.scrollHeight;
  }, [history]);

  const pushHistory = useCallback(
    (command: string, result: CommandResult) => {
      setHistory((prev) => [
        ...prev,
        {
          id: createId("cmd"),
          command,
          issuedAt: timestamp(),
          result
        }
      ]);
    },
    []
  );

  const handleSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const current = input.trim();
      if (!current) return;
      if (current === "clear") {
        setHistory([]);
        setInput("");
        return;
      }
      setProcessing(true);
      try {
        const result = await kernel(current);
        pushHistory(current, result);
      } catch (error) {
        const failure: CommandResult = {
          status: "error",
          messages: ["Kernel failure", error instanceof Error ? error.message : String(error)]
        };
        pushHistory(current, failure);
      } finally {
        setProcessing(false);
        setInput("");
      }
    },
    [input, kernel, pushHistory]
  );

  const activePlugins = useMemo(() => Object.values(plugins).filter((state) => state.active), [plugins]);

  return (
    <div className="flex min-h-screen flex-col gap-6 px-4 py-10 sm:px-8">
      <header className="mx-auto w-full max-w-4xl rounded-lg border border-neutral-800 bg-neutral-950/60 p-6 shadow-lg shadow-sky-900/10">
        <h1 className="text-xl font-semibold text-sky-300">Agentic CLI Console</h1>
        <p className="mt-2 text-sm text-neutral-400">
          Modular command interface with planning, plugins, secure configuration, and long-term memory.
        </p>
        <div className="mt-4 grid gap-2 text-xs text-neutral-400 sm:grid-cols-3">
          <div className="rounded border border-neutral-800 bg-neutral-950/70 p-3">
            <div className="text-neutral-500">Active plugins</div>
            <div className="mt-1 text-neutral-200">{activePlugins.length}</div>
          </div>
          <div className="rounded border border-neutral-800 bg-neutral-950/70 p-3">
            <div className="text-neutral-500">Memory entries</div>
            <div className="mt-1 text-neutral-200">{memory.length}</div>
          </div>
          <div className="rounded border border-neutral-800 bg-neutral-950/70 p-3">
            <div className="text-neutral-500">Config keys</div>
            <div className="mt-1 text-neutral-200">
              {Object.keys(config.public).length + Object.keys(config.secure).length}
            </div>
          </div>
        </div>
      </header>

      <section className="mx-auto flex w-full max-w-4xl flex-1 flex-col overflow-hidden rounded-lg border border-neutral-800 bg-neutral-950/70">
        <div ref={viewportRef} className="flex-1 overflow-y-auto px-6 py-6">
          {history.length === 0 && (
            <div className="text-sm text-neutral-500">
              Type <span className="text-sky-400">help</span> to explore available commands.
            </div>
          )}
          {history.map((entry) => (
            <div key={entry.id} className="mb-6">
              <div className="flex items-baseline gap-2 text-sm">
                <span className="text-sky-500">$</span>
                <span className="text-neutral-200">{entry.command}</span>
                <span className="text-[10px] uppercase text-neutral-500">{new Date(entry.issuedAt).toLocaleTimeString()}</span>
              </div>
              <div className="mt-2 space-y-1 text-xs text-neutral-300">
                {entry.result.messages.map((message, index) => (
                  <pre key={index} className="whitespace-pre-wrap text-neutral-300">
                    {message}
                  </pre>
                ))}
              </div>
            </div>
          ))}
        </div>
        <form onSubmit={handleSubmit} className="border-t border-neutral-900 bg-black/60 px-6 py-4">
          <div className="flex items-center gap-3 text-sm text-neutral-400">
            <span className="text-sky-500">$</span>
            <input
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={processing ? "Processing..." : "Enter a command"}
              className="w-full bg-transparent outline-none placeholder:text-neutral-600"
              disabled={processing}
              autoComplete="off"
            />
          </div>
        </form>
      </section>
    </div>
  );
}
