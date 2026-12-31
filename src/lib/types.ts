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
  /** Its numbers on IMDb, given by Anime Kitsu, where each season is a title of its own. */
  imdbSeason?: number
  imdbEpisode?: number
}

/** What TMDB adds to an episode. */
export interface EpisodeInfo {
  picture?: string
  runtime?: string
  /** In the language of the app. */
  name?: string
  overview?: string
}

export interface Meta {
  id: string
  type: string
  name: string
  imdb_id?: string
  /** Outside of the protocol: given by Anime Kitsu ("TV", "OVA", "special"…). */
  animeType?: string
  poster?: string
  background?: string
  logo?: string
  description?: string
  releaseInfo?: string | number
  released?: string
  /** First day in cinemas, and at home if it is known. */
  cinema?: { from: string; until?: string }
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
  tagline?: string
  /** Outside of the protocol: given by AIOMetadata. */
  app_extras?: { cast?: { name: string; character?: string; photo?: string | null }[] }
}

export interface Stream {
  url?: string
  /** Video on YouTube, instead of an address. */
  ytId?: string
  name?: string
  title?: string
  description?: string
  /** Name of the addon it came from, added by the app. */
  addon?: string
  /** Page of the title on a streaming platform, instead of a video. */
  externalUrl?: string
  /** The same for the app of the platform, on Android TV (`intent://…`). */
  androidTvUrl?: string | null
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
  /** Name of the addon it comes from. */
  addon?: string
}

/** A radio station, as it is kept in the favorites. */
export interface Station {
  /** On Radio Browser. */
  id: string
  name: string
  url: string
  logo?: string
  /** Its website, without a path. */
  site?: string
  /** Code of two letters. */
  country?: string
  tags: string[]
  /** "MP3 128 kbit/s" */
  quality: string
}

/* --- App --- */

export interface Addon {
  base: string
  manifest: Manifest | null
  off?: boolean
}

/** What someone thinks of a title, from 1 to 10. */
export interface Rating {
  id: string
  type: string
  rating: number
  at: number
}

/** What gets played: a movie, or one episode. */
export interface Video {
  id: string
  season?: number
  episode?: number
  name?: string
  /** Its numbers on IMDb, when they are different. */
  imdb?: { season: number; episode: number }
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
  /** `pos` is a share of the video, `dur` being 100: it was paused on another device, and its duration is not known yet. */
  percent?: boolean
  at: number
  source?: SourceMemory
  /** `video` was the last episode out: when to ask for the next one again, in ms. Not shown until then. */
  waiting?: number
}

/** `foreign`: only when the audio is not in the viewer's language. */
export type SubtitleMode = 'never' | 'foreign' | 'always'

/** Colors are written `#rrggbb`. */
export interface SubtitleStyle {
  /** 1 is the normal size. */
  size: number
  /** Distance from the bottom, in % of the height. */
  position: number
  color: string
  edge: 'outline' | 'shadow' | 'none'
  edgeColor: string
  background: string
  /** Of the background, 0 to 100. */
  opacity: number
  bold: boolean
  /** Subtitles that come with their own style (ASS) keep it. */
  original: boolean
}

/** What a source is chosen on. */
export type Criterion = 'language' | 'quality' | 'addon'

/** What can be written on a poster. */
export type CardInfo = 'rank' | 'release' | 'mine' | 'title' | 'rating' | 'kind' | 'genre' | 'year' | 'seasons' | 'runtime' | 'progress'

/** Someone who shares the device. */
export interface Profile {
  /** Empty for the first one. */
  id: string
  name: string
  color: string
  /** Drawing of the avatar (Avatar.svelte), the first letter of the name without one. */
  icon?: string
}

/** The home page, and the tabs of each type. */
export type Screen = 'home' | 'movie' | 'series' | 'anime'

/** What was changed from the default catalogs, by key. */
export interface ScreenCatalogs {
  order?: string[]
  added?: string[]
  hidden?: string[]
  /** Those whose titles are featured, chosen by the app when empty. */
  spotlight?: string[]
}

export type AppColor = 'night' | 'black' | 'graphite' | 'velvet'

export interface Prefs {
  /** Asks TheIntroDB for the marks the file does not have. */
  skip: boolean
  sounds: boolean
  volume: number
  /** Best quality to look for, by height; 0 for that of the screen. */
  maxQuality: number
  version: 'dub' | 'sub' | 'any'
  /** What matters most in a source first. */
  criteria: Criterion[]
  /** Names of the addons whose sources go first. */
  sources?: string[]
  subMode: SubtitleMode
  /** Subtitle languages, preferred first. */
  subs: string[]
  subStyle: SubtitleStyle
  /** Audio languages, preferred first. */
  audio: string[]
  /** Seconds the arrows move by, and with Shift. */
  step: number
  fineStep: number
  autoNext: boolean
  /** Seconds the next episode is offered before it starts by itself. */
  nextWait: number
  pauseHidden: boolean
  /** On a TV: phones of the same network can play on it. */
  castable?: boolean
  surround: boolean
  /** Hardware decoding. */
  hwdec: boolean
  /** Asks GitHub for the latest version at startup. */
  updates: boolean
  /** Shows what is being watched on Discord. */
  discord?: boolean
  /** Adds the tab of the radio stations, from Radio Browser. */
  radio?: boolean
  /** Code of the country whose stations are listed, empty for all; that of the system when missing. */
  radioCountry?: string
  menu?: 'top' | 'side'
  /** Menus and popups hide what is behind them, instead of blurring it. */
  solid?: boolean
  /** Midnight blue when missing. */
  color?: AppColor
  /** The page of a title keeps the color of the app, instead of taking that of its picture. */
  plain?: boolean
  /** Tabs removed from the menu; the home page always stays. */
  hiddenTabs?: Screen[]
  /** Asks who is watching at startup; by default, only on a TV. */
  askProfile?: boolean
  /** Language of the interface, that of the system when missing. */
  lang?: 'fr' | 'en'
  /** 1 is the normal size. */
  zoom: number
  /** Catalogs of each screen, the default ones when missing. */
  screens?: Partial<Record<Screen, ScreenCatalogs>>
  blurUnseen: boolean
  card: CardInfo[]
  /** API key of The Movie Database. */
  tmdb?: string
  /** API key of MDBList, and the lists of that account. */
  mdblist?: string
  mdblistOwn?: { id: number; name: string; media?: string }[]
}

