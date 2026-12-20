'use client'

import React, { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useStore } from '@/lib/store'
import { loadSnapshot, saveSnapshot, SNAPSHOT_KEYS, type Snapshot } from '@/lib/snapshot-cache'

/**
 * アプリ起動時に Supabase からデータを読み込み、ストアに反映する。
 * 読み込み中はローディング画面、失敗時はエラー表示＋再試行ボタンを出す。
 *
 * /reception 配下は顧客情報以外に触れさせない受付専用ページのため、
 * ここで全テーブルを一括取得する hydrate() を意図的にスキップする。
 */
export default function CloudSyncInit({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const isReception = pathname?.startsWith('/reception') ?? false
  const hydrate = useStore(s => s.hydrate)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const hasCache = useRef(false)

  useEffect(() => {
    if (isReception) return
    let cancelled = false
    let unsubscribe: (() => void) | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    setStatus('loading')

    // 変更があれば1秒後にキャッシュへ保存（最新状態を次回起動で即表示するため）
    const startAutoSave = () => {
      unsubscribe = useStore.subscribe(state => {
        clearTimeout(timer)
        timer = setTimeout(() => {
          const snap = Object.fromEntries(SNAPSHOT_KEYS.map(k => [k, state[k]])) as Snapshot
          saveSnapshot(snap)
        }, 1000)
      })
    }

    ;(async () => {
      // 1) 前回のデータがあれば先に表示（待たせない）
      const cached = await loadSnapshot()
      if (cancelled) return
      if (cached) {
        useStore.setState(cached as Partial<ReturnType<typeof useStore.getState>>)
        hasCache.current = true
        setStatus('ready')
      }
      // 2) 裏で最新データを取得して差し替え
      try {
        await hydrate()
        if (cancelled) return
        setStatus('ready')
        startAutoSave()
        // 変更がなくても今回の取得結果をキャッシュへ保存
        const s = useStore.getState()
        saveSnapshot(Object.fromEntries(SNAPSHOT_KEYS.map(k => [k, s[k]])) as Snapshot)
      } catch {
        // キャッシュ表示中なら画面はそのまま（オフライン等）。キャッシュがなければエラー画面。
        if (!cancelled && !hasCache.current) setStatus('error')
      }
    })()

    return () => {
      cancelled = true
      clearTimeout(timer)
      unsubscribe?.()
    }
  }, [hydrate, isReception])

  if (isReception) return <>{children}</>

  if (status === 'error') {
    return (
      <div
        style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          height: '100dvh', gap: 12, backgroundColor: '#f8fafc', padding: 24, textAlign: 'center',
        }}
      >
        <p style={{ fontSize: 14, color: '#e53935', margin: 0 }}>データの読み込みに失敗しました</p>
        <button
          onClick={() => {
            setStatus('loading')
            hydrate().then(() => setStatus('ready')).catch(() => setStatus('error'))
          }}
          style={{ padding: '10px 24px', background: '#1a6bb5', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 14 }}
        >
          再試行
        </button>
      </div>
    )
  }

  if (status === 'loading') {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100dvh',
          gap: 12,
          backgroundColor: '#f8fafc',
        }}
      >
        <div
          style={{
            width: 36,
            height: 36,
            border: '3px solid #e2e8f0',
            borderTopColor: '#1a6bb5',
            borderRadius: '50%',
            animation: 'spin 0.8s linear infinite',
          }}
        />
        <p style={{ fontSize: 13, color: '#94a3b8', margin: 0 }}>データを読み込み中…</p>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    )
  }

  return <>{children}</>
}
