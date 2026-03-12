"use client"

import { useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Code2, LayoutGrid, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export interface AnalysisData {
  subject: string
  environment: string
  lighting: string
  materials: string[]
  composition: string
  camera_angle: string
  depth: string
  dominant_colors: string[]
  texture: string
  mood: string
  style_reference: string
  editable_regions: string[]
  preservation_notes: string[]
}

interface AnalysisPanelProps {
  analysisData: AnalysisData | null
  isAnalyzing: boolean
  error?: string | null
}

export function AnalysisPanel({ analysisData, isAnalyzing, error }: AnalysisPanelProps) {
  const [viewMode, setViewMode] = useState<"json" | "visual">("visual")

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          AI Analysis
        </h3>
        {analysisData && (
          <div className="flex items-center gap-1 p-1 bg-muted/50 rounded-lg">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setViewMode("visual")}
              className={cn(
                "h-7 px-2 text-xs",
                viewMode === "visual" ? "bg-background shadow-sm" : "text-muted-foreground"
              )}
            >
              <LayoutGrid className="h-3 w-3 mr-1" />
              Visual
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setViewMode("json")}
              className={cn(
                "h-7 px-2 text-xs",
                viewMode === "json" ? "bg-background shadow-sm" : "text-muted-foreground"
              )}
            >
              <Code2 className="h-3 w-3 mr-1" />
              JSON
            </Button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-hidden">
        <AnimatePresence mode="wait">
          {isAnalyzing ? (
            <motion.div
              key="analyzing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="h-full flex flex-col items-center justify-center"
            >
              <div className="space-y-4 w-full max-w-xs">
                {[...Array(6)].map((_, i) => (
                  <motion.div
                    key={i}
                    className="h-4 bg-muted rounded"
                    initial={{ opacity: 0.3 }}
                    animate={{ opacity: [0.3, 0.6, 0.3] }}
                    transition={{
                      duration: 1.5,
                      repeat: Infinity,
                      delay: i * 0.1,
                    }}
                    style={{ width: `${70 + Math.random() * 30}%` }}
                  />
                ))}
              </div>
            </motion.div>
          ) : !analysisData ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="h-full flex flex-col items-center justify-center text-center p-6"
            >
              {error ? (
                <>
                  <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-destructive/10 border border-destructive/20 mb-4">
                    <Sparkles className="h-6 w-6 text-destructive" />
                  </div>
                  <p className="text-sm text-destructive">
                    {error}
                  </p>
                </>
              ) : (
                <>
                  <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-muted/50 border border-border/50 mb-4">
                    <Sparkles className="h-6 w-6 text-muted-foreground" />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Upload an image to see AI-extracted properties
                  </p>
                </>
              )}
            </motion.div>
          ) : viewMode === "json" ? (
            <motion.div
              key="json"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="h-full overflow-auto"
            >
              <pre className="p-4 bg-muted/30 rounded-xl text-xs font-mono overflow-auto h-full border border-border/50">
                <code className="text-foreground/80">
                  {JSON.stringify(analysisData, null, 2).split('\n').map((line, i) => (
                    <div key={i} className="leading-relaxed">
                      {line.includes(':') ? (
                        <>
                          <span className="text-accent">{line.split(':')[0]}</span>
                          <span className="text-muted-foreground">:</span>
                          <span className="text-foreground/70">{line.split(':').slice(1).join(':')}</span>
                        </>
                      ) : (
                        <span className="text-primary">{line}</span>
                      )}
                    </div>
                  ))}
                </code>
              </pre>
            </motion.div>
          ) : (
            <motion.div
              key="visual"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="h-full overflow-auto space-y-4 pr-2"
            >
              <PropertyItem label="Subject" value={analysisData.subject} />
              <PropertyItem label="Environment" value={analysisData.environment} />
              <PropertyItem label="Lighting" value={analysisData.lighting} />
              <PropertyItem label="Composition" value={analysisData.composition} />
              <PropertyItem label="Camera Angle" value={analysisData.camera_angle} />
              <PropertyItem label="Depth" value={analysisData.depth} />
              <PropertyItem label="Texture" value={analysisData.texture} />
              <PropertyItem label="Mood" value={analysisData.mood} />
              <PropertyItem label="Style Reference" value={analysisData.style_reference} />
              
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground uppercase tracking-wide">Materials</label>
                <div className="flex flex-wrap gap-2">
                  {analysisData.materials.map((material, i) => (
                    <span key={i} className="px-2 py-1 bg-muted/50 rounded-md text-xs text-foreground border border-border/50">
                      {material}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs text-muted-foreground uppercase tracking-wide">Dominant Colors</label>
                <div className="flex flex-wrap gap-2">
                  {analysisData.dominant_colors.map((color, i) => (
                    <span key={i} className="px-2 py-1 bg-primary/10 rounded-md text-xs text-primary border border-primary/20">
                      {color}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs text-muted-foreground uppercase tracking-wide">Editable Regions</label>
                <div className="flex flex-wrap gap-2">
                  {analysisData.editable_regions.map((region, i) => (
                    <span key={i} className="px-2 py-1 bg-accent/10 rounded-md text-xs text-accent border border-accent/20">
                      {region}
                    </span>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

function PropertyItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <label className="text-xs text-muted-foreground uppercase tracking-wide">{label}</label>
      <p className="text-sm text-foreground">{value}</p>
    </div>
  )
}
