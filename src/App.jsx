import { useState, useRef } from 'react'
import Shader from './Shader'

const glass = {
  backdropFilter: 'blur(12px) saturate(1.2)',
  WebkitBackdropFilter: 'blur(12px) saturate(1.2)',
  background: 'rgba(255,255,255,0.06)',
  border: '1px solid rgba(255,255,255,0.12)',
  boxShadow: 'rgba(255,255,255,0.08) 0 1px 0 inset, rgba(0,0,0,0.30) 0 8px 32px',
}

function loadMedia(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    if (file.type.startsWith('video/')) {
      const el = document.createElement('video')
      el.src = url
      el.loop = true
      el.muted = true
      el.playsInline = true
      el.onloadedmetadata = () => {
        el.play()
        resolve({ type: 'video', url, element: el, aspect: el.videoWidth / el.videoHeight })
      }
    } else {
      const img = new Image()
      img.onload = () => resolve({ type: 'image', url, element: null, aspect: img.naturalWidth / img.naturalHeight })
      img.src = url
    }
  })
}

export default function App() {
  const [media,    setMedia]    = useState(null)
  const [sparkle,  setSparkle]  = useState(0.5)
  const [choppy,   setChoppy]   = useState(0.0)
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef(null)

  async function handleFile(file) {
    if (!file) return
    if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) return
    const m = await loadMedia(file)
    setMedia(m)
  }

  function clearMedia() {
    if (media?.url) URL.revokeObjectURL(media.url)
    if (media?.element) { media.element.pause(); media.element.src = '' }
    setMedia(null)
    setSparkle(0.5)
    setChoppy(0.0)
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#000', overflow: 'hidden' }}>
      {!media ? (
        // ── Drop zone ─────────────────────────────────────────────────────────
        <div
          style={{
            position: 'absolute', inset: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer',
          }}
          onDrop={e => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files[0]) }}
          onDragOver={e => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onClick={() => inputRef.current.click()}
        >
          <div style={{
            border: `2px dashed ${dragging ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.12)'}`,
            borderRadius: 36,
            padding: '72px 96px',
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20,
            transition: 'border-color 0.2s ease, background 0.2s ease',
            background: dragging ? 'rgba(255,255,255,0.03)' : 'transparent',
          }}>
            <svg width="44" height="44" viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M22 8v20M14 16l8-8 8 8" stroke="rgba(255,255,255,0.35)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M8 32h28" stroke="rgba(255,255,255,0.20)" strokeWidth="2.5" strokeLinecap="round"/>
              <path d="M8 37h28" stroke="rgba(255,255,255,0.10)" strokeWidth="2.5" strokeLinecap="round"/>
            </svg>
            <div style={{ textAlign: 'center', userSelect: 'none' }}>
              <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: 17, fontWeight: 500, letterSpacing: '-0.4px' }}>
                Drop an image or video
              </div>
              <div style={{ color: 'rgba(255,255,255,0.25)', fontSize: 13, marginTop: 8, letterSpacing: '-0.2px' }}>
                or click to browse
              </div>
            </div>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/*,video/*"
            style={{ display: 'none' }}
            onChange={e => handleFile(e.target.files[0])}
          />
        </div>
      ) : (
        // ── Shader view ───────────────────────────────────────────────────────
        <>
          <Shader media={media} sparkle={sparkle} choppy={choppy} />

          {/* Controls panel */}
          <div style={{
            position: 'fixed', top: 24, right: 24,
            display: 'flex', flexDirection: 'column', gap: 10,
            zIndex: 10,
          }}>
            {/* Sliders */}
            <div style={{
              ...glass,
              borderRadius: 20,
              padding: '18px 22px',
              display: 'flex', flexDirection: 'column', gap: 16,
              minWidth: 220,
            }}>
              {[
                { label: 'Sparkle', value: sparkle, set: setSparkle },
                { label: 'Choppy',  value: choppy,  set: setChoppy  },
              ].map(({ label, value, set }) => (
                <div key={label}>
                  <div style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    marginBottom: 8,
                  }}>
                    <span style={{ fontSize: 13, fontWeight: 500, color: 'rgba(255,255,255,0.55)', letterSpacing: '-0.2px' }}>
                      {label}
                    </span>
                    <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.30)', fontVariantNumeric: 'tabular-nums' }}>
                      {Math.round(value * 100)}
                    </span>
                  </div>
                  <input
                    type="range" min="0" max="1" step="0.01"
                    value={value}
                    onChange={e => set(parseFloat(e.target.value))}
                  />
                </div>
              ))}
            </div>

            {/* New file button */}
            <button
              onClick={clearMedia}
              style={{
                ...glass,
                borderRadius: 999,
                padding: '10px 18px',
                cursor: 'pointer',
                color: 'rgba(255,255,255,0.50)',
                fontSize: 13,
                fontWeight: 500,
                letterSpacing: '-0.2px',
                textAlign: 'center',
              }}
            >
              ← New file
            </button>
          </div>
        </>
      )}
    </div>
  )
}
