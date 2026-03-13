"use client"

import { useState, useEffect } from "react"
import { motion } from "framer-motion"
import { Wand2, Sparkles, Lock, Eye, Layers } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import type { AnalysisData } from "./analysis-panel"
import type { ElementOverrides } from "@/lib/prompt-builder"

const stylePresets = [
  "Editorial Luxury",
  "Soft Minimal",
  "Cinematic Mood",
  "Scandinavian Natural",
  "High-Contrast Modern",
  "Warm Hospitality",
  "Photoreal Material",
  "Pencil Sketch",
  "Watercolor",
  "Ink Line Work",
  "Oil Painting",
  "Charcoal Drawing",
  "Marker Render",
  "Blueprint Technical",
  "Pastel Soft",
  "Gouache Illustration",
  "Collage Mixed Media",
]

const ALL_ELEMENTS: { key: keyof ElementOverrides; label: string }[] = [
  { key: 'lighting', label: 'Lighting' },
  { key: 'materials', label: 'Materials' },
  { key: 'color_palette', label: 'Color Palette' },
  { key: 'building_type', label: 'Building Type' },
  { key: 'spatial_elements', label: 'Spatial Elements' },
]

const CONFIDENCE_THRESHOLD = 0.4

interface PromptPanelProps {
  analysisData: AnalysisData | null
  hasImage: boolean
  onGenerate: (prompt: string, settings: GenerationSettings) => void
  isGenerating: boolean
  error?: string | null
}

export interface GenerationSettings {
  style: string
  preserveGeometry: boolean
  preserveView: boolean
  stylizationStrength: number
  materialRealism: number
  promptAdherence: number
  elementOverrides: ElementOverrides
}

