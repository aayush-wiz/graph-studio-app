"use client";

import React from "react";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import {
  useNodesState,
  type Node as FlowNode,
  type NodeMouseHandler,
  type OnNodesChange,
} from "@xyflow/react";
import {
  Bookmark,
  Copy,
  Layers,
  Loader2,
  LogOut,
  RefreshCw,
  Sparkles,
  Trash2,
  ChevronDown,
  Download,
  ArrowUpRight,
} from "lucide-react";
import { ThemeToggle } from "../theme-toggle";
import type { PlotlyHTMLElement } from "plotly.js-basic-dist";

import {
  createAnimationPreset,
  createGraph,
  deleteAnimationPreset,
  deleteGraph,
  ensureProject,
  fetchAnimationPresets,
  fetchGraphs,
  fetchModels,
  fetchSessionHistory,
  generateGraph,
  updateGraph,
} from "../../lib/api";
import type {
  AnimationPreset,
  AnimationPresetCreate,
  Graph,
  GraphGenerationResponse,
  ModelInfo,
  PlotlyFigure,
  SessionEvent,
} from "../../types/api";
import { useAuth } from "../providers/auth-provider";
import { GraphViewer } from "./graph-viewer";
import {
  ChatPanel,
  SIZE_PRESETS,
  type PlotControlsPayload,
  type SizePreset,
} from "./chat-panel";
import type { PromptFormValues } from "./prompt-form";
import {
  PlotCanvas,
  type PlotNodeData,
  type PlotTemplate,
  type PlotVisualChanges,
} from "./plot-canvas";
import { buildChartAnimationConfigFromPreset } from "../../lib/animation-utils";
import type { AnimationTarget } from "../../lib/chart-animations";

interface EditorState {
  title: string;
  description: string;
  chartType: string;
  model: string;
  prompt: string;
  payload: PlotlyFigure | null;
  animationConfig: Record<string, unknown> | null;
}

const DEFAULT_EDITOR_STATE: EditorState = {
  title: "Untitled Visualization",
  description: "",
  chartType: "custom",
  model: "",
  prompt: "",
  payload: null,
  animationConfig: null,
};

const easingMap: Record<string, string | number[]> = {
  linear: "linear",
  ease: "easeInOut",
  easeInOut: "easeInOut",
  easeIn: "easeIn",
  easeOut: "easeOut",
};

type AnimationCssDefinition = {
  keyframes: string;
  style: React.CSSProperties;
  styleText: string;
};

const camelToKebab = (value: string) =>
  value.replace(/[A-Z]/g, (match) => `-${match.toLowerCase()}`);

const styleObjectToText = (style: React.CSSProperties): string =>
  Object.entries(style)
    .filter(([, val]) => val !== undefined && val !== null)
    .map(([key, val]) => `${camelToKebab(key)}:${val}`)
    .join(";");

const buildAnimationCssFromPreset = (
  preset: AnimationPreset | null,
  seed?: string
): AnimationCssDefinition | null => {
  if (!preset) return null;
  const properties = preset.properties ?? {};
  const duration =
    typeof properties.duration === "number" ? properties.duration : 2000;
  const easing =
    typeof properties.easing === "string"
      ? (easingMap[properties.easing] as string | number[]) ?? "ease-in-out"
      : "ease-in-out";
  const easingCss = typeof easing === "string" ? easing : "ease-in-out";
  const loop =
    typeof (properties as any).loop === "boolean"
      ? (properties as any).loop
      : true;
  const transformOrigin =
    typeof (properties as any).transformOrigin === "string"
      ? (properties as any).transformOrigin
      : undefined;
  const seedFragment = seed
    ? seed.replace(/[^a-z0-9]/gi, "")
    : Math.random().toString(36).slice(2, 8);
  const keyframeName = `graphstudio_anim_${preset.id.replace(
    /[^a-z0-9]/gi,
    ""
  )}_${seedFragment}`;

  let keyframesBody = "";
  let animationDirection: React.CSSProperties["animationDirection"] =
    properties.direction ? "alternate" : "normal";

  if (Array.isArray(properties.keyframes) && properties.keyframes.length >= 2) {
    const total = properties.keyframes.length - 1;
    keyframesBody = properties.keyframes
      .map((frame, index) => {
        const pct = Math.round((index / total) * 100);
        const rules: string[] = [];
        const transforms: string[] = [];
        if (typeof frame.scale === "number")
          transforms.push(`scale(${frame.scale})`);
        if (typeof frame.x === "number")
          transforms.push(`translateX(${frame.x}px)`);
        if (typeof frame.y === "number")
          transforms.push(`translateY(${frame.y}px)`);
        if (typeof frame.rotate === "number")
          transforms.push(`rotate(${frame.rotate}deg)`);
        if (transforms.length) rules.push(`transform:${transforms.join(" ")};`);
        if (typeof frame.opacity === "number")
          rules.push(`opacity:${Math.min(Math.max(frame.opacity, 0), 1)};`);
        if (!rules.length) rules.push("transform:scale(1); opacity:1;");
        return `${pct}% { ${rules.join(" ")} }`;
      })
      .join("\n");
  } else if (properties.direction === "x" || properties.direction === "y") {
    const axis = properties.direction === "x" ? "X" : "Y";
    const offset =
      typeof properties.offset === "number"
        ? properties.offset
        : properties.direction === "x"
        ? 120
        : 80;
    animationDirection = "alternate";
    keyframesBody = `
0% { transform: translate${axis}(${offset}px); opacity: 0; }
50% { transform: translate${axis}(0px); opacity: 1; }
100% { transform: translate${axis}(-${offset}px); opacity: 0; }`.trim();
  } else if (
    Array.isArray(properties.colorCycle) &&
    properties.colorCycle.length === 2
  ) {
    const [start, end] = properties.colorCycle as number[];
    keyframesBody = `
0% { filter: brightness(${start}); }
50% { filter: brightness(${end}); }
100% { filter: brightness(${start}); }`.trim();
  } else {
    animationDirection = "alternate";
    keyframesBody = `
0% { transform: scale(0.94); opacity: 0.7; }
50% { transform: scale(1.05); opacity: 1; }
100% { transform: scale(0.94); opacity: 0.7; }`.trim();
  }

  // Special case: line draw effect
  if ((properties as any).lineDraw) {
    keyframesBody =
      `\n0% { stroke-dashoffset: 1000; opacity: 0.5; }\n100% { stroke-dashoffset: 0; opacity: 1; }`.trim();
  }

  const keyframes = `@keyframes ${keyframeName} {\n${keyframesBody}\n}`;
  const style: React.CSSProperties = {
    animationName: keyframeName,
    animationDuration: `${duration}ms`,
    animationTimingFunction: easingCss,
    animationIterationCount: loop ? "infinite" : 1,
    animationDirection,
    ...(transformOrigin ? { transformOrigin } : {}),
  };

  return {
    keyframes,
    style,
    styleText: `${styleObjectToText(style)}${
      (properties as any).lineDraw
        ? ";stroke-dasharray:1000;stroke-dashoffset:1000"
        : ""
    }`,
  };
};

const resolveAnimationTarget = (
  chartType: string | null | undefined
): AnimationTarget => {
  const normalized = (chartType ?? "").toLowerCase();
  if (
    normalized.includes("bar") ||
    normalized.includes("column") ||
    normalized.includes("waterfall") ||
    normalized.includes("funnel") ||
    normalized.includes("pyramid") ||
    normalized.includes("histogram") ||
    normalized.includes("bell")
  ) {
    return "bars";
  }
  if (
    normalized.includes("pie") ||
    normalized.includes("donut") ||
    normalized.includes("doughnut") ||
    normalized.includes("gauge") ||
    normalized.includes("slice")
  ) {
    return "slices";
  }
  if (
    normalized.includes("heat") ||
    normalized.includes("treemap") ||
    normalized.includes("tree") ||
    normalized.includes("sunburst") ||
    normalized.includes("map")
  ) {
    return "cells";
  }
  if (
    normalized.includes("line") ||
    normalized.includes("spline") ||
    normalized.includes("area") ||
    normalized.includes("stream") ||
    normalized.includes("timeline")
  ) {
    return "lines";
  }
  return "points";
};

