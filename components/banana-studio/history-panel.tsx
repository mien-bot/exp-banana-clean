"use client"

import { useState, useEffect } from "react"
import { createPortal } from "react-dom"
import { motion, AnimatePresence } from "framer-motion"
import { History, ImageIcon, Loader2, AlertCircle, X, Download } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface ProjectRecord {
  id: string
  sessionId: string
  title: string
  createdAt: string
}

interface GenerationRecord {
  id: string
  projectId: string
  analysisId: string | null
  promptUsed: string
  blobUrl: string
  createdAt: string
}

interface ProjectSnapshot {
  project: ProjectRecord
  analyses: unknown[]
  generations: GenerationRecord[]
}

interface HistoryPanelProps {
  sessionId?: string
  onSelectGeneration?: (generation: GenerationRecord) => void
  currentProjectId?: string
}

export function HistoryPanel({ sessionId, onSelectGeneration, currentProjectId }: HistoryPanelProps) {
  const [projects, setProjects] = useState<ProjectSnapshot[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isExpanded, setIsExpanded] = useState(true)
  const [lightboxImage, setLightboxImage] = useState<string | null>(null)

  // Close lightbox on Escape
  useEffect(() => {
    if (!lightboxImage) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxImage(null)
    }
    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [lightboxImage])

  const fetchHistory = async () => {
    if (!sessionId) {
      // Use a temp session for demo
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      const response = await fetch(`/api/projects?sessionId=${encodeURIComponent(sessionId)}`)
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Failed to fetch projects' }))
        throw new Error(errorData.error || 'Failed to fetch projects')
      }

      const data = await response.json()
      
      // Fetch each project's details to get generations
      const snapshots: ProjectSnapshot[] = []
      for (const project of data.projects || []) {
        try {
          const detailResponse = await fetch(`/api/projects/${project.id}?sessionId=${encodeURIComponent(sessionId)}`)
          if (detailResponse.ok) {
            const snapshot = await detailResponse.json()
            snapshots.push(snapshot)
          }
        } catch {
          // Skip failed project fetches
        }
      }

      setProjects(snapshots)
    } catch (err) {
      console.error('History fetch error:', err)
      // Don't show error to user — DB may not be reachable locally
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchHistory()
  }, [sessionId])

  // Group generations by project
  const allGenerations = projects.flatMap(p => 
    p.generations.map(g => ({ ...g, projectTitle: p.project.title }))
  ).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

  return (
    <>
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
          <History className="h-4 w-4 text-primary" />
          Generation History
        </h3>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setIsExpanded(!isExpanded)}
          className="h-7 px-2 text-muted-foreground"
        >
          {isExpanded ? 'Hide' : 'Show'}
        </Button>
      </div>

      <AnimatePresence mode="wait">
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="flex-1 overflow-hidden"
          >
            <div className="overflow-auto space-y-3 pr-2">
              {isLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="flex gap-3 p-2">
                      <div className="w-16 h-16 rounded-md bg-muted/50 animate-pulse" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3 w-24 bg-muted/50 rounded animate-pulse" />
                        <div className="h-3 w-32 bg-muted/50 rounded animate-pulse" />
                        <div className="h-2 w-16 bg-muted/50 rounded animate-pulse" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : error ? (
                <div className="flex flex-col items-center justify-center py-6 text-center">
                  <AlertCircle className="h-6 w-6 text-destructive mb-2" />
                  <p className="text-xs text-destructive">{error}</p>
                </div>
              ) : allGenerations.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <ImageIcon className="h-8 w-8 text-muted-foreground/50 mb-2" />
                  <p className="text-xs text-muted-foreground">
                    No generations yet
                  </p>
                  <p className="text-xs text-muted-foreground/70 mt-1">
                    Upload and generate to see history
                  </p>
                </div>
              ) : (
                allGenerations.slice(0, 20).map((gen) => (
                  <button
                    key={gen.id}
                    onClick={() => onSelectGeneration?.(gen)}
                    className={cn(
                      "w-full p-2 rounded-lg border border-border/50 bg-muted/20 hover:bg-muted/40 transition-colors text-left",
                      currentProjectId === gen.projectId && "ring-2 ring-primary/50"
                    )}
                  >
                    <div className="flex gap-3">
                      <div
                        className="w-16 h-16 rounded-md overflow-hidden bg-muted flex-shrink-0 cursor-pointer ring-0 hover:ring-2 hover:ring-primary/50 transition-all"
                        onClick={(e) => {
                          e.stopPropagation()
                          setLightboxImage(gen.blobUrl)
                        }}
                      >
                        <img
                          src={gen.blobUrl}
                          alt="Generated"
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = 'none'
                          }}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-foreground truncate">
                          {gen.projectTitle}
                        </p>
                        <p className="text-xs text-muted-foreground truncate mt-0.5">
                          {gen.promptUsed.slice(0, 50)}...
                        </p>
                        <p className="text-xs text-muted-foreground/70 mt-1">
                          {new Date(gen.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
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
                onClick={async () => {
                  await downloadImage(lightboxImage!, `exb-history-${Date.now()}.png`)
                }}
                className="absolute -top-3 -right-14 z-10 p-2 rounded-full bg-card border border-border/50 text-muted-foreground hover:text-foreground shadow-lg transition-colors"
              >
                <Download className="h-4 w-4" />
              </button>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxImage!}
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
