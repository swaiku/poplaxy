/* --- Stremio addon protocol --- */

export interface Extra {
  name: string
  isRequired?: boolean
  options?: string[]
}

export interface ManifestCatalog {
  type: string
  id: string
  name?: string
  genres?: string[]
  extra?: Extra[]
  extraSupported?: string[]
  extraRequired?: string[]
}

export interface ManifestResource {
  name: string
  types?: string[]
  idPrefixes?: string[]
}

export interface Manifest {
  id: string
  name: string
  description?: string
  types?: string[]
  idPrefixes?: string[]
  resources: (string | ManifestResource)[]
  catalogs?: ManifestCatalog[]
  behaviorHints?: { configurable?: boolean }
}

export interface MetaLink {
  name?: string
  category?: string
  url?: string
  trailers?: string
}

export interface Episode {
  id: string
  season: number
  episode?: number
  number?: number
  name?: string
  title?: string
  released?: string
  thumbnail?: string
  overview?: string
  description?: string
}

export interface Meta {
  id: string
  type: string
  name: string
  imdb_id?: string
  poster?: string
  background?: string
  logo?: string
  description?: string
  releaseInfo?: string | number
  released?: string
  runtime?: string
  status?: string
  country?: string
  language?: string
  awards?: string
  imdbRating?: string
  genre?: string[]
  genres?: string[]
  cast?: string | string[]
  director?: string | string[]
  writer?: string | string[]
  links?: MetaLink[]
  trailers?: { source: string }[]
  trailerStreams?: { ytId: string }[]
  videos?: Episode[]
  behaviorHints?: { defaultVideoId?: string | null }
}

export interface Stream {
  url?: string
  name?: string
  title?: string
  description?: string
  /** Name of the addon it came from, added by the app. */
  addon?: string
  subtitles?: Subtitle[]
  behaviorHints?: {
    filename?: string
    bingeGroup?: string
    notWebReady?: boolean
    proxyHeaders?: { request?: Record<string, string> }
  }
}

export interface Subtitle {
  url: string
  lang: string
  subtitleFileName?: string
}

/* --- App --- */

export interface Addon {
  base: string
  manifest: Manifest | null
  off?: boolean
}

/** What gets played: a movie, or one episode. */
export interface Video {
  id: string
  season?: number
  episode?: number
  name?: string
}

/** What is kept about a source, to find it again next time. */
export interface SourceMemory {
  addon?: string
  name?: string
  title?: string
  group?: string
}

export interface ProgressEntry {
  meta: Meta
  video: Video
  pos: number
  dur: number
  at: number
  source?: SourceMemory
}

export interface Prefs {
  skip: boolean
  sounds: boolean
  volume: number
  /** Subtitle language, `no` for none, `null` for automatic. */
  sub: string | null
  /** Audio languages, preferred first. */
  audio: string[]
  subsize?: number
  menu?: 'top' | 'side'
  subtitlesAdded?: boolean
  trailersAdded?: boolean
}

export interface Catalog {
  key: string
  title: string
  url: string
  searchable: boolean
}

export interface StreamResult {
  streams: Stream[]
  /** Sources left out because they have no direct link. */
  skipped: number
  /** Number of addons asked. */
  asked: number
}

export interface Ratings {
  tomatoes?: string
  metacritic?: string
}

export interface PageProps {
  home: { type?: string }
  search: { query?: string }
  settings: Record<string, never>
  genre: { type: string; genre: string }
  detail: { preview: Meta }
  sources: { meta: Meta; video: Video; request: Promise<StreamResult> }
  player: { meta: Meta; video: Video; stream: Stream; start?: number; trailers?: string[] }
}

export type PageName = keyof PageProps

export interface StackEntry {
  page: PageName
  props: Record<string, unknown>
  /** Element to give the focus back to. */
  focus?: Element | null
  /** Id of the menu tab that keeps the focus. */
  tab?: string
  /** Closes a panel of the page first; true when there was one. */
  onback?: () => boolean
}

/* --- Player --- */

export type TrackId = number | string

export interface Track {
  id: TrackId
  type: 'audio' | 'sub' | 'video'
  lang: string
  title: string
  selected: boolean
  /** Address of a subtitle that comes from an addon. */
  external: string
}

export interface Chapter {
  title: string
  time: number
}

export interface PlayerState {
  pos: number
  dur: number
  paused: boolean
  buffering: boolean
  tracks: Track[]
  chapters: Chapter[]
  ended: boolean
  error: string
}

export interface LoadRequest {
  url: string
  title: string
  start: number
  volume: number
  headers: Record<string, string>
}

export interface Commands {
  load: LoadRequest
  stop: null
  pause: boolean
  seek: number
  volume: number
  aspect: string
  audio: TrackId
  sub: TrackId | null
  addsub: { url: string; lang: string }
  subdelay: number
  subsize: number
  /** Subtitles move above the controls. */
  lift: boolean
}

export type SegmentType = 'intro' | 'recap' | 'credits'

export interface Segment {
  type: SegmentType
  start: number
  end: number | null
}

export interface TimelinePart {
  from: number
  to: number
  type: SegmentType | ''
  title: string
}

/* --- Media gateway (server/media.ts) --- */

export interface MediaSourceRequest {
  url: string
  headers?: Record<string, string>
}

export interface VideoInfo {
  index?: number
  codec: string
  profile: string
  level: number
  pixels?: string
  hdr?: boolean
}

export interface TrackInfo {
  index: number
  codec: string
  lang: string
  title: string
}

export interface MediaInfo {
  dur: number
  format: string
  video?: VideoInfo
  audio: TrackInfo[]
  subs: TrackInfo[]
  chapters: Chapter[]
}

export interface ConvertRequest extends MediaSourceRequest {
  start?: number
  video?: number
  /** Codec to keep as is; the picture is re-encoded without it. */
  copy?: string | false
  hdr?: boolean
  audio?: number
  sub?: number
}
