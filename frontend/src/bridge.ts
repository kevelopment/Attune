import type { AppState, Book, BookFile, BookMetadataEdit, BookPreview, Device, DeviceBook, DevicePreferences, KindleShelf, ImportResult, Progress, ImportProgress, UpdateState, ReadingProgress, ReadingBookmark, ReaderLocation } from './types'
import { Events } from '@wailsio/runtime'
import * as AppBindings from '../bindings/attune/app'

export type ReaderAnnotation = { id: string; bookId: string; assetId?: string; format?: string; kind: string; text?: string; note?: string; quote?: string; cfi?: string; timestamp?: string; status: 'placed' | 'unplaced' }

type DataRecord = Record<string, unknown>
function record(value: unknown): DataRecord | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as DataRecord : null
}
function safeString(value: unknown, fallback = ''): string { return typeof value === 'string' ? value : fallback }
function safeNumber(value: unknown, fallback = 0): number { return typeof value === 'number' && Number.isFinite(value) ? value : fallback }
function safeStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}
function safeStringMap(value: unknown): Record<string, string> {
  const source = record(value)
  return source ? Object.fromEntries(Object.entries(source).filter((entry): entry is [string, string] => typeof entry[1] === 'string')) : {}
}
function normalizeBookFile(value: unknown): BookFile | null {
  const source = record(value)
  if (!source || typeof source.id !== 'string' || !source.id) return null
  return {
    id: source.id, bookID: safeString(source.bookID), format: safeString(source.format), filename: safeString(source.filename),
    relativePath: safeString(source.relativePath), sha256: safeString(source.sha256), size: Math.max(0, safeNumber(source.size)),
    preferred: source.preferred === true, canRead: source.canRead === true, canTransfer: source.canTransfer === true, canConvert: source.canConvert === true,
  }
}
function normalizeBook(value: unknown): Book | null {
  const source = record(value)
  if (!source || typeof source.id !== 'string' || !source.id) return null
  const files = Array.isArray(source.files) ? source.files.map(normalizeBookFile).filter((file): file is BookFile => file !== null) : []
  return {
    id: source.id, title: safeString(source.title, 'Untitled book') || 'Untitled book', authors: safeStrings(source.authors),
    language: safeString(source.language), sha256: safeString(source.sha256), coverURL: safeString(source.coverURL), subjects: safeStrings(source.subjects),
    publisher: safeString(source.publisher), published: safeString(source.published), identifiers: safeStringMap(source.identifiers),
    series: safeString(source.series), seriesIndex: safeString(source.seriesIndex), description: safeString(source.description),
    authorSort: safeStrings(source.authorSort), titleSort: safeString(source.titleSort), pageCount: Math.max(0, safeNumber(source.pageCount)),
    fileSize: Math.max(0, safeNumber(source.fileSize)), modifiedAt: safeString(source.modifiedAt), addedAt: safeString(source.addedAt),
    importBatchID: safeString(source.importBatchID), files, preferredFileID: safeString(source.preferredFileID), customMetadata: source.customMetadata,
    revision: Math.max(1, safeNumber(source.revision, 1)),
  }
}
function normalizeDevice(value: unknown): Device | null {
  const source = record(value)
  if (!source || typeof source.id !== 'string' || !source.id) return null
  return {
    id: source.id, name: safeString(source.name, 'Reader'), root: safeString(source.root), freeBytes: Math.max(0, safeNumber(source.freeBytes)),
    totalBytes: Math.max(0, safeNumber(source.totalBytes)), transport: safeString(source.transport), profileID: safeString(source.profileID),
    bookFolders: safeStrings(source.bookFolders), transferFormats: safeStrings(source.transferFormats), allowEPUBToMOBI: source.allowEPUBToMOBI === true,
    requiresExplicitSelection: source.requiresExplicitSelection === true, fixedTransferSettings: source.fixedTransferSettings === true,
  }
}
function normalizeAppState(value: unknown): AppState {
  const source = record(value) ?? {}
  return {
    books: Array.isArray(source.books) ? source.books.map(normalizeBook).filter((book): book is Book => book !== null) : [],
    devices: Array.isArray(source.devices) ? source.devices.map(normalizeDevice).filter((device): device is Device => device !== null) : [],
    converterReady: source.converterReady === true, converterVersion: safeString(source.converterVersion), libraryPath: safeString(source.libraryPath),
  }
}
function normalizeImportResult(value: unknown): ImportResult {
  const source = record(value) ?? {}
  return {
    imported: Math.max(0, safeNumber(source.imported)), duplicates: Math.max(0, safeNumber(source.duplicates)),
    skipped: Math.max(0, safeNumber(source.skipped)), errors: safeStrings(source.errors), bookIDs: safeStrings(source.bookIDs),
  }
}
function normalizeDeviceBooks(value: unknown): DeviceBook[] {
  if (!Array.isArray(value)) return []
  return value.flatMap(item => {
    const source = record(item)
    if (!source || typeof source.path !== 'string' || !source.path) return []
    return [{
      path: source.path, name: safeString(source.name), size: Math.max(0, safeNumber(source.size)), bookID: safeString(source.bookID),
      canRead: source.canRead === true, title: safeString(source.title), authors: safeStrings(source.authors), language: safeString(source.language),
      subjects: safeStrings(source.subjects), coverURL: safeString(source.coverURL), publisher: safeString(source.publisher), published: safeString(source.published),
      identifiers: safeStringMap(source.identifiers), description: safeString(source.description), series: safeString(source.series),
      seriesIndex: safeString(source.seriesIndex), authorSort: safeStrings(source.authorSort), titleSort: safeString(source.titleSort),
      pageCount: Math.max(0, safeNumber(source.pageCount)), addedAt: safeString(source.addedAt), modifiedAt: safeString(source.modifiedAt),
      kindleShelf: source.kindleShelf === 'books' || source.kindleShelf === 'documents' ? source.kindleShelf : undefined, protected: source.protected === true,
    }]
  })
}

