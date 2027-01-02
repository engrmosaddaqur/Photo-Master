import { AppLanguage } from '../types/editor';

export const LANGUAGE_OPTIONS: Array<{
  id: AppLanguage;
  label: string;
  nativeLabel: string;
  dir: 'ltr' | 'rtl';
}> = [
  { id: 'en', label: 'English', nativeLabel: 'English', dir: 'ltr' },
  { id: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', dir: 'ltr' },
  { id: 'es', label: 'Spanish', nativeLabel: 'Español', dir: 'ltr' },
  { id: 'ar', label: 'Arabic', nativeLabel: 'العربية', dir: 'rtl' },
];

export type TranslationKey =
  | 'app.title'
  | 'menu.file'
  | 'menu.edit'
  | 'menu.image'
  | 'menu.layer'
  | 'menu.select'
  | 'menu.filter'
  | 'menu.presets'
  | 'menu.aiStudio'
  | 'menu.view'
  | 'menu.window'
  | 'menu.help'
  | 'action.import'
  | 'action.save'
  | 'action.export'
  | 'action.undo'
  | 'action.redo'
  | 'action.rulers'
  | 'action.gamutWarning'
  | 'action.freqSeparation'
  | 'action.multiMerge'
  | 'action.rawDevelop'
  | 'action.workspaceSync'
  | 'action.liquify'
  | 'action.selectMask'
  | 'settings.title'
  | 'settings.language'
  | 'settings.gpuEngine'
  | 'settings.stylusCurve'
  | 'mobile.home'
  | 'mobile.presets'
  | 'mobile.aiStudio'
  | 'mobile.templates'
  | 'mobile.projects'
  | 'mobile.gallery'
  | 'mobile.tools'
  | 'mobile.adjust'
  | 'mobile.layers'
  | 'mobile.history'
  | 'studio.vertexEditor'
  | 'studio.localVault'
  | 'studio.viewfinder'
  | 'studio.videoExtractor'
  | 'studio.mockup3d'
  | 'studio.offlineBundle'
  | 'studio.guidedLessons'
  | 'studio.smartGuides'
  | 'studio.flattenPolygon'
  | 'studio.gridSnap'
  | 'drafting.general'
  | 'drafting.activeLayer'
  | 'drafting.activePreset'
  | 'drafting.bitDepth'
  | 'drafting.file'
  | 'drafting.aids'
  | 'drafting.grid'
  | 'drafting.snap'
  | 'drafting.rulers'
  | 'drafting.polar'
  | 'drafting.osnap'
  | 'drafting.gsnap'
  | 'drafting.tileScale'
  | 'drafting.stats'
  | 'drafting.dimensions'
  | 'drafting.layers'
  | 'drafting.tileGrid'
  | 'drafting.mipLevels'
  | 'drafting.history'
  | 'drafting.noSelection'
  | 'recovery.title'
  | 'recovery.importJson'
  | 'recovery.exportJson'
  | 'recovery.clearAll'
  | 'recovery.restore'
  | 'recovery.restoreLatest'
  | 'recovery.confirmRestore'
  | 'recovery.cancel'
  | 'recovery.manage'
  | 'recovery.empty'
  | 'storage.title'
  | 'storage.recovery'
  | 'storage.workspace'
  | 'storage.prefs'
  | 'storage.keys'
  | 'storage.compact'
  | 'storage.nearLimit'
  | 'pwa.offlineMode'
  | 'pwa.backOnline'
  | 'pwa.installApp'
  | 'pwa.installIos'
  | 'pwa.iosTitle'
  | 'pwa.gotIt'
  | 'home.newFile'
  | 'home.open'
  | 'home.navHome'
  | 'home.navLearn'
  | 'home.filesSection'
  | 'home.yourFiles'
  | 'home.samplePhotos'
  | 'home.templates'
  | 'home.batchStudio'
  | 'export.title'
  | 'export.presets'
  | 'export.saveCurrent'
  | 'export.cancel'
  | 'export.save'
  | 'export.presetPlaceholder'
  | 'export.close'
  | 'shortcuts.title'
  | 'shortcuts.cheatSheet'
  | 'shortcuts.resetAll'
  | 'shortcuts.searchPlaceholder'
  | 'shortcuts.close'
  | 'history.title'
  | 'history.step'
  | 'history.global'
  | 'history.photo'
  | 'history.back'
  | 'history.next'
  | 'history.original'
  | 'history.snap'
  | 'history.checkpointPlaceholder'
  | 'history.save'
  | 'layers.kindPixel'
  | 'layers.kindAdj'
  | 'layers.kindType'
  | 'layers.kindShape'
  | 'layers.kindSmart'
  | 'adjustments.lightTone'
  | 'adjustments.colorBalance'
  | 'adjustments.detailOptics'
  | 'adjustments.toneCurves'
  | 'panel.navigator'
  | 'panel.canvasZoom'
  | 'panel.fit100'
  | 'panel.colorSwatches'
  | 'panel.prepressProofing'
  | 'panel.exifMetadata'
  | 'panel.metadataPrivacy'
  | 'panel.copyAuditSummary'
  | 'panel.summaryCopied'
  | 'panel.ruler'
  | 'panel.colorSamplers'
  | 'panel.play'
  | 'panel.pause'
  | 'panel.channels'
  | 'panel.paths'
  | 'panel.actions'
  | 'panel.presetsSearch'
  | 'panel.clean'
  | 'panel.sensitive'
  | 'panel.aiOfflineTools'
  | 'panel.removeBg'
  | 'panel.removeObj'
  | 'panel.aiColorBalance'
  | 'panel.dismiss'
  | 'panel.showOverlay'
  | 'panel.resetTransform'
  | 'modal.close'
  | 'modal.about'
  | 'modal.batch'
  | 'modal.beforeAfter'
  | 'modal.commandPalette'
  | 'modal.commandSearch'
  | 'modal.devPipeline'
  | 'modal.filterGallery'
  | 'modal.guidedTour'
  | 'modal.layerEngine'
  | 'modal.mockup3d'
  | 'modal.multiMerge'
  | 'modal.print'
  | 'modal.rawDevelop'
  | 'modal.resolution'
  | 'modal.selectMask'
  | 'modal.selectStudio'
  | 'modal.videoExtract'
  | 'modal.workflow'
  | 'proofing.button'
  | 'proofing.title'
  | 'proofing.resetAll'
  | 'proofing.visionSim'
  | 'proofing.safeZones'
  | 'proofing.matchDoc'
  | 'proofing.clipping'
  | 'proofing.shadowsBlue'
  | 'proofing.highlightsRed'
  | 'proofing.turnOffVision'
  | 'proofing.hideSafeZone'
  | 'proofing.turnOffClipping'
  | 'snapshots.saved'
  | 'snapshots.applyAll'
  | 'snapshots.preview'
  | 'snapshots.restore'
  | 'profiles.title'
  | 'profiles.description'
  | 'profiles.savePlaceholder';

const DICTIONARIES: Record<AppLanguage, Record<TranslationKey, string>> = {
  en: {
    'app.title': 'PHOTO MASTER',
    'menu.file': 'File',
    'menu.edit': 'Edit',
    'menu.image': 'Image',
    'menu.layer': 'Layer',
    'menu.select': 'Select',
    'menu.filter': 'Filter',
    'menu.presets': 'Presets',
    'menu.aiStudio': 'AI Studio',
    'menu.view': 'View',
    'menu.window': 'Window',
    'menu.help': 'Help',
    'action.import': 'Import',
    'action.save': 'Save',
    'action.export': 'Export',
    'action.undo': 'Undo',
    'action.redo': 'Redo',
    'action.rulers': 'Rulers',
    'action.gamutWarning': 'Gamut Warning',
    'action.freqSeparation': 'Frequency Separation',
    'action.multiMerge': 'HDR / Panorama / Focus Merge...',
    'action.rawDevelop': 'Develop Camera RAW',
    'action.workspaceSync': 'Workspace Sync & Backup...',
    'action.liquify': 'Liquify',
    'action.selectMask': 'Select & Mask',
    'settings.title': 'Studio Settings',
    'settings.language': 'Interface Language',
    'settings.gpuEngine': 'WebGL2 GPU Acceleration',
    'settings.stylusCurve': 'Stylus Pressure Response Curve',
    'mobile.home': 'Home',
    'mobile.presets': 'Presets',
    'mobile.aiStudio': 'AI Studio',
    'mobile.templates': 'Templates',
    'mobile.projects': 'Projects',
    'mobile.gallery': 'Gallery',
    'mobile.tools': 'Tools',
    'mobile.adjust': 'Adjust',
    'mobile.layers': 'Layers',
    'mobile.history': 'History',
    'studio.vertexEditor': 'Vertex Edit Mode',
    'studio.localVault': 'Local Project Vault',
    'studio.viewfinder': 'Studio Viewfinder',
    'studio.videoExtractor': 'Video-to-Layers Extractor',
    'studio.mockup3d': '3D Product Mockup',
    'studio.offlineBundle': 'Offline Bundle (.pmpack)',
    'studio.guidedLessons': 'Guided Lessons',
    'studio.smartGuides': 'Smart Guides',
    'studio.flattenPolygon': 'Flatten Polygon',
    'studio.gridSnap': 'Grid Snap',
    'drafting.general': 'General',
    'drafting.activeLayer': 'Active Layer',
    'drafting.activePreset': 'Active Preset',
    'drafting.bitDepth': 'Bit Depth',
    'drafting.file': 'File',
    'drafting.aids': 'Drafting Aids',
    'drafting.grid': 'Grid',
    'drafting.snap': 'Snap',
    'drafting.rulers': 'Rulers',
    'drafting.polar': 'Polar',
    'drafting.osnap': 'OSNAP',
    'drafting.gsnap': 'G-Snap',
    'drafting.tileScale': 'Tile Scale',
    'drafting.stats': 'Document Statistics',
    'drafting.dimensions': 'Dimensions',
    'drafting.layers': 'Layers',
    'drafting.tileGrid': 'Tile Grid',
    'drafting.mipLevels': 'Mip Levels',
    'drafting.history': 'History',
    'drafting.noSelection': 'No Selection',
    'recovery.title': 'Recovery & Local Backups',
    'recovery.importJson': 'Import JSON',
    'recovery.exportJson': 'Export JSON',
    'recovery.clearAll': 'Clear All',
    'recovery.restore': 'Restore',
    'recovery.restoreLatest': 'Restore Latest',
    'recovery.confirmRestore': 'Confirm Restore',
    'recovery.cancel': 'Cancel',
    'recovery.manage': 'Manage',
    'recovery.empty': 'No rolling crash-recovery checkpoints saved yet. Edits autosave locally every few seconds.',
    'storage.title': 'Offline Local Storage',
    'storage.recovery': 'Recovery',
    'storage.workspace': 'Workspace',
    'storage.prefs': 'Prefs',
    'storage.keys': 'keys',
    'storage.compact': 'Compact Old Data',
    'storage.nearLimit': 'Storage nearing browser limit — compact old checkpoints.',
    'pwa.offlineMode': 'Offline Mode — Local Studio Engine Active',
    'pwa.backOnline': 'Back online',
    'pwa.installApp': 'Install App',
    'pwa.installIos': 'Install on iOS',
    'pwa.iosTitle': 'Install PHOTO MASTER on iPhone / iPad',
    'pwa.gotIt': 'Got it',
    'home.newFile': 'New file',
    'home.open': 'Open...',
    'home.navHome': 'Home',
    'home.navLearn': 'Learn',
    'home.filesSection': 'Files',
    'home.yourFiles': 'Your files',
    'home.samplePhotos': 'Sample photos',
    'home.templates': 'Templates',
    'home.batchStudio': 'Batch Studio',
    'export.title': 'Export Photograph',
    'export.presets': 'Export Presets',
    'export.saveCurrent': 'Save Current',
    'export.cancel': 'Cancel',
    'export.save': 'Save',
    'export.presetPlaceholder': 'Preset name (e.g. Blog WebP 85%)',
    'export.close': 'Close export',
    'shortcuts.title': 'Keyboard Shortcuts',
    'shortcuts.cheatSheet': 'Cheat Sheet',
    'shortcuts.resetAll': 'Reset All',
    'shortcuts.searchPlaceholder': 'Search shortcuts (e.g. Undo, Crop, Ctrl, Export, B)...',
    'shortcuts.close': 'Close Keyboard Shortcuts',
    'history.title': 'History Manager',
    'history.step': 'Step',
    'history.global': 'Global',
    'history.photo': 'Photo',
    'history.back': 'Back',
    'history.next': 'Next',
    'history.original': 'Orig',
    'history.snap': 'Snap',
    'history.checkpointPlaceholder': 'Checkpoint name...',
    'history.save': 'Save',
    'layers.kindPixel': 'Pixel',
    'layers.kindAdj': 'Adj',
    'layers.kindType': 'Type',
    'layers.kindShape': 'Shape',
    'layers.kindSmart': 'SO',
    'adjustments.lightTone': 'Light & Tone',
    'adjustments.colorBalance': 'Color & Balance',
    'adjustments.detailOptics': 'Detail & Optics',
    'adjustments.toneCurves': 'Tone Curves & Levels',
    'panel.navigator': 'Navigator',
    'panel.canvasZoom': 'Canvas Zoom',
    'panel.fit100': 'Fit 100%',
    'panel.colorSwatches': 'Color & Swatches',
    'panel.prepressProofing': 'Prepress Proofing & ICC LUT',
    'panel.exifMetadata': 'EXIF Metadata',
    'panel.metadataPrivacy': 'Metadata & Privacy',
    'panel.copyAuditSummary': 'Copy Audit Summary',
    'panel.summaryCopied': 'Summary Copied',
    'panel.ruler': 'Ruler',
    'panel.colorSamplers': 'Color Samplers',
    'panel.play': 'Play',
    'panel.pause': 'Pause',
    'panel.channels': 'Color Channels',
    'panel.paths': 'Paths',
    'panel.actions': 'Actions',
    'panel.presetsSearch': 'Search presets…',
    'panel.clean': 'Clean',
    'panel.sensitive': 'Sensitive',
    'panel.aiOfflineTools': 'Cutout, Healing & Resolution (Works Offline)',
    'panel.removeBg': 'Remove Background',
    'panel.removeObj': 'Remove Object',
    'panel.aiColorBalance': 'AI Color Balance',
    'panel.dismiss': 'Dismiss',
    'panel.showOverlay': 'Show Overlay',
    'panel.resetTransform': 'Reset Transform',
    'modal.close': 'Close',
    'modal.about': 'About PHOTO MASTER',
    'modal.batch': 'Batch Image Processor',
    'modal.beforeAfter': 'Before and After Comparison',
    'modal.commandPalette': 'Quick Command Palette',
    'modal.commandSearch': 'Command search',
    'modal.devPipeline': 'Developer & UI/UX Asset Pipeline',
    'modal.filterGallery': 'Filter Gallery & Processing Pipeline',
    'modal.guidedTour': 'Interactive Guided Lessons',
    'modal.layerEngine': 'Layer Engine, FX & Scene Graph Studio',
    'modal.mockup3d': '3D Product Mockup & Extrusion Studio',
    'modal.multiMerge': 'Multi-Photo Merge Studio',
    'modal.print': 'Universal Print Studio',
    'modal.rawDevelop': 'Camera RAW Develop Studio',
    'modal.resolution': 'AI Resolution & Clarity Studio',
    'modal.selectMask': 'Select & Mask Edge Refinement',
    'modal.selectStudio': 'Select Engine & Matting Studio',
    'modal.videoExtract': 'Video Frame Extractor',
    'modal.workflow': 'Workflow',
    'proofing.button': 'Proofing',
    'proofing.title': 'Canvas Proofing',
    'proofing.resetAll': 'Reset All',
    'proofing.visionSim': 'Color-Blindness Sim',
    'proofing.safeZones': 'Social Safe-Zones',
    'proofing.matchDoc': 'Match Doc',
    'proofing.clipping': 'Exposure Clipping',
    'proofing.shadowsBlue': 'Shadows (Blue)',
    'proofing.highlightsRed': 'Highlights (Red)',
    'proofing.turnOffVision': 'Turn off color-blindness preview',
    'proofing.hideSafeZone': 'Hide social safe-zone overlay',
    'proofing.turnOffClipping': 'Turn off clipping warning overlay',
    'snapshots.saved': 'Saved Snapshots',
    'snapshots.applyAll': 'Apply to all open photos',
    'snapshots.preview': 'Preview snapshot',
    'snapshots.restore': 'Restore snapshot',
    'profiles.title': 'Workspace Profiles',
    'profiles.description': 'Switch quickly between Photography, Retouching, Typography, Print, or your own saved studio layouts.',
    'profiles.savePlaceholder': 'Save current layout as...',
  },
  bn: {
    'app.title': 'PHOTO MASTER',
    'menu.file': 'ফাইল',
    'menu.edit': 'সম্পাদনা',
    'menu.image': 'ছবি',
    'menu.layer': 'লেয়ার',
    'menu.select': 'সিলেক্ট',
    'menu.filter': 'ফিল্টার',
    'menu.presets': 'প্রিসেট',
    'menu.aiStudio': 'AI স্টুডিও',
    'menu.view': 'ভিউ',
    'menu.window': 'উইন্ডো',
    'menu.help': 'সহায়তা',
    'action.import': 'আমদানি',
    'action.save': 'সংরক্ষণ',
    'action.export': 'এক্সপোর্ট',
    'action.undo': 'আন্ডু',
    'action.redo': 'রিডু',
    'action.rulers': 'রুলার',
    'action.gamutWarning': 'গ্যামাট সতর্কতা',
    'action.freqSeparation': 'ফ্রিকোয়েন্সি সেপারেশন',
    'action.multiMerge': 'HDR / প্যানোরামা / ফোকাস মার্জ...',
    'action.rawDevelop': 'ক্যামেরা RAW ডেভেলপ',
    'action.workspaceSync': 'ওয়ার্কস্পেস সিঙ্ক ও ব্যাকআপ...',
    'action.liquify': 'লিকুইফাই',
    'action.selectMask': 'সিলেক্ট ও মাস্ক',
    'settings.title': 'স্টুডিও সেটিংস',
    'settings.language': 'ইন্টারফেস ভাষা',
    'settings.gpuEngine': 'WebGL2 GPU এক্সিলারেশন',
    'settings.stylusCurve': 'স্টাইলাস প্রেসার কার্ভ',
    'mobile.home': 'হোম',
    'mobile.presets': 'প্রিসেট',
    'mobile.aiStudio': 'AI স্টুডিও',
    'mobile.templates': 'টেমপ্লেট',
    'mobile.projects': 'প্রজেক্ট',
    'mobile.gallery': 'গ্যালারি',
    'mobile.tools': 'টুলস',
    'mobile.adjust': 'সমন্বয়',
    'mobile.layers': 'লেয়ার',
    'mobile.history': 'ইতিহাস',
    'studio.vertexEditor': 'ভার্টেক্স এডিট মোড',
    'studio.localVault': 'লোকাল প্রজেক্ট ভল্ট',
    'studio.viewfinder': 'স্টুডিও ভিউফাইন্ডার',
    'studio.videoExtractor': 'ভিডিও থেকে লেয়ার',
    'studio.mockup3d': '৩ডি প্রোডাক্ট মকআপ',
    'studio.offlineBundle': 'অফলাইন বান্ডেল (.pmpack)',
    'studio.guidedLessons': 'গাইডেড লেসন',
    'studio.smartGuides': 'স্মার্ট গাইড',
    'studio.flattenPolygon': 'পলিগন ফ্ল্যাটেন',
    'studio.gridSnap': 'গ্রিড স্ন্যাপ',
    'drafting.general': 'সাধারণ',
    'drafting.activeLayer': 'সক্রিয় লেয়ার',
    'drafting.activePreset': 'সক্রিয় প্রিসেট',
    'drafting.bitDepth': 'বিট ডেপথ',
    'drafting.file': 'ফাইল',
    'drafting.aids': 'ড্রাফটিং সহায়তা',
    'drafting.grid': 'গ্রিড',
    'drafting.snap': 'স্ন্যাপ',
    'drafting.rulers': 'রুলার',
    'drafting.polar': 'পোলার',
    'drafting.osnap': 'OSNAP',
    'drafting.gsnap': 'G-Snap',
    'drafting.tileScale': 'টাইল স্কেল',
    'drafting.stats': 'ডকুমেন্ট পরিসংখ্যান',
    'drafting.dimensions': 'মাপ',
    'drafting.layers': 'লেয়ার',
    'drafting.tileGrid': 'টাইল গ্রিড',
    'drafting.mipLevels': 'মিপ লেভেল',
    'drafting.history': 'ইতিহাস',
    'drafting.noSelection': 'কোনো নির্বাচন নেই',
    'recovery.title': 'রিকভারি ও লোকাল ব্যাকআপ',
    'recovery.importJson': 'JSON আমদানি',
    'recovery.exportJson': 'JSON এক্সপোর্ট',
    'recovery.clearAll': 'সব মুছুন',
    'recovery.restore': 'পুনরুদ্ধার',
    'recovery.restoreLatest': 'সর্বশেষ পুনরুদ্ধার',
    'recovery.confirmRestore': 'পুনরুদ্ধার নিশ্চিত করুন',
    'recovery.cancel': 'বাতিল',
    'recovery.manage': 'পরিচালনা',
    'recovery.empty': 'এখনো কোনো লোকাল ক্র্যাশ-রিকভারি চেকপয়েন্ট সংরক্ষিত নেই। সম্পাদনা প্রতি কয়েক সেকেন্ডে অটোসেভ হয়।',
    'storage.title': 'অফলাইন লোকাল স্টোরেজ',
    'storage.recovery': 'রিকভারি',
    'storage.workspace': 'ওয়ার্কস্পেস',
    'storage.prefs': 'পছন্দ',
    'storage.keys': 'টি কী',
    'storage.compact': 'পুরনো ডেটা ছাঁটাই',
    'storage.nearLimit': 'স্টোরেজ সীমার কাছাকাছি — পুরনো চেকপয়েন্ট ছাঁটাই করুন।',
    'pwa.offlineMode': 'অফলাইন মোড — লোকাল স্টুডিও ইঞ্জিন সক্রিয়',
    'pwa.backOnline': 'আবার অনলাইনে যুক্ত হয়েছে',
    'pwa.installApp': 'অ্যাপ ইনস্টল',
    'pwa.installIos': 'iOS-এ ইনস্টল',
    'pwa.iosTitle': 'iPhone / iPad-এ PHOTO MASTER ইনস্টল করুন',
    'pwa.gotIt': 'বুঝেছি',
    'home.newFile': 'নতুন ফাইল',
    'home.open': 'খুলুন...',
    'home.navHome': 'হোম',
    'home.navLearn': 'শিখুন',
    'home.filesSection': 'ফাইলসমূহ',
    'home.yourFiles': 'আপনার ফাইল',
    'home.samplePhotos': 'নমুনা ছবি',
    'home.templates': 'টেমপ্লেট',
    'home.batchStudio': 'ব্যাচ স্টুডিও',
    'export.title': 'ছবি এক্সপোর্ট করুন',
    'export.presets': 'এক্সপোর্ট প্রিসেট',
    'export.saveCurrent': 'বর্তমান সংরক্ষণ',
    'export.cancel': 'বাতিল',
    'export.save': 'সংরক্ষণ',
    'export.presetPlaceholder': 'প্রিসেটের নাম (যেমন Blog WebP 85%)',
    'export.close': 'এক্সপোর্ট বন্ধ করুন',
    'shortcuts.title': 'কীবোর্ড শর্টকাট',
    'shortcuts.cheatSheet': 'চিট শিট',
    'shortcuts.resetAll': 'সব রিসেট',
    'shortcuts.searchPlaceholder': 'শর্টকাট খুঁজুন (যেমন Undo, Crop, Ctrl, Export)...',
    'shortcuts.close': 'কীবোর্ড শর্টকাট বন্ধ করুন',
    'history.title': 'হিস্ট্রি ম্যানেজার',
    'history.step': 'ধাপ',
    'history.global': 'গ্লোবাল',
    'history.photo': 'ছবি',
    'history.back': 'পিছনে',
    'history.next': 'সামনে',
    'history.original': 'মূল',
    'history.snap': 'স্ন্যাপ',
    'history.checkpointPlaceholder': 'চেকপয়েন্টের নাম...',
    'history.save': 'সংরক্ষণ',
    'layers.kindPixel': 'পিক্সেল',
    'layers.kindAdj': 'সমন্বয়',
    'layers.kindType': 'টাইপ',
    'layers.kindShape': 'আকৃতি',
    'layers.kindSmart': 'স্মার্ট',
    'adjustments.lightTone': 'আলো ও টোন',
    'adjustments.colorBalance': 'রঙ ও ভারসাম্য',
    'adjustments.detailOptics': 'বিশদ ও অপটিক্স',
    'adjustments.toneCurves': 'টোন কার্ভ ও লেভেল',
    'panel.navigator': 'নেভিগেটর',
    'panel.canvasZoom': 'ক্যানভাস জুম',
    'panel.fit100': 'ফিট ১০০%',
    'panel.colorSwatches': 'রঙ ও সোয়াচ',
    'panel.prepressProofing': 'প্রিপ্রেস প্রুফিং ও ICC LUT',
    'panel.exifMetadata': 'EXIF মেটাডেটা',
    'panel.metadataPrivacy': 'মেটাডেটা ও গোপনীয়তা',
    'panel.copyAuditSummary': 'অডিট সারাংশ কপি করুন',
    'panel.summaryCopied': 'সারাংশ কপি হয়েছে',
    'panel.ruler': 'রুলার',
    'panel.colorSamplers': 'কালার স্যাম্পলার',
    'panel.play': 'চালান',
    'panel.pause': 'বিরতি',
    'panel.channels': 'কালার চ্যানেল',
    'panel.paths': 'পাথ',
    'panel.actions': 'অ্যাকশন',
    'panel.presetsSearch': 'প্রিসেট খুঁজুন…',
    'panel.clean': 'নিরাপদ',
    'panel.sensitive': 'সংবেদনশীল',
    'panel.aiOfflineTools': 'কাটআউট, হিলিং ও রেজোলিউশন (অফলাইন)',
    'panel.removeBg': 'ব্যাকগ্রাউন্ড মুছুন',
    'panel.removeObj': 'অবজেক্ট মুছুন',
    'panel.aiColorBalance': 'এআই কালার ব্যালান্স',
    'panel.dismiss': 'বন্ধ করুন',
    'panel.showOverlay': 'ওভারলে দেখান',
    'panel.resetTransform': 'রূপান্তর রিসেট করুন',
    'modal.close': 'বন্ধ করুন',
    'modal.about': 'PHOTO MASTER সম্পর্কে',
    'modal.batch': 'ব্যাচ ইমেজ প্রসেসর',
    'modal.beforeAfter': 'আগে ও পরে তুলনা',
    'modal.commandPalette': 'কুইক কমান্ড প্যালেট',
    'modal.commandSearch': 'কমান্ড খুঁজুন',
    'modal.devPipeline': 'ডেভেলপার ও UI/UX অ্যাসেট পাইপলাইন',
    'modal.filterGallery': 'ফিল্টার গ্যালারি ও প্রসেসিং পাইপলাইন',
    'modal.guidedTour': 'ইন্টারঅ্যাক্টিভ গাইডেড লেসন',
    'modal.layerEngine': 'লেয়ার ইঞ্জিন, FX ও সিন গ্রাফ স্টুডিও',
    'modal.mockup3d': '৩ডি প্রোডাক্ট মকআপ ও এক্সট্রুশন স্টুডিও',
    'modal.multiMerge': 'মাল্টি-ফটো মার্জ স্টুডিও',
    'modal.print': 'ইউনিভার্সাল প্রিন্ট স্টুডিও',
    'modal.rawDevelop': 'ক্যামেরা RAW ডেভেলপ স্টুডিও',
    'modal.resolution': 'AI রেজোলিউশন ও ক্ল্যারিটি স্টুডিও',
    'modal.selectMask': 'সিলেক্ট ও মাস্ক এজ রিফাইনমেন্ট',
    'modal.selectStudio': 'সিলেক্ট ইঞ্জিন ও ম্যাটিং স্টুডিও',
    'modal.videoExtract': 'ভিডিও ফ্রেম এক্সট্রাক্টর',
    'modal.workflow': 'ওয়ার্কফ্লো',
    'proofing.button': 'প্রুফিং',
    'proofing.title': 'ক্যানভাস প্রুফিং',
    'proofing.resetAll': 'সব রিসেট',
    'proofing.visionSim': 'কালার-ব্লাইন্ডনেস সিম',
    'proofing.safeZones': 'সোশ্যাল সেফ-জোন',
    'proofing.matchDoc': 'ডক মাপ',
    'proofing.clipping': 'এক্সপোজার ক্লিপিং',
    'proofing.shadowsBlue': 'শ্যাডো (নীল)',
    'proofing.highlightsRed': 'হাইলাইট (লাল)',
    'proofing.turnOffVision': 'কালার-ব্লাইন্ডনেস প্রিভিউ বন্ধ করুন',
    'proofing.hideSafeZone': 'সোশ্যাল সেফ-জোন ওভারলে লুকান',
    'proofing.turnOffClipping': 'ক্লিপিং সতর্কতা ওভারলে বন্ধ করুন',
    'snapshots.saved': 'সংরক্ষিত স্ন্যাপশট',
    'snapshots.applyAll': 'খোলা সব ছবিতে প্রয়োগ করুন',
    'snapshots.preview': 'স্ন্যাপশট প্রিভিউ',
    'snapshots.restore': 'স্ন্যাপশট পুনরুদ্ধার',
    'profiles.title': 'ওয়ার্কস্পেস প্রোফাইল',
    'profiles.description': 'ফটোগ্রাফি, রিটাচিং, টাইপোগ্রাফি, প্রিন্ট বা আপনার সংরক্ষিত লেআউটে দ্রুত সুইচ করুন।',
    'profiles.savePlaceholder': 'বর্তমান লেআউট সংরক্ষণ করুন...',
  },
  es: {
    'app.title': 'PHOTO MASTER',
    'menu.file': 'Archivo',
    'menu.edit': 'Edición',
    'menu.image': 'Imagen',
    'menu.layer': 'Capa',
    'menu.select': 'Selección',
    'menu.filter': 'Filtro',
    'menu.presets': 'Ajustes',
    'menu.aiStudio': 'Estudio IA',
    'menu.view': 'Vista',
    'menu.window': 'Ventana',
    'menu.help': 'Ayuda',
    'action.import': 'Importar',
    'action.save': 'Guardar',
    'action.export': 'Exportar',
    'action.undo': 'Deshacer',
    'action.redo': 'Rehacer',
    'action.rulers': 'Reglas',
    'action.gamutWarning': 'Aviso de Gama',
    'action.freqSeparation': 'Separación de Frecuencias',
    'action.multiMerge': 'Fusión HDR / Panorámica / Enfoque...',
    'action.rawDevelop': 'Revelar Camera RAW',
    'action.workspaceSync': 'Sincronización y Respaldo...',
    'action.liquify': 'Licuar',
    'action.selectMask': 'Seleccionar y Aplicar Máscara',
    'settings.title': 'Ajustes del Estudio',
    'settings.language': 'Idioma de la Interfaz',
    'settings.gpuEngine': 'Aceleración GPU WebGL2',
    'settings.stylusCurve': 'Curva de Presión del Lápiz',
    'mobile.home': 'Inicio',
    'mobile.presets': 'Ajustes',
    'mobile.aiStudio': 'Estudio IA',
    'mobile.templates': 'Plantillas',
    'mobile.projects': 'Proyectos',
    'mobile.gallery': 'Galería',
    'mobile.tools': 'Herramientas',
    'mobile.adjust': 'Ajustar',
    'mobile.layers': 'Capas',
    'mobile.history': 'Historial',
    'studio.vertexEditor': 'Edición de Vértices',
    'studio.localVault': 'Bóveda Local de Proyectos',
    'studio.viewfinder': 'Visor de Estudio',
    'studio.videoExtractor': 'Extractor de Video a Capas',
    'studio.mockup3d': 'Maqueta 3D de Producto',
    'studio.offlineBundle': 'Paquete Offline (.pmpack)',
    'studio.guidedLessons': 'Lecciones Guiadas',
    'studio.smartGuides': 'Guías Inteligentes',
    'studio.flattenPolygon': 'Aplanar a Polígono',
    'studio.gridSnap': 'Ajuste a Cuadrícula',
    'drafting.general': 'General',
    'drafting.activeLayer': 'Capa Activa',
    'drafting.activePreset': 'Ajuste Activo',
    'drafting.bitDepth': 'Profundidad de Bits',
    'drafting.file': 'Archivo',
    'drafting.aids': 'Ayudas de Dibujo',
    'drafting.grid': 'Cuadrícula',
    'drafting.snap': 'Ajuste',
    'drafting.rulers': 'Reglas',
    'drafting.polar': 'Polar',
    'drafting.osnap': 'OSNAP',
    'drafting.gsnap': 'G-Snap',
    'drafting.tileScale': 'Escala de Teselas',
    'drafting.stats': 'Estadísticas',
    'drafting.dimensions': 'Dimensiones',
    'drafting.layers': 'Capas',
    'drafting.tileGrid': 'Red de Teselas',
    'drafting.mipLevels': 'Niveles Mip',
    'drafting.history': 'Historial',
    'drafting.noSelection': 'Sin Selección',
    'recovery.title': 'Recuperación y Copias Locales',
    'recovery.importJson': 'Importar JSON',
    'recovery.exportJson': 'Exportar JSON',
    'recovery.clearAll': 'Borrar Todo',
    'recovery.restore': 'Restaurar',
    'recovery.restoreLatest': 'Restaurar Último',
    'recovery.confirmRestore': 'Confirmar Restauración',
    'recovery.cancel': 'Cancelar',
    'recovery.manage': 'Gestionar',
    'recovery.empty': 'Aún no hay puntos de recuperación locales. Los cambios se guardan automáticamente cada pocos segundos.',
    'storage.title': 'Almacenamiento Local Offline',
    'storage.recovery': 'Recuperación',
    'storage.workspace': 'Espacio',
    'storage.prefs': 'Prefs',
    'storage.keys': 'claves',
    'storage.compact': 'Compactar Antiguos',
    'storage.nearLimit': 'Almacenamiento cerca del límite — compacta puntos antiguos.',
    'pwa.offlineMode': 'Modo Sin Conexión — Motor Local Activo',
    'pwa.backOnline': 'De nuevo en línea',
    'pwa.installApp': 'Instalar App',
    'pwa.installIos': 'Instalar en iOS',
    'pwa.iosTitle': 'Instalar PHOTO MASTER en iPhone / iPad',
    'pwa.gotIt': 'Entendido',
    'home.newFile': 'Nuevo archivo',
    'home.open': 'Abrir...',
    'home.navHome': 'Inicio',
    'home.navLearn': 'Aprender',
    'home.filesSection': 'Archivos',
    'home.yourFiles': 'Tus archivos',
    'home.samplePhotos': 'Fotos de muestra',
    'home.templates': 'Plantillas',
    'home.batchStudio': 'Estudio por lotes',
    'export.title': 'Exportar Fotografía',
    'export.presets': 'Ajustes de Exportación',
    'export.saveCurrent': 'Guardar Actual',
    'export.cancel': 'Cancelar',
    'export.save': 'Guardar',
    'export.presetPlaceholder': 'Nombre (ej. Blog WebP 85%)',
    'export.close': 'Cerrar exportación',
    'shortcuts.title': 'Atajos de Teclado',
    'shortcuts.cheatSheet': 'Hoja de Atajos',
    'shortcuts.resetAll': 'Restablecer Todo',
    'shortcuts.searchPlaceholder': 'Buscar atajos (ej. Undo, Crop, Ctrl, Export)...',
    'shortcuts.close': 'Cerrar Atajos de Teclado',
    'history.title': 'Gestor de Historial',
    'history.step': 'Paso',
    'history.global': 'Global',
    'history.photo': 'Foto',
    'history.back': 'Atrás',
    'history.next': 'Sig.',
    'history.original': 'Orig.',
    'history.snap': 'Snap',
    'history.checkpointPlaceholder': 'Nombre del punto...',
    'history.save': 'Guardar',
    'layers.kindPixel': 'Píxel',
    'layers.kindAdj': 'Ajuste',
    'layers.kindType': 'Texto',
    'layers.kindShape': 'Forma',
    'layers.kindSmart': 'Obj. Int.',
    'adjustments.lightTone': 'Luz y Tono',
    'adjustments.colorBalance': 'Color y Equilibrio',
    'adjustments.detailOptics': 'Detalle y Óptica',
    'adjustments.toneCurves': 'Curvas de Tono y Niveles',
    'panel.navigator': 'Navegador',
    'panel.canvasZoom': 'Zoom del Lienzo',
    'panel.fit100': 'Ajustar 100%',
    'panel.colorSwatches': 'Color y Muestras',
    'panel.prepressProofing': 'Pruebas Preimpresión e ICC LUT',
    'panel.exifMetadata': 'Metadatos EXIF',
    'panel.metadataPrivacy': 'Metadatos y Privacidad',
    'panel.copyAuditSummary': 'Copiar Resumen de Auditoría',
    'panel.summaryCopied': 'Resumen Copiado',
    'panel.ruler': 'Regla',
    'panel.colorSamplers': 'Muestreadores de Color',
    'panel.play': 'Reproducir',
    'panel.pause': 'Pausar',
    'panel.channels': 'Canales de Color',
    'panel.paths': 'Trazados',
    'panel.actions': 'Acciones',
    'panel.presetsSearch': 'Buscar preajustes…',
    'panel.clean': 'Limpio',
    'panel.sensitive': 'Sensible',
    'panel.aiOfflineTools': 'Recorte, Corrección y Resolución (Sin conexión)',
    'panel.removeBg': 'Quitar fondo',
    'panel.removeObj': 'Eliminar objeto',
    'panel.aiColorBalance': 'Balance de color IA',
    'panel.dismiss': 'Cerrar',
    'panel.showOverlay': 'Mostrar superposición',
    'panel.resetTransform': 'Restablecer transformación',
    'modal.close': 'Cerrar',
    'modal.about': 'Acerca de PHOTO MASTER',
    'modal.batch': 'Procesador de Imágenes por Lotes',
    'modal.beforeAfter': 'Comparación Antes y Después',
    'modal.commandPalette': 'Paleta Rápida de Comandos',
    'modal.commandSearch': 'Buscar comando',
    'modal.devPipeline': 'Canal de Recursos para Desarrolladores y UI/UX',
    'modal.filterGallery': 'Galería de Filtros y Procesamiento',
    'modal.guidedTour': 'Lecciones Guiadas Interactivas',
    'modal.layerEngine': 'Motor de Capas, FX y Escena',
    'modal.mockup3d': 'Maqueta 3D de Producto y Extrusión',
    'modal.multiMerge': 'Estudio de Fusión de Varias Fotos',
    'modal.print': 'Estudio Universal de Impresión',
    'modal.rawDevelop': 'Estudio de Revelado Camera RAW',
    'modal.resolution': 'Estudio de Resolución y Claridad IA',
    'modal.selectMask': 'Seleccionar y Aplicar Máscara',
    'modal.selectStudio': 'Motor de Selección y Recorte',
    'modal.videoExtract': 'Extractor de Fotogramas de Video',
    'modal.workflow': 'Flujo de Trabajo',
    'proofing.button': 'Pruebas',
    'proofing.title': 'Pruebas del Lienzo',
    'proofing.resetAll': 'Restablecer Todo',
    'proofing.visionSim': 'Simulación de Daltonismo',
    'proofing.safeZones': 'Zonas Seguras Sociales',
    'proofing.matchDoc': 'Ajustar Doc',
    'proofing.clipping': 'Recorte de Exposición',
    'proofing.shadowsBlue': 'Sombras (Azul)',
    'proofing.highlightsRed': 'Luces (Rojo)',
    'proofing.turnOffVision': 'Desactivar vista previa de daltonismo',
    'proofing.hideSafeZone': 'Ocultar guía de zona segura social',
    'proofing.turnOffClipping': 'Desactivar aviso de recorte',
    'snapshots.saved': 'Instantáneas Guardadas',
    'snapshots.applyAll': 'Aplicar a todas las fotos abiertas',
    'snapshots.preview': 'Previsualizar instantánea',
    'snapshots.restore': 'Restaurar instantánea',
    'profiles.title': 'Perfiles de Espacio de Trabajo',
    'profiles.description': 'Cambia rápidamente entre Fotografía, Retoque, Tipografía, Impresión o tus diseños guardados.',
    'profiles.savePlaceholder': 'Guardar diseño actual como...',
  },
  ar: {
    'app.title': 'PHOTO MASTER',
    'menu.file': 'ملف',
    'menu.edit': 'تحرير',
    'menu.image': 'صورة',
    'menu.layer': 'طبقة',
    'menu.select': 'تحديد',
    'menu.filter': 'مرشح',
    'menu.presets': 'الإعدادات المسبقة',
    'menu.aiStudio': 'استوديو الذكاء',
    'menu.view': 'عرض',
    'menu.window': 'نافذة',
    'menu.help': 'مساعدة',
    'action.import': 'استيراد',
    'action.save': 'حفظ',
    'action.export': 'تصدير',
    'action.undo': 'تراجع',
    'action.redo': 'إعادة',
    'action.rulers': 'المساطر',
    'action.gamutWarning': 'تحذير النطاق اللوني',
    'action.freqSeparation': 'فصل الترددات',
    'action.multiMerge': 'دمج HDR / بانوراما / تركيز...',
    'action.rawDevelop': 'معالجة Camera RAW',
    'action.workspaceSync': 'مزامنة مساحة العمل...',
    'action.liquify': 'تسييل',
    'action.selectMask': 'التحديد والقناع',
    'settings.title': 'إعدادات الاستوديو',
    'settings.language': 'لغة الواجهة',
    'settings.gpuEngine': 'تسريع WebGL2 GPU',
    'settings.stylusCurve': 'منحنى ضغط القلم',
    'mobile.home': 'الرئيسية',
    'mobile.presets': 'المسبقة',
    'mobile.aiStudio': 'الذكاء',
    'mobile.templates': 'القوالب',
    'mobile.projects': 'المشاريع',
    'mobile.gallery': 'المعرض',
    'mobile.tools': 'الأدوات',
    'mobile.adjust': 'ضبط',
    'mobile.layers': 'الطبقات',
    'mobile.history': 'السجل',
    'studio.vertexEditor': 'وضع تعديل الرؤوس',
    'studio.localVault': 'خزنة المشاريع المحلية',
    'studio.viewfinder': 'محدد مشهد الاستوديو',
    'studio.videoExtractor': 'استخراج الفيديو إلى طبقات',
    'studio.mockup3d': 'نموذج منتج ثلاثي الأبعاد',
    'studio.offlineBundle': 'حزمة غير متصلة (.pmpack)',
    'studio.guidedLessons': 'دروس إرشادية',
    'studio.smartGuides': 'أدلة ذكية',
    'studio.flattenPolygon': 'تحويل إلى مضلع',
    'studio.gridSnap': 'محاذاة للشبكة',
    'drafting.general': 'عام',
    'drafting.activeLayer': 'الطبقة النشطة',
    'drafting.activePreset': 'الإعداد النشط',
    'drafting.bitDepth': 'عمق البت',
    'drafting.file': 'الملف',
    'drafting.aids': 'أدوات الرسم المساعدة',
    'drafting.grid': 'الشبكة',
    'drafting.snap': 'محاذاة',
    'drafting.rulers': 'المساطر',
    'drafting.polar': 'قطبي',
    'drafting.osnap': 'OSNAP',
    'drafting.gsnap': 'G-Snap',
    'drafting.tileScale': 'مقياس المربعات',
    'drafting.stats': 'إحصائيات المستند',
    'drafting.dimensions': 'الأبعاد',
    'drafting.layers': 'الطبقات',
    'drafting.tileGrid': 'شبكة المربعات',
    'drafting.mipLevels': 'مستويات Mip',
    'drafting.history': 'السجل',
    'drafting.noSelection': 'لا يوجد تحديد',
    'recovery.title': 'الاسترداد والنسخ المحلية',
    'recovery.importJson': 'استيراد JSON',
    'recovery.exportJson': 'تصدير JSON',
    'recovery.clearAll': 'مسح الكل',
    'recovery.restore': 'استعادة',
    'recovery.restoreLatest': 'استعادة الأحدث',
    'recovery.confirmRestore': 'تأكيد الاستعادة',
    'recovery.cancel': 'إلغاء',
    'recovery.manage': 'إدارة',
    'recovery.empty': 'لا توجد نقاط استرداد محلية محفوظة بعد. يتم الحفظ التلقائي كل بضع ثوانٍ.',
    'storage.title': 'التخزين المحلي بدون إنترنت',
    'storage.recovery': 'الاسترداد',
    'storage.workspace': 'مساحة العمل',
    'storage.prefs': 'التفضيلات',
    'storage.keys': 'مفاتيح',
    'storage.compact': 'ضغط البيانات القديمة',
    'storage.nearLimit': 'التخزين يقترب من الحد — اضغط نقاط الاسترداد القديمة.',
    'pwa.offlineMode': 'وضع عدم الاتصال — المحرك المحلي نشط',
    'pwa.backOnline': 'عاد الاتصال بالإنترنت',
    'pwa.installApp': 'تثبيت التطبيق',
    'pwa.installIos': 'تثبيت على iOS',
    'pwa.iosTitle': 'تثبيت PHOTO MASTER على iPhone / iPad',
    'pwa.gotIt': 'فهمت',
    'home.newFile': 'ملف جديد',
    'home.open': 'فتح...',
    'home.navHome': 'الرئيسية',
    'home.navLearn': 'تعلّم',
    'home.filesSection': 'الملفات',
    'home.yourFiles': 'ملفاتك',
    'home.samplePhotos': 'صور نموذجية',
    'home.templates': 'القوالب',
    'home.batchStudio': 'المعالجة الدفعية',
    'export.title': 'تصدير الصورة',
    'export.presets': 'إعدادات التصدير المسبقة',
    'export.saveCurrent': 'حفظ الحالي',
    'export.cancel': 'إلغاء',
    'export.save': 'حفظ',
    'export.presetPlaceholder': 'اسم الإعداد (مثل Blog WebP 85%)',
    'export.close': 'إغلاق التصدير',
    'shortcuts.title': 'اختصارات لوحة المفاتيح',
    'shortcuts.cheatSheet': 'ورقة الاختصارات',
    'shortcuts.resetAll': 'إعادة ضبط الكل',
    'shortcuts.searchPlaceholder': 'ابحث في الاختصارات (مثل Undo, Crop, Ctrl)...',
    'shortcuts.close': 'إغلاق اختصارات لوحة المفاتيح',
    'history.title': 'مدير السجل',
    'history.step': 'خطوة',
    'history.global': 'عام',
    'history.photo': 'صورة',
    'history.back': 'رجوع',
    'history.next': 'التالي',
    'history.original': 'الأصل',
    'history.snap': 'لقطة',
    'history.checkpointPlaceholder': 'اسم نقطة الحفظ...',
    'history.save': 'حفظ',
    'layers.kindPixel': 'بكسل',
    'layers.kindAdj': 'ضبط',
    'layers.kindType': 'نص',
    'layers.kindShape': 'شكل',
    'layers.kindSmart': 'ذكي',
    'adjustments.lightTone': 'الإضاءة والدرجة',
    'adjustments.colorBalance': 'اللون والتوازن',
    'adjustments.detailOptics': 'التفاصيل والبصريات',
    'adjustments.toneCurves': 'منحنيات الدرجة والمستويات',
    'panel.navigator': 'المستكشف',
    'panel.canvasZoom': 'تكبير اللوحة',
    'panel.fit100': 'ملاءمة 100%',
    'panel.colorSwatches': 'اللون والعينات',
    'panel.prepressProofing': 'تدقيق الطباعة و ICC LUT',
    'panel.exifMetadata': 'بيانات EXIF',
    'panel.metadataPrivacy': 'البيانات الوصفية والخصوصية',
    'panel.copyAuditSummary': 'نسخ ملخص التدقيق',
    'panel.summaryCopied': 'تم نسخ الملخص',
    'panel.ruler': 'المسطرة',
    'panel.colorSamplers': 'عينات الألوان',
    'panel.play': 'تشغيل',
    'panel.pause': 'إيقاف مؤقت',
    'panel.channels': 'قنوات الألوان',
    'panel.paths': 'المسارات',
    'panel.actions': 'الإجراءات',
    'panel.presetsSearch': 'البحث في الإعدادات…',
    'panel.clean': 'نظيف',
    'panel.sensitive': 'حساس',
    'panel.aiOfflineTools': 'القص والإصلاح والدقة (يعمل دون إنترنت)',
    'panel.removeBg': 'إزالة الخلفية',
    'panel.removeObj': 'إزالة العنصر',
    'panel.aiColorBalance': 'توازن الألوان بالذكاء',
    'panel.dismiss': 'إغلاق',
    'panel.showOverlay': 'إظهار الطبقة العلوية',
    'panel.resetTransform': 'إعادة ضبط التحويل',
    'modal.close': 'إغلاق',
    'modal.about': 'حول PHOTO MASTER',
    'modal.batch': 'معالج الصور الدفعي',
    'modal.beforeAfter': 'مقارنة قبل وبعد',
    'modal.commandPalette': 'لوحة الأوامر السريعة',
    'modal.commandSearch': 'البحث عن أمر',
    'modal.devPipeline': 'مسار أصول المطورين وواجهة المستخدم',
    'modal.filterGallery': 'معرض المرشحات ومسار المعالجة',
    'modal.guidedTour': 'دروس إرشادية تفاعلية',
    'modal.layerEngine': 'محرك الطبقات والمؤثرات ومخطط المشهد',
    'modal.mockup3d': 'استوديو نماذج المنتجات ثلاثية الأبعاد',
    'modal.multiMerge': 'استوديو دمج الصور المتعددة',
    'modal.print': 'استوديو الطباعة الشامل',
    'modal.rawDevelop': 'استوديو معالجة Camera RAW',
    'modal.resolution': 'استوديو الدقة والوضوح بالذكاء',
    'modal.selectMask': 'تحسين حواف التحديد والقناع',
    'modal.selectStudio': 'محرك التحديد والعزل',
    'modal.videoExtract': 'مستخرج إطارات الفيديو',
    'modal.workflow': 'سير العمل',
    'proofing.button': 'التدقيق',
    'proofing.title': 'تدقيق اللوحة',
    'proofing.resetAll': 'إعادة ضبط الكل',
    'proofing.visionSim': 'محاكاة عمى الألوان',
    'proofing.safeZones': 'المناطق الآمنة للشبكات',
    'proofing.matchDoc': 'مطابقة المستند',
    'proofing.clipping': 'قص التعريض',
    'proofing.shadowsBlue': 'الظلال (أزرق)',
    'proofing.highlightsRed': 'الإضاءة (أحمر)',
    'proofing.turnOffVision': 'إيقاف معاينة عمى الألوان',
    'proofing.hideSafeZone': 'إخفاء دليل المنطقة الآمنة',
    'proofing.turnOffClipping': 'إيقاف تحذير قص التعريض',
    'snapshots.saved': 'اللقطات المحفوظة',
    'snapshots.applyAll': 'تطبيق على جميع الصور المفتوحة',
    'snapshots.preview': 'معاينة اللقطة',
    'snapshots.restore': 'استعادة اللقطة',
    'profiles.title': 'ملفات مساحة العمل',
    'profiles.description': 'بدّل سريعًا بين التصوير والتنقيح والخطوط والطباعة أو تخطيطاتك المحفوظة.',
    'profiles.savePlaceholder': 'حفظ التخطيط الحالي باسم...',
  },
};

export function translate(lang: AppLanguage, key: TranslationKey): string {
  return DICTIONARIES[lang]?.[key] ?? DICTIONARIES.en[key] ?? key;
}

export function getLanguageDir(lang: AppLanguage): 'ltr' | 'rtl' {
  return lang === 'ar' ? 'rtl' : 'ltr';
}
