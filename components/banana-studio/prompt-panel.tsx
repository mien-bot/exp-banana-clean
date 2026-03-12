"use client"

import { useState } from "react"
import { motion } from "framer-motion"
import { Wand2, Sparkles, Lock } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import type { AnalysisData } from "./analysis-panel"

const stylePresets = [
  "Editorial Luxury",
  "Soft Minimal",
  "Cinematic Mood",
  "Scandinavian Natural",
  "High-Contrast Modern",
  "Warm Hospitality",
  "Retail Visual",
  "Photoreal Material",
]

interface PromptPanelProps {
  analysisData: AnalysisData | null
  onGenerate: (prompt: string, settings: GenerationSettings) => void
  isGenerating: boolean
  error?: string | null
}

export interface GenerationSettings {
  style: string
  selectedRegions: string[]
  preserveGeometry: boolean
  stylizationStrength: number
  materialRealism: number
  promptAdherence: number
}

export function PromptPanel({ analysisData, onGenerate, isGenerating, error }: PromptPanelProps) {
  const [prompt, setPrompt] = useState("")
  const [selectedStyle, setSelectedStyle] = useState("Editorial Luxury")
  const [selectedRegions, setSelectedRegions] = useState<string[]>([])
  const [preserveGeometry, setPreserveGeometry] = useState(true)
  const [stylizationStrength, setStylizationStrength] = useState([70])
  const [materialRealism, setMaterialRealism] = useState([85])
  const [promptAdherence, setPromptAdherence] = useState([75])

  const isDisabled = !analysisData

  const handleGenerate = () => {
    onGenerate(prompt, {
      style: selectedStyle,
      selectedRegions,
      preserveGeometry,
      stylizationStrength: stylizationStrength[0],
      materialRealism: materialRealism[0],
      promptAdherence: promptAdherence[0],
    })
  }

  const toggleRegion = (region: string) => {
    setSelectedRegions((prev) =>
      prev.includes(region)
        ? prev.filter((r) => r !== region)
        : [...prev, region]
    )
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
          <Wand2 className="h-4 w-4 text-primary" />
          Prompt Controls
        </h3>
      </div>

      <div className={cn("flex-1 overflow-auto space-y-5 pr-2", isDisabled && "opacity-50 pointer-events-none")}>
        {/* Prompt Input */}
        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground uppercase tracking-wide">
            Transformation Prompt
          </Label>
          <div className="relative">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Change the floor to warm travertine, make the sofa deep olive boucle, add a more editorial luxury atmosphere..."
              className="w-full h-24 px-3 py-2 bg-muted/30 border border-border/50 rounded-xl text-sm text-foreground placeholder:text-muted-foreground/50 resize-none focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50"
              disabled={isDisabled}
            />
          </div>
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

        {/* Editable Regions */}
        {analysisData && (
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground uppercase tracking-wide">
              Regions to Edit
            </Label>
            <div className="flex flex-wrap gap-2">
              {analysisData.editable_regions.map((region) => (
                <button
                  key={region}
                  onClick={() => toggleRegion(region)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-medium transition-all",
                    selectedRegions.includes(region)
                      ? "bg-accent text-accent-foreground shadow-lg shadow-accent/20"
                      : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground border border-border/50"
                  )}
                >
                  {region}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Toggles */}
        <div className="flex items-center justify-between py-2">
          <div className="flex items-center gap-2">
            <Lock className="h-3.5 w-3.5 text-muted-foreground" />
            <Label className="text-xs text-foreground">Preserve Geometry</Label>
          </div>
          <Switch
            checked={preserveGeometry}
            onCheckedChange={setPreserveGeometry}
          />
        </div>

        {/* Sliders */}
        <div className="space-y-4">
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
      </div>

      {/* Error Display */}
      {error && (
        <div className="mb-3 p-2 bg-destructive/10 border border-destructive/20 rounded-lg">
          <p className="text-xs text-destructive text-center">{error}</p>
        </div>
      )}

      {/* Generate Button */}
      <motion.div className="pt-4 mt-auto">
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
              Generate with Nano Banana
            </>
          )}
        </Button>
      </motion.div>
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
    <div className="space-y-2">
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