const isPreview = new URLSearchParams(location.search).has('preview') || new URLSearchParams(location.search).get('welcome') === '1' || (import.meta.env.DEV && import.meta.env.VITE_ATTUNE_PREVIEW === '1')
const previewStateError = new URLSearchParams(location.search).get('state') === 'error'
const previewWelcome = new URLSearchParams(location.search).get('welcome') === '1'
const previewEjectFails = new URLSearchParams(location.search).get('eject') === 'fail'
const previewEjectDelay = new URLSearchParams(location.search).get('eject') === 'slow' ? 8000 : 1400
const coverColors = ['#797a66', '#577067', '#bb7b55', '#586987', '#986b7b', '#8d7258']
const sampleTitles = ['The Silent Library', 'A Field Guide to Elsewhere', 'Light Between Worlds', 'Small Hours', 'The Art of Getting Lost', 'A Map of Quiet Places', 'Under the Fig Tree', 'The Long Way Home', 'Ordinary Magic', 'Letters from the Coast']
const sampleAuthors = ['Mira Ellison', 'Jonas Vale', 'Amara Sato', 'N. R. Finch', 'Clara Moss', 'Leo Winter']
const previewBooks: Book[] = sampleTitles.map((title, i) => {
  const batch = Math.floor(i / 3)
  const added = new Date()
  added.setDate(added.getDate() - batch)
  added.setTime(added.getTime() - (i % 3) * 1000)
  return { id: `sample-${i}`, title, authors: [sampleAuthors[i % sampleAuthors.length]], language: 'en', sha256: '', coverURL: `preview:${i}`, addedAt: added.toISOString(), importBatchID: `sample-batch-${batch}`, revision: 1 }
})
const previewState: AppState = { books: previewWelcome ? [] : previewBooks, devices: [{ id: 'kindle-preview', name: 'Kindle', root: '/Volumes/Kindle', freeBytes: 842_000_000, totalBytes: 1_600_000_000, profileID: 'kindle', bookFolders: ['documents', 'Documents'], transferFormats: ['azw3', 'mobi', 'prc'], allowEPUBToMOBI: true, fixedTransferSettings: true }], converterReady: true, converterVersion: 'preview', libraryPath: '~/Library/Application Support/Ebook Library' }
const previewCalibreLibraries = [{ path: '~/Books/Calibre Library', name: 'Calibre Library' }]
const updateScenario = new URLSearchParams(location.search).get('update')
let previewUpdate: UpdateState = { currentVersion: '0.0.5', latestVersion: updateScenario && updateScenario !== 'latest' ? '0.0.6' : '', available: !!updateScenario && updateScenario !== 'latest', downloaded: updateScenario === 'ready', status: updateScenario === 'ready' ? 'ready' : updateScenario === 'error' ? 'error' : updateScenario === 'available' ? 'available' : 'idle', releaseURL: 'https://github.com/kevelopment/Attune/releases', releaseNotes: 'A few thoughtful improvements for your library.', progress: updateScenario === 'ready' ? 100 : 0, received: 0, total: 0, error: updateScenario === 'error' ? 'The update could not be downloaded. Please try again.' : '' }
let previewUpdateAttempts = 0
let updateListeners: ((state: UpdateState) => void)[] = []
function emitUpdate(patch: Partial<UpdateState>) { previewUpdate = { ...previewUpdate, ...patch }; updateListeners.forEach(listener => listener({ ...previewUpdate })) }
const previewDevice: Device = { ...previewState.devices[0] }
let listeners: ((p: Progress) => void)[] = []
let importListeners: ((p: ImportProgress) => void)[] = []
let previewTransfer: Progress | null = null
let previewDeviceBooks: DeviceBook[] = previewBooks.slice(0, 6).map((book, i) => ({ path: `documents/${book.title}.mobi`, name: `${book.title}.mobi`, size: 257000 + i * 113000, bookID: book.id, canRead: true, title: book.title, authors: book.authors, language: book.language, coverURL: book.coverURL, kindleShelf: i % 2 ? 'books' : 'documents' }))
const previewReadingProgress = new Map<string, ReadingProgress>()
const previewReadingBookmarks = new Map<string, ReadingBookmark[]>()
const previewReaderLocations = new Map<string, ReaderLocation>()
const previewDevicePreferences = new Map<string, DevicePreferences>()
let previewBookmarkID = 1