export function PromptPanel({ analysisData, hasImage, onGenerate, isGenerating, error }: PromptPanelProps) {
  const [prompt, setPrompt] = useState("")
  const [selectedStyle, setSelectedStyle] = useState("Editorial Luxury")
  const [preserveGeometry, setPreserveGeometry] = useState(true)
  const [preserveView, setPreserveView] = useState(true)
  const [stylizationStrength, setStylizationStrength] = useState([70])
  const [materialRealism, setMaterialRealism] = useState([85])
  const [promptAdherence, setPromptAdherence] = useState([75])
  const [elementOverrides, setElementOverrides] = useState<ElementOverrides>({})

  // Reset element overrides when analysis data changes
  useEffect(() => {
    setElementOverrides({})
  }, [analysisData])

  const isDisabled = !hasImage

  const handleGenerate = () => {
    onGenerate(prompt, {
      style: selectedStyle,
      preserveGeometry,
      preserveView,
      stylizationStrength: stylizationStrength[0],
      materialRealism: materialRealism[0],
      promptAdherence: promptAdherence[0],
      elementOverrides,
    })
  }

  const handleOverrideChange = (key: keyof ElementOverrides, value: string) => {
    setElementOverrides((prev) => ({
      ...prev,
      [key]: value,
    }))
  }

  const getDetectedValue = (key: string): string => {
    if (!analysisData?.categories) return ""
    const val = analysisData.categories[key as keyof typeof analysisData.categories]
    if (Array.isArray(val)) return val.join(", ")
    if (typeof val === "string") return val
    return ""
  }

  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between mb-5">
        <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
          <Wand2 className="h-4 w-4 text-primary" />
          Prompt Controls
        </h3>
      </div>

      <div className={cn("space-y-6", isDisabled && "opacity-50 pointer-events-none")}>
        {/* Top: Prompt + Element Overrides side by side */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left column: Prompt + Style Presets */}
          <div className="space-y-5">
            {/* Prompt Input */}
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground uppercase tracking-wide">
                Transformation Prompt
              </Label>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Change the floor to warm travertine, make the sofa deep olive boucle, add a more editorial luxury atmosphere..."
                className="w-full h-28 px-3 py-2 bg-muted/30 border border-border/50 rounded-xl text-sm text-foreground placeholder:text-muted-foreground/50 resize-none focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50"
                disabled={isDisabled}
              />
            </div>

            {/* Style Presets */}
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground uppercase tracking-wide">
                Style Preset
              </Label>
              <div className="flex flex-wrap gap-2">
                {stylePresets.map((style) => (
                  <button
                    key={style}
                    onClick={() => setSelectedStyle(style)}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-medium transition-all",
                      selectedStyle === style
                        ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20"
                        : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground border border-border/50"
                    )}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right column: Detected Element Overrides — filtered by confidence */}
          <div className="space-y-5">
            {analysisData?.categories ? (
              <div className="space-y-3">
                <Label className="text-xs text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
                  <Layers className="h-3 w-3" />
                  Prominent Elements
                </Label>
                <div className="space-y-2.5">
                  {ALL_ELEMENTS
                    .filter(({ key }) => {
                      const detected = getDetectedValue(key)
                      if (!detected) return false
                      const conf = analysisData.confidence?.[key] ?? 0
                      return conf >= CONFIDENCE_THRESHOLD
                    })
                    .sort((a, b) => {
                      const confA = analysisData.confidence?.[a.key] ?? 0
                      const confB = analysisData.confidence?.[b.key] ?? 0
                      return confB - confA
                    })
                    .map(({ key, label }) => {
                      const detected = getDetectedValue(key)
                      const conf = analysisData.confidence?.[key] ?? 0
                      return (
                        <div key={key} className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-foreground">{label}</span>
                            <span className="text-xs text-muted-foreground bg-muted/50 px-1.5 py-0.5 rounded border border-border/30 truncate max-w-[240px]">
                              {detected}
                            </span>
                            <span className="text-[10px] text-muted-foreground/60 ml-auto">
                              {Math.round(conf * 100)}%
                            </span>
                          </div>
                          <input
                            type="text"
                            value={elementOverrides[key] ?? ""}
                            onChange={(e) => handleOverrideChange(key, e.target.value)}
                            placeholder={`Override: describe changes...`}
                            className="w-full px-2.5 py-1.5 bg-muted/20 border border-border/40 rounded-lg text-xs text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-primary/40 focus:border-primary/40"
                          />
                        </div>
                      )
                    })}
                  {ALL_ELEMENTS.filter(({ key }) => {
                    const detected = getDetectedValue(key)
                    const conf = analysisData.confidence?.[key] ?? 0
                    return detected && conf >= CONFIDENCE_THRESHOLD
                  }).length === 0 && (
                    <p className="text-xs text-muted-foreground/50">
                      No high-confidence elements detected
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center h-full text-xs text-muted-foreground/50">
                Upload and analyze an image to see detected elements
              </div>
            )}
          </div>
        </div>

        {/* Bottom: Settings row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-border/30">
          {/* Sliders */}
          <div className="space-y-3">
            <SliderControl
              label="Stylization Strength"
              value={stylizationStrength}
              onChange={setStylizationStrength}
            />
            <SliderControl
              label="Material Realism"
              value={materialRealism}
              onChange={setMaterialRealism}
            />
            <SliderControl
              label="Prompt Adherence"
              value={promptAdherence}
              onChange={setPromptAdherence}
            />
          </div>

          {/* Toggle + Generate */}
          <div className="flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between py-1">
              <div className="flex items-center gap-2">
                <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                <Label className="text-xs text-foreground">Preserve Geometry</Label>
              </div>
              <Switch
                checked={preserveGeometry}
                onCheckedChange={setPreserveGeometry}
              />
            </div>
            <div className="flex items-center justify-between py-1">
              <div className="flex items-center gap-2">
                <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                <Label className="text-xs text-foreground">Preserve View</Label>
              </div>
              <Switch
                checked={preserveView}
                onCheckedChange={setPreserveView}
              />
            </div>

            {/* Error Display */}
            {error && (
              <div className="p-2 bg-destructive/10 border border-destructive/20 rounded-lg">
                <p className="text-xs text-destructive text-center">{error}</p>
              </div>
            )}

            {/* Generate Button */}
            <motion.div className="mt-auto">
              <Button
                onClick={handleGenerate}
                disabled={isDisabled || isGenerating}
                className="w-full h-12 bg-primary text-primary-foreground hover:bg-primary/90 shadow-lg shadow-primary/25 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isGenerating ? (
                  <>
                    <Sparkles className="mr-2 h-4 w-4 animate-pulse" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Sparkles className="mr-2 h-4 w-4" />
                    Generate with EXB
                  </>
                )}
              </Button>
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  )
}

function SliderControl({
  label,
  value,
  onChange,
}: {
  label: string
  value: number[]
  onChange: (value: number[]) => void
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <Label className="text-xs text-muted-foreground">{label}</Label>
        <span className="text-xs text-foreground font-medium">{value[0]}%</span>
      </div>
      <Slider
        value={value}
        onValueChange={onChange}
        max={100}
        step={5}
        className="w-full"
      />
    </div>
  )
}