export const GraphDashboard = () => {
  const { user, token, loading: authLoading, signOut } = useAuth();

  const [models, setModels] = useState<ModelInfo[]>([]);
  const [graphs, setGraphs] = useState<Graph[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [presets, setPresets] = useState<AnimationPreset[]>([]);
  const [history, setHistory] = useState<SessionEvent[]>([]);

  const [selectedModel, setSelectedModel] = useState<string | null>(null);
  const [selectedGraphId, setSelectedGraphId] = useState<string | null>(null);
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);

  const [editor, setEditor] = useState<EditorState>(DEFAULT_EDITOR_STATE);
  const [generationSummary, setGenerationSummary] = useState<string | null>(
    null
  );
  const [graphElement, setGraphElement] = useState<PlotlyHTMLElement | null>(
    null
  );

  const [modelsLoading, setModelsLoading] = useState(false);
  const [graphsLoading, setGraphsLoading] = useState(false);
  const [presetsLoading, setPresetsLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  const [nodeAnimations, setNodeAnimations] = useState<Record<string, string>>(
    {}
  );
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activePlotControls, setActivePlotControls] =
    useState<PlotControlsPayload | null>(null);

  // Header-level session controls mirror ChatPanel's sessions
  const [headerSessions, setHeaderSessions] = useState<
    Array<{ id: string; name: string; updatedAt: number }>
  >([]);
  const [headerActiveSessionId, setHeaderActiveSessionId] = useState<
    string | null
  >(null);
  const [headerSessionMenuOpen, setHeaderSessionMenuOpen] = useState(false);
  const headerSessionButtonRef = React.useRef<HTMLButtonElement | null>(null);
  const headerSessionMenuRef = React.useRef<HTMLDivElement | null>(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userButtonRef = useRef<HTMLButtonElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const animationMenuRef = useRef<HTMLDivElement | null>(null);
  const animationButtonRef = useRef<HTMLButtonElement | null>(null);
  const downloadMenuRef = useRef<HTMLDivElement | null>(null);
  const downloadButtonRef = useRef<HTMLButtonElement | null>(null);
  const [animationMenuOpen, setAnimationMenuOpen] = useState(false);
  const [animationDropdownOpen, setAnimationDropdownOpen] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);

  useEffect(() => {
    const onSessions = (e: Event) => {
      const ce = e as CustomEvent<{
        sessions: Array<{ id: string; name: string; updatedAt: number }>;
        activeSessionId: string;
      }>;
      if (ce.detail?.sessions) setHeaderSessions(ce.detail.sessions);
      if (ce.detail?.activeSessionId)
        setHeaderActiveSessionId(ce.detail.activeSessionId);
    };
    const onDocClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (
        headerSessionMenuRef.current?.contains(target) ||
        headerSessionButtonRef.current?.contains(target)
      )
        return;
      setHeaderSessionMenuOpen(false);
    };
    window.addEventListener(
      "graphstudio:sessions",
      onSessions as EventListener
    );
    document.addEventListener("mousedown", onDocClick);
    // Ask ChatPanel to broadcast current sessions on mount
    window.dispatchEvent(new CustomEvent("graphstudio:request-sessions"));
    return () => {
      window.removeEventListener(
        "graphstudio:sessions",
        onSessions as EventListener
      );
      document.removeEventListener("mousedown", onDocClick);
    };
  }, []);

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (
        animationMenuOpen &&
        animationMenuRef.current &&
        !animationMenuRef.current.contains(target) &&
        !animationButtonRef.current?.contains(target)
      ) {
        setAnimationMenuOpen(false);
      }
      if (
        downloadMenuOpen &&
        downloadMenuRef.current &&
        !downloadMenuRef.current.contains(target) &&
        !downloadButtonRef.current?.contains(target)
      ) {
        setDownloadMenuOpen(false);
      }
      if (
        userMenuOpen &&
        userMenuRef.current &&
        !userMenuRef.current.contains(target) &&
        !userButtonRef.current?.contains(target)
      ) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [animationMenuOpen, downloadMenuOpen, userMenuOpen]);

  const setActiveSessionGlobally = (sessionId: string) => {
    window.dispatchEvent(
      new CustomEvent("graphstudio:set-active-session", {
        detail: { sessionId },
      })
    );
    setHeaderActiveSessionId(sessionId);
    setHeaderSessionMenuOpen(false);
  };

  // Preferred OpenRouter model identifier to always include and prefer by default
  const PREFERRED_MODEL_ID = "openai/gpt-4o";

  const filterModels = useCallback((list: ModelInfo[]): ModelInfo[] => {
    const blockedKeywords = [
      "image",
      "vision",
      "img",
      "photo",
      "audio",
      "speech",
    ];
    const weightFor = (model: ModelInfo) => {
      const provider = (model.provider ?? "").toLowerCase();
      const id = model.id.toLowerCase();
      if (provider.includes("moonshot") || id.includes("moonshot")) return 0;
      if (provider.includes("anthropic") || id.includes("claude")) return 1;
      if (provider.includes("openai") || id.includes("gpt")) return 2;
      return 3;
    };
    let filtered = list
      .filter((model) => {
        const provider = (model.provider ?? "").toLowerCase();
        const id = model.id.toLowerCase();
        const name = (model.name ?? "").toLowerCase();
        const matches = (keywords: string[]) =>
          keywords.some(
            (keyword) =>
              provider.includes(keyword) ||
              id.includes(keyword) ||
              name.includes(keyword)
          );

        const isMoonshot = matches(["moonshot"]);
        const isClaude = matches(["claude", "anthropic"]);
        const isOpenAI = matches(["openai", "chatgpt", "gpt"]);
        const isGemini = matches(["gemini", "google"]);

        if (!(isMoonshot || isClaude || isOpenAI || isGemini)) {
          return false;
        }

        if (
          (isOpenAI || isGemini) &&
          blockedKeywords.some(
            (keyword) => id.includes(keyword) || name.includes(keyword)
          )
        ) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        const orderComparison = weightFor(a) - weightFor(b);
        if (orderComparison !== 0) return orderComparison;
        return (a.name ?? a.id).localeCompare(b.name ?? b.id);
      });

    // Ensure GPT-4o is always present in the list
    const hasPreferred = filtered.some(
      (m) => m.id.toLowerCase() === PREFERRED_MODEL_ID.toLowerCase()
    );
    if (!hasPreferred) {
      filtered = [
        {
          id: PREFERRED_MODEL_ID,
          name: "GPT-4o",
          provider: "OpenAI",
          description: "OpenAI Omni model via OpenRouter",
        },
        ...filtered,
      ];
    }

    return filtered;
  }, []);

  const selectedAnimationPreset = useMemo(
    () => presets.find((preset) => preset.id === selectedPresetId) ?? null,
    [presets, selectedPresetId]
  );

  // Inline presets from animation.md (UI-only, CSS-based approximations)
  const getDocAnimationPresets = useCallback(
    (kind: PlotControlsPayload["dataSummary"]["kind"]): AnimationPreset[] => {
      const base: AnimationPreset[] = [];

      // Timeline Reveal – approximates a left-to-right reveal for lines/points
      base.push({
        id: "doc-timeline-reveal",
        name: "Timeline Reveal",
        description: "Progressive reveal from left to right.",
        category: "featured",
        properties: {
          duration: 1400,
          easing: "easeOut",
          loop: false,
          transformOrigin: "left center",
          keyframes: [
            { x: -120, opacity: 0 },
            { x: 0, opacity: 1 },
          ],
        },
      });

      // Line Draw – draws line paths using stroke dash trick
      base.push({
        id: "doc-line-draw",
        name: "Line Draw",
        description: "Simulated path drawing for line charts.",
        category: "featured",
        properties: {
          duration: 1200,
          easing: "easeInOut",
          loop: false,
          lineDraw: true,
        },
      });

      // Series Stagger – defer-like stagger between series
      base.push({
        id: "doc-series-stagger",
        name: "Series Stagger",
        description: "Stagger series animations for layered reveal.",
        category: "doc",
        properties: {
          duration: 900,
          easing: "easeOut",
          loop: false,
          keyframes: [{ opacity: 0 }, { opacity: 1 }],
          staggerMs: 180,
        },
      });

      // Point Pop – emphasis points
      base.push({
        id: "doc-point-pop",
        name: "Point Pop",
        description: "Pop points with a brief scale up.",
        category: "doc",
        properties: {
          duration: 800,
          easing: "easeOut",
          loop: false,
          transformOrigin: "center",
          keyframes: [
            { scale: 0.85, opacity: 0.85 },
            { scale: 1.08, opacity: 1 },
            { scale: 1.0, opacity: 1 },
          ],
        },
      });

      // Point Fade-In – subtle appearance
      base.push({
        id: "doc-point-fade-in",
        name: "Point Fade-In",
        description: "Fade points in smoothly.",
        category: "doc",
        properties: {
          duration: 900,
          easing: "easeInOut",
          loop: false,
          keyframes: [{ opacity: 0 }, { opacity: 1 }],
        },
      });

      if (kind === "bar") {
        // Chart Race – CSS-only approximation using vertical drift and stagger
        base.push({
          id: "doc-bar-race",
          name: "Chart Race",
          description: "Staggered drift to simulate racing motion.",
          category: "featured",
          properties: {
            duration: 1200,
            easing: "easeInOut",
            loop: true,
            keyframes: [
              { y: 16, opacity: 0.85 },
              { y: -12, opacity: 1 },
              { y: 0, opacity: 0.92 },
            ],
            staggerMs: 160,
          },
        });

        // Slide In – bars entering from left
        base.push({
          id: "doc-bar-slide-in",
          name: "Slide In",
          description: "Bars slide in from the left.",
          category: "doc",
          properties: {
            duration: 1000,
            easing: "easeOut",
            loop: false,
            transformOrigin: "left center",
            keyframes: [
              { x: -80, opacity: 0 },
              { x: 0, opacity: 1 },
            ],
          },
        });

        // Bounce – playful y-axis bounce
        base.push({
          id: "doc-bar-bounce",
          name: "Bounce",
          description: "Playful bounce along the y-axis.",
          category: "doc",
          properties: {
            duration: 1100,
            easing: "easeInOut",
            loop: true,
            keyframes: [{ y: -8 }, { y: 10 }, { y: 0 }],
          },
        });

        // Grow – quick scale up and settle
        base.push({
          id: "doc-bar-grow",
          name: "Grow",
          description: "Scale up then settle slightly.",
          category: "doc",
          properties: {
            duration: 900,
            easing: "easeOut",
            loop: false,
            transformOrigin: "left bottom",
            keyframes: [
              { scaleX: 0.85, opacity: 0.85 },
              { scaleX: 1.05, opacity: 1 },
              { scaleX: 1.0, opacity: 1 },
            ],
          },
        });

        // Wiggle – small rotational wiggle
        base.push({
          id: "doc-bar-wiggle",
          name: "Wiggle",
          description: "Small rotational wiggle.",
          category: "doc",
          properties: {
            duration: 1400,
            easing: "easeInOut",
            loop: true,
            transformOrigin: "left center",
            keyframes: [{ rotate: -2 }, { rotate: 2 }, { rotate: 0 }],
          },
        });

        // Glow – brightness cycle
        base.push({
          id: "doc-bar-glow",
          name: "Glow Cycle",
          description: "Cycle brightness for emphasis.",
          category: "doc",
          properties: {
            duration: 1600,
            easing: "easeInOut",
            loop: true,
            colorCycle: [0.95, 1.2, 1.0],
          },
        });

        // Fall Down – enter from above
        base.push({
          id: "doc-bar-fall",
          name: "Fall Down",
          description: "Bars drop in from above.",
          category: "doc",
          properties: {
            duration: 900,
            easing: "easeOut",
            loop: false,
            keyframes: [
              { y: -40, opacity: 0 },
              { y: 0, opacity: 1 },
            ],
          },
        });
      }

      if (kind === "pie") {
        // Lottery Spin – rotate each slice in place
        base.push({
          id: "doc-pie-lottery-spin",
          name: "Lottery Spin",
          description: "Rotates slices to mimic a wheel spin.",
          category: "featured",
          properties: {
            duration: 2000,
            easing: "easeInOut",
            loop: true,
            transformOrigin: "center center",
            keyframes: [
              { rotate: 0, opacity: 1 },
              { rotate: 180, opacity: 1 },
              { rotate: 360, opacity: 1 },
            ],
          },
        });

        // Slice Pop – scale slices
        base.push({
          id: "doc-pie-pop",
          name: "Slice Pop",
          description: "Slices pop slightly to focus.",
          category: "doc",
          properties: {
            duration: 900,
            easing: "easeOut",
            loop: true,
            transformOrigin: "center",
            keyframes: [{ scale: 0.95 }, { scale: 1.08 }, { scale: 1.0 }],
          },
        });

        // Wobble – small rotational wobble
        base.push({
          id: "doc-pie-wobble",
          name: "Wobble",
          description: "Slices wobble with small rotation.",
          category: "doc",
          properties: {
            duration: 1400,
            easing: "easeInOut",
            loop: true,
            transformOrigin: "center",
            keyframes: [{ rotate: -3 }, { rotate: 3 }, { rotate: 0 }],
          },
        });

        // Breathe – subtle scale breathing
        base.push({
          id: "doc-pie-breathe",
          name: "Breathe",
          description: "Subtle in-place scale breathing.",
          category: "doc",
          properties: {
            duration: 1600,
            easing: "easeInOut",
            loop: true,
            transformOrigin: "center",
            keyframes: [{ scale: 0.97 }, { scale: 1.03 }, { scale: 1.0 }],
          },
        });

        // Reveal – opacity-only reveal
        base.push({
          id: "doc-pie-reveal",
          name: "Slice Reveal",
          description: "Fade slices in.",
          category: "doc",
          properties: {
            duration: 900,
            easing: "easeOut",
            loop: false,
            keyframes: [{ opacity: 0 }, { opacity: 1 }],
          },
        });

        // Sweep – rotate with pauses
        base.push({
          id: "doc-pie-sweep",
          name: "Sweep",
          description: "Gentle 360° sweep.",
          category: "doc",
          properties: {
            duration: 2600,
            easing: "easeInOut",
            loop: true,
            transformOrigin: "center",
            keyframes: [{ rotate: 0 }, { rotate: 180 }, { rotate: 360 }],
          },
        });
      }

      if (kind === "heatmap") {
        // Glow – brightness cycle for cells
        base.push({
          id: "doc-heatmap-glow",
          name: "Glow Cycle",
          description: "Cell brightness cycle.",
          category: "doc",
          properties: {
            duration: 1600,
            easing: "easeInOut",
            loop: true,
            colorCycle: [0.9, 1.15, 1.0],
          },
        });

        // Wave X – stagger along x-axis
        base.push({
          id: "doc-heatmap-wave-x",
          name: "Wave X",
          description: "Horizontal wave across cells.",
          category: "doc",
          properties: {
            duration: 1400,
            easing: "easeInOut",
            loop: true,
            direction: "x",
            keyframes: [
              { opacity: 0.85, scale: 0.96 },
              { opacity: 1.0, scale: 1.02 },
              { opacity: 0.92, scale: 1.0 },
            ],
          },
        });

        // Wave Y – stagger along y-axis
        base.push({
          id: "doc-heatmap-wave-y",
          name: "Wave Y",
          description: "Vertical wave across cells.",
          category: "doc",
          properties: {
            duration: 1400,
            easing: "easeInOut",
            loop: true,
            direction: "y",
            keyframes: [
              { opacity: 0.85, scale: 0.96 },
              { opacity: 1.0, scale: 1.02 },
              { opacity: 0.92, scale: 1.0 },
            ],
          },
        });

        // Pulse – subtle scale pulse
        base.push({
          id: "doc-heatmap-pulse",
          name: "Pulse",
          description: "Subtle pulsing in place.",
          category: "doc",
          properties: {
            duration: 1500,
            easing: "easeInOut",
            loop: true,
            keyframes: [{ scale: 0.98 }, { scale: 1.02 }, { scale: 1.0 }],
          },
        });
      }

      return base;
    },
    []
  );

  const animationCssDefinition = useMemo(() => {
    if (!isAnimating) return null;
    return buildAnimationCssFromPreset(selectedAnimationPreset, "preview");
  }, [isAnimating, selectedAnimationPreset]);

  useEffect(() => {
    if (!statusMessage && !errorMessage) return;
    const timer = setTimeout(() => {
      setStatusMessage(null);
      setErrorMessage(null);
    }, 3500);
    return () => clearTimeout(timer);
  }, [statusMessage, errorMessage]);

  const animationActionItems = useMemo(
    () =>
      (presets.length
        ? presets
        : [
            {
              id: "pulse",
              name: "Pulse Loop",
              description: "Default looping animation",
              category: "default",
              properties: {},
            },
          ]
      )
        .slice(0, 4)
        .map((preset) => ({
          id: `preset:${preset.id}`,
          label: preset.name,
          description: preset.description,
          icon: Sparkles,
        })),
    [presets]
  );

  const presetLabelById = useMemo(() => {
    const map = new Map<string, string>();
    presets.forEach((preset) => map.set(preset.id, preset.name));
    map.set("pulse", "Pulse Loop");
    return map;
  }, [presets]);

  const activeAnimationLabel = selectedPresetId
    ? presetLabelById.get(selectedPresetId) ?? "Custom Animation"
    : "No Animation";

  const [flowNodes, setFlowNodes, onFlowNodesChange] = useNodesState<
    FlowNode<PlotNodeData>
  >([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [nodeSizes, setNodeSizes] = useState<
    Record<string, { width: number; height: number }>
  >({});

  useEffect(() => {
    setAnimationDropdownOpen(false);
  }, [selectedNodeId]);

  const handleNodeSizeChange = useCallback(
    (nodeId: string, size: { width: number; height: number }) => {
      setNodeSizes((prev) => {
        const width = Math.round(size.width);
        const height = Math.round(size.height);
        if (width <= 0 || height <= 0) return prev;
        const existing = prev[nodeId];
        if (
          existing &&
          existing.width === width &&
          existing.height === height
        ) {
          return prev;
        }
        return {
          ...prev,
          [nodeId]: { width, height },
        };
      });
    },
    []
  );

  const refreshHistory = useCallback(async () => {
    if (!token) return;
    setHistoryLoading(true);
    try {
      const updated = await fetchSessionHistory(token);
      setHistory(updated);
    } catch (error) {
      console.error("Failed to refresh history", error);
    } finally {
      setHistoryLoading(false);
    }
  }, [token]);

  const refreshAll = useCallback(async () => {
    if (!token) return;
    setModelsLoading(true);
    setGraphsLoading(true);
    setPresetsLoading(true);
    setHistoryLoading(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const [modelResponse, graphResponse, presetResponse, historyResponse] =
        await Promise.all([
          fetchModels(token),
          fetchGraphs(token),
          fetchAnimationPresets(token),
          fetchSessionHistory(token),
        ]);
      const filteredModels = filterModels(modelResponse);
      setModels(filteredModels);
      setGraphs(graphResponse);
      setPresets(presetResponse);
      setHistory(historyResponse);
      if (!filteredModels.length) {
        setSelectedModel(null);
      } else if (
        !selectedModel ||
        !filteredModels.some((model) => model.id === selectedModel)
      ) {
        const preferred = filteredModels.find(
          (m) => m.id.toLowerCase() === PREFERRED_MODEL_ID.toLowerCase()
        );
        setSelectedModel((preferred ?? filteredModels[0]).id);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to load data"
      );
    } finally {
      setModelsLoading(false);
      setGraphsLoading(false);
      setPresetsLoading(false);
      setHistoryLoading(false);
    }
  }, [filterModels, selectedModel, token]);

  useEffect(() => {
    if (!token) {
      setProjectId(null);
      return;
    }
    let cancelled = false;
    const loadProject = async () => {
      try {
        const project = await ensureProject(token);
        if (!cancelled) {
          setProjectId(project.id);
        }
      } catch (error) {
        console.error("Failed to ensure project", error);
        if (!cancelled) {
          setProjectId(null);
        }
      }
    };
    void loadProject();
    return () => {
      cancelled = true;
    };
  }, [token]);
  useEffect(() => {
    if (!token) return;
    void refreshAll();
  }, [token, refreshAll]);

  useEffect(() => {
    if (!models.length) return;
    if (!selectedModel || !models.some((model) => model.id === selectedModel)) {
      const preferred = models.find(
        (m) => m.id.toLowerCase() === PREFERRED_MODEL_ID.toLowerCase()
      );
      setSelectedModel((preferred ?? models[0]).id);
    }
  }, [models, selectedModel]);

  const hydrateEditorFromGeneration = (
    response: GraphGenerationResponse,
    values: PromptFormValues
  ) => {
    if (!response.payload) {
      setGenerationSummary(null);
      // Suppress top-of-page banner for text-only (clarifying) responses; chat already shows the text.
      setStatusMessage(null);
      return;
    }
    setEditor({
      title: `AI Visualization - ${new Date().toLocaleString()}`,
      description: response.summary ?? "",
      chartType: response.chart_type ?? values.chartType ?? "custom",
      model: response.model,
      prompt: values.prompt,
      payload: response.payload,
      animationConfig: null,
    });
    setGenerationSummary(response.summary ?? null);
    setSelectedGraphId(null);
    setSelectedNodeId("draft");
  };

  const handleGenerateGraph = async (values: PromptFormValues) => {
    if (!token || !selectedModel) return;
    setIsGenerating(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const requestId = `draft-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 7)}`;
      const response = await generateGraph(token, {
        model: selectedModel,
        prompt: values.prompt,
        temperature: values.temperature,
        chart_type: values.chartType,
        dataset_hints: values.datasetHints ?? undefined,
        system_prompt: values.systemPrompt ?? undefined,
        stream_channel: "draft",
        client_request_id: requestId,
      });
      if (response.payload) {
        hydrateEditorFromGeneration(response, values);
        setStatusMessage(
          "Graph generated successfully. Review and save it to your library."
        );
      } else {
        setStatusMessage(
          response.follow_up_question ??
            response.summary ??
            "Please respond to the clarification in chat."
        );
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to generate graph"
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveGraph = useCallback(async () => {
    if (!token || !editor.payload) return;
    setIsSaving(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const created = await createGraph(token, {
        title: editor.title,
        description: editor.description || null,
        chart_type: editor.chartType,
        model: editor.model || selectedModel || "unknown",
        prompt: editor.prompt,
        payload: editor.payload,
        animation_config: editor.animationConfig ?? undefined,
      });
      setGraphs((prev) => [created, ...prev]);
      setSelectedGraphId(created.id);
      setSelectedNodeId(created.id);
      setStatusMessage("Graph saved to your workspace");
      await refreshHistory();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to save graph"
      );
    } finally {
      setIsSaving(false);
    }
  }, [
    editor.animationConfig,
    editor.chartType,
    editor.description,
    editor.model,
    editor.payload,
    editor.prompt,
    editor.title,
    refreshHistory,
    selectedModel,
    token,
  ]);

  const handleUpdateGraph = useCallback(async () => {
    if (!token || !editor.payload || !selectedGraphId) return;
    setIsUpdating(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const updated = await updateGraph(token, selectedGraphId, {
        title: editor.title,
        description: editor.description || null,
        chart_type: editor.chartType,
        model: editor.model,
        prompt: editor.prompt,
        payload: editor.payload,
        animation_config: editor.animationConfig ?? undefined,
      });
      setGraphs((prev) =>
        prev.map((graph) => (graph.id === updated.id ? updated : graph))
      );
      setStatusMessage("Graph updated");
      await refreshHistory();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to update graph"
      );
    } finally {
      setIsUpdating(false);
    }
  }, [
    editor.animationConfig,
    editor.chartType,
    editor.description,
    editor.model,
    editor.payload,
    editor.prompt,
    editor.title,
    refreshHistory,
    selectedGraphId,
    token,
  ]);

  const handleNodeFieldChange = useCallback(
    (field: "title" | "chartType" | "summary" | "prompt", value: string) => {
      setEditor((prev) => {
        if (field === "title") return { ...prev, title: value };
        if (field === "chartType") return { ...prev, chartType: value };
        if (field === "prompt") return { ...prev, prompt: value };
        if (field === "summary") return { ...prev, description: value };
        return prev;
      });
      if (field === "summary") {
        setGenerationSummary(value);
      }
    },
    []
  );

  const handleDeleteGraph = useCallback(
    async (graph: Graph) => {
      if (!token) return;
      setIsDeleting(true);
      setErrorMessage(null);
      setStatusMessage(null);
      try {
        await deleteGraph(token, graph.id);
        setGraphs((prev) => prev.filter((item) => item.id !== graph.id));
        if (selectedGraphId === graph.id) {
          setSelectedGraphId(null);
          setSelectedNodeId(null);
          setEditor(DEFAULT_EDITOR_STATE);
          setGenerationSummary(null);
        }
        await refreshHistory();
      } catch (error) {
        setErrorMessage(
          error instanceof Error ? error.message : "Failed to delete graph"
        );
      } finally {
        setIsDeleting(false);
      }
    },
    [refreshHistory, selectedGraphId, token]
  );

  const handleNodeAction = useCallback(
    async (nodeId: string, actionId: string) => {
      if (actionId.startsWith("preset:")) {
        const presetId = actionId.split(":")[1] ?? "";
        const preset = presets.find((item) => item.id === presetId) ?? null;
        setSelectedNodeId(nodeId);
        if (nodeId !== "draft") {
          setSelectedGraphId(nodeId);
        }
        setSelectedPresetId(presetId);
        setIsAnimating(true);
        setNodeAnimations((prev) => ({ ...prev, [nodeId]: presetId }));
        if (nodeId === "draft") {
          setEditor((prev) => ({
            ...prev,
            animationConfig:
              (preset?.properties as Record<string, unknown>) ?? null,
          }));
        }
        const label = presetLabelById.get(presetId) ?? "animation";
        setStatusMessage(
          `Applied ${label} to ${nodeId === "draft" ? "draft" : "graph"}.`
        );
        return;
      }

      if (actionId === "edit") {
        setSelectedNodeId(nodeId);
        if (nodeId !== "draft") {
          setSelectedGraphId(nodeId);
        } else {
          setSelectedGraphId(null);
        }
        setEditingNodeId(nodeId);
        setStatusMessage("Editing node");
        return;
      }

      if (actionId === "done-edit") {
        setEditingNodeId((prev) => (prev === nodeId ? null : prev));
        setStatusMessage("Exited edit mode");
        return;
      }

      if (actionId === "delete") {
        if (nodeId === "draft") {
          setEditor(DEFAULT_EDITOR_STATE);
          setGenerationSummary(null);
          setSelectedNodeId(null);
          setNodeAnimations((prev) => {
            const next = { ...prev };
            delete next[nodeId];
            return next;
          });
          return;
        }
        const target = graphs.find((graph) => graph.id === nodeId);
        if (target) {
          await handleDeleteGraph(target);
          setNodeAnimations((prev) => {
            const next = { ...prev };
            delete next[nodeId];
            return next;
          });
        }
        return;
      }

      if (actionId === "duplicate") {
        const source = graphs.find((graph) => graph.id === nodeId);
        if (source) {
          setEditor({
            title: `${source.title} Copy`,
            description: source.description ?? "",
            chartType: source.chart_type,
            model: source.model,
            prompt: source.prompt,
            payload: source.payload,
            animationConfig:
              (source.animation_config as Record<string, unknown>) ?? null,
          });
          setGenerationSummary(source.description ?? null);
          setSelectedGraphId(null);
          setSelectedNodeId("draft");
          setStatusMessage("Draft duplicated. Save it to keep a new version.");
        }
        return;
      }

      if (actionId === "bookmark") {
        setStatusMessage(
          "Bookmarked — we’ll surface this soon in your library."
        );
        return;
      }

      if (actionId === "copy-prompt") {
        const prompt =
          nodeId === "draft"
            ? editor.prompt
            : graphs.find((graph) => graph.id === nodeId)?.prompt;
        if (!prompt) {
          setErrorMessage("No prompt available to copy for this node.");
          return;
        }
        try {
          await navigator.clipboard.writeText(prompt);
          setStatusMessage("Prompt copied to clipboard");
        } catch (error) {
          console.error(error);
          setErrorMessage(
            "Unable to copy prompt — clipboard permissions denied."
          );
        }
        return;
      }
    },
    [editor.prompt, graphs, handleDeleteGraph, presetLabelById, presets]
  );

  const handleApplyVisualChanges = useCallback(
    (changes: PlotVisualChanges, targetId: string | null) => {
      let nextFigure: PlotlyFigure | null = null;
      setEditor((prev) => {
        if (!prev.payload) return prev;
        const clone: PlotlyFigure =
          typeof structuredClone === "function"
            ? structuredClone(prev.payload)
            : (JSON.parse(JSON.stringify(prev.payload)) as PlotlyFigure);
        const traces = Array.isArray(clone.data) ? clone.data : [];
        const primary = (traces[0] ?? null) as Record<string, unknown> | null;
        const primaryAny = primary as any;
        const orientation: "h" | "v" =
          primaryAny?.orientation === "h" ? "h" : "v";

        if (primaryAny && changes.seriesName !== undefined) {
          primaryAny.name = changes.seriesName;
        }

        if (primaryAny && Array.isArray(changes.values)) {
          if (orientation === "h") {
            primaryAny.x = [...changes.values];
          } else {
            primaryAny.y = [...changes.values];
          }
        }

        if (primaryAny && Array.isArray(changes.categories)) {
          if (orientation === "h") {
            primaryAny.y = [...changes.categories];
          } else {
            primaryAny.x = [...changes.categories];
          }
        }

        const layout = { ...(clone.layout ?? {}) } as Record<string, any>;

        if (changes.axisTitles) {
          if (Object.prototype.hasOwnProperty.call(changes.axisTitles, "x")) {
            const axis = {
              ...(layout.xaxis as Record<string, any> | undefined),
            };
            const title = {
              ...(axis.title as Record<string, any> | undefined),
            };
            title.text =
              changes.axisTitles?.x && changes.axisTitles.x.trim().length
                ? changes.axisTitles.x
                : undefined;
            axis.title = title;
            layout.xaxis = axis;
          }
          if (Object.prototype.hasOwnProperty.call(changes.axisTitles, "y")) {
            const axis = {
              ...(layout.yaxis as Record<string, any> | undefined),
            };
            const title = {
              ...(axis.title as Record<string, any> | undefined),
            };
            title.text =
              changes.axisTitles?.y && changes.axisTitles.y.trim().length
                ? changes.axisTitles.y
                : undefined;
            axis.title = title;
            layout.yaxis = axis;
          }
        }

        if (Array.isArray(changes.categories)) {
          const targetAxisKey = orientation === "h" ? "yaxis" : "xaxis";
          const axis = {
            ...(layout[targetAxisKey as "xaxis" | "yaxis"] as
              | Record<string, any>
              | undefined),
          };
          axis.ticktext = [...changes.categories];
          axis.categoryarray = [...changes.categories];
          axis.tickvals = undefined;
          layout[targetAxisKey as "xaxis" | "yaxis"] = axis;
        }

        clone.layout = layout;
        nextFigure = clone;
        return { ...prev, payload: clone };
      });

      if (targetId && targetId !== "draft" && nextFigure) {
        const updatedFigure: PlotlyFigure = nextFigure;
        setGraphs((prev) =>
          prev.map((graph) =>
            graph.id === targetId ? { ...graph, payload: updatedFigure } : graph
          )
        );
      }
    },
    [setGraphs]
  );

  const handleNodesChange = useCallback<OnNodesChange<FlowNode<PlotNodeData>>>(
    (changes) => {
      const dimensionUpdates: Record<
        string,
        { width: number; height: number }
      > = {};
      let hasDimensionUpdate = false;
      changes.forEach((change) => {
        if (change.type === "dimensions" && change.id && change.dimensions) {
          dimensionUpdates[change.id] = {
            width: change.dimensions.width,
            height: change.dimensions.height,
          };
          hasDimensionUpdate = true;
        }
      });
      if (hasDimensionUpdate) {
        setNodeSizes((prev) => ({ ...prev, ...dimensionUpdates }));
      }
      onFlowNodesChange(changes);
    },
    [onFlowNodesChange]
  );

  const handleSelectGraph = (graph: Graph) => {
    setSelectedGraphId(graph.id);
    setSelectedNodeId(graph.id);
    setEditor({
      title: graph.title,
      description: graph.description ?? "",
      chartType: graph.chart_type,
      model: graph.model,
      prompt: graph.prompt,
      payload: graph.payload,
      animationConfig:
        (graph.animation_config as Record<string, unknown>) ?? null,
    });
    setGenerationSummary(graph.description ?? null);
  };

  const computeDefaultPosition = (index: number) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    return {
      x: 720 * column + 200,
      y: 540 * row + 120,
    };
  };

  useEffect(() => {
    const DEFAULT_WIDTH = 640;
    const DEFAULT_HEIGHT = 480;
    const shouldRenderDraft = Boolean(editor.payload && !selectedGraphId);

    const parseLength = (
      value: number | string | undefined
    ): number | undefined => {
      if (typeof value === "number" && !Number.isNaN(value)) return value;
      if (typeof value === "string") {
        const parsed = parseFloat(value);
        return Number.isNaN(parsed) ? undefined : parsed;
      }
      return undefined;
    };

    let sizesChanged = false;
    const nextSizes: Record<string, { width: number; height: number }> = {
      ...nodeSizes,
    };

    setFlowNodes((prev) => {
      const templateNodes = prev.filter(
        (node) => node.data.status === "template"
      );
      const idsToPreserve = new Set<string>([
        ...graphs.map((graph) => graph.id),
        ...templateNodes.map((node) => node.id),
      ]);
      if (shouldRenderDraft) idsToPreserve.add("draft");

      const positionMap = new Map<string, { x: number; y: number }>(
        prev
          .filter((node) => idsToPreserve.has(node.id))
          .map((node) => [node.id, node.position])
      );
      const sizeMap = new Map(
        prev.map((node) => [
          node.id,
          {
            width:
              nodeSizes[node.id]?.width ??
              node.width ??
              parseLength(node.style?.width) ??
              DEFAULT_WIDTH,
            height:
              nodeSizes[node.id]?.height ??
              node.height ??
              parseLength(node.style?.height) ??
              DEFAULT_HEIGHT,
          },
        ])
      );
      const activeNodeId = selectedNodeId ?? selectedGraphId ?? null;
      const formatPositionKey = (pos?: { x: number; y: number }) =>
        typeof pos?.x === "number" && typeof pos?.y === "number"
          ? `${Math.round(pos.x)}:${Math.round(pos.y)}`
          : null;
      const occupiedPositions = new Set<string>();
      positionMap.forEach((pos) => {
        const key = formatPositionKey(pos);
        if (key) occupiedPositions.add(key);
      });

      const claimGridPosition = (id: string, fallbackIndex: number) => {
        const existing = positionMap.get(id);
        if (existing) return existing;
        let slotIndex = fallbackIndex;
        let attempts = 0;
        let candidate = computeDefaultPosition(slotIndex);
        let key = formatPositionKey(candidate);
        while (key && occupiedPositions.has(key) && attempts < 512) {
          attempts += 1;
          slotIndex += 1;
          candidate = computeDefaultPosition(slotIndex);
          key = formatPositionKey(candidate);
        }
        if (key) occupiedPositions.add(key);
        positionMap.set(id, candidate);
        return candidate;
      };

      const claimRelativePosition = (
        id: string,
        base?: { x: number; y: number }
      ) => {
        const existing = positionMap.get(id);
        if (existing) return existing;
        if (base) {
          let candidate = { x: base.x + 40, y: base.y + 40 };
          let attempts = 0;
          let key = formatPositionKey(candidate);
          while (key && occupiedPositions.has(key) && attempts < 32) {
            attempts += 1;
            candidate = { x: candidate.x + 60, y: candidate.y + 60 };
            key = formatPositionKey(candidate);
          }
          if (key) occupiedPositions.add(key);
          positionMap.set(id, candidate);
          return candidate;
        }
        return claimGridPosition(id, graphs.length + templateNodes.length);
      };

      const resolveSize = (
        id: string,
        fallbackWidth = DEFAULT_WIDTH,
        fallbackHeight = DEFAULT_HEIGHT
      ) => {
        const existing = nextSizes[id] ?? sizeMap.get(id);
        const width = existing?.width ?? fallbackWidth;
        const height = existing?.height ?? fallbackHeight;
        if (
          !nextSizes[id] ||
          nextSizes[id].width !== width ||
          nextSizes[id].height !== height
        ) {
          nextSizes[id] = { width, height };
          sizesChanged = true;
        }
        return { width, height };
      };

      const savedNodes: FlowNode<PlotNodeData>[] = graphs.map(
        (graph, index) => {
          const isActive = activeNodeId === graph.id;
          const title = isActive ? editor.title : graph.title;
          const chartType = isActive ? editor.chartType : graph.chart_type;
          const summaryValue = isActive
            ? editor.description || generationSummary || ""
            : graph.description ?? "";
          const promptValue = isActive ? editor.prompt : graph.prompt ?? null;
          const modelValue = isActive
            ? editor.model || selectedModel || null
            : graph.model;
          const nodeAnimationId = nodeAnimations[graph.id];
          const explicitPreset = nodeAnimationId
            ? presets.find((preset) => preset.id === nodeAnimationId) ?? null
            : null;
          const fallbackPreset =
            !explicitPreset && graph.animation_config
              ? ({
                  id: `graph-${graph.id}`,
                  name: "Saved Animation",
                  description: "Animation stored with this visualization.",
                  category: "saved",
                  properties: graph.animation_config,
                } as AnimationPreset)
              : null;
          const animationPresetForNode = explicitPreset ?? fallbackPreset;
          const animationTarget = resolveAnimationTarget(chartType);
          const animationConfigForNode = buildChartAnimationConfigFromPreset(
            animationPresetForNode,
            animationTarget
          );
          const animationVisual = buildAnimationCssFromPreset(
            animationPresetForNode,
            graph.id
          );
          const { width, height } = resolveSize(graph.id);

          const position = claimGridPosition(graph.id, index);
          return {
            id: graph.id,
            type: "plot",
            position,
            data: {
              title,
              chartType,
              summary: summaryValue,
              model: modelValue,
              graphId: graph.id,
              figure:
                (isActive ? editor.payload : (graph.payload as PlotlyFigure)) ??
                null,
              status: "saved",
              prompt: promptValue,
              isEditing: editingNodeId === graph.id,
              onFieldChange: isActive
                ? (field, value) => handleNodeFieldChange(field, value)
                : undefined,
              onUpdate: isActive ? () => void handleUpdateGraph() : undefined,
              canUpdate: Boolean(
                editor.payload && selectedGraphId === graph.id
              ),
              isUpdating,
              onAction: (actionId: string) =>
                void handleNodeAction(graph.id, actionId),
              onApplyVisualChanges: isActive
                ? (changes) => handleApplyVisualChanges(changes, graph.id)
                : undefined,
              actions: [
                ...animationActionItems,
                {
                  id: "duplicate",
                  label: "Duplicate Node",
                  description:
                    "Make a draft copy to iterate without losing the original.",
                  icon: Layers,
                },
                {
                  id: "copy-prompt",
                  label: "Copy Prompt",
                  description: "Copy the original prompt to your clipboard.",
                  icon: Copy,
                },
                {
                  id: "bookmark",
                  label: "Bookmark Node",
                  description: "Flag this visualization for follow-up.",
                  icon: Bookmark,
                },
                {
                  id: "delete",
                  label: "Delete Node",
                  description: "Remove this visualization from the workspace.",
                  icon: Trash2,
                  tone: "danger" as const,
                },
              ],
              animationLabel: explicitPreset
                ? presetLabelById.get(nodeAnimations[graph.id]) ??
                  nodeAnimations[graph.id]
                : graph.animation_config
                ? "Saved Animation"
                : undefined,
              animationStyle: animationVisual?.style,
              animationKeyframes: animationVisual?.keyframes,
              animationConfig: animationConfigForNode,
              onSizeChange: (size) => handleNodeSizeChange(graph.id, size),
            },
            style: { width, height },
            width,
            height,
            selected: isActive,
          };
        }
      );

      const draftAnimationId = nodeAnimations["draft"];
      const draftPresetExplicit = draftAnimationId
        ? presets.find((preset) => preset.id === draftAnimationId) ?? null
        : null;
      const draftPreset =
        draftPresetExplicit ??
        (editor.animationConfig
          ? ({
              id: "draft-animation",
              name: "Draft Animation",
              description: "Unsaved animation applied to this draft.",
              category: "draft",
              properties: editor.animationConfig,
            } as AnimationPreset)
          : null);
      const draftAnimationTarget = resolveAnimationTarget(editor.chartType);
      const draftAnimationConfig = buildChartAnimationConfigFromPreset(
        draftPreset,
        draftAnimationTarget
      );
      const draftAnimationVisual = buildAnimationCssFromPreset(
        draftPreset,
        "draft"
      );

      const draftNode: FlowNode<PlotNodeData>[] = shouldRenderDraft
        ? [
            {
              id: "draft",
              type: "plot",
              position: claimRelativePosition(
                "draft",
                selectedNodeId
                  ? positionMap.get(selectedNodeId) ?? undefined
                  : undefined
              ),
              data: {
                title: editor.title,
                chartType: editor.chartType,
                summary:
                  (editor.description || generationSummary) ??
                  "Unsaved draft visualization",
                model: editor.model || selectedModel || null,
                status: "draft",
                prompt: editor.prompt,
                figure: (editor.payload as PlotlyFigure) ?? null,
                isEditing: editingNodeId === "draft",
                onFieldChange: (field, value) =>
                  handleNodeFieldChange(field, value),
                onSave: () => void handleSaveGraph(),
                canSave: Boolean(editor.payload),
                isSaving,
                onAction: (actionId: string) =>
                  void handleNodeAction("draft", actionId),
                onApplyVisualChanges: (changes) =>
                  handleApplyVisualChanges(changes, "draft"),
                actions: [
                  ...animationActionItems,
                  {
                    id: "copy-prompt",
                    label: "Copy Prompt",
                    description:
                      "Copy the current draft prompt to your clipboard.",
                    icon: Copy,
                  },
                  {
                    id: "delete",
                    label: "Discard Draft",
                    description:
                      "Remove this unsaved visualization from the canvas.",
                    icon: Trash2,
                    tone: "danger" as const,
                  },
                ],
                animationLabel: draftPresetExplicit
                  ? presetLabelById.get(draftAnimationId ?? "") ??
                    draftAnimationId ??
                    undefined
                  : editor.animationConfig
                  ? "Draft Animation"
                  : undefined,
                animationStyle: draftAnimationVisual?.style,
                animationKeyframes: draftAnimationVisual?.keyframes,
                animationConfig: draftAnimationConfig,
                onSizeChange: (size) => handleNodeSizeChange("draft", size),
              },
              selected: activeNodeId === "draft",
              ...(() => {
                const { width, height } = resolveSize("draft");
                return { style: { width, height }, width, height };
              })(),
            },
          ]
        : [];

      const preservedTemplateNodes = templateNodes
        .filter(
          (node) =>
            ![...savedNodes, ...draftNode].some(
              (existing) => existing.id === node.id
            )
        )
        .map((node) => {
          const { width, height } = resolveSize(node.id);
          return {
            ...node,
            position: positionMap.get(node.id) ?? node.position,
            style: { width, height },
            width,
            height,
            selected: activeNodeId === node.id,
          };
        });

      const merged = [...savedNodes, ...draftNode, ...preservedTemplateNodes];
      return merged;
    });

    if (sizesChanged) {
      setNodeSizes(nextSizes);
    }
  }, [
    editor.payload,
    editor.chartType,
    editor.title,
    editor.description,
    editor.prompt,
    editor.model,
    generationSummary,
    graphs,
    selectedGraphId,
    selectedModel,
    selectedNodeId,
    isSaving,
    isUpdating,
    setFlowNodes,
    handleNodeFieldChange,
    handleSaveGraph,
    handleUpdateGraph,
    handleNodeAction,
    animationActionItems,
    nodeAnimations,
    presetLabelById,
    nodeSizes,
    handleNodeSizeChange,
    handleApplyVisualChanges,
  ]);

  const handleTemplateSelect = (template: PlotTemplate) => {
    const id = `template-${template.id}-${Date.now()}`;
    setFlowNodes((prev) => {
      const base = selectedNodeId
        ? prev.find((n) => n.id === selectedNodeId)?.position
        : undefined;
      const position = base
        ? { x: base.x + 40, y: base.y + 40 }
        : { x: 320, y: 200 };
      return [
        ...prev,
        {
          id,
          type: "plot",
          position,
          data: {
            title: template.label,
            chartType: template.chartType,
            summary: template.description,
            status: "template",
            templateId: template.id,
          },
          selected: true,
        },
      ];
    });
    setSelectedNodeId(id);
    setSelectedGraphId(null);
    setEditor((prev) => ({
      ...prev,
      chartType: template.chartType,
      title: `${template.label} Concept`,
    }));
    setGenerationSummary(template.description);
  };

  const handleCanvasNodeSelect: NodeMouseHandler<FlowNode<PlotNodeData>> = (
    _,
    node
  ) => {
    const data = node.data as PlotNodeData;
    setSelectedNodeId(node.id);
    if (data.graphId) {
      const target = graphs.find((graph) => graph.id === data.graphId);
      if (target) {
        handleSelectGraph(target);
      }
      return;
    }
    if (data.status === "draft") {
      setSelectedGraphId(null);
      return;
    }
    if (data.status === "template") {
      setSelectedGraphId(null);
      setEditor((prev) => ({
        ...prev,
        chartType: data.chartType ?? prev.chartType,
        title: data.title,
      }));
      setGenerationSummary(data.summary ?? null);
    }
  };

  const handleCreatePreset = async (preset: AnimationPresetCreate) => {
    if (!token) return;
    setPresetsLoading(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const created = await createAnimationPreset(token, preset);
      setPresets((prev) => [...prev, created]);
      setSelectedPresetId(created.id);
      setStatusMessage("Animation preset created");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to create preset"
      );
    } finally {
      setPresetsLoading(false);
    }
  };

  const handleDeletePreset = async (presetId: string) => {
    if (!token) return;
    setPresetsLoading(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await deleteAnimationPreset(token, presetId);
      setPresets((prev) => prev.filter((preset) => preset.id !== presetId));
      if (selectedPresetId === presetId) {
        setSelectedPresetId(null);
        setIsAnimating(false);
      }
      setStatusMessage("Preset removed");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to delete preset"
      );
    } finally {
      setPresetsLoading(false);
    }
  };

  const handleApplyAnimationPreset = useCallback(
    (presetId: string | null) => {
      const targetNodeId = selectedGraphId ?? "draft";
      if (!presetId) {
        setSelectedPresetId(null);
        setIsAnimating(false);
        setNodeAnimations((prev) => {
          const next = { ...prev };
          delete next[targetNodeId];
          return next;
        });
        if (targetNodeId === "draft") {
          setEditor((prev) => ({ ...prev, animationConfig: null }));
        }
        setStatusMessage("Animation removed.");
        return;
      }
      const preset = presets.find((item) => item.id === presetId) ?? null;
      setSelectedPresetId(presetId);
      setIsAnimating(true);
      if (targetNodeId === "draft") {
        setEditor((prev) => ({
          ...prev,
          animationConfig:
            (preset?.properties as Record<string, unknown>) ?? null,
        }));
      }
      setNodeAnimations((prev) => ({ ...prev, [targetNodeId]: presetId }));
      const label = preset?.name ?? "animation";
      setStatusMessage(`Applied ${label} to your current graph.`);
    },
    [presets, selectedGraphId]
  );

  const updateEditorField = (
    field: keyof EditorState,
    value: string | PlotlyFigure | Record<string, unknown> | null
  ) => {
    setEditor((prev) => ({ ...prev, [field]: value }));
  };

  const exportFilename = useMemo(() => {
    return editor.title
      ? editor.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()
      : "graph-studio-export";
  }, [editor.title]);

  const handleDownloadImage = async (format: "png" | "svg") => {
    if (!graphElement) return;
    const Plotly = (await import("plotly.js-basic-dist")).default as any;
    const dataUrl = await Plotly.toImage(graphElement, {
      format,
      filename: exportFilename,
    });
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `${exportFilename}.${format}`;
    link.click();
  };

  const handleDownloadJson = () => {
    if (!editor.payload) return;
    const blob = new Blob([JSON.stringify(editor.payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${exportFilename}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadAnimatedHtml = useCallback(() => {
    if (!editor.payload) {
      setErrorMessage("Generate a graph before downloading the animation.");
      return;
    }
    if (!animationCssDefinition || !selectedAnimationPreset) {
      setErrorMessage("Select an animation before downloading.");
      return;
    }
    const safeFigureJson = JSON.stringify(editor.payload).replace(
      /</g,
      "\\u003c"
    );
    const cssBlock = `
body { margin: 0; background: #05070d; color: #f8fafc; font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
.chart-wrapper { max-width: 960px; margin: 40px auto; padding: 24px; background: #0f1117; border-radius: 28px; box-shadow: 0 30px 80px rgba(0,0,0,0.55); }
.chart-wrapper-inner { ${animationCssDefinition.styleText}; }
${animationCssDefinition.keyframes}
`.trim();
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${editor.title || exportFilename}</title>
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <script src="https://cdn.plot.ly/plotly-2.30.0.min.js"></script>
  <style>${cssBlock}</style>
</head>
<body>
  <section class="chart-wrapper">
    <h1 style="font-size:22px;margin-bottom:12px;">${
      editor.title || "Animated Visualization"
    }</h1>
    <p style="font-size:14px;color:#94a3b8;margin-bottom:18px;">${
      selectedAnimationPreset.description ??
      "Animated visualization generated with Graph Studio."
    }</p>
    <div class="chart-wrapper-inner">
      <div id="chart"></div>
    </div>
  </section>
  <script>
    const figure = ${safeFigureJson};
    Plotly.newPlot('chart', figure.data, figure.layout || {}, Object.assign({displaylogo:false}, figure.config || {}));
  </script>
</body>
</html>`;
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${exportFilename}-animated.html`;
    link.click();
    URL.revokeObjectURL(url);
    setStatusMessage("Animated HTML downloaded");
  }, [
    animationCssDefinition,
    editor.payload,
    editor.title,
    exportFilename,
    selectedAnimationPreset,
  ]);

  if (authLoading) {
    return (
      <div className="flex h-full min-h-screen items-center justify-center bg-[#111112] text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
        <span className="ml-3 text-sm">Loading workspace...</span>
      </div>
    );
  }

  if (!user || !token) {
    return null;
  }

  return (
    <div className="flex h-screen flex-col app-bg">
      <header className="sticky top-0 z-30 border-b panel-border panel-bg backdrop-blur">
        <div className="flex flex-col gap-3 px-6 py-3 lg:px-8">
          <div className="grid items-center gap-4 lg:grid-cols-[1fr_auto]">
            <div className="space-y-1 text-left">
              <h1 className="text-xl font-semibold">Graph Studio</h1>
              <p className="text-xs text-slate-500">
                Build, remix, and animate visualizations with a canvas-first
                workspace and AI copilot.
              </p>
            </div>
            <div className="flex items-center justify-end gap-3">
              {/* Session dropdown moved to page header */}
              <div className="relative">
                <button
                  ref={headerSessionButtonRef}
                  type="button"
                  onClick={() => setHeaderSessionMenuOpen((p) => !p)}
                  className="inline-flex items-center gap-1 rounded-2xl border panel-border panel-bg px-3 py-2 text-sm font-semibold text-app transition hover:border-indigo-500"
                >
                  <span className="truncate">
                    {headerSessions.find((s) => s.id === headerActiveSessionId)
                      ?.name ?? "New Session"}
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0" />
                </button>
                {headerSessionMenuOpen && (
                  <div
                    ref={headerSessionMenuRef}
                    className="absolute right-0 z-10 mt-2 max-h-60 w-64 space-y-1 overflow-y-auto rounded-2xl border panel-border menu-bg text-app p-2 shadow-xl"
                  >
                    {headerSessions.map((session) => (
                      <button
                        key={session.id}
                        type="button"
                        onClick={() => setActiveSessionGlobally(session.id)}
                        className={`w-full rounded-xl px-3 py-2 text-left text-xs transition ${
                          session.id === headerActiveSessionId
                            ? "bg-indigo-500/20 text-app"
                            : "hover:panel-bg"
                        }`}
                      >
                        <span className="block truncate font-semibold">
                          {session.name}
                        </span>
                        <span className="block text-[10px] text-slate-500">
                          {new Date(session.updatedAt).toLocaleString()}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent("graphstudio:new-session")
                  )
                }
                className="inline-flex items-center gap-2 rounded-2xl border panel-border accent-bg accent-hover px-4 py-2 text-sm font-semibold transition"
                title="Create a new chat session"
              >
                + New Session
              </button>
              {/* Place theme toggle next to user dropdown */}
              <ThemeToggle className="rounded-2xl px-4 py-2 text-sm font-semibold" />
              {/* User dropdown */}
              <div className="relative">
                <button
                  ref={userButtonRef}
                  type="button"
                  onClick={() => setUserMenuOpen((p) => !p)}
                  className="inline-flex items-center gap-2 rounded-2xl border panel-border panel-bg px-3 py-2 text-sm font-semibold text-app transition hover:border-indigo-500"
                >
                  <span className="truncate max-w-[160px]">
                    {user?.email ?? "Account"}
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0" />
                </button>
                {userMenuOpen && (
                  <div
                    ref={userMenuRef}
                    className="absolute right-0 z-10 mt-2 w-56 space-y-1 rounded-2xl border panel-border menu-bg text-app p-2 shadow-xl"
                  >
                    <a
                      href="/profile"
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs transition hover:panel-bg"
                    >
                      <span className="font-semibold">Profile</span>
                    </a>
                    <a
                      href="/docs"
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs transition hover:panel-bg"
                    >
                      <span className="font-semibold">Docs</span>
                      <ArrowUpRight className="ml-auto h-3.5 w-3.5 opacity-70" />
                    </a>
                    <a
                      href="/api/docs"
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs transition hover:panel-bg"
                    >
                      <span className="font-semibold">API Docs</span>
                      <ArrowUpRight className="ml-auto h-3.5 w-3.5 opacity-70" />
                    </a>
                    <a
                      href="/pricing"
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs transition hover:panel-bg"
                    >
                      <span className="font-semibold">Pricing</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => void signOut()}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs transition hover:border-red-500 hover:panel-bg"
                    >
                      <LogOut className="h-4 w-4" />{" "}
                      <span className="font-semibold">Sign out</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
          {/* in-header status removed to avoid layout shifts */}
        </div>
      </header>

      <div className="flex flex-1 min-h-0 items-center justify-center overflow-hidden px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex h-full w-full max-w-7xl items-stretch justify-center gap-6 lg:justify-between">
          <div className="flex h-full w-full flex-1 items-stretch">
            <div className="flex flex-1 flex-col gap-3">
              {(statusMessage || errorMessage) && (
                <div
                  role="status"
                  className={clsx(
                    "rounded-2xl border px-4 py-3 text-xs font-medium shadow-sm",
                    errorMessage
                      ? "border-red-500/40 bg-red-500/10 text-red-200"
                      : "border-indigo-500/30 bg-indigo-500/10"
                  )}
                >
                  {errorMessage ?? statusMessage}
                </div>
              )}
              <div className="flex-1 min-h-0">
                <ChatPanel
                  models={models}
                  selectedModel={selectedModel}
                  onSelectModel={setSelectedModel}
                  authToken={token}
                  projectId={projectId}
                  loading={modelsLoading || isGenerating}
                  history={history}
                  historyLoading={historyLoading}
                  onRefreshHistory={refreshHistory}
                  onPlotControlsChange={setActivePlotControls}
                  onSend={async ({
                    prompt,
                    temperature,
                    model,
                    history,
                    dataset_hints,
                    stream_channel,
                    client_request_id,
                  }) => {
                    if (!token) throw new Error("Not authenticated");
                    setSelectedModel(model);
                    setIsGenerating(true);
                    setErrorMessage(null);
                    setStatusMessage(null);
                    try {
                      const response = await generateGraph(token, {
                        model,
                        prompt,
                        temperature,
                        history,
                        dataset_hints,
                        stream_channel,
                        client_request_id,
                      });
                      if (
                        !(
                          response.agent_stage === "clarifying" ||
                          !response.payload
                        )
                      ) {
                        setStatusMessage("Preview ready in chat.");
                      }
                      return response;
                    } catch (error) {
                      const message =
                        error instanceof Error
                          ? error.message
                          : "Failed to generate graph";
                      setErrorMessage(message);
                      throw error instanceof Error ? error : new Error(message);
                    } finally {
                      setIsGenerating(false);
                    }
                  }}
                />
              </div>
            </div>
          </div>
          {activePlotControls && (
            <aside className="hidden w-full max-w-2xl shrink-0 lg:flex">
              <div className="flex h-full w-80 flex-col overflow-hidden rounded-2xl border panel-border panel-bg text-xs text-app shadow-lg">
                <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4 pt-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-app">
                        Plot Controls
                      </p>
                      <p className="text-[10px] text-app opacity-70">
                        Adjust the selected visualization.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={activePlotControls.actions.closePanel}
                      className="rounded-lg border panel-border panel-bg px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-app transition hover:border-indigo-500"
                    >
                      Close
                    </button>
                  </div>

                  {/* Animation controls moved from header */}
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setAnimationDropdownOpen((prev) => !prev)}
                      className="flex w-full items-center justify-between rounded-xl border panel-border panel-bg px-4 py-2 text-left text-xs text-app transition hover:border-indigo-500/60"
                    >
                      <span className="flex flex-col">
                        <span className="text-[10px] font-semibold uppercase tracking-widest text-app">
                          Animation
                        </span>
                        <span className="text-xs font-semibold text-app">
                          {activePlotControls.animation?.hasAnimation
                            ? activePlotControls.animation?.label ??
                              "Custom Animation"
                            : "No Animation"}
                        </span>
                      </span>
                      <ChevronDown
                        className={clsx(
                          "h-4 w-4 text-app transition-transform duration-150",
                          animationDropdownOpen && "rotate-180"
                        )}
                      />
                    </button>
                    {animationDropdownOpen && (
                      <div className="space-y-1 rounded-xl border panel-border panel-bg p-2">
                        <button
                          type="button"
                          onClick={() => {
                            activePlotControls.actions.applyAnimation?.(null);
                            setAnimationDropdownOpen(false);
                          }}
                          className={clsx(
                            "w-full rounded-lg border panel-border panel-bg px-3 py-2 text-left text-xs text-app transition hover:border-indigo-500/60"
                          )}
                        >
                          <span className="block font-semibold">
                            No Animation
                          </span>
                          <span className="block text-[10px] text-app opacity-70">
                            Show without motion.
                          </span>
                        </button>
                        {getDocAnimationPresets(
                          activePlotControls.dataSummary.kind
                        ).map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              const def = buildAnimationCssFromPreset(
                                preset,
                                "preview"
                              );
                              if (def) {
                                activePlotControls.actions.applyAnimation?.(
                                  def.styleText,
                                  def.keyframes,
                                  preset.name
                                );
                                setAnimationDropdownOpen(false);
                              }
                            }}
                            className={clsx(
                              "w-full rounded-lg border border-indigo-700/40 bg-indigo-500/10 px-3 py-2 text-left text-xs text-app transition hover:border-indigo-500/60"
                            )}
                          >
                            <span className="block font-semibold">
                              {preset.name}
                            </span>
                            <span className="block text-[10px] text-app opacity-70">
                              {preset.description}
                            </span>
                          </button>
                        ))}
                        {presets.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              const def = buildAnimationCssFromPreset(
                                preset,
                                "preview"
                              );
                              if (def) {
                                activePlotControls.actions.applyAnimation?.(
                                  def.styleText,
                                  def.keyframes,
                                  preset.name
                                );
                                setAnimationDropdownOpen(false);
                              }
                            }}
                            className={clsx(
                              "w-full rounded-lg border panel-border panel-bg px-3 py-2 text-left text-xs text-app transition hover:border-indigo-500/60"
                            )}
                          >
                            <span className="block font-semibold">
                              {preset.name}
                            </span>
                            <span className="block text-[10px] text-app opacity-70">
                              {preset.description}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Download controls moved from header */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between pt-2">
                      <span className="text-[10px] font-semibold uppercase tracking-widest text-app">
                        Download
                      </span>
                      {activePlotControls.animation?.hasAnimation &&
                        activePlotControls.animation?.label && (
                          <span className="text-[10px] font-semibold text-app">
                            {activePlotControls.animation.label}
                          </span>
                        )}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => activePlotControls.actions.exportPNG?.()}
                        className="rounded-lg border panel-border panel-bg px-2 py-2 text-[11px] font-medium text-app hover:border-indigo-500"
                        title="Download PNG"
                      >
                        PNG
                      </button>
                      <button
                        type="button"
                        onClick={() => activePlotControls.actions.exportSVG?.()}
                        className="rounded-lg border panel-border panel-bg px-2 py-2 text-[11px] font-medium text-app hover:border-indigo-500"
                        title="Download SVG"
                      >
                        SVG
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          activePlotControls.actions.exportJSON?.()
                        }
                        className="rounded-lg border panel-border panel-bg px-2 py-2 text-[11px] font-medium text-app hover:border-indigo-500"
                        title="Download JSON"
                      >
                        JSON
                      </button>
                    </div>
                    {activePlotControls.animation?.hasAnimation && (
                      <>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              activePlotControls.actions.exportGIF?.()
                            }
                            className="rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-2 py-2 text-[11px] font-medium text-indigo-100 hover:border-indigo-400 hover:bg-indigo-500/20 hover:text-white"
                            title="Download animated GIF"
                          >
                            GIF
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              activePlotControls.actions.exportMP4?.()
                            }
                            className="rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-2 py-2 text-[11px] font-medium text-indigo-100 hover:border-indigo-400 hover:bg-indigo-500/20 hover:text-white"
                            title="Download MP4 recording"
                          >
                            MP4
                          </button>
                        </div>
                        <p className="text-[10px] text-app opacity-70">
                          Animated downloads capture the current motion and may
                          take a few seconds to render.
                        </p>
                      </>
                    )}
                  </div>

                  <label className="flex flex-col gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-app">
                      Height
                    </span>
                    <input
                      type="range"
                      min={240}
                      max={960}
                      step={10}
                      value={activePlotControls.controls.height}
                      onChange={(e) =>
                        activePlotControls.actions.updateControls?.({
                          height: Number(e.target.value),
                          customHeight: Number(e.target.value),
                          sizePreset: "custom",
                        })
                      }
                      className="accent-indigo-500"
                    />
                    <span className="text-[11px] text-app opacity-70">
                      {activePlotControls.meta.displayWidth} ×{" "}
                      {activePlotControls.controls.height}px
                    </span>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-app">
                      Size Preset
                    </span>
                    <select
                      value={activePlotControls.controls.sizePreset}
                      onChange={(e) =>
                        activePlotControls.actions.setPreset?.(
                          e.target.value as SizePreset
                        )
                      }
                      className="rounded-lg border panel-border panel-bg px-3 py-2 text-xs text-app focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    >
                      {SIZE_PRESETS.map((preset) => (
                        <option key={preset.value} value={preset.value}>
                          {preset.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="flex items-center justify-between text-[11px] text-app opacity-70">
                    <span>Rendered size</span>
                    <span className="font-semibold text-app">
                      {activePlotControls.meta.displayWidth} ×{" "}
                      {activePlotControls.meta.displayHeight}
                    </span>
                  </div>

                  {activePlotControls.controls.sizePreset === "custom" && (
                    <label className="flex flex-col gap-2 rounded-xl border panel-border panel-bg p-3">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-app">
                        Custom Height
                      </span>
                      <input
                        type="range"
                        min={240}
                        max={1200}
                        step={10}
                        value={activePlotControls.controls.customHeight}
                        onChange={(e) =>
                          activePlotControls.actions.updateControls?.({
                            customHeight: Number(e.target.value),
                            height: Number(e.target.value),
                          })
                        }
                        className="accent-indigo-500"
                      />
                      <div className="flex items-center justify-between text-[11px] text-app opacity-70">
                        <span>Height</span>
                        <span className="tabular-nums text-app">
                          {activePlotControls.controls.customHeight}px
                        </span>
                      </div>
                      <input
                        type="number"
                        min={240}
                        max={1200}
                        value={activePlotControls.controls.customHeight}
                        onChange={(e) => {
                          const value = Math.max(
                            240,
                            Math.min(
                              1200,
                              Number(e.target.value) ||
                                activePlotControls.controls.customHeight
                            )
                          );
                          activePlotControls.actions.updateControls?.({
                            customHeight: value,
                            height: value,
                          });
                        }}
                        className="rounded-lg border panel-border panel-bg px-2 py-1 text-xs text-app"
                      />
                    </label>
                  )}

                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Title
                    </span>
                    <input
                      type="text"
                      placeholder="Add title"
                      value={activePlotControls.controls.titleText}
                      onChange={(e) =>
                        activePlotControls.actions.updateControls?.({
                          titleText: e.target.value,
                        })
                      }
                      className="rounded-lg border panel-border panel-bg px-3 py-2 text-xs text-app placeholder-slate-600 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-app">
                        Title Color
                      </span>
                      <input
                        type="color"
                        value={activePlotControls.controls.titleColor}
                        onChange={(e) =>
                          activePlotControls.actions.updateControls?.({
                            titleColor: e.target.value,
                          })
                        }
                        className="h-9 w-full cursor-pointer rounded-md border panel-border panel-bg p-1"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-app">
                        Axis Labels
                      </span>
                      <input
                        type="color"
                        value={activePlotControls.controls.axisLabelColor}
                        onChange={(e) =>
                          activePlotControls.actions.updateControls?.({
                            axisLabelColor: e.target.value,
                          })
                        }
                        className="h-9 w-full cursor-pointer rounded-md border panel-border panel-bg p-1"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-app">
                        Axis Titles
                      </span>
                      <input
                        type="color"
                        value={activePlotControls.controls.axisTitleColor}
                        onChange={(e) =>
                          activePlotControls.actions.updateControls?.({
                            axisTitleColor: e.target.value,
                          })
                        }
                        className="h-9 w-full cursor-pointer rounded-md border panel-border panel-bg p-1"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-app">
                        Background
                      </span>
                      <input
                        type="color"
                        value={activePlotControls.controls.backgroundColor}
                        onChange={(e) =>
                          activePlotControls.actions.updateControls?.({
                            backgroundColor: e.target.value,
                          })
                        }
                        className="h-9 w-full cursor-pointer rounded-md border panel-border panel-bg p-1"
                      />
                    </label>
                  </div>

                  <div className="grid gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        X Axis Title
                      </span>
                      <input
                        type="text"
                        placeholder="X axis"
                        value={activePlotControls.controls.xAxisTitle}
                        onChange={(e) =>
                          activePlotControls.actions.updateControls?.({
                            xAxisTitle: e.target.value,
                          })
                        }
                        className="rounded-lg border panel-border panel-bg px-3 py-2 text-xs text-app placeholder-slate-600 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Y Axis Title
                      </span>
                      <input
                        type="text"
                        placeholder="Y axis"
                        value={activePlotControls.controls.yAxisTitle}
                        onChange={(e) =>
                          activePlotControls.actions.updateControls?.({
                            yAxisTitle: e.target.value,
                          })
                        }
                        className="rounded-lg border panel-border panel-bg px-3 py-2 text-xs text-app placeholder-slate-600 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </label>
                  </div>

                  {(() => {
                    const summary = activePlotControls.dataSummary;
                    if (summary.kind !== "bar") return null;
                    return (
                      <section className="flex flex-col gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-app">
                          Data Points (
                          {summary.orientation === "horizontal"
                            ? "Y → Value"
                            : "X → Value"}
                          )
                        </span>
                        <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                          {summary.points.map((point) => (
                            <div
                              key={point.index}
                              className="flex items-center gap-2"
                            >
                              <input
                                type="text"
                                value={point.label}
                                onChange={(e) =>
                                  activePlotControls.actions.updatePointLabel?.(
                                    point.index,
                                    e.target.value
                                  )
                                }
                                className="w-28 flex-1 rounded-lg border panel-border panel-bg px-2 py-1 text-xs text-app"
                              />
                              <input
                                type="number"
                                value={point.value}
                                onChange={(e) =>
                                  activePlotControls.actions.updatePointValue?.(
                                    point.index,
                                    Number(e.target.value)
                                  )
                                }
                                className="w-20 rounded-lg border panel-border panel-bg px-2 py-1 text-xs text-app"
                              />
                            </div>
                          ))}
                        </div>
                      </section>
                    );
                  })()}

                  {(() => {
                    const summary = activePlotControls.dataSummary;
                    if (summary.kind !== "pie") return null;
                    return (
                      <section className="flex flex-col gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-app">
                          Slices ({summary.slices.length})
                        </span>
                        <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                          {summary.slices.map((slice) => (
                            <div
                              key={slice.index}
                              className="flex items-center gap-2"
                            >
                              <input
                                type="text"
                                value={slice.label}
                                onChange={(e) =>
                                  activePlotControls.actions.updatePointLabel?.(
                                    slice.index,
                                    e.target.value
                                  )
                                }
                                className="w-28 flex-1 rounded-lg border panel-border panel-bg px-2 py-1 text-xs text-app"
                              />
                              <input
                                type="number"
                                value={slice.value}
                                onChange={(e) =>
                                  activePlotControls.actions.updatePointValue?.(
                                    slice.index,
                                    Number(e.target.value)
                                  )
                                }
                                className="w-20 rounded-lg border panel-border panel-bg px-2 py-1 text-xs text-app"
                              />
                            </div>
                          ))}
                        </div>
                      </section>
                    );
                  })()}

                  {(() => {
                    const summary = activePlotControls.dataSummary;
                    if (summary.kind !== "heatmap") return null;
                    return (
                      <section className="flex flex-col gap-3">
                        <div className="flex flex-col gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-app">
                            Axis Labels
                          </span>
                          <div className="space-y-2">
                            <div className="space-y-1">
                              <p className="text-[10px] uppercase tracking-wide text-app">
                                X Axis
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {summary.xLabels.map((label, index) => (
                                  <input
                                    key={`hx-${index}`}
                                    type="text"
                                    value={label}
                                    onChange={(e) =>
                                      activePlotControls.actions.updateXAxisLabel?.(
                                        index,
                                        e.target.value
                                      )
                                    }
                                    className="w-20 rounded-lg border panel-border panel-bg px-2 py-1 text-xs text-app"
                                  />
                                ))}
                              </div>
                            </div>
                            <div className="space-y-1">
                              <p className="text-[10px] uppercase tracking-wide text-app">
                                Y Axis
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {summary.yLabels.map((label, index) => (
                                  <input
                                    key={`hy-${index}`}
                                    type="text"
                                    value={label}
                                    onChange={(e) =>
                                      activePlotControls.actions.updateYAxisLabel?.(
                                        index,
                                        e.target.value
                                      )
                                    }
                                    className="w-20 rounded-lg border panel-border panel-bg px-2 py-1 text-xs text-app"
                                  />
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                        <div className="space-y-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-app">
                            Heatmap Values
                          </span>
                          <div className="max-h-64 overflow-auto rounded-xl border panel-border panel-bg p-2">
                            <table className="w-full border-collapse text-[11px] text-app">
                              <thead>
                                <tr>
                                  <th className="p-1 text-left text-app opacity-70">
                                    {" "}
                                  </th>
                                  {summary.xLabels.map((label, index) => (
                                    <th
                                      key={`hx-head-${index}`}
                                      className="p-1 text-center font-normal text-app opacity-70"
                                    >
                                      {label || `X${index + 1}`}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {summary.values.map((row, yIndex) => (
                                  <tr key={`row-${yIndex}`}>
                                    <th className="p-1 text-left font-medium text-app opacity-70">
                                      {summary.yLabels[yIndex] ||
                                        `Y${yIndex + 1}`}
                                    </th>
                                    {row.map((cell, xIndex) => (
                                      <td
                                        key={`cell-${yIndex}-${xIndex}`}
                                        className="p-1 text-center"
                                      >
                                        <input
                                          type="number"
                                          value={cell}
                                          onChange={(e) =>
                                            activePlotControls.actions.updateHeatmapCell?.(
                                              xIndex,
                                              yIndex,
                                              Number(e.target.value)
                                            )
                                          }
                                          className="w-16 rounded border panel-border panel-bg px-2 py-1 text-xs text-app"
                                        />
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </section>
                    );
                  })()}
                </div>
                <div className="flex items-center justify-between gap-2 border-t panel-border panel-bg px-4 py-3">
                  <button
                    type="button"
                    onClick={activePlotControls.actions.resetControls}
                    className="inline-flex items-center gap-1 rounded-lg border panel-border panel-bg px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-app transition hover:border-indigo-500"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={activePlotControls.actions.closePanel}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-600/60 bg-indigo-600/80 px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-white transition hover:bg-indigo-500"
                  >
                    Done
                  </button>
                </div>
              </div>
            </aside>
          )}
        </div>

        <div className="hidden" aria-hidden="true">
          <PlotCanvas
            nodes={flowNodes}
            onNodesChange={handleNodesChange}
            onNodeSelect={handleCanvasNodeSelect}
            onTemplateSelect={handleTemplateSelect}
          />
        </div>
      </div>

      <div className="sr-only">
        <GraphViewer
          figure={editor.payload}
          summary={generationSummary}
          editable
          onFigureChange={(figure) => updateEditorField("payload", figure)}
          onGraphReady={setGraphElement}
        />
      </div>
    </div>
  );
};