function api(name: string, ...args: unknown[]) {
  const fn = AppBindings[name as keyof typeof AppBindings] as ((...args: any[]) => any) | undefined
  if (typeof fn !== 'function') throw new Error(`The desktop command “${name}” is unavailable. Run this app in its desktop window.`)
  return fn(...args)
}

export const bridge = {
  preview: isPreview,
  async getOnboardingState(): Promise<{ required: boolean; libraries: { path: string; name: string }[] }> {
    return isPreview ? { required: previewWelcome, libraries: previewWelcome ? previewCalibreLibraries : [] } : api('GetOnboardingState')
  },
  async completeOnboarding(): Promise<void> {
    if (!isPreview) return api('CompleteOnboarding')
  },
  async findCalibreLibraries(scan: boolean): Promise<{ path: string; name: string }[]> {
    if (!isPreview) return api('FindCalibreLibraries', scan)
    if (!scan) return previewCalibreLibraries
    await new Promise(resolve => window.setTimeout(resolve, 650))
    return [...previewCalibreLibraries, { path: '~/Documents/Reader Archive', name: 'Reader Archive' }]
  },
  async importCalibreLibraryAt(path: string): Promise<ImportResult> {
    if (!isPreview) return normalizeImportResult(await api('ImportCalibreLibraryAt', path))
    await new Promise(resolve => window.setTimeout(resolve, 800))
    if (previewWelcome) previewState.books = previewBooks
    return { imported: 12, duplicates: 2, skipped: 1, errors: [], bookIDs: ['sample-0', 'sample-1'] }
  },
  async getUpdateState(): Promise<UpdateState> { return isPreview ? { ...previewUpdate } : api('GetUpdateState') },
  async checkForUpdates(): Promise<UpdateState> {
    if (!isPreview) return api('CheckForUpdates')
    if (previewUpdate.downloaded) return { ...previewUpdate }
    emitUpdate({ status: 'checking', error: '' })
    await new Promise(resolve => window.setTimeout(resolve, 300))
    emitUpdate({ status: previewUpdate.available ? 'available' : 'idle' })
    return { ...previewUpdate }
  },
  async downloadUpdate(): Promise<UpdateState> {
    if (!isPreview) return api('DownloadUpdate')
    const failDownload = updateScenario === 'error' && previewUpdateAttempts++ === 0
    emitUpdate({ status: 'downloading', error: '', progress: 0, total: 100 })
    for (let received = 10; received <= 100; received += 10) {
      await new Promise(resolve => window.setTimeout(resolve, 120))
      if (failDownload && received === 30) { const error = 'The download was interrupted. Please try again.'; emitUpdate({ status: 'error', error }); throw new Error(error) }
      emitUpdate({ received, progress: received })
    }
    emitUpdate({ status: 'ready', downloaded: true })
    return { ...previewUpdate }
  },
  async restartNow(): Promise<void> {
    if (!isPreview) return api('RestartNow')
    emitUpdate({ status: 'restarting' })
    await new Promise(resolve => window.setTimeout(resolve, 400))
    emitUpdate({ status: 'idle', currentVersion: previewUpdate.latestVersion, available: false, downloaded: false })
  },
  async getState(): Promise<AppState> {
    if (isPreview && previewStateError) throw new Error('Could not refresh library. Try again.')
    const value = isPreview ? { ...previewState, books: [...previewState.books], devices: [...previewState.devices] } : await api('GetState')
    return normalizeAppState(value)
  },
  async importBooks(): Promise<ImportResult> {
    if (!isPreview) return normalizeImportResult(await api('ImportBooks'))
    return { imported: 2, duplicates: 1, errors: [], bookIDs: ['sample-0', 'sample-1'] }
  },
  async importCalibreLibrary(): Promise<ImportResult> {
    if (!isPreview) return normalizeImportResult(await api('ImportCalibreLibrary'))
    if (previewWelcome) previewState.books = previewBooks
    return { imported: 2, duplicates: 1, skipped: 1, errors: [], bookIDs: ['sample-0', 'sample-1'] }
  },
  async readClipboardFiles(): Promise<string[]> {
    if (!isPreview) return api('ReadClipboardFiles')
    return ['~/Downloads/Piranesi.epub', '~/Downloads/The Silent Library.epub']
  },
  async importPaths(paths: string[]): Promise<ImportResult> {
    if (!isPreview) return normalizeImportResult(await api('ImportPaths', paths))
    let imported = 0
    let duplicates = 0
    const importBatchID = crypto.randomUUID()
    const bookIDs = paths.map((path, i) => {
      const title = fileTitle(path)
      const existing = previewState.books.find(book => book.title.toLowerCase() === title.toLowerCase())
      if (existing) { duplicates++; return existing.id }
      const id = `preview-import-${Date.now()}-${i}`
      previewState.books = [...previewState.books, { id, title, authors: [], language: '', sha256: '', coverURL: `preview:${i}`, addedAt: new Date().toISOString(), importBatchID, revision: 1 }]
      imported++
      return id
    })
    return { imported, duplicates, errors: [], bookIDs: [...new Set(bookIDs)] }
  },
  async previewImport(): Promise<ImportResult> {
    const importBatchID = crypto.randomUUID()
    const files = ['The Garden of Small Beginnings.epub', 'Piranesi.epub', 'The City and Its Uncertain Walls.epub', 'The Midnight Library.epub', 'The Thursday Murder Club.epub', 'A Psalm for the Wild-Built.epub', 'The Overstory.epub', 'Circe.epub', 'The Book of Delights.epub', 'Station Eleven.epub', 'The Ocean at the End of the Lane.epub', 'Braiding Sweetgrass.epub', 'The House in the Cerulean Sea.epub', 'Never Let Me Go.epub', 'The Left Hand of Darkness.epub', 'The Dispossessed.epub', 'A duplicate title.epub', 'A damaged book.epub']
    for (let i = 0; i < files.length; i++) {
      await new Promise(resolve => window.setTimeout(resolve, 180))
      const imported = Math.min(i + 1, 16)
      const duplicates = i >= 16 ? 1 : 0
      const failed = i >= 17 ? 1 : 0
      const p: ImportProgress = { current: i + 1, total: files.length, filename: files[i], imported, duplicates, failed, stage: i === files.length - 1 ? 'done' : 'importing' }
      importListeners.forEach(fn => fn(p))
    }
    const titles = files.slice(0, 16).map(name => name.replace(/\.epub$/i, ''))
    previewState.books = [...previewState.books, ...titles.map((title, i) => ({ id: `preview-import-${Date.now()}-${i}`, title, authors: [sampleAuthors[i % sampleAuthors.length]], language: 'en', sha256: '', coverURL: `preview:${i}`, addedAt: new Date().toISOString(), importBatchID, revision: 1 }))]
    return { imported: 16, duplicates: 1, errors: ['The damaged book could not be read.'], bookIDs: [...new Set(previewState.books.filter(book => titles.includes(book.title)).map(book => book.id))] }
  },
  async updateBook(id: string, title: string, authors: string[]): Promise<Book> {
    if (!isPreview) return api('UpdateBook', id, title, authors)
    const found = previewState.books.find(b => b.id === id)!
    Object.assign(found, { title, authors })
    return found
  },
  async changeBookCover(id: string, file?: File): Promise<Book | null> {
    if (!isPreview) return api('ChangeBookCover', id)
    if (!file) return null
    if (!file.size || file.size > 32 * 1024 * 1024) throw new Error('Choose a JPEG or PNG image smaller than 32 MB.')
    const header = new Uint8Array(await file.slice(0, 8).arrayBuffer())
    const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => header[index] === byte)
    const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255
    if (!png && !jpeg) throw new Error('Choose a JPEG or PNG image.')
    const coverURL = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(new Error('The cover image could not be read.'))
      reader.readAsDataURL(file)
    })
    await new Promise<void>((resolve, reject) => {
      const image = new Image()
      image.onload = () => image.naturalWidth * image.naturalHeight <= 40_000_000 ? resolve() : reject(new Error('Choose a cover image with no more than 40 megapixels.'))
      image.onerror = () => reject(new Error('The cover image is damaged or unreadable.'))
      image.src = coverURL
    })
    const found = previewState.books.find(book => book.id === id)
    if (!found) throw new Error('This book is no longer in your library.')
    const updated = { ...found, coverURL, revision: found.revision + 1 }
    previewState.books = previewState.books.map(book => book.id === id ? updated : book)
    return updated
  },
  async updateBookMetadata(id: string, edit: BookMetadataEdit): Promise<Book> {
    if (!isPreview) return api('UpdateBookMetadata', id, edit)
    const found = previewState.books.find(b => b.id === id)
    if (!found) throw new Error('This book is no longer in your library.')
    Object.assign(found, { ...edit, authors: [...edit.authors], subjects: [...edit.subjects] })
    return { ...found }
  },
  async deleteBook(id: string): Promise<void> {
    if (!isPreview) return api('DeleteBook', id)
    previewState.books = previewState.books.filter(b => b.id !== id)
  },
  async openBookFile(bookID: string, fileID: string): Promise<void> {
    if (!isPreview) return api('OpenBookFile', bookID, fileID)
  },
  bookFileURL(bookID: string, fileID: string): string {
    return `/book-files/${encodeURIComponent(bookID)}/${encodeURIComponent(fileID)}`
  },
  bookArchiveURL(bookID: string, fileID: string): string {
    return `/book-archives/${encodeURIComponent(bookID)}/${encodeURIComponent(fileID)}/manifest`
  },
  async attachBookFiles(bookID: string): Promise<ImportResult> {
    if (!isPreview) return api('AttachBookFiles', bookID)
    return { imported: 0, duplicates: 0, errors: [], bookIDs: [bookID] }
  },
  async selectDevice(): Promise<Device | null> {
    if (!isPreview) return api('SelectDevice')
    if (!previewState.devices.some(device => device.id === previewDevice.id)) previewState.devices = [...previewState.devices, previewDevice]
    return previewDevice
  },
  async getDevicePreferences(id: string): Promise<DevicePreferences> {
    if (!isPreview) return api('GetDevicePreferences', id)
    const saved = previewDevicePreferences.get(id)
    const device = previewState.devices.find(item => item.id === id)
    return saved ? { ...saved, folders: [...saved.folders], formats: [...saved.formats] } : { folders: [...(device?.bookFolders ?? ['documents'])], formats: [...(device?.transferFormats ?? [])], customized: false }
  },
  async saveDevicePreferences(id: string, folders: string[], formats: string[]): Promise<void> {
    if (!isPreview) return api('SaveDevicePreferences', id, folders, formats)
    previewDevicePreferences.set(id, { folders: [...folders], formats: [...formats], customized: true })
  },
  async resetDevicePreferences(id: string): Promise<void> {
    if (!isPreview) return api('ResetDevicePreferences', id)
    previewDevicePreferences.delete(id)
  },
  async getDeviceBooks(id: string): Promise<DeviceBook[]> {
    return normalizeDeviceBooks(isPreview ? previewDeviceBooks : await api('GetDeviceBooks', id))
  },
  async getBookPreview(id: string): Promise<BookPreview> {
    if (!isPreview) {
      const source = record(await api('GetBookPreview', id))
      const book = normalizeBook(source?.book)
      if (!source || !book) throw new Error('Attune returned invalid book data.')
      const chapters = Array.isArray(source.chapters) ? source.chapters.flatMap(item => {
        const chapter = record(item)
        if (!chapter || typeof chapter.id !== 'string' || typeof chapter.href !== 'string') return []
        return [{ id: chapter.id, title: safeString(chapter.title, 'Untitled chapter'), href: chapter.href }]
      }) : []
      return { book, chapters, fileID: safeString(source.fileID) }
    }
    const book = previewState.books.find(candidate => candidate.id === id)
    if (!book) throw new Error('This book is no longer in your library.')
    return { book, chapters: [{ id: 'preview-chapter-1', title: 'Chapter One', href: '/preview/sample/chapter-1.xhtml' }, { id: 'preview-chapter-2', title: 'The next morning', href: '/preview/sample/chapter-2.xhtml' }, { id: 'preview-chapter-3', title: 'A small discovery', href: '/preview/sample/chapter-3.xhtml' }] }
  },
  async getReadingProgress(id: string): Promise<ReadingProgress> {
    if (!isPreview) return api('GetReadingProgress', id)
    return previewReadingProgress.get(id) ?? { bookID: id, chapterIndex: 0, position: 0 }
  },
  async saveReadingProgress(id: string, chapterIndex: number, position: number): Promise<void> {
    if (!isPreview) return api('SaveReadingProgress', id, chapterIndex, position)
    previewReadingProgress.set(id, { bookID: id, chapterIndex, position, updatedAt: new Date().toISOString() })
  },
  async getReaderLocation(bookID: string, assetID: string): Promise<ReaderLocation | null> {
    if (!isPreview) {
      const location: ReaderLocation = await api('GetReaderLocation', bookID, assetID)
      return location.found ? location : null
    }
    return previewReaderLocations.get(`${bookID}\0${assetID}`) ?? null
  },
  async saveReaderLocation(bookID: string, assetID: string, schemaVersion: number, locator: unknown): Promise<void> {
    if (!isPreview) return api('SaveReaderLocation', bookID, assetID, schemaVersion, JSON.stringify(locator))
    previewReaderLocations.set(`${bookID}\0${assetID}`, { bookId: bookID, assetId: assetID, found: true, schemaVersion, locator, updatedAt: new Date().toISOString() })
  },
  async getReaderAnnotations(bookID: string, assetID: string): Promise<ReaderAnnotation[]> {
    if (!isPreview) return api('GetReaderAnnotations', bookID, assetID)
    return []
  },
  async getReadingBookmarks(id: string): Promise<ReadingBookmark[]> {
    if (!isPreview) return api('GetReadingBookmarks', id)
    return [...(previewReadingBookmarks.get(id) ?? [])]
  },
  async addReadingBookmark(id: string, chapterIndex: number, position: number): Promise<ReadingBookmark> {
    if (!isPreview) return api('AddReadingBookmark', id, chapterIndex, position)
    const bookmark = { id: previewBookmarkID++, bookID: id, chapterIndex, position, createdAt: new Date().toISOString() }
    previewReadingBookmarks.set(id, [bookmark, ...(previewReadingBookmarks.get(id) ?? [])])
    return bookmark
  },
  async deleteReadingBookmark(id: string, bookmarkID: number): Promise<void> {
    if (!isPreview) return api('DeleteReadingBookmark', id, bookmarkID)
    previewReadingBookmarks.set(id, (previewReadingBookmarks.get(id) ?? []).filter(bookmark => bookmark.id !== bookmarkID))
  },
  async sendBooks(deviceID: string, bookIDs: string[]): Promise<void> {
    if (!isPreview) return api('SendBooks', deviceID, bookIDs)
    const selected = previewState.books.filter(book => bookIDs.includes(book.id))
    if (!selected.length) return
    const total = selected.length
    previewTransfer = { id: 'preview-transfer', bookID: selected[0].id, title: total === 1 ? selected[0].title : `${total} books`, stage: 'transferring', message: 'Copying to Kindle', current: 0, total }
    listeners.forEach(fn => fn(previewTransfer!))
    for (let current = 1; current <= total; current++) {
      await new Promise(resolve => window.setTimeout(resolve, 450))
      if (!previewTransfer || previewTransfer.stage === 'cancelled') return
      previewTransfer = { ...previewTransfer, bookID: selected[current - 1].id, title: selected[current - 1].title, current, total, stage: current === total ? 'done' : 'transferring', message: current === total ? 'Saved to Kindle' : 'Copying to Kindle' }
      listeners.forEach(fn => fn(previewTransfer!))
    }
    previewTransfer = null
  },
  async cancelTransfer(): Promise<void> {
    if (!isPreview) return api('CancelTransfer')
    if (previewTransfer) {
      previewTransfer = { ...previewTransfer, stage: 'cancelled', message: 'Transfer cancelled' }
      listeners.forEach(fn => fn(previewTransfer!))
      previewTransfer = null
    }
  },
  async moveKindleBooks(id: string, paths: string[], shelf: KindleShelf): Promise<void> {
    if (!isPreview) return api('MoveKindleBooks', id, paths, shelf)
    await new Promise(resolve => window.setTimeout(resolve, 1500))
    previewDeviceBooks = previewDeviceBooks.map(b => paths.includes(b.path) ? { ...b, kindleShelf: shelf } : b)
  },
  async removeDeviceBooks(id: string, paths: string[]): Promise<void> {
    if (!isPreview) return api('RemoveDeviceBooks', id, paths)
    previewDeviceBooks = previewDeviceBooks.filter(b => !paths.includes(b.path))
  },
  async ejectDevice(id: string): Promise<void> {
    if (!isPreview) return api('EjectDevice', id)
    await new Promise(resolve => window.setTimeout(resolve, previewEjectDelay))
    if (previewEjectFails) throw new Error('Could not safely eject the Kindle. Check the connection and try again.')
    previewState.devices = previewState.devices.filter(device => device.id !== id)
  },
  async openLibraryFolder(): Promise<void> { if (!isPreview) return api('OpenLibraryFolder') },
  async changeLibraryLocation(): Promise<string> {
    if (!isPreview) return api('ChangeLibraryLocation')
    await new Promise(resolve => window.setTimeout(resolve, 600))
    previewState.libraryPath = '~/Documents/Attune Library'
    return previewState.libraryPath
  },
  on(event: string, cb: (...args: any[]) => void) {
    if (isPreview) {
      if (event === 'transfer:progress') listeners.push(cb)
      if (event === 'import:progress') importListeners.push(cb)
      if (event === 'update:state') updateListeners.push(cb)
      return () => { listeners = listeners.filter(fn => fn !== cb); importListeners = importListeners.filter(fn => fn !== cb); updateListeners = updateListeners.filter(fn => fn !== cb) }
    }
    return Events.On(event, payload => cb(payload.data))
  },
  onFilesDropped(cb: (x: number, y: number, paths: string[]) => void) {
    if (isPreview) return undefined
    return Events.On('files:dropped', payload => {
      const data = record(payload.data)
      if (!data) return
      cb(safeNumber(data.x), safeNumber(data.y), safeStrings(data.files))
    })
  },
  previewCover(url: string) {
    if (!url.startsWith('preview:')) return url
    const i = Number(url.split(':')[1]) || 0
    const title = sampleTitles[i] ?? 'A Good Book'
    const color = coverColors[i % coverColors.length]
    const fontSize = 36
    const maxWidth = 340
    const escape = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]!)
    const wrap = (value: string) => {
      const lines: string[] = []
      let line = ''
      for (const word of value.split(/\s+/)) {
        const candidate = line ? `${line} ${word}` : word
        if (line && candidate.length * fontSize * 0.55 > maxWidth) { lines.push(line); line = word }
        else line = candidate
      }
      if (line) lines.push(line)
      return lines
    }
    const lines = wrap(title)
    const titleY = 320 - (lines.length - 1) * 22
    const titleMarkup = lines.map((line, n) => `<tspan x="210" dy="${n ? 44 : 0}" textLength="${Math.min(maxWidth, line.length * fontSize * 0.55)}" lengthAdjust="spacingAndGlyphs">${escape(line)}</tspan>`).join('')
    const artwork = i % 3 === 0
      ? `<circle cx="210" cy="166" r="66" fill="none" stroke="#ffffff42" stroke-width="1.5"/><circle cx="210" cy="166" r="51" fill="none" stroke="#ffffff2b"/><path d="M210 88v156M132 166h156" stroke="#ffffff35"/>`
      : i % 3 === 1
        ? `<path d="M70 142c40-48 85-48 125 0s85 48 155 0M70 166c40-48 85-48 125 0s85 48 155 0M70 190c40-48 85-48 125 0s85 48 155 0" fill="none" stroke="#ffffff38" stroke-width="1.5"/>`
        : `<path d="M128 240V164a82 82 0 0 1 164 0v76M150 240v-76a60 60 0 0 1 120 0v76" fill="none" stroke="#ffffff42" stroke-width="1.5"/><circle cx="210" cy="159" r="15" fill="#ffffff28"/>`
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="620" viewBox="0 0 420 620"><rect width="420" height="620" fill="${color}"/><rect x="17" y="17" width="386" height="586" fill="none" stroke="#ffffff55"/><text x="210" y="${titleY}" fill="#fff" text-anchor="middle" font-family="Georgia" font-size="${fontSize}" font-weight="bold">${titleMarkup}</text><g>${artwork}</g><text x="210" y="545" fill="#ffffffcc" text-anchor="middle" font-family="sans-serif" font-size="14" letter-spacing="3">${escape(sampleAuthors[i % sampleAuthors.length].toUpperCase())}</text></svg>`
    return `data:image/svg+xml,${encodeURIComponent(svg)}`
  },
}

function fileTitle(path: string) { return path.split(/[\\/]/).pop()?.replace(/\.[^.]+$/, '') || 'Imported book' }

export function progressFromEvent(value: any): Progress { return value as Progress }