export interface Catalog {
  key: string
  title: string
  /** Name of the addon. */
  addon: string
  url: string
  searchable: boolean
  /** Missing for a list that mixes them. */
  type?: string
  /** Sorted by popularity. */
  ranked?: boolean
  /** Id of the MDBList list it is, instead of the catalog of an addon. */
  list?: string
  /** Address of what comes after the first `skip` titles, when the addon can give it. `pages`: how many were received. */
  page?: (skip: number, pages: number) => string
}

/** What is needed to show a catalog. */
export type CatalogView = Pick<Catalog, 'title' | 'url' | 'ranked' | 'page'>

export interface StreamResult {
  streams: Stream[]
  /** Pages of the title on the streaming platforms. */
  links: Stream[]
  /** Sources left out because they have no direct link. */
  skipped: number
  /** Number of addons asked for a video. */
  asked: number
}

export interface Ratings {
  tomatoes?: string
  metacritic?: string
  /** Audience of Rotten Tomatoes. */
  audience?: string
  letterboxd?: string
  /** Average of all of them by MDBList, out of 100. */
  score?: string
  trakt?: string
  tmdb?: string
  rogerebert?: string
  /** They come from MDBList, which asks to be named. */
  mdblist?: boolean
}

export interface Person {
  name: string
  /** Character played. */
  role?: string
  photo?: string
  /** Movies and series this person played in, when they are known. */
  titles?: CatalogView
}

/** What a service with a key adds to the page of a title. Each part may be missing. */
export interface TitleInfo {
  name?: string
  genres?: string[]
  /** Only when it is in the language of the interface. */
  description?: string
  tagline?: string
  runtime?: string
  country?: string
  awards?: string
  /** Advised from this age. */
  age?: number
  ratings?: Ratings
  /** Its series, then the universe it belongs to. */
  sagas?: CatalogView[]
  recommended?: Meta[]
  cast?: Person[]
}

/** One title of the story of an anime. */
export interface AnimeEntry {
  /** On AniList. */
  id: number
  meta: Meta
  /** When it is a season of the page itself. */
  season?: number
  /** "Season 2 · 2019 · 13 ep." */
  line: string
}

export interface AnimeInfo {
  genres: string[]
  state?: string
  order: AnimeEntry[]
  /** Id of the page on AniList. */
  current: number
}

export interface PageProps {
  home: { type?: string }
  search: { query?: string }
  settings: Record<string, never>
  radio: Record<string, never>
  /** `list`: the stations it was picked from, to go to the next one. Without a station, the one already open. */
  listen: { station?: Station; list?: Station[] }
  profiles: Record<string, never>
  welcome: Record<string, never>
  genre: { type: string; genre: string }
  catalog: { catalog: CatalogView }
  detail: { preview: Meta }
  sources: { meta: Meta; video: Video; request: Promise<StreamResult> }
  player: { meta: Meta; video: Video; stream: Stream; start?: number; trailers?: string[] }
  /** What a phone plays on this TV. */
  cast: Record<string, never>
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
  /** Only holds the lines a dub needs: signs, dialogue in another language. */
  forced?: boolean
  /** As the engine names it. */
  codec?: string
  /** Address of a subtitle that comes from an addon. */
  external: string
}

export interface Chapter {
  title: string
  time: number
}

/** Buttons of the media controls of the desktop. `seek` goes to a time, `step` moves by some seconds, `rewind` and `forward` by those of the settings. */
export type MediaAction = 'play' | 'pause' | 'toggle' | 'stop' | 'next' | 'previous' | 'seek' | 'step' | 'rewind' | 'forward'

export interface PlayerState {
  pos: number
  dur: number
  /** Where what is already downloaded ends, in seconds. */
  loaded: number
  /** False when the source can only be played from its beginning. */
  seekable: boolean
  paused: boolean
  buffering: boolean
  tracks: Track[]
  chapters: Chapter[]
  /** What a radio says it is playing, empty when it does not. */
  song: string
  /** How loud it is, in dB: 0 at most, nothing when it is not measured. */
  level?: number
  ended: boolean
  error: string
}

export interface LoadRequest {
  url: string
  title: string
  start: number
  volume: number
  headers: Record<string, string>
  /** Tells how loud the sound is. */
  levels?: boolean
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
  substyle: SubtitleStyle
  surround: boolean
  hwdec: boolean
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

/** Installation of a new version: empty when none was asked for, `ready` once the app only has to start again. */
export type UpdateStep = '' | 'running' | 'ready' | 'failed' | 'permissions'
