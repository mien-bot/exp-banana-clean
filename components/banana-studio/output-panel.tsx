"use client"

import { useState, useRef, useEffect } from "react"
import { createPortal } from "react-dom"
import { motion, AnimatePresence } from "framer-motion"
import { ImageIcon, Layers, SlidersHorizontal, Check, Loader2, Download, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { GenerationSettings } from "./prompt-panel"

type GenerationPhase = "idle" | "sending" | "applying" | "rendering" | "complete"

interface OutputPanelProps {
  originalImage: string | null
  generatedImage: string | null
  isGenerating: boolean
  generationPhase: GenerationPhase
  settings: GenerationSettings | null
  prompt: string
}

const phaseMessages: Record<GenerationPhase, string> = {
  idle: "",
  sending: "Sending instructions to Nano Banana...",
  applying: "Applying structured edit...",
  rendering: "Rendering final image...",
  complete: "Generation complete",
}

export function OutputPanel({
  originalImage,
  generatedImage,
  isGenerating,
  generationPhase,
  settings,
  prompt,
}: OutputPanelProps) {
  const [viewMode, setViewMode] = useState<"side-by-side" | "compare">("side-by-side")
  const [comparePosition, setComparePosition] = useState(50)
  const compareRef = useRef<HTMLDivElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [lightboxImage, setLightboxImage] = useState<string | null>(null)

  const handleMouseDown = () => setIsDragging(true)
  const handleMouseUp = () => setIsDragging(false)

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging || !compareRef.current) return
      const rect = compareRef.current.getBoundingClientRect()
      const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width))
      setComparePosition((x / rect.width) * 100)
    }

    if (isDragging) {
      window.addEventListener("mousemove", handleMouseMove)
      window.addEventListener("mouseup", handleMouseUp)
    }

    return () => {
      window.removeEventListener("mousemove", handleMouseMove)
      window.removeEventListener("mouseup", handleMouseUp)
    }
  }, [isDragging])

  // Close lightbox on Escape
  useEffect(() => {
    if (!lightboxImage) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxImage(null)
    }
    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [lightboxImage])

  const showOutput = originalImage && (generatedImage || isGenerating)

  return (
    <>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
            <Layers className="h-5 w-5 text-primary" />
            Output Preview
          </h3>
          {generatedImage && (
            <div className="flex items-center gap-1 p-1 bg-muted/50 rounded-lg">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setViewMode("side-by-side")}
                className={cn(
                  "h-8 px-3 text-xs",
                  viewMode === "side-by-side" ? "bg-background shadow-sm" : "text-muted-foreground"
                )}
              >
                Side by Side
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setViewMode("compare")}
                className={cn(
                  "h-8 px-3 text-xs",
                  viewMode === "compare" ? "bg-background shadow-sm" : "text-muted-foreground"
                )}
              >
                Compare Slider
              </Button>
            </div>
          )}
        </div>

        <AnimatePresence mode="wait">
          {!showOutput ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center py-20 text-center"
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-muted/50 border border-border/50 mb-4">
                <ImageIcon className="h-8 w-8 text-muted-foreground" />
              </div>
              <p className="text-muted-foreground">
                Upload an image and generate to see the output
              </p>
            </motion.div>
          ) : (
            <motion.div
              key="output"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              {/* Generation Status */}
              {isGenerating && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-center gap-3 p-4 bg-primary/10 border border-primary/20 rounded-xl"
                >
                  <Loader2 className="h-5 w-5 text-primary animate-spin" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-foreground">
                      {phaseMessages[generationPhase]}
                    </p>
                    <div className="flex items-center gap-2 mt-2">
                      {(["sending", "applying", "rendering"] as const).map((phase, i) => (
                        <div key={phase} className="flex items-center gap-2">
                          <div
                            className={cn(
                              "h-2 w-2 rounded-full transition-all",
                              generationPhase === phase
                                ? "bg-primary animate-pulse"
                                : ["sending", "applying", "rendering"].indexOf(generationPhase) > i
                                ? "bg-primary"
                                : "bg-muted"
                            )}
                          />
                          {i < 2 && <div className="w-8 h-0.5 bg-muted" />}
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Images */}
              {viewMode === "side-by-side" ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <ImageCard
                    label="Original"
                    imageUrl={originalImage}
                    onImageClick={setLightboxImage}
                  />
                  <ImageCard
                    label="Generated"
                    imageUrl={generatedImage}
                    isLoading={isGenerating}
                    downloadable
                    onImageClick={setLightboxImage}
                  />
                </div>
              ) : (
                <div
                  ref={compareRef}
                  className="relative aspect-video rounded-xl overflow-hidden border border-border/50 cursor-ew-resize select-none"
                >
                  {/* Original (background) */}
                  {originalImage && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={originalImage}
                      alt="Original"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  )}

                  {/* Generated (clipped) */}
                  {generatedImage && (
                    <div
                      className="absolute inset-0 overflow-hidden"
                      style={{ clipPath: `inset(0 ${100 - comparePosition}% 0 0)` }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={generatedImage}
                        alt="Generated"
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    </div>
                  )}

                  {/* Slider handle */}
                  <div
                    className="absolute top-0 bottom-0 w-1 bg-foreground/80 cursor-ew-resize"
                    style={{ left: `${comparePosition}%`, transform: "translateX(-50%)" }}
                    onMouseDown={handleMouseDown}
                  >
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 bg-foreground rounded-full flex items-center justify-center shadow-lg">
                      <SlidersHorizontal className="h-4 w-4 text-background" />
                    </div>
                  </div>

                  {/* Labels */}
                  <div className="absolute bottom-3 left-3 px-2 py-1 bg-background/80 backdrop-blur-sm rounded text-xs font-medium">
                    Original
                  </div>
                  <div className="absolute bottom-3 right-3 px-2 py-1 bg-background/80 backdrop-blur-sm rounded text-xs font-medium">
                    Generated
                  </div>
                </div>
              )}

              {/* Metadata */}
              {generatedImage && settings && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 }}
                  className="grid grid-cols-1 md:grid-cols-2 gap-4"
                >
                  <div className="p-4 bg-card border border-border/50 rounded-xl space-y-3">
                    <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <Check className="h-4 w-4 text-primary" />
                      Generation Details
                    </h4>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Style</span>
                        <span className="text-foreground">{settings.style}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Stylization</span>
                        <span className="text-foreground">{settings.stylizationStrength}%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Realism</span>
                        <span className="text-foreground">{settings.materialRealism}%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Geometry</span>
                        <span className="text-foreground">{settings.preserveGeometry ? "Preserved" : "Modified"}</span>
                      </div>
                      {settings.elementOverrides && Object.keys(settings.elementOverrides).length > 0 && (
                        <div className="pt-2 border-t border-border/30 space-y-1.5">
                          <span className="text-xs text-muted-foreground font-medium">Overrides</span>
                          {Object.entries(settings.elementOverrides).map(([key, value]) =>
                            value ? (
                              <div key={key} className="flex justify-between gap-2">
                                <span className="text-muted-foreground capitalize">{key.replace(/_/g, ' ')}</span>
                                <span className="text-foreground text-right truncate max-w-[160px]">{value}</span>
                              </div>
                            ) : null
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="p-4 bg-card border border-border/50 rounded-xl space-y-3">
                    <h4 className="text-sm font-semibold text-foreground">Prompt Summary</h4>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {prompt || "No custom prompt provided"}
                    </p>
                    {settings.style && (
                      <span className="inline-block px-2 py-0.5 bg-accent/10 text-accent text-xs rounded border border-accent/20">
                        {settings.style}
                      </span>
                    )}
                  </div>
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Floating Lightbox — portaled to body to escape backdrop-filter containing block */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {lightboxImage && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8"
              onClick={() => setLightboxImage(null)}
            >
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-background/70 backdrop-blur-md"
                onClick={() => setLightboxImage(null)}
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="relative max-w-[90vw] max-h-[90vh]"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  onClick={() => setLightboxImage(null)}
                  className="absolute -top-3 -right-3 z-10 p-2 rounded-full bg-card border border-border/50 text-muted-foreground hover:text-foreground shadow-lg transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
                <button
                  onClick={() => downloadImage(lightboxImage, `exb-${Date.now()}.png`)}
                  className="absolute -top-3 -right-14 z-10 p-2 rounded-full bg-card border border-border/50 text-muted-foreground hover:text-foreground shadow-lg transition-colors"
                >
                  <Download className="h-4 w-4" />
                </button>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={lightboxImage}
                  alt="Full size preview"
                  className="max-w-[90vw] max-h-[90vh] object-contain rounded-2xl border border-border/50 shadow-2xl"
                />
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  )
}

async function downloadImage(url: string, filename: string) {
  let blobUrl: string | null = null
  try {
    let blob: Blob
    if (url.startsWith('data:')) {
      // Handle data URLs by converting directly to blob
      const [header, data] = url.split(',')
      const mime = header.match(/:(.*?);/)?.[1] || 'image/png'
      const binary = atob(data)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
      blob = new Blob([bytes], { type: mime })
    } else {
      // Proxy through our API to avoid CORS issues with R2/external URLs
      const proxyUrl = `/api/download?url=${encodeURIComponent(url)}`
      const response = await fetch(proxyUrl)
      blob = await response.blob()
    }
    blobUrl = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = blobUrl
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  } catch (err) {
    console.error('Download failed:', err)
  } finally {
    if (blobUrl) setTimeout(() => URL.revokeObjectURL(blobUrl!), 1000)
  }
}

function ImageCard({
  label,
  imageUrl,
  isLoading = false,
  downloadable = false,
  onImageClick,
}: {
  label: string
  imageUrl: string | null
  isLoading?: boolean
  downloadable?: boolean
  onImageClick: (url: string) => void
}) {
  return (
    <div className="relative aspect-video rounded-xl overflow-hidden border border-border/50 bg-muted/30 group transition-all duration-300 hover:scale-[1.02] hover:shadow-xl hover:shadow-primary/10">
      {imageUrl ? (
        <>
          <motion.img
            src={imageUrl}
            alt={label}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3 }}
            className="w-full h-full object-cover cursor-pointer"
            onClick={() => onImageClick(imageUrl)}
          />
          {downloadable && (
            <button
              onClick={() => downloadImage(imageUrl, `exb-generated-${Date.now()}.png`)}
              className="absolute top-3 right-3 p-2 bg-background/80 backdrop-blur-sm rounded-lg border border-border/50 text-foreground opacity-0 group-hover:opacity-100 transition-opacity hover:bg-background"
            >
              <Download className="h-4 w-4" />
            </button>
          )}
        </>
      ) : isLoading ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="space-y-4 w-full h-full p-4">
            <motion.div
              className="w-full h-full bg-muted/50 rounded-lg"
              animate={{ opacity: [0.3, 0.6, 0.3] }}
              transition={{ duration: 1.5, repeat: Infinity }}
            />
          </div>
        </div>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <ImageIcon className="h-8 w-8 text-muted-foreground/30" />
        </div>
      )}
      <div className="absolute bottom-3 left-3 px-2 py-1 bg-background/80 backdrop-blur-sm rounded text-xs font-medium">
        {label}
      </div>
    </div>
  )
}
