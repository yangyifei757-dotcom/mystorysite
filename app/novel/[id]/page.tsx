import { supabase } from '@/lib/supabaseClient'
import NovelDetail from './NovelDetail'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const { data: novel } = await supabase
    .from('novels')
    .select('title, description, cover_url')
    .eq('id', id)
    .single()

  if (!novel) {
    return { title: 'Novel Not Found - IvyNovel' }
  }

  const coverUrl = novel.cover_url?.startsWith('http')
    ? novel.cover_url
    : `https://ivynovel.com${novel.cover_url}`

  return {
    title: novel.title,
    description: novel.description || 'Read this novel on IvyNovel',
    openGraph: {
      title: novel.title,
      description: novel.description || 'Read this novel on IvyNovel',
      url: `https://ivynovel.com/novel/${id}`,
      siteName: 'IvyNovel',
      images: [{ url: coverUrl, width: 1200, height: 630 }],
      type: 'book',
    },
  }
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <NovelDetail novelId={id} />
}
