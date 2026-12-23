import { supabase } from '@/lib/supabaseClient'
import NovelDetail from './NovelDetail'

export async function generateMetadata({ params }: { params: { id: string } }) {
  const { id } = params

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
    twitter: {
      card: 'summary_large_image',
      title: novel.title,
      description: novel.description || 'Read this novel on IvyNovel',
      images: [coverUrl],
    },
  }
}

export default function Page({ params }: { params: { id: string } }) {
  return <NovelDetail novelId={params.id} />
}
