'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'
import Link from 'next/link'
import Image from 'next/image'
import { useParams } from 'next/navigation'
import { track } from '@vercel/analytics'

function formatChapterTitle(orderNum: number, title: string | null | undefined) {
  const defaultTitle = `Chapter ${orderNum}`
  if (!title || title === defaultTitle || title.trim() === `Chapter ${orderNum}`) {
    return defaultTitle
  }
  return `Chapter ${orderNum}: ${title}`
}
export async function generateMetadata({ params }: { params: { id: string } }) {
  const { data: novel } = await supabase
    .from('novels')
    .select('title, description, cover_url')
    .eq('id', params.id)
    .single()

  if (!novel) {
    return { title: 'Novel Not Found - IvyNovel' }
  }

  // 确保封面图是完整的绝对地址，社交平台才能抓取
  const coverUrl = novel.cover_url?.startsWith('http')
    ? novel.cover_url
    : `https://ivynovel.com${novel.cover_url}` // 如果封面是相对路径，补全域名

  return {
    title: novel.title,
    description: novel.description,
    openGraph: {
      title: novel.title,
      description: novel.description || 'Read this novel on IvyNovel',
      url: `https://ivynovel.com/novel/${params.id}`,
      siteName: 'IvyNovel',
      images: [
        {
          url: coverUrl,
          width: 1200,
          height: 630,
        },
      ],
      type: 'book',
    },
  }
}
export default function NovelPage({ novelId }: { novelId: string }) {
  const id = novelId
  // 后面所有用到 id 的地方都不用改

  const [novel, setNovel] = useState<any>(null)
  const [chapters, setChapters] = useState<any[]>([])
  const [recommendations, setRecommendations] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [showFullSynopsis, setShowFullSynopsis] = useState(false)

  useEffect(() => {
    let isMounted = true

    const fetchData = async () => {
      const { data: novelData } = await supabase.from('novels').select('*').eq('id', id).single()
      const { data: chaptersData } = await supabase
        .from('chapters')
        .select('*')
        .eq('novel_id', id)
        .order('order_num', { ascending: true })

      if (!isMounted) return
      setNovel(novelData)
      setChapters(chaptersData || [])
      if (novelData) {
        document.title = `${novelData.title} - IvyNovel`
        track('view_novel_detail', { novel_id: id, title: novelData.title })
      }

      // 获取推荐小说
      if (novelData) {
        const tags = novelData.tags || []
        let recommendationsData: any[] = []

        if (tags.length > 0) {
          const { data: similar } = await supabase
            .from('novels')
            .select('*')
            .eq('status', 'published')
            .neq('id', id)
            .not('tags', 'cs', '{"Mature"}')
            .lt('free_chapters', 999) // 排除完全免费作品
            .overlaps('tags', tags)
            .limit(6)

          recommendationsData = similar || []
        }

        if (recommendationsData.length < 6) {
          const existingIds = recommendationsData.map((n: any) => n.id)
          const { data: latest } = await supabase
            .from('novels')
            .select('*')
            .eq('status', 'published')
            .neq('id', id)
            .not('tags', 'cs', '{"Mature"}')
            .lt('free_chapters', 999) // 排除完全免费作品
            .not('id', 'in', `(${existingIds.join(',')})`)
            .order('created_at', { ascending: false })
            .limit(6 - recommendationsData.length)

          if (latest) recommendationsData = [...recommendationsData, ...latest]
        }

        if (isMounted) setRecommendations(recommendationsData.slice(0, 6))
      }

      if (isMounted) setLoading(false)
    }

    fetchData()

    return () => {
      isMounted = false
    }
  }, [id])

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-foreground/50">Loading...</div>
  }

  if (!novel) {
    return <div className="min-h-screen flex items-center justify-center text-foreground/50">Novel not found</div>
  }

  const freeChapters = novel.free_chapters || 3
  const isFreeBook = freeChapters >= 999
  const firstChapter = chapters.find(ch => ch.order_num === 1)
  const nextChapter = chapters.find(ch => ch.order_num === 2) || chapters.find(ch => ch.order_num > 1)

  const showFirstChapter = firstChapter && (isFreeBook || firstChapter.order_num <= freeChapters)
  const canReadFirst = firstChapter && (isFreeBook || firstChapter.order_num <= freeChapters)

  const tag = Array.isArray(novel.tags) ? novel.tags[0] : novel.tags
  const isMature = Array.isArray(novel.tags) && novel.tags.includes('Mature')

  const renderRecommendationCard = (rec: any) => {
    const recTag = Array.isArray(rec.tags) ? rec.tags[0] : rec.tags
    return (
      <Link
        key={rec.id}
        href={`/novel/${rec.id}`}
        className="group flex gap-4 p-4 bg-card rounded-xl shadow-card hover:shadow-card-hover transition-all duration-300"
        onClick={() => track('click_recommendation', { novel_id: rec.id, source: 'detail_page' })}
      >
        <div className="relative w-24 h-32 md:w-28 md:h-40 flex-shrink-0 rounded-lg overflow-hidden">
          {rec.cover_url ? (
            <Image
              src={rec.cover_url}
              alt={rec.title}
              fill
              className="object-cover group-hover:scale-105 transition-transform duration-500"
              sizes="(max-width: 640px) 96px, 112px"
            />
          ) : (
            <div className="h-full w-full bg-accent flex items-center justify-center text-2xl text-primary font-serif">
              {rec.title?.charAt(0)}
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 flex flex-col h-full justify-between">
          <div>
            <h3 className="font-['Jost'] font-black text-lg md:text-xl leading-tight text-foreground mb-1 line-clamp-2 min-h-[2.5rem] md:min-h-[3rem]">
              {rec.title}
            </h3>
            <p className="text-xs text-foreground/50 mb-1">by {rec.author}</p>
            {recTag && (
              <span className="inline-block text-[10px] bg-primary/10 text-primary px-2 py-0.5 rounded-full mb-2">
                {recTag}
              </span>
            )}
          </div>
          <p className="text-sm text-foreground/60 line-clamp-2">
            {rec.description}
          </p>
        </div>
      </Link>
    )
  }

  return (
    <main className="min-h-screen bg-background pb-16">
      {/* 顶部：与首页一致的固定导航 */}
      <header className="fixed top-0 w-full z-50 bg-white/80 backdrop-blur-md border-b border-border">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <Image src="/logo.png" alt="IvyNovel Logo" width={180} height={60} className="h-12 w-auto" priority />
            <span className="text-2xl font-['Jost'] font-black text-primary tracking-wide">IvyNovel</span>
          </Link>
          <Link href="/pricing" className="text-sm font-medium text-foreground/70 hover:text-primary transition">
            Pricing
          </Link>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 pt-24">
        {/* 封面 + 基础信息 */}
        <div className="flex flex-col md:flex-row gap-6 md:gap-10 mb-8 mt-4">
          <div className="w-full md:w-1/3 flex-shrink-0 mx-auto md:mx-0">
            <div className="relative aspect-[3/4] rounded-2xl overflow-hidden shadow-2xl bg-card max-w-[260px] md:max-w-none mx-auto">
              {novel.cover_url ? (
                <Image
                  src={novel.cover_url}
                  alt={novel.title}
                  fill
                  className="object-cover"
                  sizes="(max-width: 768px) 100vw, 33vw"
                />
              ) : (
                <div className="h-full w-full bg-accent flex items-center justify-center text-6xl text-primary font-serif">
                  {novel.title?.charAt(0)}
                </div>
              )}
            </div>
          </div>

          <div className="flex-1 flex flex-col justify-start md:justify-start md:pt-2">
            <h1 className="text-3xl md:text-4xl font-['Jost'] font-black text-foreground leading-tight mb-3">
              {novel.title}
            </h1>
            <p className="text-lg text-foreground/60 mb-4">by {novel.author}</p>

            <div className="flex flex-wrap gap-2">
              {tag && (
                <span className="inline-block text-sm bg-primary/10 text-primary px-3 py-1 rounded-full">
                  {tag}
                </span>
              )}
              {isFreeBook && (
                <span className="inline-block text-sm bg-green-100 text-green-700 px-3 py-1 rounded-full font-semibold">
                  Free — Read All Chapters
                </span>
              )}
            </div>

            {isMature && (
              <p className="text-sm text-foreground/50 italic mt-3">
                Contains mature themes. Reader discretion advised.
              </p>
            )}

                        <div className="mt-6">
              {canReadFirst && firstChapter ? (
                <Link
                  href={`/read/${firstChapter.id}`}
                  className="inline-block bg-primary text-white px-10 py-3 rounded-full text-lg font-bold hover:bg-primary/90 transition shadow-lg"
                  onClick={() => track('click_read_first_chapter', { novel_id: id })}
                >
                  {isFreeBook ? 'Read for Free' : 'Read'}
                </Link>
              ) : (
                <Link
                  href="/pricing"
                  className="inline-block bg-primary text-white px-10 py-3 rounded-full text-lg font-bold hover:bg-primary/90 transition shadow-lg"
                  onClick={() => track('click_subscribe_from_detail', { novel_id: id })}
                >
                  Subscribe to Read
                </Link>
              )}
            </div>

            {/* 分享按钮：放在 Read 正下方 */}
            <div className="mt-5 flex items-center gap-2.5">
              <span className="text-sm text-foreground/70">Share:</span>

              <button
                aria-label="Share on Facebook"
                onClick={() => {
                  const url = window.location.href
                  window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, '_blank')
                }}
                className="w-9 h-9 rounded-full bg-[#1877F2] text-white flex items-center justify-center hover:opacity-90 transition shadow-sm"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
                  <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                </svg>
              </button>

              <button
                aria-label="Share on X"
                onClick={() => {
                  const url = window.location.href
                  const text = `Check out ${novel.title} on IvyNovel`
                  window.open(`https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`, '_blank')
                }}
                className="w-9 h-9 rounded-full bg-black text-white flex items-center justify-center hover:opacity-90 transition shadow-sm"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </button>

              <button
                aria-label="Share on WhatsApp"
                onClick={() => {
                  const url = window.location.href
                  const text = `Check out ${novel.title} on IvyNovel`
                  window.open(`https://wa.me/?text=${encodeURIComponent(text + ' ' + url)}`, '_blank')
                }}
                className="w-9 h-9 rounded-full bg-[#25D366] text-white flex items-center justify-center hover:opacity-90 transition shadow-sm"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884" />
                </svg>
              </button>

              <button
                aria-label="Share on Reddit"
                onClick={() => {
                  const url = window.location.href
                  const title = `Check out ${novel.title} on IvyNovel`
                  window.open(`https://www.reddit.com/submit?url=${encodeURIComponent(url)}&title=${encodeURIComponent(title)}`, '_blank')
                }}
                className="w-9 h-9 rounded-full bg-[#FF4500] text-white flex items-center justify-center hover:opacity-90 transition shadow-sm"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
                  <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 01-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 01.042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 014.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 01.14-.197.35.35 0 01.238-.042l2.906.617a1.214 1.214 0 011.108-.701zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.249 0-.688-.561-1.249-1.249-1.249zm5.5 0c-.687 0-1.248.561-1.248 1.25 0 .687.561 1.248 1.249 1.248.688 0 1.249-.561 1.249-1.249 0-.688-.561-1.249-1.249-1.249zm-5.466 3.99a.327.327 0 00-.231.094.33.33 0 000 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 00.029-.463.33.33 0 00-.464 0c-.547.533-1.684.73-2.512.73-.828 0-1.979-.196-2.512-.73a.326.326 0 00-.232-.095z" />
                </svg>
              </button>

              <button
                aria-label="Copy link"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(window.location.href)
                    alert('Link copied!')
                  } catch {
                    alert('Copy failed, please copy the URL manually.')
                  }
                }}
                className="w-9 h-9 rounded-full bg-gray-500 text-white flex items-center justify-center hover:opacity-90 transition shadow-sm"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" />
                  <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />
                </svg>
              </button>
            </div>
          </div>
        </div>
       
        {/* Synopsis 区域 */}
        <div className="mb-8">
          <h2 className="text-xl font-['Jost'] font-black text-foreground mb-2">Synopsis</h2>
          <p className={`text-foreground/70 leading-relaxed ${!showFullSynopsis ? 'line-clamp-3' : ''}`}>
            {novel.description || "No synopsis available."}
          </p>
          {novel.description && novel.description.length > 0 && (
            <button
              onClick={() => setShowFullSynopsis(!showFullSynopsis)}
              className="text-primary text-sm mt-2 hover:underline"
            >
              {showFullSynopsis ? 'Show Less' : 'More'}
            </button>
          )}
        </div>

        {/* 第一章内容预览 */}
        {firstChapter && showFirstChapter ? (
          <div className="mb-8">
            <h2 className="text-xl font-['Jost'] font-black text-foreground mb-4">
              {formatChapterTitle(firstChapter.order_num, firstChapter.title)}
            </h2>
            <div className="prose prose-sm max-w-none text-foreground/80 leading-relaxed">
              {firstChapter.content?.split('\n').filter(Boolean).slice(0, 10).map((p: string, i: number) => (
                <p key={i} className="mb-4">{p}</p>
              ))}
            </div>
            {nextChapter && (
              <div className="flex justify-center mt-6">
                <Link
                  href={`/read/${nextChapter.id}`}
                  className="inline-block bg-primary text-white px-10 py-4 rounded-xl text-lg font-bold hover:bg-primary/90 transition shadow-lg"
                  onClick={() => track('click_continue_reading', { novel_id: id, next_chapter_id: nextChapter.id })}
                >
                  Continue Reading
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div className="mb-8 p-6 bg-card rounded-xl border border-border text-center">
            <p className="text-foreground/50 mb-4">This chapter is locked. Subscribe to read the full story.</p>
            {firstChapter && (
              <Link href={`/read/${firstChapter.id}`} className="inline-block bg-primary text-white px-6 py-3 rounded-full font-medium hover:bg-primary/90 transition">
                Start Reading
              </Link>
            )}
          </div>
        )}

        {/* 推荐区域 */}
        {recommendations.length > 0 && (
          <div className="mt-16">
            <h2 className="text-2xl md:text-3xl font-['Jost'] font-black text-foreground mb-6">You May Also Like</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {recommendations.map((rec: any) => renderRecommendationCard(rec))}
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
